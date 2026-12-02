import Link from "next/link";
import { CheckCircle2, CircleDashed } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Card } from "@/components/ui/primitives";
import { isSupabaseConfigured, integrationStatus } from "@/lib/env";

export const metadata = { title: "Configuração" };

export default function Page() {
  const i = integrationStatus();
  const rows = [
    { name: "Banco de dados e autenticação (Supabase)", ok: isSupabaseConfigured, env: "NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY" },
    { name: "Pagamentos (Asaas ou Mercado Pago)", ok: Boolean(i.payments), env: "ASAAS_API_KEY ou MERCADOPAGO_ACCESS_TOKEN" },
    { name: "Assistente de IA", ok: Boolean(i.ai), env: "ANTHROPIC_API_KEY" },
    { name: "E-mail transacional", ok: Boolean(i.email), env: "RESEND_API_KEY" },
    { name: "WhatsApp Business API", ok: Boolean(i.whatsapp), env: "WHATSAPP_TOKEN" },
  ];
  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <Link href="/"><Logo /></Link>
      <h1 className="mt-10 text-2xl font-semibold tracking-[-0.03em]">Status das integrações</h1>
      <p className="mt-2 text-sm text-muted">
        Integrações sem credencial ficam desativadas — nada é simulado como se estivesse funcionando.
        Configure as variáveis no servidor (Vercel → Settings → Environment Variables) conforme o <code>.env.example</code>.
      </p>
      <Card className="mt-8 divide-y">
        {rows.map((r) => (
          <div key={r.name} className="flex items-start gap-3 p-4">
            {r.ok ? <CheckCircle2 className="mt-0.5 size-5 text-success" /> : <CircleDashed className="mt-0.5 size-5 text-muted" />}
            <div>
              <p className="text-sm font-medium">{r.name}</p>
              <p className="text-xs text-muted">{r.ok ? "Configurado" : <>Pendente — <code>{r.env}</code></>}</p>
            </div>
          </div>
        ))}
      </Card>
    </main>
  );
}
