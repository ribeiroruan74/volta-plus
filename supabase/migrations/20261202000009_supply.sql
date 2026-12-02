-- VOLTA+ — Fase 4: Supply (distribuidores e atacadistas)

create table public.product_categories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 80),
  unique (organization_id, name)
);

-- Produtos/SKUs (Supply e Industry)
create table public.products (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  sku text not null check (length(trim(sku)) between 1 and 40),
  name text not null check (length(trim(name)) between 2 and 160),
  description text not null default '',
  category_id uuid references public.product_categories(id) on delete set null,
  unit text not null default 'un',
  price_cents int not null default 0 check (price_cents >= 0),
  stock int check (stock is null or stock >= 0),
  image_path text,
  min_order_qty int not null default 1 check (min_order_qty >= 1),
  industry_product_id uuid references public.products(id) on delete set null, -- mapeamento ao SKU do fabricante
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, sku)
);
create index products_org_idx on public.products (organization_id, name);
create trigger t_products_touch before update on public.products for each row execute function public.touch_updated_at();

create table public.representatives (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,   -- login do representante (papel sales_rep)
  name text not null check (length(trim(name)) between 2 and 120),
  email text, phone text, region text,
  commission_pct numeric(5,2) not null default 0 check (commission_pct between 0 and 30),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

-- Estabelecimentos clientes do distribuidor (CRM B2B)
create table public.b2b_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  cnpj text check (cnpj is null or cnpj ~ '^[0-9]{14}$'),
  trade_name text not null check (length(trim(trade_name)) between 2 and 160),
  legal_name text, segment text,
  contact_name text, phone text, email text,
  address jsonb not null default '{}'::jsonb,
  representative_id uuid references public.representatives(id) on delete set null,
  credit_limit_cents int check (credit_limit_cents is null or credit_limit_cents >= 0),
  payment_terms text,
  discount_pct numeric(5,2) not null default 0 check (discount_pct between 0 and 50),
  status text not null default 'active' check (status in ('active', 'inactive', 'blocked')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index b2b_accounts_cnpj on public.b2b_accounts (organization_id, cnpj) where cnpj is not null;
create index b2b_accounts_rep_idx on public.b2b_accounts (organization_id, representative_id);
create trigger t_b2b_touch before update on public.b2b_accounts for each row execute function public.touch_updated_at();

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  account_id uuid not null references public.b2b_accounts(id),
  representative_id uuid references public.representatives(id) on delete set null,
  number int not null default 0,
  source text not null default 'internal' check (source in ('internal', 'portal')),
  status text not null default 'draft' check (status in ('draft', 'submitted', 'approved', 'rejected', 'delivered', 'canceled')),
  subtotal_cents int not null default 0, discount_cents int not null default 0, credit_used_cents int not null default 0,
  total_cents int not null default 0 check (total_cents >= 0),
  notes text not null default '', rejection_reason text,
  idempotency_key text,
  created_by uuid references auth.users(id) on delete set null,
  approved_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  submitted_at timestamptz, approved_at timestamptz, delivered_at timestamptz,
  unique (organization_id, number),
  unique (organization_id, idempotency_key)
);
create index orders_org_idx on public.orders (organization_id, created_at desc);
create index orders_account_idx on public.orders (account_id, created_at desc);
create trigger t_orders_number before insert on public.orders for each row execute function public.set_number();

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  product_id uuid not null references public.products(id),
  quantity int not null check (quantity > 0),
  unit_price_cents int not null check (unit_price_cents >= 0),
  total_cents int generated always as (quantity * unit_price_cents) stored
);
create index order_items_order_idx on public.order_items (order_id);

create table public.order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  status text not null, note text,
  created_at timestamptz not null default now()
);
create trigger order_events_immutable before update or delete on public.order_events for each row execute function public.prevent_mutation();

create table public.sales_targets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  representative_id uuid references public.representatives(id) on delete cascade, -- null = meta da empresa
  period_start date not null, period_end date not null,
  target_cents int not null check (target_cents > 0),
  created_at timestamptz not null default now(),
  constraint target_period check (period_end >= period_start)
);

create table public.commissions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  order_id uuid not null unique references public.orders(id) on delete cascade,
  representative_id uuid not null references public.representatives(id),
  base_cents int not null, pct numeric(5,2) not null, amount_cents int not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'paid', 'canceled')),
  created_at timestamptz not null default now(), paid_at timestamptz
);

-- Crédito comercial B2B (bonificação) — ledger imutável, não é dinheiro
create table public.b2b_credit_transactions (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  account_id uuid not null references public.b2b_accounts(id) on delete restrict,
  kind text not null check (kind in ('credit', 'debit', 'reversal', 'expire')),
  amount_cents int not null check (amount_cents <> 0),
  order_id uuid references public.orders(id) on delete restrict,
  campaign_id uuid references public.campaigns(id) on delete set null,
  description text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint b2b_credit_sign check ((kind = 'credit' and amount_cents > 0) or (kind <> 'credit' and amount_cents < 0) or kind = 'reversal')
);
create index b2b_credit_account_idx on public.b2b_credit_transactions (account_id);
create trigger b2b_credit_immutable before update or delete on public.b2b_credit_transactions for each row execute function public.prevent_mutation();

-- Participação em campanhas (B2B e Industry)
create table public.campaign_participants (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  account_id uuid references public.b2b_accounts(id) on delete cascade,
  participant_org_id uuid references public.organizations(id) on delete cascade,
  achieved_at timestamptz,
  reward_cents int not null default 0,
  created_at timestamptz not null default now(),
  unique (campaign_id, account_id),
  unique (campaign_id, participant_org_id)
);

-- Links do catálogo / portal de pedidos (token só em hash)
create table public.catalog_links (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  account_id uuid references public.b2b_accounts(id) on delete cascade,   -- null = vitrine sem pedido
  token_hash text not null unique,
  can_order boolean not null default false,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Autorização de carteira: representante vê só os próprios clientes
-- ---------------------------------------------------------------------------
create or replace function public.can_see_account(p_account uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from b2b_accounts a where a.id = p_account
      and public.has_permission(a.organization_id, 'customers.view')
      and (public.org_role(a.organization_id) is distinct from 'sales_rep'
           or exists (select 1 from representatives r where r.id = a.representative_id and r.user_id = auth.uid())))
$$;

create or replace function public.account_credit_balance(p_account uuid)
returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(amount_cents), 0)::int from b2b_credit_transactions where account_id = p_account
$$;

-- Preço para o cliente: preço base com desconto comercial da conta
create or replace function public.account_price(p_product uuid, p_account uuid)
returns int language sql stable security definer set search_path = public as $$
  select round(p.price_cents * (1 - coalesce(a.discount_pct, 0) / 100))::int
  from products p left join b2b_accounts a on a.id = p_account where p.id = p_product
$$;

-- Cria pedido (equipe interna ou portal). Preço SEMPRE calculado no servidor.
create or replace function public.create_order_internal(p_org uuid, p_account uuid, p_items jsonb, p_notes text, p_source text, p_idempotency_key text, p_use_credit_cents int default 0)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_order uuid; v_acc b2b_accounts; it jsonb; v_p products; v_sub int := 0; v_credit int;
begin
  select * into v_acc from b2b_accounts where id = p_account and organization_id = p_org for update;
  if v_acc.id is null then raise exception 'Cliente não encontrado' using errcode = 'P0001'; end if;
  if v_acc.status = 'blocked' then raise exception 'Cliente bloqueado para pedidos' using errcode = 'P0001'; end if;
  if p_idempotency_key is not null then
    select id into v_order from orders where organization_id = p_org and idempotency_key = p_idempotency_key;
    if v_order is not null then return v_order; end if;
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Adicione produtos ao pedido' using errcode = 'P0001'; end if;
  insert into orders (organization_id, account_id, representative_id, source, status, notes, idempotency_key, created_by, submitted_at)
  values (p_org, p_account, v_acc.representative_id, p_source, 'submitted', coalesce(left(p_notes, 2000), ''), p_idempotency_key, auth.uid(), now())
  returning id into v_order;
  for it in select * from jsonb_array_elements(p_items) loop
    select * into v_p from products where id = (it->>'product_id')::uuid and organization_id = p_org and is_active;
    if v_p.id is null then raise exception 'Produto indisponível' using errcode = 'P0001'; end if;
    if (it->>'quantity')::int < v_p.min_order_qty then raise exception 'Quantidade mínima de % é %', v_p.name, v_p.min_order_qty using errcode = 'P0001'; end if;
    insert into order_items (order_id, organization_id, product_id, quantity, unit_price_cents)
    values (v_order, p_org, v_p.id, (it->>'quantity')::int, public.account_price(v_p.id, p_account));
  end loop;
  select sum(total_cents) into v_sub from order_items where order_id = v_order;
  v_credit := least(greatest(coalesce(p_use_credit_cents, 0), 0), public.account_credit_balance(p_account), v_sub);
  if v_credit > 0 then
    insert into b2b_credit_transactions (organization_id, account_id, kind, amount_cents, order_id, description, created_by)
    values (p_org, p_account, 'debit', -v_credit, v_order, 'Crédito usado no pedido', auth.uid());
  end if;
  update orders set subtotal_cents = v_sub, credit_used_cents = v_credit, total_cents = v_sub - v_credit where id = v_order;
  insert into order_events (order_id, organization_id, actor_id, status, note) values (v_order, p_org, auth.uid(), 'submitted', case when p_source = 'portal' then 'Enviado pelo portal' end);
  return v_order;
end $$;
revoke execute on function public.create_order_internal(uuid, uuid, jsonb, text, text, text, int) from public, anon, authenticated;

create or replace function public.create_order(p_org uuid, p_account uuid, p_items jsonb, p_notes text, p_idempotency_key text, p_use_credit_cents int default 0)
returns uuid language plpgsql security definer set search_path = public as $$
begin
  if not public.can_write(p_org, 'orders.create') or not public.can_see_account(p_account) then raise exception 'Sem permissão' using errcode = '42501'; end if;
  return public.create_order_internal(p_org, p_account, p_items, p_notes, 'internal', p_idempotency_key, p_use_credit_cents);
end $$;

-- Transição de status com regras (aprovação, limite de crédito, comissão, bonificações, estornos)
create or replace function public.set_order_status(p_order uuid, p_status text, p_note text default null, p_override_credit boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare v_o orders; v_acc b2b_accounts; v_open bigint; v_rep representatives;
begin
  select * into v_o from orders where id = p_order for update;
  if v_o.id is null then raise exception 'Pedido não encontrado' using errcode = 'P0001'; end if;
  if p_status in ('approved', 'rejected') and not public.can_write(v_o.organization_id, 'orders.approve') then raise exception 'Sem permissão para aprovar' using errcode = '42501'; end if;
  if p_status in ('delivered', 'canceled') and not public.can_write(v_o.organization_id, 'orders.approve') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if not (v_o.status, p_status) in (('submitted','approved'), ('submitted','rejected'), ('approved','delivered'), ('submitted','canceled'), ('approved','canceled'), ('draft','canceled')) then
    raise exception 'Transição inválida: % → %', v_o.status, p_status using errcode = 'P0001';
  end if;
  select * into v_acc from b2b_accounts where id = v_o.account_id;
  if p_status = 'approved' and v_acc.credit_limit_cents is not null and not p_override_credit then
    select coalesce(sum(total_cents), 0) into v_open from orders where account_id = v_acc.id and status = 'approved';
    if v_open + v_o.total_cents > v_acc.credit_limit_cents then
      raise exception 'Limite comercial excedido (em aberto: R$ %, limite: R$ %)', round(v_open / 100.0, 2), round(v_acc.credit_limit_cents / 100.0, 2) using errcode = 'P0001';
    end if;
  end if;
  update orders set status = p_status,
    approved_at = case when p_status = 'approved' then now() else approved_at end,
    approved_by = case when p_status = 'approved' then auth.uid() else approved_by end,
    delivered_at = case when p_status = 'delivered' then now() else delivered_at end,
    rejection_reason = case when p_status = 'rejected' then p_note else rejection_reason end
  where id = p_order;
  insert into order_events (order_id, organization_id, actor_id, status, note) values (p_order, v_o.organization_id, auth.uid(), p_status, p_note);

  if p_status in ('rejected', 'canceled') and v_o.credit_used_cents > 0 then
    insert into b2b_credit_transactions (organization_id, account_id, kind, amount_cents, order_id, description)
    values (v_o.organization_id, v_o.account_id, 'reversal', v_o.credit_used_cents, p_order, 'Devolução de crédito: pedido ' || p_status);
  end if;
  if p_status = 'delivered' then
    select * into v_rep from representatives where id = v_o.representative_id;
    if v_rep.id is not null and v_rep.commission_pct > 0 then
      insert into commissions (organization_id, order_id, representative_id, base_cents, pct, amount_cents)
      values (v_o.organization_id, p_order, v_rep.id, v_o.total_cents, v_rep.commission_pct, round(v_o.total_cents * v_rep.commission_pct / 100))
      on conflict (order_id) do nothing;
    end if;
    perform public.evaluate_b2b_campaigns(v_o.organization_id, v_o.account_id);
  end if;
  perform log_audit(v_o.organization_id, 'order.' || p_status, 'order', p_order::text, jsonb_build_object('total_cents', v_o.total_cents, 'note', p_note));
end $$;

-- Bonificações B2B: avalia campanhas ativas do distribuidor para a conta (idempotente por participante)
-- rules: {"type":"spend","threshold_cents":500000,"reward_cents":20000}
--        {"type":"orders","count":3,"reward_cents":5000}
--        {"type":"categories","count":5,"reward_cents":10000}
create or replace function public.evaluate_b2b_campaigns(p_org uuid, p_account uuid)
returns int language plpgsql security definer set search_path = public as $$
declare c campaigns; v_val bigint; v_goal bigint; v_reward int; n int := 0;
begin
  for c in select * from campaigns where organization_id = p_org and module = 'supply' and kind = 'b2b_bonus' and status = 'active'
             and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()) loop
    if exists (select 1 from campaign_participants where campaign_id = c.id and account_id = p_account and achieved_at is not null) then continue; end if;
    v_goal := coalesce((c.rules->>'threshold_cents')::bigint, (c.rules->>'count')::bigint);
    v_reward := coalesce((c.rules->>'reward_cents')::int, 0);
    select case c.rules->>'type'
      when 'spend' then coalesce(sum(o.total_cents + o.credit_used_cents), 0)
      when 'orders' then count(*)
      when 'categories' then (select count(distinct p.category_id) from order_items i join products p on p.id = i.product_id join orders o2 on o2.id = i.order_id
                               where o2.account_id = p_account and o2.status = 'delivered' and o2.delivered_at >= coalesce(c.starts_at, '-infinity'))
    end into v_val
    from orders o where o.account_id = p_account and o.status = 'delivered' and o.delivered_at >= coalesce(c.starts_at, '-infinity');
    if v_goal is not null and v_val >= v_goal then
      insert into campaign_participants (campaign_id, organization_id, account_id, achieved_at, reward_cents)
      values (c.id, p_org, p_account, now(), v_reward)
      on conflict (campaign_id, account_id) do update set achieved_at = now(), reward_cents = excluded.reward_cents
      where campaign_participants.achieved_at is null;
      if v_reward > 0 then
        insert into b2b_credit_transactions (organization_id, account_id, kind, amount_cents, campaign_id, description)
        values (p_org, p_account, 'credit', v_reward, c.id, 'Bonificação: ' || c.name);
      end if;
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke execute on function public.evaluate_b2b_campaigns(uuid, uuid) from public, anon, authenticated;

-- Progresso das campanhas por conta (para mostrar "quanto falta")
create or replace function public.b2b_campaign_progress(p_campaign uuid)
returns table (account_id uuid, trade_name text, value bigint, goal bigint, achieved boolean)
language sql stable security definer set search_path = public as $$
  select a.id, a.trade_name,
    case c.rules->>'type'
      when 'spend' then (select coalesce(sum(total_cents + credit_used_cents), 0) from orders o where o.account_id = a.id and o.status = 'delivered' and o.delivered_at >= coalesce(c.starts_at, '-infinity'))
      when 'orders' then (select count(*) from orders o where o.account_id = a.id and o.status = 'delivered' and o.delivered_at >= coalesce(c.starts_at, '-infinity'))
      else (select count(distinct p.category_id) from order_items i join products p on p.id = i.product_id join orders o on o.id = i.order_id
            where o.account_id = a.id and o.status = 'delivered' and o.delivered_at >= coalesce(c.starts_at, '-infinity')) end,
    coalesce((c.rules->>'threshold_cents')::bigint, (c.rules->>'count')::bigint),
    exists (select 1 from campaign_participants cp where cp.campaign_id = c.id and cp.account_id = a.id and cp.achieved_at is not null)
  from campaigns c join b2b_accounts a on a.organization_id = c.organization_id and a.status = 'active'
  where c.id = p_campaign and public.has_permission(c.organization_id, 'campaigns.view') and public.can_see_account(a.id)
$$;

-- Links de catálogo e portal
create or replace function public.create_catalog_link(p_org uuid, p_account uuid default null)
returns text language plpgsql security definer set search_path = public as $$
declare v_token text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if not public.can_write(p_org, 'catalog.manage') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if p_account is not null and not exists (select 1 from b2b_accounts where id = p_account and organization_id = p_org) then raise exception 'Cliente inválido' using errcode = 'P0001'; end if;
  update catalog_links set revoked_at = now() where organization_id = p_org and account_id is not distinct from p_account and revoked_at is null;
  insert into catalog_links (organization_id, account_id, token_hash, can_order) values (p_org, p_account, encode(extensions.digest(v_token, 'sha256'), 'hex'), p_account is not null);
  perform log_audit(p_org, 'catalog.link_created', 'catalog_link', coalesce(p_account::text, 'public'), '{}');
  return v_token;
end $$;

create or replace function public.get_catalog_by_token(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_l catalog_links; v_acc b2b_accounts;
begin
  select * into v_l from catalog_links where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and revoked_at is null;
  if v_l.id is null then return null; end if;
  select * into v_acc from b2b_accounts where id = v_l.account_id;
  return jsonb_build_object(
    'distributor', (select trade_name from organizations where id = v_l.organization_id),
    'account', v_acc.trade_name, 'can_order', v_l.can_order and coalesce(v_acc.status, 'active') = 'active', 'payment_terms', v_acc.payment_terms,
    'credit_cents', case when v_acc.id is not null then public.account_credit_balance(v_acc.id) else 0 end,
    'products', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'sku', p.sku, 'name', p.name, 'description', p.description, 'unit', p.unit,
        'category', c.name, 'min_order_qty', p.min_order_qty, 'in_stock', p.stock is null or p.stock > 0,
        'price_cents', public.account_price(p.id, v_acc.id)) order by c.name nulls last, p.name), '[]')
      from products p left join product_categories c on c.id = p.category_id where p.organization_id = v_l.organization_id and p.is_active),
    'orders', case when v_acc.id is not null then (select coalesce(jsonb_agg(jsonb_build_object('number', o.number, 'status', o.status, 'total_cents', o.total_cents, 'created_at', o.created_at) order by o.created_at desc), '[]')
      from (select * from orders where account_id = v_acc.id order by created_at desc limit 10) o) end);
end $$;
grant execute on function public.get_catalog_by_token(text) to anon, authenticated;

create or replace function public.submit_portal_order(p_token text, p_items jsonb, p_notes text, p_idempotency_key text, p_use_credit_cents int default 0)
returns int language plpgsql security definer set search_path = public as $$
declare v_l catalog_links; v_id uuid;
begin
  select * into v_l from catalog_links where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and revoked_at is null;
  if v_l.id is null or not v_l.can_order then raise exception 'Link sem permissão de pedido' using errcode = 'P0001'; end if;
  if (select count(*) from orders where account_id = v_l.account_id and source = 'portal' and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'Muitos pedidos em pouco tempo' using errcode = 'P0001';
  end if;
  v_id := public.create_order_internal(v_l.organization_id, v_l.account_id, p_items, p_notes, 'portal', 'portal-' || left(p_idempotency_key, 64), p_use_credit_cents);
  insert into notifications (user_id, organization_id, kind, title, body)
  select m.user_id, v_l.organization_id, 'info', 'Novo pedido pelo portal', (select trade_name from b2b_accounts where id = v_l.account_id)
  from organization_members m join role_permissions rp on rp.role_key = m.role_key and rp.permission_key = 'orders.approve'
  where m.organization_id = v_l.organization_id and m.status = 'active';
  return (select number from orders where id = v_id);
end $$;
grant execute on function public.submit_portal_order(text, jsonb, text, text, int) to anon, authenticated;

-- Dashboard Supply
create or replace function public.supply_dashboard(p_org uuid, p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_since timestamptz := now() - make_interval(days => p_days); v_fin boolean := public.has_permission(p_org, 'financial.view');
begin
  if not public.has_permission(p_org, 'orders.view') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  return jsonb_build_object(
    'revenue_cents', case when v_fin then (select coalesce(sum(total_cents + credit_used_cents), 0) from orders where organization_id = p_org and status = 'delivered' and delivered_at >= v_since) end,
    'orders', (select count(*) from orders where organization_id = p_org and status in ('approved','delivered') and created_at >= v_since),
    'pending_approval', (select count(*) from orders where organization_id = p_org and status = 'submitted'),
    'accounts_total', (select count(*) from b2b_accounts where organization_id = p_org and status <> 'blocked'),
    'accounts_active', (select count(distinct account_id) from orders where organization_id = p_org and status = 'delivered' and delivered_at > now() - interval '60 days'),
    'avg_ticket_cents', (select coalesce(avg(total_cents + credit_used_cents), 0)::int from orders where organization_id = p_org and status = 'delivered' and delivered_at >= v_since),
    'orders_per_account', (select round(count(*)::numeric / nullif(count(distinct account_id), 0), 1) from orders where organization_id = p_org and status = 'delivered' and delivered_at >= v_since),
    'bonus_granted_cents', (select coalesce(sum(amount_cents), 0) from b2b_credit_transactions where organization_id = p_org and kind = 'credit' and created_at >= v_since),
    'campaigns_active', (select count(*) from campaigns where organization_id = p_org and module = 'supply' and status = 'active'),
    'top_products', (select coalesce(jsonb_agg(x), '[]') from (select p.name, sum(i.quantity) as qty, sum(i.total_cents) as total_cents
        from order_items i join orders o on o.id = i.order_id join products p on p.id = i.product_id
        where o.organization_id = p_org and o.status = 'delivered' and o.delivered_at >= v_since group by p.name order by 3 desc limit 5) x),
    'reps', (select coalesce(jsonb_agg(x), '[]') from (select r.name, coalesce(sum(o.total_cents + o.credit_used_cents), 0) as sold_cents,
        (select target_cents from sales_targets t where t.representative_id = r.id and current_date between t.period_start and t.period_end limit 1) as target_cents
        from representatives r left join orders o on o.representative_id = r.id and o.status = 'delivered' and o.delivered_at >= date_trunc('month', now())
        where r.organization_id = p_org and r.is_active group by r.id order by 2 desc) x),
    'series', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'revenue_cents', case when v_fin then coalesce(x.rev, 0) end, 'sales', coalesce(x.n, 0)) order by d), '[]')
       from generate_series(date_trunc('day', v_since), date_trunc('day', now()), interval '1 day') d
       left join (select date_trunc('day', delivered_at) as day, sum(total_cents + credit_used_cents) rev, count(*) n from orders
                  where organization_id = p_org and status = 'delivered' and delivered_at >= v_since group by 1) x on x.day = d)
  );
end $$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.product_categories enable row level security;
alter table public.products enable row level security;
alter table public.representatives enable row level security;
alter table public.b2b_accounts enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_events enable row level security;
alter table public.sales_targets enable row level security;
alter table public.commissions enable row level security;
alter table public.b2b_credit_transactions enable row level security;
alter table public.campaign_participants enable row level security;
alter table public.catalog_links enable row level security;

create policy categories_read on public.product_categories for select using (public.has_permission(organization_id, 'catalog.view'));
create policy categories_write on public.product_categories for all using (public.can_write(organization_id, 'catalog.manage')) with check (public.can_write(organization_id, 'catalog.manage'));
create policy products_read on public.products for select using (public.has_permission(organization_id, 'catalog.view'));
create policy products_write on public.products for all using (public.can_write(organization_id, 'catalog.manage')) with check (public.can_write(organization_id, 'catalog.manage'));
create policy reps_read on public.representatives for select using (public.has_permission(organization_id, 'reps.view'));
create policy reps_write on public.representatives for all using (public.can_write(organization_id, 'reps.manage')) with check (public.can_write(organization_id, 'reps.manage'));
create policy accounts_read on public.b2b_accounts for select using (public.can_see_account(id));
create policy accounts_insert on public.b2b_accounts for insert with check (public.can_write(organization_id, 'customers.manage'));
create policy accounts_update on public.b2b_accounts for update using (public.can_write(organization_id, 'customers.manage') and public.can_see_account(id))
  with check (public.can_write(organization_id, 'customers.manage'));
create policy orders_read on public.orders for select using (public.has_permission(organization_id, 'orders.view') and public.can_see_account(account_id));
create policy order_items_read on public.order_items for select using (exists (select 1 from orders o where o.id = order_id and public.has_permission(o.organization_id, 'orders.view') and public.can_see_account(o.account_id)));
create policy order_events_read on public.order_events for select using (exists (select 1 from orders o where o.id = order_id and public.can_see_account(o.account_id)));
create policy targets_read on public.sales_targets for select using (public.has_permission(organization_id, 'reps.view'));
create policy targets_write on public.sales_targets for all using (public.can_write(organization_id, 'reps.manage')) with check (public.can_write(organization_id, 'reps.manage'));
create policy commissions_read on public.commissions for select using (public.has_permission(organization_id, 'commissions.view')
  or exists (select 1 from representatives r where r.id = representative_id and r.user_id = auth.uid()));
create policy commissions_update on public.commissions for update using (public.can_write(organization_id, 'commissions.view')) with check (public.can_write(organization_id, 'commissions.view'));
create policy b2b_credit_read on public.b2b_credit_transactions for select using (public.can_see_account(account_id));
create policy participants_read on public.campaign_participants for select using (public.has_permission(organization_id, 'campaigns.view')
  or (participant_org_id is not null and public.is_org_member(participant_org_id)));
create policy catalog_links_read on public.catalog_links for select using (public.has_permission(organization_id, 'catalog.manage'));
create policy catalog_links_revoke on public.catalog_links for update using (public.can_write(organization_id, 'catalog.manage')) with check (public.can_write(organization_id, 'catalog.manage'));
