"use client";

import { useMemo, useState } from "react";
import { Loader2, Minus, Plus, Search } from "lucide-react";
import { Button, Field, Input, Textarea } from "@/components/ui/primitives";
import { formatCents } from "@/lib/utils";

export type CartProduct = { id: string; sku: string; name: string; unit: string; category?: string | null; price_cents: number; min_order_qty: number; in_stock?: boolean };

/** Carrinho de pedido. O preço exibido é informativo — o servidor recalcula tudo. */
export function OrderCart({ products, creditCents = 0, pending, onSubmit, submitLabel = "Enviar pedido" }: {
  products: CartProduct[]; creditCents?: number; pending: boolean; submitLabel?: string;
  onSubmit: (items: { product_id: string; quantity: number }[], notes: string, credit: number) => void;
}) {
  const [qty, setQty] = useState<Record<string, number>>({});
  const [q, setQ] = useState("");
  const [notes, setNotes] = useState("");
  const [useCredit, setUseCredit] = useState(false);
  const list = useMemo(() => products.filter((p) => !q || `${p.name} ${p.sku} ${p.category ?? ""}`.toLowerCase().includes(q.toLowerCase())), [products, q]);
  const items = Object.entries(qty).filter(([, n]) => n > 0).map(([product_id, quantity]) => ({ product_id, quantity }));
  const subtotal = items.reduce((s, i) => s + (products.find((p) => p.id === i.product_id)?.price_cents ?? 0) * i.quantity, 0);
  const credit = useCredit ? Math.min(creditCents, subtotal) : 0;
  const set = (p: CartProduct, n: number) => setQty({ ...qty, [p.id]: n <= 0 ? 0 : Math.max(n, p.min_order_qty) });
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <div>
        <div className="relative mb-3"><Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar produto ou SKU" className="pl-8" /></div>
        <ul className="divide-y rounded-2xl border bg-surface">
          {list.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0"><p className="truncate text-sm font-medium">{p.name}</p>
                <p className="text-xs text-muted">{p.sku} · {formatCents(p.price_cents)}/{p.unit}{p.min_order_qty > 1 && ` · mín. ${p.min_order_qty}`}{p.in_stock === false && " · sem estoque"}</p></div>
              <div className="flex items-center gap-1">
                <Button type="button" size="icon" variant="outline" className="size-8" onClick={() => set(p, (qty[p.id] ?? 0) - (qty[p.id] === p.min_order_qty ? p.min_order_qty : 1))} aria-label="Menos"><Minus /></Button>
                <Input className="h-8 w-14 text-center tabular" inputMode="numeric" value={qty[p.id] ?? 0} onChange={(e) => set(p, parseInt(e.target.value, 10) || 0)} />
                <Button type="button" size="icon" variant="outline" className="size-8" onClick={() => set(p, (qty[p.id] ?? 0) + 1)} aria-label="Mais"><Plus /></Button>
              </div>
            </li>
          ))}
          {!list.length && <li className="p-6 text-center text-sm text-muted">Nenhum produto encontrado.</li>}
        </ul>
      </div>
      <div className="h-fit rounded-2xl border bg-surface p-4 lg:sticky lg:top-20">
        <p className="font-semibold">Resumo</p>
        <ul className="mt-3 grid gap-1 text-sm">{items.map((i) => { const p = products.find((x) => x.id === i.product_id)!; return <li key={i.product_id} className="flex justify-between gap-2"><span className="truncate">{i.quantity}× {p.name}</span><span className="tabular">{formatCents(p.price_cents * i.quantity)}</span></li>; })}</ul>
        {!items.length && <p className="mt-2 text-sm text-muted">Adicione produtos.</p>}
        {creditCents > 0 && <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={useCredit} onChange={(e) => setUseCredit(e.target.checked)} className="accent-forest" />Usar crédito ({formatCents(creditCents)})</label>}
        <div className="mt-3 border-t pt-3 text-sm">
          {credit > 0 && <p className="flex justify-between text-success"><span>Crédito</span><span>−{formatCents(credit)}</span></p>}
          <p className="flex justify-between font-semibold"><span>Total</span><span className="tabular">{formatCents(subtotal - credit)}</span></p>
        </div>
        <Field label="Observações" className="mt-3"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} /></Field>
        <Button className="mt-3 w-full" disabled={!items.length || pending} onClick={() => onSubmit(items, notes, credit)}>{pending && <Loader2 className="animate-spin" />}{submitLabel}</Button>
        <p className="mt-2 text-[11px] text-muted">Preços confirmados pelo distribuidor na aprovação.</p>
      </div>
    </div>
  );
}
