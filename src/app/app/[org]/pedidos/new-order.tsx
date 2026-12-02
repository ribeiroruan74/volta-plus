"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Field, NativeSelect } from "@/components/ui/primitives";
import { OrderCart, type CartProduct } from "@/components/supply/order-cart";
import { newIdempotencyKey } from "@/lib/utils";
import { createOrder } from "../_supply/actions";

export function NewOrder({ orgId, slug, accounts, products }: { orgId: string; slug: string; accounts: { id: string; trade_name: string; discount_pct: number; credit: number }[]; products: CartProduct[] }) {
  const [acc, setAcc] = useState("");
  const [key, setKey] = useState(() => newIdempotencyKey("order"));
  const [pending, start] = useTransition();
  const router = useRouter();
  const a = accounts.find((x) => x.id === acc);
  const priced = products.map((p) => ({ ...p, price_cents: Math.round(p.price_cents * (1 - (a?.discount_pct ?? 0) / 100)) }));
  return (
    <div className="grid gap-4">
      <Field label="Cliente"><NativeSelect value={acc} onChange={(e) => setAcc(e.target.value)}><option value="">Selecione o estabelecimento</option>
        {accounts.map((x) => <option key={x.id} value={x.id}>{x.trade_name}{x.discount_pct > 0 ? ` (−${x.discount_pct}%)` : ""}</option>)}</NativeSelect></Field>
      {a && <OrderCart key={a.id} products={priced} creditCents={a.credit} pending={pending} onSubmit={(items, notes, credit) => start(async () => {
        const r = await createOrder(orgId, slug, a.id, items, notes, key, credit);
        if (r.ok) { toast.success(r.message); setKey(newIdempotencyKey("order")); router.push(`/app/${slug}/pedidos`); router.refresh(); } else toast.error(r.error);
      })} />}
    </div>
  );
}
