import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getOrgContext, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, CardHeader } from "@/components/ui/primitives";
import { formatDate, formatDateTime } from "@/lib/utils";
import { KINDS, RSTATUS } from "../../_compras/request-labels";
import { RequestControls } from "./request-controls";

export default async function Page({ params }: { params: Promise<{ org: string; id: string }> }) {
  const { org: slug, id } = await params;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "requests.view");
  const supabase = await createClient();
  const { data: r } = await supabase.from("requests").select("*").eq("id", id).eq("organization_id", ctx.org.id).maybeSingle();
  if (!r) notFound();
  const [{ data: events }, { data: members }] = await Promise.all([
    supabase.from("request_events").select("*").eq("request_id", id).order("created_at"),
    supabase.from("organization_members").select("user_id, user_profiles!organization_members_profile_fk(full_name)").eq("organization_id", ctx.org.id).eq("status", "active"),
  ]);
  const people = (members ?? []).map((m) => [m.user_id, (m.user_profiles as unknown as { full_name: string }).full_name || "—"] as [string, string]);
  const name = new Map(people);
  const can = ctx.permissions.has("requests.manage") && ctx.accessLevel === "full";
  return (
    <>
      <Link href={`/app/${slug}/solicitacoes`} className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-foreground"><ArrowLeft className="size-4" />Solicitações</Link>
      <h1 className="text-[22px] font-semibold tracking-[-0.02em]">#{r.number} · {r.title}</h1>
      <p className="mt-1 text-sm text-muted">{new Map(KINDS).get(r.kind)} · prioridade {r.priority} · aberta por {name.get(r.opened_by) ?? "—"} em {formatDate(r.created_at)}{r.due_date && ` · prazo ${formatDate(r.due_date)}`}</p>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardHeader title="Histórico" />
          <div className="grid gap-3 px-5 pb-5">
            {r.description && <p className="whitespace-pre-wrap rounded-xl bg-surface-2 p-3 text-sm">{r.description}</p>}
            {(events ?? []).map((e) => (
              <div key={e.id} className="text-sm">
                {e.kind === "comment" ? <div className="rounded-xl border p-3"><p className="whitespace-pre-wrap">{e.body}</p><p className="mt-1 text-xs text-muted">{name.get(e.author_id) ?? "—"} · {formatDateTime(e.created_at)}</p></div>
                  : <p className="text-xs text-muted">{formatDateTime(e.created_at)} · {name.get(e.author_id) ?? "Sistema"}: {e.kind === "status" ? `status ${e.body}` : e.kind === "assignee" ? `responsável → ${e.body}` : e.body}</p>}
              </div>
            ))}
          </div>
        </Card>
        <Card className="h-fit p-5">
          <p className="text-xs text-muted">Status</p><Badge tone={RSTATUS[r.status][1]} className="mt-1">{RSTATUS[r.status][0]}</Badge>
          {can && <RequestControls orgId={ctx.org.id} slug={slug} id={id} status={r.status} assignee={r.assignee_id} people={people} />}
        </Card>
      </div>
    </>
  );
}
