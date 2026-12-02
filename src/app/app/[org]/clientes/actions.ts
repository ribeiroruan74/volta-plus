"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { dbError, zodError, type ActionResult } from "@/lib/actions";
import { onlyDigits } from "@/lib/utils";

const customerSchema = z.object({
  org_id: z.string().uuid(),
  slug: z.string(),
  name: z.string().trim().min(2, "Informe o nome").max(120),
  phone: z.string().optional().transform((v) => onlyDigits(v ?? "") || undefined)
    .refine((v) => !v || (v.length >= 10 && v.length <= 13), "Telefone inválido"),
  email: z.string().trim().toLowerCase().email("E-mail inválido").optional().or(z.literal("")),
  birthday: z.string().optional(),
  tags: z.string().optional(),
  notes: z.string().max(2000).optional(),
  marketing_consent: z.string().optional(),
  referral_code: z.string().trim().optional(),
}).refine((d) => d.phone || d.email, { path: ["phone"], message: "Informe telefone ou e-mail" });

const toTags = (s?: string) => (s ?? "").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 20);

export async function createCustomer(_: ActionResult<string> | null, fd: FormData): Promise<ActionResult<string>> {
  const parsed = customerSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodError(parsed.error);
  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_customer", {
    p_org: d.org_id, p_name: d.name, p_phone: d.phone ?? null, p_email: d.email || null,
    p_birthday: d.birthday || null, p_tags: toTags(d.tags), p_notes: d.notes ?? "",
    p_marketing_consent: d.marketing_consent === "on", p_referral_code: d.referral_code || null,
  });
  if (error) return dbError(error);
  revalidatePath(`/app/${d.slug}/clientes`);
  return { ok: true, data: data as string, message: "Cliente cadastrado." };
}

export async function updateCustomer(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = customerSchema.and(z.object({ id: z.string().uuid() })).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodError(parsed.error);
  const d = parsed.data;
  const supabase = await createClient();
  const { data: before } = await supabase.from("customers").select("marketing_consent").eq("id", d.id).single();
  const consent = d.marketing_consent === "on";
  const { error, count } = await supabase.from("customers").update({
    name: d.name, phone: d.phone ?? null, email: d.email || null, birthday: d.birthday || null,
    tags: toTags(d.tags), notes: d.notes ?? "", marketing_consent: consent,
    ...(before && before.marketing_consent !== consent ? { consent_at: consent ? new Date().toISOString() : null } : {}),
  }, { count: "exact" }).eq("id", d.id).eq("organization_id", d.org_id);
  if (error) return dbError(error);
  if (!count) return { ok: false, error: "Você não tem permissão para editar este cliente." };
  revalidatePath(`/app/${d.slug}/clientes/${d.id}`);
  return { ok: true, message: "Cliente atualizado." };
}

export async function adjustPoints(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = z.object({
    org_id: z.string().uuid(), slug: z.string(), customer_id: z.string().uuid(),
    points: z.coerce.number().int().refine((n) => n !== 0, "Informe um valor diferente de zero"),
    reason: z.string().trim().min(5, "Descreva o motivo (mín. 5 caracteres)"),
  }).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodError(parsed.error);
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("adjust_points", { p_org: d.org_id, p_customer: d.customer_id, p_points: d.points, p_reason: d.reason });
  if (error) return dbError(error);
  revalidatePath(`/app/${d.slug}/clientes/${d.customer_id}`);
  return { ok: true, message: "Ajuste registrado no extrato." };
}

export async function anonymizeCustomer(orgId: string, slug: string, customerId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("anonymize_customer", { p_org: orgId, p_customer: customerId });
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/clientes`);
  return { ok: true, message: "Dados pessoais removidos. O histórico de pontos foi preservado de forma anônima." };
}
