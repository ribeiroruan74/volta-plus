"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { dbError, zodError, type ActionResult } from "@/lib/actions";

export async function updateProfile(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = z.object({ full_name: z.string().trim().min(2, "Informe seu nome").max(120) }).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodError(parsed.error);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await supabase.from("user_profiles").update({ full_name: parsed.data.full_name }).eq("id", user!.id);
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return { ok: true, message: "Perfil atualizado." };
}

export async function requestDeletion(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  if (fd.get("confirm") !== "EXCLUIR") return { ok: false, error: "Digite EXCLUIR para confirmar." };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await supabase.from("account_deletion_requests").insert({ user_id: user!.id, reason: String(fd.get("reason") ?? "").slice(0, 500) || null });
  if (error) return dbError(error);
  revalidatePath("/conta");
  return { ok: true, message: "Pedido registrado." };
}
