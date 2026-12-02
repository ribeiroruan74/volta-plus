"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { zodError, type ActionResult } from "@/lib/actions";

const email = z.string().trim().toLowerCase().email("E-mail inválido");
const password = z.string().min(8, "Mínimo de 8 caracteres").max(72);

async function origin() {
  const h = await headers();
  return process.env.NEXT_PUBLIC_SITE_URL ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
}

function safeNext(next: FormDataEntryValue | null) {
  const n = typeof next === "string" ? next : "";
  return n.startsWith("/") && !n.startsWith("//") ? n : "/app";
}

export async function signIn(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured) return { ok: false, error: "Backend ainda não configurado." };
  const parsed = z.object({ email, password: z.string().min(1, "Informe a senha") }).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodError(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { ok: false, error: error.message.includes("confirm") ? "Confirme seu e-mail antes de entrar." : "E-mail ou senha incorretos." };
  redirect(safeNext(fd.get("next")));
}

export async function signUp(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured) return { ok: false, error: "Backend ainda não configurado." };
  const schema = z.object({
    full_name: z.string().trim().min(2, "Informe seu nome").max(120),
    email, password,
    terms: z.literal("on", { message: "É preciso aceitar os termos e a política de privacidade" }),
  });
  const parsed = schema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodError(parsed.error);
  const supabase = await createClient();
  const kind = fd.get("kind") === "consumer" ? "consumer" : "business";
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.full_name, kind },
      emailRedirectTo: `${await origin()}/auth/callback?next=${kind === "consumer" ? "/carteira/inicio" : "/onboarding"}`,
    },
  });
  if (error) return { ok: false, error: error.message.includes("registered") ? "Este e-mail já está cadastrado." : "Não foi possível criar a conta." };
  if (data.session) redirect(kind === "consumer" ? "/carteira/inicio" : "/onboarding");
  return { ok: true, message: "Enviamos um link de confirmação para o seu e-mail." };
}

export async function requestPasswordReset(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured) return { ok: false, error: "Backend ainda não configurado." };
  const parsed = z.object({ email }).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodError(parsed.error);
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, { redirectTo: `${await origin()}/auth/callback?next=/redefinir-senha` });
  // Resposta idêntica exista ou não a conta (evita enumeração de usuários)
  return { ok: true, message: "Se houver uma conta com este e-mail, você receberá um link em instantes." };
}

export async function updatePassword(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = z.object({ password, confirm: z.string() }).refine((d) => d.password === d.confirm, { path: ["confirm"], message: "As senhas não conferem" })
    .safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodError(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { ok: false, error: "Link expirado. Solicite uma nova recuperação." };
  redirect("/app");
}

export async function signOut() {
  if (isSupabaseConfigured) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/entrar");
}

/** Encerra todas as sessões do usuário (controle de sessões). */
export async function signOutEverywhere() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "global" });
  redirect("/entrar");
}
