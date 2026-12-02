import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getUser } from "@/lib/org-context";
import { Badge, Card, CardHeader, EmptyState } from "@/components/ui/primitives";
import { formatDateTime, formatNumber, formatCents } from "@/lib/utils";
import { JoinProgram, RedeemList } from "./program-client";

type W = { customer_id: string; organization_id: string; slug: string; trade_name: string; program_name: string; points: number; cashback_cents: number };
type P = { slug: string; trade_name: string; segment: string | null; program_name: string; points_per_real: number; is_demo: boolean };

const KIND: Record<string, string> = { earn: "Compra", bonus: "Bônus", referral: "Indicação", redeem: "Resgate", redeem_refund: "Devolução", reversal: "Estorno", expire: "Expirado", adjust: "Ajuste" };

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const supabase = await createClient();
  const { data: pub } = await supabase.rpc("public_programs");
  const program = ((pub ?? []) as P[]).find((p) => p.slug === slug);
  if (!program) notFound();
  const u = await getUser();
  const { data: wallet } = u ? await supabase.rpc("my_wallet") : { data: [] };
  const me = ((wallet ?? []) as W[]).find((w) => w.slug === slug);

  const back = <Link href={u ? "/carteira/inicio" : "/carteira"} className="mb-4 inline-flex items-center gap-1 text-sm text-muted"><ArrowLeft className="size-4" />Carteira</Link>;
  const header = (
    <div className="mb-6">
      <h1 className="text-2xl font-semibold tracking-[-0.03em]">{program.trade_name} {program.is_demo && <Badge tone="lime">demo</Badge>}</h1>
      <p className="text-sm text-muted">{program.program_name} · {String(program.points_per_real).replace(".", ",")} ponto(s) por R$ 1</p>
    </div>
  );
  if (!me) return <div className="animate-rise">{back}{header}<JoinProgram slug={slug} loggedIn={Boolean(u)} name={program.trade_name} /></div>;

  const [{ data: rewards }, { data: tx }, { data: reds }, { data: coupons }] = await Promise.all([
    supabase.from("reward_catalog").select("id, name, description, points_cost, stock").eq("organization_id", me.organization_id).eq("is_active", true).order("points_cost"),
    supabase.from("reward_transactions").select("id, kind, points, description, created_at").eq("customer_id", me.customer_id).order("created_at", { ascending: false }).limit(50),
    supabase.from("reward_redemptions").select("id, code, status, expires_at, reward_catalog(name)").eq("customer_id", me.customer_id).eq("status", "pending").gt("expires_at", new Date().toISOString()),
    supabase.rpc("my_program_coupons", { p_org_slug: slug }),
  ]);
  const cps = (coupons ?? []) as { code: string; benefit_type: string; value: number; min_purchase_cents: number; valid_until: string | null; campaign: string | null }[];

  return (
    <div className="grid gap-6 animate-rise">
      <div>{back}{header}</div>
      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4"><p className="text-xs text-muted">Pontos</p><p className="text-2xl font-semibold tabular">{formatNumber(me.points)}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted">Cashback</p><p className="text-2xl font-semibold tabular">{formatCents(me.cashback_cents)}</p></Card>
      </div>
      {!!reds?.length && (
        <Card>
          <CardHeader title="Códigos para usar" description="Mostre no caixa. Cada código vale uma vez." />
          <ul className="divide-y border-t">{reds.map((r) => (
            <li key={r.id} className="flex items-center justify-between px-5 py-3">
              <span className="text-sm">{(r.reward_catalog as unknown as { name: string }).name}<span className="block text-xs text-muted">até {formatDateTime(r.expires_at)}</span></span>
              <span className="font-mono text-lg font-semibold tracking-[0.15em]">{r.code}</span>
            </li>
          ))}</ul>
        </Card>
      )}
      {!!cps.length && (
        <Card>
          <CardHeader title="Cupons disponíveis" description="Informe o código no caixa." />
          <ul className="divide-y border-t">{cps.map((c) => (
            <li key={c.code} className="flex items-center justify-between px-5 py-3 text-sm">
              <span>{c.benefit_type === "percent" ? `${c.value}% de desconto` : c.benefit_type === "fixed" ? `${formatCents(Number(c.value) * 100)} de desconto` : `+${c.value} pontos`}
                <span className="block text-xs text-muted">{[c.campaign, c.min_purchase_cents > 0 && `mín. ${formatCents(c.min_purchase_cents)}`, c.valid_until && `até ${formatDateTime(c.valid_until)}`].filter(Boolean).join(" · ")}</span></span>
              <code className="rounded-lg bg-lime/50 px-2 py-1 font-mono font-semibold dark:bg-lime/15">{c.code}</code>
            </li>))}</ul>
        </Card>
      )}
      <Card>
        <CardHeader title="Recompensas" />
        {!rewards?.length ? <EmptyState title="Nenhuma recompensa disponível" /> :
          <RedeemList orgId={me.organization_id} customerId={me.customer_id} slug={slug} points={me.points} rewards={rewards} />}
      </Card>
      <Card>
        <CardHeader title="Extrato" />
        {!tx?.length ? <EmptyState title="Sem movimentações ainda" /> : (
          <ul className="divide-y border-t">{tx.map((t) => (
            <li key={t.id} className="flex items-center justify-between px-5 py-3 text-sm">
              <span>{KIND[t.kind] ?? t.kind}<span className="block text-xs text-muted">{formatDateTime(t.created_at)}</span></span>
              <span className={`tabular font-medium ${t.points > 0 ? "text-success" : ""}`}>{t.points > 0 ? "+" : ""}{formatNumber(t.points)}</span>
            </li>
          ))}</ul>
        )}
      </Card>
    </div>
  );
}
