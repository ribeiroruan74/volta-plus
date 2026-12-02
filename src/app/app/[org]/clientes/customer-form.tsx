"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button, Field, Input, Textarea } from "@/components/ui/primitives";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/overlays";
import { createCustomer, updateCustomer } from "./actions";
import type { ActionResult } from "@/lib/actions";

export type CustomerValues = {
  id?: string; name?: string; phone?: string | null; email?: string | null; birthday?: string | null;
  tags?: string[]; notes?: string; marketing_consent?: boolean;
};

function Fields({ state, v, withReferral }: { state: ActionResult<unknown> | null; v?: CustomerValues; withReferral?: boolean }) {
  const fe = (k: string) => (state && !state.ok ? state.fieldErrors?.[k] : undefined);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Nome" error={fe("name")} className="sm:col-span-2"><Input name="name" defaultValue={v?.name} required /></Field>
      <Field label="Telefone (WhatsApp)" error={fe("phone")}><Input name="phone" inputMode="tel" placeholder="(81) 99999-0000" defaultValue={v?.phone ?? ""} /></Field>
      <Field label="E-mail" error={fe("email")}><Input name="email" type="email" defaultValue={v?.email ?? ""} /></Field>
      <Field label="Aniversário" error={fe("birthday")}><Input name="birthday" type="date" defaultValue={v?.birthday ?? ""} /></Field>
      <Field label="Tags" hint="Separadas por vírgula"><Input name="tags" placeholder="delivery, vegano" defaultValue={v?.tags?.join(", ")} /></Field>
      {withReferral && <Field label="Código de indicação (opcional)" error={fe("referral_code")} className="sm:col-span-2"><Input name="referral_code" /></Field>}
      <Field label="Observações" className="sm:col-span-2"><Textarea name="notes" defaultValue={v?.notes} /></Field>
      <label className="flex items-start gap-2 text-[13px] text-muted sm:col-span-2">
        <input type="checkbox" name="marketing_consent" defaultChecked={v?.marketing_consent} className="mt-0.5 accent-forest" />
        O cliente autorizou receber comunicações de marketing (LGPD). Registramos data e hora do consentimento.
      </label>
    </div>
  );
}

export function NewCustomerDialog({ orgId, slug, disabled }: { orgId: string; slug: string; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const [state, action, pending] = useActionState(createCustomer, null);
  useEffect(() => {
    if (state?.ok) { toast.success(state.message); setOpen(false); router.push(`/app/${slug}/clientes/${state.data}`); }
    else if (state && !state.ok && !state.fieldErrors) toast.error(state.error);
  }, [state, router, slug]);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button disabled={disabled}><Plus />Novo cliente</Button></DialogTrigger>
      <DialogContent title="Novo cliente" description="Telefone ou e-mail são obrigatórios para identificar o cliente.">
        <form action={action} className="grid gap-5">
          <input type="hidden" name="org_id" value={orgId} /><input type="hidden" name="slug" value={slug} />
          <Fields state={state} withReferral />
          <div className="flex justify-end"><Button disabled={pending}>{pending && <Loader2 className="animate-spin" />}Cadastrar</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function EditCustomerForm({ orgId, slug, values }: { orgId: string; slug: string; values: CustomerValues }) {
  const [state, action, pending] = useActionState(updateCustomer, null);
  useEffect(() => {
    if (state?.ok) toast.success(state.message);
    else if (state && !state.ok && !state.fieldErrors) toast.error(state.error);
  }, [state]);
  return (
    <form action={action} className="grid gap-5">
      <input type="hidden" name="org_id" value={orgId} /><input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={values.id} />
      <Fields state={state} v={values} />
      <div className="flex justify-end"><Button disabled={pending}>{pending && <Loader2 className="animate-spin" />}Salvar</Button></div>
    </form>
  );
}
