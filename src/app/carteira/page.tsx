import { redirect } from "next/navigation";
import { getUser } from "@/lib/org-context";
import { SignInForm, SignUpForm } from "@/components/forms/auth-forms";
import { isSupabaseConfigured } from "@/lib/env";

export default async function Page({ searchParams }: { searchParams: Promise<{ modo?: string; next?: string }> }) {
  const { modo, next } = await searchParams;
  if (isSupabaseConfigured && (await getUser())) redirect(next ?? "/carteira/inicio");
  const signup = modo === "cadastro";
  return (
    <div className="pt-6 animate-rise">
      <div className="rounded-3xl bg-forest p-6 text-offwhite">
        <p className="text-[26px] font-semibold leading-tight tracking-[-0.03em]">Todos os seus pontos, <span className="text-lime">num só lugar.</span></p>
        <p className="mt-2 text-sm text-offwhite/70">Participe dos programas das lojas que você frequenta com uma única conta. Você decide o que compartilhar.</p>
      </div>
      <div className="mt-8">
        <h1 className="mb-6 text-xl font-semibold tracking-tight">{signup ? "Criar minha carteira" : "Entrar na carteira"}</h1>
        {signup ? <SignUpForm kind="consumer" /> : <SignInForm next={next ?? "/carteira/inicio"} />}
        <p className="mt-6 text-center text-sm text-muted">
          {signup ? <>Já tem conta? <a className="font-medium text-foreground underline" href="/carteira">Entrar</a></>
            : <>Primeira vez? <a className="font-medium text-foreground underline" href={`/carteira?modo=cadastro${next ? `&next=${next}` : ""}`}>Criar carteira</a></>}
        </p>
      </div>
    </div>
  );
}
