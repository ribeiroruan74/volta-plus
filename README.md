# VOLTA+

> Quem compra economiza. Quem vende fideliza. Quem fabrica cresce.

Ecossistema SaaS multiempresa de relacionamento, recompensas, compras e inteligência comercial — uma única infraestrutura com três produtos (**Business**, **Supply**, **Industry**) e o módulo transversal **Rewards**.

**Stack:** Next.js 15 (App Router) · TypeScript · Tailwind CSS 4 · componentes no padrão shadcn/ui (Radix) · Lucide · Recharts · React Hook Form/Zod · Supabase (Postgres, Auth, RLS) · Vercel.

## Como rodar

```bash
npm install
cp .env.example .env.local        # preencha NEXT_PUBLIC_SUPABASE_URL e ANON_KEY
npm run dev
```

### Banco de dados (Supabase)

1. Crie o projeto no Supabase (região `sa-east-1`).
2. Aplique as migrations em ordem — `supabase db push` (CLI) ou cole cada arquivo de `supabase/migrations/` no SQL Editor.
3. (Opcional) Dados de demonstração: rode `supabase/seed.sql` no SQL Editor.
4. Cadastre-se no app e, no SQL Editor:
   ```sql
   update public.user_profiles set is_platform_admin = true where id = (select id from auth.users where email = 'voce@email.com');
   select public.attach_demo_user('voce@email.com');   -- acessa as 6 empresas demo
   ```
5. Em **Authentication → URL Configuration**, adicione `https://SEU-DOMINIO/auth/callback` às Redirect URLs.
6. Agende (Supabase Cron / pg_cron) as rotinas diárias: `select public.run_billing_cycle(); select public.expire_balances(); select public.close_ended_campaigns();`

## Testes

| Comando | O que cobre |
|---|---|
| `npm run test` | 11 unitários: simulador, CNPJ, moeda, navegação por produto/plano/permissão |
| `npm run test:db` | 99 testes SQL: isolamento entre empresas, ledgers imutáveis, idempotência, cotações por link, carteira de representantes, limite comercial, bonificações, compartilhamento indústria↔distribuidor, verbas, LGPD e assinaturas. Requer Postgres local. |
| `npm run typecheck` / `npm run build` | Tipos e build de produção |

## Documentação

- [docs/ARQUITETURA.md](docs/ARQUITETURA.md) — decisões técnicas, multi-tenancy, segurança
- [docs/STATUS.md](docs/STATUS.md) — o que está pronto, o que falta, o que depende de credenciais
- [docs/INTEGRACOES.md](docs/INTEGRACOES.md) — pagamentos, e-mail, WhatsApp, IA
