/** Espelho dos planos da migration de referência — usado só quando o banco ainda não está configurado. */
export const FALLBACK_PLANS = [
  { product: "business", code: "start", name: "Start", description: "Fidelidade e CRM essencial para começar.", price_monthly_cents: 1990, is_custom_pricing: false },
  { product: "business", code: "pro", name: "Pro", description: "Cashback, indicações e inteligência de compras.", price_monthly_cents: 3990, is_custom_pricing: false },
  { product: "business", code: "premium", name: "Premium", description: "Tudo do Pro, com IA e limites ampliados.", price_monthly_cents: 7990, is_custom_pricing: false },
  { product: "supply", code: "start", name: "Start", description: "CRM B2B, catálogo digital e portal de pedidos.", price_monthly_cents: 9990, is_custom_pricing: false },
  { product: "supply", code: "pro", name: "Pro", description: "Representantes, bonificações B2B e campanhas.", price_monthly_cents: 24990, is_custom_pricing: false },
  { product: "supply", code: "premium", name: "Premium", description: "Tudo do Pro, com IA e limites ampliados.", price_monthly_cents: 49990, is_custom_pricing: false },
  { product: "industry", code: "start", name: "Start", description: "Gestão de distribuidores e trade marketing.", price_monthly_cents: 49900, is_custom_pricing: false },
  { product: "industry", code: "pro", name: "Pro", description: "Campanhas patrocinadas, indicadores e IA.", price_monthly_cents: 149900, is_custom_pricing: false },
  { product: "industry", code: "enterprise", name: "Enterprise", description: "Volume, SLA e condições sob contrato.", price_monthly_cents: 299900, is_custom_pricing: true },
] as const;
