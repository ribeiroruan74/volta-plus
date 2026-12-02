"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Gift, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button, Card } from "@/components/ui/primitives";
import { joinProgram, redeemAsConsumer } from "../../actions";
import { formatNumber } from "@/lib/utils";

export function JoinProgram({ slug, loggedIn, name }: { slug: string; loggedIn: boolean; name: string }) {
  const [consent, setConsent] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  if (!loggedIn) return (
    <Card className="p-5">
      <p className="text-sm">Crie sua carteira VOLTA+ (é grátis) para participar do programa de {name}.</p>
      <Button asChild className="mt-4 w-full" size="lg"><a href={`/carteira?modo=cadastro&next=/carteira/programa/${slug}`}>Criar carteira</a></Button>
      <a href={`/carteira?next=/carteira/programa/${slug}`} className="mt-3 block text-center text-sm text-muted underline">Já tenho conta</a>
    </Card>
  );
  return (
    <Card className="p-5">
      <p className="text-sm">Ao participar, <b>{name}</b> poderá ver seu nome, e-mail, telefone e o histórico de compras <b>no programa dela</b>. Nenhuma outra empresa vê esses dados.</p>
      <label className="mt-4 flex items-start gap-2 text-sm text-muted">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 accent-forest" />
        Aceito receber ofertas e comunicações de {name} (opcional, pode cancelar quando quiser).
      </label>
      <Button className="mt-5 w-full" size="lg" disabled={pending} onClick={() => start(async () => {
        const r = await joinProgram(slug, consent);
        if (r.ok) { toast.success(r.message); router.refresh(); } else toast.error(r.error);
      })}>{pending && <Loader2 className="animate-spin" />}Participar do programa</Button>
    </Card>
  );
}

export function RedeemList({ orgId, customerId, slug, points, rewards }: {
  orgId: string; customerId: string; slug: string; points: number;
  rewards: { id: string; name: string; description: string; points_cost: number; stock: number | null }[];
}) {
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const router = useRouter();
  return (
    <ul className="divide-y border-t">{rewards.map((r) => {
      const can = points >= r.points_cost && (r.stock == null || r.stock > 0);
      return (
        <li key={r.id} className="flex items-center justify-between gap-3 px-5 py-3">
          <div><p className="text-sm font-medium">{r.name}</p><p className="text-xs text-muted">{formatNumber(r.points_cost)} pontos{r.description && ` · ${r.description}`}</p>
            {!can && points < r.points_cost && <p className="text-[11px] text-muted">faltam {formatNumber(r.points_cost - points)}</p>}</div>
          <Button size="sm" variant={can ? "accent" : "outline"} disabled={!can || pending} onClick={() => { setBusy(r.id); start(async () => {
            const res = await redeemAsConsumer(orgId, customerId, r.id, slug);
            if (res.ok) { toast.success(`Código gerado: ${res.data?.code}`); router.refresh(); } else toast.error(res.error);
            setBusy(null);
          }); }}>{busy === r.id ? <Loader2 className="animate-spin" /> : <Gift />}Resgatar</Button>
        </li>
      );
    })}</ul>
  );
}
