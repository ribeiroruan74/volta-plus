import Link from "next/link";
import { Gift } from "lucide-react";
import { getOrgContext, requireFeature, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { formatDateTime, formatNumber } from "@/lib/utils";
import { CancelRedemptionButton } from "./cancel-button";

const STATUS = { pending: ["Pendente", "warning"], validated: ["Validado", "success"], canceled: ["Cancelado", "neutral"], expired: ["Expirado", "neutral"] } as const;

export default async function Page({ params, searchParams }: { params: Promise<{ org: string }>; searchParams: Promise<{ status?: string }> }) {
  const { org: slug } = await params;
  const { status } = await searchParams;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "rewards.view");
  requireFeature(ctx, "module.loyalty");
  const supabase = await createClient();
  let q = supabase.from("reward_redemptions")
    .select("id, code, status, points, created_at, expires_at, validated_at, customers(id, name), reward_catalog(name)")
    .eq("organization_id", ctx.org.id).order("created_at", { ascending: false }).limit(200);
  if (status && status in STATUS) q = q.eq("status", status);
  const { data } = await q;
  const canOperate = ctx.permissions.has("rewards.operate") && ctx.accessLevel === "full";

  return (
    <>
      <PageHeader title="Resgates" description="Códigos gerados, validados e cancelados. Cancelar um resgate pendente devolve os pontos." />
      <div className="mb-3 flex gap-1.5">
        {[["", "Todos"], ...Object.entries(STATUS).map(([k, v]) => [k, v[0]])].map(([k, l]) => (
          <Link key={k} href={`/app/${slug}/resgates${k ? `?status=${k}` : ""}`}><Badge tone={(status ?? "") === k ? "lime" : "outline"} className="px-2 py-1">{l}</Badge></Link>
        ))}
      </div>
      <Card>
        {!data?.length ? <EmptyState icon={<Gift />} title="Nenhum resgate" description="Resgates feitos no Balcão ou pelo consumidor aparecem aqui." /> : (
          <Table>
            <thead><tr><Th>Código</Th><Th>Cliente</Th><Th>Recompensa</Th><Th className="text-right">Pontos</Th><Th>Status</Th><Th>Gerado em</Th><Th /></tr></thead>
            <tbody>{data.map((r) => {
              const c = r.customers as unknown as { id: string; name: string } | null;
              const rw = r.reward_catalog as unknown as { name: string } | null;
              const expired = r.status === "pending" && new Date(r.expires_at) < new Date();
              const st = STATUS[(expired ? "expired" : r.status) as keyof typeof STATUS];
              return (
                <tr key={r.id}>
                  <Td className="font-mono tracking-wider">{r.code}</Td>
                  <Td>{c ? <Link className="hover:underline" href={`/app/${slug}/clientes/${c.id}`}>{c.name}</Link> : "—"}</Td>
                  <Td>{rw?.name}</Td>
                  <Td className="text-right tabular">{formatNumber(r.points)}</Td>
                  <Td><Badge tone={st[1]}>{st[0]}</Badge>{r.validated_at && <span className="block text-[11px] text-muted">{formatDateTime(r.validated_at)}</span>}</Td>
                  <Td className="text-muted whitespace-nowrap">{formatDateTime(r.created_at)}</Td>
                  <Td className="text-right">{canOperate && r.status === "pending" && <CancelRedemptionButton orgId={ctx.org.id} slug={slug} id={r.id} />}</Td>
                </tr>
              );
            })}</tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
