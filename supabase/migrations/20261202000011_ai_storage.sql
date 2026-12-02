-- VOLTA+ AI — conversas por usuário e organização
create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Nova conversa',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ai_conversations_user_idx on public.ai_conversations (user_id, organization_id, updated_at desc);

create table public.ai_messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  data_used jsonb,          -- consultas executadas e seus resultados (transparência)
  created_at timestamptz not null default now()
);

alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
create policy ai_conv_own on public.ai_conversations for all
  using (user_id = auth.uid() and public.has_permission(organization_id, 'ai.use'))
  with check (user_id = auth.uid() and public.has_permission(organization_id, 'ai.use'));
create policy ai_msg_own on public.ai_messages for all
  using (exists (select 1 from ai_conversations c where c.id = conversation_id and c.user_id = auth.uid()))
  with check (exists (select 1 from ai_conversations c where c.id = conversation_id and c.user_id = auth.uid()));

-- Ferramentas de consulta da IA: somente leitura, sempre sob o RLS/permissões do usuário
create or replace function public.ai_inactive_customers(p_org uuid, p_days int default 60)
returns table (name text, phone text, last_purchase_at timestamptz, purchases int, total_spent_cents bigint)
language sql stable security invoker set search_path = public as $$
  select name, phone, last_purchase_at, purchases, total_spent_cents from customer_metrics
  where organization_id = p_org and purchases > 0 and last_purchase_at < now() - make_interval(days => p_days)
  order by total_spent_cents desc limit 50
$$;

create or replace function public.ai_repurchase_candidates(p_org uuid)
returns table (name text, phone text, expected_return_at timestamptz, avg_ticket_cents int)
language sql stable security invoker set search_path = public as $$
  select name, phone, expected_return_at, avg_ticket_cents from customer_metrics
  where organization_id = p_org and expected_return_at between now() - interval '7 days' and now() + interval '7 days'
  order by expected_return_at limit 50
$$;

create or replace function public.ai_price_increases(p_org uuid, p_days int default 90)
returns table (product text, supplier text, previous_cents int, current_cents int, variation_pct numeric, purchased_at timestamptz)
language sql stable security invoker set search_path = public as $$
  select product_name, supplier_name, previous_price_cents, unit_price_cents, variation_pct, purchased_at from price_alerts
  where organization_id = p_org and purchased_at > now() - make_interval(days => p_days) order by variation_pct desc limit 30
$$;

create or replace function public.ai_campaign_results(p_org uuid)
returns table (campaign text, kind text, status text, coupon_uses bigint, discount_cents bigint, sales_cents bigint)
language sql stable security invoker set search_path = public as $$
  select c.name, c.kind, c.status, count(cr.id), coalesce(sum(cr.discount_cents), 0), coalesce(sum(s.amount_cents), 0)
  from campaigns c left join coupons cp on cp.campaign_id = c.id left join coupon_redemptions cr on cr.coupon_id = cp.id
  left join sales s on s.id = cr.sale_id and s.status = 'completed'
  where c.organization_id = p_org group by c.id order by 6 desc limit 20
$$;

create or replace function public.ai_top_products(p_org uuid, p_days int default 30)
returns table (product text, units bigint, total_cents bigint)
language sql stable security invoker set search_path = public as $$
  select p.name, sum(i.quantity), sum(i.total_cents) from order_items i join orders o on o.id = i.order_id join products p on p.id = i.product_id
  where o.organization_id = p_org and o.status = 'delivered' and o.delivered_at > now() - make_interval(days => p_days)
  group by p.name order by 3 desc limit 15
$$;

-- Storage (só existe no Supabase): bucket privado "documents", pasta = id da organização
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public) values ('documents', 'documents', false) on conflict (id) do nothing;
    execute $p$create policy "documents_member_read" on storage.objects for select
      using (bucket_id = 'documents' and public.is_org_member(((storage.foldername(name))[1])::uuid))$p$;
    execute $p$create policy "documents_member_write" on storage.objects for insert
      with check (bucket_id = 'documents' and public.is_org_member(((storage.foldername(name))[1])::uuid))$p$;
  end if;
end $$;
