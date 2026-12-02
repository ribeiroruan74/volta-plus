import Link from "next/link";
import { Check } from "lucide-react";
import { Badge, Button } from "@/components/ui/primitives";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { FALLBACK_PLANS } from "@/lib/plans-catalog";
import { featureLabels } from "@/lib/plan-features";
import { formatCents } from "@/lib/utils";

export const metadata = { title: "Planos" };
export const revalidate = 300;

type Plan = { product: string; code: string; name: string; description: string; price_monthly_cents: number; is_custom_pricing: boolean; features?: string[] };

export default async function Page() {
  let plans: Plan[] = FALLBACK_PLANS.map((p) => ({ ...p }));
  if (isSupabaseConfigured) {
    const supabase = await createClient();
    const { data } = await supabase.from("plans").select("product, code, name, description, price_monthly_cents, is_custom_pricing, plan_features(feature_key, limit_value, enabled)").eq("is_active", true).order("sort_order");
    if (data?.length) plans = data.map((p) => ({ ...p, features: featureLabels((p.plan_features as { feature_key: string; limit_value: number | null; enabled: boolean }[]).filter((f) => f.enabled !== false)) }));
  }
  const groups = [
    ["business", "VOLTA+ Business", "Para lojas e prestadores de serviço", true],
    ["supply", "VOLTA+ Supply", "Para distribuidores e atacadistas", false],
    ["industry", "VOLTA+ Industry", "Para fabricantes e indústrias", false],
  ] as const;
  return (
    <div className="mx-auto max-w-6xl px-6 py-16">
      <h1 className="text-4xl font-semibold tracking-[-0.04em]">Planos</h1>
      <p className="mt-3 max-w-xl text-muted">Teste grátis em qualquer plano. Pague mensal ou anual (2 meses de desconto). Troque ou cancele quando quiser.</p>
      {groups.map(([key, title, sub, live]) => (
        <section key={key} className="mt-14">
          <div className="flex items-center gap-3"><h2 className="text-xl font-semibold tracking-tight">{title}</h2>{!live && <Badge tone="outline">módulos em desenvolvimento</Badge>}</div>
          <p className="text-sm text-muted">{sub}</p>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {plans.filter((p) => p.product === key).map((p, i) => (
              <div key={p.code} className={`flex flex-col rounded-2xl border bg-surface p-6 shadow-card ${i === 1 ? "ring-2 ring-forest/80 dark:ring-lime/60" : ""}`}>
                <div className="flex items-center justify-between"><p className="font-semibold">{p.name}</p>{i === 1 && <Badge tone="lime">mais escolhido</Badge>}</div>
                <p className="mt-3 text-3xl font-semibold tracking-tight tabular">{p.is_custom_pricing && <span className="text-sm font-normal text-muted">a partir de </span>}{formatCents(p.price_monthly_cents)}<span className="text-sm font-normal text-muted">/mês</span></p>
                <p className="mt-2 text-sm text-muted">{p.description}</p>
                {p.features && <ul className="mt-5 grid flex-1 gap-2 text-sm">{p.features.map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-[#5e9e2a]" />{f}</li>)}</ul>}
                <Button asChild className="mt-6" variant={i === 1 ? "default" : "outline"}><Link href={p.is_custom_pricing ? "/contato" : "/cadastro"}>{p.is_custom_pricing ? "Falar com vendas" : "Começar teste"}</Link></Button>
              </div>
            ))}
          </div>
        </section>
      ))}
      <p className="mt-10 text-xs text-muted">Valores em reais. Recursos de módulos em desenvolvimento são liberados conforme ficam prontos, sem custo adicional no plano contratado.</p>
    </div>
  );
}
