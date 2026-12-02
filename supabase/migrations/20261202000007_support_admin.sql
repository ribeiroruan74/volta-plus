-- Suporte assistido: o admin da empresa autoriza a equipe VOLTA+ a partir de um chamado.
create or replace function public.authorize_support_for_ticket(p_ticket uuid, p_hours int default 24)
returns int language plpgsql security definer set search_path = public as $$
declare v_t public.support_tickets; n int := 0; a record;
begin
  select * into v_t from public.support_tickets where id = p_ticket;
  if v_t.id is null or public.org_role(v_t.organization_id) is distinct from 'org_admin' then
    raise exception 'Somente o administrador da empresa autoriza acesso de suporte' using errcode = '42501';
  end if;
  for a in select id from public.user_profiles where is_platform_admin loop
    insert into public.support_access_grants (organization_id, granted_by, granted_to, reason, expires_at)
    values (v_t.organization_id, auth.uid(), a.id, 'Chamado: ' || v_t.subject,
            now() + make_interval(hours => least(greatest(p_hours, 1), 72)));
    n := n + 1;
  end loop;
  perform public.log_audit(v_t.organization_id, 'support_access.granted', 'support_ticket', p_ticket::text, jsonb_build_object('hours', p_hours));
  return n;
end $$;

create or replace function public.revoke_support_access(p_org uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.org_role(p_org) is distinct from 'org_admin' then raise exception 'Sem permissão' using errcode = '42501'; end if;
  update public.support_access_grants set revoked_at = now() where organization_id = p_org and revoked_at is null and expires_at > now();
  perform public.log_audit(p_org, 'support_access.revoked', 'organization', p_org::text, '{}');
end $$;

-- Super Admin: visão de organizações sem expor dados privados (somente cadastro e assinatura)
create or replace function public.admin_organizations()
returns table (id uuid, slug text, trade_name text, product public.product_type, segment text, is_demo boolean, created_at timestamptz,
               status public.subscription_status, plan_name text, billing_cycle public.billing_cycle, price_cents int, trial_ends_at timestamptz,
               members bigint, has_support_access boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Acesso restrito' using errcode = '42501'; end if;
  return query
  select o.id, o.slug, o.trade_name, o.product, o.segment, o.is_demo, o.created_at, s.status, p.name, s.billing_cycle, s.price_cents, s.trial_ends_at,
    (select count(*) from organization_members m where m.organization_id = o.id and m.status = 'active'),
    public.has_support_access(o.id)
  from organizations o left join subscriptions s on s.organization_id = o.id left join plans p on p.id = s.plan_id
  order by o.created_at desc;
end $$;

create or replace function public.admin_users()
returns table (id uuid, email text, full_name text, is_platform_admin boolean, created_at timestamptz, organizations bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Acesso restrito' using errcode = '42501'; end if;
  return query
  select u.id, u.email::text, p.full_name, p.is_platform_admin, u.created_at,
    (select count(*) from organization_members m where m.user_id = u.id and m.status = 'active')
  from auth.users u left join user_profiles p on p.id = u.id order by u.created_at desc limit 1000;
end $$;

-- Super Admin: alterar preços e disponibilidade de planos (auditado)
create or replace function public.admin_update_plan(p_plan uuid, p_monthly int, p_yearly int, p_trial_days int, p_active boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_before jsonb;
begin
  if not public.is_platform_admin() then raise exception 'Acesso restrito' using errcode = '42501'; end if;
  select to_jsonb(p) into v_before from plans p where id = p_plan;
  update public.plans set price_monthly_cents = p_monthly, price_yearly_cents = p_yearly, trial_days = p_trial_days, is_active = p_active where id = p_plan;
  perform public.log_audit(null, 'admin.plan_updated', 'plan', p_plan::text,
    jsonb_build_object('before', v_before - 'created_at' - 'updated_at', 'monthly', p_monthly, 'yearly', p_yearly, 'trial_days', p_trial_days, 'active', p_active));
end $$;

-- Carteira do consumidor: só o que é dele, com o nome público da loja.
create or replace function public.my_wallet()
returns table (customer_id uuid, organization_id uuid, slug text, trade_name text, program_name text, is_demo boolean, points int, cashback_cents int)
language sql stable security definer set search_path = public as $$
  select c.id, o.id, o.slug, o.trade_name, p.name, o.is_demo,
    coalesce((select sum(points) from reward_transactions t where t.customer_id = c.id), 0)::int,
    coalesce((select sum(amount_cents) from cashback_transactions t where t.customer_id = c.id), 0)::int
  from customers c
  join consumer_accounts a on a.id = c.consumer_account_id and a.user_id = auth.uid()
  join organizations o on o.id = c.organization_id
  left join loyalty_programs p on p.organization_id = o.id
  where c.anonymized_at is null
  order by o.trade_name
$$;
