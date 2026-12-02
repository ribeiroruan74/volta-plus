import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Ferramentas somente-leitura. Executadas com a sessão do usuário: RLS e permissões valem integralmente. */
type Tool = { name: string; description: string; products: string[]; input_schema: Record<string, unknown>;
  run: (sb: SupabaseClient, org: string, input: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }> };

const days = { type: "object", properties: { days: { type: "integer", minimum: 7, maximum: 365, description: "Janela em dias" } } };
const clampDays = (v: unknown, d: number) => Math.min(365, Math.max(7, Number(v) || d));

export const AI_TOOLS: Tool[] = [
  { name: "business_kpis", products: ["business"], description: "Indicadores do negócio: faturamento registrado, clientes ativos/inativos, recompra, pontos, resgates, cashback.", input_schema: days,
    run: (sb, org, i) => sb.rpc("business_dashboard", { p_org: org, p_days: clampDays(i.days, 30) }) },
  { name: "inactive_customers", products: ["business"], description: "Clientes que já compraram mas não compram há N dias (padrão 60), ordenados por valor gasto.", input_schema: days,
    run: (sb, org, i) => sb.rpc("ai_inactive_customers", { p_org: org, p_days: clampDays(i.days, 60) }) },
  { name: "repurchase_candidates", products: ["business"], description: "Clientes com data provável de retorno nos próximos/últimos 7 dias.", input_schema: { type: "object", properties: {} },
    run: (sb, org) => sb.rpc("ai_repurchase_candidates", { p_org: org }) },
  { name: "campaign_results", products: ["business"], description: "Resultado das campanhas: usos de cupom, desconto concedido e vendas associadas.", input_schema: { type: "object", properties: {} },
    run: (sb, org) => sb.rpc("ai_campaign_results", { p_org: org }) },
  { name: "price_increases", products: ["business"], description: "Aumentos de preço de fornecedores (≥5%) na janela.", input_schema: days,
    run: (sb, org, i) => sb.rpc("ai_price_increases", { p_org: org, p_days: clampDays(i.days, 90) }) },
  { name: "purchasing_summary", products: ["business"], description: "Economia capturada em cotações, compras recebidas, alertas de preço, solicitações e garantias.", input_schema: days,
    run: (sb, org, i) => sb.rpc("purchasing_summary", { p_org: org, p_days: clampDays(i.days, 30) }) },
  { name: "supply_kpis", products: ["supply"], description: "Indicadores do distribuidor: faturamento, pedidos, clientes ativos, ticket, bonificações, ranking de representantes, top produtos.", input_schema: days,
    run: (sb, org, i) => sb.rpc("supply_dashboard", { p_org: org, p_days: clampDays(i.days, 30) }) },
  { name: "top_products", products: ["supply"], description: "Produtos mais vendidos (pedidos entregues) na janela.", input_schema: days,
    run: (sb, org, i) => sb.rpc("ai_top_products", { p_org: org, p_days: clampDays(i.days, 30) }) },
  { name: "industry_sell_in", products: ["industry"], description: "Sell-in agregado por SKU, distribuidor e região (somente dados liberados pelos distribuidores).",
    input_schema: { type: "object", properties: { from: { type: "string", format: "date" }, to: { type: "string", format: "date" } }, required: ["from", "to"] },
    run: (sb, org, i) => sb.rpc("industry_sell_in", { p_industry: org, p_from: String(i.from), p_to: String(i.to) }) },
];
