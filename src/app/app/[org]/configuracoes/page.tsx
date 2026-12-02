import { Download } from "lucide-react";
import { getOrgContext, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { Badge, Button, Card, CardHeader, PageHeader, Table, Td } from "@/components/ui/primitives";
import { formatCnpj, formatDateTime } from "@/lib/utils";
import { CopyField, OrgForm, SupportAccessButtons, TicketDialog } from "./settings-client";

const TSTATUS: Record<string, string> = { open: "Aberto", in_progress: "Em andamento", waiting_customer: "Aguardando você", resolved: "Resolvido", closed: "Fechado" };

export default async function Page({ params }: { params: Promise<{ org: string }> }) {
  const { org: slug } = await params;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "org.view");
  const supabase = await createClient();
  const isAdmin = ctx.role === "org_admin";
  const [{ data: org }, { data: tickets }, { data: grants }] = await Promise.all([
    supabase.from("organizations").select("trade_name, legal_name, segment, address, commercial_info, cnpj").eq("id", ctx.org.id).single(),
    supabase.from("support_tickets").select("id, subject, status, created_at").eq("organization_id", ctx.org.id).order("created_at", { ascending: false }).limit(20),
    isAdmin ? supabase.from("support_access_grants").select("id, expires_at").eq("organization_id", ctx.org.id).is("revoked_at", null).gt("expires_at", new Date().toISOString()) : Promise.resolve({ data: [] }),
  ]);
  const canEdit = ctx.permissions.has("org.manage") && ctx.accessLevel === "full";
  const supportActive = (grants ?? []).length > 0;

  return (
    <>
      <PageHeader title="Configurações" />
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader title="Dados da empresa" description={`CNPJ: ${formatCnpj(org?.cnpj)} · identificador: ${slug}`} />
          <div className="p-5 pt-0"><OrgForm orgId={ctx.org.id} slug={slug} canEdit={canEdit} org={org as never} /></div>
        </Card>
        <div className="grid gap-6 content-start">
          {ctx.org.product === "business" && (
            <Card>
              <CardHeader title="Link do programa" description="Compartilhe para clientes entrarem no seu programa pela carteira VOLTA+ (com consentimento LGPD)." />
              <div className="px-5 pb-5"><CopyField value={`${env.siteUrl}/carteira/programa/${slug}`} /></div>
            </Card>
          )}
          {isAdmin && (
            <Card>
              <CardHeader title="Seus dados (LGPD)" description="Exporte todos os dados da organização em JSON. A exportação fica registrada na auditoria." />
              <div className="px-5 pb-5"><Button asChild variant="outline"><a href={`/app/${slug}/configuracoes/exportar`}><Download />Exportar dados</a></Button></div>
            </Card>
          )}
          <Card>
            <CardHeader title="Suporte" action={ctx.permissions.has("support.use") && <TicketDialog orgId={ctx.org.id} slug={slug} />}
              description={supportActive ? "A equipe VOLTA+ tem acesso de leitura temporário, auditado." : "A equipe VOLTA+ não acessa seus dados sem a sua autorização."} />
            {supportActive && isAdmin && <div className="px-5 pb-3 flex items-center justify-between text-sm"><Badge tone="warning">Acesso ativo</Badge><SupportAccessButtons orgId={ctx.org.id} slug={slug} active /></div>}
            {!!tickets?.length && (
              <Table><tbody>{tickets.map((t) => (
                <tr key={t.id}><Td><p className="text-sm font-medium">{t.subject}</p><p className="text-xs text-muted">{formatDateTime(t.created_at)} · {TSTATUS[t.status]}</p></Td>
                  <Td className="text-right">{isAdmin && !supportActive && ["open", "in_progress", "waiting_customer"].includes(t.status) && <SupportAccessButtons orgId={ctx.org.id} slug={slug} ticketId={t.id} active={false} />}</Td></tr>
              ))}</tbody></Table>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
