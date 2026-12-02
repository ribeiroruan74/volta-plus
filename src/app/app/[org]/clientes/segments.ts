export const SEGMENTS: Record<string, { label: string; tone: "lime" | "success" | "warning" | "danger" | "neutral" | "outline" }> = {
  new: { label: "Novo", tone: "lime" },
  recurring: { label: "Recorrente", tone: "success" },
  vip: { label: "VIP", tone: "lime" },
  inactive: { label: "Inativo", tone: "neutral" },
  at_risk: { label: "Em risco", tone: "warning" },
  high_ticket: { label: "Alto ticket", tone: "outline" },
};
