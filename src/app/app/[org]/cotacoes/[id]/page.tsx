import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Plus, Trophy } from "lucide-react";
import { getOrgContext, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { Badge, Button, Card, CardHeader, EmptyState, Table, Td, Th } from "@/components/ui/primitives";
import { FormDialog } from "@/components/crud/form-dialog";
import { ActionButton } from "@/components/crud/action-button";
import { cn, formatCents, formatDate, formatDateTime } from "@/lib/utils";
import { addQuotationItem, awardQuotation, removeQuotationItem, setQuotationStatus } from "../../_compras/actions";
import { QSTATUS } from "../../_compras/labels";
import { InviteSuppliers } from "./invite-suppliers";

type Cmp = { quotation_supplier_id: string; supplier_id: string; supplier_name: string; status: string; payment_terms: string | null; delivery_days: number | null;
  freight_cents: number; responded_at: string | null; items_quoted: number; items_total: number; total_cents: number };

export default async function Page({ params }: { params: Promise<{ org: string; id: string }> }) {
  const { org: slug, id } = await params;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "purchasing.view");
  const supabase = await createClient();
  const { data: q } = await supabase.from("quotations").select("*").eq("id", id).eq("organization_id", ctx.org.id).maybeSingle();
  if (!q) notFound();
  const [{ data: items }, { data: cmp }, { data: responses }, { data: suppliers }, { data: po }] = await Promise.all([
    supabase.from("quotation_items").select("id, quantity, notes, purchase_products(name, unit)").eq("quotation_id", id),
    supabase.from("quotation_comparison").select("*").eq("quotation_id", id),
    supabase.from("quotation_responses").select("quotation_supplier_id, quotation_item_id, unit_price_cents, offered_description").eq("organization_id", ctx.org.id),
    supabase.from("suppliers").select("id, name, email").eq("organization_id", ctx.org.id).eq("is_active", true).order("name"),
    supabase.from("purchase_orders").select("id, number").eq("quotation_id", id).maybeSingle(),
  ]);
  const rows = ((cmp ?? []) as Cmp[]).sort((a, b) => (a.status === "responded" ? 0 : 1) - (b.status === "responded" ? 0 : 1) || a.total_cents - b.total_cents);
  const complete = rows.filter((r) => r.status === "responded" && r.items_quoted === r.items_total);
  const best = complete[0];
  const worst = complete[complete.length - 1];
  const price = (qsId: string, itemId: string) => (responses ?? []).find((r) => r.quotation_supplier_id === qsId && r.quotation_item_id === itemId);
  const can = ctx.permissions.has("purchasing.manage") && ctx.accessLevel === "full";
  const editable = can && ["draft", "open"].includes(q.status);
  const st = QSTATUS[q.status];
  const hidden = { org_id: ctx.org.id, slug, quotation_id: id };

  return (
    <>
      <Link href={`/app/${slug}/cotacoes`} className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-foreground"><ArrowLeft className="size-4" />Cotações</Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em]">{q.title} <Badge tone={st[1]} className="align-middle">{st[0]}</Badge></h1>
          <p className="mt-1 text-sm text-muted">{q.deadline_at ? `Propostas até ${formatDate(q.deadline_at)}` : "Sem prazo definido"}{q.notes && ` · ${q.notes}`}</p>
        </div>
        <div className="flex gap-2">
          {po && <Button asChild variant="outline"><Link href={`/app/${slug}/compras`}>Pedido nº {po.number}</Link></Button>}
          {can && q.status === "open" && <ActionButton action={setQuotationStatus.bind(null, ctx.org.id, slug, id, "closed")}>Encerrar propostas</ActionButton>}
          {can && ["draft", "open", "closed"].includes(q.status) && <ActionButton variant="ghost" action={setQuotationStatus.bind(null, ctx.org.id, slug, id, "canceled")}>Cancelar</ActionButton>}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Card>
          <CardHeader title="Comparação lado a lado" description="Preço unitário por item. Itens não cotados ficam em branco — produtos diferentes nunca são somados como iguais."
            action={editable && <FormDialog title="Adicionar item" trigger={<Button size="sm" variant="outline"><Plus />Item</Button>} action={addQuotationItem} hidden={hidden}
              fields={[{ name: "product", label: "Produto", required: true, full: true, placeholder: "Ex.: Café em grãos arábica" },
                { name: "quantity", label: "Quantidade", required: true }, { name: "unit", label: "Unidade", required: true, defaultValue: "un", placeholder: "kg, un, cx" },
                { name: "notes", label: "Especificação", type: "textarea", placeholder: "Marca, embalagem, padrão aceito" }]} />} />
          {!items?.length ? <EmptyState title="Nenhum item" description="Adicione os produtos e as quantidades." /> : (
            <Table>
              <thead><tr><Th>Item</Th>{rows.map((r) => <Th key={r.supplier_id} className="text-right">{r.supplier_name}</Th>)}</tr></thead>
              <tbody>
                {items.map((i) => {
                  const p = i.purchase_products as unknown as { name: string; unit: string };
                  const prices = rows.map((r) => price(r.quotation_supplier_id, i.id)?.unit_price_cents).filter((x): x is number => x != null);
                  const min = prices.length ? Math.min(...prices) : null;
                  return (
                    <tr key={i.id}>
                      <Td><p className="font-medium">{p.name}</p><p className="text-xs text-muted">{String(i.quantity).replace(".", ",")} {p.unit}{i.notes && ` · ${i.notes}`}</p>
                        {editable && rows.every((r) => r.status !== "responded") && <ActionButton variant="ghost" action={removeQuotationItem.bind(null, ctx.org.id, slug, id, i.id)}>Remover</ActionButton>}</Td>
                      {rows.map((r) => {
                        const pr = price(r.quotation_supplier_id, i.id);
                        return <Td key={r.supplier_id} className={cn("text-right tabular", pr?.unit_price_cents === min && min != null && "font-semibold text-success")}>
                          {pr?.unit_price_cents != null ? formatCents(pr.unit_price_cents) : <span className="text-muted">—</span>}
                          {pr?.offered_description && <p className="text-[11px] font-normal text-muted">{pr.offered_description}</p>}</Td>;
                      })}
                    </tr>
                  );
                })}
                {rows.length > 0 && <>
                  <tr className="bg-surface-2/50"><Td className="font-medium">Frete</Td>{rows.map((r) => <Td key={r.supplier_id} className="text-right tabular">{formatCents(r.freight_cents)}</Td>)}</tr>
                  <tr className="bg-surface-2/50"><Td className="font-semibold">Total</Td>{rows.map((r) => (
                    <Td key={r.supplier_id} className={cn("text-right tabular font-semibold", best?.supplier_id === r.supplier_id && "text-success")}>
                      {r.status === "responded" ? formatCents(r.total_cents) : <span className="text-xs font-normal text-muted">aguardando</span>}
                      {r.status === "responded" && r.items_quoted < r.items_total && <p className="text-[11px] font-normal text-warning">cotou {r.items_quoted}/{r.items_total}</p>}
                      {best && worst && r.status === "responded" && r.items_quoted === r.items_total && r.supplier_id !== best.supplier_id &&
                        <p className="text-[11px] font-normal text-muted">+{formatCents(r.total_cents - best.total_cents)} ({(((r.total_cents - best.total_cents) / best.total_cents) * 100).toFixed(1).replace(".", ",")}%)</p>}
                    </Td>))}</tr>
                  <tr><Td className="text-muted">Prazo de entrega</Td>{rows.map((r) => <Td key={r.supplier_id} className="text-right">{r.delivery_days != null ? `${r.delivery_days} dias` : "—"}</Td>)}</tr>
                  <tr><Td className="text-muted">Pagamento</Td>{rows.map((r) => <Td key={r.supplier_id} className="text-right text-sm">{r.payment_terms ?? "—"}</Td>)}</tr>
                  {can && ["open", "closed"].includes(q.status) && <tr><Td />{rows.map((r) => (
                    <Td key={r.supplier_id} className="text-right">{r.status === "responded" && r.items_quoted === r.items_total &&
                      <ActionButton variant={best?.supplier_id === r.supplier_id ? "accent" : "outline"} action={awardQuotation.bind(null, slug, id, r.supplier_id)}>
                        <Trophy />Escolher</ActionButton>}</Td>))}</tr>}
                </>}
              </tbody>
            </Table>
          )}
          {best && worst && best.supplier_id !== worst.supplier_id && q.status !== "awarded" && (
            <p className="border-t px-5 py-3 text-sm">Economia potencial: <b className="text-success">{formatCents(worst.total_cents - best.total_cents)}</b> escolhendo {best.supplier_name} em vez de {worst.supplier_name}. Compare também prazo e pagamento.</p>
          )}
          {q.status === "awarded" && <p className="border-t px-5 py-3 text-sm">Economia capturada: <b className="text-success">{formatCents(q.savings_cents)}</b> · concluída em {formatDateTime(q.awarded_at)}</p>}
        </Card>
        <InviteSuppliers slug={slug} quotationId={id} editable={editable && Boolean(items?.length)}
          invited={rows.map((r) => ({ id: r.supplier_id, name: r.supplier_name, status: r.status, responded_at: r.responded_at }))}
          suppliers={(suppliers ?? []).filter((s) => !rows.some((r) => r.supplier_id === s.id))} />
      </div>
    </>
  );
}
