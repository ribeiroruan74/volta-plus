-- Super Admin: funcionalidades por plano, métricas agregadas de uso, pagamentos e logs da plataforma

create or replace function public.admin_set_plan_feature(p_plan uuid, p_feature text, p_enabled boolean, p_limit int default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Acesso restrito' using errcode = '42501'; end if;
  if p_feature !~ '^(module|limit)\.[a-z0-9_]+$' then raise exception 'Chave inválida' using errcode = 'P0001'; end if;
  if p_enabled then
    insert into plan_features (plan_id, feature_key, enabled, limit_value) values (p_plan, p_feature, true, p_limit)
    on conflict (plan_id, feature_key) do update set enabled = true, limit_value = excluded.limit_value;
  else
    update plan_features set enabled = false where plan_id = p_plan and feature_key = p_feature;
  end if;
  perform log_audit(null, 'admin.plan_feature', 'plan', p_plan::text, jsonb_build_object('feature', p_feature, 'enabled', p_enabled, 'limit', p_limit));
end $$;

-- Volume agregado (sem dados individuais de empresas)
create or replace function public.platform_usage()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Acesso restrito' using errcode = '42501'; end if;
  return jsonb_build_object(
    'past_due', (select count(*) from subscriptions s join organizations o on o.id = s.organization_id where not o.is_demo and s.status in ('past_due','suspended')),
    'campaigns_active', (select count(*) from campaigns c join organizations o on o.id = c.organization_id where not o.is_demo and c.status = 'active'),
    'points_30d', (select coalesce(sum(points), 0) from reward_transactions t join organizations o on o.id = t.organization_id where not o.is_demo and t.kind in ('earn','bonus','referral') and t.created_at > now() - interval '30 days'),
    'redemptions_30d', (select count(*) from reward_redemptions r join organizations o on o.id = r.organization_id where not o.is_demo and r.status = 'validated' and r.validated_at > now() - interval '30 days'),
    'cashback_30d_cents', (select coalesce(sum(amount_cents), 0) from cashback_transactions t join organizations o on o.id = t.organization_id where not o.is_demo and t.kind = 'credit' and t.created_at > now() - interval '30 days'),
    'orders_30d', (select count(*) from orders x join organizations o on o.id = x.organization_id where not o.is_demo and x.created_at > now() - interval '30 days'),
    'quotations_30d', (select count(*) from quotations x join organizations o on o.id = x.organization_id where not o.is_demo and x.created_at > now() - interval '30 days'),
    'consumers', (select count(*) from consumer_accounts));
end $$;

create or replace function public.admin_payments()
returns table (id uuid, organization text, amount_cents int, status text, provider text, is_test boolean, due_date date, paid_at timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Acesso restrito' using errcode = '42501'; end if;
  return query select p.id, o.trade_name, p.amount_cents, p.status, p.provider, p.is_test, p.due_date, p.paid_at, p.created_at
  from payments p join organizations o on o.id = p.organization_id order by p.created_at desc limit 300;
end $$;

-- Logs da plataforma: ações administrativas e eventos de assinatura (não expõe dados operacionais das empresas)
create or replace function public.admin_logs()
returns table (id bigint, organization text, actor text, action text, metadata jsonb, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Acesso restrito' using errcode = '42501'; end if;
  return query select l.id, o.trade_name, p.full_name, l.action, l.metadata, l.created_at
  from audit_logs l left join organizations o on o.id = l.organization_id left join user_profiles p on p.id = l.actor_id
  where l.organization_id is null or l.action like 'admin.%' or l.action like 'subscription.%' or l.action like 'support_access.%' or l.action = 'organization.created'
  order by l.created_at desc limit 300;
end $$;

-- Solicitações internas também em Supply e Industry (planos intermediários e superiores)
insert into plan_features (plan_id, feature_key)
select id, 'module.requests' from plans where (product = 'supply' and code in ('pro','premium')) or (product = 'industry' and code in ('pro','enterprise'))
on conflict do nothing;

-- Cupons visíveis para o consumidor que participa do programa
create or replace function public.my_program_coupons(p_org_slug text)
returns table (code text, benefit_type text, value numeric, min_purchase_cents int, valid_until timestamptz, campaign text, description text)
language sql stable security definer set search_path = public as $$
  select cp.code, cp.benefit_type, cp.value, cp.min_purchase_cents, cp.valid_until, c.name, c.description
  from coupons cp join organizations o on o.id = cp.organization_id left join campaigns c on c.id = cp.campaign_id
  where o.slug = p_org_slug and cp.is_active and (cp.valid_until is null or cp.valid_until > now()) and (cp.valid_from is null or cp.valid_from <= now())
    and coalesce(c.status, 'active') = 'active'
    and exists (select 1 from customers cu join consumer_accounts a on a.id = cu.consumer_account_id where cu.organization_id = o.id and a.user_id = auth.uid())
$$;
