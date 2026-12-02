import Link from "next/link";
import { ArrowRight, Check, Factory, Lock, ScrollText, ShieldCheck, Sparkles, Store, Truck, Users } from "lucide-react";
import { Badge, Button } from "@/components/ui/primitives";
import { LogoMark } from "@/components/brand/logo";

export default function Landing() {
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="mx-auto grid max-w-6xl items-center gap-14 px-6 pb-20 pt-16 lg:grid-cols-[1.3fr_1fr] lg:pt-24">
          <div className="animate-rise">
            <Badge tone="lime" className="px-2 py-1 text-[12px]">Business Growth & Commerce Ecosystem</Badge>
            <h1 className="mt-6 text-[38px] font-semibold leading-[1.04] tracking-[-0.045em] sm:text-[52px] xl:text-[56px]">
              Quem compra economiza.<br />
              Quem vende <span className="relative whitespace-nowrap">fideliza<svg className="absolute -bottom-1 left-0 h-3 w-full" viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden><path d="M2 9 Q 100 1 198 7" stroke="#9fdc5b" strokeWidth="4" fill="none" strokeLinecap="round" /></svg></span>.<br />
              Quem fabrica cresce.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
              O VOLTA+ conecta lojas, distribuidores e indústrias num só ecossistema de relacionamento, recompensas e inteligência comercial — para o cliente voltar, o pedido repetir e a campanha dar retorno.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg"><Link href="/cadastro">Começar teste grátis <ArrowRight /></Link></Button>
              <Button asChild size="lg" variant="outline"><Link href="/planos">Ver planos</Link></Button>
            </div>
            <p className="mt-4 text-sm text-muted">14 dias grátis · sem cartão · cancele quando quiser</p>
          </div>

          {/* Composição de produto (HTML real, não imagem) */}
          <div className="relative mx-auto w-full max-w-md animate-rise [animation-delay:120ms]">
            <div className="absolute -inset-10 -z-10 rounded-[48px] bg-[radial-gradient(closest-side,rgba(197,250,138,.55),transparent)] dark:bg-[radial-gradient(closest-side,rgba(197,250,138,.12),transparent)]" />
            <div className="rounded-3xl bg-forest p-5 text-offwhite shadow-2xl">
              <div className="flex items-start justify-between">
                <div><LogoMark variant="inverse" className="size-8" /><p className="mt-5 text-xs uppercase tracking-widest text-offwhite/60">Clube Café Aurora</p><p className="mt-1 text-lg font-semibold">Mariana Lopes</p></div>
                <div className="text-right"><p className="text-xs text-offwhite/60">pontos</p><p className="text-3xl font-semibold tabular text-lime">1.240</p></div>
              </div>
              <div className="mt-5 h-1.5 rounded-full bg-white/10"><div className="h-1.5 w-[82%] rounded-full bg-lime" /></div>
              <p className="mt-2 text-xs text-offwhite/60">Faltam 260 pontos para o próximo café especial</p>
            </div>
            <div className="-mt-4 ml-8 mr-[-12px] rounded-2xl border bg-surface p-4 shadow-xl">
              <div className="flex items-center justify-between text-xs text-muted"><span>Taxa de recompra · 30 dias</span><Badge tone="success">+6,2 p.p.</Badge></div>
              <p className="mt-1 text-2xl font-semibold tracking-tight tabular">38,4%</p>
              <div className="mt-3 flex h-12 items-end gap-1">{[30, 42, 38, 51, 47, 60, 58, 66, 72, 69, 80, 88].map((h, i) => <span key={i} className="flex-1 rounded-sm bg-[#9fdc5b]/70" style={{ height: `${h}%` }} />)}</div>
            </div>
            <div className="-mt-3 mr-10 rounded-2xl border bg-surface p-3.5 shadow-lg">
              <div className="flex items-center gap-3 text-sm"><span className="grid size-8 place-items-center rounded-lg bg-lime/60 dark:bg-lime/15"><Sparkles className="size-4" /></span>
                <span className="flex-1"><b>+48 pontos</b> · compra de R$ 48,00</span><span className="text-xs text-muted">agora</span></div>
            </div>
          </div>
        </div>
      </section>

      {/* Produtos */}
      <section id="produtos" className="border-t bg-surface/60">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <p className="text-sm font-medium text-muted">Uma infraestrutura, três produtos</p>
          <h2 className="mt-2 max-w-2xl text-3xl font-semibold tracking-[-0.03em]">Cada elo da cadeia com a ferramenta certa — conectados só quando as empresas autorizam.</h2>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {[
              { icon: Store, name: "Business", who: "Lojas, cafés, barbearias e serviços", status: "Disponível", tone: "success" as const,
                items: ["CRM com segmentos automáticos", "Pontos, recompensas e QR Code", "Cashback e cupons", "Indique e ganhe com antifraude", "Campanhas de recompra e aniversário"] },
              { icon: Truck, name: "Supply", who: "Distribuidores e atacadistas", status: "Em desenvolvimento", tone: "outline" as const,
                items: ["CRM B2B e carteira de clientes", "Catálogo digital por link", "Portal de pedidos", "Representantes e comissões", "Bonificações B2B"] },
              { icon: Factory, name: "Industry", who: "Fabricantes e indústrias", status: "Em desenvolvimento", tone: "outline" as const,
                items: ["Gestão de distribuidores", "Trade marketing e verbas", "Campanhas patrocinadas", "Sell-in e resultados por SKU", "Dados compartilhados só com autorização"] },
            ].map((p) => (
              <div key={p.name} className="flex flex-col rounded-2xl border bg-surface p-6 shadow-card">
                <div className="flex items-center justify-between"><span className="grid size-10 place-items-center rounded-xl bg-forest text-lime"><p.icon className="size-5" /></span><Badge tone={p.tone}>{p.status}</Badge></div>
                <p className="mt-5 text-lg font-semibold">VOLTA+ {p.name}</p>
                <p className="text-sm text-muted">{p.who}</p>
                <ul className="mt-5 grid gap-2 text-sm">{p.items.map((i) => <li key={i} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-[#5e9e2a]" />{i}</li>)}</ul>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-muted">Supply e Industry já têm conta, equipe, permissões e assinatura funcionando; os módulos comerciais estão sendo construídos.</p>
        </div>
      </section>

      {/* Rewards */}
      <section className="mx-auto max-w-6xl px-6 py-20">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <p className="text-sm font-medium text-muted">VOLTA+ Rewards</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">Um motor de recompensas. Cada programa com regras, saldo e dono próprios.</h2>
            <p className="mt-4 text-muted">O consumidor usa uma única carteira para todos os programas. Cada empresa vê só quem participa do programa dela, com consentimento registrado. Sem moeda universal e sem transferência de pontos entre empresas.</p>
          </div>
          <div className="grid gap-3">
            {[["B2C", "Empresa recompensa o consumidor", "Disponível"], ["B2B", "Distribuidor recompensa o estabelecimento", "Em breve"], ["Industry", "Fabricante patrocina benefícios na cadeia", "Em breve"]].map(([k, t, s]) => (
              <div key={k} className="flex items-center gap-4 rounded-2xl border bg-surface p-4">
                <span className="w-20 shrink-0 font-mono text-sm font-semibold">{k}</span><span className="flex-1 text-sm">{t}</span><Badge tone={s === "Disponível" ? "success" : "outline"}>{s}</Badge>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Segurança */}
      <section className="bg-forest text-offwhite">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <h2 className="max-w-2xl text-3xl font-semibold tracking-[-0.03em]">Feito para operação real — não para demonstração.</h2>
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              [Lock, "Isolamento entre empresas", "Regras de acesso no próprio banco de dados. Nenhuma empresa vê dados de outra."],
              [ScrollText, "Ledger imutável", "Pontos e cashback nunca são editados: cada movimento fica registrado com origem."],
              [ShieldCheck, "LGPD de verdade", "Consentimento registrado, exportação de dados e anonimização sob pedido."],
              [Users, "Permissões por função", "Dez perfis — do administrador ao consumidor — com acesso a dados financeiros restrito."],
            ].map(([Icon, t, d]) => {
              const I = Icon as typeof Lock;
              return <div key={t as string}><I className="size-5 text-lime" /><p className="mt-3 font-semibold">{t as string}</p><p className="mt-1 text-sm text-offwhite/65">{d as string}</p></div>;
            })}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-20 text-center">
        <h2 className="text-3xl font-semibold tracking-[-0.03em]">Faça o cliente voltar.</h2>
        <p className="mt-3 text-muted">Configure seu programa em minutos e lance a primeira compra hoje.</p>
        <div className="mt-8 flex justify-center gap-3">
          <Button asChild size="lg"><Link href="/cadastro">Começar grátis <ArrowRight /></Link></Button>
          <Button asChild size="lg" variant="outline"><Link href="/contato">Falar com a gente</Link></Button>
        </div>
      </section>
    </>
  );
}
