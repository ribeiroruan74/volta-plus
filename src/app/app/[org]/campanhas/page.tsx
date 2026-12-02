import { Megaphone } from "lucide-react";
import { getOrgContext, requireFeature, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { formatDate, formatNumber } from "@/lib/utils";
import { CampaignBuilder } from "./campaign-builder";
import { CampaignStatusButtons } from "./status-buttons";

const KIND: Record<string, string> = { birthday: "Aniversário", repurchase: "Recompra", referral: "Indicação", reactivation: "Reativação", seasonal: "Data especial", custom: "Personalizada" };
const STATUS = { draft: ["Rascunho", "neutral"], scheduled: ["Agendada", "outline"], active: ["Ativa", "success"], paused: ["Pausada", "warning"], ended: ["Encerrada", "neutral"] } as const;
const BENEFIT = (b: { type?: string; value?: number }) =>
  b.type === "percent" ? `${b.value}% off` : b.type === "fixed" ? `R$ ${Number(b.value).toFixed(2).replace(".", ",")} off` : b.type === "bonus_points" ? `+${b.value} pontos` : "—";

export default async function Page({ params }: { params: Promise<{ org: string }> }) {
  const { org: slug } = await params;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "campaigns.view");
  requireFeature(ctx, "module.campaigns");
  const supabase = await createClient();
  const { data } = await supabase.from("campaigns").select("*, coupons(id, coupon_redemptions(count))")
    .eq("organization_id", ctx.org.id).eq("module", "business").order("created_at", { ascending: false });
  const canManage = ctx.permissions.has("campaigns.manage") && ctx.accessLevel === "full";
  const limit = ctx.limits["limit.campaigns_active"];
  const active = (data ?? []).filter((c) => c.status === "active").length;

  return (
    <>
      <PageHeader title="Campanhas" description={limit != null ? `${active} de ${limit} campanha(s) ativa(s) no seu plano.` : "Aniversário, recompra, reativação, indicação e datas especiais."}
        actions={canManage && <CampaignBuilder orgId={ctx.org.id} slug={slug} />} />
      <Card>
        {!data?.length ? <EmptyState icon={<Megaphone />} title="Nenhuma campanha" description="Crie uma campanha de recompra para trazer clientes de volta." /> : (
          <Table>
            <thead><tr><Th>Campanha</Th><Th>Tipo</Th><Th>Benefício</Th><Th>Código</Th><Th>Período</Th><Th className="text-right">Usos</Th><Th>Status</Th><Th /></tr></thead>
            <tbody>{data.map((c) => {
              const uses = (c.coupons as { coupon_redemptions: { count: number }[] }[] ?? []).reduce((a, cp) => a + (cp.coupon_redemptions?.[0]?.count ?? 0), 0);
              const st = STATUS[c.status as keyof typeof STATUS];
              return (
                <tr key={c.id}>
                  <Td><p className="font-medium">{c.name}</p><p className="text-xs text-muted line-clamp-1">{c.description}</p></Td>
                  <Td>{KIND[c.kind] ?? c.kind}</Td>
                  <Td>{BENEFIT(c.benefit as { type?: string; value?: number })}</Td>
                  <Td>{c.promo_code ? <code className="rounded bg-surface-2 px-1.5 py-0.5 text-xs">{c.promo_code}</code> : "—"}</Td>
                  <Td className="text-muted whitespace-nowrap text-xs">{c.starts_at ? formatDate(c.starts_at) : "imediato"} → {c.ends_at ? formatDate(c.ends_at) : "sem fim"}</Td>
                  <Td className="text-right tabular">{formatNumber(uses)}{c.usage_limit && <span className="text-muted">/{c.usage_limit}</span>}</Td>
                  <Td><Badge tone={st[1]}>{st[0]}</Badge></Td>
                  <Td>{canManage && <CampaignStatusButtons orgId={ctx.org.id} slug={slug} id={c.id} status={c.status} />}</Td>
                </tr>
              );
            })}</tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
