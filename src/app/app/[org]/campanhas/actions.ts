"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { dbError, zodError, type ActionResult } from "@/lib/actions";
import { parseBRLToCents } from "@/lib/utils";

const schema = z.object({
  org_id: z.string().uuid(), slug: z.string(),
  name: z.string().trim().min(2, "Informe o nome").max(120),
  description: z.string().max(1000).optional(),
  kind: z.enum(["birthday", "repurchase", "referral", "reactivation", "seasonal", "custom"]),
  segment: z.string().default("all"),
  starts_at: z.string().optional(), ends_at: z.string().optional(),
  benefit_type: z.enum(["percent", "fixed", "bonus_points", "none"]),
  benefit_value: z.string().optional(),
  min_purchase: z.string().optional(),
  promo_code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,32}$/, "Use 3-32 letras, números, - ou _").optional().or(z.literal("")),
  usage_limit: z.string().optional().transform((v) => (v ? Number(v) : null)),
  per_customer: z.coerce.number().int().min(1).default(1),
  status: z.enum(["draft", "active"]),
}).superRefine((d, c) => {
  if (d.benefit_type !== "none") {
    const v = Number((d.benefit_value ?? "").replace(",", "."));
    if (!v || v <= 0) c.addIssue({ code: "custom", path: ["benefit_value"], message: "Informe o valor do benefício" });
    if (d.benefit_type === "percent" && v > 100) c.addIssue({ code: "custom", path: ["benefit_value"], message: "Máximo 100%" });
    if (!d.promo_code) c.addIssue({ code: "custom", path: ["promo_code"], message: "Defina o código usado no balcão" });
  }
  if (d.starts_at && d.ends_at && d.ends_at < d.starts_at) c.addIssue({ code: "custom", path: ["ends_at"], message: "Fim antes do início" });
});

const ts = (d?: string, end = false) => (d ? new Date(`${d}T${end ? "23:59:59" : "00:00:00"}-03:00`).toISOString() : null);

export async function createCampaign(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = schema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodError(parsed.error);
  const d = parsed.data;
  const supabase = await createClient();
  const value = Number((d.benefit_value ?? "0").replace(",", "."));
  const { data: campaign, error } = await supabase.from("campaigns").insert({
    organization_id: d.org_id, module: "business", name: d.name, description: d.description ?? "", kind: d.kind,
    status: d.status, starts_at: ts(d.starts_at), ends_at: ts(d.ends_at, true),
    audience: { segment: d.segment }, benefit: { type: d.benefit_type, value },
    rules: { min_purchase_cents: parseBRLToCents(d.min_purchase ?? "") ?? 0, per_customer: d.per_customer },
    usage_limit: d.usage_limit, promo_code: d.promo_code || null,
  }).select("id").single();
  if (error) return dbError(error);

  if (d.benefit_type !== "none" && d.promo_code) {
    const { error: e2 } = await supabase.from("coupons").insert({
      organization_id: d.org_id, campaign_id: campaign.id, code: d.promo_code, benefit_type: d.benefit_type, value,
      min_purchase_cents: parseBRLToCents(d.min_purchase ?? "") ?? 0, max_uses: d.usage_limit, max_uses_per_customer: d.per_customer,
      valid_from: ts(d.starts_at), valid_until: ts(d.ends_at, true), is_active: d.status === "active",
    });
    if (e2) {
      await supabase.from("campaigns").delete().eq("id", campaign.id);
      return dbError(e2);
    }
  }
  revalidatePath(`/app/${d.slug}/campanhas`);
  return { ok: true, message: "Campanha criada." };
}

export async function setCampaignStatus(orgId: string, slug: string, id: string, status: "active" | "paused" | "ended"): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("campaigns").update({ status }).eq("id", id).eq("organization_id", orgId);
  if (error) return dbError(error);
  await supabase.from("coupons").update({ is_active: status === "active" }).eq("campaign_id", id).eq("organization_id", orgId);
  revalidatePath(`/app/${slug}/campanhas`);
  return { ok: true };
}

export async function audienceCount(orgId: string, segment: string) {
  const supabase = await createClient();
  const [{ data: all }, { data: consented }] = await Promise.all([
    supabase.rpc("campaign_audience_count", { p_org: orgId, p_segment: segment, p_only_consented: false }),
    supabase.rpc("campaign_audience_count", { p_org: orgId, p_segment: segment, p_only_consented: true }),
  ]);
  return { all: (all as number) ?? 0, consented: (consented as number) ?? 0 };
}
