import { BadgeCheck, Pencil, Plus } from "lucide-react";
import { getOrgContext, requireFeature, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { Badge, Button, Card, CardHeader, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { FormDialog, type FieldDef } from "@/components/crud/form-dialog";
import { ActionButton } from "@/components/crud/action-button";
import { formatCents, formatDate } from "@/lib/utils";
import { payCommission, saveRep, saveTarget } from "../_supply/actions";

export default async function Page({ params }: { params: Promise<{ org: string }> }) {
  const { org: slug } = await params;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "reps.view");
  requireFeature(ctx, "module.reps");
  const supabase = await createClient();
  const month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0);
  const [{ data: reps }, { data: targets }, { data: comm }, { data: members }, { data: orders }] = await Promise.all([
    supabase.from("representatives").select("*").eq("organization_id", ctx.org.id).order("name"),
    supabase.from("sales_targets").select("*").eq("organization_id", ctx.org.id).gte("period_end", new Date().toISOString().slice(0, 10)),
    supabase.from("commissions").select("*, orders(number)").eq("organization_id", ctx.org.id).order("created_at", { ascending: false }).limit(100),
    supabase.from("organization_members").select("user_id, user_profiles!organization_members_profile_fk(full_name)").eq("organization_id", ctx.org.id).eq("role_key", "sales_rep").eq("status", "active"),
    supabase.from("orders").select("representative_id, total_cents, credit_used_cents, account_id").eq("organization_id", ctx.org.id).eq("status", "delivered").gte("delivered_at", month.toISOString()),
  ]);
  const can = ctx.permissions.has("reps.manage") && ctx.accessLevel === "full";
  const canPay = ctx.permissions.has("commissions.view") && ctx.accessLevel === "full" && ctx.role !== "sales_rep";
  const logins = (members ?? []).map((m) => [m.user_id, (m.user_profiles as unknown as { full_name: string }).full_name || "—"] as [string, string]);
  const repFields = (r?: Record<string, unknown>): FieldDef[] => [
    { name: "name", label: "Nome", required: true, full: true, defaultValue: r?.name as string }, { name: "email", label: "E-mail", defaultValue: r?.email as string },
    { name: "phone", label: "Telefone", defaultValue: r?.phone as string }, { name: "region", label: "Região", defaultValue: r?.region as string },
    { name: "commission_pct", label: "Comissão (%)", type: "number", step: "0.5", defaultValue: (r?.commission_pct as number) ?? 0 },
    { name: "user_id", label: "Login no VOLTA+", type: "select", hint: "Convide em Equipe com o papel Representante", options: [["", "Sem login"], ...logins], defaultValue: r?.user_id as string, full: true },
    ...(r ? [{ name: "is_active", label: "Ativo", type: "checkbox" as const, defaultValue: Boolean(r.is_active) }] : []),
  ];
  const sold = (id: string) => (orders ?? []).filter((o) => o.representative_id === id).reduce((s, o) => s + o.total_cents + o.credit_used_cents, 0);
  const ranked = [...(reps ?? [])].sort((a, b) => sold(b.id) - sold(a.id));
  const hidden = { org_id: ctx.org.id, slug };
  return (
    <>
      <PageHeader title="Representantes" description="Carteira, metas do período, ranking do mês e comissões geradas na entrega dos pedidos."
        actions={can && <>
          <FormDialog title="Nova meta" trigger={<Button variant="outline">Meta</Button>} action={saveTarget} hidden={hidden} fields={[
            { name: "representative_id", label: "Representante", type: "select", options: [["", "Meta da empresa"], ...(reps ?? []).map((r) => [r.id, r.name] as [string, string])], full: true },
            { name: "period_start", label: "Início", type: "date", required: true }, { name: "period_end", label: "Fim", type: "date", required: true },
            { name: "target", label: "Meta de vendas (R$)", type: "money", required: true, full: true }]} />
          <FormDialog title="Novo representante" trigger={<Button><Plus />Representante</Button>} fields={repFields()} action={saveRep} hidden={hidden} />
        </>} />
      <Card>
        <CardHeader title="Ranking do mês" description="Vendas entregues desde o dia 1º." />
        {!ranked.length ? <EmptyState icon={<BadgeCheck />} title="Nenhum representante" /> : (
          <Table>
            <thead><tr><Th>#</Th><Th>Representante</Th><Th>Região</Th><Th className="text-right">Vendido no mês</Th><Th className="w-1/4">Meta</Th><Th className="text-right">Comissão</Th><Th /></tr></thead>
            <tbody>{ranked.map((r, i) => {
              const t = (targets ?? []).find((x) => x.representative_id === r.id && x.period_start <= new Date().toISOString().slice(0, 10));
              const pct = t ? Math.min(100, (sold(r.id) / t.target_cents) * 100) : null;
              return (
                <tr key={r.id}>
                  <Td className="tabular text-muted">{i + 1}</Td>
                  <Td className="font-medium">{r.name} {!r.is_active && <Badge>inativo</Badge>}{r.user_id && <Badge tone="outline" className="ml-1">com login</Badge>}</Td>
                  <Td className="text-muted">{r.region ?? "—"}</Td>
                  <Td className="text-right tabular">{formatCents(sold(r.id))}</Td>
                  <Td>{t ? <div><div className="h-2 rounded-full bg-surface-2"><div className="h-2 rounded-full bg-[#7bbf3a]" style={{ width: `${pct}%` }} /></div>
                    <p className="mt-1 text-[11px] text-muted">{pct!.toFixed(0)}% de {formatCents(t.target_cents)} até {formatDate(t.period_end)}</p></div> : <span className="text-xs text-muted">sem meta</span>}</Td>
                  <Td className="text-right tabular">{String(r.commission_pct).replace(".", ",")}%</Td>
                  <Td>{can && <FormDialog title="Editar representante" trigger={<Button variant="ghost" size="icon" aria-label="Editar"><Pencil /></Button>} fields={repFields(r)} action={saveRep} hidden={{ ...hidden, id: r.id }} />}</Td>
                </tr>
              );
            })}</tbody>
          </Table>
        )}
      </Card>
      <Card className="mt-6">
        <CardHeader title="Comissões" description="Calculadas automaticamente quando o pedido é entregue. O pagamento acontece fora do VOLTA+." />
        {!comm?.length ? <EmptyState title="Nenhuma comissão ainda" /> : (
          <Table>
            <thead><tr><Th>Pedido</Th><Th>Representante</Th><Th className="text-right">Base</Th><Th className="text-right">Comissão</Th><Th>Status</Th><Th /></tr></thead>
            <tbody>{comm.map((c) => (
              <tr key={c.id}><Td className="tabular">nº {(c.orders as { number: number }).number}<p className="text-[11px] text-muted">{formatDate(c.created_at)}</p></Td>
                <Td>{reps?.find((r) => r.id === c.representative_id)?.name}</Td>
                <Td className="text-right tabular">{formatCents(c.base_cents)}</Td><Td className="text-right tabular font-medium">{formatCents(c.amount_cents)} <span className="text-xs text-muted">({c.pct}%)</span></Td>
                <Td><Badge tone={c.status === "paid" ? "success" : "warning"}>{c.status === "paid" ? `Paga ${formatDate(c.paid_at)}` : "Pendente"}</Badge></Td>
                <Td className="text-right">{canPay && c.status === "pending" && <ActionButton action={payCommission.bind(null, ctx.org.id, slug, c.id)}>Marcar paga</ActionButton>}</Td></tr>
            ))}</tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
