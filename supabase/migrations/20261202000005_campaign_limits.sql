-- Limite de campanhas ativas por plano (aplicado no banco, não só na interface)
create or replace function public.enforce_campaign_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_limit int;
begin
  if new.status = 'active' and (tg_op = 'INSERT' or old.status is distinct from 'active') then
    v_limit := public.org_feature_limit(new.organization_id, 'limit.campaigns_active');
    if v_limit is not null and (select count(*) from public.campaigns
        where organization_id = new.organization_id and status = 'active' and id <> new.id) >= v_limit then
      raise exception 'Seu plano permite % campanha(s) ativa(s). Pause outra ou faça upgrade.', v_limit using errcode = 'P0001';
    end if;
  end if;
  if new.status = 'active' and new.ends_at is not null and new.ends_at < now() then
    raise exception 'O período da campanha já terminou' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.enforce_campaign_limit() from public, anon, authenticated;
create trigger t_campaign_limit before insert or update on public.campaigns
  for each row execute function public.enforce_campaign_limit();

-- Público estimado por segmento (para o construtor de campanhas)
create or replace function public.campaign_audience_count(p_org uuid, p_segment text, p_only_consented boolean default true)
returns int language sql stable security definer set search_path = public as $$
  select case when public.has_permission(p_org, 'campaigns.view') then (
    select count(*)::int from public.customer_metrics m join public.customers c on c.id = m.customer_id
    where m.organization_id = p_org
      and (p_segment is null or p_segment = 'all'
           or (p_segment = 'birthday_month' and extract(month from m.birthday) = extract(month from now()))
           or p_segment = any(m.segments))
      and (not p_only_consented or c.marketing_consent)
  ) end
$$;

-- Encerra automaticamente campanhas vencidas (rodar por agendamento)
create or replace function public.close_ended_campaigns()
returns int language sql security definer set search_path = public as $$
  with u as (update public.campaigns set status = 'ended' where status in ('active', 'scheduled') and ends_at < now() returning 1)
  select count(*)::int from u
$$;
revoke execute on function public.close_ended_campaigns() from public, anon, authenticated;
