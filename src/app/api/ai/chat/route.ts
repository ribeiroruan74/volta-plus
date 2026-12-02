import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { AI_TOOLS } from "@/lib/ai/tools";

const body = z.object({ org_id: z.string().uuid(), conversation_id: z.string().uuid().nullable(), message: z.string().trim().min(2).max(2000) });
type Block = { type: string; text?: string; id?: string; name?: string; input?: Record<string, unknown> };

export async function POST(req: NextRequest) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return NextResponse.json({ error: "O VOLTA+ AI ainda não foi configurado (falta ANTHROPIC_API_KEY no servidor)." }, { status: 503 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Mensagem inválida." }, { status: 400 });
  const { org_id, message } = parsed.data;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sessão expirada." }, { status: 401 });

  const [{ data: allowed }, { data: hasFeature }, { data: org }] = await Promise.all([
    supabase.rpc("has_permission", { p_org: org_id, p_permission: "ai.use" }),
    supabase.rpc("org_has_feature", { p_org: org_id, p_feature: "module.ai" }),
    supabase.from("organizations").select("product, trade_name, is_demo").eq("id", org_id).maybeSingle(),
  ]);
  if (!allowed || !hasFeature || !org) return NextResponse.json({ error: "Sem acesso ao VOLTA+ AI nesta organização." }, { status: 403 });

  // Limite simples por usuário: 30 mensagens/hora
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await supabase.from("ai_messages").select("id, ai_conversations!inner(user_id)", { count: "exact", head: true }).eq("role", "user").gte("created_at", since);
  if ((count ?? 0) >= 30) return NextResponse.json({ error: "Limite de 30 perguntas por hora atingido." }, { status: 429 });

  let conversationId = parsed.data.conversation_id;
  if (!conversationId) {
    const { data: c, error } = await supabase.from("ai_conversations").insert({ organization_id: org_id, user_id: user.id, title: message.slice(0, 60) }).select("id").single();
    if (error) return NextResponse.json({ error: "Não foi possível criar a conversa." }, { status: 500 });
    conversationId = c.id;
  }
  const { data: history } = await supabase.from("ai_messages").select("role, content").eq("conversation_id", conversationId).order("created_at").limit(20);
  await supabase.from("ai_messages").insert({ conversation_id: conversationId, role: "user", content: message });

  const tools = AI_TOOLS.filter((t) => t.products.includes(org.product));
  const system = `Você é o VOLTA+ AI, assistente de inteligência comercial da empresa "${org.trade_name}"${org.is_demo ? " (ambiente de demonstração, dados fictícios)" : ""}. Hoje é ${new Date().toISOString().slice(0, 10)}.
Responda em português do Brasil, de forma direta e prática.
Regras: use SOMENTE dados retornados pelas ferramentas; se não houver ferramenta ou dado para responder, diga isso. Nunca invente números.
Ao citar números, diga de qual consulta vieram e o período. Valores em centavos devem ser convertidos para reais (R$).
Recomendações financeiras e projeções devem ser marcadas como estimativa, com a premissa usada. Não atribua causalidade a variações de vendas sem evidência.`;
  const messages: { role: "user" | "assistant"; content: unknown }[] = [...(history ?? []).map((h) => ({ role: h.role as "user" | "assistant", content: h.content })), { role: "user", content: message }];
  const used: { tool: string; input: unknown; rows: number }[] = [];
  let answer = "";

  for (let round = 0; round < 5; round++) {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: process.env.AI_MODEL ?? "claude-sonnet-5-5", max_tokens: 1500, system, messages,
        tools: tools.map(({ name, description, input_schema }) => ({ name, description, input_schema })) }),
    });
    if (!res.ok) { console.error("[ai]", res.status, await res.text()); return NextResponse.json({ error: "O serviço de IA não respondeu. Tente novamente." }, { status: 502 }); }
    const out = (await res.json()) as { content: Block[]; stop_reason: string };
    messages.push({ role: "assistant", content: out.content });
    const calls = out.content.filter((b) => b.type === "tool_use");
    if (!calls.length) { answer = out.content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim(); break; }
    const results = await Promise.all(calls.map(async (c) => {
      const tool = tools.find((t) => t.name === c.name);
      const r = tool ? await tool.run(supabase, org_id, c.input ?? {}) : { data: null, error: { message: "ferramenta indisponível" } };
      used.push({ tool: c.name!, input: c.input, rows: Array.isArray(r.data) ? r.data.length : r.data ? 1 : 0 });
      return { type: "tool_result", tool_use_id: c.id, content: JSON.stringify(r.error ? { erro: "sem permissão ou dado indisponível" } : r.data).slice(0, 30000) };
    }));
    messages.push({ role: "user", content: results });
  }
  if (!answer) answer = "Não consegui concluir a análise. Tente uma pergunta mais específica.";
  await supabase.from("ai_messages").insert({ conversation_id: conversationId, role: "assistant", content: answer, data_used: used });
  await supabase.from("ai_conversations").update({ updated_at: new Date().toISOString() }).eq("id", conversationId);
  return NextResponse.json({ conversation_id: conversationId, answer, data_used: used });
}
