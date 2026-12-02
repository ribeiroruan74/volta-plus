/**
 * Navegação dinâmica: cada item declara produto, recurso do plano e permissão.
 * Itens sem módulo implementado têm `status: "planned"` e NÃO aparecem como operacionais.
 */
export type Product = "business" | "supply" | "industry";

export type NavItem = {
  key: string;
  label: string;
  href: string; // relativo a /app/[org]
  icon: string; // nome do ícone lucide
  products: Product[];
  feature?: string;
  permission?: string;
  status?: "live" | "planned";
  group: "Visão geral" | "Relacionamento" | "Recompensas" | "Compras" | "Comercial B2B" | "Indústria" | "Inteligência" | "Organização";
};

export const NAV: NavItem[] = [
  { key: "dashboard", label: "Dashboard", href: "", icon: "LayoutDashboard", products: ["business", "supply", "industry"], group: "Visão geral" },
  { key: "operacao", label: "Balcão", href: "/balcao", icon: "ScanLine", products: ["business"], feature: "module.loyalty", permission: "rewards.operate", group: "Visão geral" },

  { key: "clientes", label: "Clientes", href: "/clientes", icon: "Users", products: ["business"], feature: "module.crm", permission: "customers.view", group: "Relacionamento" },
  { key: "campanhas", label: "Campanhas", href: "/campanhas", icon: "Megaphone", products: ["business"], feature: "module.campaigns", permission: "campaigns.view", group: "Relacionamento" },
  { key: "cupons", label: "Cupons", href: "/cupons", icon: "TicketPercent", products: ["business"], feature: "module.campaigns", permission: "campaigns.view", group: "Relacionamento" },

  { key: "fidelidade", label: "Programa", href: "/fidelidade", icon: "Sparkles", products: ["business"], feature: "module.loyalty", permission: "rewards.view", group: "Recompensas" },
  { key: "resgates", label: "Resgates", href: "/resgates", icon: "Gift", products: ["business"], feature: "module.loyalty", permission: "rewards.view", group: "Recompensas" },
  { key: "cashback", label: "Cashback", href: "/cashback", icon: "Coins", products: ["business"], feature: "module.cashback", permission: "rewards.view", group: "Recompensas" },

  { key: "cotacoes", label: "Cotações", href: "/cotacoes", icon: "Scale", products: ["business"], feature: "module.purchasing", permission: "purchasing.view", group: "Compras" },
  { key: "pedidos-compra", label: "Pedidos e preços", href: "/compras", icon: "ShoppingCart", products: ["business"], feature: "module.purchasing", permission: "purchasing.view", group: "Compras" },
  { key: "fornecedores", label: "Fornecedores", href: "/fornecedores", icon: "Truck", products: ["business"], feature: "module.purchasing", permission: "purchasing.view", group: "Compras" },
  { key: "garantias", label: "Garantias", href: "/garantias", icon: "ShieldCheck", products: ["business"], feature: "module.purchasing", permission: "purchasing.view", group: "Compras" },
  { key: "solicitacoes", label: "Solicitações", href: "/solicitacoes", icon: "Inbox", products: ["business", "supply", "industry"], feature: "module.requests", permission: "requests.view", group: "Compras" },

  { key: "b2b-clientes", label: "Clientes B2B", href: "/b2b", icon: "Building2", products: ["supply"], feature: "module.b2b_crm", permission: "customers.view", group: "Comercial B2B" },
  { key: "pedidos", label: "Pedidos", href: "/pedidos", icon: "ShoppingCart", products: ["supply"], feature: "module.orders", permission: "orders.view", group: "Comercial B2B" },
  { key: "catalogo", label: "Catálogo", href: "/catalogo", icon: "Package", products: ["supply"], feature: "module.catalog", permission: "catalog.view", group: "Comercial B2B" },
  { key: "representantes", label: "Representantes", href: "/representantes", icon: "BadgeCheck", products: ["supply"], feature: "module.reps", permission: "reps.view", group: "Comercial B2B" },
  { key: "bonificacoes", label: "Bonificações", href: "/bonificacoes", icon: "Gift", products: ["supply"], feature: "module.b2b_rewards", permission: "campaigns.view", group: "Comercial B2B" },
  { key: "parcerias", label: "Parcerias com indústrias", href: "/parcerias", icon: "Network", products: ["supply"], permission: "org.view", group: "Comercial B2B" },

  { key: "distribuidores", label: "Distribuidores", href: "/distribuidores", icon: "Network", products: ["industry"], feature: "module.distributors", permission: "distributors.view", group: "Indústria" },
  { key: "skus", label: "Produtos e SKUs", href: "/catalogo", icon: "Package", products: ["industry"], feature: "module.distributors", permission: "catalog.view", group: "Indústria" },
  { key: "trade", label: "Trade marketing", href: "/trade", icon: "Wallet", products: ["industry"], feature: "module.trade", permission: "trade.view", group: "Indústria" },
  { key: "patrocinadas", label: "Campanhas patrocinadas", href: "/patrocinadas", icon: "Megaphone", products: ["industry"], feature: "module.sponsored", permission: "trade.view", group: "Indústria" },
  { key: "relatorios", label: "Sell-in e relatórios", href: "/relatorios", icon: "BarChart3", products: ["industry"], feature: "module.reports", permission: "distributors.view", group: "Indústria" },

  { key: "ia", label: "VOLTA+ AI", href: "/ia", icon: "Bot", products: ["business", "supply", "industry"], feature: "module.ai", permission: "ai.use", group: "Inteligência" },

  { key: "equipe", label: "Equipe", href: "/equipe", icon: "UserCog", products: ["business", "supply", "industry"], permission: "members.view", group: "Organização" },
  { key: "assinatura", label: "Assinatura", href: "/assinatura", icon: "CreditCard", products: ["business", "supply", "industry"], permission: "billing.view", group: "Organização" },
  { key: "auditoria", label: "Auditoria", href: "/auditoria", icon: "ScrollText", products: ["business", "supply", "industry"], permission: "audit.view", group: "Organização" },
  { key: "configuracoes", label: "Configurações", href: "/configuracoes", icon: "Settings", products: ["business", "supply", "industry"], permission: "org.view", group: "Organização" },
];

export function visibleNav(ctx: { product: Product; permissions: Set<string>; features: Set<string> }) {
  return NAV.filter(
    (i) =>
      i.products.includes(ctx.product) &&
      (!i.permission || ctx.permissions.has(i.permission)) &&
      (!i.feature || ctx.features.has(i.feature)),
  );
}

export const PRODUCT_LABEL: Record<Product, string> = {
  business: "VOLTA+ Business",
  supply: "VOLTA+ Supply",
  industry: "VOLTA+ Industry",
};
