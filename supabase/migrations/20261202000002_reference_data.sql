-- VOLTA+ — dados de referência (não são dados de demonstração)

-- Funções internas não podem ser chamadas diretamente pelos clientes.
revoke execute on function public.log_audit(uuid, text, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.prevent_mutation() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.guard_profile_update() from public, anon, authenticated;

insert into public.roles (key, name, scope, description, sort_order) values
  ('super_admin',      'Super Admin VOLTA+',        'platform',     'Operação do SaaS. Não acessa dados privados de empresas sem autorização.', 1),
  ('org_admin',        'Administrador da empresa',  'organization', 'Acesso total à organização, membros e assinatura.', 2),
  ('manager',          'Gestor',                    'organization', 'Gestão comercial e operacional, sem cobrança.', 3),
  ('finance',          'Financeiro',                'organization', 'Assinatura, pagamentos, verbas e indicadores financeiros.', 4),
  ('buyer',            'Comprador',                 'organization', 'Cotações, fornecedores, solicitações e pedidos de compra.', 5),
  ('seller',           'Vendedor',                  'organization', 'Clientes, pontos, resgates e pedidos.', 6),
  ('employee',         'Funcionário',               'organization', 'Operação de balcão: lançar compras e validar resgates.', 7),
  ('sales_rep',        'Representante comercial',   'organization', 'Carteira própria, catálogo e pedidos.', 8),
  ('supplier_partner', 'Fornecedor parceiro',       'organization', 'Acesso restrito a catálogo e pedidos compartilhados.', 9),
  ('consumer',         'Consumidor',                'consumer',     'Portal do consumidor: carteira de benefícios.', 10);

insert into public.permissions (key, description, is_financial) values
  ('org.view',            'Ver dados da organização', false),
  ('org.manage',          'Editar dados e configurações da organização', false),
  ('members.view',        'Ver membros', false),
  ('members.manage',      'Convidar e gerenciar membros', false),
  ('billing.view',        'Ver assinatura e pagamentos', true),
  ('billing.manage',      'Alterar plano e cobrança', true),
  ('financial.view',      'Ver faturamento e indicadores financeiros', true),
  ('audit.view',          'Ver logs de auditoria', false),
  ('customers.view',      'Ver clientes', false),
  ('customers.manage',    'Cadastrar e editar clientes', false),
  ('customers.export',    'Exportar clientes (CSV)', false),
  ('rewards.view',        'Ver programas de recompensa', false),
  ('rewards.manage',      'Configurar programas, regras e catálogo de recompensas', false),
  ('rewards.operate',     'Lançar compras, pontos e validar resgates', false),
  ('campaigns.view',      'Ver campanhas', false),
  ('campaigns.manage',    'Criar e editar campanhas e cupons', false),
  ('purchasing.view',     'Ver cotações e histórico de preços', false),
  ('purchasing.manage',   'Criar cotações e registrar compras', false),
  ('suppliers.manage',    'Gerenciar fornecedores', false),
  ('requests.view',       'Ver solicitações internas', false),
  ('requests.manage',     'Abrir e tratar solicitações', false),
  ('catalog.view',        'Ver catálogo', false),
  ('catalog.manage',      'Gerenciar catálogo e preços', false),
  ('orders.view',         'Ver pedidos', false),
  ('orders.create',       'Criar pedidos', false),
  ('orders.approve',      'Aprovar pedidos', false),
  ('reps.view',           'Ver representantes', false),
  ('reps.manage',         'Gerenciar representantes e metas', false),
  ('commissions.view',    'Ver comissões', true),
  ('distributors.view',   'Ver distribuidores', false),
  ('distributors.manage', 'Gerenciar distribuidores', false),
  ('trade.view',          'Ver trade marketing', false),
  ('trade.manage',        'Gerenciar verbas e campanhas de trade', false),
  ('budgets.approve',     'Aprovar verbas', true),
  ('reports.view',        'Ver relatórios', false),
  ('ai.use',              'Usar o assistente VOLTA+ AI', false),
  ('support.use',         'Abrir chamados de suporte', false);

-- Administrador: tudo
insert into public.role_permissions (role_key, permission_key) select 'org_admin', key from public.permissions;

insert into public.role_permissions (role_key, permission_key)
select r, p from (values
  ('manager', array['org.view','members.view','audit.view','customers.view','customers.manage','customers.export','rewards.view','rewards.manage','rewards.operate','campaigns.view','campaigns.manage','purchasing.view','purchasing.manage','suppliers.manage','requests.view','requests.manage','catalog.view','catalog.manage','orders.view','orders.create','orders.approve','reps.view','reps.manage','distributors.view','distributors.manage','trade.view','trade.manage','reports.view','ai.use','support.use']),
  ('finance', array['org.view','members.view','billing.view','billing.manage','financial.view','commissions.view','budgets.approve','audit.view','customers.view','rewards.view','campaigns.view','purchasing.view','orders.view','trade.view','distributors.view','reports.view','ai.use','support.use']),
  ('buyer', array['org.view','purchasing.view','purchasing.manage','suppliers.manage','requests.view','requests.manage','catalog.view','orders.view','orders.create','ai.use','support.use']),
  ('seller', array['org.view','customers.view','customers.manage','rewards.view','rewards.operate','campaigns.view','catalog.view','orders.view','orders.create','ai.use','support.use']),
  ('employee', array['org.view','customers.view','rewards.operate','requests.view','requests.manage','support.use']),
  ('sales_rep', array['org.view','customers.view','catalog.view','orders.view','orders.create','reps.view','campaigns.view']),
  ('supplier_partner', array['org.view','catalog.view','orders.view'])
) as m(r, ps), unnest(ps) as p;

-- Planos (preços em centavos — hipóteses comerciais editáveis no Super Admin).
-- Anual = 10x o mensal (2 meses de desconto).
insert into public.plans (product, code, name, description, price_monthly_cents, price_yearly_cents, is_custom_pricing, trial_days, sort_order) values
  ('business', 'start',      'Start',      'Fidelidade e CRM essencial para começar.',              1990,   19900, false, 14, 1),
  ('business', 'pro',        'Pro',        'Cashback, indicações e inteligência de compras.',        3990,   39900, false, 14, 2),
  ('business', 'premium',    'Premium',    'Tudo do Pro, com IA e limites ampliados.',               7990,   79900, false, 14, 3),
  ('supply',   'start',      'Start',      'CRM B2B, catálogo digital e portal de pedidos.',          9990,   99900, false, 14, 1),
  ('supply',   'pro',        'Pro',        'Representantes, bonificações B2B e campanhas.',          24990,  249900, false, 14, 2),
  ('supply',   'premium',    'Premium',    'Tudo do Pro, com IA e limites ampliados.',               49990,  499900, false, 14, 3),
  ('industry', 'start',      'Start',      'Gestão de distribuidores e trade marketing.',            49900,  499000, false, 14, 1),
  ('industry', 'pro',        'Pro',        'Campanhas patrocinadas, indicadores e IA.',             149900, 1499000, false, 14, 2),
  ('industry', 'enterprise', 'Enterprise', 'Volume, SLA e condições sob contrato. A partir de.',    299900, 2999000, true,  30, 3);

-- Recursos por plano
with f(product, code, feature_key, limit_value) as (values
  -- Business
  ('business','start','module.crm',null), ('business','start','module.loyalty',null), ('business','start','module.campaigns',null),
  ('business','start','limit.customers',500), ('business','start','limit.members',2), ('business','start','limit.campaigns_active',1),
  ('business','pro','module.crm',null), ('business','pro','module.loyalty',null), ('business','pro','module.campaigns',null),
  ('business','pro','module.cashback',null), ('business','pro','module.referrals',null), ('business','pro','module.purchasing',null),
  ('business','pro','module.requests',null), ('business','pro','module.reports',null),
  ('business','pro','limit.customers',3000), ('business','pro','limit.members',5), ('business','pro','limit.campaigns_active',5),
  ('business','premium','module.crm',null), ('business','premium','module.loyalty',null), ('business','premium','module.campaigns',null),
  ('business','premium','module.cashback',null), ('business','premium','module.referrals',null), ('business','premium','module.purchasing',null),
  ('business','premium','module.requests',null), ('business','premium','module.reports',null), ('business','premium','module.ai',null),
  ('business','premium','limit.customers',null), ('business','premium','limit.members',15), ('business','premium','limit.campaigns_active',null),
  -- Supply
  ('supply','start','module.b2b_crm',null), ('supply','start','module.catalog',null), ('supply','start','module.orders',null),
  ('supply','start','limit.customers',200), ('supply','start','limit.members',3),
  ('supply','pro','module.b2b_crm',null), ('supply','pro','module.catalog',null), ('supply','pro','module.orders',null),
  ('supply','pro','module.reps',null), ('supply','pro','module.b2b_rewards',null), ('supply','pro','module.campaigns',null), ('supply','pro','module.reports',null),
  ('supply','pro','limit.customers',1000), ('supply','pro','limit.members',10),
  ('supply','premium','module.b2b_crm',null), ('supply','premium','module.catalog',null), ('supply','premium','module.orders',null),
  ('supply','premium','module.reps',null), ('supply','premium','module.b2b_rewards',null), ('supply','premium','module.campaigns',null),
  ('supply','premium','module.reports',null), ('supply','premium','module.ai',null),
  ('supply','premium','limit.customers',null), ('supply','premium','limit.members',30),
  -- Industry
  ('industry','start','module.distributors',null), ('industry','start','module.trade',null), ('industry','start','module.reports',null),
  ('industry','start','limit.distributors',10), ('industry','start','limit.members',5),
  ('industry','pro','module.distributors',null), ('industry','pro','module.trade',null), ('industry','pro','module.reports',null),
  ('industry','pro','module.sponsored',null), ('industry','pro','module.campaigns',null), ('industry','pro','module.ai',null),
  ('industry','pro','limit.distributors',50), ('industry','pro','limit.members',20),
  ('industry','enterprise','module.distributors',null), ('industry','enterprise','module.trade',null), ('industry','enterprise','module.reports',null),
  ('industry','enterprise','module.sponsored',null), ('industry','enterprise','module.campaigns',null), ('industry','enterprise','module.ai',null),
  ('industry','enterprise','limit.distributors',null), ('industry','enterprise','limit.members',null)
)
insert into public.plan_features (plan_id, feature_key, limit_value)
select p.id, f.feature_key, f.limit_value
from f join public.plans p on p.product::text = f.product and p.code = f.code;
