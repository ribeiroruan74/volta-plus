import { Bell } from "lucide-react";
import { getOrgContext } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { formatDateTime } from "@/lib/utils";

export default async function Page({ params }: { params: Promise<{ org: string }> }) {
  const { org: slug } = await params;
  await getOrgContext(slug);
  const supabase = await createClient();
  const { data } = await supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(100);
  const unread = (data ?? []).filter((n) => !n.read_at).map((n) => n.id);
  if (unread.length) await supabase.from("notifications").update({ read_at: new Date().toISOString() }).in("id", unread);
  return (
    <>
      <PageHeader title="Notificações" />
      <Card>
        {!data?.length ? <EmptyState icon={<Bell />} title="Tudo em dia" description="Avisos de assinatura, convites e alertas aparecem aqui." /> : (
          <ul className="divide-y">{data.map((n) => (
            <li key={n.id} className="flex gap-3 p-4">
              <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.read_at ? "bg-transparent" : "bg-[#7bbf3a]"}`} />
              <div><p className="text-sm font-medium">{n.title}</p>{n.body && <p className="text-sm text-muted">{n.body}</p>}
                <p className="mt-1 text-xs text-muted">{formatDateTime(n.created_at)}</p></div>
            </li>
          ))}</ul>
        )}
      </Card>
    </>
  );
}
