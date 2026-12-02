import Link from "next/link";
import { Users, UserCheck, UserX, Repeat, Sparkles, Gift, Coins, Megaphone, Receipt, ArrowRight, PiggyBank } from "lucide-react";
import { getOrgContext } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { Button, Card, CardHeader, PageHeader, StatCard } from "@/components/ui/primitives";
import { TrendChart } from "@/components/charts/area-chart";
import { formatCents, formatNumber } from "@/lib/utils";
import { PRODUCT_LABEL } from "@/lib/navigation";
import { IndustryDashboard, SupplyDashboard } from "@/components/dashboards/supply-industry";

type Dash = {
  revenue_cents: number | null; sales_count: number; customers_total: number; customers_active: number; customers_inactive: number;
  customers_never_bought: number; repurchase_rate: number | null; points_distributed: number; redemptions: number;
  cashback_granted_cents: number; campaigns_active: number; series: { day: string; revenue_cents: number | null; sales: number }[];
};

export default async function Dashboard({ params }: { params: Promise<{ org: string }> }) {
  const { org: slug } = await params;
  const ctx = await getOrgContext(slug);
  const first = ctx.fullName.split(" ")[0];

  if (ctx.org.product !== "business") {
    const supabase = await createClient();
    const isSupply = ctx.org.product === "supply";
    const { data, error } = isSupply
      ? await supabase.rpc("supply_dashboard", { p_org: ctx.org.id, p_days: 30 })
      : await supabase.rpc("industry_dashboard", { p_org: ctx.org.id });
    return (
      <>
        <PageHeader title={`Olá, ${first}`} description={`${PRODUCT_LABEL[ctx.org.product]} · últimos 30 dias`}
          actions={isSupply && ctx.permissions.has("orders.create") && ctx.accessLevel === "full" && <Button asChild><Link href={`/app/${slug}/pedidos?novo=1`}><Receipt />Novo pedido</Link></Button>} />
        {error || !data ? <Card className="p-6 text-sm text-muted">Você não tem acesso aos indicadores desta organização.</Card>
          : isSupply ? <SupplyDashboard d={data as never} slug={slug} /> : <IndustryDashboard d={data as never} slug={slug} />}
      </>
    );
  }

  const supabase = await createClient();
  const [{ data, error }, { data: ps }] = await Promise.all([
    supabase.rpc("business_dashboard", { p_org: ctx.org.id, p_days: 30 }),
    ctx.features.has("module.purchasing") ? supabase.rpc("purchasing_summary", { p_org: ctx.org.id, p_days: 30 }) : Promise.resolve({ data: null }),
  ]);
  const d = data as Dash | null;
  const purchasing = ps as { savings_cents: number; open_quotations: number } | null;
  const canOperate = ctx.permissions.has("rewards.operate") && ctx.features.has("module.loyalty");

  return (
    <>
      <PageHeader
        title={`Olá, ${first}`}
        description={`Últimos 30 dias em ${ctx.org.trade_name}.`}
        actions={canOperate && <Button asChild><Link href={`/app/${slug}/balcao`}><Receipt />Lançar compra</Link></Button>}
      />
      {error || !d ? (
        <Card className="p-6 text-sm text-muted">Você não tem acesso aos indicadores desta organização.</Card>
      ) : (
        <div className="grid gap-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {d.revenue_cents !== null && <StatCard label="Faturamento registrado" value={formatCents(d.revenue_cents)} hint={`${formatNumber(d.sales_count)} compras lançadas`} icon={<Receipt />} />}
            <StatCard label="Clientes cadastrados" value={formatNumber(d.customers_total)} hint={`${formatNumber(d.customers_never_bought)} sem compra ainda`} icon={<Users />} />
            <StatCard label="Clientes ativos" value={formatNumber(d.customers_active)} hint="compraram nos últimos 60 dias" icon={<UserCheck />} />
            <StatCard label="Clientes inativos" value={formatNumber(d.customers_inactive)} hint="sem compra há mais de 60 dias" icon={<UserX />} />
            <StatCard label="Taxa de recompra" value={d.repurchase_rate === null ? "—" : `${String(d.repurchase_rate).replace(".", ",")}%`} hint="clientes com 2+ compras" icon={<Repeat />} />
            <StatCard label="Pontos distribuídos" value={formatNumber(d.points_distributed)} icon={<Sparkles />} />
            <StatCard label="Recompensas resgatadas" value={formatNumber(d.redemptions)} icon={<Gift />} />
            {d.revenue_cents !== null && <StatCard label="Ticket médio" value={formatCents(d.sales_count ? Math.round(d.revenue_cents / d.sales_count) : 0)} />}
            {purchasing && <StatCard label="Economia nas compras" value={formatCents(purchasing.savings_cents)} hint={`${purchasing.open_quotations} cotação(ões) aberta(s)`} icon={<PiggyBank />} />}
            <StatCard label="Campanhas ativas" value={formatNumber(d.campaigns_active)} icon={<Megaphone />} />
            {ctx.features.has("module.cashback")
              ? <StatCard label="Cashback concedido" value={formatCents(d.cashback_granted_cents)} icon={<Coins />} />
              : null}
          </div>
          <Card>
            <CardHeader title={d.revenue_cents !== null ? "Faturamento registrado por dia" : "Compras lançadas por dia"}
              description="Somente compras lançadas no VOLTA+ — não substitui seu sistema fiscal." />
            <div className="px-3 pb-4">
              <TrendChart data={d.series} valueKey={d.revenue_cents !== null ? "revenue_cents" : "sales"} format={d.revenue_cents !== null ? "currency" : "number"} />
            </div>
          </Card>
          {d.customers_total === 0 && (
            <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div>
                <p className="font-medium">Comece cadastrando seus clientes</p>
                <p className="text-sm text-muted">Depois, lance compras no Balcão para distribuir pontos automaticamente.</p>
              </div>
              <Button asChild variant="accent"><Link href={`/app/${slug}/clientes`}>Ir para clientes <ArrowRight /></Link></Button>
            </Card>
          )}
        </div>
      )}
    </>
  );
}
