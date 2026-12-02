export const OSTATUS: Record<string, [string, "neutral" | "warning" | "success" | "outline" | "danger" | "lime"]> = {
  draft: ["Rascunho", "neutral"], submitted: ["Aguardando aprovação", "warning"], approved: ["Aprovado", "lime"], rejected: ["Recusado", "danger"],
  delivered: ["Entregue", "success"], canceled: ["Cancelado", "neutral"],
};
export const SCOPES: [string, string, string][] = [
  ["sku_sales", "Vendas por SKU (agregadas)", "Quantidade e valor vendidos dos produtos do fabricante, somados — sem identificar clientes."],
  ["region_sales", "Vendas por região", "Permite quebrar o sell-in por estado dos seus clientes."],
  ["campaign_results", "Resultados de campanhas", "Resultado agregado das campanhas patrocinadas pelo fabricante."],
  ["account_count", "Número de estabelecimentos atendidos", "Somente a contagem, nunca a lista."],
];
