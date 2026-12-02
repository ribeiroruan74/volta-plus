# Integrações

Regra: sem credencial, a integração fica **desligada e sinalizada** (página `/configuracao`). Nada é simulado como se funcionasse.

| Integração | Estado | Próximo passo |
|---|---|---|
| Pagamentos (Asaas / Mercado Pago) | Modo de teste: `change_plan`, `cancel_subscription`, `run_billing_cycle`, tabela `payments` com `is_test` e `idempotency_key` | Edge Function `billing-checkout` cria cliente/assinatura no gateway; Edge Function `billing-webhook` valida o token e atualiza `subscriptions`/`payments` (idempotente por `provider_payment_id`) |
| E-mail (Resend) | Convites exibem link para envio manual; e-mails de auth usam o SMTP padrão do Supabase | Configurar SMTP próprio no Supabase e enviar convites pela Edge Function |
| WhatsApp Business | Campanhas mostram aviso de envio pendente; público estimado já respeita consentimento LGPD | Fila de disparos só para clientes com `marketing_consent` |
| IA (Anthropic) | Não iniciado | Rota de servidor com chave secreta; ferramentas de consulta limitadas às RPCs com RLS do usuário |
| ERP / PDV / fiscal | Fora do escopo do VOLTA+ (não é ERP) | API pública com chave por organização para lançar vendas via `register_sale` |
