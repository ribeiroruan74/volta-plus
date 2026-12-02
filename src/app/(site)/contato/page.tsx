import { ContactForm } from "./contact-form";

export const metadata = { title: "Contato" };

export default function Page() {
  return (
    <div className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="text-4xl font-semibold tracking-[-0.04em]">Fale com a gente</h1>
      <p className="mt-3 mb-10 text-muted">Dúvidas, parcerias com distribuidores e indústrias, ou o plano Enterprise.</p>
      <ContactForm />
    </div>
  );
}
