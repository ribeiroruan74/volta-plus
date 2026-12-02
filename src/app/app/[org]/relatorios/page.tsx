import { getOrgContext, requireFeature, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { Card, CardHeader, EmptyState, Input, Button, PageHeader, StatCard, Table, Td, Th } from "@/components/ui/primitives";
import { formatCents, formatNumber } from "@/lib/utils";

type S = { total_cents: number; units: number; distributors_sharing: number; distributors_active: number;
  by_sku: { sku: string; product: string; units: number; total_cents: number }[]; by_distributor: { distributor: string; units: number; total_cents: number }[];
  by_region: { region: string; units: number; total_cents: number }[] };

export default async function Page({ params, searchParams }: { params: Promise<{ org: string }>; searchParams: Promise<{ de?: string; ate?: string }> }) {
  const { org: slug } = await params;
  const sp = await searchParams;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "distributors.view");
  requireFeature(ctx, "module.reports");
  const to = sp.ate ?? new Date().toISOString().slice(0, 10);
  const from = sp.de ?? new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
  const supabase = await createClient();
  const { data } = await supabase.rpc("industry_sell_in", { p_industry: ctx.org.id, p_from: from, p_to: to });
  const s = data as S;
  const share = (v: number) => (s.total_cents ? `${((v / s.total_cents) * 100).toFixed(1).replace(".", ",")}%` : "—");
  return (
    <>
      <PageHeader title="Sell-in e relatórios" description="Vendas dos distribuidores para os estabelecimentos, somente dos SKUs mapeados e dos parceiros que liberaram os dados. Sell-out depende de dados do varejo, ainda não disponíveis." />
      <form className="mb-6 flex flex-wrap items-end gap-2">
        <label className="text-xs text-muted">De<Input type="date" name="de" defaultValue={from} className="mt-1" /></label>
        <label className="text-xs text-muted">Até<Input type="date" name="ate" defaultValue={to} className="mt-1" /></label>
        <Button variant="outline">Aplicar</Button>
      </form>
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Sell-in" value={formatCents(s.total_cents)} />
        <StatCard label="Unidades" value={formatNumber(s.units)} />
        <StatCard label="Distribuidores na base" value={`${s.distributors_sharing} de ${s.distributors_active}`} hint="com vendas por SKU liberadas" />
        <StatCard label="SKUs vendidos" value={s.by_sku.length} />
      </div>
      {!s.by_sku.length ? <Card><EmptyState title="Sem dados no período" description="É preciso parceria ativa, compartilhamento de vendas por SKU e produtos mapeados pelo distribuidor." /></Card> : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="lg:col-span-2"><CardHeader title="Resultados por SKU" />
            <Table><thead><tr><Th>SKU</Th><Th>Produto</Th><Th className="text-right">Unidades</Th><Th className="text-right">Valor</Th><Th className="text-right">Part.</Th></tr></thead>
              <tbody>{s.by_sku.map((x) => <tr key={x.sku}><Td className="font-mono text-xs">{x.sku}</Td><Td>{x.product}</Td><Td className="text-right tabular">{formatNumber(x.units)}</Td><Td className="text-right tabular">{formatCents(x.total_cents)}</Td><Td className="text-right tabular text-muted">{share(x.total_cents)}</Td></tr>)}</tbody></Table></Card>
          <Card><CardHeader title="Por distribuidor" />
            <Table><tbody>{s.by_distributor.map((x) => <tr key={x.distributor}><Td>{x.distributor}</Td><Td className="text-right tabular">{formatCents(x.total_cents)}</Td><Td className="text-right tabular text-muted">{share(x.total_cents)}</Td></tr>)}</tbody></Table></Card>
          <Card><CardHeader title="Por região (UF)" description="Somente distribuidores que liberaram vendas por região." />
            {!s.by_region.length ? <EmptyState title="Nenhum distribuidor liberou região" /> :
              <Table><tbody>{s.by_region.map((x) => <tr key={x.region}><Td>{x.region}</Td><Td className="text-right tabular">{formatCents(x.total_cents)}</Td><Td className="text-right tabular">{formatNumber(x.units)} un</Td></tr>)}</tbody></Table>}</Card>
        </div>
      )}
    </>
  );
}
