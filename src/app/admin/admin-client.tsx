"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button, Field, Input, NativeSelect, Textarea } from "@/components/ui/primitives";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/overlays";
import { adminSetSubscription, adminUpdatePlan, markContactHandled, replyTicket } from "./actions";

export function SubscriptionDialog({ orgId, name, status }: { orgId: string; name: string; status: string }) {
  const [open, setOpen] = useState(false);
  const [s, setS] = useState(status);
  const [days, setDays] = useState("");
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="ghost">Gerenciar</Button></DialogTrigger>
      <DialogContent title={`Assinatura — ${name}`} description="Toda alteração manual exige motivo e fica na auditoria.">
        <div className="grid gap-4">
          <Field label="Status"><NativeSelect value={s} onChange={(e) => setS(e.target.value)}>
            {[["trialing", "Em teste"], ["active", "Ativa"], ["past_due", "Pagamento pendente"], ["suspended", "Suspensa"], ["canceled", "Cancelada"]].map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </NativeSelect></Field>
          {s === "trialing" && <Field label="Estender teste por (dias)"><Input type="number" min={1} max={90} value={days} onChange={(e) => setDays(e.target.value)} /></Field>}
          <Field label="Motivo"><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: extensão comercial acordada em reunião" /></Field>
          <div className="flex justify-end"><Button disabled={pending} onClick={() => start(async () => {
            const r = await adminSetSubscription(orgId, s, days ? Number(days) : null, reason);
            if (r.ok) { toast.success(r.message); setOpen(false); } else toast.error(r.error);
          })}>{pending && <Loader2 className="animate-spin" />}Aplicar</Button></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function PlanRow({ plan }: { plan: { id: string; name: string; price_monthly_cents: number; price_yearly_cents: number; trial_days: number; is_active: boolean } }) {
  const [state, action, pending] = useActionState(adminUpdatePlan, null);
  useEffect(() => { if (state?.ok) toast.success(state.message); else if (state && !state.ok) toast.error(state.error); }, [state]);
  const r = (c: number) => (c / 100).toFixed(2).replace(".", ",");
  return (
    <form action={action} className="grid grid-cols-2 items-end gap-3 border-t p-4 sm:grid-cols-[1fr_130px_130px_90px_auto_auto]">
      <input type="hidden" name="id" value={plan.id} />
      <p className="col-span-2 font-medium sm:col-span-1">{plan.name}</p>
      <Field label="Mensal (R$)"><Input name="monthly" defaultValue={r(plan.price_monthly_cents)} /></Field>
      <Field label="Anual (R$)"><Input name="yearly" defaultValue={r(plan.price_yearly_cents)} /></Field>
      <Field label="Trial (dias)"><Input name="trial_days" type="number" defaultValue={plan.trial_days} /></Field>
      <label className="flex h-9 items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={plan.is_active} className="accent-forest" />Ativo</label>
      <Button size="sm" variant="outline" disabled={pending}>{pending && <Loader2 className="animate-spin" />}Salvar</Button>
    </form>
  );
}

export function ReplyForm({ ticketId, status }: { ticketId: string; status: string }) {
  const [body, setBody] = useState("");
  const [st, setSt] = useState(status === "open" ? "in_progress" : status);
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-2">
      <Textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Responder ao cliente" />
      <div className="flex justify-end gap-2">
        <NativeSelect value={st} onChange={(e) => setSt(e.target.value)} className="w-48">
          {[["in_progress", "Em andamento"], ["waiting_customer", "Aguardando cliente"], ["resolved", "Resolvido"], ["closed", "Fechado"]].map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </NativeSelect>
        <Button disabled={pending} onClick={() => start(async () => { const r = await replyTicket(ticketId, body, st); if (r.ok) { setBody(""); toast.success(r.message); } else toast.error(r.error); })}>
          {pending && <Loader2 className="animate-spin" />}Enviar</Button>
      </div>
    </div>
  );
}

export function HandledButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return <Button size="sm" variant="outline" disabled={pending} onClick={() => start(async () => { await markContactHandled(id); })}>Marcar como tratado</Button>;
}
