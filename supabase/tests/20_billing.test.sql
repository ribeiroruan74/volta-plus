\set ON_ERROR_STOP 1
begin;
create or replace function pg_temp.as_user(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_uid::text, true);
  execute 'set local role authenticated';
end $$;
create or replace function pg_temp.assert(p_cond boolean, p_msg text) returns void language plpgsql as $$
begin if p_cond is distinct from true then raise exception 'FALHOU: %', p_msg; end if; raise notice 'ok - %', p_msg; end $$;
create or replace function pg_temp.expect_error(p_sql text, p_msg text) returns void language plpgsql as $$
begin begin execute p_sql; exception when others then raise notice 'ok - % (erro: %)', p_msg, sqlerrm; return; end;
raise exception 'FALHOU: esperado erro — %', p_msg; end $$;
grant execute on all functions in schema pg_temp to authenticated;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000d1', 'dono@loja.test'), ('00000000-0000-0000-0000-0000000000d2', 'caixa@loja.test');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
create temp table c as select public.create_organization('business', 'Loja Billing', null, null, null, 'premium') as org;
grant all on c to authenticated;
select pg_temp.assert((select status from public.subscriptions) = 'trialing', 'Nova empresa começa em trial');
select public.change_plan(org, 'pro', 'yearly') from c;
select pg_temp.assert((select price_cents from public.subscriptions) = 39900 and (select status from public.subscriptions) = 'trialing',
  'Troca durante o trial mantém trial e aplica preço anual');
select pg_temp.assert((select count(*) from public.payments) = 0, 'Sem cobrança durante o trial');
reset role;
update public.subscriptions set trial_ends_at = now() - interval '1 day';
select public.run_billing_cycle();
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
select pg_temp.assert((select status from public.subscriptions) = 'past_due', 'Fim do trial sem plano pago vira inadimplente');
select public.change_plan(org, 'start', 'monthly') from c;
select pg_temp.assert((select status from public.subscriptions) = 'active', 'Pagamento (teste) ativa a assinatura');
select pg_temp.assert((select bool_and(is_test) from public.payments), 'Pagamento é marcado como teste');
select pg_temp.assert((select to_plan_id <> from_plan_id from public.subscription_events order by id desc limit 1), 'Evento registra plano de origem e destino');
alter table c add column tk text;
update c set tk = public.invite_member(org, 'caixa@loja.test', 'employee');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d2');
select public.accept_invitation(tk) from c;
select pg_temp.expect_error($$select public.change_plan((select org from c), 'premium')$$, 'Funcionário não altera plano');
select pg_temp.expect_error($$select public.export_organization_data((select org from c))$$, 'Funcionário não exporta dados da empresa');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
select pg_temp.assert((public.export_organization_data(org) -> 'organization' ->> 'trade_name') = 'Loja Billing', 'Admin exporta dados (LGPD)') from c;
select public.cancel_subscription(org, 'teste') from c;
select pg_temp.assert((select cancel_at_period_end from public.subscriptions), 'Cancelamento vale no fim do período');
rollback;
