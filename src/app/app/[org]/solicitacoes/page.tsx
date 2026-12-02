import Link from "next/link";
import { Inbox, Plus } from "lucide-react";
import { getOrgContext, requireFeature, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { Badge, Button, Card, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { FormDialog } from "@/components/crud/form-dialog";
import { formatDate } from "@/lib/utils";
import { createRequest } from "../_compras/actions";
import { KINDS, PRIORITIES, RSTATUS } from "../_compras/request-labels";

export default async function Page({ params, searchParams }: { params: Promise<{ org: string }>; searchParams: Promise<{ status?: string }> }) {
  const { org: slug } = await params;
  const { status } = await searchParams;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "requests.view");
  requireFeature(ctx, "module.requests");
  const supabase = await createClient();
  let q = supabase.from("requests").select("id, number, kind, title, priority, status, due_date, assignee_id, created_at").eq("organization_id", ctx.org.id).order("created_at", { ascending: false });
  q = status === "todas" ? q : q.in("status", status ? [status] : ["aberta", "em_andamento", "aguardando"]);
  const [{ data }, { data: members }] = await Promise.all([q, supabase.from("organization_members").select("user_id, user_profiles!organization_members_profile_fk(full_name)").eq("organization_id", ctx.org.id).eq("status", "active")]);
  const people = (members ?? []).map((m) => [m.user_id, (m.user_profiles as unknown as { full_name: string }).full_name || "—"] as [string, string]);
  const name = new Map(people);
  const can = ctx.permissions.has("requests.manage") && ctx.accessLevel === "full";
  const kind = new Map(KINDS);
  return (
    <>
      <PageHeader title="Solicitações" description="Compras, manutenção, financeiro, reclamações, garantias, trocas e demandas administrativas."
        actions={can && <FormDialog title="Nova solicitação" trigger={<Button><Plus />Nova solicitação</Button>} action={createRequest} hidden={{ org_id: ctx.org.id, slug }}
          redirectTo={(id) => `/app/${slug}/solicitacoes/${id}`}
          fields={[{ name: "title", label: "Título", required: true, full: true }, { name: "kind", label: "Tipo", type: "select", options: KINDS },
            { name: "priority", label: "Prioridade", type: "select", options: PRIORITIES, defaultValue: "normal" },
            { name: "assignee_id", label: "Responsável", type: "select", options: [["", "Sem responsável"], ...people] }, { name: "due_date", label: "Prazo", type: "date" },
            { name: "description", label: "Descrição", type: "textarea" }]} />} />
      <div className="mb-3 flex flex-wrap gap-1.5">
        {[["", "Em aberto"], ...Object.entries(RSTATUS).map(([k, v]) => [k, v[0]]), ["todas", "Todas"]].map(([k, l]) => (
          <Link key={k} href={`/app/${slug}/solicitacoes${k ? `?status=${k}` : ""}`}><Badge tone={(status ?? "") === k ? "lime" : "outline"} className="px-2 py-1">{l}</Badge></Link>))}
      </div>
      <Card>
        {!data?.length ? <EmptyState icon={<Inbox />} title="Nada por aqui" /> : (
          <Table>
            <thead><tr><Th>Nº</Th><Th>Solicitação</Th><Th>Prioridade</Th><Th>Responsável</Th><Th>Prazo</Th><Th>Status</Th></tr></thead>
            <tbody>{data.map((r) => {
              const late = r.due_date && r.due_date < new Date().toISOString().slice(0, 10) && !["concluida", "cancelada"].includes(r.status);
              return (
                <tr key={r.id} className="hover:bg-surface-2/60">
                  <Td className="tabular text-muted">#{r.number}</Td>
                  <Td><Link href={`/app/${slug}/solicitacoes/${r.id}`} className="font-medium hover:underline">{r.title}</Link><p className="text-xs text-muted">{kind.get(r.kind)} · {formatDate(r.created_at)}</p></Td>
                  <Td><Badge tone={r.priority === "urgente" ? "danger" : r.priority === "alta" ? "warning" : "neutral"}>{r.priority}</Badge></Td>
                  <Td className="text-sm">{r.assignee_id ? name.get(r.assignee_id) : <span className="text-muted">—</span>}</Td>
                  <Td className={late ? "text-danger" : "text-muted"}>{formatDate(r.due_date)}</Td>
                  <Td><Badge tone={RSTATUS[r.status][1]}>{RSTATUS[r.status][0]}</Badge></Td>
                </tr>
              );
            })}</tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
