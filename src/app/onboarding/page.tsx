import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { createClient } from "@/lib/supabase/server";
import { getUser, getMemberships } from "@/lib/org-context";
import { OnboardingForm } from "./onboarding-form";

export const metadata = { title: "Nova empresa" };

export default async function Page() {
  const u = await getUser();
  if (!u) redirect("/entrar");
  const supabase = await createClient();
  const [{ data: plans }, memberships] = await Promise.all([
    supabase.from("plans").select("product, code, name, description, price_monthly_cents, is_custom_pricing, trial_days").eq("is_active", true).order("sort_order"),
    getMemberships(),
  ]);
  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <div className="flex items-center justify-between">
        <Logo />
        {memberships.length > 0 && <Link href="/app" className="text-sm text-muted hover:text-foreground">Voltar ao painel</Link>}
      </div>
      <h1 className="mt-12 text-[28px] font-semibold tracking-[-0.035em]">Vamos configurar sua empresa</h1>
      <p className="mt-2 text-muted">Escolha o produto que combina com o seu negócio. Você pode criar outras organizações depois.</p>
      <OnboardingForm plans={plans ?? []} name={u.profile?.full_name ?? ""} />
      <p className="mt-8 rounded-xl border border-dashed p-4 text-sm text-muted">Sua empresa já usa o VOLTA+? Peça ao administrador um <b className="text-foreground">convite</b> em Equipe — ao abrir o link, você entra direto na organização, sem criar outra.</p>
    </main>
  );
}
