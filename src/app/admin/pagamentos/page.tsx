import { createClient } from "@/lib/supabase/server";
import { Badge, Card, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { integrationStatus } from "@/lib/env";
import { formatCents, formatDate } from "@/lib/utils";

export default async function Page() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("admin_payments");
  const rows = (data ?? []) as { id: string; organization: string; amount_cents: number; status: string; provider: string; is_test: boolean; due_date: string; paid_at: string | null }[];
  const gw = integrationStatus().payments;
  return (
    <>
      <PageHeader title="Pagamentos" description={gw ? `Gateway configurado: ${gw}.` : "Gateway não configurado — todos os pagamentos abaixo são de TESTE e não representam receita real."} />
      <Card>{!rows.length ? <EmptyState title="Nenhum pagamento" /> : (
        <Table><thead><tr><Th>Empresa</Th><Th>Vencimento</Th><Th className="text-right">Valor</Th><Th>Status</Th><Th>Origem</Th></tr></thead>
          <tbody>{rows.map((p) => <tr key={p.id}><Td>{p.organization}</Td><Td className="text-muted">{formatDate(p.due_date)}</Td><Td className="text-right tabular">{formatCents(p.amount_cents)}</Td>
            <Td><Badge tone={p.status === "paid" ? "success" : p.status === "failed" ? "danger" : "neutral"}>{p.status}</Badge></Td><Td>{p.is_test ? <Badge tone="warning">teste</Badge> : p.provider}</Td></tr>)}</tbody></Table>
      )}</Card>
    </>
  );
}
