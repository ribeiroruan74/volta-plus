import { FlaskConical } from "lucide-react";
import { getOrgContext, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { integrationStatus } from "@/lib/env";
import { Badge, Card, CardHeader, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { formatCents, formatDate } from "@/lib/utils";
import { featureLabels } from "@/lib/plan-features";
import { CancelControls, PlanPicker } from "./billing-client";

const STATUS: Record<string, [string, "success" | "warning" | "danger" | "neutral" | "lime"]> = {
  trialing: ["Em teste", "lime"], active: ["Ativa", "success"], past_due: ["Pagamento pendente", "warning"], suspended: ["Suspensa", "danger"], canceled: ["Cancelada", "neutral"],
};

export default async function Page({ params, searchParams }: { params: Promise<{ org: string }>; searchParams: Promise<{ recurso?: string }> }) {
  const { org: slug } = await params;
  const { recurso } = await searchParams;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "billing.view");
  const supabase = await createClient();
  const [{ data: sub }, { data: plans }, { data: payments }] = await Promise.all([
    supabase.from("subscriptions").select("*, plans(code, name)").eq("organization_id", ctx.org.id).single(),
    supabase.from("plans").select("id, code, name, description, price_monthly_cents, price_yearly_cents, is_custom_pricing, plan_features(feature_key, limit_value, enabled)").eq("product", ctx.org.product).eq("is_active", true).order("sort_order"),
    supabase.from("payments").select("*").eq("organization_id", ctx.org.id).order("created_at", { ascending: false }).limit(24),
  ]);
  const provider = integrationStatus().payments;
  const canManage = ctx.permissions.has("billing.manage") && !ctx.viaSupport && !ctx.org.is_demo;
  const st = STATUS[sub?.status ?? "canceled"];
  const plan = sub?.plans as unknown as { code: string; name: string } | null;

  return (
    <>
      <PageHeader title="Assinatura" />
      {recurso && <Card className="mb-6 border-warning/40 bg-warning/5 p-4 text-sm">Este recurso não está incluído no seu plano atual. Veja abaixo os planos que o liberam.</Card>}
      {!provider && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-dashed p-4 text-sm">
          <FlaskConical className="mt-0.5 size-4 shrink-0 text-muted" />
          <p className="text-muted"><b className="text-foreground">Modo de teste.</b> O gateway de pagamento (Asaas ou Mercado Pago) ainda não foi configurado.
            Trocas de plano funcionam e ficam registradas, mas <b>nenhuma cobrança real é feita</b>. Pagamentos de teste aparecem marcados.</p>
        </div>
      )}
      <Card className="mb-6 flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <p className="text-sm text-muted">Plano atual</p>
          <p className="text-lg font-semibold">{plan?.name} · {sub?.billing_cycle === "yearly" ? "anual" : "mensal"} <Badge tone={st[1]} className="ml-1 align-middle">{st[0]}</Badge></p>
          <p className="text-sm text-muted mt-0.5">
            {sub?.status === "trialing" ? `Teste até ${formatDate(sub.trial_ends_at)}` : `Período atual até ${formatDate(sub?.current_period_end)}`}
            {sub?.cancel_at_period_end && " · cancelamento agendado"} · {formatCents(sub?.price_cents)}
          </p>
        </div>
        {canManage && sub && sub.status !== "canceled" && <CancelControls orgId={ctx.org.id} slug={slug} scheduled={sub.cancel_at_period_end} />}
      </Card>
      <PlanPicker orgId={ctx.org.id} slug={slug} currentCode={plan?.code ?? ""} currentCycle={sub?.billing_cycle ?? "monthly"} canManage={canManage}
        plans={(plans ?? []).map((p) => ({ ...p, features: featureLabels((p.plan_features as { feature_key: string; limit_value: number | null; enabled: boolean }[]).filter((f) => f.enabled !== false)) }))} />
      <Card className="mt-6">
        <CardHeader title="Histórico de pagamentos" />
        {!payments?.length ? <EmptyState title="Nenhum pagamento ainda" /> : (
          <Table>
            <thead><tr><Th>Vencimento</Th><Th>Valor</Th><Th>Status</Th><Th>Origem</Th></tr></thead>
            <tbody>{payments.map((p) => (
              <tr key={p.id}><Td>{formatDate(p.due_date)}</Td><Td className="tabular">{formatCents(p.amount_cents)}</Td>
                <Td><Badge tone={p.status === "paid" ? "success" : p.status === "failed" ? "danger" : "neutral"}>{p.status === "paid" ? "Pago" : p.status}</Badge></Td>
                <Td>{p.is_test ? <Badge tone="outline">teste</Badge> : p.provider}</Td></tr>
            ))}</tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
