import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Product } from "@/lib/navigation";

export type OrgContext = {
  userId: string;
  email: string;
  fullName: string;
  isPlatformAdmin: boolean;
  org: {
    id: string; slug: string; product: Product; trade_name: string; legal_name: string | null; cnpj: string | null;
    segment: string | null; is_demo: boolean; status: string; logo_url: string | null; address: Record<string, string>;
  };
  role: string | null;          // null quando é acesso de suporte assistido
  viaSupport: boolean;
  permissions: Set<string>;
  features: Set<string>;
  limits: Record<string, number | null>;
  accessLevel: "full" | "limited" | "blocked";
  subscription: { status: string; plan_code: string; plan_name: string; trial_ends_at: string | null } | null;
};

export const getUser = cache(async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from("user_profiles").select("full_name, is_platform_admin, last_organization_id").eq("id", user.id).single();
  return { user, profile };
});

export const getMemberships = cache(async () => {
  const supabase = await createClient();
  const u = await getUser();
  if (!u) return [];
  const { data } = await supabase
    .from("organization_members")
    .select("role_key, organizations!inner(id, slug, trade_name, product, is_demo)")
    .eq("user_id", u.user.id)
    .eq("status", "active");
  return (data ?? []).map((m) => ({
    role: m.role_key as string,
    org: m.organizations as unknown as { id: string; slug: string; trade_name: string; product: Product; is_demo: boolean },
  }));
});

export const getOrgContext = cache(async (slug: string): Promise<OrgContext> => {
  const supabase = await createClient();
  const u = await getUser();
  if (!u) redirect("/entrar");

  const { data: org } = await supabase
    .from("organizations")
    .select("id, slug, product, trade_name, legal_name, cnpj, segment, is_demo, status, logo_url, address")
    .eq("slug", slug)
    .maybeSingle();
  if (!org) notFound(); // RLS: sem vínculo = inexistente

  const [{ data: member }, { data: sub }, { data: access }, { data: support }] = await Promise.all([
    supabase.from("organization_members").select("role_key").eq("organization_id", org.id).eq("user_id", u.user.id).eq("status", "active").maybeSingle(),
    supabase.from("subscriptions").select("status, trial_ends_at, plan_id, plans(code, name)").eq("organization_id", org.id).maybeSingle(),
    supabase.rpc("org_access_level", { p_org: org.id }),
    supabase.rpc("has_support_access", { p_org: org.id }),
  ]);

  const role = member?.role_key ?? null;
  const viaSupport = !role && Boolean(support);
  if (!role && !viaSupport) notFound();

  let permissions = new Set<string>();
  if (role) {
    const { data: rp } = await supabase.from("role_permissions").select("permission_key").eq("role_key", role);
    permissions = new Set((rp ?? []).map((r) => r.permission_key));
  } else {
    const { data: perms } = await supabase.from("permissions").select("key, is_financial");
    permissions = new Set((perms ?? []).filter((p) => p.key.endsWith(".view") && !p.is_financial).map((p) => p.key));
  }

  const features = new Set<string>();
  const limits: Record<string, number | null> = {};
  if (sub?.plan_id) {
    const { data: pf } = await supabase.from("plan_features").select("feature_key, enabled, limit_value").eq("plan_id", sub.plan_id);
    for (const f of pf ?? []) {
      if (f.feature_key.startsWith("limit.")) limits[f.feature_key] = f.limit_value;
      else if (f.enabled) features.add(f.feature_key);
    }
  }
  const plan = sub?.plans as unknown as { code: string; name: string } | null;

  return {
    userId: u.user.id,
    email: u.user.email ?? "",
    fullName: u.profile?.full_name || u.user.email?.split("@")[0] || "",
    isPlatformAdmin: Boolean(u.profile?.is_platform_admin),
    org: { ...org, address: (org.address ?? {}) as Record<string, string> } as OrgContext["org"],
    role,
    viaSupport,
    permissions,
    features,
    limits,
    accessLevel: (access as OrgContext["accessLevel"]) ?? "blocked",
    subscription: sub ? { status: sub.status, trial_ends_at: sub.trial_ends_at, plan_code: plan?.code ?? "", plan_name: plan?.name ?? "" } : null,
  };
});

export function requirePermission(ctx: OrgContext, permission: string) {
  if (!ctx.permissions.has(permission)) notFound();
}
export function requireFeature(ctx: OrgContext, feature: string) {
  if (!ctx.features.has(feature)) redirect(`/app/${ctx.org.slug}/assinatura?recurso=${encodeURIComponent(feature)}`);
}
