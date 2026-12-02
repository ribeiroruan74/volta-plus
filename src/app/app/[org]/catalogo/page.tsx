import { Package, Pencil, Plus } from "lucide-react";
import { getOrgContext, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { Badge, Button, Card, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { FormDialog, type FieldDef } from "@/components/crud/form-dialog";
import { formatCents } from "@/lib/utils";
import { saveCategory, saveProduct } from "../_supply/actions";
import { PortalLink } from "../b2b/[id]/portal-link";

export default async function Page({ params }: { params: Promise<{ org: string }> }) {
  const { org: slug } = await params;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "catalog.view");
  if (!ctx.features.has("module.catalog") && !ctx.features.has("module.distributors")) redirect(`/app/${slug}/assinatura`);
  const supabase = await createClient();
  const [{ data: products }, { data: cats }] = await Promise.all([
    supabase.from("products").select("*, product_categories(name)").eq("organization_id", ctx.org.id).order("name"),
    supabase.from("product_categories").select("id, name").eq("organization_id", ctx.org.id).order("name"),
  ]);
  const can = ctx.permissions.has("catalog.manage") && ctx.accessLevel === "full";
  const isIndustry = ctx.org.product === "industry";
  const fields = (p?: Record<string, unknown>): FieldDef[] => [
    { name: "sku", label: "SKU", required: true, defaultValue: p?.sku as string }, { name: "name", label: "Nome", required: true, defaultValue: p?.name as string },
    { name: "category_id", label: "Categoria", type: "select", options: [["", "Sem categoria"], ...(cats ?? []).map((c) => [c.id, c.name] as [string, string])], defaultValue: p?.category_id as string },
    { name: "unit", label: "Unidade", defaultValue: (p?.unit as string) ?? "un" },
    { name: "price", label: isIndustry ? "Preço sugerido (R$)" : "Preço de tabela (R$)", type: "money", required: true, defaultValue: p ? (Number(p.price_cents) / 100).toFixed(2).replace(".", ",") : undefined },
    { name: "min_order_qty", label: "Pedido mínimo", type: "number", defaultValue: (p?.min_order_qty as number) ?? 1 },
    { name: "stock", label: "Estoque (opcional)", type: "number", hint: "Vazio = não controlar", defaultValue: p?.stock as number },
    { name: "description", label: "Descrição", type: "textarea", defaultValue: p?.description as string },
    ...(p ? [{ name: "is_active", label: "Ativo no catálogo", type: "checkbox" as const, defaultValue: Boolean(p.is_active) }] : []),
  ];
  const hidden = { org_id: ctx.org.id, slug };
  return (
    <>
      <PageHeader title={isIndustry ? "Produtos e SKUs" : "Catálogo"} description={isIndustry ? "Seus SKUs. Distribuidores parceiros mapeiam os produtos deles a estes SKUs para gerar o sell-in." : "Produtos, preços de tabela e categorias. Cada cliente vê o preço com o desconto comercial dele."}
        actions={can && <>
          <FormDialog title="Nova categoria" trigger={<Button variant="outline">Categoria</Button>} fields={[{ name: "name", label: "Nome", required: true, full: true }]} action={saveCategory} hidden={hidden} />
          <FormDialog title="Novo produto" trigger={<Button><Plus />Produto</Button>} fields={fields()} action={saveProduct} hidden={hidden} />
        </>} />
      <div className={`grid gap-6 ${!isIndustry && can ? "lg:grid-cols-[1fr_320px]" : ""}`}>
        <Card>
          {!products?.length ? <EmptyState icon={<Package />} title="Nenhum produto" /> : (
            <Table>
              <thead><tr><Th>SKU</Th><Th>Produto</Th><Th>Categoria</Th><Th className="text-right">Preço</Th><Th className="text-right">Estoque</Th><Th>Status</Th><Th /></tr></thead>
              <tbody>{products.map((p) => (
                <tr key={p.id}>
                  <Td className="font-mono text-xs">{p.sku}</Td><Td className="font-medium">{p.name}<p className="text-xs font-normal text-muted">{p.unit}{p.min_order_qty > 1 && ` · mín. ${p.min_order_qty}`}</p></Td>
                  <Td className="text-muted">{(p.product_categories as { name: string } | null)?.name ?? "—"}</Td>
                  <Td className="text-right tabular">{formatCents(p.price_cents)}</Td><Td className="text-right tabular">{p.stock ?? "—"}</Td>
                  <Td>{p.is_active ? <Badge tone="success">Ativo</Badge> : <Badge>Inativo</Badge>}</Td>
                  <Td>{can && <FormDialog title="Editar produto" trigger={<Button variant="ghost" size="icon" aria-label="Editar"><Pencil /></Button>} fields={fields(p)} action={saveProduct} hidden={{ ...hidden, id: p.id }} />}</Td>
                </tr>))}</tbody>
            </Table>
          )}
        </Card>
        {!isIndustry && can && <div><PortalLink orgId={ctx.org.id} slug={slug} accountId={null} /></div>}
      </div>
    </>
  );
}
