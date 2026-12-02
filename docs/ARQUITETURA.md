# Arquitetura

## Princípios
- **Uma plataforma, módulos por plano.** `organizations.product` define o produto; `plan_features` libera módulos e limites; `role_permissions` define o que cada papel faz. A navegação (`src/lib/navigation.ts`) filtra por produto + recurso + permissão. Módulos ainda não construídos aparecem como "em breve" e não são clicáveis.
- **Segurança no banco, não só na interface.** Toda tabela privada tem RLS. Escritas sensíveis passam por funções `SECURITY DEFINER` que verificam `can_write(org, permissão)` — permissão do papel **e** assinatura com acesso pleno. O frontend usa apenas a chave pública; não há service role no app.
- **Nada de saldo editável.** Pontos (`reward_transactions`) e cashback (`cashback_transactions`) são ledgers append-only com trigger que bloqueia UPDATE/DELETE até para o dono do banco. Saldo = soma do ledger (`customer_balances`). Estornos geram transações inversas, com índice único que impede estorno duplicado.
- **Idempotência.** `register_sale` e `request_redemption` exigem chave de idempotência única por organização; repetir a requisição devolve o resultado original. Códigos de resgate são de uso único (`SELECT … FOR UPDATE`).

## Multi-tenancy
- `organization_members (organization_id, user_id, role_key, status)` — um usuário pode estar em várias organizações, com papéis diferentes.
- Funções de autorização: `is_org_member`, `has_permission`, `can_write`, `org_access_level`, `org_has_feature`, `org_feature_limit`.
- **Super Admin** (`user_profiles.is_platform_admin`) vê métricas e cadastro das organizações, **não** os dados internos delas. Só os define o banco (trigger impede autopromoção).
- **Suporte assistido:** o admin da empresa autoriza a partir de um chamado, por até 72h. O acesso é somente leitura, sem dados financeiros, e todo log marca `via_support_access`.
- **Consumidor:** `consumer_accounts` é a identidade única; `customers.consumer_account_id` liga a conta a cada programa, sempre com consentimento (`join_program`). Cada empresa vê apenas seus clientes.

## Assinaturas
`trialing → active → past_due → suspended / canceled`. Bloqueio gradual em `org_access_level`: pendente até 7 dias = acesso pleno; 7–21 dias = somente leitura; depois = bloqueado. Sem gateway configurado, `change_plan` opera em **modo de teste** e marca pagamentos com `is_test = true`.

## Pastas
```
src/app/(site)       páginas públicas            src/app/app/[org]   área da empresa
src/app/(auth)       login, cadastro, senha      src/app/admin       Super Admin
src/app/carteira     portal do consumidor        src/lib             contexto, env, utilitários
supabase/migrations  schema versionado           supabase/tests      testes SQL de segurança
```

## Supply e Industry
- **Carteira do representante:** `can_see_account()` restringe contas, pedidos e créditos ao representante vinculado quando o papel é `sales_rep`.
- **Preço sempre no servidor:** `create_order` ignora preços enviados pelo cliente e aplica o desconto comercial da conta. Aprovação verifica o limite comercial (com exceção explícita e auditada).
- **Indústria ↔ distribuidor:** a indústria nunca lê tabelas do distribuidor. O distribuidor aceita a parceria e libera escopos (`sku_sales`, `region_sales`, `campaign_results`, `account_count`) em `data_sharing_grants`; as funções de relatório (`industry_sell_in`, `sponsored_campaign_result`) devolvem só agregados e checam os escopos a cada chamada. Revogar corta o acesso na hora.
- **Resultados de campanha:** comparação com o período anterior de mesma duração, apresentada como correlação; ROI calculado sobre faturamento e marcado como estimativa.

## Links públicos
Cotação para fornecedor (`/cotacao/[token]`) e portal de pedidos (`/pedido/[token]`) usam tokens aleatórios de 192 bits; só o hash SHA-256 fica no banco, e gerar um novo link invalida o anterior.

## VOLTA+ AI
`/api/ai/chat` chama a API da Anthropic no servidor. As ferramentas são funções SQL somente-leitura executadas com a sessão do usuário (RLS integral). Cada resposta registra quais consultas foram usadas.
