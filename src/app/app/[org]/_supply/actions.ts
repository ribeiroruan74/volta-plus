"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { dbError, zodError, type ActionResult } from "@/lib/actions";
import { onlyDigits, parseBRLToCents } from "@/lib/utils";

const base = z.object({ org_id: z.string().uuid(), slug: z.string() });
const opt = z.string().trim().optional().transform((v) => v || null);
const money = (req = false) => z.string().optional().transform((v, c) => {
  if (!v) { if (req) c.addIssue({ code: "custom", message: "Informe o valor" }); return null; }
  const n = parseBRLToCents(v); if (n == null) { c.addIssue({ code: "custom", message: "Valor inválido" }); return z.NEVER; } return n;
});
const done = (slug: string, path: string, message: string, data?: string): ActionResult<string> => { revalidatePath(`/app/${slug}${path}`); return { ok: true, message, data }; };

export async function saveAccount(_: ActionResult<string> | null, fd: FormData): Promise<ActionResult<string>> {
  const p = base.extend({
    id: z.string().optional(), trade_name: z.string().trim().min(2, "Informe o nome"), legal_name: opt, segment: opt,
    cnpj: z.string().optional().transform((v) => onlyDigits(v ?? "") || null).refine((v) => !v || v.length === 14, "CNPJ deve ter 14 dígitos"),
    contact_name: opt, phone: opt, email: opt, city: opt, state: opt, representative_id: opt, credit_limit: money(), payment_terms: opt,
    discount_pct: z.coerce.number().min(0).max(50).default(0), status: z.enum(["active", "inactive", "blocked"]).default("active"), notes: z.string().optional().default(""),
  }).safeParse(Object.fromEntries(fd));
  if (!p.success) return zodError(p.error);
  const { org_id, slug, id, city, state, credit_limit, ...d } = p.data;
  const row = { ...d, address: { city: city ?? "", state: (state ?? "").toUpperCase() }, credit_limit_cents: credit_limit };
  const supabase = await createClient();
  const { data, error } = id
    ? await supabase.from("b2b_accounts").update(row).eq("id", id).eq("organization_id", org_id).select("id").single()
    : await supabase.from("b2b_accounts").insert({ ...row, organization_id: org_id }).select("id").single();
  if (error) return dbError(error);
  return done(slug, "/b2b", id ? "Cliente atualizado." : "Cliente cadastrado.", data.id);
}

export async function saveProduct(_: ActionResult<string> | null, fd: FormData): Promise<ActionResult<string>> {
  const p = base.extend({
    id: z.string().optional(), sku: z.string().trim().min(1, "Informe o SKU").max(40), name: z.string().trim().min(2, "Informe o nome"),
    description: z.string().optional().default(""), category_id: opt, unit: z.string().trim().min(1).default("un"), price: money(true),
    stock: z.string().optional().transform((v) => (v ? Number(v) : null)), min_order_qty: z.coerce.number().int().min(1).default(1), is_active: z.string().optional(),
  }).safeParse(Object.fromEntries(fd));
  if (!p.success) return zodError(p.error);
  const { org_id, slug, id, price, is_active, ...d } = p.data;
  const row = { ...d, price_cents: price ?? 0, is_active: id ? is_active === "on" : true };
  const supabase = await createClient();
  const { data, error } = id
    ? await supabase.from("products").update(row).eq("id", id).eq("organization_id", org_id).select("id").single()
    : await supabase.from("products").insert({ ...row, organization_id: org_id }).select("id").single();
  if (error) return dbError(error);
  return done(slug, "/catalogo", id ? "Produto atualizado." : "Produto cadastrado.", data.id);
}

export async function saveCategory(_: ActionResult<string> | null, fd: FormData): Promise<ActionResult<string>> {
  const p = base.extend({ name: z.string().trim().min(2, "Informe o nome").max(80) }).safeParse(Object.fromEntries(fd));
  if (!p.success) return zodError(p.error);
  const supabase = await createClient();
  const { error } = await supabase.from("product_categories").insert({ organization_id: p.data.org_id, name: p.data.name });
  if (error) return dbError(error);
  return done(p.data.slug, "/catalogo", "Categoria criada.");
}

export async function catalogLink(orgId: string, slug: string, accountId: string | null): Promise<ActionResult<string>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_catalog_link", { p_org: orgId, p_account: accountId });
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/b2b`);
  return { ok: true, data: `${env.siteUrl}/pedido/${data}` };
}

export async function createOrder(orgId: string, slug: string, accountId: string, items: { product_id: string; quantity: number }[], notes: string, key: string, credit: number): Promise<ActionResult<string>> {
  if (!items.length) return { ok: false, error: "Adicione produtos." };
  if (items.some((i) => !Number.isInteger(i.quantity) || i.quantity <= 0)) return { ok: false, error: "Quantidade inválida." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_order", { p_org: orgId, p_account: accountId, p_items: items, p_notes: notes, p_idempotency_key: key, p_use_credit_cents: credit });
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/pedidos`);
  return { ok: true, data: data as string, message: "Pedido enviado para aprovação." };
}

export async function setOrderStatus(slug: string, id: string, status: string, note?: string, override = false): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_order_status", { p_order: id, p_status: status, p_note: note ?? null, p_override_credit: override });
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/pedidos`);
  return { ok: true, message: { approved: "Pedido aprovado.", rejected: "Pedido recusado.", delivered: "Entrega registrada. Comissão e bonificações calculadas.", canceled: "Pedido cancelado." }[status] };
}

export async function saveRep(_: ActionResult<string> | null, fd: FormData): Promise<ActionResult<string>> {
  const p = base.extend({ id: z.string().optional(), name: z.string().trim().min(2, "Informe o nome"), email: opt, phone: opt, region: opt,
    commission_pct: z.coerce.number().min(0, "Mínimo 0").max(30, "Máximo 30%"), user_id: opt, is_active: z.string().optional() }).safeParse(Object.fromEntries(fd));
  if (!p.success) return zodError(p.error);
  const { org_id, slug, id, is_active, ...d } = p.data;
  const supabase = await createClient();
  const row = { ...d, is_active: id ? is_active === "on" : true };
  const { error } = id ? await supabase.from("representatives").update(row).eq("id", id).eq("organization_id", org_id)
    : await supabase.from("representatives").insert({ ...row, organization_id: org_id });
  if (error) return dbError(error);
  return done(slug, "/representantes", "Representante salvo.");
}

export async function saveTarget(_: ActionResult<string> | null, fd: FormData): Promise<ActionResult<string>> {
  const p = base.extend({ representative_id: opt, period_start: z.string().min(1), period_end: z.string().min(1), target: money(true) })
    .refine((d) => d.period_end >= d.period_start, { path: ["period_end"], message: "Fim antes do início" }).safeParse(Object.fromEntries(fd));
  if (!p.success) return zodError(p.error);
  const { org_id, slug, target, ...d } = p.data;
  const supabase = await createClient();
  const { error } = await supabase.from("sales_targets").insert({ ...d, organization_id: org_id, target_cents: target });
  if (error) return dbError(error);
  return done(slug, "/representantes", "Meta criada.");
}

export async function payCommission(orgId: string, slug: string, id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error, count } = await supabase.from("commissions").update({ status: "paid", paid_at: new Date().toISOString() }, { count: "exact" }).eq("id", id).eq("organization_id", orgId);
  if (error) return dbError(error);
  if (!count) return { ok: false, error: "Sem permissão." };
  revalidatePath(`/app/${slug}/representantes`);
  return { ok: true, message: "Comissão marcada como paga (o pagamento é feito fora do VOLTA+)." };
}

export async function saveBonusCampaign(_: ActionResult<string> | null, fd: FormData): Promise<ActionResult<string>> {
  const p = base.extend({ name: z.string().trim().min(3, "Informe o nome"), description: z.string().optional().default(""),
    type: z.enum(["spend", "orders", "categories"]), goal: z.string().min(1, "Informe a meta"), reward: money(true), starts_at: z.string().min(1, "Informe o início"), ends_at: opt })
    .safeParse(Object.fromEntries(fd));
  if (!p.success) return zodError(p.error);
  const d = p.data;
  const goal = d.type === "spend" ? parseBRLToCents(d.goal) : parseInt(d.goal, 10);
  if (!goal || goal <= 0) return { ok: false, error: "Meta inválida.", fieldErrors: { goal: "Meta inválida" } };
  const supabase = await createClient();
  const { error } = await supabase.from("campaigns").insert({
    organization_id: d.org_id, module: "supply", kind: "b2b_bonus", status: "active", name: d.name, description: d.description,
    starts_at: new Date(`${d.starts_at}T00:00:00-03:00`).toISOString(), ends_at: d.ends_at ? new Date(`${d.ends_at}T23:59:59-03:00`).toISOString() : null,
    rules: { type: d.type, [d.type === "spend" ? "threshold_cents" : "count"]: goal, reward_cents: d.reward },
  });
  if (error) return dbError(error);
  return done(d.slug, "/bonificacoes", "Bonificação ativada. O crédito é concedido automaticamente quando o pedido que bate a meta for entregue.");
}

export async function setCampaignState(orgId: string, slug: string, id: string, status: "paused" | "active" | "ended", path: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("campaigns").update({ status }).eq("id", id).eq("organization_id", orgId);
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}${path}`);
  return { ok: true };
}

export async function respondLink(slug: string, id: string, accept: boolean): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("respond_distributor_link", { p_link: id, p_accept: accept });
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/parcerias`);
  return { ok: true, message: accept ? "Parceria ativa. Nenhum dado é compartilhado até você liberar." : "Convite recusado." };
}

export async function toggleSharing(slug: string, id: string, scope: string, enabled: boolean): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_data_sharing", { p_link: id, p_scope: scope, p_enabled: enabled });
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/parcerias`);
  return { ok: true, message: enabled ? "Compartilhamento liberado." : "Compartilhamento revogado." };
}

export async function endLink(slug: string, id: string, path: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("end_distributor_link", { p_link: id });
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}${path}`);
  return { ok: true, message: "Parceria encerrada e compartilhamentos revogados." };
}

export async function mapProduct(slug: string, productId: string, industryProductId: string | null): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("map_product_to_industry", { p_product: productId, p_industry_product: industryProductId });
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/parcerias`);
  return { ok: true, message: "Mapeamento salvo." };
}
