import { describe, expect, it } from "vitest";
import { simulate, type SimInput } from "../simulator";
import { isValidCnpj, parseBRLToCents, formatPhone } from "../utils";
import { visibleNav } from "../navigation";

const base: SimInput = {
  business: { customers: 100, ticket: 39.9, newPerMonth: 10 },
  supply: { customers: 0, ticket: 249.9, newPerMonth: 0 },
  industry: { customers: 0, ticket: 1499, newPerMonth: 0 },
  churnMonthly: 0, campaignRevenue: 0, cac: 100, opex: 1000, variableCostPct: 20, months: 12,
};

describe("simulador", () => {
  it("sem churn, clientes crescem linearmente", () => {
    const r = simulate(base);
    expect(r.rows[11].customers).toBeCloseTo(220);
    expect(r.mrr).toBeCloseTo(220 * 39.9);
    expect(r.arr).toBeCloseTo(r.mrr * 12);
    expect(r.ltv).toBeNull(); // churn zero → LTV indefinido, não infinito
  });
  it("churn reduz a base e define LTV e payback", () => {
    const r = simulate({ ...base, churnMonthly: 5, business: { ...base.business, newPerMonth: 0 } });
    expect(r.rows[0].customers).toBeCloseTo(95);
    expect(r.ltv).toBeCloseTo((39.9 * 0.8) / 0.05);
    expect(r.paybackMonths).toBeCloseTo(100 / (39.9 * 0.8));
  });
  it("cenário otimista supera o conservador", () => {
    const i = { ...base, churnMonthly: 3 };
    expect(simulate(i, "otimista").mrr).toBeGreaterThan(simulate(i, "base").mrr);
    expect(simulate(i, "base").mrr).toBeGreaterThan(simulate(i, "conservador").mrr);
  });
  it("resultado considera margem, opex e CAC", () => {
    const r = simulate({ ...base, months: 1 });
    expect(r.rows[0].result).toBeCloseTo(110 * 39.9 * 0.8 - 1000 - 10 * 100);
  });
});

describe("utilitários", () => {
  it("valida CNPJ pelos dígitos verificadores", () => {
    expect(isValidCnpj("11.222.333/0001-81")).toBe(true);
    expect(isValidCnpj("11.222.333/0001-82")).toBe(false);
    expect(isValidCnpj("00000000000000")).toBe(false);
  });
  it("converte valores em reais para centavos", () => {
    expect(parseBRLToCents("1.234,56")).toBe(123456);
    expect(parseBRLToCents("R$ 12,5")).toBe(1250);
    expect(parseBRLToCents("19.90")).toBe(1990);
    expect(parseBRLToCents("-3")).toBeNull();
    expect(parseBRLToCents("abc")).toBeNull();
  });
  it("formata telefone", () => expect(formatPhone("81999990001")).toBe("(81) 99999-0001"));
});

describe("navegação dinâmica", () => {
  it("só mostra módulos do produto, do plano e da permissão", () => {
    const nav = visibleNav({ product: "business", permissions: new Set(["customers.view", "rewards.operate"]), features: new Set(["module.crm", "module.loyalty"]) });
    const keys = nav.map((n) => n.key);
    expect(keys).toContain("clientes");
    expect(keys).toContain("operacao");
    expect(keys).not.toContain("cashback");      // fora do plano
    expect(keys).not.toContain("assinatura");    // sem billing.view
    expect(keys).not.toContain("catalogo");      // outro produto
  });
});

describe("navegação por produto", () => {
  const all = new Set(["customers.view", "orders.view", "catalog.view", "reps.view", "campaigns.view", "org.view", "distributors.view", "trade.view", "ai.use", "requests.view"]);
  it("Supply mostra módulos B2B e esconde os de Business/Industry", () => {
    const keys = visibleNav({ product: "supply", permissions: all, features: new Set(["module.b2b_crm", "module.orders", "module.catalog", "module.reps", "module.b2b_rewards"]) }).map((n) => n.key);
    expect(keys).toEqual(expect.arrayContaining(["b2b-clientes", "pedidos", "catalogo", "representantes", "bonificacoes", "parcerias"]));
    expect(keys).not.toContain("clientes");
    expect(keys).not.toContain("trade");
    expect(keys).not.toContain("ia"); // sem module.ai no plano
  });
  it("Industry mostra distribuidores, trade e relatórios conforme o plano", () => {
    const keys = visibleNav({ product: "industry", permissions: all, features: new Set(["module.distributors", "module.trade", "module.reports"]) }).map((n) => n.key);
    expect(keys).toEqual(expect.arrayContaining(["distribuidores", "skus", "trade", "relatorios"]));
    expect(keys).not.toContain("patrocinadas"); // module.sponsored só no Pro
  });
  it("nenhum item de menu é decorativo", async () => {
    const { NAV } = await import("../navigation");
    expect(NAV.filter((n) => n.status === "planned")).toHaveLength(0);
  });
});
