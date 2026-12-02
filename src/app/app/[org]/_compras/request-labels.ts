export const KINDS: [string, string][] = [["compras", "Compras"], ["manutencao", "Manutenção"], ["financeiro", "Financeiro"], ["reclamacao", "Reclamação"],
  ["garantia", "Garantia"], ["troca", "Troca"], ["administrativo", "Administrativo"]];
export const PRIORITIES: [string, string][] = [["baixa", "Baixa"], ["normal", "Normal"], ["alta", "Alta"], ["urgente", "Urgente"]];
export const RSTATUS: Record<string, [string, "neutral" | "warning" | "success" | "outline" | "lime"]> = {
  aberta: ["Aberta", "lime"], em_andamento: ["Em andamento", "warning"], aguardando: ["Aguardando", "outline"], concluida: ["Concluída", "success"], cancelada: ["Cancelada", "neutral"],
};
