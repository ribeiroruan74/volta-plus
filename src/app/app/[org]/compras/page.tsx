import Link from "next/link";
import { ShoppingCart, TrendingUp } from "lucide-react";
import { getOrgContext, requireFeature, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, CardHeader, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { ActionButton } from "@/components/crud/action-button";
import { formatCents, formatDate } from "@/lib/utils";
import { setPurchaseOrderStatus } from "../_compras/actions";

const PO: Record<string, [string, "neutral" | "warning" | "success" | "outline"]> = { draft: ["Rascunho", "neutral"], sent: ["Enviado", "warning"], received: ["Recebido", "success"], canceled: ["Cancelado", "outline"] };

export default async function Page({ params }: { params: Promise<{ org: string }> }) {
  const { org: slug } = await params;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "purchasing.view");
  requireFeature(ctx, "module.purchasing");
  const supabase = await createClient();
  const [{ data: orders }, { data: alerts }, { data: history }] = await Promise.all([
    supabase.from("purchase_orders").select("id, number, status, total_cents, created_at, received_at, quotation_id, suppliers(name), purchase_order_items(quantity, unit_price_cents, purchase_products(name, unit))")
      .eq("organization_id", ctx.org.id).order("created_at", { ascending: false }).limit(100),
    supabase.from("price_alerts").select("*").eq("organization_id", ctx.org.id).order("purchased_at", { ascending: false }).limit(20),
    supabase.from("price_history").select("id, unit_price_cents, previous_price_cents, variation_pct, purchased_at, purchase_products(name, unit), suppliers(name)")
      .eq("organization_id", ctx.org.id).order("purchased_at", { ascending: false }).limit(50),
  ]);
  const can = ctx.permissions.has("purchasing.manage") && ctx.accessLevel === "full";
  return (
    <>
      <PageHeader title="Pedidos e preços" description="Pedidos de compra, recebimentos e evolução de preço por fornecedor. O VOLTA+ não emite nem lê notas fiscais." />
      {!!alerts?.length && (
        <Card className="mb-6 border-warning/40">
          <CardHeader title="Alertas de aumento de preço" description="Itens que subiram 5% ou mais em relação à compra anterior do mesmo fornecedor." />
          <Table><tbody>{alerts.map((a) => (
            <tr key={a.id}><Td className="font-medium"><TrendingUp className="mr-1.5 inline size-4 text-warning" />{a.product_name}</Td><Td className="text-muted">{a.supplier_name}</Td>
              <Td className="text-right tabular">{formatCents(a.previous_price_cents)} → <b>{formatCents(a.unit_price_cents)}</b>/{a.unit}</Td>
              <Td className="text-right"><Badge tone="warning">+{String(a.variation_pct).replace(".", ",")}%</Badge></Td><Td className="text-muted">{formatDate(a.purchased_at)}</Td></tr>
          ))}</tbody></Table>
        </Card>
      )}
      <Card>
        <CardHeader title="Pedidos de compra" description="Gerados ao escolher o vencedor de uma cotação." />
        {!orders?.length ? <EmptyState icon={<ShoppingCart />} title="Nenhum pedido" description="Conclua uma cotação para gerar o primeiro pedido." /> : (
          <Table>
            <thead><tr><Th>Nº</Th><Th>Fornecedor</Th><Th>Itens</Th><Th className="text-right">Total</Th><Th>Status</Th><Th /></tr></thead>
            <tbody>{orders.map((o) => {
              const its = o.purchase_order_items as unknown as { quantity: number; unit_price_cents: number; purchase_products: { name: string; unit: string } }[];
              return (
                <tr key={o.id}>
                  <Td className="tabular font-medium">{o.number}<p className="text-xs font-normal text-muted">{formatDate(o.created_at)}</p></Td>
                  <Td>{(o.suppliers as unknown as { name: string }).name}{o.quotation_id && <Link href={`/app/${slug}/cotacoes/${o.quotation_id}`} className="block text-xs text-muted underline">ver cotação</Link>}</Td>
                  <Td className="text-xs text-muted">{its.map((i) => `${String(i.quantity).replace(".", ",")} ${i.purchase_products.unit} ${i.purchase_products.name}`).join(" · ")}</Td>
                  <Td className="text-right tabular">{formatCents(o.total_cents)}</Td>
                  <Td><Badge tone={PO[o.status][1]}>{PO[o.status][0]}</Badge>{o.received_at && <p className="text-[11px] text-muted">{formatDate(o.received_at)}</p>}</Td>
                  <Td className="text-right whitespace-nowrap">{can && <>
                    {o.status === "draft" && <ActionButton action={setPurchaseOrderStatus.bind(null, ctx.org.id, slug, o.id, "sent")}>Marcar enviado</ActionButton>}
                    {["draft", "sent"].includes(o.status) && <ActionButton variant="accent" action={setPurchaseOrderStatus.bind(null, ctx.org.id, slug, o.id, "received")}>Recebido</ActionButton>}
                    {["draft", "sent"].includes(o.status) && <ActionButton variant="ghost" action={setPurchaseOrderStatus.bind(null, ctx.org.id, slug, o.id, "canceled")}>Cancelar</ActionButton>}
                  </>}</Td>
                </tr>
              );
            })}</tbody>
          </Table>
        )}
      </Card>
      <Card className="mt-6">
        <CardHeader title="Histórico de preços" />
        {!history?.length ? <EmptyState title="Sem histórico ainda" description="Cada pedido recebido registra o preço pago por item e fornecedor." /> : (
          <Table>
            <thead><tr><Th>Produto</Th><Th>Fornecedor</Th><Th className="text-right">Anterior</Th><Th className="text-right">Atual</Th><Th className="text-right">Variação</Th><Th>Data</Th></tr></thead>
            <tbody>{history.map((h) => {
              const p = h.purchase_products as unknown as { name: string; unit: string };
              return (
                <tr key={h.id}><Td>{p.name}</Td><Td className="text-muted">{(h.suppliers as unknown as { name: string }).name}</Td>
                  <Td className="text-right tabular text-muted">{h.previous_price_cents != null ? formatCents(h.previous_price_cents) : "—"}</Td>
                  <Td className="text-right tabular">{formatCents(h.unit_price_cents)}/{p.unit}</Td>
                  <Td className={`text-right tabular ${Number(h.variation_pct) > 0 ? "text-warning" : Number(h.variation_pct) < 0 ? "text-success" : ""}`}>{h.variation_pct != null ? `${Number(h.variation_pct) > 0 ? "+" : ""}${String(h.variation_pct).replace(".", ",")}%` : "—"}</Td>
                  <Td className="text-muted">{formatDate(h.purchased_at)}</Td></tr>
              );
            })}</tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
