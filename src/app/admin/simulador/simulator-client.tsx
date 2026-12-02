"use client";

import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardHeader, Field, Input, Table, Td, Th } from "@/components/ui/primitives";
import { SCENARIOS, simulate, type SimInput } from "@/lib/simulator";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const COLORS = { conservador: "#94a39a", base: "#14251d", otimista: "#6fb535" };

export function Simulator({ defaults }: { defaults: { business: number; supply: number; industry: number } }) {
  const [i, setI] = useState<SimInput>({
    business: { customers: 50, ticket: defaults.business || 39.9, newPerMonth: 20 },
    supply: { customers: 3, ticket: defaults.supply || 249.9, newPerMonth: 2 },
    industry: { customers: 0, ticket: defaults.industry || 1499, newPerMonth: 0.5 },
    churnMonthly: 4, campaignRevenue: 0, cac: 150, opex: 3000, variableCostPct: 15, months: 24,
  });
  const res = useMemo(() => Object.fromEntries((Object.keys(SCENARIOS) as (keyof typeof SCENARIOS)[]).map((k) => [k, simulate(i, k)])) as Record<keyof typeof SCENARIOS, ReturnType<typeof simulate>>, [i]);
  const chart = res.base.rows.map((r, idx) => ({ month: r.month, conservador: res.conservador.rows[idx].mrr, base: r.mrr, otimista: res.otimista.rows[idx].mrr }));
  const seg = (k: "business" | "supply" | "industry", f: keyof SimInput["business"], v: string) => setI({ ...i, [k]: { ...i[k], [f]: Number(v) || 0 } });
  const num = (f: keyof SimInput, v: string) => setI({ ...i, [f]: Number(v) || 0 });

  return (
    <div className="grid gap-6 xl:grid-cols-[360px_1fr]">
      <Card className="p-5 h-fit">
        {(["business", "supply", "industry"] as const).map((k) => (
          <fieldset key={k} className="mb-5 grid grid-cols-3 gap-2">
            <legend className="mb-2 text-[13px] font-semibold capitalize">{k}</legend>
            <Field label="Clientes"><Input type="number" min={0} value={i[k].customers} onChange={(e) => seg(k, "customers", e.target.value)} /></Field>
            <Field label="Ticket R$"><Input type="number" min={0} step="0.1" value={i[k].ticket} onChange={(e) => seg(k, "ticket", e.target.value)} /></Field>
            <Field label="Novos/mês"><Input type="number" min={0} step="0.5" value={i[k].newPerMonth} onChange={(e) => seg(k, "newPerMonth", e.target.value)} /></Field>
          </fieldset>
        ))}
        <div className="grid grid-cols-2 gap-3 border-t pt-5">
          <Field label="Churn mensal (%)"><Input type="number" min={0} step="0.5" value={i.churnMonthly} onChange={(e) => num("churnMonthly", e.target.value)} /></Field>
          <Field label="Campanhas (R$/mês)"><Input type="number" min={0} value={i.campaignRevenue} onChange={(e) => num("campaignRevenue", e.target.value)} /></Field>
          <Field label="CAC (R$)"><Input type="number" min={0} value={i.cac} onChange={(e) => num("cac", e.target.value)} /></Field>
          <Field label="Custos fixos (R$/mês)"><Input type="number" min={0} value={i.opex} onChange={(e) => num("opex", e.target.value)} /></Field>
          <Field label="Custo variável (%)"><Input type="number" min={0} max={100} value={i.variableCostPct} onChange={(e) => num("variableCostPct", e.target.value)} /></Field>
          <Field label="Meses"><Input type="number" min={1} max={60} value={i.months} onChange={(e) => num("months", e.target.value)} /></Field>
        </div>
      </Card>
      <div className="grid gap-6 content-start">
        <Card>
          <CardHeader title="Comparação de cenários" description={`Ao fim de ${i.months} meses. Conservador: novos ×0,6 e churn ×1,4. Otimista: novos ×1,5 e churn ×0,7.`} />
          <Table>
            <thead><tr><Th>Indicador</Th>{Object.values(SCENARIOS).map((s) => <Th key={s.label} className="text-right">{s.label}</Th>)}</tr></thead>
            <tbody>
              {([
                ["MRR", (r) => brl(r.mrr)], ["ARR", (r) => brl(r.arr)], ["Receita projetada no período", (r) => brl(r.totalRevenue)],
                ["Crescimento do MRR", (r) => `${r.growthPct.toFixed(0)}%`], ["Clientes ao final", (r) => Math.round(r.rows.at(-1)!.customers).toLocaleString("pt-BR")],
                ["Receita média por cliente", (r) => brl(r.arpa)], ["LTV estimado", (r) => (r.ltv == null ? "— (churn 0)" : brl(r.ltv))],
                ["Payback do CAC", (r) => (r.paybackMonths == null ? "—" : `${r.paybackMonths.toFixed(1).replace(".", ",")} meses`)],
                ["Margem de contribuição", (r) => `${r.contributionMarginPct.toFixed(0)}%`],
                ["Mês de equilíbrio", (r) => (r.breakEvenMonth ? `mês ${r.breakEvenMonth}` : "não atinge")],
                ["Resultado acumulado", (r) => brl(r.rows.at(-1)!.cumulative)],
              ] as [string, (r: ReturnType<typeof simulate>) => string][]).map(([label, f]) => (
                <tr key={label}><Td className="text-muted">{label}</Td>{(Object.keys(SCENARIOS) as (keyof typeof SCENARIOS)[]).map((k) => <Td key={k} className="text-right tabular font-medium">{f(res[k])}</Td>)}</tr>
              ))}
            </tbody>
          </Table>
        </Card>
        <Card>
          <CardHeader title="MRR projetado" />
          <div className="h-72 px-3 pb-4">
            <ResponsiveContainer>
              <LineChart data={chart} margin={{ left: 8, right: 12, top: 8 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="month" tickLine={false} axisLine={false} fontSize={11} stroke="var(--muted)" tickFormatter={(m) => `M${m}`} />
                <YAxis tickLine={false} axisLine={false} fontSize={11} stroke="var(--muted)" width={72} tickFormatter={brl} />
                <Tooltip formatter={(v) => brl(Number(v))} labelFormatter={(m) => `Mês ${m}`} contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 12 }} />
                <Legend iconType="plainline" wrapperStyle={{ fontSize: 12 }} />
                {(Object.keys(SCENARIOS) as (keyof typeof SCENARIOS)[]).map((k) => (
                  <Line key={k} dataKey={k} name={SCENARIOS[k].label} stroke={k === "base" ? "var(--foreground)" : COLORS[k]} strokeWidth={k === "base" ? 2.5 : 1.75} dot={false} strokeDasharray={k === "conservador" ? "4 4" : undefined} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </div>
  );
}
