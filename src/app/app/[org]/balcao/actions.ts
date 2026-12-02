"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { dbError, zodError, type ActionResult } from "@/lib/actions";
import { onlyDigits, parseBRLToCents } from "@/lib/utils";

export type FoundCustomer = { id: string; name: string; phone: string | null; email: string | null; points: number; cashback_cents: number };

export async function findCustomers(orgId: string, term: string): Promise<FoundCustomer[]> {
  const t = term.trim();
  if (t.length < 2) return [];
  const supabase = await createClient();
  let ids: string[] = [];
  // Código do cartão digital (10 caracteres hex)
  if (/^[0-9a-f]{10}$/i.test(t)) {
    const { data } = await supabase.rpc("find_customer_by_card", { p_org: orgId, p_card_code: t });
    if (data) ids = [data as string];
  }
  if (!ids.length) {
    const clean = t.replace(/[%,()]/g, " ");
    const digits = onlyDigits(clean);
    const { data } = await supabase.from("customers").select("id").eq("organization_id", orgId).is("anonymized_at", null)
      .or([`name.ilike.%${clean}%`, `email.ilike.%${clean}%`, digits.length >= 4 ? `phone.ilike.%${digits}%` : null].filter(Boolean).join(","))
      .limit(8);
    ids = (data ?? []).map((d) => d.id);
  }
  if (!ids.length) return [];
  const [{ data: cs }, { data: bs }] = await Promise.all([
    supabase.from("customers").select("id, name, phone, email").in("id", ids),
    supabase.from("customer_balances").select("customer_id, points_balance, cashback_balance_cents").in("customer_id", ids),
  ]);
  const b = new Map((bs ?? []).map((x) => [x.customer_id, x]));
  return (cs ?? []).map((c) => ({ ...c, points: b.get(c.id)?.points_balance ?? 0, cashback_cents: b.get(c.id)?.cashback_balance_cents ?? 0 }));
}

const saleSchema = z.object({
  org_id: z.string().uuid(), slug: z.string(), customer_id: z.string().uuid({ message: "Selecione o cliente" }),
  amount: z.string().transform((v, c) => {
    const cents = parseBRLToCents(v);
    if (!cents || cents <= 0) { c.addIssue({ code: "custom", message: "Valor inválido" }); return z.NEVER; }
    return cents;
  }),
  coupon: z.string().trim().toUpperCase().optional(),
  cashback: z.string().optional().transform((v) => (v ? parseBRLToCents(v) ?? 0 : 0)),
  external_ref: z.string().trim().max(60).optional(),
  idempotency_key: z.string().min(8),
});

export type SaleResult = { points: number; cashback_cents: number; discount_cents: number; duplicate: boolean };

export async function registerSale(_: ActionResult<SaleResult> | null, fd: FormData): Promise<ActionResult<SaleResult>> {
  const parsed = saleSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodError(parsed.error);
  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("register_sale", {
    p_org: d.org_id, p_customer: d.customer_id, p_amount_cents: d.amount, p_idempotency_key: d.idempotency_key,
    p_external_ref: d.external_ref || null, p_coupon_code: d.coupon || null, p_use_cashback_cents: d.cashback,
  });
  if (error) return dbError(error);
  revalidatePath(`/app/${d.slug}`);
  return { ok: true, data: data as SaleResult };
}

export async function validateCode(orgId: string, code: string): Promise<ActionResult<{ reward: string; customer: string; points: number }>> {
  if (!/^[0-9A-Za-z]{6,10}$/.test(code.trim())) return { ok: false, error: "Código inválido" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("validate_redemption", { p_org: orgId, p_code: code });
  if (error) return dbError(error);
  const r = data as { customer_id: string; reward_id: string; points: number };
  const [{ data: c }, { data: rw }] = await Promise.all([
    supabase.from("customers").select("name").eq("id", r.customer_id).single(),
    supabase.from("reward_catalog").select("name").eq("id", r.reward_id).single(),
  ]);
  return { ok: true, data: { reward: rw?.name ?? "", customer: c?.name ?? "", points: r.points } };
}

export async function requestRedemption(orgId: string, slug: string, customerId: string, rewardId: string, key: string):
  Promise<ActionResult<{ code: string; expires_at: string }>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("request_redemption", { p_org: orgId, p_customer: customerId, p_reward: rewardId, p_idempotency_key: key });
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/resgates`);
  return { ok: true, data: data as { code: string; expires_at: string } };
}
