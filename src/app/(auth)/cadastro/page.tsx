import Link from "next/link";
import { SignUpForm } from "@/components/forms/auth-forms";

export const metadata = { title: "Criar conta" };

export default function Page() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-[-0.03em]">Crie sua conta</h1>
      <p className="mt-1.5 mb-8 text-sm text-muted">14 dias de teste em qualquer plano. Sem cartão de crédito.</p>
      <SignUpForm />
      <p className="mt-6 text-center text-sm text-muted">
        Já tem conta? <Link href="/entrar" className="font-medium text-foreground hover:underline">Entrar</Link>
      </p>
    </>
  );
}
