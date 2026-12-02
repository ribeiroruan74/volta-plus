"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { dbError, zodError, type ActionResult } from "@/lib/actions";
import { parseBRLToCents } from "@/lib/utils";

const num = (min: number, max: number) => z.coerce.number().min(min).max(max);
const optInt = (min: number, max: number) =>
  z.string().optional().transform((v) => (v ? Number(v) : null)).refine((v) => v === null || (Number.isInteger(v) && v >= min && v <= max), `Entre ${min} e ${max}`);

export async function saveProgram(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = z.object({
    org_id: z.string().uuid(), slug: z.string(),
    name: z.string().trim().min(2).max(80),
    points_per_real: num(0, 100),
    points_expiry_days: optInt(30, 1095),
    min_redeem_points: z.coerce.number().int().min(1),
    cashback_percent: num(0, 50).default(0),
    cashback_expiry_days: optInt(7, 730),
    cashback_max_use_percent: num(0, 100).default(50),
    referral_referrer_points: z.coerce.number().int().min(0).default(0),
    referral_referred_points: z.coerce.number().int().min(0).default(0),
    referral_min_purchase: z.string().optional(),
    vip_min_spent: z.string().optional(),
    redemption_ttl_hours: z.coerce.number().int().min(1).max(720),
    is_active: z.string().optional(),
  }).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodError(parsed.error);
  const { org_id, slug, referral_min_purchase, vip_min_spent, is_active, ...d } = parsed.data;
  const supabase = await createClient();
  const { error, count } = await supabase.from("loyalty_programs").update({
    ...d, is_active: is_active === "on",
    referral_min_purchase_cents: parseBRLToCents(referral_min_purchase ?? "") ?? 0,
    vip_min_spent_cents: parseBRLToCents(vip_min_spent ?? "") ?? 100000,
  }, { count: "exact" }).eq("organization_id", org_id);
  if (error) return dbError(error);
  if (!count) return { ok: false, error: "Sem permissão para alterar o programa." };
  revalidatePath(`/app/${slug}/fidelidade`);
  return { ok: true, message: "Programa atualizado. A alteração foi registrada no histórico." };
}

export async function createProgram(orgId: string, slug: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("loyalty_programs").insert({ organization_id: orgId });
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/fidelidade`);
  return { ok: true };
}

export async function saveReward(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = z.object({
    org_id: z.string().uuid(), slug: z.string(), program_id: z.string().uuid(), id: z.string().uuid().optional().or(z.literal("")),
    name: z.string().trim().min(2, "Informe o nome").max(120), description: z.string().max(500).optional(),
    points_cost: z.coerce.number().int().min(1, "Mínimo 1 ponto"),
    stock: z.string().optional().transform((v) => (v ? Number(v) : null)),
    is_active: z.string().optional(),
  }).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodError(parsed.error);
  const d = parsed.data;
  const supabase = await createClient();
  const row = { organization_id: d.org_id, program_id: d.program_id, name: d.name, description: d.description ?? "", points_cost: d.points_cost, stock: d.stock, is_active: d.is_active !== undefined ? d.is_active === "on" : true };
  const { error } = d.id
    ? await supabase.from("reward_catalog").update(row).eq("id", d.id).eq("organization_id", d.org_id)
    : await supabase.from("reward_catalog").insert(row);
  if (error) return dbError(error);
  revalidatePath(`/app/${d.slug}/fidelidade`);
  return { ok: true, message: d.id ? "Recompensa atualizada." : "Recompensa criada." };
}

export async function saveRule(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = z.object({
    org_id: z.string().uuid(), slug: z.string(), program_id: z.string().uuid(),
    name: z.string().trim().min(2).max(80), kind: z.enum(["multiplier", "bonus_points"]),
    value: z.coerce.number().positive("Informe um valor"),
    min_amount: z.string().optional(),
    weekdays: z.array(z.coerce.number().int().min(0).max(6)).optional(),
    valid_until: z.string().optional(),
  }).safeParse({ ...Object.fromEntries(fd), weekdays: fd.getAll("weekdays") });
  if (!parsed.success) return zodError(parsed.error);
  const d = parsed.data;
  if (d.kind === "multiplier" && d.value > 10) return { ok: false, error: "Multiplicador máximo: 10x" };
  const supabase = await createClient();
  const { error } = await supabase.from("loyalty_rules").insert({
    organization_id: d.org_id, program_id: d.program_id, name: d.name, kind: d.kind, value: d.value,
    min_amount_cents: parseBRLToCents(d.min_amount ?? "") ?? 0,
    weekdays: d.weekdays?.length ? d.weekdays : null,
    valid_until: d.valid_until ? new Date(d.valid_until + "T23:59:59-03:00").toISOString() : null,
  });
  if (error) return dbError(error);
  revalidatePath(`/app/${d.slug}/fidelidade`);
  return { ok: true, message: "Regra criada." };
}

export async function toggleRule(orgId: string, slug: string, id: string, active: boolean): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("loyalty_rules").update({ is_active: active }).eq("id", id).eq("organization_id", orgId);
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/fidelidade`);
  return { ok: true };
}
