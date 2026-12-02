-- VOLTA+ — AMBIENTE DE DEMONSTRAÇÃO
-- Todas as organizações aqui têm is_demo = true, aparecem com a faixa "DEMONSTRAÇÃO",
-- ficam fora das métricas do Super Admin e não se misturam com empresas reais.
-- Não cria usuários: depois de se cadastrar, vincule sua conta às empresas demo com
--   select public.attach_demo_user('seu@email.com');
-- (rodar no SQL Editor do Supabase, como postgres)

select setseed(0.42);

create or replace function public.attach_demo_user(p_email text)
returns int language plpgsql security definer set search_path = public as $$
declare v_uid uuid; n int;
begin
  if current_user in ('anon', 'authenticated') then raise exception 'Somente via SQL Editor' using errcode = '42501'; end if;
  select id into v_uid from auth.users where lower(email) = lower(p_email);
  if v_uid is null then raise exception 'Usuário % não encontrado. Cadastre-se primeiro.', p_email; end if;
  insert into organization_members (organization_id, user_id, role_key)
  select id, v_uid, 'org_admin' from organizations where is_demo
  on conflict (organization_id, user_id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.attach_demo_user(text) from public, anon, authenticated;

do $$
declare
  o record; v_org uuid; v_prog uuid; v_plan uuid; v_cust uuid; v_sale uuid; d date; i int; k int;
  v_amount int; v_pts int; v_cb int; v_n int; v_freq int; v_last_active int;
  first_names text[] := array['Ana','Bruno','Carla','Diego','Elisa','Felipe','Gabriela','Henrique','Isabela','João','Karina','Lucas','Mariana','Nicolas','Olívia','Pedro','Queila','Rafael','Sofia','Tiago','Úrsula','Vinícius','Wesley','Yasmin','Zeca','Beatriz','Caio','Débora','Eduardo','Fernanda','Gustavo','Helena','Igor','Juliana','Leonardo','Manuela','Otávio','Patrícia','Renata','Samuel'];
  last_names text[] := array['Silva','Santos','Oliveira','Souza','Lima','Pereira','Costa','Ferreira','Almeida','Barbosa','Cavalcanti','Rocha','Monteiro','Araújo','Teixeira'];
begin
  for o in select * from (values
    ('cafe-aurora-demo', 'Café Aurora', 'Cafeteria', 'business'::product_type, 'premium', null::text, 1800, 40, 'Clube Café Aurora', 1.0, 3.0),
    ('barbearia-navalha-demo', 'Barbearia Navalha', 'Barbearia', 'business', 'pro', null, 6500, 32, 'Navalha Club', 1.0, 5.0),
    ('atelie-linho-demo', 'Ateliê Linho', 'Loja de roupas', 'business', 'start', null, 18900, 28, 'Linho Fidelidade', 0.5, 0.0),
    ('bella-cosmeticos-demo', 'Bella Distribuidora de Cosméticos', 'Distribuição de cosméticos', 'supply', 'pro', '11222333000181', 0, 0, null, 0, 0),
    ('torrefacao-serra-alta-demo', 'Torrefação Serra Alta', 'Fábrica de café', 'industry', 'pro', '22333444000105', 0, 0, null, 0, 0),
    ('pureza-higiene-demo', 'Pureza Higiene S.A.', 'Indústria de higiene pessoal', 'industry', 'enterprise', '33444555000110', 0, 0, null, 0, 0)
  ) as t(slug, name, segment, product, plan, cnpj, avg_ticket, n_customers, program, ppr, cashback)
  loop
    if exists (select 1 from organizations where slug = o.slug) then continue; end if;
    insert into organizations (slug, product, trade_name, legal_name, cnpj, segment, is_demo, address)
    values (o.slug, o.product, o.name, o.name || ' (fictícia)', o.cnpj, o.segment, true,
            jsonb_build_object('city', 'Recife', 'state', 'PE'))
    returning id into v_org;
    select id into v_plan from plans where product = o.product and code = o.plan;
    insert into subscriptions (organization_id, plan_id, status, price_cents, current_period_end)
    select v_org, v_plan, 'active', price_monthly_cents, now() + interval '20 days' from plans where id = v_plan;

    if o.product <> 'business' then continue; end if;

    insert into loyalty_programs (organization_id, name, points_per_real, points_expiry_days, cashback_percent, cashback_expiry_days,
      referral_referrer_points, referral_referred_points, referral_min_purchase_cents, vip_min_spent_cents)
    values (v_org, o.program, o.ppr, 365, o.cashback, 90, 50, 30, 2000, o.avg_ticket * 12)
    returning id into v_prog;

    insert into reward_catalog (organization_id, program_id, name, description, points_cost) values
      (v_org, v_prog, case o.slug when 'cafe-aurora-demo' then 'Espresso grátis' when 'barbearia-navalha-demo' then 'Barba grátis' else 'Ecobag Linho' end, 'Válido em qualquer dia', case o.slug when 'atelie-linho-demo' then 300 else 150 end),
      (v_org, v_prog, case o.slug when 'cafe-aurora-demo' then 'Bolo da casa + café' when 'barbearia-navalha-demo' then 'Corte grátis' else 'Vale R$ 50 em peças' end, '', case o.slug when 'cafe-aurora-demo' then 400 when 'barbearia-navalha-demo' then 700 else 1000 end);

    insert into loyalty_rules (organization_id, program_id, name, kind, value, weekdays)
    values (v_org, v_prog, 'Terça em dobro', 'multiplier', 2, array[2]);

    for i in 1..o.n_customers loop
      insert into customers (organization_id, name, phone, email, birthday, tags, marketing_consent, consent_at, source, created_at)
      values (v_org,
        first_names[1 + (i * 7) % array_length(first_names, 1)] || ' ' || last_names[1 + (i * 3) % array_length(last_names, 1)],
        '8199' || lpad((abs(hashtext(o.slug || i)) % 10000000)::text, 7, '0'),
        null,
        date '1975-01-01' + (abs(hashtext('b' || o.slug || i)) % 14000),
        case when i % 5 = 0 then array['delivery'] when i % 7 = 0 then array['vip-manual'] else '{}' end,
        i % 3 <> 0, case when i % 3 <> 0 then now() - interval '150 days' end, 'demo',
        now() - make_interval(days => case when i > o.n_customers - 4 then 14 else 140 - (i % 20) end))
      returning id into v_cust;

      -- Perfis de comportamento: recorrentes, ocasionais, em risco, inativos e novos
      v_freq := case when i % 6 in (0, 1) then 7 when i % 6 = 2 then 14 when i % 6 = 3 then 21 else 35 end;
      v_last_active := case when i % 10 = 9 then 80 when i % 10 = 8 then 40 when i > o.n_customers - 4 then 0 else 0 end;
      d := (now() - make_interval(days => case when i > o.n_customers - 4 then 12 else 130 end))::date;
      v_n := 0;
      while d <= (now() - make_interval(days => v_last_active))::date loop
        v_amount := greatest(500, (o.avg_ticket * (0.6 + random() * 0.9))::int);
        insert into sales (organization_id, customer_id, amount_cents, idempotency_key, created_at)
        values (v_org, v_cust, v_amount, 'demo-' || gen_random_uuid(), d + time '10:00' + make_interval(mins => (random() * 600)::int))
        returning id into v_sale;
        v_pts := floor(v_amount / 100.0 * o.ppr * case when extract(dow from d) = 2 then 2 else 1 end);
        if v_pts > 0 then
          insert into reward_transactions (organization_id, program_id, customer_id, kind, points, sale_id, expires_at, description, created_at)
          values (v_org, v_prog, v_cust, 'earn', v_pts, v_sale, d + 365, 'Pontos da compra', d + time '10:00');
        end if;
        if o.cashback > 0 and o.plan <> 'start' then
          v_cb := floor(v_amount * o.cashback / 100);
          insert into cashback_transactions (organization_id, customer_id, kind, amount_cents, sale_id, expires_at, description, created_at)
          values (v_org, v_cust, 'credit', v_cb, v_sale, d + 90, 'Cashback da compra', d + time '10:00');
        end if;
        v_n := v_n + 1;
        d := d + v_freq + (random() * 4)::int - 2;
      end loop;
    end loop;

    -- Resgates validados e um pendente
    for v_cust in select c.id from customers c join customer_balances b on b.customer_id = c.id
                  where c.organization_id = v_org order by b.points_balance desc limit 6 loop
      select id, points_cost into v_plan, k from reward_catalog where organization_id = v_org order by points_cost limit 1;
      insert into reward_redemptions (organization_id, customer_id, reward_id, points, code, status, idempotency_key, expires_at, validated_at, created_at)
      values (v_org, v_cust, v_plan, k, upper(substr(md5(random()::text), 1, 8)), 'validated', 'demo-' || gen_random_uuid(),
              now() - interval '3 days', now() - interval '5 days', now() - interval '6 days')
      returning id into v_sale;
      insert into reward_transactions (organization_id, program_id, customer_id, kind, points, redemption_id, description, created_at)
      values (v_org, v_prog, v_cust, 'redeem', -k, v_sale, 'Resgate', now() - interval '6 days');
    end loop;

    -- Indicação qualificada
    insert into referrals (organization_id, referrer_id, referred_id, status, rewarded_at)
    select v_org, a.id, b.id, 'rewarded', now() - interval '10 days'
    from (select id from customers where organization_id = v_org order by created_at, id limit 1) a,
         (select id from customers where organization_id = v_org order by created_at desc, id limit 1) b;

    -- Campanhas
    insert into campaigns (organization_id, name, description, kind, status, starts_at, ends_at, audience, benefit, rules, promo_code)
    values
      (v_org, 'Volta pra gente', 'Clientes sem compra há 60+ dias ganham 15% na próxima visita.', 'reactivation', 'active',
       now() - interval '5 days', now() + interval '25 days', '{"segment":"inactive"}', '{"type":"percent","value":15}', '{"per_customer":1}', 'VOLTA15'),
      (v_org, 'Aniversariantes de dezembro', 'Pontos extras no mês do aniversário.', 'birthday', 'draft',
       null, null, '{"segment":"birthday_month"}', '{"type":"bonus_points","value":100}', '{"per_customer":1}', 'NIVER100');
    insert into coupons (organization_id, campaign_id, code, benefit_type, value, max_uses_per_customer, valid_until)
    select v_org, id, 'VOLTA15', 'percent', 15, 1, ends_at from campaigns where organization_id = v_org and promo_code = 'VOLTA15';
  end loop;
end $$;

-- =====================================================================
-- Compras (Café Aurora), Supply (Bella) e Industry (Serra Alta, Pureza)
-- =====================================================================
do $$
declare
  v_cafe uuid := (select id from organizations where slug = 'cafe-aurora-demo');
  v_dist uuid := (select id from organizations where slug = 'bella-cosmeticos-demo');
  v_fab1 uuid := (select id from organizations where slug = 'torrefacao-serra-alta-demo');
  v_fab2 uuid := (select id from organizations where slug = 'pureza-higiene-demo');
  s1 uuid; s2 uuid; s3 uuid; p1 uuid; p2 uuid; q uuid; it1 uuid; it2 uuid; qs uuid; po uuid;
  cat_cab uuid; cat_pele uuid; cat_hig uuid; r1 uuid; r2 uuid; acc uuid; o uuid; prod record; i int; d timestamptz; link1 uuid; link2 uuid; bud uuid; camp uuid;
  accounts text[] := array['Salão Bella Vista','Studio Hair Recife','Farmácia Popular Boa Viagem','Espaço Estética Graças','Barbearia Clássica','Perfumaria Encanto','Salão Cachos & Cia','Drogaria Saúde Mais','Clínica Pele Leve','Mercadinho do Bairro','Salão Glamour Olinda','Farmácia Vida Plena'];
  states text[] := array['PE','PE','PE','PB','PE','AL','PE','PB','PE','AL','PE','PE'];
begin
  if v_cafe is null or exists (select 1 from suppliers where organization_id = v_cafe) then return; end if;

  -- Compras do Café Aurora
  insert into suppliers (organization_id, name, category, contact_name, email, rating) values
    (v_cafe, 'Grãos do Agreste (fictício)', 'Café', 'Rita', 'rita@exemplo.test', 5) returning id into s1;
  insert into suppliers (organization_id, name, category, contact_name, email, rating) values
    (v_cafe, 'Laticínios Serra Verde (fictício)', 'Laticínios', 'Jorge', 'jorge@exemplo.test', 4) returning id into s2;
  insert into suppliers (organization_id, name, category, rating) values (v_cafe, 'Distribuidora Sabor Norte (fictícia)', 'Café e laticínios', 3) returning id into s3;
  insert into purchase_products (organization_id, name, unit) values (v_cafe, 'Café em grãos arábica', 'kg') returning id into p1;
  insert into purchase_products (organization_id, name, unit) values (v_cafe, 'Leite integral', 'l') returning id into p2;
  -- histórico de preço: compra anterior e atual (alerta de aumento)
  insert into purchase_orders (organization_id, supplier_id, status, total_cents, received_at, created_at) values (v_cafe, s2, 'received', 180000, now() - interval '50 days', now() - interval '52 days') returning id into po;
  insert into purchase_order_items (purchase_order_id, organization_id, product_id, quantity, unit_price_cents) values (po, v_cafe, p2, 400, 450);
  insert into price_history (organization_id, product_id, supplier_id, purchase_order_id, unit_price_cents, purchased_at) values (v_cafe, p2, s2, po, 450, now() - interval '50 days');
  insert into purchase_orders (organization_id, supplier_id, status, total_cents, received_at, created_at) values (v_cafe, s2, 'received', 196000, now() - interval '8 days', now() - interval '10 days') returning id into po;
  insert into purchase_order_items (purchase_order_id, organization_id, product_id, quantity, unit_price_cents) values (po, v_cafe, p2, 400, 490);
  insert into price_history (organization_id, product_id, supplier_id, purchase_order_id, unit_price_cents, previous_price_cents, variation_pct, purchased_at) values (v_cafe, p2, s2, po, 490, 450, 8.89, now() - interval '8 days');
  -- cotação aberta com três propostas (R$ 2.500 / 2.300 / 2.420)
  insert into quotations (organization_id, title, status, deadline_at, notes) values (v_cafe, 'Café em grãos — reposição de dezembro', 'open', now() + interval '3 days', 'Entrega em Recife') returning id into q;
  insert into quotation_items (quotation_id, organization_id, product_id, quantity) values (q, v_cafe, p1, 50) returning id into it1;
  insert into quotation_suppliers (quotation_id, organization_id, supplier_id, token_hash, status, payment_terms, delivery_days, responded_at) values
    (q, v_cafe, s1, md5(random()::text), 'responded', '30 dias', 5, now() - interval '1 day') returning id into qs;
  insert into quotation_responses (quotation_supplier_id, quotation_item_id, organization_id, unit_price_cents) values (qs, it1, v_cafe, 5000);
  insert into quotation_suppliers (quotation_id, organization_id, supplier_id, token_hash, status, payment_terms, delivery_days, responded_at) values
    (q, v_cafe, s3, md5(random()::text), 'responded', '28 dias', 7, now() - interval '20 hours') returning id into qs;
  insert into quotation_responses (quotation_supplier_id, quotation_item_id, organization_id, unit_price_cents) values (qs, it1, v_cafe, 4600);
  insert into quotation_suppliers (quotation_id, organization_id, supplier_id, token_hash, status, payment_terms, delivery_days, responded_at) values
    (q, v_cafe, s2, md5(random()::text), 'responded', 'à vista', 3, now() - interval '10 hours') returning id into qs;
  insert into quotation_responses (quotation_supplier_id, quotation_item_id, organization_id, unit_price_cents) values (qs, it1, v_cafe, 4840);
  insert into warranties (organization_id, supplier_id, item, serial_number, purchased_at, expires_at) values
    (v_cafe, s3, 'Máquina de espresso 2 grupos', 'EXP-2231', current_date - 340, current_date + 25),
    (v_cafe, null, 'Moedor elétrico', 'MD-118', current_date - 100, current_date + 265);
  insert into requests (organization_id, kind, title, description, priority, status, due_date) values
    (v_cafe, 'manutencao', 'Moedor fazendo barulho', 'Ruído ao moer grãos finos.', 'alta', 'em_andamento', current_date + 2),
    (v_cafe, 'compras', 'Copos de 300 ml acabando', '', 'normal', 'aberta', current_date + 5);

  if v_dist is null then return; end if;
  -- Industry: SKUs
  insert into products (organization_id, sku, name, price_cents) values
    (v_fab1, 'SA-500', 'Café Serra Alta Tradicional 500g', 1890), (v_fab1, 'SA-GOUR', 'Café Serra Alta Gourmet 250g', 2490),
    (v_fab2, 'PZ-SH1', 'Shampoo Pureza 1L', 2290), (v_fab2, 'PZ-SAB', 'Sabonete Pureza 90g (cx 12)', 3190), (v_fab2, 'PZ-CR', 'Creme Pureza Hidratante 500g', 3990);
  -- Supply: categorias, produtos mapeados aos SKUs, representantes, clientes
  insert into product_categories (organization_id, name) values (v_dist, 'Cabelo') returning id into cat_cab;
  insert into product_categories (organization_id, name) values (v_dist, 'Pele') returning id into cat_pele;
  insert into product_categories (organization_id, name) values (v_dist, 'Higiene') returning id into cat_hig;
  insert into products (organization_id, sku, name, category_id, unit, price_cents, industry_product_id) values
    (v_dist, 'BL-0101', 'Shampoo Pureza 1L', cat_cab, 'un', 2890, (select id from products where sku = 'PZ-SH1')),
    (v_dist, 'BL-0102', 'Condicionador Brilho 1L', cat_cab, 'un', 3190, null),
    (v_dist, 'BL-0201', 'Creme Pureza Hidratante 500g', cat_pele, 'un', 4990, (select id from products where sku = 'PZ-CR')),
    (v_dist, 'BL-0202', 'Protetor Solar FPS 50', cat_pele, 'un', 5890, null),
    (v_dist, 'BL-0301', 'Sabonete Pureza 90g (cx 12)', cat_hig, 'cx', 3990, (select id from products where sku = 'PZ-SAB')),
    (v_dist, 'BL-0302', 'Café Serra Alta Tradicional 500g', cat_hig, 'un', 2390, (select id from products where sku = 'SA-500'));
  insert into representatives (organization_id, name, region, commission_pct) values (v_dist, 'Marcos Lima (fictício)', 'Recife', 4) returning id into r1;
  insert into representatives (organization_id, name, region, commission_pct) values (v_dist, 'Patrícia Rocha (fictícia)', 'PB/AL', 5) returning id into r2;
  insert into sales_targets (organization_id, representative_id, period_start, period_end, target_cents) values
    (v_dist, r1, date_trunc('month', now())::date, (date_trunc('month', now()) + interval '1 month - 1 day')::date, 1500000),
    (v_dist, r2, date_trunc('month', now())::date, (date_trunc('month', now()) + interval '1 month - 1 day')::date, 1200000);
  insert into campaigns (organization_id, module, kind, status, name, description, starts_at, rules) values
    (v_dist, 'supply', 'b2b_bonus', 'active', 'Compre R$ 3 mil e ganhe R$ 150', 'Pedidos entregues a partir de novembro', now() - interval '45 days',
     '{"type":"spend","threshold_cents":300000,"reward_cents":15000}');
  for i in 1..array_length(accounts, 1) loop
    insert into b2b_accounts (organization_id, trade_name, segment, address, representative_id, credit_limit_cents, discount_pct, payment_terms, cnpj)
    values (v_dist, accounts[i] || ' (fictício)', case when accounts[i] ilike '%farm%' or accounts[i] ilike '%drog%' then 'Farmácia' else 'Beleza' end,
            jsonb_build_object('state', states[i], 'city', case states[i] when 'PE' then 'Recife' when 'PB' then 'João Pessoa' else 'Maceió' end),
            case when states[i] = 'PE' then r1 else r2 end, 500000, case when i % 4 = 0 then 5 else 0 end, '28 dias',
            lpad((10000000000000 + i * 7919)::text, 14, '0'))
    returning id into acc;
    -- histórico de pedidos (clientes 11 e 12 inativos)
    d := now() - interval '120 days' + make_interval(days => i);
    while d < now() - make_interval(days => case when i >= 11 then 70 else 3 end) loop
      insert into orders (organization_id, account_id, representative_id, status, created_at, submitted_at, approved_at, delivered_at, idempotency_key)
      values (v_dist, acc, case when states[i] = 'PE' then r1 else r2 end, 'delivered', d, d, d + interval '2 hours', d + interval '2 days', 'demo-' || gen_random_uuid())
      returning id into o;
      for prod in select id, price_cents from products where organization_id = v_dist order by random() limit 2 + (random() * 2)::int loop
        insert into order_items (order_id, organization_id, product_id, quantity, unit_price_cents)
        values (o, v_dist, prod.id, 6 + (random() * 30)::int, round(prod.price_cents * (1 - case when i % 4 = 0 then 0.05 else 0 end)));
      end loop;
      update orders set subtotal_cents = (select sum(total_cents) from order_items where order_id = o), total_cents = (select sum(total_cents) from order_items where order_id = o) where id = o;
      insert into commissions (organization_id, order_id, representative_id, base_cents, pct, amount_cents, status, created_at)
      select v_dist, o, representative_id, total_cents, case when representative_id = r1 then 4 else 5 end,
             round(total_cents * case when representative_id = r1 then 0.04 else 0.05 end), case when d < now() - interval '30 days' then 'paid' else 'pending' end, d + interval '2 days'
      from orders where id = o;
      d := d + make_interval(days => 9 + (random() * 8)::int);
    end loop;
    perform evaluate_b2b_campaigns(v_dist, acc);
  end loop;
  -- dois pedidos aguardando aprovação
  insert into orders (organization_id, account_id, representative_id, status, submitted_at, source, idempotency_key)
  select v_dist, id, representative_id, 'submitted', now() - interval '3 hours', 'portal', 'demo-' || gen_random_uuid() from b2b_accounts where organization_id = v_dist order by trade_name limit 2;
  insert into order_items (order_id, organization_id, product_id, quantity, unit_price_cents)
  select o2.id, v_dist, (select id from products where sku = 'BL-0201'), 12, 4990 from orders o2 where o2.organization_id = v_dist and o2.status = 'submitted';
  update orders set subtotal_cents = 59880, total_cents = 59880 where organization_id = v_dist and status = 'submitted';

  -- Parcerias indústria ↔ distribuidor, com compartilhamento liberado pelo distribuidor
  insert into distributor_links (industry_org_id, distributor_org_id, status, region, responded_at) values (v_fab2, v_dist, 'active', 'Nordeste', now() - interval '100 days') returning id into link2;
  insert into data_sharing_grants (link_id, scope) values (link2, 'sku_sales'), (link2, 'region_sales'), (link2, 'campaign_results');
  insert into distributor_links (industry_org_id, distributor_org_id, status, region, responded_at) values (v_fab1, v_dist, 'active', 'PE', now() - interval '60 days') returning id into link1;
  insert into data_sharing_grants (link_id, scope) values (link1, 'sku_sales');
  -- Trade marketing (Pureza)
  insert into trade_budgets (organization_id, name, period_start, period_end, total_cents) values (v_fab2, 'Verba trade — 4º trimestre', date_trunc('quarter', now())::date, (date_trunc('quarter', now()) + interval '3 months - 1 day')::date, 5000000) returning id into bud;
  insert into campaigns (organization_id, module, kind, status, name, description, starts_at, ends_at, budget_id, rules) values
    (v_fab2, 'industry', 'sponsored', 'active', 'Pureza no ponto extra', 'Ponto extra de shampoo e creme nos salões parceiros', now() - interval '30 days', now() + interval '30 days', bud, '{"objective":"volume"}')
  returning id into camp;
  insert into budget_allocations (organization_id, budget_id, link_id, campaign_id, purpose, amount_cents, status, decided_at) values
    (v_fab2, bud, link2, camp, 'Ponto extra em 10 salões', 800000, 'approved', now() - interval '28 days'),
    (v_fab2, bud, link2, null, 'Degustação em farmácias', 350000, 'requested', null);
end $$;
