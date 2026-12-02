import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

const esc = (v: unknown) => {
  const s = v == null ? "" : Array.isArray(v) ? v.join("|") : String(v);
  // Evita injeção de fórmula em planilhas (=, +, -, @)
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

export async function GET(req: NextRequest, { params }: { params: Promise<{ org: string }> }) {
  const { org: slug } = await params;
  const supabase = await createClient();
  const { data: org } = await supabase.from("organizations").select("id").eq("slug", slug).maybeSingle();
  if (!org) return new NextResponse("Não encontrado", { status: 404 });
  const { data: allowed } = await supabase.rpc("has_permission", { p_org: org.id, p_permission: "customers.export" });
  if (!allowed) return new NextResponse("Sem permissão", { status: 403 });

  const sp = req.nextUrl.searchParams;
  let q = supabase.from("customer_metrics")
    .select("name, phone, email, birthday, tags, purchases, total_spent_cents, avg_ticket_cents, last_purchase_at, expected_return_at, segments")
    .eq("organization_id", org.id);
  const seg = sp.get("segmento"); const tag = sp.get("tag");
  if (seg) q = q.contains("segments", [seg]);
  if (tag) q = q.contains("tags", [tag.toLowerCase()]);
  const { data } = await q.order("name").limit(50000);

  await supabase.rpc("log_data_export", { p_org: org.id, p_entity: "customers", p_rows: data?.length ?? 0 });

  const header = ["nome", "telefone", "email", "aniversario", "tags", "compras", "total_gasto", "ticket_medio", "ultima_compra", "retorno_provavel", "segmentos"];
  const lines = (data ?? []).map((r) => [
    r.name, r.phone, r.email, r.birthday, r.tags, r.purchases,
    (r.total_spent_cents / 100).toFixed(2).replace(".", ","), (r.avg_ticket_cents / 100).toFixed(2).replace(".", ","),
    r.last_purchase_at?.slice(0, 10), r.expected_return_at?.slice(0, 10), r.segments,
  ].map(esc).join(";"));
  const csv = "﻿" + [header.join(";"), ...lines].join("\r\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="clientes-${slug}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
