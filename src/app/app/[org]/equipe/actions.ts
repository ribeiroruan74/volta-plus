"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { dbError, zodError, type ActionResult } from "@/lib/actions";

export async function inviteMember(_: ActionResult<string> | null, fd: FormData): Promise<ActionResult<string>> {
  const parsed = z.object({ org_id: z.string().uuid(), slug: z.string(), email: z.string().trim().toLowerCase().email("E-mail inválido"), role: z.string().min(3) })
    .safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodError(parsed.error);
  const d = parsed.data;
  const supabase = await createClient();
  const { data: sub } = await supabase.from("subscriptions").select("plan_id").eq("organization_id", d.org_id).single();
  const { data: lim } = await supabase.from("plan_features").select("limit_value").eq("plan_id", sub?.plan_id ?? "").eq("feature_key", "limit.members").maybeSingle();
  const { count } = await supabase.from("organization_members").select("id", { count: "exact", head: true }).eq("organization_id", d.org_id).eq("status", "active");
  if (lim?.limit_value != null && (count ?? 0) >= lim.limit_value) return { ok: false, error: `Seu plano permite ${lim.limit_value} usuários. Faça upgrade para convidar mais.` };
  const { data: token, error } = await supabase.rpc("invite_member", { p_org: d.org_id, p_email: d.email, p_role: d.role });
  if (error) return dbError(error);
  revalidatePath(`/app/${d.slug}/equipe`);
  // E-mail transacional ainda não configurado: o link é exibido uma única vez para envio manual.
  return { ok: true, data: `${env.siteUrl}/convite/${token}` };
}

export async function updateMember(orgId: string, slug: string, userId: string, role: string, status: "active" | "disabled"): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_member_role", { p_org: orgId, p_user: userId, p_role: role, p_status: status });
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/equipe`);
  return { ok: true, message: "Membro atualizado." };
}

export async function revokeInvite(orgId: string, slug: string, id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("organization_invitations").update({ revoked_at: new Date().toISOString() }).eq("id", id).eq("organization_id", orgId);
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/equipe`);
  return { ok: true };
}
