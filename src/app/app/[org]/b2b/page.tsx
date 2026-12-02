import Link from "next/link";
import { Building2, Plus, Search } from "lucide-react";
import { getOrgContext, requireFeature, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { Badge, Button, Card, EmptyState, Input, NativeSelect, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { FormDialog } from "@/components/crud/form-dialog";
import { accountFields } from "../_supply/fields";
import { formatCents, formatCnpj, formatDate } from "@/lib/utils";
import { saveAccount } from "../_supply/actions";


export default async function Page({ params, searchParams }: { params: Promise<{ org: string }>; searchParams: Promise<{ q?: string; f?: string }> }) {
  const { org: slug } = await params;
  const sp = await searchParams;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "customers.view");
  requireFeature(ctx, "module.b2b_crm");
  const supabase = await createClient();
  let q = supabase.from("b2b_accounts").select("id, trade_name, cnpj, segment, address, status, credit_limit_cents, representatives(name), orders(total_cents, credit_used_cents, status, delivered_at)")
    .eq("organization_id", ctx.org.id).order("trade_name");
  if (sp.q) q = q.ilike("trade_name", `%${sp.q.replace(/[%,()]/g, " ")}%`);
  const [{ data }, { data: reps }] = await Promise.all([q, supabase.from("representatives").select("id, name").eq("organization_id", ctx.org.id).eq("is_active", true)]);
  const now = Date.now();
  let rows = (data ?? []).map((a) => {
    const del = ((a.orders as { total_cents: number; credit_used_cents: number; status: string; delivered_at: string | null }[]) ?? []).filter((o) => o.status === "delivered");
    const last = del.reduce<string | null>((m, o) => (!m || (o.delivered_at && o.delivered_at > m) ? o.delivered_at : m), null);
    const total = del.reduce((s, o) => s + o.total_cents + o.credit_used_cents, 0);
    const days = last ? Math.floor((now - new Date(last).getTime()) / 86400000) : null;
    return { ...a, last, total, n: del.length, avg: del.length ? Math.round(total / del.length) : 0, inactive: days == null || days > 45, days };
  });
  if (sp.f === "inativos") rows = rows.filter((r) => r.inactive && r.status !== "blocked");
  const can = ctx.permissions.has("customers.manage") && ctx.accessLevel === "full";
  const repOpts = (reps ?? []).map((r) => [r.id, r.name] as [string, string]);
  return (
    <>
      <PageHeader title="Clientes B2B" description="Estabelecimentos da sua carteira. Representantes veem só os próprios clientes."
        actions={can && <FormDialog title="Novo cliente B2B" trigger={<Button><Plus />Novo cliente</Button>} fields={accountFields(repOpts)} action={saveAccount}
          hidden={{ org_id: ctx.org.id, slug }} redirectTo={(id) => `/app/${slug}/b2b/${id}`} />} />
      <Card>
        <form className="flex flex-wrap gap-2 border-b p-3">
          <div className="relative min-w-56 flex-1"><Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted" /><Input name="q" defaultValue={sp.q} placeholder="Buscar estabelecimento" className="pl-8" /></div>
          <NativeSelect name="f" defaultValue={sp.f ?? ""} className="w-56"><option value="">Todos</option><option value="inativos">Inativos (sem pedido há 45+ dias)</option></NativeSelect>
          <Button variant="outline">Filtrar</Button>
        </form>
        {!rows.length ? <EmptyState icon={<Building2 />} title="Nenhum cliente" /> : (
          <Table>
            <thead><tr><Th>Estabelecimento</Th><Th>Representante</Th><Th className="text-right">Pedidos</Th><Th className="text-right">Total</Th><Th className="text-right">Ticket médio</Th><Th>Último pedido</Th><Th>Status</Th></tr></thead>
            <tbody>{rows.map((a) => (
              <tr key={a.id} className="hover:bg-surface-2/60">
                <Td><Link href={`/app/${slug}/b2b/${a.id}`} className="font-medium hover:underline">{a.trade_name}</Link>
                  <p className="text-xs text-muted">{[a.segment, (a.address as Record<string, string>)?.city, a.cnpj && formatCnpj(a.cnpj)].filter(Boolean).join(" · ")}</p></Td>
                <Td className="text-muted">{(a.representatives as unknown as { name: string } | null)?.name ?? "—"}</Td>
                <Td className="text-right tabular">{a.n}</Td><Td className="text-right tabular">{formatCents(a.total)}</Td><Td className="text-right tabular">{formatCents(a.avg)}</Td>
                <Td className="text-muted">{formatDate(a.last)}{a.days != null && <span className="block text-[11px]">há {a.days} dias</span>}</Td>
                <Td>{a.status === "blocked" ? <Badge tone="danger">Bloqueado</Badge> : a.inactive ? <Badge tone="warning">Inativo</Badge> : <Badge tone="success">Ativo</Badge>}</Td>
              </tr>
            ))}</tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
