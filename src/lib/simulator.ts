/**
 * Simulador de crescimento do VOLTA+ (ferramenta interna do Super Admin).
 * Modelo mensal simples e transparente — é uma ESTIMATIVA, não uma previsão.
 */
export type Segment = { customers: number; ticket: number; newPerMonth: number };
export type SimInput = {
  business: Segment; supply: Segment; industry: Segment;
  churnMonthly: number;        // % ao mês (ex.: 3 = 3%)
  campaignRevenue: number;     // R$/mês de receita variável de campanhas
  cac: number;                 // R$ por novo cliente
  opex: number;                // R$/mês de custos operacionais fixos
  variableCostPct: number;     // % da receita (infra, gateway, impostos sobre receita)
  months: number;
};
export type MonthRow = { month: number; customers: number; mrr: number; revenue: number; newCustomers: number; churned: number; result: number; cumulative: number };
export type SimResult = {
  rows: MonthRow[]; mrr: number; arr: number; totalRevenue: number; growthPct: number; arpa: number;
  ltv: number | null; paybackMonths: number | null; contributionMarginPct: number; breakEvenMonth: number | null;
};

export const SCENARIOS = {
  conservador: { label: "Conservador", newMult: 0.6, churnMult: 1.4 },
  base: { label: "Base", newMult: 1, churnMult: 1 },
  otimista: { label: "Otimista", newMult: 1.5, churnMult: 0.7 },
} as const;

export function simulate(input: SimInput, scenario: keyof typeof SCENARIOS = "base"): SimResult {
  const sc = SCENARIOS[scenario];
  const churn = Math.min(Math.max((input.churnMonthly * sc.churnMult) / 100, 0), 1);
  const segs = (["business", "supply", "industry"] as const).map((k) => ({ ...input[k], n: Math.max(input[k].customers, 0) }));
  const startMrr = segs.reduce((a, s) => a + s.n * s.ticket, 0);
  const margin = 1 - Math.min(Math.max(input.variableCostPct, 0), 100) / 100;
  const rows: MonthRow[] = [];
  let cumulative = 0;
  for (let m = 1; m <= Math.max(1, Math.min(input.months, 60)); m++) {
    let churned = 0, added = 0;
    for (const s of segs) {
      const lost = s.n * churn;
      const add = Math.max(s.newPerMonth, 0) * sc.newMult;
      s.n = s.n - lost + add;
      churned += lost; added += add;
    }
    const mrr = segs.reduce((a, s) => a + s.n * s.ticket, 0);
    const revenue = mrr + input.campaignRevenue;
    const result = revenue * margin - input.opex - added * input.cac;
    cumulative += result;
    rows.push({ month: m, customers: segs.reduce((a, s) => a + s.n, 0), mrr, revenue, newCustomers: added, churned, result, cumulative });
  }
  const last = rows[rows.length - 1];
  const arpa = last.customers > 0 ? last.mrr / last.customers : 0;
  const ltv = churn > 0 ? (arpa * margin) / churn : null;
  const payback = arpa * margin > 0 ? input.cac / (arpa * margin) : null;
  const be = rows.find((r) => r.result >= 0);
  return {
    rows, mrr: last.mrr, arr: last.mrr * 12, totalRevenue: rows.reduce((a, r) => a + r.revenue, 0),
    growthPct: startMrr > 0 ? ((last.mrr - startMrr) / startMrr) * 100 : 0,
    arpa, ltv, paybackMonths: payback, contributionMarginPct: margin * 100, breakEvenMonth: be ? be.month : null,
  };
}
