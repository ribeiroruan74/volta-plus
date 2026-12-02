import { getOrgContext, requireFeature, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { integrationStatus } from "@/lib/env";
import { PageHeader } from "@/components/ui/primitives";
import { AiChat } from "./ai-chat";

const SUGGESTIONS: Record<string, string[]> = {
  business: ["Quais clientes não compram há 60 dias?", "Quais clientes podem comprar novamente esta semana?", "Qual fornecedor aumentou os preços?", "Qual campanha teve melhor resultado?", "Qual foi minha economia nas compras?", "Que campanha devo criar agora?"],
  supply: ["Quais produtos vendem mais?", "Quais clientes estão inativos?", "Como estão os representantes em relação à meta?", "Quanto concedi em bonificações este mês?"],
  industry: ["Quais SKUs mais cresceram no último trimestre?", "Qual distribuidor mais vendeu meus produtos?", "Como está o sell-in por região?"],
};

export default async function Page({ params, searchParams }: { params: Promise<{ org: string }>; searchParams: Promise<{ c?: string }> }) {
  const { org: slug } = await params;
  const { c } = await searchParams;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "ai.use");
  requireFeature(ctx, "module.ai");
  const supabase = await createClient();
  const { data: convs } = await supabase.from("ai_conversations").select("id, title, updated_at").eq("organization_id", ctx.org.id).order("updated_at", { ascending: false }).limit(30);
  const { data: msgs } = c ? await supabase.from("ai_messages").select("id, role, content, data_used").eq("conversation_id", c).order("created_at") : { data: [] };
  return (
    <>
      <PageHeader title="VOLTA+ AI" description="Pergunte sobre seus dados. O assistente só consulta o que você tem permissão para ver e mostra quais dados usou." />
      <AiChat orgId={ctx.org.id} slug={slug} configured={Boolean(integrationStatus().ai)} conversations={convs ?? []} conversationId={c ?? null}
        initial={(msgs ?? []).map((m) => ({ role: m.role as "user" | "assistant", content: m.content, data_used: m.data_used as { tool: string; rows: number }[] | null }))}
        suggestions={SUGGESTIONS[ctx.org.product]} />
    </>
  );
}
