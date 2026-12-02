-- VOLTA+ — Fase 1: Fundação
-- Multi-tenancy, papéis, permissões, planos, assinaturas, auditoria e suporte assistido.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------------
create type public.product_type as enum ('business', 'supply', 'industry');
create type public.org_status as enum ('active', 'suspended', 'canceled');
create type public.member_status as enum ('active', 'invited', 'disabled');
create type public.subscription_status as enum ('trialing', 'active', 'past_due', 'suspended', 'canceled');
create type public.billing_cycle as enum ('monthly', 'yearly');
create type public.access_level as enum ('full', 'limited', 'blocked');

-- ---------------------------------------------------------------------------
-- Perfis de usuário (1:1 com auth.users)
-- ---------------------------------------------------------------------------
create table public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text,
  avatar_url text,
  is_platform_admin boolean not null default false,
  last_organization_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Catálogo de papéis e permissões
-- ---------------------------------------------------------------------------
create table public.roles (
  key text primary key,
  name text not null,
  scope text not null check (scope in ('platform', 'organization', 'consumer')),
  description text not null default '',
  sort_order int not null default 0
);

create table public.permissions (
  key text primary key,
  description text not null,
  is_financial boolean not null default false
);

create table public.role_permissions (
  role_key text not null references public.roles(key) on delete cascade,
  permission_key text not null references public.permissions(key) on delete cascade,
  primary key (role_key, permission_key)
);

-- ---------------------------------------------------------------------------
-- Planos
-- ---------------------------------------------------------------------------
create table public.plans (
  id uuid primary key default gen_random_uuid(),
  product public.product_type not null,
  code text not null,
  name text not null,
  description text not null default '',
  price_monthly_cents int not null check (price_monthly_cents >= 0),
  price_yearly_cents int not null check (price_yearly_cents >= 0),
  is_custom_pricing boolean not null default false,
  trial_days int not null default 14 check (trial_days between 0 and 90),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product, code)
);

create table public.plan_features (
  plan_id uuid not null references public.plans(id) on delete cascade,
  feature_key text not null,
  enabled boolean not null default true,
  limit_value int,          -- null = ilimitado
  primary key (plan_id, feature_key)
);

-- ---------------------------------------------------------------------------
-- Organizações
-- ---------------------------------------------------------------------------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  product public.product_type not null,
  trade_name text not null check (length(trim(trade_name)) between 2 and 120),
  legal_name text,
  cnpj text check (cnpj is null or cnpj ~ '^[0-9]{14}$'),
  segment text,
  address jsonb not null default '{}'::jsonb,
  logo_url text,
  commercial_info jsonb not null default '{}'::jsonb,
  settings jsonb not null default '{}'::jsonb,
  status public.org_status not null default 'active',
  is_demo boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cnpj_required_for_b2b check (product = 'business' or cnpj is not null or is_demo)
);
create unique index organizations_cnpj_product_uniq on public.organizations (cnpj, product) where cnpj is not null;

alter table public.user_profiles
  add constraint user_profiles_last_org_fk foreign key (last_organization_id)
  references public.organizations(id) on delete set null;

create table public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role_key text not null references public.roles(key),
  status public.member_status not null default 'active',
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, user_id)
);
alter table public.organization_members add constraint organization_members_profile_fk
  foreign key (user_id) references public.user_profiles(id) on delete cascade;
create index organization_members_user_idx on public.organization_members (user_id) where status = 'active';

create table public.organization_invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role_key text not null references public.roles(key),
  token_hash text not null unique,
  invited_by uuid references auth.users(id) on delete set null,
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  accepted_by uuid references auth.users(id) on delete set null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index organization_invitations_org_idx on public.organization_invitations (organization_id);

-- ---------------------------------------------------------------------------
-- Assinaturas e pagamentos
-- ---------------------------------------------------------------------------
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations(id) on delete cascade,
  plan_id uuid not null references public.plans(id),
  status public.subscription_status not null default 'trialing',
  billing_cycle public.billing_cycle not null default 'monthly',
  price_cents int not null check (price_cents >= 0),
  trial_ends_at timestamptz,
  current_period_start timestamptz not null default now(),
  current_period_end timestamptz not null,
  past_due_since timestamptz,
  cancel_at_period_end boolean not null default false,
  canceled_at timestamptz,
  provider text not null default 'test' check (provider in ('test', 'asaas', 'mercadopago')),
  provider_customer_id text,
  provider_subscription_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.subscription_events (
  id bigint generated always as identity primary key,
  subscription_id uuid not null references public.subscriptions(id) on delete cascade,
  event_type text not null,
  from_plan_id uuid references public.plans(id),
  to_plan_id uuid references public.plans(id),
  from_status public.subscription_status,
  to_status public.subscription_status,
  actor_id uuid references auth.users(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index subscription_events_sub_idx on public.subscription_events (subscription_id, created_at desc);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  amount_cents int not null check (amount_cents >= 0),
  status text not null check (status in ('pending', 'paid', 'failed', 'refunded', 'canceled')),
  provider text not null default 'test',
  provider_payment_id text,
  idempotency_key text not null unique,
  is_test boolean not null default true,
  due_date date not null,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index payments_org_idx on public.payments (organization_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Auditoria (append-only)
-- ---------------------------------------------------------------------------
create table public.audit_logs (
  id bigint generated always as identity primary key,
  organization_id uuid references public.organizations(id) on delete set null,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  via_support_access boolean not null default false,
  created_at timestamptz not null default now()
);
create index audit_logs_org_idx on public.audit_logs (organization_id, created_at desc);
create index audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Notificações e suporte
-- ---------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete cascade,
  kind text not null default 'info' check (kind in ('info', 'success', 'warning', 'critical')),
  title text not null,
  body text not null default '',
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  opened_by uuid references auth.users(id) on delete set null,
  subject text not null check (length(trim(subject)) between 3 and 200),
  body text not null default '',
  status text not null default 'open' check (status in ('open', 'in_progress', 'waiting_customer', 'resolved', 'closed')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  assigned_to uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index support_tickets_org_idx on public.support_tickets (organization_id, created_at desc);

create table public.support_ticket_messages (
  id bigint generated always as identity primary key,
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  author_id uuid references auth.users(id) on delete set null,
  from_platform boolean not null default false,
  body text not null check (length(trim(body)) > 0),
  created_at timestamptz not null default now()
);

-- Acesso administrativo assistido: o admin da empresa autoriza explicitamente,
-- com prazo, e todo acesso fica auditado.
create table public.support_access_grants (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  granted_by uuid not null references auth.users(id) on delete cascade,
  granted_to uuid not null references auth.users(id) on delete cascade,
  reason text not null check (length(trim(reason)) >= 5),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint support_grant_max_window check (expires_at <= created_at + interval '72 hours')
);
create index support_access_grants_lookup on public.support_access_grants (organization_id, granted_to);

-- ---------------------------------------------------------------------------
-- Funções de autorização (SECURITY DEFINER evita recursão de RLS)
-- ---------------------------------------------------------------------------
create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_platform_admin from public.user_profiles where id = auth.uid()), false)
$$;

create or replace function public.is_org_member(p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id = p_org and m.user_id = auth.uid() and m.status = 'active'
  )
$$;

create or replace function public.has_support_access(p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_platform_admin() and exists (
    select 1 from public.support_access_grants g
    where g.organization_id = p_org and g.granted_to = auth.uid()
      and g.revoked_at is null and g.expires_at > now()
  )
$$;

create or replace function public.org_role(p_org uuid)
returns text language sql stable security definer set search_path = public as $$
  select m.role_key from public.organization_members m
  where m.organization_id = p_org and m.user_id = auth.uid() and m.status = 'active'
$$;

-- Permissão efetiva do usuário atual na organização.
-- Suporte assistido recebe apenas permissões de leitura não financeiras.
create or replace function public.has_permission(p_org uuid, p_permission text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.organization_members m
    join public.role_permissions rp on rp.role_key = m.role_key
    where m.organization_id = p_org and m.user_id = auth.uid()
      and m.status = 'active' and rp.permission_key = p_permission
  )
  or (
    public.has_support_access(p_org)
    and p_permission like '%.view'
    and not exists (select 1 from public.permissions p where p.key = p_permission and p.is_financial)
  )
$$;

create or replace function public.can_read_org(p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_org_member(p_org) or public.has_support_access(p_org)
$$;

-- Nível de acesso pela situação da assinatura (bloqueio gradual).
create or replace function public.org_access_level(p_org uuid)
returns public.access_level language sql stable security definer set search_path = public as $$
  select case
    when o.status <> 'active' then 'blocked'::public.access_level
    when s.id is null then 'blocked'
    when s.status = 'trialing' and s.trial_ends_at > now() then 'full'
    when s.status = 'trialing' then 'limited'
    when s.status = 'active' then 'full'
    when s.status = 'past_due' and s.past_due_since > now() - interval '7 days' then 'full'
    when s.status = 'past_due' and s.past_due_since > now() - interval '21 days' then 'limited'
    else 'blocked'
  end
  from public.organizations o
  left join public.subscriptions s on s.organization_id = o.id
  where o.id = p_org
$$;

-- Recurso liberado pelo plano + assinatura com acesso.
create or replace function public.org_has_feature(p_org uuid, p_feature text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select pf.enabled
    from public.subscriptions s
    join public.plan_features pf on pf.plan_id = s.plan_id and pf.feature_key = p_feature
    where s.organization_id = p_org
  ), false) and public.org_access_level(p_org) <> 'blocked'
$$;

create or replace function public.org_feature_limit(p_org uuid, p_feature text)
returns int language sql stable security definer set search_path = public as $$
  select pf.limit_value
  from public.subscriptions s
  join public.plan_features pf on pf.plan_id = s.plan_id and pf.feature_key = p_feature
  where s.organization_id = p_org
$$;

-- Escrita exige permissão + acesso pleno da assinatura.
create or replace function public.can_write(p_org uuid, p_permission text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_permission(p_org, p_permission)
     and public.org_access_level(p_org) = 'full'
     and not public.has_support_access(p_org) -- suporte nunca escreve
$$;

-- ---------------------------------------------------------------------------
-- Auditoria
-- ---------------------------------------------------------------------------
create or replace function public.log_audit(
  p_org uuid, p_action text, p_entity text, p_entity_id text, p_metadata jsonb default '{}'::jsonb
) returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_logs (organization_id, actor_id, action, entity, entity_id, metadata, via_support_access)
  values (p_org, auth.uid(), p_action, p_entity, p_entity_id, coalesce(p_metadata, '{}'::jsonb),
          p_org is not null and not public.is_org_member(p_org) and public.has_support_access(p_org));
end $$;

create or replace function public.prevent_mutation()
returns trigger language plpgsql as $$
begin
  raise exception 'Registro imutável: % não permite %', tg_table_name, tg_op using errcode = '42501';
end $$;

create trigger audit_logs_immutable before update or delete on public.audit_logs
  for each row execute function public.prevent_mutation();

-- updated_at
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create trigger t_user_profiles_touch before update on public.user_profiles for each row execute function public.touch_updated_at();
create trigger t_organizations_touch before update on public.organizations for each row execute function public.touch_updated_at();
create trigger t_members_touch before update on public.organization_members for each row execute function public.touch_updated_at();
create trigger t_plans_touch before update on public.plans for each row execute function public.touch_updated_at();
create trigger t_subscriptions_touch before update on public.subscriptions for each row execute function public.touch_updated_at();
create trigger t_tickets_touch before update on public.support_tickets for each row execute function public.touch_updated_at();

-- Impede que o usuário se promova a admin da plataforma pelo próprio perfil.
create or replace function public.guard_profile_update()
returns trigger language plpgsql set search_path = public as $$
begin
  -- Trigger sem SECURITY DEFINER: current_user é o papel da requisição.
  if new.is_platform_admin is distinct from old.is_platform_admin
     and current_user in ('anon', 'authenticated') then
    raise exception 'Somente a operação VOLTA+ altera administradores da plataforma' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger t_user_profiles_guard before update on public.user_profiles
  for each row execute function public.guard_profile_update();

-- Cria o perfil quando um usuário se cadastra no Supabase Auth.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.user_profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- RPCs de negócio (transacionais)
-- ---------------------------------------------------------------------------
create or replace function public.slugify(p text)
returns text language sql immutable as $$
  select trim(both '-' from regexp_replace(
    lower(translate(p, 'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
                       'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn')),
    '[^a-z0-9]+', '-', 'g'))
$$;

create or replace function public.create_organization(
  p_product public.product_type,
  p_trade_name text,
  p_legal_name text default null,
  p_cnpj text default null,
  p_segment text default null,
  p_plan_code text default 'start'
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_org uuid;
  v_plan public.plans;
  v_slug text;
  v_base text;
  v_n int := 1;
  v_cnpj text := nullif(regexp_replace(coalesce(p_cnpj, ''), '\D', '', 'g'), '');
begin
  if v_uid is null then raise exception 'Não autenticado' using errcode = '42501'; end if;
  if (select count(*) from public.organization_members where user_id = v_uid and role_key = 'org_admin') >= 10 then
    raise exception 'Limite de organizações por usuário atingido' using errcode = 'P0001';
  end if;

  select * into v_plan from public.plans where product = p_product and code = p_plan_code and is_active;
  if v_plan.id is null then raise exception 'Plano inválido para o produto' using errcode = 'P0001'; end if;

  v_base := coalesce(nullif(public.slugify(p_trade_name), ''), 'empresa');
  v_slug := v_base;
  while exists (select 1 from public.organizations where slug = v_slug) loop
    v_n := v_n + 1; v_slug := v_base || '-' || v_n;
  end loop;

  insert into public.organizations (slug, product, trade_name, legal_name, cnpj, segment, created_by)
  values (v_slug, p_product, trim(p_trade_name), nullif(trim(p_legal_name), ''), v_cnpj, nullif(trim(p_segment), ''), v_uid)
  returning id into v_org;

  insert into public.organization_members (organization_id, user_id, role_key)
  values (v_org, v_uid, 'org_admin');

  insert into public.subscriptions (organization_id, plan_id, status, price_cents, trial_ends_at, current_period_end)
  values (v_org, v_plan.id, 'trialing', v_plan.price_monthly_cents,
          now() + make_interval(days => v_plan.trial_days),
          now() + make_interval(days => greatest(v_plan.trial_days, 1)));

  insert into public.subscription_events (subscription_id, event_type, to_plan_id, to_status, actor_id)
  select id, 'trial_started', v_plan.id, 'trialing', v_uid from public.subscriptions where organization_id = v_org;

  update public.user_profiles set last_organization_id = v_org where id = v_uid;

  perform public.log_audit(v_org, 'organization.created', 'organization', v_org::text,
    jsonb_build_object('product', p_product, 'plan', p_plan_code));
  return v_org;
end $$;

create or replace function public.invite_member(p_org uuid, p_email text, p_role text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_token text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if not public.can_write(p_org, 'members.manage') then
    raise exception 'Sem permissão para convidar membros' using errcode = '42501';
  end if;
  if not exists (select 1 from public.roles where key = p_role and scope = 'organization') then
    raise exception 'Papel inválido' using errcode = 'P0001';
  end if;
  if p_role = 'org_admin' and public.org_role(p_org) <> 'org_admin' then
    raise exception 'Somente administradores podem convidar administradores' using errcode = '42501';
  end if;
  insert into public.organization_invitations (organization_id, email, role_key, token_hash, invited_by)
  values (p_org, lower(trim(p_email)), p_role, encode(extensions.digest(v_token, 'sha256'), 'hex'), auth.uid());
  perform public.log_audit(p_org, 'member.invited', 'invitation', lower(trim(p_email)), jsonb_build_object('role', p_role));
  return v_token; -- devolvido uma única vez; só o hash fica no banco
end $$;

create or replace function public.accept_invitation(p_token text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_inv public.organization_invitations;
  v_email text;
begin
  if auth.uid() is null then raise exception 'Não autenticado' using errcode = '42501'; end if;
  select * into v_inv from public.organization_invitations
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
   for update;
  if v_inv.id is null or v_inv.accepted_at is not null or v_inv.revoked_at is not null or v_inv.expires_at < now() then
    raise exception 'Convite inválido ou expirado' using errcode = 'P0001';
  end if;
  select lower(email) into v_email from auth.users where id = auth.uid();
  if v_email is distinct from v_inv.email then
    raise exception 'Este convite foi enviado para outro e-mail' using errcode = '42501';
  end if;
  insert into public.organization_members (organization_id, user_id, role_key, invited_by)
  values (v_inv.organization_id, auth.uid(), v_inv.role_key, v_inv.invited_by)
  on conflict (organization_id, user_id) do update set role_key = excluded.role_key, status = 'active';
  update public.organization_invitations set accepted_at = now(), accepted_by = auth.uid() where id = v_inv.id;
  perform public.log_audit(v_inv.organization_id, 'member.joined', 'member', auth.uid()::text, '{}');
  return v_inv.organization_id;
end $$;

create or replace function public.update_member_role(p_org uuid, p_user uuid, p_role text, p_status public.member_status default 'active')
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_write(p_org, 'members.manage') then
    raise exception 'Sem permissão' using errcode = '42501';
  end if;
  if not exists (select 1 from public.roles where key = p_role and scope = 'organization') then
    raise exception 'Papel inválido' using errcode = 'P0001';
  end if;
  -- Nunca deixar a organização sem administrador ativo
  if (select role_key from public.organization_members where organization_id = p_org and user_id = p_user) = 'org_admin'
     and (p_role <> 'org_admin' or p_status <> 'active')
     and (select count(*) from public.organization_members where organization_id = p_org and role_key = 'org_admin' and status = 'active') <= 1 then
    raise exception 'A organização precisa de ao menos um administrador ativo' using errcode = 'P0001';
  end if;
  update public.organization_members set role_key = p_role, status = p_status
   where organization_id = p_org and user_id = p_user;
  perform public.log_audit(p_org, 'member.updated', 'member', p_user::text, jsonb_build_object('role', p_role, 'status', p_status));
end $$;

create or replace function public.grant_support_access(p_org uuid, p_to uuid, p_reason text, p_hours int default 24)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if public.org_role(p_org) is distinct from 'org_admin' then
    raise exception 'Somente o administrador da empresa autoriza acesso de suporte' using errcode = '42501';
  end if;
  if not exists (select 1 from public.user_profiles where id = p_to and is_platform_admin) then
    raise exception 'Destinatário não é da equipe VOLTA+' using errcode = 'P0001';
  end if;
  insert into public.support_access_grants (organization_id, granted_by, granted_to, reason, expires_at)
  values (p_org, auth.uid(), p_to, p_reason, now() + make_interval(hours => least(greatest(p_hours, 1), 72)))
  returning id into v_id;
  perform public.log_audit(p_org, 'support_access.granted', 'support_access', v_id::text, jsonb_build_object('hours', p_hours, 'reason', p_reason));
  return v_id;
end $$;

-- Métricas do SaaS — somente Super Admin.
create or replace function public.platform_metrics()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.is_platform_admin() then raise exception 'Acesso restrito' using errcode = '42501'; end if;
  select jsonb_build_object(
    'organizations_total', (select count(*) from organizations where not is_demo),
    'organizations_active', (select count(*) from organizations o join subscriptions s on s.organization_id = o.id
                              where not o.is_demo and s.status in ('active', 'trialing', 'past_due')),
    'organizations_canceled', (select count(*) from organizations o join subscriptions s on s.organization_id = o.id
                              where not o.is_demo and s.status = 'canceled'),
    'trialing', (select count(*) from subscriptions s join organizations o on o.id = s.organization_id where not o.is_demo and s.status = 'trialing'),
    'mrr_cents', (select coalesce(sum(case when s.billing_cycle = 'yearly' then s.price_cents / 12 else s.price_cents end), 0)
                  from subscriptions s join organizations o on o.id = s.organization_id
                  where not o.is_demo and s.status in ('active', 'past_due')),
    'new_last_30d', (select count(*) from organizations where not is_demo and created_at > now() - interval '30 days'),
    'canceled_last_30d', (select count(*) from subscriptions s join organizations o on o.id = s.organization_id
                          where not o.is_demo and s.canceled_at > now() - interval '30 days'),
    'active_users_30d', (select count(distinct user_id) from organization_members where status = 'active'),
    'plan_distribution', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select p.product, p.code, p.name, count(s.id) as total
        from plans p left join subscriptions s on s.plan_id = p.id and s.status <> 'canceled'
          and s.organization_id in (select id from organizations where not is_demo)
        group by p.product, p.code, p.name, p.sort_order order by p.product, p.sort_order) x)
  ) into r;
  return r;
end $$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.user_profiles enable row level security;
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.plans enable row level security;
alter table public.plan_features enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.organization_invitations enable row level security;
alter table public.subscriptions enable row level security;
alter table public.subscription_events enable row level security;
alter table public.payments enable row level security;
alter table public.audit_logs enable row level security;
alter table public.notifications enable row level security;
alter table public.support_tickets enable row level security;
alter table public.support_ticket_messages enable row level security;
alter table public.support_access_grants enable row level security;

-- Catálogos públicos (somente leitura)
create policy roles_read on public.roles for select using (true);
create policy permissions_read on public.permissions for select using (true);
create policy role_permissions_read on public.role_permissions for select using (true);
create policy plans_read on public.plans for select using (is_active or public.is_platform_admin());
create policy plans_admin on public.plans for all using (public.is_platform_admin()) with check (public.is_platform_admin());
create policy plan_features_read on public.plan_features for select using (true);
create policy plan_features_admin on public.plan_features for all using (public.is_platform_admin()) with check (public.is_platform_admin());

-- Perfis: o próprio usuário, colegas de organização (nome) e Super Admin
create policy profiles_self on public.user_profiles for select using (
  id = auth.uid() or public.is_platform_admin() or exists (
    select 1 from public.organization_members a
    join public.organization_members b on a.organization_id = b.organization_id
    where a.user_id = auth.uid() and a.status = 'active' and b.user_id = user_profiles.id));
create policy profiles_update_self on public.user_profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- Organizações
create policy orgs_read on public.organizations for select using (public.can_read_org(id) or public.is_platform_admin());
create policy orgs_update on public.organizations for update using (public.can_write(id, 'org.manage')) with check (public.can_write(id, 'org.manage'));
-- Criação somente via create_organization(); sem insert direto.

create policy members_read on public.organization_members for select using (public.can_read_org(organization_id) or public.is_platform_admin());
-- Alterações somente via RPC.

create policy invitations_read on public.organization_invitations for select using (public.has_permission(organization_id, 'members.manage'));
create policy invitations_revoke on public.organization_invitations for update
  using (public.can_write(organization_id, 'members.manage')) with check (public.can_write(organization_id, 'members.manage'));

-- Assinaturas e pagamentos: dados financeiros
create policy subscriptions_read on public.subscriptions for select using (
  public.has_permission(organization_id, 'billing.view') or public.is_platform_admin()
  or public.is_org_member(organization_id)); -- status do plano precisa ser visível p/ navegação
create policy subscription_events_read on public.subscription_events for select using (
  public.is_platform_admin() or exists (select 1 from public.subscriptions s where s.id = subscription_id and public.has_permission(s.organization_id, 'billing.view')));
create policy payments_read on public.payments for select using (public.has_permission(organization_id, 'billing.view') or public.is_platform_admin());

-- Auditoria
create policy audit_read on public.audit_logs for select using (
  (organization_id is not null and public.has_permission(organization_id, 'audit.view')) or public.is_platform_admin());

-- Notificações
create policy notifications_own on public.notifications for select using (user_id = auth.uid());
create policy notifications_mark_read on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Suporte
create policy tickets_read on public.support_tickets for select using (public.is_org_member(organization_id) or public.is_platform_admin());
create policy tickets_create on public.support_tickets for insert with check (public.is_org_member(organization_id) and opened_by = auth.uid());
create policy tickets_update_platform on public.support_tickets for update using (public.is_platform_admin()) with check (public.is_platform_admin());
create policy ticket_msgs_read on public.support_ticket_messages for select using (
  exists (select 1 from public.support_tickets t where t.id = ticket_id and (public.is_org_member(t.organization_id) or public.is_platform_admin())));
create policy ticket_msgs_create on public.support_ticket_messages for insert with check (
  author_id = auth.uid() and exists (select 1 from public.support_tickets t where t.id = ticket_id
    and (public.is_org_member(t.organization_id) or public.is_platform_admin())));

create policy support_grants_read on public.support_access_grants for select using (
  public.org_role(organization_id) = 'org_admin' or granted_to = auth.uid());
create policy support_grants_revoke on public.support_access_grants for update using (
  public.org_role(organization_id) = 'org_admin') with check (public.org_role(organization_id) = 'org_admin');

-- Escrita direta bloqueada para anon em tudo
revoke insert, update, delete on all tables in schema public from anon;
