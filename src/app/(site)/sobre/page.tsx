export const metadata = { title: "Sobre" };

export default function Page() {
  return (
    <article className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="text-4xl font-semibold tracking-[-0.04em]">Sobre o VOLTA+</h1>
      <div className="mt-8 grid gap-5 text-[17px] leading-relaxed text-foreground/85">
        <p>Pequenos negócios perdem clientes sem perceber. Distribuidores não sabem quais estabelecimentos estão comprando menos. Indústrias investem em campanhas sem saber o que, de fato, deu resultado.</p>
        <p>O VOLTA+ nasce para conectar essas pontas com uma única infraestrutura: relacionamento, recompensas, compras e inteligência comercial — com cada empresa dona dos próprios dados e compartilhando apenas o que autorizar.</p>
        <p>O nome é a ideia: fazer o cliente <b>voltar</b>, o pedido <b>repetir</b> e o investimento <b>retornar</b>. O “+” é o que se ganha a cada volta.</p>
        <p className="text-muted">Nossos princípios: nada de funcionalidade de fachada, segurança por padrão, LGPD levada a sério e métricas que separam correlação de causalidade.</p>
      </div>
    </article>
  );
}
