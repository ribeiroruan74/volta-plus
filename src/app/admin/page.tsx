import { Building2, CircleDollarSign, TrendingDown, Users, Sparkles, UserPlus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Card, CardHeader, PageHeader, StatCard, Table, Td, Th } from "@/components/ui/primitives";
import { formatCents, formatNumber } from "@/lib/utils";

type M = {
  organizations_total: number; organizations_active: number; organizations_canceled: number; trialing: number; mrr_cents: number;
  new_last_30d: number; canceled_last_30d: number; active_users_30d: number;
  plan_distribution: { product: string; code: string; name: string; total: number }[];
};

export default async function Page() {
  const supabase = await createClient();
  const [{ data }, { data: usage }] = await Promise.all([supabase.rpc("platform_metrics"), supabase.rpc("platform_usage")]);
  const m = data as M;
  const u = usage as { past_due: number; campaigns_active: number; points_30d: number; redemptions_30d: number; cashback_30d_cents: number; orders_30d: number; quotations_30d: number; consumers: number };
  const paying = m.organizations_active - m.trialing;
  const churn = m.organizations_active + m.canceled_last_30d > 0 ? (100 * m.canceled_last_30d) / (m.organizations_active + m.canceled_last_30d) : 0;
  const PRODUCT: Record<string, string> = { business: "Business", supply: "Supply", industry: "Industry" };
  return (
    <>
      <PageHeader title="Operação VOLTA+" description="Organizações de demonstração não entram nas métricas. Dados privados das empresas não são exibidos aqui." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="MRR" value={formatCents(m.mrr_cents)} hint="assinaturas ativas e pendentes" icon={<CircleDollarSign />} />
        <StatCard label="ARR" value={formatCents(m.mrr_cents * 12)} hint="MRR × 12" />
        <StatCard label="Ticket médio" value={formatCents(paying > 0 ? Math.round(m.mrr_cents / paying) : 0)} hint={`${paying} pagantes`} />
        <StatCard label="Churn (30 dias)" value={`${churn.toFixed(1).replace(".", ",")}%`} hint={`${m.canceled_last_30d} cancelamentos`} icon={<TrendingDown />} />
        <StatCard label="Empresas cadastradas" value={formatNumber(m.organizations_total)} icon={<Building2 />} />
        <StatCard label="Empresas ativas" value={formatNumber(m.organizations_active)} hint={`${m.trialing} em teste`} />
        <StatCard label="Novas (30 dias)" value={formatNumber(m.new_last_30d)} icon={<UserPlus />} />
        <StatCard label="Usuários com acesso" value={formatNumber(m.active_users_30d)} icon={<Users />} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Inadimplentes" value={<a href="/admin/organizacoes?status=past_due" className="hover:underline">{u.past_due}</a>} hint="pendentes ou suspensas" />
        <StatCard label="Campanhas ativas" value={formatNumber(u.campaigns_active)} />
        <StatCard label="Pontos distribuídos (30d)" value={formatNumber(u.points_30d)} hint={`${u.redemptions_30d} resgates · ${formatCents(u.cashback_30d_cents)} cashback`} />
        <StatCard label="Pedidos B2B · cotações (30d)" value={`${formatNumber(u.orders_30d)} · ${formatNumber(u.quotations_30d)}`} hint={`${formatNumber(u.consumers)} consumidores com carteira`} />
      </div>
      <Card className="mt-6">
        <CardHeader title="Distribuição de planos" />
        <Table>
          <thead><tr><Th>Produto</Th><Th>Plano</Th><Th className="text-right">Assinaturas</Th><Th className="w-1/2" /></tr></thead>
          <tbody>{m.plan_distribution.map((p) => {
            const max = Math.max(1, ...m.plan_distribution.map((x) => x.total));
            return (
              <tr key={p.product + p.code}><Td>{PRODUCT[p.product]}</Td><Td>{p.name}</Td><Td className="text-right tabular">{p.total}</Td>
                <Td><div className="h-2 rounded-full bg-surface-2"><div className="h-2 rounded-full bg-[#7bbf3a]" style={{ width: `${(100 * p.total) / max}%` }} /></div></Td></tr>
            );
          })}</tbody>
        </Table>
      </Card>
      <p className="mt-4 flex items-center gap-1.5 text-xs text-muted"><Sparkles className="size-3.5" />Volumes de uso são agregados e excluem empresas de demonstração.</p>
    </>
  );
}
