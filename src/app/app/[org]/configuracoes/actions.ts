"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { dbError, zodError, type ActionResult } from "@/lib/actions";

export async function updateOrg(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = z.object({
    org_id: z.string().uuid(), slug: z.string(),
    trade_name: z.string().trim().min(2).max(120), legal_name: z.string().trim().max(160).optional(), segment: z.string().trim().max(80).optional(),
    street: z.string().max(160).optional(), city: z.string().max(80).optional(), state: z.string().max(2).optional(), zip: z.string().max(9).optional(),
    phone: z.string().max(20).optional(), website: z.string().max(200).optional(),
  }).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodError(parsed.error);
  const d = parsed.data;
  const supabase = await createClient();
  const { error, count } = await supabase.from("organizations").update({
    trade_name: d.trade_name, legal_name: d.legal_name || null, segment: d.segment || null,
    address: { street: d.street ?? "", city: d.city ?? "", state: (d.state ?? "").toUpperCase(), zip: d.zip ?? "" },
    commercial_info: { phone: d.phone ?? "", website: d.website ?? "" },
  }, { count: "exact" }).eq("id", d.org_id);
  if (error) return dbError(error);
  if (!count) return { ok: false, error: "Sem permissão para editar a empresa." };
  revalidatePath(`/app/${d.slug}`, "layout");
  return { ok: true, message: "Dados atualizados." };
}

export async function openTicket(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = z.object({ org_id: z.string().uuid(), slug: z.string(), subject: z.string().trim().min(3, "Descreva o assunto").max(200),
    body: z.string().trim().min(10, "Detalhe um pouco mais").max(4000), priority: z.enum(["low", "normal", "high", "urgent"]) }).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodError(parsed.error);
  const d = parsed.data;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await supabase.from("support_tickets").insert({ organization_id: d.org_id, opened_by: user!.id, subject: d.subject, body: d.body, priority: d.priority });
  if (error) return dbError(error);
  revalidatePath(`/app/${d.slug}/configuracoes`);
  return { ok: true, message: "Chamado aberto. A equipe VOLTA+ responderá por aqui." };
}

export async function authorizeSupport(slug: string, ticketId: string, hours: number): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("authorize_support_for_ticket", { p_ticket: ticketId, p_hours: hours });
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/configuracoes`);
  return { ok: true, message: `Acesso de suporte (somente leitura) liberado por ${hours}h.` };
}

export async function revokeSupport(orgId: string, slug: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_support_access", { p_org: orgId });
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/configuracoes`);
  return { ok: true, message: "Acesso de suporte revogado." };
}
