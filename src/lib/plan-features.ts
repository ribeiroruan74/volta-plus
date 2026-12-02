const LABELS: Record<string, string> = {
  "module.crm": "CRM de clientes e segmentos", "module.loyalty": "Programa de pontos e resgates", "module.campaigns": "Campanhas e cupons",
  "module.cashback": "Cashback", "module.referrals": "Indique e ganhe", "module.purchasing": "Cotações e fornecedores",
  "module.requests": "Solicitações internas", "module.reports": "Relatórios", "module.ai": "Assistente VOLTA+ AI",
  "module.b2b_crm": "CRM B2B", "module.catalog": "Catálogo digital", "module.orders": "Portal de pedidos", "module.reps": "Representantes e comissões",
  "module.b2b_rewards": "Bonificações B2B", "module.distributors": "Gestão de distribuidores", "module.trade": "Trade marketing e verbas",
  "module.sponsored": "Campanhas patrocinadas",
};
const LIMITS: Record<string, (n: number | null) => string> = {
  "limit.customers": (n) => (n == null ? "Clientes ilimitados" : `Até ${n.toLocaleString("pt-BR")} clientes`),
  "limit.members": (n) => (n == null ? "Usuários ilimitados" : `Até ${n} usuários`),
  "limit.campaigns_active": (n) => (n == null ? "Campanhas ativas ilimitadas" : `${n} campanha(s) ativa(s)`),
  "limit.distributors": (n) => (n == null ? "Distribuidores ilimitados" : `Até ${n} distribuidores`),
};
export function featureLabels(fs: { feature_key: string; limit_value: number | null }[]) {
  return [
    ...fs.filter((f) => f.feature_key.startsWith("limit.")).map((f) => LIMITS[f.feature_key]?.(f.limit_value)).filter(Boolean),
    ...fs.filter((f) => f.feature_key.startsWith("module.")).map((f) => LABELS[f.feature_key] ?? f.feature_key),
  ] as string[];
}
