import { Network, Plus } from "lucide-react";
import { getOrgContext, requireFeature, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { Badge, Button, Card, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { FormDialog } from "@/components/crud/form-dialog";
import { ActionButton } from "@/components/crud/action-button";
import { formatCents, formatDate } from "@/lib/utils";
import { inviteDistributor } from "../_industry/actions";
import { endLink } from "../_supply/actions";
import { SCOPES } from "../_supply/labels";

export default async function Page({ params }: { params: Promise<{ org: string }> }) {
  const { org: slug } = await params;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "distributors.view");
  requireFeature(ctx, "module.distributors");
  const supabase = await createClient();
  const [{ data: links }, { data: sell }] = await Promise.all([
    supabase.from("distributor_links").select("*, data_sharing_grants(scope, revoked_at)").eq("industry_org_id", ctx.org.id).order("created_at", { ascending: false }),
    supabase.rpc("industry_sell_in", { p_industry: ctx.org.id, p_from: new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10), p_to: new Date().toISOString().slice(0, 10) }),
  ]);
  const ids = (links ?? []).map((l) => l.distributor_org_id);
  const { data: names } = ids.length ? await supabase.rpc("public_org_names", { p_ids: ids }) : { data: [] };
  const name = new Map(((names ?? []) as { id: string; trade_name: string }[]).map((n) => [n.id, n.trade_name]));
  const byDist = new Map((((sell as { by_distributor?: { distributor: string; total_cents: number; units: number }[] })?.by_distributor) ?? []).map((d) => [d.distributor, d]));
  const limit = ctx.limits["limit.distributors"];
  const can = ctx.permissions.has("distributors.manage") && ctx.accessLevel === "full" && (limit == null || (links ?? []).filter((l) => l.status !== "ended").length < limit);
  const scopeLabel = new Map(SCOPES.map(([k, l]) => [k, l]));
  return (
    <>
      <PageHeader title="Distribuidores" description={`Parcerias com distribuidores no VOLTA+. Você só vê o que cada um liberar.${limit != null ? ` Seu plano permite ${limit}.` : ""}`}
        actions={can && <FormDialog title="Convidar distribuidor" description="Peça ao distribuidor o identificador dele (aparece em Parcerias, na conta dele)." trigger={<Button><Plus />Convidar</Button>}
          action={inviteDistributor} hidden={{ org_id: ctx.org.id, slug }} fields={[{ name: "distributor", label: "Identificador do distribuidor", required: true, full: true }, { name: "region", label: "Região de atuação", full: true }]} />} />
      <Card>
        {!links?.length ? <EmptyState icon={<Network />} title="Nenhum distribuidor" description="Convide distribuidores que já usam o VOLTA+ Supply." /> : (
          <Table>
            <thead><tr><Th>Distribuidor</Th><Th>Região</Th><Th>Status</Th><Th>Dados liberados</Th><Th className="text-right">Sell-in 90 dias</Th><Th /></tr></thead>
            <tbody>{links.map((l) => {
              const n = name.get(l.distributor_org_id) ?? "Distribuidor";
              const scopes = ((l.data_sharing_grants as { scope: string; revoked_at: string | null }[]) ?? []).filter((g) => !g.revoked_at).map((g) => g.scope);
              const s = byDist.get(n);
              return (
                <tr key={l.id}>
                  <Td className="font-medium">{n}<p className="text-[11px] font-normal text-muted">desde {formatDate(l.created_at)}</p></Td>
                  <Td className="text-muted">{l.region ?? "—"}</Td>
                  <Td><Badge tone={l.status === "active" ? "success" : l.status === "pending" ? "warning" : "neutral"}>{{ pending: "Aguardando aceite", active: "Ativa", ended: "Encerrada", declined: "Recusada" }[l.status as string]}</Badge></Td>
                  <Td className="text-xs">{scopes.length ? scopes.map((s) => scopeLabel.get(s)).join(", ") : <span className="text-muted">nenhum</span>}</Td>
                  <Td className="text-right tabular">{scopes.includes("sku_sales") ? formatCents(s?.total_cents ?? 0) : <span className="text-xs text-muted">não liberado</span>}</Td>
                  <Td className="text-right">{ctx.permissions.has("distributors.manage") && l.status === "active" && <ActionButton variant="ghost" action={endLink.bind(null, slug, l.id, "/distribuidores")}>Encerrar</ActionButton>}</Td>
                </tr>
              );
            })}</tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
