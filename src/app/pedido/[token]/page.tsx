import { notFound, redirect } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { Badge, Card } from "@/components/ui/primitives";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { formatCents, formatDate } from "@/lib/utils";
import type { CartProduct } from "@/components/supply/order-cart";
import { PortalCart } from "./portal-cart";

export const metadata = { title: "Catálogo e pedidos", robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!isSupabaseConfigured) redirect("/configuracao");
  if (!/^[0-9a-f]{48}$/.test(token)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_catalog_by_token", { p_token: token });
  if (!data) notFound();
  const c = data as { distributor: string; account: string | null; can_order: boolean; payment_terms: string | null; credit_cents: number; products: CartProduct[];
    orders: { number: number; status: string; total_cents: number; created_at: string }[] | null };
  const ST: Record<string, string> = { submitted: "Em análise", approved: "Aprovado", rejected: "Recusado", delivered: "Entregue", canceled: "Cancelado" };
  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3"><Logo /><span className="text-sm text-muted">{c.distributor}</span></div>
      <h1 className="mt-8 text-2xl font-semibold tracking-[-0.03em]">{c.account ? `Olá, ${c.account}` : `Catálogo ${c.distributor}`}</h1>
      <p className="mt-1 text-sm text-muted">{c.account ? `Preços já com suas condições comerciais${c.payment_terms ? ` · pagamento ${c.payment_terms}` : ""}.` : "Preços de tabela. Peça ao distribuidor seu link de pedidos."}</p>
      <div className="mt-6">
        {c.can_order ? <PortalCart token={token} products={c.products} credit={c.credit_cents} /> : (
          <Card><ul className="divide-y">{c.products.map((p) => (
            <li key={p.id} className="flex justify-between px-4 py-3 text-sm"><span><b className="font-medium">{p.name}</b> <span className="text-muted">{p.sku}</span></span><span className="tabular">{formatCents(p.price_cents)}/{p.unit}</span></li>))}</ul></Card>
        )}
      </div>
      {!!c.orders?.length && (
        <Card className="mt-8 p-4"><p className="mb-2 font-semibold">Seus últimos pedidos</p>
          <ul className="grid gap-1 text-sm">{c.orders.map((o) => <li key={o.number} className="flex justify-between"><span>nº {o.number} · {formatDate(o.created_at)}</span><span>{formatCents(o.total_cents)} <Badge>{ST[o.status] ?? o.status}</Badge></span></li>)}</ul></Card>
      )}
    </main>
  );
}
