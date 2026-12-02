"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/primitives";
import { adminSetFeature } from "./actions";

const MODULES: Record<string, [string, string][]> = {
  business: [["module.crm", "CRM"], ["module.loyalty", "Fidelidade"], ["module.campaigns", "Campanhas e cupons"], ["module.cashback", "Cashback"], ["module.referrals", "Indique e ganhe"],
    ["module.purchasing", "Compras e cotações"], ["module.requests", "Solicitações"], ["module.reports", "Relatórios"], ["module.ai", "VOLTA+ AI"]],
  supply: [["module.b2b_crm", "CRM B2B"], ["module.catalog", "Catálogo"], ["module.orders", "Pedidos"], ["module.reps", "Representantes"], ["module.b2b_rewards", "Bonificações B2B"],
    ["module.campaigns", "Campanhas"], ["module.requests", "Solicitações"], ["module.reports", "Relatórios"], ["module.ai", "VOLTA+ AI"]],
  industry: [["module.distributors", "Distribuidores"], ["module.trade", "Trade marketing"], ["module.sponsored", "Campanhas patrocinadas"], ["module.campaigns", "Campanhas"],
    ["module.requests", "Solicitações"], ["module.reports", "Relatórios"], ["module.ai", "VOLTA+ AI"]],
};
const LIMITS: Record<string, [string, string][]> = {
  business: [["limit.customers", "Clientes"], ["limit.members", "Usuários"], ["limit.campaigns_active", "Campanhas ativas"]],
  supply: [["limit.customers", "Clientes B2B"], ["limit.members", "Usuários"]],
  industry: [["limit.distributors", "Distribuidores"], ["limit.members", "Usuários"]],
};

export function PlanFeatures({ planId, product, features }: { planId: string; product: string; features: { feature_key: string; limit_value: number | null }[] }) {
  const [pending, start] = useTransition();
  const has = new Map(features.map((f) => [f.feature_key, f.limit_value]));
  const run = (k: string, on: boolean, limit: number | null) => start(async () => { const r = await adminSetFeature(planId, k, on, limit); r.ok ? toast.success(r.message) : toast.error(r.error); });
  return (
    <div className="grid gap-3 px-4 pb-4 text-[13px]">
      <div className="flex flex-wrap gap-x-4 gap-y-1.5">{MODULES[product].map(([k, l]) => (
        <label key={k} className="flex items-center gap-1.5"><input type="checkbox" disabled={pending} checked={has.has(k)} onChange={(e) => run(k, e.target.checked, null)} className="accent-forest" />{l}</label>))}</div>
      <div className="flex flex-wrap gap-3">{LIMITS[product].map(([k, l]) => (
        <label key={k} className="flex items-center gap-1.5 text-muted">{l}:
          <Input key={String(has.get(k))} className="h-7 w-24 text-xs" type="number" min={0} placeholder="ilimitado" defaultValue={has.get(k) ?? ""} disabled={pending}
            onBlur={(e) => { const v = e.target.value === "" ? null : Number(e.target.value); if (v !== (has.get(k) ?? null)) run(k, true, v); }} /></label>))}</div>
    </div>
  );
}
