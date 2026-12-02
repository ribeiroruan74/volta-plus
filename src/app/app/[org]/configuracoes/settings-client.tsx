"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Copy, Loader2, LifeBuoy } from "lucide-react";
import { toast } from "sonner";
import { Button, Field, Input, NativeSelect, Textarea } from "@/components/ui/primitives";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/overlays";
import { authorizeSupport, openTicket, revokeSupport, updateOrg } from "./actions";
import type { ActionResult } from "@/lib/actions";

function useResult(state: ActionResult | null, ok?: () => void) {
  useEffect(() => {
    if (state?.ok) { toast.success(state.message); ok?.(); } else if (state && !state.ok && !state.fieldErrors) toast.error(state.error);
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function OrgForm({ orgId, slug, org, canEdit }: { orgId: string; slug: string; canEdit: boolean;
  org: { trade_name: string; legal_name: string | null; segment: string | null; address: Record<string, string>; commercial_info: Record<string, string> } }) {
  const [state, action, pending] = useActionState(updateOrg, null);
  useResult(state);
  const a = org.address ?? {}, c = org.commercial_info ?? {};
  return (
    <form action={action}>
      <input type="hidden" name="org_id" value={orgId} /><input type="hidden" name="slug" value={slug} />
      <fieldset disabled={!canEdit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome fantasia"><Input name="trade_name" defaultValue={org.trade_name} required /></Field>
        <Field label="Razão social"><Input name="legal_name" defaultValue={org.legal_name ?? ""} /></Field>
        <Field label="Segmento"><Input name="segment" defaultValue={org.segment ?? ""} /></Field>
        <Field label="Telefone comercial"><Input name="phone" defaultValue={c.phone} /></Field>
        <Field label="Endereço" className="sm:col-span-2"><Input name="street" defaultValue={a.street} /></Field>
        <div className="grid grid-cols-[1fr_70px_110px] gap-3 sm:col-span-2">
          <Field label="Cidade"><Input name="city" defaultValue={a.city} /></Field>
          <Field label="UF"><Input name="state" maxLength={2} className="uppercase" defaultValue={a.state} /></Field>
          <Field label="CEP"><Input name="zip" defaultValue={a.zip} /></Field>
        </div>
        <Field label="Site ou Instagram" className="sm:col-span-2"><Input name="website" defaultValue={c.website} /></Field>
      </fieldset>
      {canEdit && <div className="mt-5 flex justify-end"><Button disabled={pending}>{pending && <Loader2 className="animate-spin" />}Salvar</Button></div>}
    </form>
  );
}

export function CopyField({ value }: { value: string }) {
  return (
    <div className="flex gap-2">
      <Input readOnly value={value} className="font-mono text-xs" />
      <Button variant="outline" size="icon" type="button" aria-label="Copiar" onClick={() => { navigator.clipboard.writeText(value); toast.success("Copiado"); }}><Copy /></Button>
    </div>
  );
}

export function TicketDialog({ orgId, slug }: { orgId: string; slug: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(openTicket, null);
  useResult(state, () => setOpen(false));
  const fe = (k: string) => (state && !state.ok ? state.fieldErrors?.[k] : undefined);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="outline" size="sm"><LifeBuoy />Abrir chamado</Button></DialogTrigger>
      <DialogContent title="Falar com o suporte VOLTA+">
        <form action={action} className="grid gap-4">
          <input type="hidden" name="org_id" value={orgId} /><input type="hidden" name="slug" value={slug} />
          <Field label="Assunto" error={fe("subject")}><Input name="subject" required /></Field>
          <Field label="Descrição" error={fe("body")}><Textarea name="body" rows={5} required /></Field>
          <Field label="Prioridade"><NativeSelect name="priority" defaultValue="normal"><option value="low">Baixa</option><option value="normal">Normal</option><option value="high">Alta</option><option value="urgent">Urgente</option></NativeSelect></Field>
          <div className="flex justify-end"><Button disabled={pending}>{pending && <Loader2 className="animate-spin" />}Enviar</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SupportAccessButtons({ orgId, slug, ticketId, active }: { orgId: string; slug: string; ticketId?: string; active: boolean }) {
  const [pending, start] = useTransition();
  if (active) return <Button size="sm" variant="outline" disabled={pending} onClick={() => start(async () => { const r = await revokeSupport(orgId, slug); r.ok ? toast.success(r.message) : toast.error(r.error); })}>Revogar acesso</Button>;
  if (!ticketId) return null;
  return <Button size="sm" variant="ghost" disabled={pending} onClick={() => start(async () => { const r = await authorizeSupport(slug, ticketId, 24); r.ok ? toast.success(r.message) : toast.error(r.error); })}>Autorizar acesso por 24h</Button>;
}
