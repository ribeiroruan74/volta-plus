import { PageHeader } from "@/components/ui/primitives";
import { createClient } from "@/lib/supabase/server";
import { Simulator } from "./simulator-client";

export default async function Page() {
  const supabase = await createClient();
  const { data: plans } = await supabase.from("plans").select("product, code, price_monthly_cents").eq("code", "pro");
  const t = (p: string) => (plans?.find((x) => x.product === p)?.price_monthly_cents ?? 0) / 100;
  return (
    <>
      <PageHeader title="Simulador de crescimento" description="Projeção mensal com cenários conservador, base e otimista. Estimativa para planejamento — não é previsão de resultado." />
      <Simulator defaults={{ business: t("business"), supply: t("supply"), industry: t("industry") }} />
    </>
  );
}
