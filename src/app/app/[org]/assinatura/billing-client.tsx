"use client";

import { useState, useTransition } from "react";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/overlays";
import { cn, formatCents } from "@/lib/utils";
import { cancelSubscription, changePlan, resumeSubscription } from "./actions";

type Plan = { code: string; name: string; description: string; price_monthly_cents: number; price_yearly_cents: number; is_custom_pricing: boolean; features: string[] };

export function PlanPicker({ orgId, slug, plans, currentCode, currentCycle, canManage }: {
  orgId: string; slug: string; plans: Plan[]; currentCode: string; currentCycle: string; canManage: boolean;
}) {
  const [cycle, setCycle] = useState<"monthly" | "yearly">(currentCycle as "monthly" | "yearly");
  const [pending, start] = useTransition();
  const [target, setTarget] = useState<string | null>(null);
  return (
    <>
      <div className="mb-4 inline-flex rounded-lg border bg-surface p-0.5 text-sm">
        {(["monthly", "yearly"] as const).map((c) => (
          <button key={c} onClick={() => setCycle(c)} className={cn("rounded-md px-3 py-1", cycle === c && "bg-forest text-offwhite dark:bg-lime dark:text-forest")}>
            {c === "monthly" ? "Mensal" : "Anual (2 meses grátis)"}
          </button>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {plans.map((p) => {
          const current = p.code === currentCode && cycle === currentCycle;
          const price = cycle === "yearly" ? p.price_yearly_cents : p.price_monthly_cents;
          return (
            <Card key={p.code} className={cn("flex flex-col p-5", p.code === currentCode && "border-forest dark:border-lime")}>
              <div className="flex items-center justify-between"><p className="font-semibold">{p.name}</p>{p.code === currentCode && <Badge tone="lime">Atual</Badge>}</div>
              <p className="mt-2 text-2xl font-semibold tracking-tight tabular">{p.is_custom_pricing && <span className="text-sm font-normal text-muted">a partir de </span>}{formatCents(price)}
                <span className="text-sm font-normal text-muted">/{cycle === "yearly" ? "ano" : "mês"}</span></p>
              <p className="mt-1 text-[13px] text-muted">{p.description}</p>
              <ul className="mt-4 grid gap-1.5 text-[13px] flex-1">{p.features.map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 size-3.5 shrink-0 text-success" />{f}</li>)}</ul>
              {canManage && (
                <Button className="mt-5" variant={current ? "outline" : "default"} disabled={current || pending}
                  onClick={() => { setTarget(p.code); start(async () => { const r = await changePlan(orgId, slug, p.code, cycle); r.ok ? toast.success(r.message) : toast.error(r.error); setTarget(null); }); }}>
                  {pending && target === p.code && <Loader2 className="animate-spin" />}{current ? "Plano atual" : p.is_custom_pricing ? "Falar com vendas" : "Escolher"}
                </Button>
              )}
            </Card>
          );
        })}
      </div>
    </>
  );
}

export function CancelControls({ orgId, slug, scheduled }: { orgId: string; slug: string; scheduled: boolean }) {
  const [pending, start] = useTransition();
  const [reason, setReason] = useState("");
  if (scheduled) return <Button variant="outline" disabled={pending} onClick={() => start(async () => { const r = await resumeSubscription(orgId, slug); r.ok ? toast.success(r.message) : toast.error(r.error); })}>Manter assinatura</Button>;
  return (
    <Dialog>
      <DialogTrigger asChild><Button variant="ghost" className="text-danger">Cancelar assinatura</Button></DialogTrigger>
      <DialogContent title="Cancelar assinatura?" description="Você mantém o acesso até o fim do período atual. Seus dados ficam disponíveis para exportação.">
        <Input placeholder="Conte o motivo (opcional)" value={reason} onChange={(e) => setReason(e.target.value)} />
        <div className="mt-4 flex justify-end gap-2">
          <DialogClose asChild><Button variant="outline">Voltar</Button></DialogClose>
          <Button variant="danger" disabled={pending} onClick={() => start(async () => { const r = await cancelSubscription(orgId, slug, reason); r.ok ? toast.success(r.message) : toast.error(r.error); })}>
            {pending && <Loader2 className="animate-spin" />}Confirmar cancelamento</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
