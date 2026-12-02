"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button, Field, Input, NativeSelect, Textarea } from "@/components/ui/primitives";
import { sendContact } from "./actions";

export function ContactForm() {
  const [state, action, pending] = useActionState(sendContact, null);
  const fe = (k: string) => (state && !state.ok ? state.fieldErrors?.[k] : undefined);
  if (state?.ok) return <p className="rounded-xl bg-lime/50 p-4 dark:bg-lime/10">{state.message}</p>;
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <Field label="Nome" error={fe("name")}><Input name="name" required /></Field>
      <Field label="E-mail" error={fe("email")}><Input name="email" type="email" required /></Field>
      <Field label="Empresa"><Input name="company" /></Field>
      <Field label="Você é"><NativeSelect name="profile" defaultValue="business"><option value="business">Loja / serviço</option><option value="supply">Distribuidor</option><option value="industry">Indústria</option><option value="other">Outro</option></NativeSelect></Field>
      <Field label="Mensagem" error={fe("message")} className="sm:col-span-2"><Textarea name="message" rows={5} required /></Field>
      {state && !state.ok && !state.fieldErrors && <p className="text-sm text-danger sm:col-span-2">{state.error}</p>}
      <div className="sm:col-span-2"><Button size="lg" disabled={pending}>{pending && <Loader2 className="animate-spin" />}Enviar</Button></div>
    </form>
  );
}
