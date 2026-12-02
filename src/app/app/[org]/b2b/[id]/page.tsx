import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Pencil } from "lucide-react";
import { getOrgContext, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { Badge, Button, Card, CardHeader, EmptyState, StatCard, Table, Td, Th } from "@/components/ui/primitives";
import { FormDialog } from "@/components/crud/form-dialog";
import { formatCents, formatDateTime } from "@/lib/utils";
import { saveAccount } from "../../_supply/actions";
import { accountFields } from "../../_supply/fields";
import { OSTATUS } from "../../_supply/labels";
import { PortalLink } from "./portal-link";

export default async function Page({ params }: { params: Promise<{ org: string; id: string }> }) {
  const { org: slug, id } = await params;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "customers.view");
  const supabase = await createClient();
  const { data: a } = await supabase.from("b2b_accounts").select("*").eq("id", id).eq("organization_id", ctx.org.id).maybeSingle();
  if (!a) notFound();
  const [{ data: orders }, { data: credit }, { data: reps }, { data: bal }] = await Promise.all([
    supabase.from("orders").select("id, number, status, total_cents, credit_used_cents, source, created_at").eq("account_id", id).order("created_at", { ascending: false }).limit(50),
    supabase.from("b2b_credit_transactions").select("id, kind, amount_cents, description, created_at").eq("account_id", id).order("created_at", { ascending: false }).limit(30),
    supabase.from("representatives").select("id, name").eq("organization_id", ctx.org.id),
    supabase.rpc("account_credit_balance", { p_account: id }),
  ]);
  const delivered = (orders ?? []).filter((o) => o.status === "delivered");
  const total = delivered.reduce((s, o) => s + o.total_cents + o.credit_used_cents, 0);
  const open = (orders ?? []).filter((o) => o.status === "approved").reduce((s, o) => s + o.total_cents, 0);
  const can = ctx.permissions.has("customers.manage") && ctx.accessLevel === "full";
  return (
    <>
      <Link href={`/app/${slug}/b2b`} className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-foreground"><ArrowLeft className="size-4" />Clientes B2B</Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div><h1 className="text-[22px] font-semibold tracking-[-0.02em]">{a.trade_name}</h1>
          <p className="text-sm text-muted">{[a.segment, a.contact_name, a.phone, a.payment_terms && `pagamento ${a.payment_terms}`].filter(Boolean).join(" · ")}</p></div>
        {can && <FormDialog title="Editar cliente" trigger={<Button variant="outline"><Pencil />Editar</Button>} action={saveAccount}
          fields={accountFields((reps ?? []).map((r) => [r.id, r.name]), a)} hidden={{ org_id: ctx.org.id, slug, id }} />}
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total comprado" value={formatCents(total)} hint={`${delivered.length} pedidos entregues`} />
        <StatCard label="Ticket médio" value={formatCents(delivered.length ? Math.round(total / delivered.length) : 0)} />
        <StatCard label="Em aberto / limite" value={formatCents(open)} hint={a.credit_limit_cents != null ? `limite ${formatCents(a.credit_limit_cents)}` : "sem limite"} />
        <StatCard label="Crédito comercial" value={formatCents(bal as number)} hint="bonificações para próximos pedidos" />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader title="Pedidos" />
          {!orders?.length ? <EmptyState title="Nenhum pedido" /> : (
            <Table><thead><tr><Th>Nº</Th><Th>Data</Th><Th>Origem</Th><Th className="text-right">Total</Th><Th>Status</Th></tr></thead>
              <tbody>{orders.map((o) => (
                <tr key={o.id}><Td className="tabular">{o.number}</Td><Td className="text-muted">{formatDateTime(o.created_at)}</Td><Td>{o.source === "portal" ? "Portal" : "Equipe"}</Td>
                  <Td className="text-right tabular">{formatCents(o.total_cents)}</Td><Td><Badge tone={OSTATUS[o.status][1]}>{OSTATUS[o.status][0]}</Badge></Td></tr>))}</tbody></Table>
          )}
        </Card>
        <div className="grid content-start gap-6">
          {ctx.permissions.has("catalog.manage") && <PortalLink orgId={ctx.org.id} slug={slug} accountId={id} />}
          <Card>
            <CardHeader title="Extrato de crédito comercial" description="Ledger imutável. Não é dinheiro: abate valor de pedidos." />
            {!credit?.length ? <EmptyState title="Sem movimentações" /> : (
              <Table><tbody>{credit.map((c) => (
                <tr key={c.id}><Td className="text-xs text-muted">{formatDateTime(c.created_at)}<span className="block text-foreground">{c.description}</span></Td>
                  <Td className={`text-right tabular ${c.amount_cents > 0 ? "text-success" : ""}`}>{c.amount_cents > 0 ? "+" : ""}{formatCents(c.amount_cents)}</Td></tr>))}</tbody></Table>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
