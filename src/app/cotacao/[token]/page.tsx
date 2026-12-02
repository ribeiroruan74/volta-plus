import { notFound, redirect } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { Card } from "@/components/ui/primitives";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { formatDate } from "@/lib/utils";
import { SupplierResponseForm, type QItem } from "./response-form";

export const metadata = { title: "Proposta de cotação", robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!isSupabaseConfigured) redirect("/configuracao");
  if (!/^[0-9a-f]{48}$/.test(token)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_quotation_by_token", { p_token: token });
  if (!data) notFound();
  const q = data as { title: string; notes: string; deadline_at: string | null; open: boolean; buyer: string; supplier: string; responded_at: string | null;
    payment_terms: string | null; delivery_days: number | null; freight_cents: number; supplier_notes: string | null; items: QItem[] };
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <Logo />
      <p className="mt-10 text-sm text-muted">Pedido de cotação de <b className="text-foreground">{q.buyer}</b> para <b className="text-foreground">{q.supplier}</b></p>
      <h1 className="mt-1 text-2xl font-semibold tracking-[-0.03em]">{q.title}</h1>
      <p className="mt-1 text-sm text-muted">{q.deadline_at ? `Prazo: ${formatDate(q.deadline_at)}` : "Sem prazo definido"}{q.notes && ` · ${q.notes}`}</p>
      <Card className="mt-8 p-5">
        {q.open ? <SupplierResponseForm token={token} q={q} />
          : <p className="text-sm">Esta cotação não está mais recebendo propostas.{q.responded_at && " Sua proposta foi registrada."}</p>}
      </Card>
      <p className="mt-6 text-xs text-muted">Este link é exclusivo da sua empresa. Os preços ficam visíveis somente para {q.buyer}.</p>
    </main>
  );
}
