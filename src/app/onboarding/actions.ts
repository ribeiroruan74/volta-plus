"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { dbError, zodError, type ActionResult } from "@/lib/actions";
import { isValidCnpj, onlyDigits } from "@/lib/utils";

const schema = z
  .object({
    product: z.enum(["business", "supply", "industry"]),
    plan: z.string().min(1),
    trade_name: z.string().trim().min(2, "Informe o nome fantasia").max(120),
    legal_name: z.string().trim().max(160).optional(),
    cnpj: z.string().optional(),
    segment: z.string().trim().max(80).optional(),
    full_name: z.string().trim().min(2, "Informe seu nome").max(120),
    phone: z.string().transform((v) => onlyDigits(v)).refine((v) => v.length >= 10 && v.length <= 13, "Telefone inválido"),
  })
  .superRefine((d, ctx) => {
    const c = onlyDigits(d.cnpj ?? "");
    if (d.product !== "business" && !c) ctx.addIssue({ code: "custom", path: ["cnpj"], message: "CNPJ obrigatório para distribuidores e indústrias" });
    if (c && !isValidCnpj(c)) ctx.addIssue({ code: "custom", path: ["cnpj"], message: "CNPJ inválido" });
  });

export async function createOrganization(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = schema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodError(parsed.error);
  const d = parsed.data;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sessão expirada. Entre novamente." };
  await supabase.from("user_profiles").update({ full_name: d.full_name, phone: d.phone }).eq("id", user.id);
  const { data: orgId, error } = await supabase.rpc("create_organization", {
    p_product: d.product,
    p_trade_name: d.trade_name,
    p_legal_name: d.legal_name || null,
    p_cnpj: onlyDigits(d.cnpj ?? "") || null,
    p_segment: d.segment || null,
    p_plan_code: d.plan,
  });
  if (error) return dbError(error);

  if (d.product === "business") {
    // Programa padrão (editável): 1 ponto por real.
    await supabase.from("loyalty_programs").insert({ organization_id: orgId, name: `Clube ${d.trade_name}`.slice(0, 80) });
  }
  const { data: org } = await supabase.from("organizations").select("slug").eq("id", orgId).single();
  redirect(`/app/${org!.slug}`);
}
