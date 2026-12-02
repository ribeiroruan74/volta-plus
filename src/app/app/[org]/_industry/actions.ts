"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { dbError, zodError, type ActionResult } from "@/lib/actions";
import { parseBRLToCents } from "@/lib/utils";

const base = z.object({ org_id: z.string().uuid(), slug: z.string() });
const cents = z.string().transform((v, c) => { const n = parseBRLToCents(v); if (!n) { c.addIssue({ code: "custom", message: "Valor inválido" }); return z.NEVER; } return n; });

export async function inviteDistributor(_: ActionResult<string> | null, fd: FormData): Promise<ActionResult<string>> {
  const p = base.extend({ distributor: z.string().trim().min(2, "Informe o identificador"), region: z.string().optional() }).safeParse(Object.fromEntries(fd));
  if (!p.success) return zodError(p.error);
  const supabase = await createClient();
  const { error } = await supabase.rpc("invite_distributor", { p_industry: p.data.org_id, p_distributor_slug: p.data.distributor, p_region: p.data.region || null });
  if (error) return dbError(error);
  revalidatePath(`/app/${p.data.slug}/distribuidores`);
  return { ok: true, message: "Convite enviado. O distribuidor precisa aceitar e escolher o que compartilhar." };
}

export async function saveBudget(_: ActionResult<string> | null, fd: FormData): Promise<ActionResult<string>> {
  const p = base.extend({ name: z.string().trim().min(2, "Informe o nome"), period_start: z.string().min(1), period_end: z.string().min(1), total: cents })
    .refine((d) => d.period_end >= d.period_start, { path: ["period_end"], message: "Fim antes do início" }).safeParse(Object.fromEntries(fd));
  if (!p.success) return zodError(p.error);
  const { org_id, slug, total, ...d } = p.data;
  const supabase = await createClient();
  const { error } = await supabase.from("trade_budgets").insert({ ...d, organization_id: org_id, total_cents: total });
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/trade`);
  return { ok: true, message: "Orçamento criado." };
}

export async function requestAllocation(_: ActionResult<string> | null, fd: FormData): Promise<ActionResult<string>> {
  const p = base.extend({ budget_id: z.string().uuid("Escolha o orçamento"), link_id: z.string().uuid("Escolha o distribuidor"), campaign_id: z.string().optional(),
    purpose: z.string().trim().min(3, "Descreva a finalidade"), amount: cents }).safeParse(Object.fromEntries(fd));
  if (!p.success) return zodError(p.error);
  const { org_id, slug, amount, campaign_id, ...d } = p.data;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await supabase.from("budget_allocations").insert({ ...d, campaign_id: campaign_id || null, organization_id: org_id, amount_cents: amount, requested_by: user!.id });
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/trade`);
  return { ok: true, message: "Verba solicitada. Aguarda aprovação de quem tem permissão financeira." };
}

export async function decideAllocation(slug: string, id: string, approve: boolean): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_allocation", { p_allocation: id, p_approve: approve });
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/trade`);
  return { ok: true, message: approve ? "Verba aprovada." : "Verba recusada." };
}

export async function reviewClaim(slug: string, id: string, approve: boolean): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("review_claim", { p_claim: id, p_approve: approve, p_note: null });
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/trade`);
  return { ok: true, message: approve ? "Prestação aprovada e verba liquidada." : "Prestação recusada." };
}

export async function submitClaim(_: ActionResult<string> | null, fd: FormData): Promise<ActionResult<string>> {
  const p = base.extend({ allocation_id: z.string().uuid(), amount: cents, description: z.string().trim().min(5, "Descreva o que foi feito") }).safeParse(Object.fromEntries(fd));
  if (!p.success) return zodError(p.error);
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_claim", { p_allocation: p.data.allocation_id, p_amount: p.data.amount, p_description: p.data.description, p_document_path: null });
  if (error) return dbError(error);
  revalidatePath(`/app/${p.data.slug}/parcerias`);
  return { ok: true, message: "Prestação de contas enviada ao fabricante." };
}

export async function saveSponsored(_: ActionResult<string> | null, fd: FormData): Promise<ActionResult<string>> {
  const p = base.extend({ name: z.string().trim().min(3, "Informe o nome"), objective: z.enum(["recompra", "lancamento", "estrategico", "mix", "volume", "reativacao"]),
    description: z.string().optional().default(""), budget_id: z.string().optional(), starts_at: z.string().min(1, "Informe o início"), ends_at: z.string().min(1, "Informe o fim") })
    .refine((d) => d.ends_at > d.starts_at, { path: ["ends_at"], message: "Fim deve ser depois do início" }).safeParse(Object.fromEntries(fd));
  if (!p.success) return zodError(p.error);
  const d = p.data;
  const supabase = await createClient();
  const { error } = await supabase.from("campaigns").insert({
    organization_id: d.org_id, module: "industry", kind: "sponsored", status: "active", name: d.name, description: d.description, budget_id: d.budget_id || null,
    starts_at: new Date(`${d.starts_at}T00:00:00-03:00`).toISOString(), ends_at: new Date(`${d.ends_at}T23:59:59-03:00`).toISOString(), rules: { objective: d.objective },
  });
  if (error) return dbError(error);
  revalidatePath(`/app/${d.slug}/patrocinadas`);
  return { ok: true, message: "Campanha criada. Vincule verbas a ela em Trade marketing." };
}
