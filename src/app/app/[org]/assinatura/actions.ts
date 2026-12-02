"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { dbError, type ActionResult } from "@/lib/actions";

export async function changePlan(orgId: string, slug: string, plan: string, cycle: "monthly" | "yearly"): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("change_plan", { p_org: orgId, p_plan_code: plan, p_cycle: cycle });
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}`, "layout");
  return { ok: true, message: "Plano alterado (modo de teste — nenhuma cobrança real)." };
}
export async function cancelSubscription(orgId: string, slug: string, reason: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_subscription", { p_org: orgId, p_reason: reason || null });
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/assinatura`);
  return { ok: true, message: "Cancelamento agendado para o fim do período." };
}
export async function resumeSubscription(orgId: string, slug: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("resume_subscription", { p_org: orgId });
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/assinatura`);
  return { ok: true, message: "Assinatura mantida." };
}
