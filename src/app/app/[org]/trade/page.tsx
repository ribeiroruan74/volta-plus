import { Plus, Wallet } from "lucide-react";
import { getOrgContext, requireFeature, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { Badge, Button, Card, CardHeader, EmptyState, PageHeader, StatCard, Table, Td, Th } from "@/components/ui/primitives";
import { FormDialog } from "@/components/crud/form-dialog";
import { ActionButton } from "@/components/crud/action-button";
import { formatCents, formatDate } from "@/lib/utils";
import { decideAllocation, requestAllocation, reviewClaim, saveBudget } from "../_industry/actions";

const AST: Record<string, [string, "warning" | "success" | "danger" | "lime"]> = { requested: ["Aguardando aprovação", "warning"], approved: ["Aprovada", "lime"], rejected: ["Recusada", "danger"], settled: ["Liquidada", "success"] };

export default async function Page({ params }: { params: Promise<{ org: string }> }) {
  const { org: slug } = await params;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "trade.view");
  requireFeature(ctx, "module.trade");
  const supabase = await createClient();
  const [{ data: budgets }, { data: allocs }, { data: claims }, { data: links }, { data: camps }] = await Promise.all([
    supabase.from("trade_budgets").select("*").eq("organization_id", ctx.org.id).order("period_start", { ascending: false }),
    supabase.from("budget_allocations").select("*, campaigns(name)").eq("organization_id", ctx.org.id).order("created_at", { ascending: false }),
    supabase.from("budget_claims").select("*").eq("organization_id", ctx.org.id).order("created_at", { ascending: false }),
    supabase.from("distributor_links").select("id, distributor_org_id, status").eq("industry_org_id", ctx.org.id),
    supabase.from("campaigns").select("id, name").eq("organization_id", ctx.org.id).eq("module", "industry").neq("status", "ended"),
  ]);
  const ids = (links ?? []).map((l) => l.distributor_org_id);
  const { data: names } = ids.length ? await supabase.rpc("public_org_names", { p_ids: ids }) : { data: [] };
  const orgName = new Map(((names ?? []) as { id: string; trade_name: string }[]).map((n) => [n.id, n.trade_name]));
  const linkName = new Map((links ?? []).map((l) => [l.id, orgName.get(l.distributor_org_id) ?? "Distribuidor"]));
  const committed = (b: string) => (allocs ?? []).filter((a) => a.budget_id === b && ["approved", "settled"].includes(a.status)).reduce((s, a) => s + Number(a.amount_cents), 0);
  const canManage = ctx.permissions.has("trade.manage") && ctx.accessLevel === "full";
  const canApprove = ctx.permissions.has("budgets.approve") && ctx.accessLevel === "full";
  const active = (budgets ?? []).filter((b) => b.status === "active");
  const total = active.reduce((s, b) => s + Number(b.total_cents), 0), used = active.reduce((s, b) => s + committed(b.id), 0);
  const hidden = { org_id: ctx.org.id, slug };
  return (
    <>
      <PageHeader title="Trade marketing" description="Orçamentos, distribuição de verba por distribuidor, aprovação e prestação de contas."
        actions={canManage && <>
          <FormDialog title="Novo orçamento" trigger={<Button variant="outline">Orçamento</Button>} action={saveBudget} hidden={hidden}
            fields={[{ name: "name", label: "Nome", required: true, full: true, placeholder: "Verba trade 1º trimestre" }, { name: "period_start", label: "Início", type: "date", required: true },
              { name: "period_end", label: "Fim", type: "date", required: true }, { name: "total", label: "Valor total (R$)", type: "money", required: true, full: true }]} />
          <FormDialog title="Solicitar verba" trigger={<Button><Plus />Solicitar verba</Button>} action={requestAllocation} hidden={hidden}
            fields={[{ name: "budget_id", label: "Orçamento", type: "select", required: true, full: true, options: [["", "Selecione"], ...active.map((b) => [b.id, `${b.name} (disponível ${formatCents(Number(b.total_cents) - committed(b.id))})`] as [string, string])] },
              { name: "link_id", label: "Distribuidor", type: "select", required: true, options: [["", "Selecione"], ...(links ?? []).filter((l) => l.status === "active").map((l) => [l.id, linkName.get(l.id)!] as [string, string])] },
              { name: "campaign_id", label: "Campanha (opcional)", type: "select", options: [["", "—"], ...(camps ?? []).map((c) => [c.id, c.name] as [string, string])] },
              { name: "amount", label: "Valor (R$)", type: "money", required: true }, { name: "purpose", label: "Finalidade", required: true, full: true, placeholder: "Ponto extra, degustação, encarte…" }]} />
        </>} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Orçamento ativo" value={formatCents(total)} icon={<Wallet />} />
        <StatCard label="Comprometido" value={formatCents(used)} hint={total ? `${((used / total) * 100).toFixed(0)}% do total` : undefined} />
        <StatCard label="Aguardando aprovação" value={(allocs ?? []).filter((a) => a.status === "requested").length} />
        <StatCard label="Prestações pendentes" value={(claims ?? []).filter((c) => c.status === "submitted").length} />
      </div>
      <Card>
        <CardHeader title="Verbas" />
        {!allocs?.length ? <EmptyState title="Nenhuma verba solicitada" /> : (
          <Table>
            <thead><tr><Th>Distribuidor</Th><Th>Finalidade</Th><Th>Orçamento</Th><Th className="text-right">Valor</Th><Th>Status</Th><Th /></tr></thead>
            <tbody>{allocs.map((a) => (
              <tr key={a.id}>
                <Td className="font-medium">{linkName.get(a.link_id)}</Td>
                <Td>{a.purpose}{a.campaigns && <p className="text-xs text-muted">{(a.campaigns as { name: string }).name}</p>}</Td>
                <Td className="text-muted">{budgets?.find((b) => b.id === a.budget_id)?.name}</Td>
                <Td className="text-right tabular">{formatCents(Number(a.amount_cents))}</Td>
                <Td><Badge tone={AST[a.status][1]}>{AST[a.status][0]}</Badge></Td>
                <Td className="text-right">{canApprove && a.status === "requested" && <div className="flex justify-end gap-1">
                  <ActionButton variant="accent" action={decideAllocation.bind(null, slug, a.id, true)}>Aprovar</ActionButton>
                  <ActionButton variant="ghost" action={decideAllocation.bind(null, slug, a.id, false)}>Recusar</ActionButton></div>}</Td>
              </tr>
            ))}</tbody>
          </Table>
        )}
      </Card>
      <Card className="mt-6">
        <CardHeader title="Prestação de contas" description="Enviada pelos distribuidores no portal de parceiros." />
        {!claims?.length ? <EmptyState title="Nenhuma prestação recebida" /> : (
          <Table><tbody>{claims.map((c) => (
            <tr key={c.id}><Td className="font-medium">{orgName.get(c.submitted_by_org)}<p className="text-xs font-normal text-muted">{formatDate(c.created_at)}</p></Td>
              <Td className="text-sm">{c.description}</Td><Td className="text-right tabular">{formatCents(Number(c.amount_cents))}</Td>
              <Td><Badge tone={c.status === "approved" ? "success" : c.status === "rejected" ? "danger" : "warning"}>{{ submitted: "Em análise", approved: "Aprovada", rejected: "Recusada" }[c.status as string]}</Badge></Td>
              <Td className="text-right">{canApprove && c.status === "submitted" && <div className="flex justify-end gap-1">
                <ActionButton variant="accent" action={reviewClaim.bind(null, slug, c.id, true)}>Aprovar</ActionButton>
                <ActionButton variant="ghost" action={reviewClaim.bind(null, slug, c.id, false)}>Recusar</ActionButton></div>}</Td></tr>
          ))}</tbody></Table>
        )}
      </Card>
    </>
  );
}
