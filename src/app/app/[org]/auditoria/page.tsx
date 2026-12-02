import { ScrollText } from "lucide-react";
import { getOrgContext, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { formatDateTime } from "@/lib/utils";

export default async function Page({ params }: { params: Promise<{ org: string }> }) {
  const { org: slug } = await params;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "audit.view");
  const supabase = await createClient();
  const { data } = await supabase.from("audit_logs").select("id, action, entity, entity_id, metadata, via_support_access, created_at, actor_id")
    .eq("organization_id", ctx.org.id).order("created_at", { ascending: false }).limit(300);
  const actorIds = [...new Set((data ?? []).map((d) => d.actor_id).filter(Boolean))] as string[];
  const { data: profiles } = actorIds.length ? await supabase.from("user_profiles").select("id, full_name").in("id", actorIds) : { data: [] };
  const names = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));
  return (
    <>
      <PageHeader title="Auditoria" description="Registro imutável das ações relevantes. Não pode ser editado nem apagado — nem pela equipe VOLTA+." />
      <Card>
        {!data?.length ? <EmptyState icon={<ScrollText />} title="Sem registros" /> : (
          <Table>
            <thead><tr><Th>Quando</Th><Th>Quem</Th><Th>Ação</Th><Th>Detalhes</Th></tr></thead>
            <tbody>{data.map((l) => (
              <tr key={l.id}>
                <Td className="text-muted whitespace-nowrap">{formatDateTime(l.created_at)}</Td>
                <Td>{l.actor_id ? names.get(l.actor_id) || "Usuário" : "Sistema"}{l.via_support_access && <Badge tone="warning" className="ml-1">suporte</Badge>}</Td>
                <Td><code className="text-xs">{l.action}</code></Td>
                <Td className="max-w-md truncate text-xs text-muted">{Object.entries(l.metadata as Record<string, unknown>).map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`).join(" · ")}</Td>
              </tr>
            ))}</tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
