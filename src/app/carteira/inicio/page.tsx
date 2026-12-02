import Link from "next/link";
import { ChevronRight, Store } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getUser } from "@/lib/org-context";
import { Badge, Card, EmptyState } from "@/components/ui/primitives";
import { formatCents, formatNumber } from "@/lib/utils";
import { DigitalCard } from "./digital-card";

type W = { customer_id: string; slug: string; trade_name: string; program_name: string; is_demo: boolean; points: number; cashback_cents: number };
type P = { slug: string; trade_name: string; segment: string | null; program_name: string; is_demo: boolean };

export default async function Page() {
  const supabase = await createClient();
  const u = await getUser();
  await supabase.rpc("ensure_consumer_account", { p_display_name: u?.user.user_metadata?.full_name ?? "" });
  const [{ data: acc }, { data: wallet }, { data: pub }] = await Promise.all([
    supabase.from("consumer_accounts").select("display_name, card_code").single(),
    supabase.rpc("my_wallet"),
    supabase.rpc("public_programs"),
  ]);
  const mine = (wallet ?? []) as W[];
  const others = ((pub ?? []) as P[]).filter((p) => !mine.some((m) => m.slug === p.slug));

  return (
    <div className="grid gap-6 animate-rise">
      <DigitalCard name={acc?.display_name || u?.user.email || ""} code={acc?.card_code ?? ""} />
      <section>
        <h2 className="mb-3 text-sm font-semibold">Meus programas</h2>
        {!mine.length ? (
          <Card><EmptyState icon={<Store />} title="Você ainda não participa de nenhum programa" description="Escolha uma empresa abaixo ou use o link que a loja compartilhar." /></Card>
        ) : (
          <div className="grid gap-2">{mine.map((m) => (
            <Link key={m.customer_id} href={`/carteira/programa/${m.slug}`}>
              <Card className="flex items-center justify-between p-4 transition-colors hover:bg-surface-2">
                <div>
                  <p className="font-medium">{m.trade_name} {m.is_demo && <Badge tone="lime">demo</Badge>}</p>
                  <p className="text-xs text-muted">{m.program_name}</p>
                  <div className="mt-2 flex gap-1.5"><Badge tone="lime">{formatNumber(m.points)} pontos</Badge>
                    {m.cashback_cents > 0 && <Badge tone="success">{formatCents(m.cashback_cents)} cashback</Badge>}</div>
                </div>
                <ChevronRight className="size-4 text-muted" />
              </Card>
            </Link>
          ))}</div>
        )}
      </section>
      {others.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold">Empresas participantes</h2>
          <div className="grid gap-2">{others.slice(0, 30).map((p) => (
            <Link key={p.slug} href={`/carteira/programa/${p.slug}`}>
              <Card className="flex items-center justify-between p-4 hover:bg-surface-2">
                <div><p className="font-medium">{p.trade_name} {p.is_demo && <Badge tone="lime">demo</Badge>}</p><p className="text-xs text-muted">{p.segment ?? p.program_name}</p></div>
                <ChevronRight className="size-4 text-muted" />
              </Card>
            </Link>
          ))}</div>
        </section>
      )}
      <p className="text-center text-xs text-muted">Cada empresa vê apenas os seus dados no programa dela. <Link href="/conta" className="underline">Privacidade e meus dados</Link></p>
    </div>
  );
}
