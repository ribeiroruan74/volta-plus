import { UpdatePasswordForm } from "@/components/forms/auth-forms";

export const metadata = { title: "Nova senha" };

export default function Page() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-[-0.03em]">Defina uma nova senha</h1>
      <p className="mt-1.5 mb-8 text-sm text-muted">Por segurança, as outras sessões continuarão válidas até expirarem. Você pode encerrá-las em Conta.</p>
      <UpdatePasswordForm />
    </>
  );
}
