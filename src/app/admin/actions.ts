"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { dbError, type ActionResult } from "@/lib/actions";
import { parseBRLToCents } from "@/lib/utils";

export async function adminSetSubscription(orgId: string, status: string, trialDays: number | null, reason: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_subscription", { p_org: orgId, p_status: status, p_trial_days: trialDays, p_reason: reason });
  if (error) return dbError(error);
  revalidatePath("/admin/organizacoes");
  return { ok: true, message: "Assinatura atualizada e auditada." };
}

export async function adminUpdatePlan(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const monthly = parseBRLToCents(String(fd.get("monthly") ?? "")), yearly = parseBRLToCents(String(fd.get("yearly") ?? ""));
  const trial = Number(fd.get("trial_days"));
  if (monthly == null || yearly == null || !Number.isInteger(trial) || trial < 0 || trial > 90) return { ok: false, error: "Valores inválidos." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_update_plan", { p_plan: String(fd.get("id")), p_monthly: monthly, p_yearly: yearly, p_trial_days: trial, p_active: fd.get("active") === "on" });
  if (error) return dbError(error);
  revalidatePath("/admin/planos");
  return { ok: true, message: "Plano atualizado. Assinaturas existentes mantêm o preço contratado." };
}

export async function replyTicket(ticketId: string, body: string, status: string): Promise<ActionResult> {
  if (body.trim().length < 2) return { ok: false, error: "Escreva a resposta." };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await supabase.from("support_ticket_messages").insert({ ticket_id: ticketId, author_id: user!.id, from_platform: true, body });
  if (error) return dbError(error);
  await supabase.from("support_tickets").update({ status, assigned_to: user!.id }).eq("id", ticketId);
  revalidatePath("/admin/suporte");
  return { ok: true, message: "Resposta enviada." };
}

export async function markContactHandled(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("contact_messages").update({ handled_at: new Date().toISOString() }).eq("id", id);
  if (error) return dbError(error);
  revalidatePath("/admin/contatos");
  return { ok: true };
}

export async function adminSetFeature(planId: string, feature: string, enabled: boolean, limit: number | null): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_plan_feature", { p_plan: planId, p_feature: feature, p_enabled: enabled, p_limit: limit });
  if (error) return dbError(error);
  revalidatePath("/admin/planos");
  return { ok: true, message: "Recurso do plano atualizado." };
}
