import { getOrgContext, requireFeature, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, CardHeader, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { formatDateTime, formatNumber } from "@/lib/utils";
import { CreateProgramButton, ProgramForm, RewardDialog, RuleDialog, RuleToggle } from "./program-forms";

const WD = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export default async function Page({ params }: { params: Promise<{ org: string }> }) {
  const { org: slug } = await params;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "rewards.view");
  requireFeature(ctx, "module.loyalty");
  const supabase = await createClient();
  const { data: program } = await supabase.from("loyalty_programs").select("*").eq("organization_id", ctx.org.id).maybeSingle();
  const canManage = ctx.permissions.has("rewards.manage") && ctx.accessLevel === "full";

  if (!program) {
    return (
      <>
        <PageHeader title="Programa de fidelidade" />
        <Card><EmptyState title="Nenhum programa configurado" description="Crie o programa com as regras padrão (1 ponto por real) e ajuste depois."
          action={canManage && <CreateProgramButton orgId={ctx.org.id} slug={slug} />} /></Card>
      </>
    );
  }

  const [{ data: rewards }, { data: rules }, { data: changes }] = await Promise.all([
    supabase.from("reward_catalog").select("*").eq("program_id", program.id).order("points_cost"),
    supabase.from("loyalty_rules").select("*").eq("program_id", program.id).order("created_at", { ascending: false }),
    canManage ? supabase.from("loyalty_program_changes").select("id, before, after, created_at").eq("program_id", program.id).order("created_at", { ascending: false }).limit(10) : Promise.resolve({ data: [] }),
  ]);
  const base = { orgId: ctx.org.id, slug, programId: program.id };
  const hasCashback = ctx.features.has("module.cashback");
  const hasReferrals = ctx.features.has("module.referrals");

  return (
    <>
      <PageHeader title={program.name} description="Regras de acúmulo, validade, recompensas e indicações." />
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <Card>
          <CardHeader title="Configuração" description={program.is_active ? "Programa ativo" : "Programa pausado — o balcão não lança pontos."} />
          <div className="p-5 pt-0"><ProgramForm {...base} program={program} canManage={canManage} hasCashback={hasCashback} hasReferrals={hasReferrals} /></div>
        </Card>
        <div className="grid gap-6 content-start">
          <Card>
            <CardHeader title="Recompensas" description="O que o cliente pode resgatar." action={canManage && <RewardDialog {...base} />} />
            {!rewards?.length ? <EmptyState title="Nenhuma recompensa" description="Ex.: café grátis por 100 pontos." /> : (
              <ul className="divide-y border-t">
                {rewards.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div>
                      <p className="text-sm font-medium">{r.name} {!r.is_active && <Badge>inativa</Badge>}</p>
                      <p className="text-xs text-muted">{formatNumber(r.points_cost)} pontos{r.stock != null && ` · estoque ${r.stock}`}</p>
                    </div>
                    {canManage && <RewardDialog {...base} reward={r} />}
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title="Regras de acúmulo" description="Multiplicadores e bônus por período, dia ou valor." action={canManage && <RuleDialog {...base} />} />
            {!rules?.length ? <EmptyState title="Sem regras extras" description="Ex.: pontos em dobro às terças." /> : (
              <ul className="divide-y border-t">
                {rules.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div>
                      <p className="text-sm font-medium">{r.name}</p>
                      <p className="text-xs text-muted">
                        {r.kind === "multiplier" ? `${String(r.value).replace(".", ",")}x pontos` : `+${formatNumber(Number(r.value))} pontos`}
                        {r.weekdays && ` · ${(r.weekdays as number[]).map((d) => WD[d]).join(", ")}`}
                        {r.min_amount_cents > 0 && ` · compras a partir de R$ ${(r.min_amount_cents / 100).toFixed(2).replace(".", ",")}`}
                        {r.valid_until && ` · até ${new Date(r.valid_until).toLocaleDateString("pt-BR")}`}
                      </p>
                    </div>
                    {canManage ? <RuleToggle orgId={ctx.org.id} slug={slug} id={r.id} active={r.is_active} /> : <Badge>{r.is_active ? "ativa" : "inativa"}</Badge>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
      {canManage && !!changes?.length && (
        <Card className="mt-6">
          <CardHeader title="Histórico de alterações" />
          <Table>
            <thead><tr><Th>Quando</Th><Th>Alterações</Th></tr></thead>
            <tbody>{changes.map((c) => {
              const b = c.before as Record<string, unknown>, a = c.after as Record<string, unknown>;
              const diff = Object.keys(a).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
              return (
                <tr key={c.id}><Td className="text-muted whitespace-nowrap">{formatDateTime(c.created_at)}</Td>
                  <Td className="text-xs">{diff.map((k) => <span key={k} className="mr-3 inline-block"><code>{k}</code>: {String(b[k] ?? "—")} → <b>{String(a[k] ?? "—")}</b></span>)}</Td></tr>
              );
            })}</tbody>
          </Table>
        </Card>
      )}
    </>
  );
}
