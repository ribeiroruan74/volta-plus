"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { dbError, zodError, type ActionResult } from "@/lib/actions";

export async function sendContact(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  if (fd.get("website")) return { ok: true, message: "Mensagem enviada." }; // honeypot anti-bot
  const parsed = z.object({
    name: z.string().trim().min(2, "Informe seu nome").max(120), email: z.string().trim().email("E-mail inválido"),
    company: z.string().max(120).optional(), profile: z.enum(["business", "supply", "industry", "other"]),
    message: z.string().trim().min(10, "Escreva um pouco mais").max(4000),
  }).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodError(parsed.error);
  if (!isSupabaseConfigured) return { ok: false, error: "Formulário indisponível no momento. Tente mais tarde." };
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_contact", { p_name: d.name, p_email: d.email, p_company: d.company ?? "", p_profile: d.profile, p_message: d.message });
  if (error) return dbError(error);
  return { ok: true, message: "Mensagem enviada. Respondemos em até 1 dia útil." };
}
