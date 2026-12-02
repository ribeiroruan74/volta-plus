import { Gift, Plus } from "lucide-react";
import { getOrgContext, requireFeature, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { Badge, Button, Card, CardHeader, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { FormDialog } from "@/components/crud/form-dialog";
import { ActionButton } from "@/components/crud/action-button";
import { formatCents, formatDate } from "@/lib/utils";
import { saveBonusCampaign, setCampaignState } from "../_supply/actions";

type Rules = { type: "spend" | "orders" | "categories"; threshold_cents?: number; count?: number; reward_cents: number };
const goalText = (r: Rules) => r.type === "spend" ? `Comprar ${formatCents(r.threshold_cents)}` : r.type === "orders" ? `Fazer ${r.count} pedidos` : `Comprar de ${r.count} categorias`;

export default async function Page({ params }: { params: Promise<{ org: string }> }) {
  const { org: slug } = await params;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "campaigns.view");
  requireFeature(ctx, "module.b2b_rewards");
  const supabase = await createClient();
  const { data: camps } = await supabase.from("campaigns").select("*").eq("organization_id", ctx.org.id).eq("module", "supply").eq("kind", "b2b_bonus").order("created_at", { ascending: false });
  const progress = await Promise.all((camps ?? []).filter((c) => c.status === "active").map(async (c) => [c.id, (await supabase.rpc("b2b_campaign_progress", { p_campaign: c.id })).data ?? []] as const));
  const prog = new Map(progress);
  const can = ctx.permissions.has("campaigns.manage") && ctx.accessLevel === "full";
  return (
    <>
      <PageHeader title="Bonificações B2B" description="Metas para os estabelecimentos. Ao bater a meta, o crédito comercial entra automaticamente na carteira do cliente."
        actions={can && <FormDialog title="Nova bonificação" trigger={<Button><Plus />Nova bonificação</Button>} action={saveBonusCampaign} hidden={{ org_id: ctx.org.id, slug }}
          fields={[{ name: "name", label: "Nome", required: true, full: true, placeholder: "Compre R$ 5 mil e ganhe R$ 200" },
            { name: "type", label: "Tipo de meta", type: "select", options: [["spend", "Valor comprado"], ["orders", "Quantidade de pedidos"], ["categories", "Categorias diferentes"]] },
            { name: "goal", label: "Meta", required: true, hint: "R$ para valor; número para pedidos/categorias" },
            { name: "reward", label: "Crédito concedido (R$)", type: "money", required: true },
            { name: "starts_at", label: "Início", type: "date", required: true }, { name: "ends_at", label: "Fim", type: "date" },
            { name: "description", label: "Regras para o cliente", type: "textarea" }]} />} />
      {!camps?.length ? <Card><EmptyState icon={<Gift />} title="Nenhuma bonificação" description="Ex.: compre R$ 5 mil e ganhe R$ 200 em crédito." /></Card> : (
        <div className="grid gap-6">{camps.map((c) => {
          const r = c.rules as Rules; const rows = (prog.get(c.id) ?? []) as { account_id: string; trade_name: string; value: number; goal: number; achieved: boolean }[];
          return (
            <Card key={c.id}>
              <CardHeader title={<>{c.name} <Badge tone={c.status === "active" ? "success" : "neutral"} className="ml-1">{c.status === "active" ? "Ativa" : c.status === "paused" ? "Pausada" : "Encerrada"}</Badge></>}
                description={`${goalText(r)} → ${formatCents(r.reward_cents)} de crédito · ${formatDate(c.starts_at)} a ${c.ends_at ? formatDate(c.ends_at) : "sem fim"}`}
                action={can && c.status !== "ended" && <div className="flex gap-1">
                  <ActionButton action={setCampaignState.bind(null, ctx.org.id, slug, c.id, c.status === "active" ? "paused" : "active", "/bonificacoes")}>{c.status === "active" ? "Pausar" : "Retomar"}</ActionButton>
                  <ActionButton variant="ghost" action={setCampaignState.bind(null, ctx.org.id, slug, c.id, "ended", "/bonificacoes")}>Encerrar</ActionButton></div>} />
              {c.status === "active" && (rows.length ? (
                <Table><tbody>{rows.sort((a, b) => Number(b.achieved) - Number(a.achieved) || b.value / b.goal - a.value / a.goal).slice(0, 15).map((p) => (
                  <tr key={p.account_id}><Td className="w-1/3">{p.trade_name}</Td>
                    <Td><div className="h-2 rounded-full bg-surface-2"><div className="h-2 rounded-full bg-[#7bbf3a]" style={{ width: `${Math.min(100, (p.value / p.goal) * 100)}%` }} /></div></Td>
                    <Td className="w-48 text-right text-xs">{p.achieved ? <Badge tone="success">Meta atingida</Badge> : r.type === "spend" ? `faltam ${formatCents(p.goal - p.value)}` : `${p.value}/${p.goal}`}</Td></tr>
                ))}</tbody></Table>
              ) : <p className="px-5 pb-5 text-sm text-muted">Nenhum cliente ativo na carteira.</p>)}
            </Card>
          );
        })}</div>
      )}
    </>
  );
}
