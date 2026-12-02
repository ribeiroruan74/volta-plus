import Link from "next/link";
import { Plus, Scale } from "lucide-react";
import { getOrgContext, requireFeature, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { Badge, Button, Card, EmptyState, PageHeader, StatCard, Table, Td, Th } from "@/components/ui/primitives";
import { FormDialog } from "@/components/crud/form-dialog";
import { formatCents, formatDate } from "@/lib/utils";
import { createQuotation } from "../_compras/actions";
import { QSTATUS } from "../_compras/labels";


export default async function Page({ params }: { params: Promise<{ org: string }> }) {
  const { org: slug } = await params;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "purchasing.view");
  requireFeature(ctx, "module.purchasing");
  const supabase = await createClient();
  const [{ data: qs }, { data: sum }] = await Promise.all([
    supabase.from("quotations").select("id, title, status, deadline_at, created_at, awarded_total_cents, savings_cents, quotation_suppliers(status)").eq("organization_id", ctx.org.id).order("created_at", { ascending: false }),
    supabase.rpc("purchasing_summary", { p_org: ctx.org.id, p_days: 90 }),
  ]);
  const s = sum as { savings_cents: number; open_quotations: number; purchases_cents: number; price_alerts: number } | null;
  const can = ctx.permissions.has("purchasing.manage") && ctx.accessLevel === "full";
  return (
    <>
      <PageHeader title="Cotações" description="Peça preços a vários fornecedores por um link seguro e compare lado a lado."
        actions={can && <FormDialog title="Nova cotação" trigger={<Button><Plus />Nova cotação</Button>} action={createQuotation} hidden={{ org_id: ctx.org.id, slug }}
          redirectTo={(id) => `/app/${slug}/cotacoes/${id}`} submitLabel="Criar"
          fields={[{ name: "title", label: "Título", required: true, full: true, placeholder: "Ex.: Reposição de café — dezembro" },
            { name: "deadline", label: "Prazo para propostas", type: "date" }, { name: "notes", label: "Observações para os fornecedores", type: "textarea" }]} />} />
      {s && (
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Economia capturada (90 dias)" value={formatCents(s.savings_cents)} hint="maior proposta − escolhida" />
          <StatCard label="Cotações abertas" value={s.open_quotations} />
          <StatCard label="Compras recebidas (90 dias)" value={formatCents(s.purchases_cents)} />
          <StatCard label="Alertas de aumento" value={s.price_alerts} hint="≥ 5% vs. compra anterior" />
        </div>
      )}
      <Card>
        {!qs?.length ? <EmptyState icon={<Scale />} title="Nenhuma cotação" description="Crie uma cotação, adicione itens e convide fornecedores." /> : (
          <Table>
            <thead><tr><Th>Cotação</Th><Th>Status</Th><Th>Propostas</Th><Th>Prazo</Th><Th className="text-right">Valor escolhido</Th><Th className="text-right">Economia</Th></tr></thead>
            <tbody>{qs.map((q) => {
              const sup = (q.quotation_suppliers as { status: string }[]) ?? [];
              const st = QSTATUS[q.status];
              return (
                <tr key={q.id} className="hover:bg-surface-2/60">
                  <Td><Link href={`/app/${slug}/cotacoes/${q.id}`} className="font-medium hover:underline">{q.title}</Link><p className="text-xs text-muted">{formatDate(q.created_at)}</p></Td>
                  <Td><Badge tone={st[1]}>{st[0]}</Badge></Td>
                  <Td className="tabular">{sup.filter((x) => x.status === "responded").length}/{sup.length}</Td>
                  <Td className="text-muted">{formatDate(q.deadline_at)}</Td>
                  <Td className="text-right tabular">{q.awarded_total_cents ? formatCents(q.awarded_total_cents) : "—"}</Td>
                  <Td className="text-right tabular text-success">{q.savings_cents ? formatCents(q.savings_cents) : "—"}</Td>
                </tr>
              );
            })}</tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
