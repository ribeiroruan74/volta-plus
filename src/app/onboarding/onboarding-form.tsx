"use client";

import { useActionState, useState } from "react";
import { Loader2, Store, Truck, Factory, Check } from "lucide-react";
import { createOrganization } from "./actions";
import { Button, Field, Input } from "@/components/ui/primitives";
import { cn, formatCents } from "@/lib/utils";

const SEGMENTS: Record<string, string[]> = {
  business: ["Cafeteria", "Restaurante", "Padaria", "Barbearia", "Salão de beleza", "Loja de roupas", "Pet shop", "Farmácia", "Mercado", "Academia", "Ótica", "Serviços"],
  supply: ["Distribuidor de cosméticos", "Distribuidor de alimentos", "Distribuidor de bebidas", "Atacadista", "Distribuidor de higiene e limpeza", "Distribuidor farmacêutico"],
  industry: ["Alimentos", "Bebidas", "Café", "Cosméticos", "Higiene pessoal", "Limpeza", "Farmacêutica"],
};

type Plan = { product: string; code: string; name: string; description: string; price_monthly_cents: number; is_custom_pricing: boolean; trial_days: number };

const PRODUCTS = [
  { key: "business", name: "Business", icon: Store, text: "Lojas, cafeterias, barbearias e serviços. CRM, fidelidade, cashback e compras." },
  { key: "supply", name: "Supply", icon: Truck, text: "Distribuidores e atacadistas. CRM B2B, catálogo, pedidos e bonificações." },
  { key: "industry", name: "Industry", icon: Factory, text: "Fabricantes. Distribuidores, trade marketing e campanhas patrocinadas." },
] as const;

export function OnboardingForm({ plans, name }: { plans: Plan[]; name: string }) {
  const [state, action, pending] = useActionState(createOrganization, null);
  const [product, setProduct] = useState<string>("business");
  const [plan, setPlan] = useState("start");
  const fe = (k: string) => (state && !state.ok ? state.fieldErrors?.[k] : undefined);
  const productPlans = plans.filter((p) => p.product === product);

  return (
    <form action={action} className="mt-10 grid gap-10">
      <input type="hidden" name="product" value={product} />
      <input type="hidden" name="plan" value={plan} />
      <section className="grid gap-4 sm:grid-cols-2">
        <p className="text-[13px] font-medium sm:col-span-2">1. Seus dados</p>
        <Field label="Seu nome" error={fe("full_name")}><Input name="full_name" defaultValue={name} required /></Field>
        <Field label="Telefone (WhatsApp)" error={fe("phone")}><Input name="phone" inputMode="tel" placeholder="(81) 99999-0000" required /></Field>
      </section>

      <section>
        <p className="text-[13px] font-medium mb-3">2. Produto</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {PRODUCTS.map((p) => (
            <button type="button" key={p.key}
              onClick={() => { setProduct(p.key); setPlan("start"); }}
              className={cn("rounded-2xl border bg-surface p-4 text-left transition-all hover:border-foreground/30",
                product === p.key && "border-forest ring-2 ring-forest/15 dark:border-lime dark:ring-lime/20")}>
              <p.icon className="size-5" />
              <p className="mt-3 font-semibold">{p.name}</p>
              <p className="mt-1 text-[13px] leading-snug text-muted">{p.text}</p>
            </button>
          ))}
        </div>
      </section>

      <section>
        <p className="text-[13px] font-medium mb-3">3. Plano <span className="font-normal text-muted">— todos começam em teste gratuito</span></p>
        <div className="grid gap-3 sm:grid-cols-3">
          {productPlans.map((p) => (
            <button type="button" key={p.code} onClick={() => setPlan(p.code)}
              className={cn("relative rounded-2xl border bg-surface p-4 text-left transition-all hover:border-foreground/30",
                plan === p.code && "border-forest ring-2 ring-forest/15 dark:border-lime dark:ring-lime/20")}>
              {plan === p.code && <Check className="absolute right-3 top-3 size-4" />}
              <p className="font-semibold">{p.name}</p>
              <p className="mt-1 text-lg font-semibold tabular">{p.is_custom_pricing && "a partir de "}{formatCents(p.price_monthly_cents)}<span className="text-xs font-normal text-muted">/mês</span></p>
              <p className="mt-1 text-[12.5px] text-muted leading-snug">{p.description}</p>
              <p className="mt-2 text-[11.5px] text-muted">{p.trial_days} dias de teste</p>
            </button>
          ))}
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <p className="text-[13px] font-medium sm:col-span-2">4. Dados da empresa</p>
        <Field label="Nome fantasia" error={fe("trade_name")}><Input name="trade_name" required /></Field>
        <Field label="Segmento" error={fe("segment")}><Input name="segment" list="segmentos" placeholder="Escolha ou digite" required />
          <datalist id="segmentos">{(SEGMENTS[product] ?? []).map((s) => <option key={s} value={s} />)}</datalist></Field>
        <Field label="Razão social" error={fe("legal_name")}><Input name="legal_name" /></Field>
        <Field label={product === "business" ? "CNPJ (opcional)" : "CNPJ"} error={fe("cnpj")}>
          <Input name="cnpj" inputMode="numeric" placeholder="00.000.000/0000-00" required={product !== "business"} />
        </Field>
      </section>

      {state && !state.ok && !state.fieldErrors && <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{state.error}</p>}
      <div className="flex justify-end">
        <Button size="lg" disabled={pending}>{pending && <Loader2 className="animate-spin" />}Criar empresa e começar teste</Button>
      </div>
    </form>
  );
}
