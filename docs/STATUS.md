# Status — 02/12/2026

Legenda: ✅ funcional (interface + validação + regra de negócio + banco + permissões + feedback + testes) · ⚙️ estrutura pronta, depende de credencial · ⏳ depende de ação sua

## Checklist de entrega
| Item | Situação | Observação |
|---|---|---|
| Landing page preservada | ✅ | `/`, `/planos`, `/sobre`, `/contato`, termos e privacidade |
| Cadastro / login / recuperação de senha | ✅ | Supabase Auth; confirmação de e-mail pelo Supabase |
| Onboarding | ✅ | nome, telefone, produto, plano, CNPJ validado, segmento; entrada em empresa existente via convite |
| Multi-tenancy e permissões | ✅ | RLS em todas as tabelas privadas, 10 papéis, 37 permissões, várias empresas por usuário |
| Business: dashboard, CRM, fidelidade, cashback, cupons, campanhas, indicações | ✅ | ledgers imutáveis, operações idempotentes, QR/cartão digital, estornos |
| Compras e cotações | ✅ | fornecedores, cotação por link público para o fornecedor, comparação lado a lado, economia, pedidos de compra, histórico e alertas de preço, garantias, solicitações |
| Supply | ✅ | CRM B2B com inativos, catálogo, portal de pedidos por link, aprovação com limite comercial, representantes com carteira própria, metas, comissões, bonificações e crédito comercial |
| Industry | ✅ | parcerias aceitas pelo distribuidor, compartilhamento por escopo revogável, SKUs e mapeamento, sell-in por SKU/distribuidor/região, verbas com aprovação e saldo, prestação de contas pelo distribuidor, campanhas patrocinadas com resultado e ROI estimado |
| Rewards | ✅ | B2C (pontos, cashback, cupons), B2B (crédito comercial, metas) e Industry (verbas). Saldos nunca se misturam entre programas |
| Portal do consumidor | ✅ | carteira multiprograma, cartão + QR, pontos, cashback, cupons, resgates, extrato |
| Super Admin | ✅ | MRR/ARR/churn, inadimplentes, organizações, usuários, planos (preços e recursos por plano), pagamentos, suporte, contatos, logs, simulador |
| Assinaturas | ✅ modo de teste · ⚙️ cobrança real | trial, upgrade/downgrade com checagem de limites, anual, cancelamento, renovação, inadimplência com bloqueio gradual |
| VOLTA+ AI | ⚙️ | chat, histórico e consultas seguras prontos; falta `ANTHROPIC_API_KEY` |
| Banco e segurança RLS | ✅ | 12 migrations, 99 testes SQL de isolamento e regras |
| Responsividade, dark/light | ✅ | |
| Testes | ✅ | 99 SQL + 11 unitários + typecheck + lint + build |
| Documentação | ✅ | este arquivo, ARQUITETURA, INTEGRACOES, README |

## ⏳ O que depende de você
1. **Criar o projeto Supabase** e aplicar `supabase/migrations` + `supabase/seed.sql` (a criação automática foi bloqueada nesta sessão).
2. **Repositório GitHub** — enviar o código (o token desta sessão era inválido).
3. **Teste ponta a ponta com login real** — as telas autenticadas foram tipadas e construídas contra o schema testado, mas ainda não foram clicadas com um Supabase real. É a primeira tarefa após o passo 1.
4. Credenciais opcionais: Asaas/Mercado Pago, Anthropic, Resend, WhatsApp (ver `.env.example`).
5. Revisão jurídica de Termos e Privacidade.

## Limitações conhecidas (honestas)
- Sell-out (venda do varejo ao consumidor) não existe: depende de dados que o VOLTA+ ainda não recebe.
- Upload de documentos usa Supabase Storage (bucket `documents` criado pela migration); a prestação de contas aceita descrição — anexar arquivo pela interface é o próximo passo.
- Padronização de nomes de produtos em cotações é determinística (acentos/espaços); a sugestão de equivalências por IA entra com a chave de IA.
- Disparo de campanhas por WhatsApp/e-mail aguarda integração.
