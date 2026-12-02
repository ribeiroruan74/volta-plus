import Link from "next/link";
import { SignInForm } from "@/components/forms/auth-forms";

export const metadata = { title: "Entrar" };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-[-0.03em]">Bem-vindo de volta</h1>
      <p className="mt-1.5 mb-8 text-sm text-muted">Entre para acessar sua empresa no VOLTA+.</p>
      <SignInForm next={next} />
      <p className="mt-6 text-center text-sm text-muted">
        Ainda não tem conta? <Link href="/cadastro" className="font-medium text-foreground hover:underline">Criar conta</Link>
      </p>
      <p className="mt-2 text-center text-xs text-muted">
        É consumidor? <Link href="/carteira" className="underline">Acesse sua carteira de benefícios</Link>
      </p>
    </>
  );
}
