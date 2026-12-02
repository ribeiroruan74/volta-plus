"use client";

import { useActionState, useEffect } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button, Field, Input } from "@/components/ui/primitives";
import { requestDeletion, updateProfile } from "./actions";

export function ProfileForm({ name }: { name: string }) {
  const [state, action, pending] = useActionState(updateProfile, null);
  useEffect(() => { if (state?.ok) toast.success(state.message); else if (state && !state.ok) toast.error(state.error); }, [state]);
  return (
    <form action={action} className="flex items-end gap-3">
      <Field label="Nome" className="flex-1"><Input name="full_name" defaultValue={name} /></Field>
      <Button disabled={pending}>{pending && <Loader2 className="animate-spin" />}Salvar</Button>
    </form>
  );
}

export function DeleteAccountForm() {
  const [state, action, pending] = useActionState(requestDeletion, null);
  useEffect(() => { if (state && !state.ok) toast.error(state.error); }, [state]);
  return (
    <form action={action} className="grid gap-3 rounded-xl border border-danger/30 p-4">
      <p className="text-sm">Excluir a conta remove seu acesso e seus dados pessoais. Registros fiscais e de auditoria exigidos por lei podem ser mantidos de forma anônima.</p>
      <Input name="reason" placeholder="Motivo (opcional)" />
      <Field label='Digite "EXCLUIR" para confirmar'><Input name="confirm" autoComplete="off" /></Field>
      <Button variant="danger" className="w-fit" disabled={pending}>{pending && <Loader2 className="animate-spin" />}Solicitar exclusão</Button>
    </form>
  );
}
