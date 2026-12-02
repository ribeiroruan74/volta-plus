"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export function TrendChart({ data, valueKey, format }: {
  data: Record<string, string | number | null>[];
  valueKey: string;
  format: "currency" | "number";
}) {
  const fmt = (v: number) =>
    format === "currency"
      ? (v / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 })
      : v.toLocaleString("pt-BR");
  return (
    <div className="h-64 w-full" role="img" aria-label="Gráfico de evolução diária">
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ left: 4, right: 8, top: 8, bottom: 0 }}>
          <defs>
            <linearGradient id="fillLime" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7bbf3a" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#7bbf3a" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="day" tickLine={false} axisLine={false} fontSize={11} stroke="var(--muted)" minTickGap={28}
            tickFormatter={(d: string) => new Date(d + "T12:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} />
          <YAxis tickLine={false} axisLine={false} fontSize={11} stroke="var(--muted)" width={64} tickFormatter={fmt} />
          <Tooltip
            cursor={{ stroke: "var(--muted)", strokeDasharray: 3 }}
            contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 12 }}
            labelFormatter={(d) => new Date(String(d) + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short" })}
            formatter={(v) => [fmt(Number(v)), format === "currency" ? "Faturamento" : "Vendas"]}
          />
          <Area type="monotone" dataKey={valueKey} stroke="#5e9e2a" strokeWidth={2} fill="url(#fillLime)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
