import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/primitives";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-transparent bg-background/80 backdrop-blur-md supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:gap-8 sm:px-6">
        <Link href="/"><Logo /></Link>
        <nav className="hidden items-center gap-6 text-sm text-muted md:flex">
          <Link href="/#produtos" className="hover:text-foreground">Produtos</Link>
          <Link href="/planos" className="hover:text-foreground">Planos</Link>
          <Link href="/sobre" className="hover:text-foreground">Sobre</Link>
          <Link href="/contato" className="hover:text-foreground">Contato</Link>
        </nav>
        <div className="flex-1" />
        <Link href="/carteira" className="hidden text-sm text-muted hover:text-foreground sm:block">Sou consumidor</Link>
        <Button asChild variant="ghost" size="sm"><Link href="/entrar">Entrar</Link></Button>
        <Button asChild size="sm"><Link href="/cadastro">Começar grátis</Link></Button>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto grid max-w-6xl gap-8 px-6 py-12 sm:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-3 max-w-xs text-sm text-muted">Quem compra economiza. Quem vende fideliza. Quem fabrica cresce.</p>
        </div>
        {[
          ["Produto", [["Business", "/#produtos"], ["Supply", "/#produtos"], ["Industry", "/#produtos"], ["Planos", "/planos"]]],
          ["Empresa", [["Sobre", "/sobre"], ["Contato", "/contato"], ["Status das integrações", "/configuracao"]]],
          ["Legal", [["Termos de uso", "/termos"], ["Privacidade (LGPD)", "/privacidade"]]],
        ].map(([title, links]) => (
          <div key={title as string}>
            <p className="text-sm font-semibold">{title as string}</p>
            <ul className="mt-3 grid gap-2 text-sm text-muted">{(links as string[][]).map(([l, h]) => <li key={l}><Link href={h} className="hover:text-foreground">{l}</Link></li>)}</ul>
          </div>
        ))}
      </div>
      <p className="mx-auto max-w-6xl px-6 pb-8 text-xs text-muted">© {new Date().getFullYear()} VOLTA+. Pontos e cashback são benefícios promocionais das empresas participantes, sem valor monetário transferível.</p>
    </footer>
  );
}
