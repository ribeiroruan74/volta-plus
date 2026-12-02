"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { dbError, type ActionResult } from "@/lib/actions";

export async function cancelRedemption(orgId: string, slug: string, id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_redemption", { p_org: orgId, p_redemption: id });
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/resgates`);
  return { ok: true, message: "Resgate cancelado e pontos devolvidos." };
}
