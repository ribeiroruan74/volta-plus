/**
 * Variáveis de ambiente. Somente chaves públicas (anon/publishable) chegam ao navegador.
 * Chaves secretas (service role, pagamentos, IA) ficam apenas no servidor — ver .env.example.
 */
export const env = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
};

export const isSupabaseConfigured = Boolean(env.supabaseUrl && env.supabaseAnonKey);

/** Integrações: só são "ativas" quando a credencial existe no servidor. */
export function integrationStatus() {
  return {
    payments: process.env.ASAAS_API_KEY ? "asaas" : process.env.MERCADOPAGO_ACCESS_TOKEN ? "mercadopago" : null,
    ai: process.env.ANTHROPIC_API_KEY ? "anthropic" : null,
    email: process.env.RESEND_API_KEY ? "resend" : null,
    whatsapp: process.env.WHATSAPP_TOKEN ? "whatsapp" : null,
  } as const;
}
