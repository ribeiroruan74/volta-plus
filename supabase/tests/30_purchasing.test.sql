\set ON_ERROR_STOP 1
begin;
create or replace function pg_temp.as_user(p_uid uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', coalesce(p_uid::text,''), true);
  execute case when p_uid is null then 'set local role anon' else 'set local role authenticated' end; end $$;
create or replace function pg_temp.assert(p_cond boolean, p_msg text) returns void language plpgsql as $$
begin if p_cond is distinct from true then raise exception 'FALHOU: %', p_msg; end if; raise notice 'ok - %', p_msg; end $$;
create or replace function pg_temp.expect_error(p_sql text, p_msg text) returns void language plpgsql as $$
begin begin execute p_sql; exception when others then raise notice 'ok - % (erro: %)', p_msg, sqlerrm; return; end;
raise exception 'FALHOU: esperado erro — %', p_msg; end $$;
grant execute on all functions in schema pg_temp to authenticated, anon;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000e1', 'compras@cafe.test'), ('00000000-0000-0000-0000-0000000000e2', 'intruso@x.test');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e1');
create temp table c as select public.create_organization('business', 'Café Compras', null, null, null, 'pro') as org;
alter table c add column s1 uuid, add column s2 uuid, add column s3 uuid, add column p1 uuid, add column q uuid, add column t1 text, add column t2 text, add column t3 text, add column it uuid;
grant all on c to authenticated, anon;
insert into public.suppliers (organization_id, name) select org, 'Grãos do Sul' from c;
insert into public.suppliers (organization_id, name) select org, 'Café Norte' from c;
insert into public.suppliers (organization_id, name) select org, 'Torra Fina' from c;
update c set s1 = (select id from suppliers where name='Grãos do Sul'), s2 = (select id from suppliers where name='Café Norte'), s3 = (select id from suppliers where name='Torra Fina');
insert into public.purchase_products (organization_id, name, unit) select org, 'Café em grãos  ARÁBICA', 'kg' from c;
update c set p1 = (select id from purchase_products);
select pg_temp.assert((select normalized_name from purchase_products) = 'cafe em graos arabica', 'Nome de produto é padronizado');
insert into public.quotations (organization_id, title) select org, 'Café de dezembro' from c;
update c set q = (select id from quotations);
select pg_temp.expect_error($$select public.invite_quotation_supplier((select q from c), (select s1 from c))$$, 'Não convida sem itens');
insert into public.quotation_items (quotation_id, organization_id, product_id, quantity) select q, org, p1, 50 from c;
update c set it = (select id from quotation_items);
update c set t1 = public.invite_quotation_supplier(q, s1), t2 = public.invite_quotation_supplier(q, s2), t3 = public.invite_quotation_supplier(q, s3);

-- Fornecedores respondem pelo link, sem login
select pg_temp.as_user(null);
select pg_temp.assert((public.get_quotation_by_token((select t1 from c)) ->> 'buyer') = 'Café Compras', 'Fornecedor lê a cotação pelo link');
select pg_temp.assert(public.get_quotation_by_token('token-falso') is null, 'Token falso não revela nada');
select pg_temp.assert((select count(*) from public.quotations) = 0, 'Anônimo não lê cotações diretamente');
select public.submit_quotation_response(t1, jsonb_build_array(jsonb_build_object('item_id', it, 'unit_price_cents', 5000)), '30 dias', 5, 0, null) from c;
select public.submit_quotation_response(t2, jsonb_build_array(jsonb_build_object('item_id', it, 'unit_price_cents', 4600)), '28 dias', 7, 0, null) from c;
select public.submit_quotation_response(t3, jsonb_build_array(jsonb_build_object('item_id', it, 'unit_price_cents', 4840)), 'à vista', 3, 0, null) from c;
select pg_temp.expect_error($$select public.submit_quotation_response('x', '[]', null, null, 0, null)$$, 'Link inválido é recusado');

select pg_temp.as_user('00000000-0000-0000-0000-0000000000e1');
select pg_temp.assert((select total_cents from quotation_comparison where supplier_name = 'Café Norte') = 230000, 'Comparação: R$ 2.300 (B)');
select pg_temp.expect_error($$insert into public.quotation_responses (quotation_supplier_id, quotation_item_id, organization_id, unit_price_cents) values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 1)$$, 'Empresa não forja preço de proposta');
alter table c add column po uuid;
update c set po = public.award_quotation(q, s2);
select pg_temp.assert((select savings_cents from quotations) = 20000, 'Economia = R$ 2.500 − R$ 2.300 = R$ 200');
select public.receive_purchase_order(po) from c;
select pg_temp.assert((select count(*) from price_history) = 1, 'Recebimento registra histórico de preço');
-- segunda compra mais cara → alerta
insert into public.purchase_orders (organization_id, supplier_id, total_cents, status) select org, s2, 250000, 'sent' from c;
insert into public.purchase_order_items (purchase_order_id, organization_id, product_id, quantity, unit_price_cents)
select (select id from purchase_orders where total_cents = 250000), org, p1, 50, 5000 from c;
select public.receive_purchase_order((select id from purchase_orders where total_cents = 250000));
select pg_temp.assert((select variation_pct from price_alerts) = 8.70, 'Alerta de aumento de 8,7%');
select pg_temp.assert((select number from purchase_orders where total_cents = 250000) = 2, 'Pedidos numerados por empresa');
insert into public.requests (organization_id, kind, title, opened_by) select org, 'manutencao', 'Moedor com defeito', '00000000-0000-0000-0000-0000000000e1' from c;
update public.requests set status = 'em_andamento';
select pg_temp.assert((select count(*) from request_events) = 2, 'Solicitação registra histórico');

select pg_temp.as_user('00000000-0000-0000-0000-0000000000e2');
select pg_temp.assert((select count(*) from suppliers) + (select count(*) from quotation_comparison) + (select count(*) from price_history) = 0, 'Outra pessoa não vê compras da empresa');
rollback;
