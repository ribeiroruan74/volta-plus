import "server-only";
import type { PostgrestError } from "@supabase/supabase-js";
import type { ZodError } from "zod";

export type ActionResult<T = undefined> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

/** Converte erros do Postgres/Supabase em mensagens para o usuário, sem vazar detalhes internos. */
export function dbError(e: PostgrestError | null | undefined, fallback = "Não foi possível concluir a operação."): ActionResult<never> {
  if (!e) return { ok: false, error: fallback };
  if (e.code === "P0001") return { ok: false, error: e.message }; // mensagens de regra de negócio escritas em pt-BR
  if (e.code === "42501") return { ok: false, error: e.message?.startsWith("new row violates") ? "Você não tem permissão para esta ação." : e.message };
  if (e.code === "23505") return { ok: false, error: "Já existe um registro com esses dados." };
  if (e.code === "23514") return { ok: false, error: "Algum valor informado é inválido." };
  console.error("[db]", e.code, e.message);
  return { ok: false, error: fallback };
}

export function zodError(e: ZodError): ActionResult<never> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of e.issues) {
    const k = issue.path.join(".");
    if (!fieldErrors[k]) fieldErrors[k] = issue.message;
  }
  return { ok: false, error: "Revise os campos destacados.", fieldErrors };
}
