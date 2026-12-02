"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { NativeSelect, Table, Td, Th } from "@/components/ui/primitives";
import { mapProduct } from "../_supply/actions";

export function ProductMapper({ slug, products, industry }: { slug: string; products: { id: string; sku: string; name: string; industry_product_id: string | null }[]; industry: { id: string; sku: string; name: string; industry: string }[] }) {
  const [pending, start] = useTransition();
  return (
    <Table><thead><tr><Th>Seu produto</Th><Th>SKU do fabricante</Th></tr></thead><tbody>{products.map((p) => (
      <tr key={p.id}><Td><p className="font-medium">{p.name}</p><p className="font-mono text-xs text-muted">{p.sku}</p></Td>
        <Td><NativeSelect disabled={pending} defaultValue={p.industry_product_id ?? ""} onChange={(e) => start(async () => { const r = await mapProduct(slug, p.id, e.target.value || null); r.ok ? toast.success(r.message) : toast.error(r.error); })}>
          <option value="">Não mapeado</option>{industry.map((i) => <option key={i.id} value={i.id}>{i.industry} · {i.sku} — {i.name}</option>)}</NativeSelect></Td></tr>
    ))}</tbody></Table>
  );
}
