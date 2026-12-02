import Link from "next/link";
import { Building2, Clock, Gift, Network, Package, Receipt, ShoppingCart, Wallet } from "lucide-react";
import { Button, Card, CardHeader, EmptyState, StatCard, Table, Td, Th } from "@/components/ui/primitives";
import { TrendChart } from "@/components/charts/area-chart";
import { formatCents, formatNumber } from "@/lib/utils";

type SD = { revenue_cents: number | null; orders: number; pending_approval: number; accounts_total: number; accounts_active: number; avg_ticket_cents: number;
  orders_per_account: number | null; bonus_granted_cents: number; campaigns_active: number; top_products: { name: string; qty: number; total_cents: number }[];
  reps: { name: string; sold_cents: number; target_cents: number | null }[]; series: { day: string; revenue_cents: number | null; sales: number }[] };

export function SupplyDashboard({ d, slug }: { d: SD; slug: string }) {
  return (
    <div className="grid gap-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {d.revenue_cents !== null && <StatCard label="Faturamento (30 dias)" value={formatCents(d.revenue_cents)} icon={<Receipt />} hint="pedidos entregues" />}
        <StatCard label="Pedidos" value={formatNumber(d.orders)} icon={<ShoppingCart />} hint={d.pending_approval ? `${d.pending_approval} aguardando aprovação` : undefined} />
        <StatCard label="Clientes ativos" value={`${d.accounts_active} de ${d.accounts_total}`} icon={<Building2 />} hint="compraram em 60 dias" />
        <StatCard label="Clientes inativos" value={formatNumber(Math.max(d.accounts_total - d.accounts_active, 0))} />
        <StatCard label="Ticket médio B2B" value={formatCents(d.avg_ticket_cents)} />
        <StatCard label="Frequência" value={d.orders_per_account ? `${String(d.orders_per_account).replace(".", ",")} pedidos/cliente` : "—"} />
        <StatCard label="Bonificações concedidas" value={formatCents(d.bonus_granted_cents)} icon={<Gift />} />
        <StatCard label="Campanhas ativas" value={d.campaigns_active} />
      </div>
      <Card><CardHeader title={d.revenue_cents !== null ? "Faturamento por dia" : "Pedidos entregues por dia"} />
        <div className="px-3 pb-4"><TrendChart data={d.series} valueKey={d.revenue_cents !== null ? "revenue_cents" : "sales"} format={d.revenue_cents !== null ? "currency" : "number"} /></div></Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card><CardHeader title="Produtos mais vendidos" />
          {!d.top_products.length ? <EmptyState icon={<Package />} title="Sem vendas entregues no período" /> :
            <Table><tbody>{d.top_products.map((p) => <tr key={p.name}><Td>{p.name}</Td><Td className="text-right tabular">{formatNumber(p.qty)} un</Td><Td className="text-right tabular">{formatCents(p.total_cents)}</Td></tr>)}</tbody></Table>}</Card>
        <Card><CardHeader title="Representantes no mês" action={<Button asChild size="sm" variant="ghost"><Link href={`/app/${slug}/representantes`}>Ver todos</Link></Button>} />
          {!d.reps.length ? <EmptyState title="Nenhum representante" /> :
            <Table><tbody>{d.reps.map((r) => <tr key={r.name}><Td>{r.name}</Td><Td className="text-right tabular">{formatCents(r.sold_cents)}</Td>
              <Td className="text-right text-xs text-muted">{r.target_cents ? `${Math.round((r.sold_cents / r.target_cents) * 100)}% da meta` : "sem meta"}</Td></tr>)}</tbody></Table>}</Card>
      </div>
    </div>
  );
}

type ID = { sell_in: { total_cents: number; units: number; distributors_sharing: number; distributors_active: number; by_sku: { sku: string; product: string; units: number; total_cents: number }[] };
  distributors_pending: number; skus: number; campaigns_active: number; budget_total_cents: number; budget_committed_cents: number; allocations_pending: number; claims_pending: number };

export function IndustryDashboard({ d, slug }: { d: ID; slug: string }) {
  return (
    <div className="grid gap-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Sell-in (30 dias)" value={formatCents(d.sell_in.total_cents)} icon={<Receipt />} hint={`${formatNumber(d.sell_in.units)} unidades`} />
        <StatCard label="Distribuidores" value={`${d.sell_in.distributors_sharing} de ${d.sell_in.distributors_active}`} icon={<Network />} hint="compartilhando vendas por SKU" />
        <StatCard label="Verba comprometida" value={formatCents(d.budget_committed_cents)} icon={<Wallet />} hint={`de ${formatCents(d.budget_total_cents)}`} />
        <StatCard label="Pendências" value={d.allocations_pending + d.claims_pending + d.distributors_pending} icon={<Clock />}
          hint={`${d.allocations_pending} verbas · ${d.claims_pending} prestações · ${d.distributors_pending} convites`} />
      </div>
      <Card><CardHeader title="SKUs com mais sell-in (30 dias)" description="Somente dados liberados pelos distribuidores." action={<Button asChild size="sm" variant="ghost"><Link href={`/app/${slug}/relatorios`}>Relatórios</Link></Button>} />
        {!d.sell_in.by_sku.length ? <EmptyState icon={<Network />} title="Ainda sem sell-in" description="Convide distribuidores, peça que liberem vendas por SKU e mapeiem os produtos."
          action={<Button asChild variant="outline"><Link href={`/app/${slug}/distribuidores`}>Distribuidores</Link></Button>} /> :
          <Table><thead><tr><Th>SKU</Th><Th>Produto</Th><Th className="text-right">Unidades</Th><Th className="text-right">Valor</Th></tr></thead>
            <tbody>{d.sell_in.by_sku.slice(0, 10).map((x) => <tr key={x.sku}><Td className="font-mono text-xs">{x.sku}</Td><Td>{x.product}</Td><Td className="text-right tabular">{formatNumber(x.units)}</Td><Td className="text-right tabular">{formatCents(x.total_cents)}</Td></tr>)}</tbody></Table>}
      </Card>
    </div>
  );
}
