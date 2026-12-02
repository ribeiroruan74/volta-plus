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

insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-00000000aa01', 'dono@dist.test'), ('00000000-0000-0000-0000-00000000aa02', 'rep1@dist.test'),
 ('00000000-0000-0000-0000-00000000aa03', 'rep2@dist.test'), ('00000000-0000-0000-0000-00000000bb01', 'dono@fab.test');
create temp table c (dist uuid, fab uuid, rep1 uuid, rep2 uuid, a1 uuid, a2 uuid, p1 uuid, p2 uuid, ip uuid, link uuid, o1 uuid, o2 uuid, tk text, camp uuid, bud uuid, alloc uuid, dslug text);
grant all on c to authenticated, anon; insert into c default values;

select pg_temp.as_user('00000000-0000-0000-0000-00000000aa01');
update c set dist = public.create_organization('supply', 'Dist Teste', null, '11222333000181', null, 'pro');
update c set dslug = (select slug from organizations where id = dist);
insert into public.product_categories (organization_id, name) select dist, 'Cabelo' from c;
insert into public.product_categories (organization_id, name) select dist, 'Pele' from c;
insert into public.products (organization_id, sku, name, price_cents, category_id) select dist, 'SH-01', 'Shampoo 1L', 2000, (select id from product_categories where name='Cabelo') from c;
insert into public.products (organization_id, sku, name, price_cents, category_id) select dist, 'CR-01', 'Creme 500g', 5000, (select id from product_categories where name='Pele') from c;
update c set p1 = (select id from products where sku='SH-01'), p2 = (select id from products where sku='CR-01');
-- dois representantes com login próprio
update c set rep1 = public.invite_member(dist, 'rep1@dist.test', 'sales_rep')::text::uuid where false;
create temp table toks as select public.invite_member(dist, 'rep1@dist.test', 'sales_rep') t1, public.invite_member(dist, 'rep2@dist.test', 'sales_rep') t2 from c;
grant all on toks to authenticated;
insert into public.representatives (organization_id, user_id, name, commission_pct) select dist, '00000000-0000-0000-0000-00000000aa02', 'Rep Um', 5 from c;
insert into public.representatives (organization_id, user_id, name, commission_pct) select dist, '00000000-0000-0000-0000-00000000aa03', 'Rep Dois', 5 from c;
update c set rep1 = (select id from representatives where name='Rep Um'), rep2 = (select id from representatives where name='Rep Dois');
insert into public.b2b_accounts (organization_id, trade_name, representative_id, credit_limit_cents, discount_pct, address) select dist, 'Salão Bela', rep1, 30000, 10, '{"state":"PE"}' from c;
insert into public.b2b_accounts (organization_id, trade_name, representative_id) select dist, 'Farmácia Vida', rep2 from c;
update c set a1 = (select id from b2b_accounts where trade_name='Salão Bela'), a2 = (select id from b2b_accounts where trade_name='Farmácia Vida');

-- Pedido: preço do servidor com desconto da conta, ignorando preço do cliente
update c set o1 = public.create_order(dist, a1, jsonb_build_array(jsonb_build_object('product_id', p1, 'quantity', 10, 'unit_price_cents', 1)), '', 'ord-key-0001');
select pg_temp.assert((select total_cents from orders where id = (select o1 from c)) = 18000, 'Preço vem do servidor com 10% de desconto (R$ 180)');
select pg_temp.assert(public.create_order(dist, a1, jsonb_build_array(jsonb_build_object('product_id', p1, 'quantity', 10)), '', 'ord-key-0001') = o1, 'Pedido repetido é idempotente') from c;
select public.set_order_status(o1, 'approved') from c;
update c set o2 = public.create_order(dist, a1, jsonb_build_array(jsonb_build_object('product_id', p2, 'quantity', 3)), '', 'ord-key-0002');
select pg_temp.expect_error($$select public.set_order_status((select o2 from c), 'approved')$$, 'Limite comercial bloqueia aprovação');
select public.set_order_status(o2, 'approved', 'Liberado pelo gestor', true) from c;
select pg_temp.expect_error($$select public.set_order_status((select o1 from c), 'submitted')$$, 'Transição de status inválida é recusada');

-- Bonificação: compre R$ 300 e ganhe R$ 20 em crédito
insert into public.campaigns (organization_id, module, name, kind, status, rules) select dist, 'supply', 'Compre 300 ganhe 20', 'b2b_bonus', 'active', '{"type":"spend","threshold_cents":30000,"reward_cents":2000}' from c;
select public.set_order_status(o1, 'delivered') from c;
select pg_temp.assert(public.account_credit_balance((select a1 from c)) = 0, 'Meta ainda não atingida (R$ 180)');
select public.set_order_status(o2, 'delivered') from c;
select pg_temp.assert(public.account_credit_balance((select a1 from c)) = 2000, 'Meta atingida: R$ 20 de crédito');
select pg_temp.assert((select count(*) from commissions) = 2 and (select sum(amount_cents) from commissions) = 1575, 'Comissão de 5% gerada na entrega');
select pg_temp.expect_error($$select public.evaluate_b2b_campaigns((select dist from c), (select a1 from c))$$, 'Usuário não dispara bonificação manualmente');
reset role;
select public.evaluate_b2b_campaigns(dist, a1) from c;
select pg_temp.assert((select count(*) from b2b_credit_transactions where kind = 'credit') = 1, 'Bonificação não duplica');
select pg_temp.as_user('00000000-0000-0000-0000-00000000aa01');

-- Portal de pedidos via link
update c set tk = public.create_catalog_link(dist, a1);
select pg_temp.as_user(null);
select pg_temp.assert((public.get_catalog_by_token((select tk from c)) -> 'products' -> 0 ->> 'price_cents')::int in (4500, 1800), 'Catálogo mostra preço do cliente');
select pg_temp.assert(public.submit_portal_order(tk, jsonb_build_array(jsonb_build_object('product_id', p1, 'quantity', 2)), 'pelo portal', 'p-0001', 2000) > 0, 'Estabelecimento faz pedido pelo portal usando crédito') from c;
select pg_temp.assert((select count(*) from orders) = 0, 'Anônimo não lê pedidos');

-- Representante só vê a própria carteira
select pg_temp.as_user('00000000-0000-0000-0000-00000000aa03');
select public.accept_invitation(t2) from toks;
select pg_temp.assert((select count(*) from b2b_accounts) = 1 and (select trade_name from b2b_accounts) = 'Farmácia Vida', 'Representante vê só a própria carteira');
select pg_temp.assert((select count(*) from orders) = 0, 'Representante não vê pedidos de outra carteira');
select pg_temp.expect_error($$select public.create_order((select dist from c), (select a1 from c), jsonb_build_array(jsonb_build_object('product_id', (select p1 from c), 'quantity', 1)), '', 'rep-x-0001')$$, 'Representante não cria pedido para cliente de outro');

-- Industry
select pg_temp.as_user('00000000-0000-0000-0000-00000000bb01');
update c set fab = public.create_organization('industry', 'Fábrica Teste', null, '22333444000105', null, 'pro');
insert into public.products (organization_id, sku, name) select fab, 'FAB-SH', 'Shampoo Marca X' from c;
update c set ip = (select id from products where sku = 'FAB-SH');
update c set link = public.invite_distributor(fab, dslug, 'Nordeste');
select pg_temp.assert((select count(*) from b2b_accounts) + (select count(*) from orders) = 0, 'Indústria não lê carteira nem pedidos do distribuidor');
select pg_temp.expect_error($$select public.respond_distributor_link((select link from c), true)$$, 'Indústria não aceita a parceria pelo distribuidor');

select pg_temp.as_user('00000000-0000-0000-0000-00000000aa01');
select public.respond_distributor_link(link, true) from c;
select public.map_product_to_industry(p1, ip) from c;
select pg_temp.as_user('00000000-0000-0000-0000-00000000bb01');
select pg_temp.assert((public.industry_sell_in(fab, current_date - 1, current_date + 1) ->> 'total_cents')::int = 0, 'Sem escopo liberado, sell-in vem zerado') from c;
select pg_temp.as_user('00000000-0000-0000-0000-00000000aa01');
select public.set_data_sharing(link, 'sku_sales', true) from c;
select pg_temp.as_user('00000000-0000-0000-0000-00000000bb01');
select pg_temp.assert((public.industry_sell_in(fab, current_date - 1, current_date + 1) ->> 'total_cents')::int = 18000, 'Com sku_sales, indústria vê sell-in agregado do SKU') from c;
select pg_temp.assert(jsonb_array_length(public.industry_sell_in(fab, current_date - 1, current_date + 1) -> 'by_region') = 0, 'Sem region_sales, não há quebra por região') from c;
select pg_temp.assert(public.industry_sell_in(fab, current_date - 1, current_date + 1)::text not like '%Salão Bela%', 'Nome dos clientes do distribuidor nunca aparece') from c;

-- Verba: solicitação, aprovação com saldo, prestação de contas pelo distribuidor
insert into public.trade_budgets (organization_id, name, period_start, period_end, total_cents) select fab, 'Verba Q1', current_date, current_date + 90, 100000 from c;
update c set bud = (select id from trade_budgets);
insert into public.budget_allocations (organization_id, budget_id, link_id, purpose, amount_cents, requested_by) select fab, bud, link, 'Ponta de gôndola', 80000, '00000000-0000-0000-0000-00000000bb01' from c;
insert into public.budget_allocations (organization_id, budget_id, link_id, purpose, amount_cents, requested_by) select fab, bud, link, 'Degustação', 30000, '00000000-0000-0000-0000-00000000bb01' from c;
select public.decide_allocation((select id from budget_allocations where purpose = 'Ponta de gôndola'), true);
select pg_temp.expect_error($$select public.decide_allocation((select id from budget_allocations where purpose = 'Degustação'), true)$$, 'Aprovação respeita o orçamento disponível');
select pg_temp.as_user('00000000-0000-0000-0000-00000000aa01');
select pg_temp.assert((select count(*) from budget_allocations) = 2, 'Distribuidor vê as verbas da sua parceria');
select public.submit_claim((select id from budget_allocations where purpose = 'Ponta de gôndola'), 75000, 'Fotos e notas da ação em 12 lojas');
select public.set_data_sharing(link, 'sku_sales', false) from c;
select pg_temp.as_user('00000000-0000-0000-0000-00000000bb01');
select pg_temp.assert((public.industry_sell_in(fab, current_date - 1, current_date + 1) ->> 'total_cents')::int = 0, 'Revogação corta o acesso na hora') from c;
select public.review_claim((select id from budget_claims), true, 'ok');
select pg_temp.assert((select status from budget_allocations where purpose = 'Ponta de gôndola') = 'settled', 'Prestação aprovada liquida a verba');
rollback;
