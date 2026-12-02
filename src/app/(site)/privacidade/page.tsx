export const metadata = { title: "Privacidade" };
export default function Page() {
  return (
    <article className="mx-auto max-w-2xl px-6 py-16 text-[15px] leading-relaxed">
      <h1 className="text-3xl font-semibold tracking-tight">Política de privacidade (LGPD)</h1>
      <p className="mt-2 rounded-lg bg-warning/10 p-3 text-sm text-warning">Minuta inicial — precisa ser revisada por um advogado e completada com os dados do controlador e do encarregado (DPO).</p>
      <div className="mt-6 grid gap-4 text-foreground/85">
        <p><b>Papéis.</b> Para os dados dos clientes de cada empresa, a empresa é a controladora e o VOLTA+ é operador. Para os dados de conta dos usuários, o VOLTA+ é controlador.</p>
        <p><b>Isolamento.</b> Cada empresa vê apenas os dados de quem participa do programa dela. A equipe VOLTA+ só acessa dados de uma empresa com autorização expressa do administrador, por tempo limitado e com registro em auditoria.</p>
        <p><b>Consentimento.</b> O consentimento para comunicações de marketing é registrado com data e pode ser revogado a qualquer momento.</p>
        <p><b>Seus direitos.</b> Você pode baixar seus dados e pedir a exclusão da conta em “Minha conta”. Empresas podem anonimizar clientes mediante solicitação do titular.</p>
        <p><b>Retenção.</b> Registros de transações e auditoria podem ser mantidos de forma anônima para cumprimento de obrigações legais.</p>
      </div>
    </article>
  );
}
