import { getOrgContext, requireFeature, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/primitives";
import { Counter } from "./counter";

export const metadata = { title: "Balcão" };

export default async function Page({ params }: { params: Promise<{ org: string }> }) {
  const { org: slug } = await params;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "rewards.operate");
  requireFeature(ctx, "module.loyalty");
  const supabase = await createClient();
  const [{ data: program }, { data: rewards }] = await Promise.all([
    supabase.from("loyalty_programs").select("name, points_per_real, cashback_percent, cashback_max_use_percent, is_active").eq("organization_id", ctx.org.id).maybeSingle(),
    supabase.from("reward_catalog").select("id, name, points_cost, stock").eq("organization_id", ctx.org.id).eq("is_active", true).order("points_cost"),
  ]);
  return (
    <>
      <PageHeader title="Balcão" description={program ? `${program.name} · ${String(program.points_per_real).replace(".", ",")} ponto(s) por R$ 1` : "Configure o programa de fidelidade para começar."} />
      <Counter orgId={ctx.org.id} slug={slug} rewards={rewards ?? []} cashbackEnabled={ctx.features.has("module.cashback") && Number(program?.cashback_percent ?? 0) > 0}
        maxCashbackPercent={Number(program?.cashback_max_use_percent ?? 0)} readOnly={ctx.accessLevel !== "full"} programActive={Boolean(program?.is_active)} />
    </>
  );
}
