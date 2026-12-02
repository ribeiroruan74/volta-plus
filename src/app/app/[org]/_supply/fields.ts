import type { FieldDef } from "@/components/crud/form-dialog";

export function accountFields(reps: [string, string][], a?: Record<string, unknown>): FieldDef[] {
  const addr = (a?.address ?? {}) as Record<string, string>;
  return [
    { name: "trade_name", label: "Nome fantasia", required: true, full: true, defaultValue: a?.trade_name as string },
    { name: "cnpj", label: "CNPJ", defaultValue: a?.cnpj as string }, { name: "segment", label: "Segmento", placeholder: "Salão, farmácia…", defaultValue: a?.segment as string },
    { name: "contact_name", label: "Contato", defaultValue: a?.contact_name as string }, { name: "phone", label: "Telefone", defaultValue: a?.phone as string },
    { name: "city", label: "Cidade", defaultValue: addr.city }, { name: "state", label: "UF", defaultValue: addr.state },
    { name: "representative_id", label: "Representante", type: "select", options: [["", "Sem representante"], ...reps], defaultValue: a?.representative_id as string },
    { name: "payment_terms", label: "Condição de pagamento", placeholder: "28/56 dias", defaultValue: a?.payment_terms as string },
    { name: "credit_limit", label: "Limite comercial (R$)", type: "money", hint: "Vazio = sem limite", defaultValue: a?.credit_limit_cents != null ? (Number(a.credit_limit_cents) / 100).toFixed(2).replace(".", ",") : undefined },
    { name: "discount_pct", label: "Desconto comercial (%)", type: "number", step: "0.5", defaultValue: (a?.discount_pct as number) ?? 0 },
    { name: "status", label: "Status", type: "select", options: [["active", "Ativo"], ["inactive", "Inativo"], ["blocked", "Bloqueado para pedidos"]], defaultValue: (a?.status as string) ?? "active" },
    { name: "notes", label: "Observações", type: "textarea", defaultValue: a?.notes as string },
  ];
}
