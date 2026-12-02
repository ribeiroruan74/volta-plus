import { createClient } from "@/lib/supabase/server";
import { Card, CardHeader, PageHeader } from "@/components/ui/primitives";
import { PlanRow } from "../admin-client";
import { PlanFeatures } from "../plan-features";

export default async function Page() {
  const supabase = await createClient();
  const { data } = await supabase.from("plans").select("id, product, name, price_monthly_cents, price_yearly_cents, trial_days, is_active, sort_order, plan_features(feature_key, limit_value, enabled)").order("product").order("sort_order");
  const groups = ["business", "supply", "industry"] as const;
  const LABEL = { business: "VOLTA+ Business", supply: "VOLTA+ Supply", industry: "VOLTA+ Industry" };
  return (
    <>
      <PageHeader title="Planos e preços" description="Valores são hipóteses comerciais. Preços valem para novas contratações e trocas de plano. Recursos e limites valem imediatamente para todos os assinantes do plano." />
      <div className="grid gap-6">
        {groups.map((g) => (
          <Card key={g}><CardHeader title={LABEL[g]} />
            {(data ?? []).filter((p) => p.product === g).map((p) => <div key={p.id}><PlanRow plan={p} /><PlanFeatures planId={p.id} product={g} features={(p.plan_features as { feature_key: string; limit_value: number | null; enabled: boolean }[]).filter((f) => f.enabled !== false)} /></div>)}
          </Card>
        ))}
      </div>
    </>
  );
}
