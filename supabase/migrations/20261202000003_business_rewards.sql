-- VOLTA+ — Fase 2: Business (CRM, fidelidade, cashback, cupons, campanhas, indicações)
-- Regra central: saldo de pontos e cashback NUNCA é coluna editável.
-- Saldo = soma do ledger imutável. Toda operação registra uma transação.

-- ---------------------------------------------------------------------------
-- Consumidor (identidade única entre empresas)
-- ---------------------------------------------------------------------------
create table public.consumer_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  display_name text not null default '',
  phone text,
  card_code text not null unique default upper(encode(extensions.gen_random_bytes(5), 'hex')),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Clientes (por organização)
-- ---------------------------------------------------------------------------
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  consumer_account_id uuid references public.consumer_accounts(id) on delete set null,
  name text not null check (length(trim(name)) between 2 and 120),
  phone text check (phone is null or phone ~ '^[0-9]{10,13}$'),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  birthday date,
  tags text[] not null default '{}',
  notes text not null default '',
  marketing_consent boolean not null default false,
  consent_at timestamptz,
  source text not null default 'manual' check (source in ('manual', 'import', 'consumer_portal', 'referral', 'demo')),
  referral_code text not null default lower(encode(extensions.gen_random_bytes(4), 'hex')),
  referred_by uuid references public.customers(id) on delete set null,
  anonymized_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, referral_code)
);
create unique index customers_org_phone_uniq on public.customers (organization_id, phone) where phone is not null;
create unique index customers_org_email_uniq on public.customers (organization_id, lower(email)) where email is not null;
create unique index customers_org_consumer_uniq on public.customers (organization_id, consumer_account_id) where consumer_account_id is not null;
create index customers_org_name_idx on public.customers (organization_id, name);
create index customers_birthday_idx on public.customers (organization_id, extract(month from birthday), extract(day from birthday));
create trigger t_customers_touch before update on public.customers for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Vendas registradas (B2C). Não é ERP nem documento fiscal.
-- ---------------------------------------------------------------------------
create table public.sales (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete restrict,
  amount_cents int not null check (amount_cents > 0 and amount_cents <= 100000000),
  external_ref text,
  status text not null default 'completed' check (status in ('completed', 'canceled')),
  idempotency_key text not null,
  coupon_id uuid,
  discount_cents int not null default 0 check (discount_cents >= 0),
  cashback_used_cents int not null default 0 check (cashback_used_cents >= 0),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  canceled_at timestamptz,
  cancel_reason text,
  unique (organization_id, idempotency_key)
);
create index sales_customer_idx on public.sales (customer_id, created_at desc) where status = 'completed';
create index sales_org_date_idx on public.sales (organization_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Programa de fidelidade
-- ---------------------------------------------------------------------------
create table public.loyalty_programs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations(id) on delete cascade,
  name text not null default 'Programa de fidelidade',
  points_per_real numeric(8,2) not null default 1 check (points_per_real >= 0 and points_per_real <= 100),
  points_expiry_days int check (points_expiry_days is null or points_expiry_days between 30 and 1095),
  min_redeem_points int not null default 1 check (min_redeem_points > 0),
  cashback_percent numeric(5,2) not null default 0 check (cashback_percent between 0 and 50),
  cashback_expiry_days int check (cashback_expiry_days is null or cashback_expiry_days between 7 and 730),
  cashback_max_use_percent numeric(5,2) not null default 50 check (cashback_max_use_percent between 0 and 100),
  referral_referrer_points int not null default 0 check (referral_referrer_points >= 0),
  referral_referred_points int not null default 0 check (referral_referred_points >= 0),
  referral_min_purchase_cents int not null default 0 check (referral_min_purchase_cents >= 0),
  vip_min_spent_cents int not null default 100000,
  redemption_ttl_hours int not null default 48 check (redemption_ttl_hours between 1 and 720),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger t_loyalty_touch before update on public.loyalty_programs for each row execute function public.touch_updated_at();

-- Regras adicionais de acúmulo
create table public.loyalty_rules (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.loyalty_programs(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('multiplier', 'bonus_points', 'min_purchase')),
  value numeric(10,2) not null check (value >= 0),
  min_amount_cents int not null default 0,
  weekdays int[] ,                      -- null = todos os dias (0=domingo)
  valid_from timestamptz,
  valid_until timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index loyalty_rules_program_idx on public.loyalty_rules (program_id) where is_active;

-- Histórico de alterações do programa
create table public.loyalty_program_changes (
  id bigint generated always as identity primary key,
  program_id uuid not null references public.loyalty_programs(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  changed_by uuid references auth.users(id) on delete set null,
  before jsonb not null,
  after jsonb not null,
  created_at timestamptz not null default now()
);

create or replace function public.track_program_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if to_jsonb(old) - 'updated_at' is distinct from to_jsonb(new) - 'updated_at' then
    insert into public.loyalty_program_changes (program_id, organization_id, changed_by, before, after)
    values (new.id, new.organization_id, auth.uid(), to_jsonb(old) - 'updated_at', to_jsonb(new) - 'updated_at');
  end if;
  return new;
end $$;
create trigger t_loyalty_changes after update on public.loyalty_programs for each row execute function public.track_program_change();

-- ---------------------------------------------------------------------------
-- Catálogo de recompensas e resgates
-- ---------------------------------------------------------------------------
create table public.reward_catalog (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  program_id uuid not null references public.loyalty_programs(id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 120),
  description text not null default '',
  points_cost int not null check (points_cost > 0),
  stock int check (stock is null or stock >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index reward_catalog_org_idx on public.reward_catalog (organization_id) where is_active;

create table public.reward_redemptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete restrict,
  reward_id uuid not null references public.reward_catalog(id) on delete restrict,
  points int not null check (points > 0),
  code text not null,
  status text not null default 'pending' check (status in ('pending', 'validated', 'canceled', 'expired')),
  idempotency_key text not null,
  expires_at timestamptz not null,
  requested_by uuid references auth.users(id) on delete set null,
  validated_at timestamptz,
  validated_by uuid references auth.users(id) on delete set null,
  canceled_at timestamptz,
  created_at timestamptz not null default now(),
  unique (organization_id, code),
  unique (organization_id, idempotency_key)
);
create index reward_redemptions_customer_idx on public.reward_redemptions (customer_id, created_at desc);

-- Ledger de pontos (imutável)
create table public.reward_transactions (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  program_id uuid not null references public.loyalty_programs(id) on delete restrict,
  customer_id uuid not null references public.customers(id) on delete restrict,
  kind text not null check (kind in ('earn', 'bonus', 'referral', 'redeem', 'redeem_refund', 'reversal', 'expire', 'adjust')),
  points int not null check (points <> 0),
  sale_id uuid references public.sales(id) on delete restrict,
  redemption_id uuid references public.reward_redemptions(id) on delete restrict,
  reverses_id bigint references public.reward_transactions(id),
  expires_at timestamptz,
  description text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint sign_by_kind check (
    (kind in ('earn', 'bonus', 'referral', 'redeem_refund') and points > 0) or
    (kind in ('redeem', 'expire', 'reversal') and points < 0) or kind = 'adjust')
);
create index reward_tx_customer_idx on public.reward_transactions (customer_id, created_at desc);
create index reward_tx_org_idx on public.reward_transactions (organization_id, created_at desc);
create unique index reward_tx_one_reversal on public.reward_transactions (reverses_id) where reverses_id is not null;
create trigger reward_tx_immutable before update or delete on public.reward_transactions
  for each row execute function public.prevent_mutation();

-- Ledger de cashback (imutável). Crédito promocional, não é dinheiro transferível.
create table public.cashback_transactions (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete restrict,
  kind text not null check (kind in ('credit', 'debit', 'reversal', 'expire', 'refund')),
  amount_cents int not null check (amount_cents <> 0),
  sale_id uuid references public.sales(id) on delete restrict,
  reverses_id bigint references public.cashback_transactions(id),
  expires_at timestamptz,
  description text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint cashback_sign check (
    (kind in ('credit', 'refund') and amount_cents > 0) or (kind in ('debit', 'reversal', 'expire') and amount_cents < 0))
);
create index cashback_tx_customer_idx on public.cashback_transactions (customer_id, created_at desc);
create unique index cashback_tx_one_reversal on public.cashback_transactions (reverses_id) where reverses_id is not null;
create trigger cashback_tx_immutable before update or delete on public.cashback_transactions
  for each row execute function public.prevent_mutation();

-- ---------------------------------------------------------------------------
-- Campanhas e cupons (compartilhado entre produtos; módulo indica a origem)
-- ---------------------------------------------------------------------------
create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  module text not null default 'business' check (module in ('business', 'supply', 'industry')),
  name text not null check (length(trim(name)) between 2 and 120),
  description text not null default '',
  kind text not null check (kind in ('birthday', 'repurchase', 'referral', 'reactivation', 'seasonal', 'custom', 'b2b_bonus', 'sponsored')),
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'active', 'paused', 'ended')),
  starts_at timestamptz,
  ends_at timestamptz,
  audience jsonb not null default '{}'::jsonb,
  benefit jsonb not null default '{}'::jsonb,
  rules jsonb not null default '{}'::jsonb,
  usage_limit int check (usage_limit is null or usage_limit > 0),
  promo_code text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaign_period check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create index campaigns_org_status_idx on public.campaigns (organization_id, status);
create trigger t_campaigns_touch before update on public.campaigns for each row execute function public.touch_updated_at();

create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  campaign_id uuid references public.campaigns(id) on delete set null,
  code text not null check (code ~ '^[A-Z0-9_-]{3,32}$'),
  benefit_type text not null check (benefit_type in ('percent', 'fixed', 'bonus_points')),
  value numeric(10,2) not null check (value > 0),
  min_purchase_cents int not null default 0,
  max_uses int check (max_uses is null or max_uses > 0),
  max_uses_per_customer int not null default 1 check (max_uses_per_customer > 0),
  valid_from timestamptz,
  valid_until timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organization_id, code),
  constraint coupon_percent check (benefit_type <> 'percent' or value <= 100)
);
alter table public.sales add constraint sales_coupon_fk foreign key (coupon_id) references public.coupons(id) on delete set null;

create table public.coupon_redemptions (
  id bigint generated always as identity primary key,
  coupon_id uuid not null references public.coupons(id) on delete restrict,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete restrict,
  sale_id uuid not null unique references public.sales(id) on delete restrict,
  discount_cents int not null default 0,
  created_at timestamptz not null default now()
);
create index coupon_redemptions_coupon_idx on public.coupon_redemptions (coupon_id, customer_id);

-- ---------------------------------------------------------------------------
-- Indique e ganhe
-- ---------------------------------------------------------------------------
create table public.referrals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  referrer_id uuid not null references public.customers(id) on delete cascade,
  referred_id uuid not null unique references public.customers(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'rewarded', 'rejected')),
  reject_reason text,
  qualifying_sale_id uuid references public.sales(id) on delete set null,
  created_at timestamptz not null default now(),
  rewarded_at timestamptz,
  constraint no_self_referral check (referrer_id <> referred_id)
);
create index referrals_referrer_idx on public.referrals (referrer_id);

-- ---------------------------------------------------------------------------
-- Views de saldo e métricas (security_invoker = respeitam RLS de quem consulta)
-- ---------------------------------------------------------------------------
create view public.customer_balances with (security_invoker = true) as
select c.id as customer_id, c.organization_id,
  coalesce((select sum(points) from public.reward_transactions t where t.customer_id = c.id), 0)::int as points_balance,
  coalesce((select sum(amount_cents) from public.cashback_transactions t where t.customer_id = c.id), 0)::int as cashback_balance_cents
from public.customers c;

create view public.customer_metrics with (security_invoker = true) as
with s as (
  select customer_id,
    count(*)::int as purchases,
    sum(amount_cents)::bigint as total_spent_cents,
    min(created_at) as first_purchase_at,
    max(created_at) as last_purchase_at
  from public.sales where status = 'completed' group by customer_id
), m as (
  select c.id as customer_id, c.organization_id, c.name, c.phone, c.email, c.birthday, c.tags, c.created_at,
    coalesce(s.purchases, 0) as purchases,
    coalesce(s.total_spent_cents, 0) as total_spent_cents,
    case when s.purchases > 0 then (s.total_spent_cents / s.purchases)::int else 0 end as avg_ticket_cents,
    s.first_purchase_at, s.last_purchase_at,
    case when s.purchases > 1
      then extract(epoch from (s.last_purchase_at - s.first_purchase_at)) / 86400.0 / (s.purchases - 1) end as avg_interval_days
  from public.customers c left join s on s.customer_id = c.id
  where c.anonymized_at is null
), o as (
  select organization_id, avg(avg_ticket_cents) filter (where purchases > 0) as org_avg_ticket
  from m group by organization_id
)
select m.*,
  case when m.avg_interval_days is not null
    then m.last_purchase_at + make_interval(days => ceil(m.avg_interval_days)::int) end as expected_return_at,
  case when m.last_purchase_at is not null then floor(extract(epoch from (now() - m.last_purchase_at)) / 86400)::int end as days_since_last,
  array_remove(array[
    case when m.purchases <= 1 and m.created_at > now() - interval '30 days' then 'new' end,
    case when m.purchases >= 2 then 'recurring' end,
    case when m.total_spent_cents >= coalesce(lp.vip_min_spent_cents, 100000) then 'vip' end,
    case when m.purchases >= 1 and m.last_purchase_at < now() - interval '60 days' then 'inactive' end,
    case when m.avg_interval_days is not null and m.last_purchase_at >= now() - interval '60 days'
          and now() > m.last_purchase_at + make_interval(days => ceil(m.avg_interval_days * 1.5)::int) then 'at_risk' end,
    case when m.purchases >= 1 and o.org_avg_ticket > 0 and m.avg_ticket_cents >= o.org_avg_ticket * 2 then 'high_ticket' end
  ], null) as segments
from m
join o on o.organization_id = m.organization_id
left join public.loyalty_programs lp on lp.organization_id = m.organization_id;

-- ---------------------------------------------------------------------------
-- Operações transacionais
-- ---------------------------------------------------------------------------

-- Lança uma venda e distribui pontos/cashback/indicação. Idempotente por chave.
create or replace function public.register_sale(
  p_org uuid, p_customer uuid, p_amount_cents int, p_idempotency_key text,
  p_external_ref text default null, p_coupon_code text default null, p_use_cashback_cents int default 0
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_sale public.sales;
  v_prog public.loyalty_programs;
  v_coupon public.coupons;
  v_points int := 0;
  v_mult numeric := 1;
  v_bonus int := 0;
  v_discount int := 0;
  v_cb_balance int;
  v_cb_credit int := 0;
  v_ref public.referrals;
  v_dow int := extract(dow from now());
  r record;
begin
  if not public.can_write(p_org, 'rewards.operate') then
    raise exception 'Sem permissão para lançar vendas' using errcode = '42501';
  end if;
  if p_idempotency_key is null or length(p_idempotency_key) < 8 then
    raise exception 'Chave de idempotência obrigatória' using errcode = 'P0001';
  end if;

  -- Repetição da mesma requisição: devolve o resultado original
  select * into v_sale from public.sales where organization_id = p_org and idempotency_key = p_idempotency_key;
  if v_sale.id is not null then
    return jsonb_build_object('sale_id', v_sale.id, 'duplicate', true);
  end if;

  -- Serializa operações do mesmo cliente
  perform 1 from public.customers where id = p_customer and organization_id = p_org and anonymized_at is null for update;
  if not found then raise exception 'Cliente não encontrado nesta organização' using errcode = 'P0001'; end if;

  select * into v_prog from public.loyalty_programs where organization_id = p_org and is_active;

  -- Cupom
  if p_coupon_code is not null and length(trim(p_coupon_code)) > 0 then
    select * into v_coupon from public.coupons
     where organization_id = p_org and code = upper(trim(p_coupon_code)) and is_active
       and (valid_from is null or valid_from <= now()) and (valid_until is null or valid_until > now())
     for update;
    if v_coupon.id is null then raise exception 'Cupom inválido ou expirado' using errcode = 'P0001'; end if;
    if p_amount_cents < v_coupon.min_purchase_cents then raise exception 'Valor mínimo do cupom não atingido' using errcode = 'P0001'; end if;
    if v_coupon.max_uses is not null and (select count(*) from public.coupon_redemptions cr join public.sales s on s.id = cr.sale_id
        where cr.coupon_id = v_coupon.id and s.status = 'completed') >= v_coupon.max_uses then
      raise exception 'Cupom esgotado' using errcode = 'P0001';
    end if;
    if (select count(*) from public.coupon_redemptions cr join public.sales s on s.id = cr.sale_id
        where cr.coupon_id = v_coupon.id and cr.customer_id = p_customer and s.status = 'completed') >= v_coupon.max_uses_per_customer then
      raise exception 'Cliente já utilizou este cupom' using errcode = 'P0001';
    end if;
    v_discount := case v_coupon.benefit_type
      when 'percent' then floor(p_amount_cents * v_coupon.value / 100)
      when 'fixed' then least(p_amount_cents, round(v_coupon.value * 100))
      else 0 end;
    if v_coupon.benefit_type = 'bonus_points' then v_bonus := v_bonus + v_coupon.value::int; end if;
  end if;

  -- Uso de cashback (limitado pelo saldo e pelo % máximo da compra)
  if coalesce(p_use_cashback_cents, 0) > 0 then
    if v_prog.id is null or not public.org_has_feature(p_org, 'module.cashback') then
      raise exception 'Cashback não disponível no plano' using errcode = 'P0001';
    end if;
    select coalesce(sum(amount_cents), 0) into v_cb_balance from public.cashback_transactions where customer_id = p_customer;
    if p_use_cashback_cents > v_cb_balance then raise exception 'Saldo de cashback insuficiente' using errcode = 'P0001'; end if;
    if p_use_cashback_cents > floor((p_amount_cents - v_discount) * v_prog.cashback_max_use_percent / 100) then
      raise exception 'Uso de cashback acima do limite por compra' using errcode = 'P0001';
    end if;
  end if;

  insert into public.sales (organization_id, customer_id, amount_cents, external_ref, idempotency_key, coupon_id,
                            discount_cents, cashback_used_cents, created_by)
  values (p_org, p_customer, p_amount_cents, nullif(trim(p_external_ref), ''), p_idempotency_key, v_coupon.id,
          v_discount, coalesce(p_use_cashback_cents, 0), auth.uid())
  returning * into v_sale;

  if v_coupon.id is not null then
    insert into public.coupon_redemptions (coupon_id, organization_id, customer_id, sale_id, discount_cents)
    values (v_coupon.id, p_org, p_customer, v_sale.id, v_discount);
  end if;

  if coalesce(p_use_cashback_cents, 0) > 0 then
    insert into public.cashback_transactions (organization_id, customer_id, kind, amount_cents, sale_id, description, created_by)
    values (p_org, p_customer, 'debit', -p_use_cashback_cents, v_sale.id, 'Cashback utilizado na compra', auth.uid());
  end if;

  if v_prog.id is not null and public.org_has_feature(p_org, 'module.loyalty') then
    -- Regras ativas
    for r in select * from public.loyalty_rules
              where program_id = v_prog.id and is_active
                and (valid_from is null or valid_from <= now()) and (valid_until is null or valid_until > now())
                and (weekdays is null or v_dow = any(weekdays))
                and p_amount_cents >= min_amount_cents loop
      if r.kind = 'multiplier' then v_mult := greatest(v_mult, r.value);
      elsif r.kind = 'bonus_points' then v_bonus := v_bonus + r.value::int;
      end if;
    end loop;
    -- Pontos sobre o valor efetivamente pago
    v_points := floor((p_amount_cents - v_discount - coalesce(p_use_cashback_cents, 0)) / 100.0 * v_prog.points_per_real * v_mult);
    if v_points > 0 then
      insert into public.reward_transactions (organization_id, program_id, customer_id, kind, points, sale_id, expires_at, description, created_by)
      values (p_org, v_prog.id, p_customer, 'earn', v_points, v_sale.id,
              case when v_prog.points_expiry_days is not null then now() + make_interval(days => v_prog.points_expiry_days) end,
              'Pontos da compra', auth.uid());
    end if;
    if v_bonus > 0 then
      insert into public.reward_transactions (organization_id, program_id, customer_id, kind, points, sale_id, expires_at, description, created_by)
      values (p_org, v_prog.id, p_customer, 'bonus', v_bonus, v_sale.id,
              case when v_prog.points_expiry_days is not null then now() + make_interval(days => v_prog.points_expiry_days) end,
              'Bônus de regra/cupom', auth.uid());
    end if;

    -- Cashback gerado
    if v_prog.cashback_percent > 0 and public.org_has_feature(p_org, 'module.cashback') then
      v_cb_credit := floor((p_amount_cents - v_discount - coalesce(p_use_cashback_cents, 0)) * v_prog.cashback_percent / 100);
      if v_cb_credit > 0 then
        insert into public.cashback_transactions (organization_id, customer_id, kind, amount_cents, sale_id, expires_at, description, created_by)
        values (p_org, p_customer, 'credit', v_cb_credit, v_sale.id,
                case when v_prog.cashback_expiry_days is not null then now() + make_interval(days => v_prog.cashback_expiry_days) end,
                'Cashback da compra', auth.uid());
      end if;
    end if;

    -- Indicação: primeira compra válida do indicado
    select * into v_ref from public.referrals where referred_id = p_customer and status = 'pending' for update;
    if v_ref.id is not null and public.org_has_feature(p_org, 'module.referrals') then
      if p_amount_cents >= v_prog.referral_min_purchase_cents then
        update public.referrals set status = 'rewarded', rewarded_at = now(), qualifying_sale_id = v_sale.id where id = v_ref.id;
        if v_prog.referral_referrer_points > 0 then
          insert into public.reward_transactions (organization_id, program_id, customer_id, kind, points, sale_id, description, created_by)
          values (p_org, v_prog.id, v_ref.referrer_id, 'referral', v_prog.referral_referrer_points, v_sale.id, 'Indicação qualificada', auth.uid());
        end if;
        if v_prog.referral_referred_points > 0 then
          insert into public.reward_transactions (organization_id, program_id, customer_id, kind, points, sale_id, description, created_by)
          values (p_org, v_prog.id, p_customer, 'referral', v_prog.referral_referred_points, v_sale.id, 'Bônus de boas-vindas por indicação', auth.uid());
        end if;
      end if;
    end if;
  end if;

  perform public.log_audit(p_org, 'sale.registered', 'sale', v_sale.id::text,
    jsonb_build_object('amount_cents', p_amount_cents, 'points', v_points + v_bonus, 'cashback_cents', v_cb_credit));

  return jsonb_build_object('sale_id', v_sale.id, 'duplicate', false, 'points', v_points + v_bonus,
                            'cashback_cents', v_cb_credit, 'discount_cents', v_discount);
end $$;

-- Cancela venda: estorna pontos e cashback dela (gera transações inversas).
create or replace function public.cancel_sale(p_org uuid, p_sale uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare v_sale public.sales; t record;
begin
  if not public.can_write(p_org, 'rewards.manage') then
    raise exception 'Sem permissão para cancelar vendas' using errcode = '42501';
  end if;
  select * into v_sale from public.sales where id = p_sale and organization_id = p_org for update;
  if v_sale.id is null then raise exception 'Venda não encontrada' using errcode = 'P0001'; end if;
  if v_sale.status = 'canceled' then return; end if;  -- idempotente

  update public.sales set status = 'canceled', canceled_at = now(), cancel_reason = p_reason where id = p_sale;

  for t in select * from public.reward_transactions where sale_id = p_sale and points > 0 and kind in ('earn','bonus','referral') loop
    insert into public.reward_transactions (organization_id, program_id, customer_id, kind, points, sale_id, reverses_id, description, created_by)
    values (p_org, t.program_id, t.customer_id, 'reversal', -t.points, p_sale, t.id, 'Estorno: venda cancelada', auth.uid());
  end loop;
  for t in select * from public.cashback_transactions where sale_id = p_sale and kind in ('credit', 'debit') loop
    insert into public.cashback_transactions (organization_id, customer_id, kind, amount_cents, sale_id, reverses_id, description, created_by)
    values (p_org, t.customer_id, case when t.kind = 'credit' then 'reversal' else 'refund' end,
            -t.amount_cents, p_sale, t.id, 'Estorno: venda cancelada', auth.uid());
  end loop;
  -- uso do cupom é liberado porque a contagem considera só vendas concluídas

  perform public.log_audit(p_org, 'sale.canceled', 'sale', p_sale::text, jsonb_build_object('reason', p_reason));
end $$;

-- Solicita resgate (debita pontos na hora; código de validação de uso único).
create or replace function public.request_redemption(p_org uuid, p_customer uuid, p_reward uuid, p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_existing public.reward_redemptions;
  v_reward public.reward_catalog;
  v_prog public.loyalty_programs;
  v_balance int;
  v_code text;
  v_red public.reward_redemptions;
  v_is_consumer boolean;
begin
  -- Pode ser feito pela equipe (rewards.operate) ou pelo próprio consumidor vinculado
  v_is_consumer := exists (select 1 from public.customers c join public.consumer_accounts a on a.id = c.consumer_account_id
                           where c.id = p_customer and c.organization_id = p_org and a.user_id = auth.uid());
  if not (public.can_write(p_org, 'rewards.operate') or (v_is_consumer and public.org_access_level(p_org) = 'full')) then
    raise exception 'Sem permissão para resgatar' using errcode = '42501';
  end if;

  select * into v_existing from public.reward_redemptions where organization_id = p_org and idempotency_key = p_idempotency_key;
  if v_existing.id is not null then
    return jsonb_build_object('redemption_id', v_existing.id, 'code', v_existing.code, 'duplicate', true);
  end if;

  perform 1 from public.customers where id = p_customer and organization_id = p_org for update;
  if not found then raise exception 'Cliente não encontrado' using errcode = 'P0001'; end if;

  select * into v_reward from public.reward_catalog where id = p_reward and organization_id = p_org and is_active for update;
  if v_reward.id is null then raise exception 'Recompensa indisponível' using errcode = 'P0001'; end if;
  if v_reward.stock is not null and v_reward.stock <= 0 then raise exception 'Recompensa sem estoque' using errcode = 'P0001'; end if;

  select * into v_prog from public.loyalty_programs where id = v_reward.program_id;
  select coalesce(sum(points), 0) into v_balance from public.reward_transactions where customer_id = p_customer;
  if v_balance < v_reward.points_cost then raise exception 'Saldo de pontos insuficiente' using errcode = 'P0001'; end if;
  if v_reward.points_cost < v_prog.min_redeem_points then raise exception 'Abaixo do mínimo para resgate' using errcode = 'P0001'; end if;

  loop
    v_code := upper(substr(encode(extensions.gen_random_bytes(6), 'hex'), 1, 8));
    exit when not exists (select 1 from public.reward_redemptions where organization_id = p_org and code = v_code);
  end loop;

  insert into public.reward_redemptions (organization_id, customer_id, reward_id, points, code, idempotency_key, expires_at, requested_by)
  values (p_org, p_customer, p_reward, v_reward.points_cost, v_code, p_idempotency_key,
          now() + make_interval(hours => v_prog.redemption_ttl_hours), auth.uid())
  returning * into v_red;

  insert into public.reward_transactions (organization_id, program_id, customer_id, kind, points, redemption_id, description, created_by)
  values (p_org, v_prog.id, p_customer, 'redeem', -v_reward.points_cost, v_red.id, 'Resgate: ' || v_reward.name, auth.uid());

  if v_reward.stock is not null then update public.reward_catalog set stock = stock - 1 where id = v_reward.id; end if;

  perform public.log_audit(p_org, 'redemption.requested', 'redemption', v_red.id::text, jsonb_build_object('points', v_reward.points_cost));
  return jsonb_build_object('redemption_id', v_red.id, 'code', v_code, 'duplicate', false, 'expires_at', v_red.expires_at);
end $$;

-- Valida (consome) o código no balcão. Uso único.
create or replace function public.validate_redemption(p_org uuid, p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_red public.reward_redemptions;
begin
  if not public.can_write(p_org, 'rewards.operate') then
    raise exception 'Sem permissão para validar resgates' using errcode = '42501';
  end if;
  select * into v_red from public.reward_redemptions where organization_id = p_org and code = upper(trim(p_code)) for update;
  if v_red.id is null then raise exception 'Código não encontrado' using errcode = 'P0001'; end if;
  if v_red.status = 'validated' then raise exception 'Código já utilizado em %', to_char(v_red.validated_at, 'DD/MM/YYYY HH24:MI') using errcode = 'P0001'; end if;
  if v_red.status <> 'pending' then raise exception 'Resgate %', v_red.status using errcode = 'P0001'; end if;
  if v_red.expires_at < now() then raise exception 'Código expirado' using errcode = 'P0001'; end if;
  update public.reward_redemptions set status = 'validated', validated_at = now(), validated_by = auth.uid() where id = v_red.id;
  perform public.log_audit(p_org, 'redemption.validated', 'redemption', v_red.id::text, '{}');
  return jsonb_build_object('redemption_id', v_red.id, 'customer_id', v_red.customer_id, 'reward_id', v_red.reward_id, 'points', v_red.points);
end $$;

-- Cancela resgate pendente e devolve os pontos.
create or replace function public.cancel_redemption(p_org uuid, p_redemption uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_red public.reward_redemptions; v_prog uuid;
begin
  if not public.can_write(p_org, 'rewards.operate') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  select * into v_red from public.reward_redemptions where id = p_redemption and organization_id = p_org for update;
  if v_red.id is null then raise exception 'Resgate não encontrado' using errcode = 'P0001'; end if;
  if v_red.status = 'canceled' then return; end if;
  if v_red.status = 'validated' then raise exception 'Resgate já utilizado não pode ser cancelado' using errcode = 'P0001'; end if;
  update public.reward_redemptions set status = 'canceled', canceled_at = now() where id = v_red.id;
  select program_id into v_prog from public.reward_catalog where id = v_red.reward_id;
  insert into public.reward_transactions (organization_id, program_id, customer_id, kind, points, redemption_id, description, created_by)
  values (p_org, v_prog, v_red.customer_id, 'redeem_refund', v_red.points, v_red.id, 'Devolução: resgate cancelado', auth.uid());
  update public.reward_catalog set stock = stock + 1 where id = v_red.reward_id and stock is not null;
  perform public.log_audit(p_org, 'redemption.canceled', 'redemption', v_red.id::text, '{}');
end $$;

-- Expira pontos e cashback vencidos (rodar por agendamento). Idempotente.
create or replace function public.expire_balances(p_org uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c record; v_pts int := 0; v_cb int := 0; v_amount int; v_bal int;
begin
  if auth.uid() is not null and not public.is_platform_admin()
     and (p_org is null or not public.can_write(p_org, 'rewards.manage')) then
    raise exception 'Sem permissão' using errcode = '42501';
  end if;
  -- Pontos: vencidos ainda não consumidos (FIFO simplificado)
  for c in
    select t.customer_id, t.organization_id, t.program_id,
      sum(t.points) filter (where t.kind in ('earn','bonus','referral') and t.expires_at <= now()) as expired_earned,
      -sum(t.points) filter (where t.kind in ('redeem','expire')) - coalesce(sum(t.points) filter (where t.kind = 'redeem_refund'), 0) as consumed
    from public.reward_transactions t
    where (p_org is null or t.organization_id = p_org)
    group by t.customer_id, t.organization_id, t.program_id
  loop
    select coalesce(sum(points), 0) into v_bal from public.reward_transactions where customer_id = c.customer_id;
    v_amount := least(greatest(coalesce(c.expired_earned, 0) - coalesce(c.consumed, 0), 0), greatest(v_bal, 0));
    if v_amount > 0 then
      insert into public.reward_transactions (organization_id, program_id, customer_id, kind, points, description)
      values (c.organization_id, c.program_id, c.customer_id, 'expire', -v_amount, 'Pontos expirados');
      v_pts := v_pts + v_amount;
    end if;
  end loop;
  -- Cashback
  for c in
    select t.customer_id, t.organization_id,
      sum(t.amount_cents) filter (where t.kind = 'credit' and t.expires_at <= now()) as expired_credit,
      -sum(t.amount_cents) filter (where t.kind in ('debit','expire')) - coalesce(sum(t.amount_cents) filter (where t.kind = 'refund'), 0) as consumed
    from public.cashback_transactions t
    where (p_org is null or t.organization_id = p_org)
    group by t.customer_id, t.organization_id
  loop
    select coalesce(sum(amount_cents), 0) into v_bal from public.cashback_transactions where customer_id = c.customer_id;
    v_amount := least(greatest(coalesce(c.expired_credit, 0) - coalesce(c.consumed, 0), 0), greatest(v_bal, 0));
    if v_amount > 0 then
      insert into public.cashback_transactions (organization_id, customer_id, kind, amount_cents, description)
      values (c.organization_id, c.customer_id, 'expire', -v_amount, 'Cashback expirado');
      v_cb := v_cb + v_amount;
    end if;
  end loop;
  return jsonb_build_object('points_expired', v_pts, 'cashback_expired_cents', v_cb);
end $$;

-- Ajuste manual de pontos (sempre com motivo e auditoria).
create or replace function public.adjust_points(p_org uuid, p_customer uuid, p_points int, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare v_prog uuid;
begin
  if not public.can_write(p_org, 'rewards.manage') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if p_points = 0 or length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'Informe pontos e motivo' using errcode = 'P0001'; end if;
  select id into v_prog from public.loyalty_programs where organization_id = p_org;
  if not exists (select 1 from public.customers where id = p_customer and organization_id = p_org) then
    raise exception 'Cliente não encontrado' using errcode = 'P0001';
  end if;
  insert into public.reward_transactions (organization_id, program_id, customer_id, kind, points, description, created_by)
  values (p_org, v_prog, p_customer, 'adjust', p_points, p_reason, auth.uid());
  perform public.log_audit(p_org, 'points.adjusted', 'customer', p_customer::text, jsonb_build_object('points', p_points, 'reason', p_reason));
end $$;

-- Cadastro de cliente com limite do plano e antifraude de indicação.
create or replace function public.create_customer(
  p_org uuid, p_name text, p_phone text default null, p_email text default null, p_birthday date default null,
  p_tags text[] default '{}', p_notes text default '', p_marketing_consent boolean default false, p_referral_code text default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid; v_limit int; v_referrer public.customers;
  v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '');
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
begin
  if not public.can_write(p_org, 'customers.manage') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  v_limit := public.org_feature_limit(p_org, 'limit.customers');
  if v_limit is not null and (select count(*) from public.customers where organization_id = p_org and anonymized_at is null) >= v_limit then
    raise exception 'Limite de clientes do plano atingido (%). Faça upgrade para continuar.', v_limit using errcode = 'P0001';
  end if;
  if v_phone is null and v_email is null then raise exception 'Informe telefone ou e-mail' using errcode = 'P0001'; end if;

  if p_referral_code is not null and length(trim(p_referral_code)) > 0 then
    select * into v_referrer from public.customers where organization_id = p_org and referral_code = lower(trim(p_referral_code));
    if v_referrer.id is null then raise exception 'Código de indicação inválido' using errcode = 'P0001'; end if;
    -- Autoindicação: mesmo telefone/e-mail do indicador
    if (v_phone is not null and v_phone = v_referrer.phone) or (v_email is not null and v_email = lower(v_referrer.email)) then
      raise exception 'Autoindicação não permitida' using errcode = 'P0001';
    end if;
    -- Limite de indicações por indicador em 30 dias (anti-abuso)
    if (select count(*) from public.referrals where referrer_id = v_referrer.id and created_at > now() - interval '30 days') >= 20 then
      raise exception 'Limite de indicações do período atingido' using errcode = 'P0001';
    end if;
  end if;

  insert into public.customers (organization_id, name, phone, email, birthday, tags, notes, marketing_consent, consent_at, referred_by, created_by,
                                source)
  values (p_org, trim(p_name), v_phone, v_email, p_birthday, coalesce(p_tags, '{}'), coalesce(p_notes, ''), p_marketing_consent,
          case when p_marketing_consent then now() end, v_referrer.id, auth.uid(),
          case when v_referrer.id is not null then 'referral' else 'manual' end)
  returning id into v_id;

  if v_referrer.id is not null then
    insert into public.referrals (organization_id, referrer_id, referred_id) values (p_org, v_referrer.id, v_id);
  end if;
  perform public.log_audit(p_org, 'customer.created', 'customer', v_id::text, '{}');
  return v_id;
end $$;

-- LGPD: anonimização (preserva o ledger, remove dados pessoais).
create or replace function public.anonymize_customer(p_org uuid, p_customer uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_write(p_org, 'customers.manage') or public.org_role(p_org) not in ('org_admin', 'manager') then
    raise exception 'Somente administrador ou gestor pode anonimizar' using errcode = '42501';
  end if;
  update public.customers set name = 'Cliente anonimizado', phone = null, email = null, birthday = null, tags = '{}',
    notes = '', marketing_consent = false, consumer_account_id = null, anonymized_at = now()
  where id = p_customer and organization_id = p_org and anonymized_at is null;
  perform public.log_audit(p_org, 'customer.anonymized', 'customer', p_customer::text, '{}');
end $$;

-- ---------------------------------------------------------------------------
-- Portal do consumidor
-- ---------------------------------------------------------------------------
create or replace function public.ensure_consumer_account(p_display_name text default null, p_phone text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_email text;
begin
  if auth.uid() is null then raise exception 'Não autenticado' using errcode = '42501'; end if;
  insert into public.consumer_accounts (user_id, display_name, phone)
  values (auth.uid(), coalesce(p_display_name, ''), nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), ''))
  on conflict (user_id) do update set display_name = coalesce(nullif(excluded.display_name, ''), consumer_accounts.display_name)
  returning id into v_id;
  return v_id;
end $$;

-- Entra no programa de uma empresa (consentimento explícito).
create or replace function public.join_program(p_org_slug text, p_marketing_consent boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_acc public.consumer_accounts; v_org public.organizations; v_email text; v_cust uuid;
begin
  select * into v_acc from public.consumer_accounts where user_id = auth.uid();
  if v_acc.id is null then raise exception 'Crie sua conta de consumidor primeiro' using errcode = 'P0001'; end if;
  select * into v_org from public.organizations where slug = p_org_slug and product = 'business' and status = 'active';
  if v_org.id is null or not exists (select 1 from public.loyalty_programs where organization_id = v_org.id and is_active) then
    raise exception 'Programa não encontrado' using errcode = 'P0001';
  end if;
  select lower(email) into v_email from auth.users where id = auth.uid();
  -- Reaproveita cadastro existente com o mesmo e-mail/telefone, se houver
  select id into v_cust from public.customers
   where organization_id = v_org.id and consumer_account_id is null and anonymized_at is null
     and ((email is not null and lower(email) = v_email) or (phone is not null and phone = v_acc.phone))
   limit 1;
  if v_cust is not null then
    update public.customers set consumer_account_id = v_acc.id, marketing_consent = p_marketing_consent,
      consent_at = case when p_marketing_consent then now() else consent_at end where id = v_cust;
  else
    insert into public.customers (organization_id, consumer_account_id, name, email, phone, source, marketing_consent, consent_at)
    values (v_org.id, v_acc.id, coalesce(nullif(v_acc.display_name, ''), split_part(v_email, '@', 1)), v_email, v_acc.phone,
            'consumer_portal', p_marketing_consent, case when p_marketing_consent then now() end)
    on conflict (organization_id, consumer_account_id) where consumer_account_id is not null do nothing
    returning id into v_cust;
    if v_cust is null then
      select id into v_cust from public.customers where organization_id = v_org.id and consumer_account_id = v_acc.id;
    end if;
  end if;
  return v_cust;
end $$;

-- Equipe localiza o cliente pelo cartão digital (QR) — só se ele participar do programa da empresa.
create or replace function public.find_customer_by_card(p_org uuid, p_card_code text)
returns uuid language sql stable security definer set search_path = public as $$
  select c.id from public.customers c join public.consumer_accounts a on a.id = c.consumer_account_id
  where public.has_permission(p_org, 'rewards.operate') and c.organization_id = p_org and a.card_code = upper(trim(p_card_code))
$$;

-- Programas públicos (vitrine para o consumidor)
create or replace function public.public_programs()
returns table (slug text, trade_name text, segment text, program_name text, points_per_real numeric, is_demo boolean)
language sql stable security definer set search_path = public as $$
  select o.slug, o.trade_name, o.segment, p.name, p.points_per_real, o.is_demo
  from public.organizations o join public.loyalty_programs p on p.organization_id = o.id and p.is_active
  where o.product = 'business' and o.status = 'active'
  order by o.is_demo, o.trade_name
$$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.consumer_accounts enable row level security;
alter table public.customers enable row level security;
alter table public.sales enable row level security;
alter table public.loyalty_programs enable row level security;
alter table public.loyalty_rules enable row level security;
alter table public.loyalty_program_changes enable row level security;
alter table public.reward_catalog enable row level security;
alter table public.reward_redemptions enable row level security;
alter table public.reward_transactions enable row level security;
alter table public.cashback_transactions enable row level security;
alter table public.campaigns enable row level security;
alter table public.coupons enable row level security;
alter table public.coupon_redemptions enable row level security;
alter table public.referrals enable row level security;

create or replace function public.is_my_customer(p_customer uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.customers c join public.consumer_accounts a on a.id = c.consumer_account_id
                 where c.id = p_customer and a.user_id = auth.uid())
$$;

create policy consumer_self on public.consumer_accounts for select using (user_id = auth.uid());
create policy consumer_update_self on public.consumer_accounts for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy customers_read on public.customers for select using (
  public.has_permission(organization_id, 'customers.view') or public.is_my_customer(id));
create policy customers_update on public.customers for update
  using (public.can_write(organization_id, 'customers.manage')) with check (public.can_write(organization_id, 'customers.manage'));
-- insert via create_customer()/join_program()

create policy sales_read on public.sales for select using (
  public.has_permission(organization_id, 'customers.view') or public.is_my_customer(customer_id));

create policy programs_read on public.loyalty_programs for select using (
  public.has_permission(organization_id, 'rewards.view') or public.has_permission(organization_id, 'rewards.operate')
  or exists (select 1 from public.customers c where c.organization_id = loyalty_programs.organization_id and public.is_my_customer(c.id)));
create policy programs_insert on public.loyalty_programs for insert with check (public.can_write(organization_id, 'rewards.manage'));
create policy programs_update on public.loyalty_programs for update
  using (public.can_write(organization_id, 'rewards.manage')) with check (public.can_write(organization_id, 'rewards.manage'));

create policy rules_read on public.loyalty_rules for select using (public.has_permission(organization_id, 'rewards.view'));
create policy rules_write on public.loyalty_rules for all
  using (public.can_write(organization_id, 'rewards.manage')) with check (public.can_write(organization_id, 'rewards.manage'));

create policy program_changes_read on public.loyalty_program_changes for select using (public.has_permission(organization_id, 'rewards.manage'));

create policy catalog_read on public.reward_catalog for select using (
  public.has_permission(organization_id, 'rewards.view') or public.has_permission(organization_id, 'rewards.operate')
  or (is_active and exists (select 1 from public.customers c where c.organization_id = reward_catalog.organization_id and public.is_my_customer(c.id))));
create policy catalog_write on public.reward_catalog for all
  using (public.can_write(organization_id, 'rewards.manage')) with check (public.can_write(organization_id, 'rewards.manage'));

create policy redemptions_read on public.reward_redemptions for select using (
  public.has_permission(organization_id, 'rewards.view') or public.has_permission(organization_id, 'rewards.operate')
  or public.is_my_customer(customer_id));

create policy reward_tx_read on public.reward_transactions for select using (
  public.has_permission(organization_id, 'rewards.view') or public.is_my_customer(customer_id));
create policy cashback_tx_read on public.cashback_transactions for select using (
  public.has_permission(organization_id, 'rewards.view') or public.is_my_customer(customer_id));

create policy campaigns_read on public.campaigns for select using (public.has_permission(organization_id, 'campaigns.view'));
create policy campaigns_write on public.campaigns for all
  using (public.can_write(organization_id, 'campaigns.manage')) with check (public.can_write(organization_id, 'campaigns.manage'));

create policy coupons_read on public.coupons for select using (
  public.has_permission(organization_id, 'campaigns.view') or public.has_permission(organization_id, 'rewards.operate'));
create policy coupons_write on public.coupons for all
  using (public.can_write(organization_id, 'campaigns.manage')) with check (public.can_write(organization_id, 'campaigns.manage'));

create policy coupon_redemptions_read on public.coupon_redemptions for select using (public.has_permission(organization_id, 'campaigns.view'));
create policy referrals_read on public.referrals for select using (
  public.has_permission(organization_id, 'customers.view') or public.is_my_customer(referrer_id));

revoke execute on function public.track_program_change() from public, anon, authenticated;
revoke insert, update, delete on all tables in schema public from anon;
