-- VOLTA+ — Fase 3: Compras (fornecedores, cotações, pedidos de compra, histórico de preços, garantias, solicitações)

create or replace function public.normalize_name(p text)
returns text language sql immutable as $$
  select trim(regexp_replace(lower(translate(coalesce(p, ''),
    'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ', 'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC')), '\s+', ' ', 'g'))
$$;

-- Fornecedores
create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 160),
  cnpj text check (cnpj is null or cnpj ~ '^[0-9]{14}$'),
  contact_name text, email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'), phone text,
  category text, notes text not null default '',
  rating smallint check (rating between 1 and 5),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index suppliers_org_idx on public.suppliers (organization_id, name);
create trigger t_suppliers_touch before update on public.suppliers for each row execute function public.touch_updated_at();

-- Itens que a empresa compra (insumos/mercadorias). Equivalências são explícitas, nunca presumidas.
create table public.purchase_products (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 160),
  normalized_name text generated always as (public.normalize_name(name)) stored,
  unit text not null default 'un',
  equivalent_to uuid references public.purchase_products(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (organization_id, normalized_name, unit)
);

-- Cotações
create table public.quotations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  title text not null check (length(trim(title)) between 3 and 160),
  notes text not null default '',
  deadline_at timestamptz,
  status text not null default 'draft' check (status in ('draft', 'open', 'closed', 'awarded', 'canceled')),
  awarded_supplier_id uuid references public.suppliers(id),
  awarded_total_cents int,
  savings_cents int,           -- maior proposta − proposta escolhida (economia potencial capturada)
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  awarded_at timestamptz
);
create index quotations_org_idx on public.quotations (organization_id, created_at desc);

create table public.quotation_items (
  id uuid primary key default gen_random_uuid(),
  quotation_id uuid not null references public.quotations(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  product_id uuid not null references public.purchase_products(id),
  quantity numeric(12,3) not null check (quantity > 0),
  notes text not null default ''
);
create index quotation_items_q_idx on public.quotation_items (quotation_id);

-- Convite ao fornecedor: link público e seguro (só o hash do token é guardado)
create table public.quotation_suppliers (
  id uuid primary key default gen_random_uuid(),
  quotation_id uuid not null references public.quotations(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  token_hash text not null unique,
  status text not null default 'invited' check (status in ('invited', 'responded', 'declined')),
  payment_terms text, delivery_days int check (delivery_days is null or delivery_days between 0 and 365),
  freight_cents int not null default 0 check (freight_cents >= 0),
  supplier_notes text,
  responded_at timestamptz,
  unique (quotation_id, supplier_id)
);

create table public.quotation_responses (
  id uuid primary key default gen_random_uuid(),
  quotation_supplier_id uuid not null references public.quotation_suppliers(id) on delete cascade,
  quotation_item_id uuid not null references public.quotation_items(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  unit_price_cents int check (unit_price_cents is null or unit_price_cents >= 0),   -- null = não cota o item
  offered_description text,
  unique (quotation_supplier_id, quotation_item_id)
);

-- Pedidos de compra
create table public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  supplier_id uuid not null references public.suppliers(id),
  quotation_id uuid references public.quotations(id) on delete set null,
  number int not null,
  status text not null default 'draft' check (status in ('draft', 'sent', 'received', 'canceled')),
  total_cents int not null default 0 check (total_cents >= 0),
  expected_at date,
  received_at timestamptz,
  notes text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (organization_id, number)
);
create index purchase_orders_org_idx on public.purchase_orders (organization_id, created_at desc);

create table public.purchase_order_items (
  id uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null references public.purchase_orders(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  product_id uuid not null references public.purchase_products(id),
  quantity numeric(12,3) not null check (quantity > 0),
  unit_price_cents int not null check (unit_price_cents >= 0)
);

-- Histórico de preços (gerado no recebimento do pedido)
create table public.price_history (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  product_id uuid not null references public.purchase_products(id) on delete cascade,
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  purchase_order_id uuid references public.purchase_orders(id) on delete set null,
  unit_price_cents int not null,
  previous_price_cents int,
  variation_pct numeric(8,2),
  purchased_at timestamptz not null default now()
);
create index price_history_lookup on public.price_history (organization_id, product_id, supplier_id, purchased_at desc);

-- Garantias
create table public.warranties (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  supplier_id uuid references public.suppliers(id) on delete set null,
  purchase_order_id uuid references public.purchase_orders(id) on delete set null,
  item text not null check (length(trim(item)) between 2 and 160),
  serial_number text,
  purchased_at date not null,
  expires_at date not null,
  status text not null default 'active' check (status in ('active', 'claimed', 'expired', 'closed')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  constraint warranty_period check (expires_at >= purchased_at)
);

-- Central de solicitações internas
create table public.requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  number int not null,
  kind text not null check (kind in ('compras', 'manutencao', 'financeiro', 'reclamacao', 'garantia', 'troca', 'administrativo')),
  title text not null check (length(trim(title)) between 3 and 160),
  description text not null default '',
  priority text not null default 'normal' check (priority in ('baixa', 'normal', 'alta', 'urgente')),
  status text not null default 'aberta' check (status in ('aberta', 'em_andamento', 'aguardando', 'concluida', 'cancelada')),
  due_date date,
  assignee_id uuid references auth.users(id) on delete set null,
  opened_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, number)
);
create trigger t_requests_touch before update on public.requests for each row execute function public.touch_updated_at();

create table public.request_events (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.requests(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  author_id uuid references auth.users(id) on delete set null,
  kind text not null check (kind in ('comment', 'status', 'assignee', 'created')),
  body text not null default '',
  created_at timestamptz not null default now()
);
create trigger request_events_immutable before update or delete on public.request_events for each row execute function public.prevent_mutation();

-- Numeração sequencial por organização
create or replace function public.next_number(p_table text, p_org uuid)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform pg_advisory_xact_lock(hashtext(p_table || p_org::text));
  execute format('select coalesce(max(number), 0) + 1 from public.%I where organization_id = $1', p_table) into n using p_org;
  return n;
end $$;
revoke execute on function public.next_number(text, uuid) from public, anon, authenticated;

create or replace function public.set_number()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.number is null or new.number = 0 then new.number := public.next_number(tg_table_name, new.organization_id); end if;
  return new;
end $$;
alter table public.purchase_orders alter column number set default 0;
alter table public.requests alter column number set default 0;
create trigger t_po_number before insert on public.purchase_orders for each row execute function public.set_number();
create trigger t_req_number before insert on public.requests for each row execute function public.set_number();
revoke execute on function public.set_number() from public, anon, authenticated;

-- Histórico de solicitação automático
create or replace function public.track_request()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into request_events (request_id, organization_id, author_id, kind, body) values (new.id, new.organization_id, auth.uid(), 'created', 'Solicitação aberta');
  else
    if new.status is distinct from old.status then
      insert into request_events (request_id, organization_id, author_id, kind, body) values (new.id, new.organization_id, auth.uid(), 'status', old.status || ' → ' || new.status);
    end if;
    if new.assignee_id is distinct from old.assignee_id then
      insert into request_events (request_id, organization_id, author_id, kind, body)
      values (new.id, new.organization_id, auth.uid(), 'assignee', coalesce((select full_name from user_profiles where id = new.assignee_id), 'sem responsável'));
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.track_request() from public, anon, authenticated;
create trigger t_requests_track after insert or update on public.requests for each row execute function public.track_request();

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------

-- Convida fornecedor e devolve o token do link (uma única vez)
create or replace function public.invite_quotation_supplier(p_quotation uuid, p_supplier uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v_q quotations; v_token text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  select * into v_q from quotations where id = p_quotation;
  if v_q.id is null or not public.can_write(v_q.organization_id, 'purchasing.manage') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if v_q.status not in ('draft', 'open') then raise exception 'Cotação encerrada' using errcode = 'P0001'; end if;
  if not exists (select 1 from suppliers where id = p_supplier and organization_id = v_q.organization_id) then raise exception 'Fornecedor inválido' using errcode = 'P0001'; end if;
  if not exists (select 1 from quotation_items where quotation_id = p_quotation) then raise exception 'Adicione itens antes de convidar' using errcode = 'P0001'; end if;
  insert into quotation_suppliers (quotation_id, organization_id, supplier_id, token_hash)
  values (p_quotation, v_q.organization_id, p_supplier, encode(extensions.digest(v_token, 'sha256'), 'hex'))
  on conflict (quotation_id, supplier_id) do update set token_hash = excluded.token_hash; -- novo link invalida o anterior
  update quotations set status = 'open' where id = p_quotation and status = 'draft';
  perform log_audit(v_q.organization_id, 'quotation.supplier_invited', 'quotation', p_quotation::text, jsonb_build_object('supplier', p_supplier));
  return v_token;
end $$;

-- Leitura pública da cotação pelo fornecedor (somente o necessário)
create or replace function public.get_quotation_by_token(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_qs quotation_suppliers; v_q quotations;
begin
  select * into v_qs from quotation_suppliers where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if v_qs.id is null then return null; end if;
  select * into v_q from quotations where id = v_qs.quotation_id;
  return jsonb_build_object(
    'title', v_q.title, 'notes', v_q.notes, 'deadline_at', v_q.deadline_at, 'status', v_q.status,
    'open', v_q.status = 'open' and (v_q.deadline_at is null or v_q.deadline_at > now()),
    'buyer', (select trade_name from organizations where id = v_q.organization_id),
    'supplier', (select name from suppliers where id = v_qs.supplier_id),
    'responded_at', v_qs.responded_at, 'payment_terms', v_qs.payment_terms, 'delivery_days', v_qs.delivery_days,
    'freight_cents', v_qs.freight_cents, 'supplier_notes', v_qs.supplier_notes,
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'product', p.name, 'unit', p.unit, 'quantity', i.quantity, 'notes', i.notes,
                'unit_price_cents', r.unit_price_cents, 'offered_description', r.offered_description) order by p.name), '[]')
              from quotation_items i join purchase_products p on p.id = i.product_id
              left join quotation_responses r on r.quotation_item_id = i.id and r.quotation_supplier_id = v_qs.id
              where i.quotation_id = v_q.id));
end $$;
grant execute on function public.get_quotation_by_token(text) to anon, authenticated;

-- Fornecedor envia/atualiza a proposta pelo link
create or replace function public.submit_quotation_response(p_token text, p_items jsonb, p_payment_terms text, p_delivery_days int, p_freight_cents int, p_notes text)
returns void language plpgsql security definer set search_path = public as $$
declare v_qs quotation_suppliers; v_q quotations; it jsonb;
begin
  select * into v_qs from quotation_suppliers where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') for update;
  if v_qs.id is null then raise exception 'Link inválido' using errcode = 'P0001'; end if;
  select * into v_q from quotations where id = v_qs.quotation_id;
  if v_q.status <> 'open' or (v_q.deadline_at is not null and v_q.deadline_at < now()) then raise exception 'Esta cotação não aceita mais propostas' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 500 then raise exception 'Itens inválidos' using errcode = 'P0001'; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    if not exists (select 1 from quotation_items where id = (it->>'item_id')::uuid and quotation_id = v_q.id) then
      raise exception 'Item inválido' using errcode = 'P0001';
    end if;
    if (it->>'unit_price_cents') is not null and (it->>'unit_price_cents')::int < 0 then raise exception 'Preço inválido' using errcode = 'P0001'; end if;
    insert into quotation_responses (quotation_supplier_id, quotation_item_id, organization_id, unit_price_cents, offered_description)
    values (v_qs.id, (it->>'item_id')::uuid, v_q.organization_id, (it->>'unit_price_cents')::int, left(it->>'offered_description', 300))
    on conflict (quotation_supplier_id, quotation_item_id) do update
      set unit_price_cents = excluded.unit_price_cents, offered_description = excluded.offered_description;
  end loop;
  update quotation_suppliers set status = 'responded', responded_at = now(), payment_terms = left(p_payment_terms, 200),
    delivery_days = p_delivery_days, freight_cents = greatest(coalesce(p_freight_cents, 0), 0), supplier_notes = left(p_notes, 2000)
  where id = v_qs.id;
  insert into notifications (user_id, organization_id, kind, title, body, link)
  select m.user_id, v_q.organization_id, 'info', 'Nova proposta recebida', (select name from suppliers where id = v_qs.supplier_id) || ' respondeu "' || v_q.title || '"',
         '/cotacoes/' || v_q.id
  from organization_members m join role_permissions rp on rp.role_key = m.role_key and rp.permission_key = 'purchasing.manage'
  where m.organization_id = v_q.organization_id and m.status = 'active';
end $$;
grant execute on function public.submit_quotation_response(text, jsonb, text, int, int, text) to anon, authenticated;

-- Comparação lado a lado: total por fornecedor (só itens cotados), cobertura e diferenças
create or replace view public.quotation_comparison with (security_invoker = true) as
select qs.quotation_id, qs.organization_id, qs.id as quotation_supplier_id, qs.supplier_id, s.name as supplier_name, qs.status,
  qs.payment_terms, qs.delivery_days, qs.freight_cents, qs.responded_at,
  count(r.unit_price_cents) as items_quoted,
  (select count(*) from quotation_items i where i.quotation_id = qs.quotation_id) as items_total,
  coalesce(sum(r.unit_price_cents * i.quantity), 0)::bigint + qs.freight_cents as total_cents
from quotation_suppliers qs
join suppliers s on s.id = qs.supplier_id
left join quotation_responses r on r.quotation_supplier_id = qs.id
left join quotation_items i on i.id = r.quotation_item_id
group by qs.id, s.name;

-- Escolhe o vencedor, calcula a economia e gera o pedido de compra
create or replace function public.award_quotation(p_quotation uuid, p_supplier uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_q quotations; v_win quotation_comparison; v_max bigint; v_po uuid;
begin
  select * into v_q from quotations where id = p_quotation for update;
  if v_q.id is null or not public.can_write(v_q.organization_id, 'purchasing.manage') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if v_q.status not in ('open', 'closed') then raise exception 'Cotação não pode ser adjudicada' using errcode = 'P0001'; end if;
  select * into v_win from quotation_comparison where quotation_id = p_quotation and supplier_id = p_supplier and status = 'responded';
  if v_win.supplier_id is null then raise exception 'Fornecedor sem proposta' using errcode = 'P0001'; end if;
  if v_win.items_quoted < v_win.items_total then raise exception 'A proposta escolhida não cobre todos os itens' using errcode = 'P0001'; end if;
  -- Economia só compara propostas completas (itens diferentes não são tratados como iguais)
  select max(total_cents) into v_max from quotation_comparison where quotation_id = p_quotation and status = 'responded' and items_quoted = items_total;
  update quotations set status = 'awarded', awarded_supplier_id = p_supplier, awarded_total_cents = v_win.total_cents,
    savings_cents = v_max - v_win.total_cents, awarded_at = now() where id = p_quotation;
  insert into purchase_orders (organization_id, supplier_id, quotation_id, status, total_cents, notes, created_by)
  values (v_q.organization_id, p_supplier, p_quotation, 'draft', v_win.total_cents, 'Gerado da cotação: ' || v_q.title, auth.uid())
  returning id into v_po;
  insert into purchase_order_items (purchase_order_id, organization_id, product_id, quantity, unit_price_cents)
  select v_po, v_q.organization_id, i.product_id, i.quantity, r.unit_price_cents
  from quotation_items i join quotation_responses r on r.quotation_item_id = i.id and r.quotation_supplier_id = v_win.quotation_supplier_id
  where i.quotation_id = p_quotation;
  perform log_audit(v_q.organization_id, 'quotation.awarded', 'quotation', p_quotation::text,
    jsonb_build_object('supplier', p_supplier, 'total_cents', v_win.total_cents, 'savings_cents', v_max - v_win.total_cents));
  return v_po;
end $$;

-- Recebe o pedido e alimenta o histórico de preços
create or replace function public.receive_purchase_order(p_po uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_po purchase_orders; it record; v_prev int;
begin
  select * into v_po from purchase_orders where id = p_po for update;
  if v_po.id is null or not public.can_write(v_po.organization_id, 'purchasing.manage') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if v_po.status = 'received' then return; end if;
  if v_po.status = 'canceled' then raise exception 'Pedido cancelado' using errcode = 'P0001'; end if;
  for it in select * from purchase_order_items where purchase_order_id = p_po loop
    select unit_price_cents into v_prev from price_history
     where organization_id = v_po.organization_id and product_id = it.product_id and supplier_id = v_po.supplier_id
     order by purchased_at desc limit 1;
    insert into price_history (organization_id, product_id, supplier_id, purchase_order_id, unit_price_cents, previous_price_cents, variation_pct)
    values (v_po.organization_id, it.product_id, v_po.supplier_id, p_po, it.unit_price_cents, v_prev,
            case when v_prev > 0 then round(100.0 * (it.unit_price_cents - v_prev) / v_prev, 2) end);
  end loop;
  update purchase_orders set status = 'received', received_at = now() where id = p_po;
  perform log_audit(v_po.organization_id, 'purchase_order.received', 'purchase_order', p_po::text, jsonb_build_object('total_cents', v_po.total_cents));
end $$;

-- Alertas de aumento de preço (≥ 5% em relação à compra anterior do mesmo fornecedor)
create or replace view public.price_alerts with (security_invoker = true) as
select h.id, h.organization_id, h.product_id, p.name as product_name, p.unit, h.supplier_id, s.name as supplier_name,
  h.previous_price_cents, h.unit_price_cents, h.variation_pct, h.purchased_at
from price_history h join purchase_products p on p.id = h.product_id join suppliers s on s.id = h.supplier_id
where h.variation_pct >= 5;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.suppliers enable row level security;
alter table public.purchase_products enable row level security;
alter table public.quotations enable row level security;
alter table public.quotation_items enable row level security;
alter table public.quotation_suppliers enable row level security;
alter table public.quotation_responses enable row level security;
alter table public.purchase_orders enable row level security;
alter table public.purchase_order_items enable row level security;
alter table public.price_history enable row level security;
alter table public.warranties enable row level security;
alter table public.requests enable row level security;
alter table public.request_events enable row level security;

do $$
declare t text;
begin
  foreach t in array array['suppliers','purchase_products','quotations','quotation_items','purchase_orders','purchase_order_items','warranties'] loop
    execute format('create policy %1$s_read on public.%1$s for select using (public.has_permission(organization_id, ''purchasing.view''))', t);
  end loop;
  foreach t in array array['purchase_products','quotations','quotation_items','purchase_orders','purchase_order_items','warranties'] loop
    execute format('create policy %1$s_write on public.%1$s for all using (public.can_write(organization_id, ''purchasing.manage'')) with check (public.can_write(organization_id, ''purchasing.manage''))', t);
  end loop;
end $$;
create policy suppliers_write on public.suppliers for all using (public.can_write(organization_id, 'suppliers.manage')) with check (public.can_write(organization_id, 'suppliers.manage'));
create policy qs_read on public.quotation_suppliers for select using (public.has_permission(organization_id, 'purchasing.view'));
create policy qr_read on public.quotation_responses for select using (public.has_permission(organization_id, 'purchasing.view'));
create policy price_history_read on public.price_history for select using (public.has_permission(organization_id, 'purchasing.view'));
create policy requests_read on public.requests for select using (public.has_permission(organization_id, 'requests.view'));
create policy requests_insert on public.requests for insert with check (public.can_write(organization_id, 'requests.manage') and opened_by = auth.uid());
create policy requests_update on public.requests for update using (public.can_write(organization_id, 'requests.manage')) with check (public.can_write(organization_id, 'requests.manage'));
create policy request_events_read on public.request_events for select using (public.has_permission(organization_id, 'requests.view'));
create policy request_events_comment on public.request_events for insert with check (
  kind = 'comment' and author_id = auth.uid() and public.can_write(organization_id, 'requests.manage'));
-- Bloqueia escrita de preços de proposta por usuários da empresa (só o fornecedor, via link)
revoke insert, update, delete on public.quotation_responses, public.quotation_suppliers, public.price_history from authenticated, anon;

-- Indicador "economia nas compras" no dashboard Business
create or replace function public.purchasing_summary(p_org uuid, p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_permission(p_org, 'purchasing.view') then return null; end if;
  return jsonb_build_object(
    'savings_cents', (select coalesce(sum(savings_cents), 0) from quotations where organization_id = p_org and awarded_at > now() - make_interval(days => p_days)),
    'open_quotations', (select count(*) from quotations where organization_id = p_org and status = 'open'),
    'purchases_cents', (select coalesce(sum(total_cents), 0) from purchase_orders where organization_id = p_org and status = 'received' and received_at > now() - make_interval(days => p_days)),
    'price_alerts', (select count(*) from price_alerts where organization_id = p_org and purchased_at > now() - make_interval(days => p_days)),
    'open_requests', (select count(*) from requests where organization_id = p_org and status in ('aberta','em_andamento','aguardando')),
    'expiring_warranties', (select count(*) from warranties where organization_id = p_org and status = 'active' and expires_at < current_date + 30)
  );
end $$;
