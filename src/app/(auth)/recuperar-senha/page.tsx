import Link from "next/link";
import { ResetRequestForm } from "@/components/forms/auth-forms";

export const metadata = { title: "Recuperar senha" };

export default function Page() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-[-0.03em]">Recuperar senha</h1>
      <p className="mt-1.5 mb-8 text-sm text-muted">Enviaremos um link seguro para você criar uma nova senha.</p>
      <ResetRequestForm />
      <p className="mt-6 text-center text-sm"><Link href="/entrar" className="text-muted hover:text-foreground">← Voltar para o login</Link></p>
    </>
  );
}
