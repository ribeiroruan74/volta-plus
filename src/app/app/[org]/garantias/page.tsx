import { Plus, ShieldCheck } from "lucide-react";
import { getOrgContext, requireFeature, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { Badge, Button, Card, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { FormDialog } from "@/components/crud/form-dialog";
import { ActionButton } from "@/components/crud/action-button";
import { formatDate } from "@/lib/utils";
import { saveWarranty, setWarrantyStatus } from "../_compras/actions";

export default async function Page({ params }: { params: Promise<{ org: string }> }) {
  const { org: slug } = await params;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "purchasing.view");
  requireFeature(ctx, "module.purchasing");
  const supabase = await createClient();
  const [{ data }, { data: suppliers }] = await Promise.all([
    supabase.from("warranties").select("*, suppliers(name)").eq("organization_id", ctx.org.id).order("expires_at"),
    supabase.from("suppliers").select("id, name").eq("organization_id", ctx.org.id).order("name"),
  ]);
  const can = ctx.permissions.has("purchasing.manage") && ctx.accessLevel === "full";
  const today = new Date().toISOString().slice(0, 10);
  const soon = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  return (
    <>
      <PageHeader title="Garantias" description="Equipamentos e itens com garantia, vencimentos e acionamentos."
        actions={can && <FormDialog title="Nova garantia" trigger={<Button><Plus />Nova garantia</Button>} action={saveWarranty} hidden={{ org_id: ctx.org.id, slug }}
          fields={[{ name: "item", label: "Item", required: true, full: true, placeholder: "Ex.: Máquina de espresso 2 grupos" },
            { name: "supplier_id", label: "Fornecedor", type: "select", options: [["", "—"], ...(suppliers ?? []).map((s) => [s.id, s.name] as [string, string])] },
            { name: "serial_number", label: "Nº de série" }, { name: "purchased_at", label: "Data da compra", type: "date", required: true },
            { name: "expires_at", label: "Vencimento da garantia", type: "date", required: true }, { name: "notes", label: "Observações", type: "textarea" }]} />} />
      <Card>
        {!data?.length ? <EmptyState icon={<ShieldCheck />} title="Nenhuma garantia registrada" /> : (
          <Table>
            <thead><tr><Th>Item</Th><Th>Fornecedor</Th><Th>Compra</Th><Th>Vence</Th><Th>Status</Th><Th /></tr></thead>
            <tbody>{data.map((w) => {
              const expired = w.expires_at < today, expiring = !expired && w.expires_at < soon;
              const status = w.status === "active" && expired ? "expired" : w.status;
              return (
                <tr key={w.id}>
                  <Td className="font-medium">{w.item}{w.serial_number && <p className="text-xs font-normal text-muted">série {w.serial_number}</p>}</Td>
                  <Td className="text-muted">{(w.suppliers as { name: string } | null)?.name ?? "—"}</Td>
                  <Td className="text-muted">{formatDate(w.purchased_at)}</Td>
                  <Td>{formatDate(w.expires_at)}{expiring && w.status === "active" && <Badge tone="warning" className="ml-2">vence em breve</Badge>}</Td>
                  <Td><Badge tone={status === "active" ? "success" : status === "claimed" ? "warning" : "neutral"}>{{ active: "Vigente", claimed: "Acionada", expired: "Vencida", closed: "Encerrada" }[status as string]}</Badge></Td>
                  <Td className="text-right">{can && w.status === "active" && !expired && <ActionButton action={setWarrantyStatus.bind(null, ctx.org.id, slug, w.id, "claimed")}>Acionar</ActionButton>}
                    {can && w.status === "claimed" && <ActionButton action={setWarrantyStatus.bind(null, ctx.org.id, slug, w.id, "closed")}>Encerrar</ActionButton>}</Td>
                </tr>
              );
            })}</tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
