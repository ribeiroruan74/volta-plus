"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { OrderCart, type CartProduct } from "@/components/supply/order-cart";
import { newIdempotencyKey } from "@/lib/utils";
import { sendPortalOrder } from "./actions";

export function PortalCart({ token, products, credit }: { token: string; products: CartProduct[]; credit: number }) {
  const [pending, start] = useTransition();
  const [key, setKey] = useState(() => newIdempotencyKey("p"));
  const [sent, setSent] = useState<number | null>(null);
  const router = useRouter();
  if (sent) return <div className="rounded-2xl bg-lime/40 p-6 dark:bg-lime/10"><p className="font-semibold">Pedido nº {sent} enviado.</p><p className="text-sm text-muted">O distribuidor vai analisar e confirmar.</p>
    <button className="mt-3 text-sm underline" onClick={() => { setSent(null); setKey(newIdempotencyKey("p")); router.refresh(); }}>Fazer outro pedido</button></div>;
  return <OrderCart products={products} creditCents={credit} pending={pending} onSubmit={(items, notes, c) => start(async () => {
    const r = await sendPortalOrder(token, items, notes, key, c);
    if (r.ok && r.data) setSent(r.data); else if (!r.ok) toast.error(r.error);
  })} />;
}
