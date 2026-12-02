"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUp, Bot, Database, KeyRound, Loader2, MessageSquare, Plus } from "lucide-react";
import { Button, Card, Textarea } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

type Msg = { role: "user" | "assistant"; content: string; data_used?: { tool: string; rows: number }[] | null };

export function AiChat({ orgId, slug, configured, conversations, conversationId, initial, suggestions }: {
  orgId: string; slug: string; configured: boolean; conversations: { id: string; title: string }[]; conversationId: string | null; initial: Msg[]; suggestions: string[];
}) {
  const [msgs, setMsgs] = useState<Msg[]>(initial);
  const [conv, setConv] = useState(conversationId);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const router = useRouter();

  async function send(q: string) {
    if (!q.trim() || busy) return;
    setErr(null); setBusy(true); setText("");
    setMsgs((m) => [...m, { role: "user", content: q }]);
    try {
      const r = await fetch("/api/ai/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ org_id: orgId, conversation_id: conv, message: q }) });
      const j = await r.json();
      if (!r.ok) { setErr(j.error); return; }
      setMsgs((m) => [...m, { role: "assistant", content: j.answer, data_used: j.data_used }]);
      if (!conv) { setConv(j.conversation_id); router.replace(`/app/${slug}/ia?c=${j.conversation_id}`); }
    } catch { setErr("Falha de conexão."); } finally { setBusy(false); setTimeout(() => end.current?.scrollIntoView({ behavior: "smooth" }), 50); }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
      <div className="hidden lg:block">
        <Button asChild variant="outline" className="w-full"><Link href={`/app/${slug}/ia`}><Plus />Nova conversa</Link></Button>
        <ul className="mt-3 grid gap-0.5">{conversations.map((c) => (
          <li key={c.id}><Link href={`/app/${slug}/ia?c=${c.id}`} className={cn("flex items-center gap-2 truncate rounded-lg px-2 py-1.5 text-sm hover:bg-surface-2", c.id === conv && "bg-surface-2 font-medium")}>
            <MessageSquare className="size-3.5 shrink-0 text-muted" /><span className="truncate">{c.title}</span></Link></li>))}</ul>
      </div>
      <Card className="flex min-h-[60vh] flex-col">
        {!configured && (
          <div className="m-4 flex gap-3 rounded-xl border border-dashed p-4 text-sm">
            <KeyRound className="mt-0.5 size-4 shrink-0 text-muted" />
            <p className="text-muted"><b className="text-foreground">Assistente ainda não ativado.</b> A interface, as consultas seguras e o histórico estão prontos; falta configurar <code>ANTHROPIC_API_KEY</code> no servidor. Nenhuma resposta é simulada.</p>
          </div>
        )}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {!msgs.length && (
            <div className="py-8 text-center">
              <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-forest text-lime"><Bot className="size-6" /></div>
              <p className="mt-4 font-medium">O que você quer saber?</p>
              <div className="mx-auto mt-5 flex max-w-xl flex-wrap justify-center gap-2">{suggestions.map((s) => (
                <button key={s} disabled={!configured || busy} onClick={() => send(s)} className="rounded-full border bg-surface px-3 py-1.5 text-[13px] hover:bg-surface-2 disabled:opacity-50">{s}</button>))}</div>
            </div>
          )}
          {msgs.map((m, i) => (
            <div key={i} className={cn("flex", m.role === "user" && "justify-end")}>
              <div className={cn("max-w-[85%] rounded-2xl px-4 py-3 text-sm", m.role === "user" ? "bg-forest text-offwhite dark:bg-lime dark:text-forest" : "bg-surface-2")}>
                <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                {!!m.data_used?.length && <p className="mt-2 flex items-center gap-1 border-t border-border/60 pt-2 text-[11px] text-muted"><Database className="size-3" />Dados consultados: {m.data_used.map((d) => `${d.tool} (${d.rows})`).join(", ")}</p>}
              </div>
            </div>
          ))}
          {busy && <div className="flex items-center gap-2 text-sm text-muted"><Loader2 className="size-4 animate-spin" />Consultando seus dados…</div>}
          {err && <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{err}</p>}
          <div ref={end} />
        </div>
        <form className="flex items-end gap-2 border-t p-3" onSubmit={(e) => { e.preventDefault(); send(text); }}>
          <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} placeholder={configured ? "Pergunte sobre clientes, vendas, compras…" : "Indisponível até configurar a chave de IA"}
            disabled={!configured || busy} className="min-h-10 resize-none" onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(text); } }} />
          <Button size="icon" disabled={!configured || busy || text.trim().length < 2} aria-label="Enviar"><ArrowUp /></Button>
        </form>
      </Card>
    </div>
  );
}
