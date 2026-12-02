import Link from "next/link";
import { AppShell } from "@/components/shell/app-shell";
import { DemoBanner } from "@/components/ui/primitives";
import { getMemberships, getOrgContext } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { PRODUCT_LABEL, visibleNav } from "@/lib/navigation";

const ROLE_LABEL: Record<string, string> = {
  org_admin: "Administrador", manager: "Gestor", finance: "Financeiro", buyer: "Comprador", seller: "Vendedor",
  employee: "Funcionário", sales_rep: "Representante comercial", supplier_partner: "Fornecedor parceiro",
};

export default async function OrgLayout({ children, params }: { children: React.ReactNode; params: Promise<{ org: string }> }) {
  const { org: slug } = await params;
  const ctx = await getOrgContext(slug);
  const memberships = await getMemberships();
  const supabase = await createClient();
  const { count: unread } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);

  // Guarda o último acesso para o redirecionamento de /app
  if (ctx.role) await supabase.from("user_profiles").update({ last_organization_id: ctx.org.id }).eq("id", ctx.userId);

  const trialDays = ctx.subscription?.status === "trialing" && ctx.subscription.trial_ends_at
    ? Math.ceil((new Date(ctx.subscription.trial_ends_at).getTime() - Date.now()) / 86_400_000) : null;
  const billing = `/app/${slug}/assinatura`;

  const banners = (
    <>
      {ctx.org.is_demo && <DemoBanner />}
      {ctx.viaSupport && (
        <div className="bg-warning/15 text-warning text-[12.5px] font-medium text-center py-1.5">
          Acesso de suporte assistido — somente leitura, todas as ações são auditadas.
        </div>
      )}
      {ctx.accessLevel === "limited" && (
        <div className="bg-warning/15 text-[12.5px] text-center py-1.5">
          Conta com acesso limitado (somente leitura) por pendência na assinatura. <Link className="underline font-medium" href={billing}>Regularizar</Link>
        </div>
      )}
      {ctx.accessLevel === "blocked" && (
        <div className="bg-danger text-white text-[12.5px] text-center py-1.5">
          Assinatura bloqueada. <Link className="underline font-medium" href={billing}>Ver assinatura</Link>
        </div>
      )}
      {trialDays !== null && trialDays >= 0 && trialDays <= 5 && !ctx.org.is_demo && (
        <div className="bg-surface-2 text-[12.5px] text-center py-1.5">
          Seu teste termina em {trialDays} {trialDays === 1 ? "dia" : "dias"}. <Link className="underline font-medium" href={billing}>Escolher plano</Link>
        </div>
      )}
    </>
  );

  return (
    <AppShell
      nav={visibleNav({ product: ctx.org.product, permissions: ctx.permissions, features: ctx.features })}
      org={ctx.org}
      orgs={memberships.map((m) => m.org)}
      user={{ name: ctx.fullName, email: ctx.email, isPlatformAdmin: ctx.isPlatformAdmin, role: ctx.role ? ROLE_LABEL[ctx.role] ?? ctx.role : "Suporte VOLTA+" }}
      productLabel={PRODUCT_LABEL[ctx.org.product]}
      banners={banners}
      unread={unread ?? 0}
    >
      {children}
    </AppShell>
  );
}
