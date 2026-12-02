-- VOLTA+ — indicadores do dashboard Business e formulário de contato público

create or replace function public.business_dashboard(p_org uuid, p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_since timestamptz := now() - make_interval(days => least(greatest(p_days, 7), 365));
  v_fin boolean := public.has_permission(p_org, 'financial.view');
  r jsonb;
begin
  if not public.has_permission(p_org, 'customers.view') and not public.has_permission(p_org, 'rewards.view') then
    raise exception 'Sem permissão' using errcode = '42501';
  end if;
  with cm as (
    select c.id,
      (select count(*) from sales s where s.customer_id = c.id and s.status = 'completed') as n,
      (select max(created_at) from sales s where s.customer_id = c.id and s.status = 'completed') as last_at
    from customers c where c.organization_id = p_org and c.anonymized_at is null
  )
  select jsonb_build_object(
    'period_days', p_days,
    'revenue_cents', case when v_fin then (select coalesce(sum(amount_cents), 0) from sales where organization_id = p_org and status = 'completed' and created_at >= v_since) end,
    'sales_count', (select count(*) from sales where organization_id = p_org and status = 'completed' and created_at >= v_since),
    'customers_total', (select count(*) from cm),
    'customers_active', (select count(*) from cm where last_at >= now() - interval '60 days'),
    'customers_inactive', (select count(*) from cm where n > 0 and last_at < now() - interval '60 days'),
    'customers_never_bought', (select count(*) from cm where n = 0),
    'repurchase_rate', (select case when count(*) filter (where n >= 1) = 0 then null
                         else round(100.0 * count(*) filter (where n >= 2) / count(*) filter (where n >= 1), 1) end from cm),
    'points_distributed', (select coalesce(sum(points), 0) from reward_transactions where organization_id = p_org and kind in ('earn','bonus','referral') and created_at >= v_since),
    'redemptions', (select count(*) from reward_redemptions where organization_id = p_org and status in ('pending','validated') and created_at >= v_since),
    'cashback_granted_cents', (select coalesce(sum(amount_cents), 0) from cashback_transactions where organization_id = p_org and kind = 'credit' and created_at >= v_since),
    'campaigns_active', (select count(*) from campaigns where organization_id = p_org and status = 'active'),
    'series', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date,
                  'revenue_cents', case when v_fin then coalesce(x.rev, 0) end, 'sales', coalesce(x.n, 0)) order by d), '[]'::jsonb)
               from generate_series(date_trunc('day', v_since), date_trunc('day', now()), interval '1 day') d
               left join (select date_trunc('day', created_at) as day, sum(amount_cents) rev, count(*) n
                          from sales where organization_id = p_org and status = 'completed' and created_at >= v_since group by 1) x on x.day = d)
  ) into r;
  return r;
end $$;

-- Contato público (landing). Sem leitura pública; só a equipe VOLTA+.
create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 120),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  company text,
  profile text check (profile in ('business', 'supply', 'industry', 'other')),
  message text not null check (length(trim(message)) between 10 and 4000),
  created_at timestamptz not null default now(),
  handled_at timestamptz
);
alter table public.contact_messages enable row level security;
create policy contact_admin_read on public.contact_messages for select using (public.is_platform_admin());
create policy contact_admin_update on public.contact_messages for update using (public.is_platform_admin()) with check (public.is_platform_admin());

-- Envio com limite simples por e-mail (anti-spam): máx. 3 por hora.
create or replace function public.submit_contact(p_name text, p_email text, p_company text, p_profile text, p_message text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.contact_messages where lower(email) = lower(trim(p_email)) and created_at > now() - interval '1 hour') >= 3 then
    raise exception 'Muitas mensagens em pouco tempo. Tente novamente mais tarde.' using errcode = 'P0001';
  end if;
  insert into public.contact_messages (name, email, company, profile, message)
  values (trim(p_name), lower(trim(p_email)), nullif(trim(p_company), ''), p_profile, trim(p_message));
end $$;
grant execute on function public.submit_contact(text, text, text, text, text) to anon, authenticated;

-- Auditoria de exportações de dados pessoais (LGPD)
create or replace function public.log_data_export(p_org uuid, p_entity text, p_rows int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_permission(p_org, p_entity || '.export') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  perform public.log_audit(p_org, 'data.exported', p_entity, null, jsonb_build_object('rows', p_rows));
end $$;
