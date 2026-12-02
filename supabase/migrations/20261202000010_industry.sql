-- VOLTA+ — Fase 5: Industry (fabricantes)
-- Princípio: a indústria NUNCA lê tabelas do distribuidor. Tudo passa por funções que
-- verificam a parceria ativa e o escopo liberado pelo próprio distribuidor, e devolvem agregados.

create table public.distributor_links (
  id uuid primary key default gen_random_uuid(),
  industry_org_id uuid not null references public.organizations(id) on delete cascade,
  distributor_org_id uuid not null references public.organizations(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'active', 'ended', 'declined')),
  region text, contract_ref text, notes text not null default '',
  invited_by uuid references auth.users(id) on delete set null,
  responded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(), responded_at timestamptz,
  unique (industry_org_id, distributor_org_id),
  constraint link_distinct check (industry_org_id <> distributor_org_id)
);

-- Escopos que o DISTRIBUIDOR libera
create table public.data_sharing_grants (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references public.distributor_links(id) on delete cascade,
  scope text not null check (scope in ('sku_sales', 'region_sales', 'campaign_results', 'account_count')),
  granted_by uuid references auth.users(id) on delete set null,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz
);
create unique index data_sharing_active on public.data_sharing_grants (link_id, scope) where revoked_at is null;

create table public.trade_budgets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 120),
  period_start date not null, period_end date not null,
  total_cents bigint not null check (total_cents > 0),
  status text not null default 'active' check (status in ('draft', 'active', 'closed')),
  created_at timestamptz not null default now(),
  constraint budget_period check (period_end >= period_start)
);

create table public.budget_allocations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,   -- indústria
  budget_id uuid not null references public.trade_budgets(id) on delete cascade,
  link_id uuid not null references public.distributor_links(id) on delete cascade,
  campaign_id uuid references public.campaigns(id) on delete set null,
  purpose text not null check (length(trim(purpose)) between 3 and 300),
  amount_cents bigint not null check (amount_cents > 0),
  status text not null default 'requested' check (status in ('requested', 'approved', 'rejected', 'settled')),
  requested_by uuid references auth.users(id) on delete set null,
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

-- Prestação de contas (enviada pelo distribuidor pelo portal de parceiros)
create table public.budget_claims (
  id uuid primary key default gen_random_uuid(),
  allocation_id uuid not null references public.budget_allocations(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,   -- indústria
  submitted_by_org uuid not null references public.organizations(id) on delete cascade,   -- distribuidor
  amount_cents bigint not null check (amount_cents > 0),
  description text not null check (length(trim(description)) >= 5),
  document_path text,
  status text not null default 'submitted' check (status in ('submitted', 'approved', 'rejected')),
  review_note text,
  submitted_by uuid references auth.users(id) on delete set null,
  reviewed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(), reviewed_at timestamptz
);

-- Documentos (contratos, comprovantes). Arquivo no Supabase Storage, bucket "documents", caminho {org_id}/...
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  entity text not null, entity_id uuid,
  name text not null, storage_path text not null, size_bytes int, mime_type text,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.campaigns add column if not exists budget_id uuid references public.trade_budgets(id) on delete set null;

-- ---------------------------------------------------------------------------
create or replace function public.link_has_scope(p_link uuid, p_scope text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from distributor_links l join data_sharing_grants g on g.link_id = l.id
                 where l.id = p_link and l.status = 'active' and g.scope = p_scope and g.revoked_at is null)
$$;

-- Indústria convida distribuidor (pelo identificador/slug que o distribuidor informar)
create or replace function public.invite_distributor(p_industry uuid, p_distributor_slug text, p_region text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_dist organizations; v_id uuid;
begin
  if not public.can_write(p_industry, 'distributors.manage') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if (select product from organizations where id = p_industry) <> 'industry' then raise exception 'Somente indústrias convidam distribuidores' using errcode = 'P0001'; end if;
  select * into v_dist from organizations where slug = lower(trim(p_distributor_slug)) and product = 'supply' and status = 'active';
  if v_dist.id is null then raise exception 'Distribuidor não encontrado. Peça o identificador em Configurações da conta dele.' using errcode = 'P0001'; end if;
  insert into distributor_links (industry_org_id, distributor_org_id, region, invited_by) values (p_industry, v_dist.id, p_region, auth.uid())
  on conflict (industry_org_id, distributor_org_id) do update set status = case when distributor_links.status in ('ended','declined') then 'pending' else distributor_links.status end
  returning id into v_id;
  insert into notifications (user_id, organization_id, kind, title, body)
  select m.user_id, v_dist.id, 'info', 'Convite de parceria', (select trade_name from organizations where id = p_industry) || ' quer conectar-se ao seu distribuidor no VOLTA+.'
  from organization_members m where m.organization_id = v_dist.id and m.role_key = 'org_admin' and m.status = 'active';
  perform log_audit(p_industry, 'distributor.invited', 'distributor_link', v_id::text, jsonb_build_object('distributor', v_dist.slug));
  return v_id;
end $$;

-- Distribuidor responde e controla o compartilhamento
create or replace function public.respond_distributor_link(p_link uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_l distributor_links;
begin
  select * into v_l from distributor_links where id = p_link for update;
  if v_l.id is null or public.org_role(v_l.distributor_org_id) is distinct from 'org_admin' then raise exception 'Somente o administrador do distribuidor responde' using errcode = '42501'; end if;
  update distributor_links set status = case when p_accept then 'active' else 'declined' end, responded_by = auth.uid(), responded_at = now() where id = p_link;
  perform log_audit(v_l.distributor_org_id, case when p_accept then 'partnership.accepted' else 'partnership.declined' end, 'distributor_link', p_link::text, '{}');
end $$;

create or replace function public.set_data_sharing(p_link uuid, p_scope text, p_enabled boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_l distributor_links;
begin
  select * into v_l from distributor_links where id = p_link;
  if v_l.id is null or public.org_role(v_l.distributor_org_id) is distinct from 'org_admin' then raise exception 'Somente o administrador do distribuidor controla o compartilhamento' using errcode = '42501'; end if;
  if p_enabled then
    insert into data_sharing_grants (link_id, scope, granted_by) values (p_link, p_scope, auth.uid()) on conflict do nothing;
  else
    update data_sharing_grants set revoked_at = now() where link_id = p_link and scope = p_scope and revoked_at is null;
  end if;
  perform log_audit(v_l.distributor_org_id, 'data_sharing.' || case when p_enabled then 'granted' else 'revoked' end, 'distributor_link', p_link::text, jsonb_build_object('scope', p_scope));
end $$;

create or replace function public.end_distributor_link(p_link uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_l distributor_links;
begin
  select * into v_l from distributor_links where id = p_link;
  if v_l.id is null or not (public.org_role(v_l.distributor_org_id) = 'org_admin' or public.can_write(v_l.industry_org_id, 'distributors.manage')) then
    raise exception 'Sem permissão' using errcode = '42501';
  end if;
  update distributor_links set status = 'ended' where id = p_link;
  update data_sharing_grants set revoked_at = now() where link_id = p_link and revoked_at is null;
end $$;

-- Distribuidor mapeia o próprio produto ao SKU do fabricante (necessário para sell-in por SKU)
create or replace function public.map_product_to_industry(p_product uuid, p_industry_product uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_p products; v_ip products;
begin
  select * into v_p from products where id = p_product;
  if v_p.id is null or not public.can_write(v_p.organization_id, 'catalog.manage') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if p_industry_product is not null then
    select * into v_ip from products where id = p_industry_product;
    if not exists (select 1 from distributor_links where industry_org_id = v_ip.organization_id and distributor_org_id = v_p.organization_id and status = 'active') then
      raise exception 'Sem parceria ativa com este fabricante' using errcode = 'P0001';
    end if;
  end if;
  update products set industry_product_id = p_industry_product where id = p_product;
end $$;

-- SKUs dos fabricantes parceiros (o distribuidor vê para mapear)
create or replace function public.partner_industry_products(p_distributor uuid)
returns table (id uuid, sku text, name text, industry text)
language sql stable security definer set search_path = public as $$
  select p.id, p.sku, p.name, o.trade_name from distributor_links l join products p on p.organization_id = l.industry_org_id and p.is_active
  join organizations o on o.id = l.industry_org_id
  where l.distributor_org_id = p_distributor and l.status = 'active' and public.has_permission(p_distributor, 'catalog.view')
$$;

-- Sell-in agregado: só distribuidores com parceria ativa e escopo 'sku_sales'; região só com 'region_sales'
create or replace function public.industry_sell_in(p_industry uuid, p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_permission(p_industry, 'distributors.view') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  return (
    with base as (
      select l.id as link_id, d.trade_name as distributor, ip.id as sku_id, ip.sku, ip.name as product,
        case when public.link_has_scope(l.id, 'region_sales') then coalesce(nullif(a.address->>'state', ''), 'N/I') end as region,
        i.quantity, i.total_cents
      from distributor_links l
      join organizations d on d.id = l.distributor_org_id
      join orders o on o.organization_id = l.distributor_org_id and o.status = 'delivered' and o.delivered_at::date between p_from and p_to
      join order_items i on i.order_id = o.id
      join products dp on dp.id = i.product_id
      join products ip on ip.id = dp.industry_product_id and ip.organization_id = p_industry
      join b2b_accounts a on a.id = o.account_id
      where l.industry_org_id = p_industry and public.link_has_scope(l.id, 'sku_sales')
    )
    select jsonb_build_object(
      'total_cents', coalesce((select sum(total_cents) from base), 0),
      'units', coalesce((select sum(quantity) from base), 0),
      'by_sku', (select coalesce(jsonb_agg(x order by x.total_cents desc), '[]') from (select sku, product, sum(quantity) units, sum(total_cents) total_cents from base group by sku, product) x),
      'by_distributor', (select coalesce(jsonb_agg(x order by x.total_cents desc), '[]') from (select distributor, sum(quantity) units, sum(total_cents) total_cents from base group by distributor) x),
      'by_region', (select coalesce(jsonb_agg(x order by x.total_cents desc), '[]') from (select region, sum(quantity) units, sum(total_cents) total_cents from base where region is not null group by region) x),
      'distributors_sharing', (select count(*) from distributor_links l where l.industry_org_id = p_industry and public.link_has_scope(l.id, 'sku_sales')),
      'distributors_active', (select count(*) from distributor_links where industry_org_id = p_industry and status = 'active')
    )
  );
end $$;

-- Resultado de campanha patrocinada: período da campanha vs. período anterior de mesma duração.
-- É uma comparação simples (não prova causalidade) — a interface deixa isso explícito.
create or replace function public.sponsored_campaign_result(p_campaign uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c campaigns; v_days int; cur jsonb; prev jsonb; v_spent bigint;
begin
  select * into c from campaigns where id = p_campaign;
  if c.id is null or not public.has_permission(c.organization_id, 'trade.view') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if c.starts_at is null then return jsonb_build_object('ready', false); end if;
  v_days := greatest(1, (least(coalesce(c.ends_at, now()), now())::date - c.starts_at::date));
  cur := public.industry_sell_in(c.organization_id, c.starts_at::date, (c.starts_at::date + v_days));
  prev := public.industry_sell_in(c.organization_id, (c.starts_at::date - v_days - 1), (c.starts_at::date - 1));
  select coalesce(sum(amount_cents), 0) into v_spent from budget_allocations where campaign_id = p_campaign and status in ('approved','settled');
  return jsonb_build_object('ready', true, 'days', v_days, 'current_cents', cur->'total_cents', 'previous_cents', prev->'total_cents',
    'incremental_cents', (cur->>'total_cents')::bigint - (prev->>'total_cents')::bigint, 'spent_cents', v_spent,
    'roi', case when v_spent > 0 then round((((cur->>'total_cents')::bigint - (prev->>'total_cents')::bigint) - v_spent)::numeric / v_spent, 2) end,
    'distributors_sharing', cur->'distributors_sharing');
end $$;

create or replace function public.decide_allocation(p_allocation uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = public as $$
declare a budget_allocations; v_used bigint; v_total bigint;
begin
  select * into a from budget_allocations where id = p_allocation for update;
  if a.id is null or not public.can_write(a.organization_id, 'budgets.approve') then raise exception 'Sem permissão para aprovar verbas' using errcode = '42501'; end if;
  if a.status <> 'requested' then raise exception 'Verba já decidida' using errcode = 'P0001'; end if;
  if p_approve then
    select coalesce(sum(amount_cents), 0) into v_used from budget_allocations where budget_id = a.budget_id and status in ('approved', 'settled');
    select total_cents into v_total from trade_budgets where id = a.budget_id;
    if v_used + a.amount_cents > v_total then raise exception 'Orçamento insuficiente (disponível: R$ %)', round((v_total - v_used) / 100.0, 2) using errcode = 'P0001'; end if;
  end if;
  update budget_allocations set status = case when p_approve then 'approved' else 'rejected' end, decided_by = auth.uid(), decided_at = now() where id = p_allocation;
  perform log_audit(a.organization_id, 'budget.' || case when p_approve then 'approved' else 'rejected' end, 'budget_allocation', p_allocation::text, jsonb_build_object('amount_cents', a.amount_cents));
end $$;

create or replace function public.submit_claim(p_allocation uuid, p_amount bigint, p_description text, p_document_path text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare a budget_allocations; l distributor_links; v_id uuid;
begin
  select * into a from budget_allocations where id = p_allocation;
  select * into l from distributor_links where id = a.link_id;
  if a.id is null or not public.is_org_member(l.distributor_org_id) or public.org_access_level(l.distributor_org_id) <> 'full' then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if a.status <> 'approved' then raise exception 'Verba não aprovada' using errcode = 'P0001'; end if;
  if p_amount > a.amount_cents then raise exception 'Valor acima da verba aprovada' using errcode = 'P0001'; end if;
  insert into budget_claims (allocation_id, organization_id, submitted_by_org, amount_cents, description, document_path, submitted_by)
  values (p_allocation, a.organization_id, l.distributor_org_id, p_amount, p_description, p_document_path, auth.uid()) returning id into v_id;
  perform log_audit(a.organization_id, 'claim.submitted', 'budget_claim', v_id::text, jsonb_build_object('amount_cents', p_amount));
  return v_id;
end $$;

create or replace function public.review_claim(p_claim uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare c budget_claims;
begin
  select * into c from budget_claims where id = p_claim for update;
  if c.id is null or not public.can_write(c.organization_id, 'budgets.approve') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  update budget_claims set status = case when p_approve then 'approved' else 'rejected' end, review_note = p_note, reviewed_by = auth.uid(), reviewed_at = now() where id = p_claim;
  if p_approve then update budget_allocations set status = 'settled' where id = c.allocation_id; end if;
  perform log_audit(c.organization_id, 'claim.' || case when p_approve then 'approved' else 'rejected' end, 'budget_claim', p_claim::text, jsonb_build_object('note', p_note));
end $$;

create or replace function public.industry_dashboard(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s jsonb;
begin
  if not public.has_permission(p_org, 'distributors.view') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  s := public.industry_sell_in(p_org, (current_date - 30), current_date);
  return jsonb_build_object('sell_in', s,
    'distributors_pending', (select count(*) from distributor_links where industry_org_id = p_org and status = 'pending'),
    'skus', (select count(*) from products where organization_id = p_org and is_active),
    'campaigns_active', (select count(*) from campaigns where organization_id = p_org and module = 'industry' and status = 'active'),
    'budget_total_cents', (select coalesce(sum(total_cents), 0) from trade_budgets where organization_id = p_org and status = 'active'),
    'budget_committed_cents', (select coalesce(sum(a.amount_cents), 0) from budget_allocations a join trade_budgets b on b.id = a.budget_id where a.organization_id = p_org and b.status = 'active' and a.status in ('approved','settled')),
    'allocations_pending', (select count(*) from budget_allocations where organization_id = p_org and status = 'requested'),
    'claims_pending', (select count(*) from budget_claims where organization_id = p_org and status = 'submitted'));
end $$;

-- ---------------------------------------------------------------------------
alter table public.distributor_links enable row level security;
alter table public.data_sharing_grants enable row level security;
alter table public.trade_budgets enable row level security;
alter table public.budget_allocations enable row level security;
alter table public.budget_claims enable row level security;
alter table public.documents enable row level security;

-- Os dois lados veem a parceria; nenhum lado vê dados do outro por aqui
create policy links_read on public.distributor_links for select using (public.has_permission(industry_org_id, 'distributors.view') or public.is_org_member(distributor_org_id));
create policy links_update_industry on public.distributor_links for update using (public.can_write(industry_org_id, 'distributors.manage')) with check (public.can_write(industry_org_id, 'distributors.manage'));
create policy grants_read on public.data_sharing_grants for select using (exists (select 1 from distributor_links l where l.id = link_id
  and (public.has_permission(l.industry_org_id, 'distributors.view') or public.is_org_member(l.distributor_org_id))));
create policy budgets_read on public.trade_budgets for select using (public.has_permission(organization_id, 'trade.view'));
create policy budgets_write on public.trade_budgets for all using (public.can_write(organization_id, 'trade.manage')) with check (public.can_write(organization_id, 'trade.manage'));
create policy alloc_read on public.budget_allocations for select using (public.has_permission(organization_id, 'trade.view')
  or exists (select 1 from distributor_links l where l.id = link_id and public.is_org_member(l.distributor_org_id)));
create policy alloc_insert on public.budget_allocations for insert with check (public.can_write(organization_id, 'trade.manage') and status = 'requested'
  and exists (select 1 from distributor_links l where l.id = link_id and l.industry_org_id = organization_id and l.status = 'active'));
create policy claims_read on public.budget_claims for select using (public.has_permission(organization_id, 'trade.view') or public.is_org_member(submitted_by_org));
create policy documents_read on public.documents for select using (public.is_org_member(organization_id));
create policy documents_insert on public.documents for insert with check (public.is_org_member(organization_id) and uploaded_by = auth.uid());

-- Nome público de organizações com as quais há parceria (para exibir nos dois lados)
create or replace function public.public_org_names(p_ids uuid[])
returns table (id uuid, trade_name text) language sql stable security definer set search_path = public as $$
  select o.id, o.trade_name from organizations o where o.id = any(p_ids) and exists (
    select 1 from distributor_links l where (l.industry_org_id = o.id and public.is_org_member(l.distributor_org_id))
                                        or (l.distributor_org_id = o.id and public.is_org_member(l.industry_org_id)))
$$;
