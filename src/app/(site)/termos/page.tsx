export const metadata = { title: "Termos de uso" };
export default function Page() {
  return (
    <article className="mx-auto max-w-2xl px-6 py-16 text-[15px] leading-relaxed">
      <h1 className="text-3xl font-semibold tracking-tight">Termos de uso</h1>
      <p className="mt-2 rounded-lg bg-warning/10 p-3 text-sm text-warning">Minuta inicial — precisa ser revisada por um advogado antes do lançamento comercial.</p>
      <div className="mt-6 grid gap-4 text-foreground/85">
        <p><b>1. O serviço.</b> O VOLTA+ é uma plataforma de software por assinatura para gestão de relacionamento, recompensas, compras e campanhas. Não é instituição financeira, ERP nem emissor de documentos fiscais.</p>
        <p><b>2. Pontos e cashback.</b> São benefícios promocionais oferecidos por cada empresa participante, sob regras definidas por ela. Não têm valor monetário, não são transferíveis entre empresas e não podem ser sacados.</p>
        <p><b>3. Responsabilidades.</b> Cada empresa é responsável pelos dados que cadastra, pela base legal para tratá-los e pelas regras dos seus programas.</p>
        <p><b>4. Assinatura.</b> Cobrança mensal ou anual, com período de teste. O cancelamento vale ao fim do período pago. Inadimplência pode limitar e depois bloquear o acesso.</p>
        <p><b>5. Dados.</b> O tratamento de dados pessoais segue a Política de Privacidade.</p>
      </div>
    </article>
  );
}
