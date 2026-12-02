"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { dbError, type ActionResult } from "@/lib/actions";
import { newIdempotencyKey } from "@/lib/utils";

export async function joinProgram(slug: string, consent: boolean): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/carteira?next=/carteira/programa/${slug}`);
  await supabase.rpc("ensure_consumer_account", { p_display_name: user.user_metadata?.full_name ?? "" });
  const { error } = await supabase.rpc("join_program", { p_org_slug: slug, p_marketing_consent: consent });
  if (error) return dbError(error);
  revalidatePath("/carteira/inicio");
  return { ok: true, message: "Você agora participa do programa." };
}

export async function redeemAsConsumer(orgId: string, customerId: string, rewardId: string, slug: string): Promise<ActionResult<{ code: string }>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("request_redemption", { p_org: orgId, p_customer: customerId, p_reward: rewardId, p_idempotency_key: newIdempotencyKey("c-redeem") });
  if (error) return dbError(error);
  revalidatePath(`/carteira/programa/${slug}`);
  return { ok: true, data: { code: (data as { code: string }).code } };
}
