-- VOLTA+ — Assinaturas em MODO DE TESTE.
-- Nenhuma cobrança real acontece aqui. Com credenciais do Asaas/Mercado Pago,
-- o checkout real roda numa Edge Function e confirma via webhook (ver docs/INTEGRACOES.md).

create or replace function public.change_plan(p_org uuid, p_plan_code text, p_cycle public.billing_cycle default 'monthly')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_sub public.subscriptions; v_org public.organizations; v_plan public.plans;
  v_price int; v_members int; v_lim int; v_customers int; v_event text; v_old_plan uuid;
begin
  if not public.has_permission(p_org, 'billing.manage') or not public.is_org_member(p_org) then
    raise exception 'Sem permissão para alterar a assinatura' using errcode = '42501';
  end if;
  select * into v_org from public.organizations where id = p_org;
  select * into v_sub from public.subscriptions where organization_id = p_org for update;
  select * into v_plan from public.plans where product = v_org.product and code = p_plan_code and is_active;
  if v_plan.id is null then raise exception 'Plano inválido' using errcode = 'P0001'; end if;
  v_old_plan := v_sub.plan_id;

  -- Downgrade só se o uso atual couber nos limites do novo plano
  select limit_value into v_lim from public.plan_features where plan_id = v_plan.id and feature_key = 'limit.members';
  select count(*) into v_members from public.organization_members where organization_id = p_org and status = 'active';
  if v_lim is not null and v_members > v_lim then
    raise exception 'O plano % permite % usuários e sua equipe tem %. Desative membros antes.', v_plan.name, v_lim, v_members using errcode = 'P0001';
  end if;
  select limit_value into v_lim from public.plan_features where plan_id = v_plan.id and feature_key = 'limit.customers';
  select count(*) into v_customers from public.customers where organization_id = p_org and anonymized_at is null;
  if v_lim is not null and v_customers > v_lim then
    raise exception 'O plano % permite % clientes e você tem %.', v_plan.name, v_lim, v_customers using errcode = 'P0001';
  end if;

  v_price := case when p_cycle = 'yearly' then v_plan.price_yearly_cents else v_plan.price_monthly_cents end;
  v_event := case when v_plan.price_monthly_cents > (select price_monthly_cents from public.plans where id = v_sub.plan_id) then 'upgraded'
                  when v_plan.id = v_sub.plan_id then 'cycle_changed' else 'downgraded' end;

  update public.subscriptions set
    plan_id = v_plan.id, billing_cycle = p_cycle, price_cents = v_price,
    status = (case when status = 'trialing' and trial_ends_at > now() then 'trialing' else 'active' end)::public.subscription_status,
    past_due_since = null, cancel_at_period_end = false, canceled_at = null,
    current_period_start = case when status = 'trialing' and trial_ends_at > now() then current_period_start else now() end,
    current_period_end = case when status = 'trialing' and trial_ends_at > now() then current_period_end
                              else now() + case when p_cycle = 'yearly' then interval '1 year' else interval '1 month' end end
  where id = v_sub.id returning * into v_sub;

  insert into public.subscription_events (subscription_id, event_type, from_plan_id, to_plan_id, to_status, actor_id, metadata)
  values (v_sub.id, v_event, v_old_plan,
          v_plan.id, v_sub.status, auth.uid(), jsonb_build_object('cycle', p_cycle, 'mode', 'test'));

  if v_sub.status = 'active' then
    insert into public.payments (organization_id, subscription_id, amount_cents, status, provider, idempotency_key, is_test, due_date, paid_at)
    values (p_org, v_sub.id, v_price, 'paid', 'test', 'test-' || v_sub.id || '-' || extract(epoch from now())::bigint, true, current_date, now());
  end if;

  perform public.log_audit(p_org, 'subscription.' || v_event, 'subscription', v_sub.id::text,
    jsonb_build_object('plan', p_plan_code, 'cycle', p_cycle, 'mode', 'test'));
  return jsonb_build_object('status', v_sub.status, 'plan', p_plan_code, 'test_mode', true);
end $$;

create or replace function public.cancel_subscription(p_org uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_sub public.subscriptions;
begin
  if not public.has_permission(p_org, 'billing.manage') or not public.is_org_member(p_org) then
    raise exception 'Sem permissão' using errcode = '42501';
  end if;
  update public.subscriptions set cancel_at_period_end = true where organization_id = p_org returning * into v_sub;
  insert into public.subscription_events (subscription_id, event_type, actor_id, metadata)
  values (v_sub.id, 'cancel_requested', auth.uid(), jsonb_build_object('reason', p_reason));
  perform public.log_audit(p_org, 'subscription.cancel_requested', 'subscription', v_sub.id::text, jsonb_build_object('reason', p_reason));
end $$;

create or replace function public.resume_subscription(p_org uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_sub public.subscriptions;
begin
  if not public.has_permission(p_org, 'billing.manage') or not public.is_org_member(p_org) then
    raise exception 'Sem permissão' using errcode = '42501';
  end if;
  update public.subscriptions set cancel_at_period_end = false where organization_id = p_org returning * into v_sub;
  insert into public.subscription_events (subscription_id, event_type, actor_id) values (v_sub.id, 'cancel_reverted', auth.uid());
  perform public.log_audit(p_org, 'subscription.resumed', 'subscription', v_sub.id::text, '{}');
end $$;

-- Rotina de ciclo (agendada): fim de trial, inadimplência, cancelamentos no fim do período.
create or replace function public.run_billing_cycle()
returns jsonb language plpgsql security definer set search_path = public as $$
declare n_trial int; n_cancel int; n_susp int;
begin
  with u as (update public.subscriptions set status = 'past_due', past_due_since = trial_ends_at
             where status = 'trialing' and trial_ends_at < now() returning 1) select count(*) into n_trial from u;
  with u as (update public.subscriptions set status = 'canceled', canceled_at = now()
             where cancel_at_period_end and current_period_end < now() and status <> 'canceled' returning 1) select count(*) into n_cancel from u;
  with u as (update public.subscriptions set status = 'suspended'
             where status = 'past_due' and past_due_since < now() - interval '21 days' returning 1) select count(*) into n_susp from u;
  return jsonb_build_object('trials_ended', n_trial, 'canceled', n_cancel, 'suspended', n_susp);
end $$;
revoke execute on function public.run_billing_cycle() from public, anon, authenticated;

-- Super Admin: ajuste manual de status (sempre auditado)
create or replace function public.admin_set_subscription(p_org uuid, p_status public.subscription_status, p_trial_days int default null, p_reason text default '')
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Acesso restrito' using errcode = '42501'; end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'Informe o motivo' using errcode = 'P0001'; end if;
  update public.subscriptions set status = p_status,
    trial_ends_at = case when p_trial_days is not null then now() + make_interval(days => p_trial_days) else trial_ends_at end,
    past_due_since = case when p_status = 'past_due' then coalesce(past_due_since, now()) else null end,
    canceled_at = case when p_status = 'canceled' then now() else null end
  where organization_id = p_org;
  perform public.log_audit(p_org, 'admin.subscription_changed', 'subscription', p_org::text,
    jsonb_build_object('status', p_status, 'trial_days', p_trial_days, 'reason', p_reason));
end $$;

-- LGPD: exportação dos dados da organização (somente administrador)
create or replace function public.export_organization_data(p_org uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  if public.org_role(p_org) is distinct from 'org_admin' then raise exception 'Somente o administrador exporta os dados' using errcode = '42501'; end if;
  select jsonb_build_object(
    'exported_at', now(),
    'organization', (select to_jsonb(o) from organizations o where id = p_org),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('user_id', m.user_id, 'role', m.role_key, 'status', m.status, 'name', p.full_name)), '[]') from organization_members m join user_profiles p on p.id = m.user_id where m.organization_id = p_org),
    'customers', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from customers c where c.organization_id = p_org),
    'sales', (select coalesce(jsonb_agg(to_jsonb(s)), '[]') from sales s where s.organization_id = p_org),
    'reward_transactions', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from reward_transactions t where t.organization_id = p_org),
    'cashback_transactions', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from cashback_transactions t where t.organization_id = p_org),
    'redemptions', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from reward_redemptions t where t.organization_id = p_org),
    'campaigns', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from campaigns t where t.organization_id = p_org),
    'coupons', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from coupons t where t.organization_id = p_org)
  ) into r;
  perform public.log_audit(p_org, 'data.exported', 'organization', p_org::text, '{}');
  return r;
end $$;

-- LGPD: exportação dos dados do próprio usuário (titular)
create or replace function public.export_my_data()
returns jsonb language sql security definer set search_path = public as $$
  select jsonb_build_object(
    'exported_at', now(),
    'profile', (select to_jsonb(p) from user_profiles p where id = auth.uid()),
    'email', (select email from auth.users where id = auth.uid()),
    'memberships', (select coalesce(jsonb_agg(jsonb_build_object('organization', o.trade_name, 'role', m.role_key, 'since', m.created_at)), '[]')
                    from organization_members m join organizations o on o.id = m.organization_id where m.user_id = auth.uid()),
    'consumer_account', (select to_jsonb(a) from consumer_accounts a where user_id = auth.uid()),
    'loyalty_memberships', (select coalesce(jsonb_agg(jsonb_build_object('organization', o.trade_name, 'customer', to_jsonb(c))), '[]')
                    from customers c join consumer_accounts a on a.id = c.consumer_account_id join organizations o on o.id = c.organization_id
                    where a.user_id = auth.uid())
  )
$$;

-- Pedido de exclusão de conta (o titular solicita; a exclusão roda no servidor com service role)
create table public.account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reason text,
  status text not null default 'pending' check (status in ('pending', 'processed', 'rejected')),
  created_at timestamptz not null default now(),
  processed_at timestamptz
);
alter table public.account_deletion_requests enable row level security;
create policy deletion_own on public.account_deletion_requests for select using (user_id = auth.uid() or public.is_platform_admin());
create policy deletion_create on public.account_deletion_requests for insert with check (user_id = auth.uid());
