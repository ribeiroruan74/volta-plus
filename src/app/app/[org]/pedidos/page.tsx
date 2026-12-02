import Link from "next/link";
import { Plus, ShoppingCart } from "lucide-react";
import { getOrgContext, requireFeature, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { Badge, Button, Card, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { formatCents, formatDateTime } from "@/lib/utils";
import { OSTATUS } from "../_supply/labels";
import { NewOrder } from "./new-order";
import { OrderActions } from "./order-actions";

export default async function Page({ params, searchParams }: { params: Promise<{ org: string }>; searchParams: Promise<{ status?: string; novo?: string }> }) {
  const { org: slug } = await params;
  const sp = await searchParams;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "orders.view");
  requireFeature(ctx, "module.orders");
  const supabase = await createClient();
  const canCreate = ctx.permissions.has("orders.create") && ctx.accessLevel === "full";

  if (sp.novo && canCreate) {
    const [{ data: accounts }, { data: products }] = await Promise.all([
      supabase.from("b2b_accounts").select("id, trade_name, discount_pct").eq("organization_id", ctx.org.id).neq("status", "blocked").order("trade_name"),
      supabase.from("products").select("id, sku, name, unit, price_cents, min_order_qty, stock, product_categories(name)").eq("organization_id", ctx.org.id).eq("is_active", true).order("name"),
    ]);
    const credits = await Promise.all((accounts ?? []).map((a) => supabase.rpc("account_credit_balance", { p_account: a.id })));
    return (
      <>
        <PageHeader title="Novo pedido" description="Preços e créditos são recalculados no servidor." actions={<Button asChild variant="ghost"><Link href={`/app/${slug}/pedidos`}>Voltar</Link></Button>} />
        <NewOrder orgId={ctx.org.id} slug={slug} accounts={(accounts ?? []).map((a, i) => ({ ...a, discount_pct: Number(a.discount_pct), credit: (credits[i].data as number) ?? 0 }))}
          products={(products ?? []).map((p) => ({ ...p, category: (p.product_categories as unknown as { name: string } | null)?.name, in_stock: p.stock == null || p.stock > 0 }))} />
      </>
    );
  }

  let q = supabase.from("orders").select("id, number, status, source, total_cents, created_at, rejection_reason, b2b_accounts(id, trade_name), representatives(name), order_items(quantity)")
    .eq("organization_id", ctx.org.id).order("created_at", { ascending: false }).limit(200);
  if (sp.status && OSTATUS[sp.status]) q = q.eq("status", sp.status);
  const { data } = await q;
  const canApprove = ctx.permissions.has("orders.approve") && ctx.accessLevel === "full";
  return (
    <>
      <PageHeader title="Pedidos" description="Pedidos da equipe e do portal. Aprovação respeita o limite comercial de cada cliente."
        actions={canCreate && <Button asChild><Link href={`/app/${slug}/pedidos?novo=1`}><Plus />Novo pedido</Link></Button>} />
      <div className="mb-3 flex flex-wrap gap-1.5">
        {[["", "Todos"], ...Object.entries(OSTATUS).filter(([k]) => k !== "draft").map(([k, v]) => [k, v[0]])].map(([k, l]) => (
          <Link key={k} href={`/app/${slug}/pedidos${k ? `?status=${k}` : ""}`}><Badge tone={(sp.status ?? "") === k ? "lime" : "outline"} className="px-2 py-1">{l}</Badge></Link>))}
      </div>
      <Card>
        {!data?.length ? <EmptyState icon={<ShoppingCart />} title="Nenhum pedido" /> : (
          <Table>
            <thead><tr><Th>Nº</Th><Th>Cliente</Th><Th>Representante</Th><Th className="text-right">Itens</Th><Th className="text-right">Total</Th><Th>Status</Th><Th /></tr></thead>
            <tbody>{data.map((o) => {
              const a = o.b2b_accounts as unknown as { id: string; trade_name: string };
              return (
                <tr key={o.id}>
                  <Td className="tabular font-medium">{o.number}<p className="text-[11px] font-normal text-muted">{formatDateTime(o.created_at)}{o.source === "portal" && " · portal"}</p></Td>
                  <Td><Link className="hover:underline" href={`/app/${slug}/b2b/${a.id}`}>{a.trade_name}</Link></Td>
                  <Td className="text-muted">{(o.representatives as unknown as { name: string } | null)?.name ?? "—"}</Td>
                  <Td className="text-right tabular">{(o.order_items as { quantity: number }[]).reduce((s, i) => s + i.quantity, 0)}</Td>
                  <Td className="text-right tabular">{formatCents(o.total_cents)}</Td>
                  <Td><Badge tone={OSTATUS[o.status][1]}>{OSTATUS[o.status][0]}</Badge>{o.rejection_reason && <p className="text-[11px] text-muted">{o.rejection_reason}</p>}</Td>
                  <Td><OrderActions slug={slug} id={o.id} status={o.status} canApprove={canApprove} /></Td>
                </tr>
              );
            })}</tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
