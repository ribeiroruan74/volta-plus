import { Network } from "lucide-react";
import { getOrgContext, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, CardHeader, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { ActionButton } from "@/components/crud/action-button";
import { formatDate } from "@/lib/utils";
import { endLink, respondLink, toggleSharing } from "../_supply/actions";
import { SCOPES } from "../_supply/labels";
import { ProductMapper } from "./product-mapper";
import { FormDialog } from "@/components/crud/form-dialog";
import { Button } from "@/components/ui/primitives";
import { submitClaim } from "../_industry/actions";
import { formatCents } from "@/lib/utils";

export default async function Page({ params }: { params: Promise<{ org: string }> }) {
  const { org: slug } = await params;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "org.view");
  const supabase = await createClient();
  const isAdmin = ctx.role === "org_admin" && ctx.accessLevel === "full";
  const [{ data: links }, { data: industryProducts }, { data: myProducts }] = await Promise.all([
    supabase.from("distributor_links").select("*, data_sharing_grants(scope, revoked_at)").eq("distributor_org_id", ctx.org.id).order("created_at", { ascending: false }),
    supabase.rpc("partner_industry_products", { p_distributor: ctx.org.id }),
    supabase.from("products").select("id, sku, name, industry_product_id").eq("organization_id", ctx.org.id).eq("is_active", true).order("name"),
  ]);
  const linkIds = (links ?? []).map((l) => l.id);
  const [{ data: allocs }, { data: claims }] = linkIds.length ? await Promise.all([
    supabase.from("budget_allocations").select("id, link_id, purpose, amount_cents, status, created_at").in("link_id", linkIds).in("status", ["approved", "settled"]).order("created_at", { ascending: false }),
    supabase.from("budget_claims").select("allocation_id, status, amount_cents").eq("submitted_by_org", ctx.org.id),
  ]) : [{ data: [] }, { data: [] }];
  const ids = (links ?? []).map((l) => l.industry_org_id);
  const { data: names } = ids.length ? await supabase.rpc("public_org_names", { p_ids: ids }) : { data: [] };
  const name = new Map(((names ?? []) as { id: string; trade_name: string }[]).map((n) => [n.id, n.trade_name]));
  return (
    <>
      <PageHeader title="Parcerias com indústrias" description={`Fabricantes conectados ao seu distribuidor. Você decide o que compartilhar — e pode revogar a qualquer momento. Seu identificador para convites: ${slug}`} />
      {!links?.length ? <Card><EmptyState icon={<Network />} title="Nenhuma parceria" description={`Passe o identificador "${slug}" para o fabricante convidar você.`} /></Card> : (
        <div className="grid gap-6">{links.map((l) => {
          const active = new Set(((l.data_sharing_grants as { scope: string; revoked_at: string | null }[]) ?? []).filter((g) => !g.revoked_at).map((g) => g.scope));
          return (
            <Card key={l.id}>
              <CardHeader title={<>{name.get(l.industry_org_id) ?? "Fabricante"} <Badge tone={l.status === "active" ? "success" : l.status === "pending" ? "warning" : "neutral"} className="ml-1">
                {{ pending: "Convite pendente", active: "Ativa", ended: "Encerrada", declined: "Recusada" }[l.status as string]}</Badge></>}
                description={`${l.region ? `Região: ${l.region} · ` : ""}desde ${formatDate(l.created_at)}`}
                action={isAdmin && (l.status === "pending" ? <div className="flex gap-1">
                  <ActionButton variant="accent" action={respondLink.bind(null, slug, l.id, true)}>Aceitar</ActionButton>
                  <ActionButton variant="ghost" action={respondLink.bind(null, slug, l.id, false)}>Recusar</ActionButton></div>
                  : l.status === "active" && <ActionButton variant="ghost" action={endLink.bind(null, slug, l.id, "/parcerias")}>Encerrar parceria</ActionButton>)} />
              {l.status === "active" && (
                <Table><thead><tr><Th>O que o fabricante pode ver</Th><Th /><Th /></tr></thead><tbody>{SCOPES.map(([k, label, desc]) => (
                  <tr key={k}><Td><p className="font-medium">{label}</p><p className="text-xs text-muted">{desc}</p></Td>
                    <Td>{active.has(k) ? <Badge tone="success">Liberado</Badge> : <Badge>Não compartilhado</Badge>}</Td>
                    <Td className="text-right">{isAdmin && <ActionButton variant={active.has(k) ? "ghost" : "outline"} action={toggleSharing.bind(null, slug, l.id, k, !active.has(k))}>{active.has(k) ? "Revogar" : "Liberar"}</ActionButton>}</Td></tr>
                ))}</tbody></Table>
              )}
              <p className="border-t px-5 py-3 text-xs text-muted">A lista dos seus clientes, os nomes deles e os preços praticados nunca são compartilhados.</p>
            </Card>
          );
        })}</div>
      )}
      {!!allocs?.length && (
        <Card className="mt-6">
          <CardHeader title="Verbas dos fabricantes" description="Verbas aprovadas para ações no seu canal. Envie a prestação de contas após executar." />
          <Table><tbody>{allocs.map((a) => {
            const cl = (claims ?? []).find((c) => c.allocation_id === a.id);
            const ind = name.get(links!.find((l) => l.id === a.link_id)!.industry_org_id);
            return (
              <tr key={a.id}><Td className="font-medium">{ind}<p className="text-xs font-normal text-muted">{a.purpose}</p></Td>
                <Td className="text-right tabular">{formatCents(Number(a.amount_cents))}</Td>
                <Td>{cl ? <Badge tone={cl.status === "approved" ? "success" : cl.status === "rejected" ? "danger" : "warning"}>{{ submitted: "Prestação em análise", approved: "Prestação aprovada", rejected: "Prestação recusada" }[cl.status as string]}</Badge>
                  : <Badge tone="lime">Aprovada</Badge>}</Td>
                <Td className="text-right">{(!cl || cl.status === "rejected") && a.status === "approved" && ctx.accessLevel === "full" &&
                  <FormDialog title="Prestação de contas" trigger={<Button size="sm" variant="outline">Prestar contas</Button>} action={submitClaim} hidden={{ org_id: ctx.org.id, slug, allocation_id: a.id }}
                    fields={[{ name: "amount", label: "Valor executado (R$)", type: "money", required: true, full: true }, { name: "description", label: "O que foi feito", type: "textarea", required: true, placeholder: "Lojas atendidas, período, comprovantes enviados por e-mail…" }]} />}</Td></tr>
            );
          })}</tbody></Table>
        </Card>
      )}
      {!!industryProducts?.length && ctx.permissions.has("catalog.manage") && (
        <Card className="mt-6">
          <CardHeader title="Mapeamento de produtos" description="Associe seus produtos aos SKUs dos fabricantes. Sem mapeamento, nada entra no sell-in." />
          <ProductMapper slug={slug} products={myProducts ?? []} industry={industryProducts as { id: string; sku: string; name: string; industry: string }[]} />
        </Card>
      )}
    </>
  );
}
