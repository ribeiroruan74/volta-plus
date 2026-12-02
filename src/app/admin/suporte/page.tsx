import { createClient } from "@/lib/supabase/server";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { formatDateTime } from "@/lib/utils";
import { ReplyForm } from "../admin-client";

export default async function Page() {
  const supabase = await createClient();
  const { data } = await supabase.from("support_tickets").select("*, organizations(trade_name), support_ticket_messages(id, body, from_platform, created_at)")
    .order("created_at", { ascending: false }).limit(100);
  return (
    <>
      <PageHeader title="Suporte" description="Chamados abertos pelas empresas. Acesso aos dados delas só com autorização do administrador, por tempo limitado." />
      {!data?.length ? <Card><EmptyState title="Nenhum chamado" /></Card> : (
        <div className="grid gap-4">{data.map((t) => (
          <Card key={t.id} className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium">{t.subject} <span className="text-sm font-normal text-muted">· {(t.organizations as { trade_name: string }).trade_name}</span></p>
              <div className="flex gap-1"><Badge tone={t.priority === "urgent" || t.priority === "high" ? "danger" : "neutral"}>{t.priority}</Badge><Badge tone="outline">{t.status}</Badge></div>
            </div>
            <p className="mt-2 whitespace-pre-wrap text-sm text-muted">{t.body}</p>
            {(t.support_ticket_messages as { id: number; body: string; from_platform: boolean; created_at: string }[]).map((m) => (
              <div key={m.id} className={`mt-3 rounded-xl p-3 text-sm ${m.from_platform ? "bg-lime/30 dark:bg-lime/10" : "bg-surface-2"}`}>
                <p className="whitespace-pre-wrap">{m.body}</p><p className="mt-1 text-[11px] text-muted">{m.from_platform ? "VOLTA+" : "Cliente"} · {formatDateTime(m.created_at)}</p>
              </div>
            ))}
            <div className="mt-4"><ReplyForm ticketId={t.id} status={t.status} /></div>
          </Card>
        ))}</div>
      )}
    </>
  );
}
