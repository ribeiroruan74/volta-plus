import Link from "next/link";
import { Coins } from "lucide-react";
import { getOrgContext, requireFeature, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, CardHeader, EmptyState, PageHeader, StatCard, Table, Td, Th } from "@/components/ui/primitives";
import { formatCents, formatDateTime } from "@/lib/utils";

const KIND = { credit: ["Crédito", "success"], debit: ["Usado", "neutral"], reversal: ["Estorno", "warning"], expire: ["Expirado", "neutral"], refund: ["Devolvido", "lime"] } as const;

export default async function Page({ params }: { params: Promise<{ org: string }> }) {
  const { org: slug } = await params;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "rewards.view");
  requireFeature(ctx, "module.cashback");
  const supabase = await createClient();
  const [{ data: tx }, { data: all }] = await Promise.all([
    supabase.from("cashback_transactions").select("id, kind, amount_cents, description, created_at, expires_at, customers(id, name)")
      .eq("organization_id", ctx.org.id).order("created_at", { ascending: false }).limit(100),
    supabase.from("cashback_transactions").select("kind, amount_cents").eq("organization_id", ctx.org.id).limit(100000),
  ]);
  const sum = (k: string) => (all ?? []).filter((t) => t.kind === k).reduce((a, t) => a + t.amount_cents, 0);
  const outstanding = (all ?? []).reduce((a, t) => a + t.amount_cents, 0);
  return (
    <>
      <PageHeader title="Cashback" description="Crédito promocional para compras futuras na sua loja. Não é saldo bancário nem pode ser transferido ou sacado." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Concedido" value={formatCents(sum("credit"))} icon={<Coins />} />
        <StatCard label="Utilizado" value={formatCents(-sum("debit") - sum("refund"))} />
        <StatCard label="Expirado / estornado" value={formatCents(-sum("expire") - sum("reversal"))} />
        <StatCard label="Em aberto" value={formatCents(outstanding)} hint="Compromisso futuro com clientes" />
      </div>
      <Card className="mt-6">
        <CardHeader title="Movimentações recentes" description="Ledger imutável com a origem de cada crédito." />
        {!tx?.length ? <EmptyState title="Sem movimentações" description="Defina o % de cashback em Programa." /> : (
          <Table>
            <thead><tr><Th>Data</Th><Th>Cliente</Th><Th>Tipo</Th><Th>Descrição</Th><Th className="text-right">Valor</Th></tr></thead>
            <tbody>{tx.map((t) => {
              const c = t.customers as unknown as { id: string; name: string } | null;
              const k = KIND[t.kind as keyof typeof KIND];
              return (
                <tr key={t.id}>
                  <Td className="text-muted whitespace-nowrap">{formatDateTime(t.created_at)}</Td>
                  <Td>{c && <Link className="hover:underline" href={`/app/${slug}/clientes/${c.id}`}>{c.name}</Link>}</Td>
                  <Td><Badge tone={k[1]}>{k[0]}</Badge></Td>
                  <Td className="text-muted">{t.description}{t.expires_at && <span className="block text-[11px]">expira {formatDateTime(t.expires_at)}</span>}</Td>
                  <Td className="text-right tabular font-medium">{t.amount_cents > 0 ? "+" : ""}{formatCents(t.amount_cents)}</Td>
                </tr>
              );
            })}</tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
