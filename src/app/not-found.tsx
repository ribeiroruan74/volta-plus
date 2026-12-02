import Link from "next/link";
import { LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/primitives";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <LogoMark className="mx-auto size-12" />
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">Página não encontrada</h1>
        <p className="mt-2 text-sm text-muted">O endereço não existe ou você não tem acesso a ele.</p>
        <Button asChild className="mt-6"><Link href="/">Voltar ao início</Link></Button>
      </div>
    </main>
  );
}
