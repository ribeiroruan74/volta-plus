import { createClient } from "@/lib/supabase/server";
import { Badge, Card, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { formatCents, formatDate } from "@/lib/utils";
import { SubscriptionDialog } from "../admin-client";

const ST: Record<string, ["success" | "lime" | "warning" | "danger" | "neutral", string]> = {
  active: ["success", "Ativa"], trialing: ["lime", "Teste"], past_due: ["warning", "Pendente"], suspended: ["danger", "Suspensa"], canceled: ["neutral", "Cancelada"],
};
const PRODUCT: Record<string, string> = { business: "Business", supply: "Supply", industry: "Industry" };

export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.rpc("admin_organizations");
  const all = (data ?? []) as { id: string; slug: string; trade_name: string; product: string; segment: string | null; is_demo: boolean; created_at: string;
    status: string; plan_name: string; billing_cycle: string; price_cents: number; trial_ends_at: string | null; members: number; has_support_access: boolean }[];
  const rows = status === "past_due" ? all.filter((o) => ["past_due", "suspended"].includes(o.status)) : all;
  return (
    <>
      <PageHeader title={status === "past_due" ? "Empresas inadimplentes" : "Organizações"} description="Cadastro e assinatura. Para ver dados internos de uma empresa, o administrador dela precisa autorizar via chamado." />
      <Card>
        <Table>
          <thead><tr><Th>Empresa</Th><Th>Produto</Th><Th>Plano</Th><Th>Status</Th><Th className="text-right">Valor</Th><Th className="text-right">Usuários</Th><Th>Criada</Th><Th /></tr></thead>
          <tbody>{rows.map((o) => (
            <tr key={o.id}>
              <Td><p className="font-medium">{o.trade_name} {o.is_demo && <Badge tone="lime">demo</Badge>}</p><p className="text-xs text-muted">{o.segment ?? o.slug}</p></Td>
              <Td>{PRODUCT[o.product]}</Td>
              <Td>{o.plan_name} <span className="text-xs text-muted">{o.billing_cycle === "yearly" ? "anual" : "mensal"}</span></Td>
              <Td><Badge tone={ST[o.status]?.[0]}>{ST[o.status]?.[1] ?? o.status}</Badge>{o.has_support_access && <Badge tone="warning" className="ml-1">suporte</Badge>}</Td>
              <Td className="text-right tabular">{formatCents(o.price_cents)}</Td>
              <Td className="text-right tabular">{o.members}</Td>
              <Td className="text-muted">{formatDate(o.created_at)}</Td>
              <Td className="text-right">
                {o.has_support_access && <a href={`/app/${o.slug}`} className="mr-2 text-sm underline">Abrir (leitura)</a>}
                <SubscriptionDialog orgId={o.id} name={o.trade_name} status={o.status} />
              </Td>
            </tr>
          ))}</tbody>
        </Table>
      </Card>
    </>
  );
}
