"use server";

import { createClient } from "@/lib/supabase/server";
import { dbError, type ActionResult } from "@/lib/actions";

export async function sendPortalOrder(token: string, items: { product_id: string; quantity: number }[], notes: string, key: string, credit: number): Promise<ActionResult<number>> {
  if (!/^[0-9a-f]{48}$/.test(token) || !items.length || items.length > 300) return { ok: false, error: "Pedido inválido." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_portal_order", { p_token: token, p_items: items, p_notes: notes.slice(0, 2000), p_idempotency_key: key, p_use_credit_cents: credit });
  if (error) return dbError(error);
  return { ok: true, data: data as number };
}
