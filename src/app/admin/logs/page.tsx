import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { formatDateTime } from "@/lib/utils";

export default async function Page() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("admin_logs");
  const rows = (data ?? []) as { id: number; organization: string | null; actor: string | null; action: string; metadata: Record<string, unknown>; created_at: string }[];
  return (
    <>
      <PageHeader title="Logs da plataforma" description="Ações administrativas, assinaturas e acessos de suporte. Registros imutáveis." />
      <Card>{!rows.length ? <EmptyState title="Sem registros" /> : (
        <Table><thead><tr><Th>Quando</Th><Th>Empresa</Th><Th>Quem</Th><Th>Ação</Th><Th>Detalhes</Th></tr></thead>
          <tbody>{rows.map((l) => <tr key={l.id}><Td className="whitespace-nowrap text-muted">{formatDateTime(l.created_at)}</Td><Td>{l.organization ?? "Plataforma"}</Td><Td>{l.actor ?? "Sistema"}</Td>
            <Td><code className="text-xs">{l.action}</code></Td><Td className="max-w-md truncate text-xs text-muted">{JSON.stringify(l.metadata)}</Td></tr>)}</tbody></Table>
      )}</Card>
    </>
  );
}
