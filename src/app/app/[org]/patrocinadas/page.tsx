import { Info, Megaphone, Plus } from "lucide-react";
import { getOrgContext, requireFeature, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { Badge, Button, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui/primitives";
import { FormDialog } from "@/components/crud/form-dialog";
import { ActionButton } from "@/components/crud/action-button";
import { formatCents, formatDate } from "@/lib/utils";
import { saveSponsored } from "../_industry/actions";
import { setCampaignState } from "../_supply/actions";

const OBJ: [string, string][] = [["recompra", "Recompra"], ["lancamento", "Lançamento"], ["estrategico", "Produto estratégico"], ["mix", "Mix de produtos"], ["volume", "Aumento de volume"], ["reativacao", "Recuperar clientes inativos"]];
type R = { ready: boolean; days: number; current_cents: number; previous_cents: number; incremental_cents: number; spent_cents: number; roi: number | null; distributors_sharing: number };

export default async function Page({ params }: { params: Promise<{ org: string }> }) {
  const { org: slug } = await params;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "trade.view");
  requireFeature(ctx, "module.sponsored");
  const supabase = await createClient();
  const [{ data: camps }, { data: budgets }] = await Promise.all([
    supabase.from("campaigns").select("*").eq("organization_id", ctx.org.id).eq("module", "industry").order("created_at", { ascending: false }),
    supabase.from("trade_budgets").select("id, name").eq("organization_id", ctx.org.id).eq("status", "active"),
  ]);
  const results = new Map(await Promise.all((camps ?? []).map(async (c) => [c.id, (await supabase.rpc("sponsored_campaign_result", { p_campaign: c.id })).data as R] as const)));
  const can = ctx.permissions.has("trade.manage") && ctx.accessLevel === "full";
  const obj = new Map(OBJ);
  return (
    <>
      <PageHeader title="Campanhas patrocinadas" description="Incentivos financiados pela indústria e executados pelos distribuidores parceiros."
        actions={can && <FormDialog title="Nova campanha patrocinada" trigger={<Button><Plus />Nova campanha</Button>} action={saveSponsored} hidden={{ org_id: ctx.org.id, slug }}
          fields={[{ name: "name", label: "Nome", required: true, full: true }, { name: "objective", label: "Objetivo", type: "select", options: OBJ },
            { name: "budget_id", label: "Orçamento", type: "select", options: [["", "—"], ...(budgets ?? []).map((b) => [b.id, b.name] as [string, string])] },
            { name: "starts_at", label: "Início", type: "date", required: true }, { name: "ends_at", label: "Fim", type: "date", required: true },
            { name: "description", label: "Regras, metas e público participante", type: "textarea" }]} />} />
      <div className="mb-6 flex gap-3 rounded-2xl border border-dashed p-4 text-sm text-muted">
        <Info className="mt-0.5 size-4 shrink-0" />
        <p><b className="text-foreground">Como ler os resultados:</b> comparamos o sell-in dos SKUs no período da campanha com o período anterior de mesma duração, apenas dos distribuidores que liberaram dados. Isso mostra correlação, não prova que a campanha causou a variação — sazonalidade, preço e ruptura também influenciam.</p>
      </div>
      {!camps?.length ? <Card><EmptyState icon={<Megaphone />} title="Nenhuma campanha" /></Card> : (
        <div className="grid gap-4 lg:grid-cols-2">{camps.map((c) => {
          const r = results.get(c.id);
          return (
            <Card key={c.id}>
              <CardHeader title={<>{c.name} <Badge tone={c.status === "active" ? "success" : "neutral"} className="ml-1">{c.status === "active" ? "Ativa" : c.status === "paused" ? "Pausada" : "Encerrada"}</Badge></>}
                description={`${obj.get((c.rules as { objective?: string }).objective ?? "") ?? ""} · ${formatDate(c.starts_at)} a ${formatDate(c.ends_at)}`}
                action={can && c.status !== "ended" && <ActionButton variant="ghost" action={setCampaignState.bind(null, ctx.org.id, slug, c.id, "ended", "/patrocinadas")}>Encerrar</ActionButton>} />
              {r?.ready && (
                <div className="grid grid-cols-2 gap-3 px-5 pb-5 text-sm">
                  <div><p className="text-xs text-muted">Sell-in no período</p><p className="text-lg font-semibold tabular">{formatCents(r.current_cents)}</p></div>
                  <div><p className="text-xs text-muted">Período anterior ({r.days} dias)</p><p className="text-lg font-semibold tabular">{formatCents(r.previous_cents)}</p></div>
                  <div><p className="text-xs text-muted">Variação</p><p className={`text-lg font-semibold tabular ${r.incremental_cents >= 0 ? "text-success" : "text-danger"}`}>{r.incremental_cents >= 0 ? "+" : ""}{formatCents(r.incremental_cents)}</p></div>
                  <div><p className="text-xs text-muted">Verba aprovada · ROI estimado</p><p className="text-lg font-semibold tabular">{formatCents(r.spent_cents)} · {r.roi != null ? `${String(r.roi).replace(".", ",")}x` : "—"}</p></div>
                  <p className="col-span-2 text-[11px] text-muted">Base: {r.distributors_sharing} distribuidor(es) compartilhando vendas por SKU. ROI = (variação − verba) ÷ verba, sobre faturamento, não lucro.</p>
                </div>
              )}
            </Card>
          );
        })}</div>
      )}
    </>
  );
}
