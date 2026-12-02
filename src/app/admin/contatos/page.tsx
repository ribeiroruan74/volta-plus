import { createClient } from "@/lib/supabase/server";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { formatDateTime } from "@/lib/utils";
import { HandledButton } from "../admin-client";

export default async function Page() {
  const supabase = await createClient();
  const { data } = await supabase.from("contact_messages").select("*").order("created_at", { ascending: false }).limit(200);
  return (
    <>
      <PageHeader title="Contatos" description="Mensagens enviadas pela página de contato." />
      <Card>{!data?.length ? <EmptyState title="Nenhuma mensagem" /> : (
        <ul className="divide-y">{data.map((m) => (
          <li key={m.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
            <div className="max-w-2xl">
              <p className="font-medium">{m.name} <span className="font-normal text-muted">· {m.email}{m.company && ` · ${m.company}`}</span> {m.profile && <Badge tone="outline">{m.profile}</Badge>}</p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-muted">{m.message}</p>
              <p className="mt-1 text-xs text-muted">{formatDateTime(m.created_at)}</p>
            </div>
            {m.handled_at ? <Badge tone="success">tratado</Badge> : <HandledButton id={m.id} />}
          </li>
        ))}</ul>
      )}</Card>
    </>
  );
}
