import { Pencil, Plus, Truck } from "lucide-react";
import { getOrgContext, requireFeature, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { Badge, Button, Card, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { FormDialog, type FieldDef } from "@/components/crud/form-dialog";
import { formatCents, formatCnpj, formatDate } from "@/lib/utils";
import { saveSupplier } from "../_compras/actions";

const fields = (s?: Record<string, unknown>): FieldDef[] => [
  { name: "name", label: "Nome", required: true, full: true, defaultValue: s?.name as string },
  { name: "cnpj", label: "CNPJ", defaultValue: s?.cnpj as string }, { name: "category", label: "Categoria", placeholder: "Ex.: grãos, embalagens", defaultValue: s?.category as string },
  { name: "contact_name", label: "Contato", defaultValue: s?.contact_name as string }, { name: "phone", label: "Telefone", defaultValue: s?.phone as string },
  { name: "email", label: "E-mail", type: "email", full: true, defaultValue: s?.email as string },
  { name: "rating", label: "Avaliação interna", type: "select", options: [["", "Sem avaliação"], ["5", "★★★★★"], ["4", "★★★★"], ["3", "★★★"], ["2", "★★"], ["1", "★"]], defaultValue: s?.rating as number },
  { name: "notes", label: "Observações", type: "textarea", defaultValue: s?.notes as string },
];

export default async function Page({ params }: { params: Promise<{ org: string }> }) {
  const { org: slug } = await params;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "purchasing.view");
  requireFeature(ctx, "module.purchasing");
  const supabase = await createClient();
  const [{ data: suppliers }, { data: orders }] = await Promise.all([
    supabase.from("suppliers").select("*").eq("organization_id", ctx.org.id).order("name"),
    supabase.from("purchase_orders").select("supplier_id, total_cents, received_at").eq("organization_id", ctx.org.id).eq("status", "received"),
  ]);
  const stats = new Map<string, { total: number; last: string | null; n: number }>();
  for (const o of orders ?? []) {
    const s = stats.get(o.supplier_id) ?? { total: 0, last: null, n: 0 };
    s.total += o.total_cents; s.n++; if (!s.last || (o.received_at && o.received_at > s.last)) s.last = o.received_at;
    stats.set(o.supplier_id, s);
  }
  const can = ctx.permissions.has("suppliers.manage") && ctx.accessLevel === "full";
  const hidden = { org_id: ctx.org.id, slug };
  return (
    <>
      <PageHeader title="Fornecedores" description="Contatos, avaliação interna e histórico de compras."
        actions={can && <FormDialog title="Novo fornecedor" trigger={<Button><Plus />Novo fornecedor</Button>} fields={fields()} action={saveSupplier} hidden={hidden} />} />
      <Card>
        {!suppliers?.length ? <EmptyState icon={<Truck />} title="Nenhum fornecedor" description="Cadastre fornecedores para enviar cotações." /> : (
          <Table>
            <thead><tr><Th>Fornecedor</Th><Th>Contato</Th><Th>Avaliação</Th><Th className="text-right">Comprado</Th><Th>Última compra</Th><Th /></tr></thead>
            <tbody>{suppliers.map((s) => {
              const st = stats.get(s.id);
              return (
                <tr key={s.id}>
                  <Td><p className="font-medium">{s.name} {!s.is_active && <Badge>inativo</Badge>}</p><p className="text-xs text-muted">{[s.category, s.cnpj && formatCnpj(s.cnpj)].filter(Boolean).join(" · ")}</p></Td>
                  <Td className="text-sm">{s.contact_name ?? "—"}<p className="text-xs text-muted">{s.email ?? s.phone}</p></Td>
                  <Td>{s.rating ? "★".repeat(s.rating) : "—"}</Td>
                  <Td className="text-right tabular">{formatCents(st?.total ?? 0)}<p className="text-xs text-muted">{st?.n ?? 0} pedidos</p></Td>
                  <Td className="text-muted">{formatDate(st?.last)}</Td>
                  <Td className="text-right">{can && <FormDialog title="Editar fornecedor" trigger={<Button variant="ghost" size="icon" aria-label="Editar"><Pencil /></Button>}
                    fields={fields(s)} action={saveSupplier} hidden={{ ...hidden, id: s.id }} />}</Td>
                </tr>
              );
            })}</tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
