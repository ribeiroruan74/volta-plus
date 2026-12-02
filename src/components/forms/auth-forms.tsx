"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { signIn, signUp, requestPasswordReset, updatePassword } from "@/app/(auth)/actions";
import { Button, Field, Input } from "@/components/ui/primitives";
import type { ActionResult } from "@/lib/actions";

function FormMessage({ state }: { state: ActionResult | null }) {
  if (!state) return null;
  if (state.ok && state.message) return <p className="rounded-lg bg-lime/40 dark:bg-lime/10 px-3 py-2 text-sm">{state.message}</p>;
  if (!state.ok && !state.fieldErrors) return <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{state.error}</p>;
  return null;
}
const fe = (s: ActionResult | null, k: string) => (s && !s.ok ? s.fieldErrors?.[k] : undefined);

export function SignInForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(signIn, null);
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <Field label="E-mail" error={fe(state, "email")}><Input name="email" type="email" autoComplete="email" required autoFocus /></Field>
      <Field label="Senha" error={fe(state, "password")}>
        <Input name="password" type="password" autoComplete="current-password" required />
      </Field>
      <div className="-mt-2 text-right"><Link href="/recuperar-senha" className="text-xs text-muted hover:text-foreground">Esqueci a senha</Link></div>
      <FormMessage state={state} />
      <Button disabled={pending} size="lg">{pending && <Loader2 className="animate-spin" />}Entrar</Button>
    </form>
  );
}

export function SignUpForm({ kind = "business" }: { kind?: "business" | "consumer" }) {
  const [state, action, pending] = useActionState(signUp, null);
  if (state?.ok) return <FormMessage state={state} />;
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="kind" value={kind} />
      <Field label="Seu nome" error={fe(state, "full_name")}><Input name="full_name" autoComplete="name" required autoFocus /></Field>
      <Field label="E-mail" error={fe(state, "email")}><Input name="email" type="email" autoComplete="email" required /></Field>
      <Field label="Senha" error={fe(state, "password")} hint="Mínimo de 8 caracteres">
        <Input name="password" type="password" autoComplete="new-password" required minLength={8} />
      </Field>
      <label className="flex items-start gap-2 text-[13px] text-muted">
        <input type="checkbox" name="terms" className="mt-0.5 accent-forest" required />
        <span>Li e aceito os <Link href="/termos" className="underline">termos de uso</Link> e a <Link href="/privacidade" className="underline">política de privacidade</Link> (LGPD).</span>
      </label>
      {fe(state, "terms") && <p className="text-xs text-danger -mt-2">{fe(state, "terms")}</p>}
      <FormMessage state={state} />
      <Button disabled={pending} size="lg">{pending && <Loader2 className="animate-spin" />}Criar conta</Button>
    </form>
  );
}

export function ResetRequestForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, null);
  return (
    <form action={action} className="grid gap-4">
      <Field label="E-mail" error={fe(state, "email")}><Input name="email" type="email" required autoFocus /></Field>
      <FormMessage state={state} />
      <Button disabled={pending} size="lg">{pending && <Loader2 className="animate-spin" />}Enviar link</Button>
    </form>
  );
}

export function UpdatePasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, null);
  return (
    <form action={action} className="grid gap-4">
      <Field label="Nova senha" error={fe(state, "password")}><Input name="password" type="password" autoComplete="new-password" required /></Field>
      <Field label="Confirme a senha" error={fe(state, "confirm")}><Input name="confirm" type="password" autoComplete="new-password" required /></Field>
      <FormMessage state={state} />
      <Button disabled={pending} size="lg">{pending && <Loader2 className="animate-spin" />}Salvar nova senha</Button>
    </form>
  );
}
