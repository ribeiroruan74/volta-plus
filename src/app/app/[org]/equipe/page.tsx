import { getOrgContext, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, CardHeader, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { formatDate } from "@/lib/utils";
import { InviteDialog, MemberControls, RevokeInviteButton, ROLES } from "./team-client";

export default async function Page({ params }: { params: Promise<{ org: string }> }) {
  const { org: slug } = await params;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "members.view");
  const supabase = await createClient();
  const canManage = ctx.permissions.has("members.manage") && ctx.accessLevel === "full";
  const [{ data: members }, { data: invites }] = await Promise.all([
    supabase.from("organization_members").select("user_id, role_key, status, created_at, user_profiles!organization_members_profile_fk(full_name)").eq("organization_id", ctx.org.id).order("created_at"),
    canManage ? supabase.from("organization_invitations").select("id, email, role_key, expires_at").eq("organization_id", ctx.org.id).is("accepted_at", null).is("revoked_at", null).gt("expires_at", new Date().toISOString()) : Promise.resolve({ data: [] }),
  ]);
  const label = Object.fromEntries(ROLES);
  const limit = ctx.limits["limit.members"];
  const active = (members ?? []).filter((m) => m.status === "active").length;
  return (
    <>
      <PageHeader title="Equipe" description={limit != null ? `${active} de ${limit} usuários do seu plano.` : `${active} usuários ativos.`}
        actions={canManage && <InviteDialog orgId={ctx.org.id} slug={slug} isAdmin={ctx.role === "org_admin"} />} />
      <Card>
        <Table>
          <thead><tr><Th>Pessoa</Th><Th>Papel</Th><Th>Desde</Th><Th>Status</Th>{canManage && <Th />}</tr></thead>
          <tbody>{(members ?? []).map((m) => {
            const name = (m.user_profiles as unknown as { full_name: string } | null)?.full_name || "—";
            return (
              <tr key={m.user_id}>
                <Td className="font-medium">{name}{m.user_id === ctx.userId && <span className="ml-2 text-xs text-muted">(você)</span>}</Td>
                <Td>{label[m.role_key] ?? m.role_key}</Td>
                <Td className="text-muted">{formatDate(m.created_at)}</Td>
                <Td><Badge tone={m.status === "active" ? "success" : "neutral"}>{m.status === "active" ? "Ativo" : "Desativado"}</Badge></Td>
                {canManage && <Td><MemberControls orgId={ctx.org.id} slug={slug} userId={m.user_id} role={m.role_key} status={m.status} isSelf={m.user_id === ctx.userId} /></Td>}
              </tr>
            );
          })}</tbody>
        </Table>
      </Card>
      {!!invites?.length && (
        <Card className="mt-6">
          <CardHeader title="Convites pendentes" />
          <Table><tbody>{invites.map((i) => (
            <tr key={i.id}><Td>{i.email}</Td><Td>{label[i.role_key]}</Td><Td className="text-muted">expira {formatDate(i.expires_at)}</Td>
              <Td className="text-right"><RevokeInviteButton orgId={ctx.org.id} slug={slug} id={i.id} /></Td></tr>
          ))}</tbody></Table>
        </Card>
      )}
    </>
  );
}
