import { createClient } from "@/lib/supabase/server";
import { Badge, Card, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { formatDate } from "@/lib/utils";

export default async function Page() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("admin_users");
  const rows = (data ?? []) as { id: string; email: string; full_name: string | null; is_platform_admin: boolean; created_at: string; organizations: number }[];
  return (
    <>
      <PageHeader title="Usuários" description="Administradores da plataforma são definidos somente via banco (service role), nunca pela interface." />
      <Card><Table>
        <thead><tr><Th>Nome</Th><Th>E-mail</Th><Th className="text-right">Organizações</Th><Th>Cadastro</Th></tr></thead>
        <tbody>{rows.map((u) => (
          <tr key={u.id}><Td className="font-medium">{u.full_name || "—"} {u.is_platform_admin && <Badge tone="lime">VOLTA+</Badge>}</Td>
            <Td className="text-muted">{u.email}</Td><Td className="text-right tabular">{u.organizations}</Td><Td className="text-muted">{formatDate(u.created_at)}</Td></tr>
        ))}</tbody>
      </Table></Card>
    </>
  );
}
