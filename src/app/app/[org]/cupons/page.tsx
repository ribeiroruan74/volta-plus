import Link from "next/link";
import { TicketPercent } from "lucide-react";
import { getOrgContext, requireFeature, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { formatCents, formatDate, formatNumber } from "@/lib/utils";

export default async function Page({ params }: { params: Promise<{ org: string }> }) {
  const { org: slug } = await params;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "campaigns.view");
  requireFeature(ctx, "module.campaigns");
  const supabase = await createClient();
  const { data } = await supabase.from("coupons").select("*, campaigns(name), coupon_redemptions(discount_cents)").eq("organization_id", ctx.org.id).order("created_at", { ascending: false });
  return (
    <>
      <PageHeader title="Cupons" description="Códigos aceitos no balcão. Cupons são criados junto com as campanhas." />
      <Card>
        {!data?.length ? <EmptyState icon={<TicketPercent />} title="Nenhum cupom" description="Crie uma campanha com benefício para gerar um cupom."
          action={<Link className="text-sm underline" href={`/app/${slug}/campanhas`}>Ir para campanhas</Link>} /> : (
          <Table>
            <thead><tr><Th>Código</Th><Th>Campanha</Th><Th>Benefício</Th><Th>Validade</Th><Th className="text-right">Usos</Th><Th className="text-right">Desconto concedido</Th><Th>Status</Th></tr></thead>
            <tbody>{data.map((c) => {
              const reds = (c.coupon_redemptions as { discount_cents: number }[]) ?? [];
              const expired = c.valid_until && new Date(c.valid_until) < new Date();
              return (
                <tr key={c.id}>
                  <Td><code className="rounded bg-surface-2 px-1.5 py-0.5">{c.code}</code></Td>
                  <Td className="text-muted">{(c.campaigns as { name: string } | null)?.name ?? "—"}</Td>
                  <Td>{c.benefit_type === "percent" ? `${c.value}%` : c.benefit_type === "fixed" ? formatCents(Number(c.value) * 100) : `+${c.value} pts`}
                    {c.min_purchase_cents > 0 && <span className="block text-[11px] text-muted">mín. {formatCents(c.min_purchase_cents)}</span>}</Td>
                  <Td className="text-xs text-muted">{c.valid_until ? `até ${formatDate(c.valid_until)}` : "sem prazo"}</Td>
                  <Td className="text-right tabular">{formatNumber(reds.length)}{c.max_uses && <span className="text-muted">/{c.max_uses}</span>}</Td>
                  <Td className="text-right tabular">{formatCents(reds.reduce((a, r) => a + r.discount_cents, 0))}</Td>
                  <Td>{expired ? <Badge>Expirado</Badge> : c.is_active ? <Badge tone="success">Ativo</Badge> : <Badge tone="warning">Inativo</Badge>}</Td>
                </tr>
              );
            })}</tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
