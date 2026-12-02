"use server";

import { createClient } from "@/lib/supabase/server";
import { dbError, type ActionResult } from "@/lib/actions";
import { parseBRLToCents } from "@/lib/utils";

export async function submitResponse(token: string, items: { item_id: string; price: string; description: string }[],
  terms: string, delivery: string, freight: string, notes: string): Promise<ActionResult> {
  const parsed = items.map((i) => ({ item_id: i.item_id, unit_price_cents: i.price.trim() ? parseBRLToCents(i.price) : null, offered_description: i.description.slice(0, 300) }));
  if (parsed.some((p, idx) => items[idx].price.trim() && p.unit_price_cents == null)) return { ok: false, error: "Há preço inválido. Use o formato 12,50." };
  if (parsed.every((p) => p.unit_price_cents == null)) return { ok: false, error: "Informe o preço de pelo menos um item." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_quotation_response", {
    p_token: token, p_items: parsed, p_payment_terms: terms.slice(0, 200) || null,
    p_delivery_days: delivery ? Math.max(0, Math.min(365, parseInt(delivery, 10) || 0)) : null,
    p_freight_cents: parseBRLToCents(freight || "0") ?? 0, p_notes: notes.slice(0, 2000) || null,
  });
  if (error) return dbError(error);
  return { ok: true, message: "Proposta enviada. Você pode alterá-la enquanto a cotação estiver aberta." };
}
