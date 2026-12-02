import Link from "next/link";
import { Download, Search, Users } from "lucide-react";
import { getOrgContext, requireFeature, requirePermission } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { Badge, Button, Card, EmptyState, Input, NativeSelect, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { formatCents, formatDate, formatNumber, formatPhone } from "@/lib/utils";
import { NewCustomerDialog } from "./customer-form";
import { SEGMENTS } from "./segments";

const PAGE = 50;

export default async function Page({ params, searchParams }: {
  params: Promise<{ org: string }>;
  searchParams: Promise<{ q?: string; segmento?: string; tag?: string; p?: string }>;
}) {
  const { org: slug } = await params;
  const sp = await searchParams;
  const ctx = await getOrgContext(slug);
  requirePermission(ctx, "customers.view");
  requireFeature(ctx, "module.crm");
  const page = Math.max(1, Number(sp.p) || 1);

  const supabase = await createClient();
  let q = supabase.from("customer_metrics")
    .select("customer_id, name, phone, email, tags, purchases, total_spent_cents, avg_ticket_cents, last_purchase_at, expected_return_at, segments", { count: "exact" })
    .eq("organization_id", ctx.org.id);
  if (sp.q) {
    const term = sp.q.replace(/[%,()]/g, " ").trim();
    const digits = term.replace(/\D/g, "");
    q = q.or([`name.ilike.%${term}%`, `email.ilike.%${term}%`, digits.length >= 4 ? `phone.ilike.%${digits}%` : null].filter(Boolean).join(","));
  }
  if (sp.segmento && SEGMENTS[sp.segmento]) q = q.contains("segments", [sp.segmento]);
  if (sp.tag) q = q.contains("tags", [sp.tag.toLowerCase()]);
  const { data: rows, count } = await q.order("last_purchase_at", { ascending: false, nullsFirst: false }).range((page - 1) * PAGE, page * PAGE - 1);

  const ids = (rows ?? []).map((r) => r.customer_id);
  const { data: balances } = ids.length
    ? await supabase.from("customer_balances").select("customer_id, points_balance").in("customer_id", ids)
    : { data: [] };
  const pts = new Map((balances ?? []).map((b) => [b.customer_id, b.points_balance]));
  const limit = ctx.limits["limit.customers"];
  const { count: total } = await supabase.from("customers").select("id", { count: "exact", head: true }).eq("organization_id", ctx.org.id).is("anonymized_at", null);
  const canManage = ctx.permissions.has("customers.manage") && ctx.accessLevel === "full";
  const qs = (extra: Record<string, string | undefined>) => {
    const u = new URLSearchParams(Object.entries({ q: sp.q, segmento: sp.segmento, tag: sp.tag, ...extra }).filter(([, v]) => v) as [string, string][]);
    return u.toString() ? `?${u}` : "";
  };

  return (
    <>
      <PageHeader
        title="Clientes"
        description={limit ? `${formatNumber(total)} de ${formatNumber(limit)} clientes do seu plano.` : `${formatNumber(total)} clientes cadastrados.`}
        actions={<>
          {ctx.permissions.has("customers.export") && (
            <Button asChild variant="outline"><a href={`/app/${slug}/clientes/export${qs({})}`}><Download />CSV</a></Button>
          )}
          {canManage && <NewCustomerDialog orgId={ctx.org.id} slug={slug} disabled={limit != null && (total ?? 0) >= limit} />}
        </>}
      />

      <Card>
        <form className="flex flex-wrap items-center gap-2 border-b p-3">
          <div className="relative min-w-56 flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted" />
            <Input name="q" defaultValue={sp.q} placeholder="Buscar por nome, telefone ou e-mail" className="pl-8" />
          </div>
          <NativeSelect name="segmento" defaultValue={sp.segmento ?? ""} className="w-44">
            <option value="">Todos os segmentos</option>
            {Object.entries(SEGMENTS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
          </NativeSelect>
          <Input name="tag" defaultValue={sp.tag} placeholder="Tag" className="w-32" />
          <Button variant="outline">Filtrar</Button>
          {(sp.q || sp.segmento || sp.tag) && <Button asChild variant="ghost"><Link href={`/app/${slug}/clientes`}>Limpar</Link></Button>}
        </form>
        <div className="flex flex-wrap gap-1.5 border-b px-3 py-2.5">
          {Object.entries(SEGMENTS).map(([k, s]) => (
            <Link key={k} href={`/app/${slug}/clientes${qs({ segmento: sp.segmento === k ? undefined : k, p: undefined })}`}>
              <Badge tone={sp.segmento === k ? "lime" : "outline"} className="cursor-pointer px-2 py-1">{s.label}</Badge>
            </Link>
          ))}
        </div>
        {!rows?.length ? (
          <EmptyState icon={<Users />} title={sp.q || sp.segmento || sp.tag ? "Nenhum cliente encontrado" : "Nenhum cliente ainda"}
            description={sp.q || sp.segmento || sp.tag ? "Ajuste os filtros." : "Cadastre o primeiro cliente para começar a acompanhar recompras."} />
        ) : (
          <Table>
            <thead><tr>
              <Th>Cliente</Th><Th>Segmentos</Th><Th className="text-right">Compras</Th><Th className="text-right">Total</Th>
              <Th className="text-right">Ticket médio</Th><Th className="text-right">Pontos</Th><Th>Última compra</Th><Th>Retorno provável</Th>
            </tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.customer_id} className="hover:bg-surface-2/60 transition-colors">
                  <Td>
                    <Link href={`/app/${slug}/clientes/${r.customer_id}`} className="font-medium hover:underline">{r.name}</Link>
                    <p className="text-xs text-muted">{r.phone ? formatPhone(r.phone) : r.email}</p>
                  </Td>
                  <Td><div className="flex flex-wrap gap-1">{(r.segments as string[]).map((s) => <Badge key={s} tone={SEGMENTS[s]?.tone}>{SEGMENTS[s]?.label ?? s}</Badge>)}</div></Td>
                  <Td className="text-right tabular">{r.purchases}</Td>
                  <Td className="text-right tabular">{formatCents(r.total_spent_cents)}</Td>
                  <Td className="text-right tabular">{formatCents(r.avg_ticket_cents)}</Td>
                  <Td className="text-right tabular">{formatNumber(pts.get(r.customer_id) ?? 0)}</Td>
                  <Td className="text-muted whitespace-nowrap">{formatDate(r.last_purchase_at)}</Td>
                  <Td className="text-muted whitespace-nowrap">{formatDate(r.expected_return_at)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        {(count ?? 0) > PAGE && (
          <div className="flex items-center justify-between p-3 text-sm text-muted">
            <span>Página {page} de {Math.ceil((count ?? 0) / PAGE)}</span>
            <div className="flex gap-2">
              {page > 1 && <Button asChild variant="outline" size="sm"><Link href={`/app/${slug}/clientes${qs({ p: String(page - 1) })}`}>Anterior</Link></Button>}
              {page * PAGE < (count ?? 0) && <Button asChild variant="outline" size="sm"><Link href={`/app/${slug}/clientes${qs({ p: String(page + 1) })}`}>Próxima</Link></Button>}
            </div>
          </div>
        )}
      </Card>
    </>
  );
}
