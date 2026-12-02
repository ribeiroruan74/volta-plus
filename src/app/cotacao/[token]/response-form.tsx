"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button, Field, Input, Textarea } from "@/components/ui/primitives";
import { formatCents } from "@/lib/utils";
import { submitResponse } from "./actions";

export type QItem = { id: string; product: string; unit: string; quantity: number; notes: string; unit_price_cents: number | null; offered_description: string | null };
const r = (c: number | null) => (c == null ? "" : (c / 100).toFixed(2).replace(".", ","));

export function SupplierResponseForm({ token, q }: { token: string; q: { items: QItem[]; payment_terms: string | null; delivery_days: number | null; freight_cents: number; supplier_notes: string | null; responded_at: string | null } }) {
  const [vals, setVals] = useState(q.items.map((i) => ({ item_id: i.id, price: r(i.unit_price_cents), description: i.offered_description ?? "" })));
  const [terms, setTerms] = useState(q.payment_terms ?? "");
  const [delivery, setDelivery] = useState(q.delivery_days?.toString() ?? "");
  const [freight, setFreight] = useState(r(q.freight_cents));
  const [notes, setNotes] = useState(q.supplier_notes ?? "");
  const [pending, start] = useTransition();
  const [done, setDone] = useState(Boolean(q.responded_at));
  const total = q.items.reduce((a, i, idx) => {
    const c = Number(vals[idx].price.replace(/\./g, "").replace(",", ".")); return a + (Number.isFinite(c) ? Math.round(c * 100) * i.quantity : 0);
  }, 0) + Math.round((Number(freight.replace(",", ".")) || 0) * 100);
  const set = (idx: number, k: "price" | "description", v: string) => setVals(vals.map((x, i) => (i === idx ? { ...x, [k]: v } : x)));
  return (
    <div className="grid gap-5">
      {done && <p className="rounded-lg bg-lime/40 px-3 py-2 text-sm dark:bg-lime/10">Proposta recebida. Pode ajustar e reenviar enquanto a cotação estiver aberta.</p>}
      <div className="grid gap-3">
        {q.items.map((i, idx) => (
          <div key={i.id} className="grid gap-2 rounded-xl border p-3 sm:grid-cols-[1fr_140px]">
            <div><p className="font-medium">{i.product}</p><p className="text-xs text-muted">{String(i.quantity).replace(".", ",")} {i.unit}{i.notes && ` · ${i.notes}`}</p>
              <Input className="mt-2 h-8 text-xs" placeholder="Marca / descrição do item ofertado (opcional)" value={vals[idx].description} onChange={(e) => set(idx, "description", e.target.value)} /></div>
            <Field label={`Preço por ${i.unit} (R$)`}><Input inputMode="decimal" placeholder="não cotar" value={vals[idx].price} onChange={(e) => set(idx, "price", e.target.value)} /></Field>
          </div>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Condição de pagamento"><Input value={terms} onChange={(e) => setTerms(e.target.value)} placeholder="Ex.: 28 dias" /></Field>
        <Field label="Prazo de entrega (dias)"><Input type="number" min={0} value={delivery} onChange={(e) => setDelivery(e.target.value)} /></Field>
        <Field label="Frete (R$)"><Input inputMode="decimal" value={freight} onChange={(e) => setFreight(e.target.value)} /></Field>
      </div>
      <Field label="Observações"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      <div className="flex items-center justify-between border-t pt-4">
        <p className="text-sm text-muted">Total estimado: <b className="text-foreground tabular">{formatCents(total)}</b></p>
        <Button size="lg" disabled={pending} onClick={() => start(async () => {
          const res = await submitResponse(token, vals, terms, delivery, freight, notes);
          if (res.ok) { toast.success(res.message); setDone(true); } else toast.error(res.error);
        })}>{pending && <Loader2 className="animate-spin" />}Enviar proposta</Button>
      </div>
    </div>
  );
}
