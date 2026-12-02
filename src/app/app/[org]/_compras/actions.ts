"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { dbError, zodError, type ActionResult } from "@/lib/actions";
import { onlyDigits, parseBRLToCents } from "@/lib/utils";

const base = z.object({ org_id: z.string().uuid(), slug: z.string() });
const opt = z.string().trim().optional().transform((v) => v || null);

export async function saveSupplier(_: ActionResult<string> | null, fd: FormData): Promise<ActionResult<string>> {
  const p = base.extend({
    id: z.string().optional(), name: z.string().trim().min(2, "Informe o nome"), cnpj: z.string().optional().transform((v) => onlyDigits(v ?? "") || null)
      .refine((v) => !v || v.length === 14, "CNPJ deve ter 14 dígitos"),
    contact_name: opt, email: z.string().trim().email("E-mail inválido").optional().or(z.literal("")).transform((v) => v || null),
    phone: opt, category: opt, notes: z.string().optional().default(""), rating: z.string().optional().transform((v) => (v ? Number(v) : null)),
  }).safeParse(Object.fromEntries(fd));
  if (!p.success) return zodError(p.error);
  const { org_id, slug, id, ...d } = p.data;
  const supabase = await createClient();
  const { data, error } = id
    ? await supabase.from("suppliers").update(d).eq("id", id).eq("organization_id", org_id).select("id").single()
    : await supabase.from("suppliers").insert({ ...d, organization_id: org_id }).select("id").single();
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/fornecedores`);
  return { ok: true, data: data.id, message: id ? "Fornecedor atualizado." : "Fornecedor cadastrado." };
}

export async function createQuotation(_: ActionResult<string> | null, fd: FormData): Promise<ActionResult<string>> {
  const p = base.extend({ title: z.string().trim().min(3, "Dê um título"), notes: z.string().optional().default(""), deadline: z.string().optional() }).safeParse(Object.fromEntries(fd));
  if (!p.success) return zodError(p.error);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data, error } = await supabase.from("quotations").insert({
    organization_id: p.data.org_id, title: p.data.title, notes: p.data.notes, created_by: user!.id,
    deadline_at: p.data.deadline ? new Date(`${p.data.deadline}T23:59:59-03:00`).toISOString() : null,
  }).select("id").single();
  if (error) return dbError(error);
  revalidatePath(`/app/${p.data.slug}/cotacoes`);
  return { ok: true, data: data.id, message: "Cotação criada. Adicione os itens." };
}

export async function addQuotationItem(_: ActionResult<string> | null, fd: FormData): Promise<ActionResult<string>> {
  const p = base.extend({ quotation_id: z.string().uuid(), product: z.string().trim().min(2, "Informe o produto"), unit: z.string().trim().min(1).max(10),
    quantity: z.string().transform((v) => Number(v.replace(",", "."))).refine((n) => n > 0, "Quantidade inválida"), notes: z.string().optional().default("") })
    .safeParse(Object.fromEntries(fd));
  if (!p.success) return zodError(p.error);
  const d = p.data;
  const supabase = await createClient();
  const { data: existing } = await supabase.from("purchase_products").select("id").eq("organization_id", d.org_id)
    .eq("normalized_name", d.product.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ")).eq("unit", d.unit).maybeSingle();
  let productId = existing?.id;
  if (!productId) {
    const { data, error } = await supabase.from("purchase_products").insert({ organization_id: d.org_id, name: d.product, unit: d.unit }).select("id").single();
    if (error) return dbError(error);
    productId = data.id;
  }
  const { error } = await supabase.from("quotation_items").insert({ quotation_id: d.quotation_id, organization_id: d.org_id, product_id: productId, quantity: d.quantity, notes: d.notes });
  if (error) return dbError(error);
  revalidatePath(`/app/${d.slug}/cotacoes/${d.quotation_id}`);
  return { ok: true, message: "Item adicionado." };
}

export async function removeQuotationItem(orgId: string, slug: string, quotationId: string, itemId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("quotation_items").delete().eq("id", itemId).eq("organization_id", orgId);
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/cotacoes/${quotationId}`);
  return { ok: true };
}

export async function inviteSupplier(slug: string, quotationId: string, supplierId: string): Promise<ActionResult<string>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("invite_quotation_supplier", { p_quotation: quotationId, p_supplier: supplierId });
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/cotacoes/${quotationId}`);
  return { ok: true, data: `${env.siteUrl}/cotacao/${data}` };
}

export async function setQuotationStatus(orgId: string, slug: string, id: string, status: "closed" | "canceled" | "open"): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("quotations").update({ status }).eq("id", id).eq("organization_id", orgId).neq("status", "awarded");
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/cotacoes/${id}`);
  return { ok: true };
}

export async function awardQuotation(slug: string, quotationId: string, supplierId: string): Promise<ActionResult<string>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("award_quotation", { p_quotation: quotationId, p_supplier: supplierId });
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/cotacoes/${quotationId}`);
  return { ok: true, data: data as string, message: "Fornecedor escolhido. Pedido de compra gerado em rascunho." };
}

export async function setPurchaseOrderStatus(orgId: string, slug: string, id: string, status: "sent" | "received" | "canceled"): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = status === "received"
    ? await supabase.rpc("receive_purchase_order", { p_po: id })
    : await supabase.from("purchase_orders").update({ status }).eq("id", id).eq("organization_id", orgId).in("status", status === "sent" ? ["draft"] : ["draft", "sent"]);
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/compras`);
  return { ok: true, message: status === "received" ? "Pedido recebido. Preços registrados no histórico." : "Pedido atualizado." };
}

export async function saveWarranty(_: ActionResult<string> | null, fd: FormData): Promise<ActionResult<string>> {
  const p = base.extend({ item: z.string().trim().min(2, "Informe o item"), supplier_id: opt, serial_number: opt,
    purchased_at: z.string().min(1, "Informe a data"), expires_at: z.string().min(1, "Informe o vencimento"), notes: z.string().optional().default("") })
    .refine((d) => d.expires_at >= d.purchased_at, { path: ["expires_at"], message: "Vencimento antes da compra" }).safeParse(Object.fromEntries(fd));
  if (!p.success) return zodError(p.error);
  const { org_id, slug, ...d } = p.data;
  const supabase = await createClient();
  const { error } = await supabase.from("warranties").insert({ ...d, organization_id: org_id });
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/garantias`);
  return { ok: true, message: "Garantia registrada." };
}

export async function setWarrantyStatus(orgId: string, slug: string, id: string, status: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("warranties").update({ status }).eq("id", id).eq("organization_id", orgId);
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/garantias`);
  return { ok: true };
}

export async function createRequest(_: ActionResult<string> | null, fd: FormData): Promise<ActionResult<string>> {
  const p = base.extend({ kind: z.string(), title: z.string().trim().min(3, "Descreva em poucas palavras"), description: z.string().optional().default(""),
    priority: z.string(), due_date: opt, assignee_id: opt }).safeParse(Object.fromEntries(fd));
  if (!p.success) return zodError(p.error);
  const { org_id, slug, ...d } = p.data;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data, error } = await supabase.from("requests").insert({ ...d, organization_id: org_id, opened_by: user!.id }).select("id").single();
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/solicitacoes`);
  return { ok: true, data: data.id, message: "Solicitação aberta." };
}

export async function updateRequest(orgId: string, slug: string, id: string, patch: { status?: string; assignee_id?: string | null }): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("requests").update(patch).eq("id", id).eq("organization_id", orgId);
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/solicitacoes/${id}`);
  return { ok: true };
}

export async function commentRequest(orgId: string, slug: string, id: string, body: string): Promise<ActionResult> {
  if (body.trim().length < 2) return { ok: false, error: "Escreva o comentário." };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await supabase.from("request_events").insert({ request_id: id, organization_id: orgId, author_id: user!.id, kind: "comment", body: body.trim().slice(0, 4000) });
  if (error) return dbError(error);
  revalidatePath(`/app/${slug}/solicitacoes/${id}`);
  return { ok: true };
}

