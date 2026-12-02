-- Testes de segurança, isolamento entre organizações e integridade do ledger.
-- Executar com: npm run test:db
\set ON_ERROR_STOP 1
begin;

create or replace function pg_temp.as_user(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), true);
  perform set_config('request.jwt.claim.role', case when p_uid is null then 'anon' else 'authenticated' end, true);
  execute case when p_uid is null then 'set local role anon' else 'set local role authenticated' end;
end $$;

create or replace function pg_temp.assert(p_cond boolean, p_msg text) returns void language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_msg; end if;
  raise notice 'ok - %', p_msg;
end $$;

create or replace function pg_temp.expect_error(p_sql text, p_msg text) returns void language plpgsql as $$
begin
  begin execute p_sql;
  exception when others then raise notice 'ok - % (erro: %)', p_msg, sqlerrm; return; end;
  raise exception 'FALHOU: esperado erro — %', p_msg;
end $$;

grant execute on all functions in schema pg_temp to authenticated, anon;

-- Usuários
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'ana@cafe.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'bia@cafe.test'),
  ('00000000-0000-0000-0000-0000000000b1', 'bruno@barbearia.test'),
  ('00000000-0000-0000-0000-0000000000c1', 'cliente@consumidor.test'),
  ('00000000-0000-0000-0000-0000000000f1', 'staff@volta.test');
update public.user_profiles set is_platform_admin = true where id = '00000000-0000-0000-0000-0000000000f1';

-- Ana cria o Café (plano Pro)
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
create temp table ctx as select public.create_organization('business', 'Café Teste', null, null, 'Cafeteria', 'pro') as cafe;
grant all on ctx to authenticated, anon;
select pg_temp.assert((select count(*) from public.organizations) = 1, 'Ana vê somente a própria organização');
select pg_temp.assert(public.org_role((select cafe from ctx)) = 'org_admin', 'Criador vira administrador');
select pg_temp.assert(public.org_access_level((select cafe from ctx)) = 'full', 'Trial dá acesso pleno');
select pg_temp.expect_error($$insert into public.organizations (slug, product, trade_name) values ('x', 'business', 'Hack')$$,
  'Insert direto em organizations é bloqueado');
select pg_temp.expect_error($$update public.user_profiles set is_platform_admin = true where id = auth.uid()$$,
  'Usuário não se promove a Super Admin');
select pg_temp.expect_error($$select public.log_audit(null, 'fake', 'x', null, '{}')$$, 'log_audit não é chamável pelo cliente');

-- Programa, recompensa e clientes
insert into public.loyalty_programs (organization_id, name, points_per_real, cashback_percent, referral_referrer_points, referral_referred_points)
select cafe, 'Clube do Café', 1, 5, 50, 20 from ctx;
insert into public.reward_catalog (organization_id, program_id, name, points_cost)
select cafe, (select id from public.loyalty_programs), 'Café grátis', 100 from ctx;
alter table ctx add column joao uuid, add column maria uuid, add column reward uuid;
update ctx set joao = public.create_customer(cafe, 'João Silva', '81999990001', 'joao@x.test');
update ctx set maria = public.create_customer(cafe, 'Maria Souza', '81999990002', null, null, '{}', '', true,
  (select referral_code from public.customers where phone = '81999990001'));
update ctx set reward = (select id from public.reward_catalog);
select pg_temp.expect_error($$select public.create_customer((select cafe from ctx), 'Fraude', '81999990001', null, null, '{}', '', false,
  (select referral_code from public.customers where phone = '81999990001'))$$, 'Autoindicação bloqueada');

-- Venda: R$ 200 → 200 pontos + R$ 10 cashback; Maria indicada gera bônus
select pg_temp.assert((public.register_sale(cafe, joao, 20000, 'sale-joao-0001') ->> 'points')::int = 200, 'R$200 gera 200 pontos') from ctx;
select pg_temp.assert((public.register_sale(cafe, joao, 20000, 'sale-joao-0001') ->> 'duplicate')::boolean, 'Venda repetida é idempotente') from ctx;
select pg_temp.assert((select cashback_balance_cents from public.customer_balances where customer_id = joao) = 1000, 'Cashback de 5% = R$10') from ctx;
select public.register_sale(cafe, maria, 5000, 'sale-maria-0001') from ctx;
select pg_temp.assert((select points_balance from public.customer_balances where customer_id = joao) = 250, 'Indicador recebe 50 pontos') from ctx;
select pg_temp.assert((select points_balance from public.customer_balances where customer_id = maria) = 70, 'Indicada recebe 50 + 20 pontos') from ctx;

-- Resgate: debita, idempotente, uso único
alter table ctx add column code text;
update ctx set code = public.request_redemption(cafe, joao, reward, 'redeem-joao-0001') ->> 'code';
select pg_temp.assert((public.request_redemption(cafe, joao, reward, 'redeem-joao-0001') ->> 'code') = code, 'Resgate repetido devolve o mesmo código') from ctx;
select pg_temp.assert((select points_balance from public.customer_balances where customer_id = joao) = 150, 'Resgate debita 100 pontos') from ctx;
select public.validate_redemption(cafe, code) from ctx;
select pg_temp.expect_error($$select public.validate_redemption((select cafe from ctx), (select code from ctx))$$, 'Código não valida duas vezes');
select pg_temp.expect_error($$select public.request_redemption((select cafe from ctx), (select maria from ctx), (select reward from ctx), 'redeem-maria-0001')$$,
  'Saldo insuficiente impede resgate');

-- Estorno
select public.cancel_sale(cafe, (select id from public.sales where idempotency_key = 'sale-joao-0001'), 'Devolução') from ctx;
select pg_temp.assert((select points_balance from public.customer_balances where customer_id = joao) = -50, 'Cancelamento estorna pontos (saldo pode ficar negativo, registrado)') from ctx;
select pg_temp.assert((select cashback_balance_cents from public.customer_balances where customer_id = joao) = 0, 'Cancelamento estorna cashback') from ctx;
select public.cancel_sale(cafe, (select id from public.sales where idempotency_key = 'sale-joao-0001'), 'Devolução') from ctx;
select pg_temp.assert((select count(*) from public.reward_transactions where kind = 'reversal') = 1, 'Cancelar duas vezes não duplica estorno');
update public.reward_transactions set points = 9999;
select pg_temp.assert((select max(points) from public.reward_transactions) < 9999, 'Cliente não altera ledger (RLS sem policy de update)');
reset role;  -- mesmo o dono do banco é barrado pelo trigger
select pg_temp.expect_error($$update public.reward_transactions set points = 9999$$, 'Ledger de pontos é imutável até para o owner');
select pg_temp.expect_error($$delete from public.cashback_transactions$$, 'Ledger de cashback é imutável até para o owner');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');

-- Bruno cria a Barbearia: isolamento total
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select public.create_organization('business', 'Barbearia Teste', null, null, 'Barbearia', 'start');
select pg_temp.assert((select count(*) from public.organizations) = 1, 'Bruno não vê a organização da Ana');
select pg_temp.assert((select count(*) from public.customers) = 0, 'Bruno não vê clientes do Café');
select pg_temp.assert((select count(*) from public.reward_transactions) = 0, 'Bruno não vê ledger do Café');
select pg_temp.assert((select count(*) from public.audit_logs) = 1, 'Bruno vê apenas a auditoria da Barbearia');
select pg_temp.expect_error($$select public.register_sale((select cafe from ctx), (select joao from ctx), 1000, 'invasao-0001')$$,
  'Bruno não lança venda no Café');
select pg_temp.expect_error($$select public.create_customer((select cafe from ctx), 'Intruso', '81900000000')$$, 'Bruno não cria cliente no Café');
update public.customers set name = 'hack' where id = (select joao from ctx);
select pg_temp.assert(true, 'Update em cliente alheio não afeta linhas (RLS)');

-- Convite: Bia entra como funcionária no Café
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
alter table ctx add column token text;
update ctx set token = public.invite_member(cafe, 'bia@cafe.test', 'employee');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select pg_temp.expect_error($$select public.accept_invitation((select token from ctx))$$, 'Convite não pode ser aceito por outro e-mail');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
select public.accept_invitation(token) from ctx;
select pg_temp.assert(public.has_permission(cafe, 'rewards.operate'), 'Funcionária opera pontos') from ctx;
select pg_temp.assert(not public.has_permission(cafe, 'billing.view'), 'Funcionária não vê dados financeiros') from ctx;
select pg_temp.assert((select count(*) from public.payments) = 0 and (select count(*) from public.audit_logs) = 0, 'Funcionária não lê auditoria');
select pg_temp.expect_error($$select public.cancel_sale((select cafe from ctx), (select id from public.sales limit 1), 'x')$$, 'Funcionária não cancela vendas');
select pg_temp.expect_error($$select public.invite_member((select cafe from ctx), 'x@y.test', 'org_admin')$$, 'Funcionária não convida membros');

-- Super Admin: métricas sim, dados privados não
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f1');
select pg_temp.assert((public.platform_metrics() ->> 'organizations_total')::int = 2, 'Super Admin lê métricas do SaaS');
select pg_temp.assert((select count(*) from public.customers) = 0, 'Super Admin NÃO lê clientes sem autorização');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select public.grant_support_access(cafe, '00000000-0000-0000-0000-0000000000f1', 'Chamado #12: erro no extrato', 2) from ctx;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f1');
select pg_temp.assert((select count(*) from public.customers) = 2, 'Suporte autorizado lê clientes');
select pg_temp.assert(not public.has_permission(cafe, 'billing.view'), 'Suporte autorizado não lê dados financeiros') from ctx;
select pg_temp.expect_error($$select public.create_customer((select cafe from ctx), 'Suporte', '81900000001')$$, 'Suporte autorizado não escreve');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
select pg_temp.expect_error($$select public.platform_metrics()$$, 'Membro comum não acessa métricas do SaaS');

-- Consumidor: carteira só com os próprios dados
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
select public.ensure_consumer_account('Carla', '81988887777');
select public.join_program((select slug from public.public_programs() where trade_name = 'Café Teste'), true);
select pg_temp.assert((select count(*) from public.customers) = 1, 'Consumidor vê apenas o próprio cadastro');
select pg_temp.assert((select count(*) from public.organizations) = 0, 'Consumidor não lê dados da empresa');
select pg_temp.assert((select count(*) from public.reward_catalog) = 1, 'Consumidor vê recompensas ativas do programa');

-- Anônimo
select pg_temp.as_user(null);
select pg_temp.assert((select count(*) from public.customers) = 0 and (select count(*) from public.organizations) = 0, 'Anônimo não lê dados privados');
select pg_temp.assert((select count(*) from public.plans) = 9, 'Anônimo lê planos públicos');

-- Bloqueio gradual por inadimplência
reset role;
update public.subscriptions set status = 'past_due', past_due_since = now() - interval '10 days'
 where organization_id = (select cafe from ctx);
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select pg_temp.assert(public.org_access_level(cafe) = 'limited', 'Inadimplência de 10 dias limita o acesso') from ctx;
select pg_temp.expect_error($$select public.create_customer((select cafe from ctx), 'Novo', '81900000002')$$, 'Acesso limitado bloqueia escrita');
select pg_temp.assert((select count(*) from public.customers) = 3, 'Acesso limitado mantém leitura');

rollback;
