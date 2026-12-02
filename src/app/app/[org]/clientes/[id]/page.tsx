import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Sparkles, Coins, Receipt, CalendarClock } from "lucide-react";
import { getOrgContext, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, CardHeader, StatCard, Table, Td, Th, EmptyState } from "@/components/ui/primitives";
import { formatCents, formatDate, formatDateTime, formatNumber, formatPhone } from "@/lib/utils";
import { SEGMENTS } from "../segments";
import { EditCustomerForm } from "../customer-form";
import { AdjustPointsDialog, AnonymizeButton } from "./customer-actions";

const KIND: Record<string, string> = {
  earn: "Compra", bonus: "Bônus", referral: "Indicação", redeem: "Resgate", redeem_refund: "Devolução de resgate",
  reversal: "Estorno", expire: "Expiração", adjust: "Ajuste manual",
  credit: "Crédito", debit: "Uso", refund: "Devolução",
};

export default async function Page({ params }: { params: Promise<{ org: string; id: string }> }) {
  const { org: slug, id } = await params;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "customers.view");
  const supabase = await createClient();

  const [{ data: c }, { data: m }, { data: bal }, { data: tx }, { data: cb }, { data: sales }, { data: ref }] = await Promise.all([
    supabase.from("customers").select("*").eq("id", id).eq("organization_id", ctx.org.id).maybeSingle(),
    supabase.from("customer_metrics").select("*").eq("customer_id", id).maybeSingle(),
    supabase.from("customer_balances").select("*").eq("customer_id", id).maybeSingle(),
    supabase.from("reward_transactions").select("id, kind, points, description, created_at, expires_at").eq("customer_id", id).order("created_at", { ascending: false }).limit(100),
    supabase.from("cashback_transactions").select("id, kind, amount_cents, description, created_at, expires_at").eq("customer_id", id).order("created_at", { ascending: false }).limit(100),
    supabase.from("sales").select("id, amount_cents, discount_cents, cashback_used_cents, status, external_ref, created_at").eq("customer_id", id).order("created_at", { ascending: false }).limit(50),
    supabase.from("referrals").select("id, status").eq("referrer_id", id),
  ]);
  if (!c) notFound();

  const canManage = ctx.permissions.has("customers.manage") && ctx.accessLevel === "full";
  const canAdjust = ctx.permissions.has("rewards.manage") && ctx.accessLevel === "full";
  const canAnonymize = canManage && (ctx.role === "org_admin" || ctx.role === "manager");

  return (
    <>
      <Link href={`/app/${slug}/clientes`} className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-foreground"><ArrowLeft className="size-4" />Clientes</Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em]">{c.name}</h1>
          <p className="mt-1 text-sm text-muted">
            {[c.phone && formatPhone(c.phone), c.email, c.birthday && `aniversário ${formatDate(c.birthday)}`].filter(Boolean).join(" · ")}
          </p>
          <div className="mt-2 flex flex-wrap gap-1">
            {(m?.segments as string[] | undefined)?.map((s) => <Badge key={s} tone={SEGMENTS[s]?.tone}>{SEGMENTS[s]?.label}</Badge>)}
            {c.tags.map((t: string) => <Badge key={t} tone="outline">#{t}</Badge>)}
            {c.consumer_account_id && <Badge tone="success">Usa a carteira VOLTA+</Badge>}
            {c.marketing_consent ? <Badge tone="success">Aceita marketing</Badge> : <Badge>Sem consentimento de marketing</Badge>}
          </div>
        </div>
        <div className="flex gap-2">
          {canAdjust && <AdjustPointsDialog orgId={ctx.org.id} slug={slug} customerId={id} />}
          {canAnonymize && !c.anonymized_at && <AnonymizeButton orgId={ctx.org.id} slug={slug} customerId={id} />}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Saldo de pontos" value={formatNumber(bal?.points_balance)} icon={<Sparkles />} hint={bal && bal.points_balance < 0 ? "Negativo por estorno após resgate" : undefined} />
        <StatCard label="Cashback disponível" value={formatCents(bal?.cashback_balance_cents)} icon={<Coins />} hint="Crédito para compras nesta loja" />
        <StatCard label="Total comprado" value={formatCents(m?.total_spent_cents)} icon={<Receipt />} hint={`${m?.purchases ?? 0} compras · ticket ${formatCents(m?.avg_ticket_cents)}`} />
        <StatCard label="Retorno provável" value={m?.expected_return_at ? formatDate(m.expected_return_at) : "—"} icon={<CalendarClock />}
          hint={m?.days_since_last != null ? `última compra há ${m.days_since_last} dias` : "precisa de 2+ compras"} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader title="Extrato de pontos" description="Ledger imutável: cada movimento tem origem registrada." />
          {!tx?.length ? <EmptyState title="Sem movimentações" /> : (
            <Table>
              <thead><tr><Th>Data</Th><Th>Tipo</Th><Th>Descrição</Th><Th className="text-right">Pontos</Th></tr></thead>
              <tbody>{tx.map((t) => (
                <tr key={t.id}>
                  <Td className="text-muted whitespace-nowrap">{formatDateTime(t.created_at)}</Td>
                  <Td><Badge tone={t.points > 0 ? "success" : "neutral"}>{KIND[t.kind] ?? t.kind}</Badge></Td>
                  <Td className="text-muted">{t.description}{t.expires_at && <span className="block text-[11px]">expira {formatDate(t.expires_at)}</span>}</Td>
                  <Td className={`text-right tabular font-medium ${t.points > 0 ? "text-success" : ""}`}>{t.points > 0 ? "+" : ""}{formatNumber(t.points)}</Td>
                </tr>))}</tbody>
            </Table>
          )}
        </Card>
        <div className="grid gap-6 content-start">
          <Card>
            <CardHeader title="Compras" />
            {!sales?.length ? <EmptyState title="Nenhuma compra lançada" /> : (
              <Table><tbody>{sales.map((s) => (
                <tr key={s.id}>
                  <Td className="text-muted">{formatDateTime(s.created_at)}{s.external_ref && <span className="block text-[11px]">ref. {s.external_ref}</span>}</Td>
                  <Td className="text-right">
                    <span className={`tabular ${s.status === "canceled" ? "line-through text-muted" : "font-medium"}`}>{formatCents(s.amount_cents)}</span>
                    {s.status === "canceled" && <Badge tone="danger" className="ml-2">cancelada</Badge>}
                  </Td>
                </tr>))}</tbody></Table>
            )}
          </Card>
          {ctx.features.has("module.cashback") && (
            <Card>
              <CardHeader title="Extrato de cashback" description="Crédito promocional, não transferível." />
              {!cb?.length ? <EmptyState title="Sem cashback" /> : (
                <Table><tbody>{cb.map((t) => (
                  <tr key={t.id}><Td className="text-muted">{formatDateTime(t.created_at)} · {KIND[t.kind]}</Td>
                    <Td className="text-right tabular">{t.amount_cents > 0 ? "+" : ""}{formatCents(t.amount_cents)}</Td></tr>))}</tbody></Table>
              )}
            </Card>
          )}
          <Card className="p-5 text-sm">
            <p className="font-medium">Indique e ganhe</p>
            <p className="mt-1 text-muted">Código de indicação: <code className="rounded bg-surface-2 px-1.5 py-0.5 text-foreground">{c.referral_code}</code></p>
            <p className="mt-1 text-muted">{ref?.length ?? 0} indicações · {ref?.filter((r) => r.status === "rewarded").length ?? 0} qualificadas</p>
          </Card>
        </div>
      </div>

      {canManage && !c.anonymized_at && (
        <Card className="mt-6">
          <CardHeader title="Dados do cliente" />
          <div className="p-5 pt-0">
            <EditCustomerForm orgId={ctx.org.id} slug={slug} values={{ ...c, tags: c.tags }} />
          </div>
        </Card>
      )}
    </>
  );
}
