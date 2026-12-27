-- Épicerie : schéma complet. À exécuter UNE fois dans un projet Supabase neuf.
-- En cas d'erreur, rien n'est créé (tout est dans une seule transaction).
begin;

create schema private;
revoke all on schema private from public, anon, authenticated;

-- Argent : centimes (bigint). Quantités : 3 décimales (vente au poids).

create table public.stores (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  phone text,
  address text,
  currency text not null default 'DZD' check (currency = 'DZD'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key,
  store_id uuid not null references public.stores (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (store_id, id)
);

create table public.products (
  id uuid primary key,
  store_id uuid not null references public.stores (id) on delete cascade,
  category_id uuid,
  name text not null check (length(trim(name)) between 1 and 120),
  barcode text,
  purchase_price bigint not null default 0 check (purchase_price >= 0),
  sale_price bigint not null default 0 check (sale_price >= 0),
  quantity numeric(12,3) not null default 0,  -- tenue à jour par les mouvements
  min_stock numeric(12,3) not null default 0 check (min_stock >= 0),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (store_id, id),
  foreign key (store_id, category_id) references public.categories (store_id, id)
);
create unique index products_barcode_unique on public.products (store_id, barcode)
  where barcode is not null and deleted_at is null;

create table public.suppliers (
  id uuid primary key,
  store_id uuid not null references public.stores (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  phone text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (store_id, id)
);

create table public.purchases (
  id uuid primary key,
  store_id uuid not null references public.stores (id) on delete cascade,
  supplier_id uuid,
  total bigint not null default 0 check (total >= 0),
  note text,
  purchased_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (store_id, id),
  foreign key (store_id, supplier_id) references public.suppliers (store_id, id)
);

create table public.purchase_items (
  id uuid primary key,
  store_id uuid not null references public.stores (id) on delete cascade,
  purchase_id uuid not null,
  product_id uuid not null,
  quantity numeric(12,3) not null check (quantity > 0),
  unit_cost bigint not null check (unit_cost >= 0),
  expiry_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (store_id, id),
  foreign key (store_id, purchase_id) references public.purchases (store_id, id),
  foreign key (store_id, product_id) references public.products (store_id, id)
);

create table public.product_lots (
  id uuid primary key,
  store_id uuid not null references public.stores (id) on delete cascade,
  product_id uuid not null,
  purchase_item_id uuid,
  quantity_remaining numeric(12,3) not null check (quantity_remaining >= 0),
  unit_cost bigint not null check (unit_cost >= 0),
  expiry_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (store_id, id),
  foreign key (store_id, product_id) references public.products (store_id, id),
  foreign key (store_id, purchase_item_id) references public.purchase_items (store_id, id)
);

create table public.sales (
  id uuid primary key,
  store_id uuid not null references public.stores (id) on delete cascade,
  invoice_number text not null,
  total bigint not null default 0 check (total >= 0),
  sold_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (store_id, id),
  unique (store_id, invoice_number)
);

create table public.sale_items (
  id uuid primary key,
  store_id uuid not null references public.stores (id) on delete cascade,
  sale_id uuid not null,
  product_id uuid not null,
  product_name text not null,
  quantity numeric(12,3) not null check (quantity > 0),
  unit_price bigint not null check (unit_price >= 0),
  unit_cost bigint not null default 0 check (unit_cost >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (store_id, sale_id) references public.sales (store_id, id),
  foreign key (store_id, product_id) references public.products (store_id, id)
);

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  product_id uuid not null,
  lot_id uuid,
  type text not null check (type in ('initial','purchase','sale','damaged','lost','expired','adjustment')),
  quantity numeric(12,3) not null check (quantity <> 0),  -- positive : entrée, négative : sortie
  unit_cost bigint not null default 0,
  reference_id uuid,
  reason text,
  occurred_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (store_id, product_id) references public.products (store_id, id),
  foreign key (store_id, lot_id) references public.product_lots (store_id, id)
);

create table public.expenses (
  id uuid primary key,
  store_id uuid not null references public.stores (id) on delete cascade,
  category text not null check (category in ('loyer','electricite','eau','internet','transport','salaire','impots','autre')),
  amount bigint not null check (amount > 0),
  spent_on date not null,
  note text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.processed_operations (
  store_id uuid not null references public.stores (id) on delete cascade,
  op_id uuid not null,
  op_type text not null,
  created_at timestamptz not null default now(),
  primary key (store_id, op_id)
);

-- updated_at, RLS et droits : lecture seule pour l'application.
create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create function private.my_store_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.stores where owner_id = (select auth.uid())
$$;
-- Les règles RLS appellent cette fonction avec le rôle de l'utilisateur.
grant usage on schema private to authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.my_store_id() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['stores','categories','products','suppliers','purchases','purchase_items',
      'product_lots','sales','sale_items','stock_movements','expenses','processed_operations']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    if t = 'stores' then
      execute 'create policy lecture on public.stores for select to authenticated
               using (owner_id = (select auth.uid()))';
    else
      execute format('create policy lecture on public.%I for select to authenticated
                      using (store_id = (select private.my_store_id()))', t);
      execute format('create index on public.%I (store_id%s)', t,
                     case when t = 'processed_operations' then '' else ', updated_at' end);
    end if;
    if t <> 'processed_operations' then
      execute format('create trigger touch before insert or update on public.%I
                      for each row execute function private.touch_updated_at()', t);
    end if;
  end loop;
end $$;

-- Ajoute un mouvement et met à jour la quantité du produit.
create function private.move_stock(
  p_store uuid, p_product uuid, p_lot uuid, p_type text, p_qty numeric,
  p_cost bigint, p_ref uuid, p_reason text, p_at timestamptz
) returns void language plpgsql set search_path = '' as $$
begin
  insert into public.stock_movements
    (store_id, product_id, lot_id, type, quantity, unit_cost, reference_id, reason, occurred_at)
  values (p_store, p_product, p_lot, p_type, p_qty, p_cost, p_ref, p_reason, p_at);
  update public.products set quantity = quantity + p_qty where store_id = p_store and id = p_product;
end $$;

-- Sortie de stock : le lot qui expire en premier sort en premier.
-- Renvoie le coût total. Le stock peut devenir négatif : une vente n'est jamais refusée.
create function private.consume_stock(
  p_store uuid, p_product uuid, p_qty numeric, p_type text,
  p_ref uuid, p_reason text, p_at timestamptz, p_only_lot uuid default null
) returns numeric language plpgsql set search_path = '' as $$
declare
  v_left numeric := p_qty;
  v_take numeric;
  v_cost numeric := 0;
  v_default_cost bigint;
  lot record;
begin
  select purchase_price into v_default_cost from public.products
   where store_id = p_store and id = p_product for update;
  if not found then raise exception 'Produit introuvable'; end if;

  for lot in
    select id, quantity_remaining, unit_cost from public.product_lots
     where store_id = p_store and product_id = p_product and quantity_remaining > 0
       and (p_only_lot is null or id = p_only_lot)
     order by expiry_date asc nulls last, created_at, id
     for update
  loop
    exit when v_left <= 0;
    v_take := least(v_left, lot.quantity_remaining);
    update public.product_lots set quantity_remaining = quantity_remaining - v_take where id = lot.id;
    perform private.move_stock(p_store, p_product, lot.id, p_type, -v_take, lot.unit_cost, p_ref, p_reason, p_at);
    v_cost := v_cost + v_take * lot.unit_cost;
    v_left := v_left - v_take;
  end loop;

  if v_left > 0 then
    if p_only_lot is not null then raise exception 'Quantité supérieure au lot choisi'; end if;
    perform private.move_stock(p_store, p_product, null, p_type, -v_left, v_default_cost, p_ref, p_reason, p_at);
    v_cost := v_cost + v_left * v_default_cost;
  end if;
  return v_cost;
end $$;

-- Entrée de stock avec création d'un lot (achat ou stock initial).
create function private.add_lot(
  p_store uuid, p_product uuid, p_lot uuid, p_item uuid, p_qty numeric,
  p_cost bigint, p_expiry date, p_type text, p_ref uuid, p_at timestamptz
) returns void language plpgsql set search_path = '' as $$
declare v_current numeric;
begin
  select quantity into v_current from public.products
   where store_id = p_store and id = p_product for update;
  if not found then raise exception 'Produit introuvable'; end if;
  -- Si le stock était négatif, l'entrée comble d'abord le manque.
  insert into public.product_lots
    (id, store_id, product_id, purchase_item_id, quantity_remaining, unit_cost, expiry_date)
  values (p_lot, p_store, p_product, p_item, greatest(0, p_qty + least(0, v_current)), p_cost, p_expiry);
  perform private.move_stock(p_store, p_product, p_lot, p_type, p_qty, p_cost, p_ref, null, p_at);
end $$;

revoke execute on function private.move_stock, private.consume_stock, private.add_lot,
  private.touch_updated_at from public, anon, authenticated;

-- Création du magasin (un par compte). Rejouable sans doublon.
create function public.create_store(p_name text) returns public.stores
language plpgsql security definer set search_path = '' as $$
declare v_row public.stores;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  insert into public.stores (owner_id, name) values (auth.uid(), trim(p_name))
  on conflict (owner_id) do nothing;
  select * into v_row from public.stores where owner_id = auth.uid();
  return v_row;
end $$;

-- Seule porte d'écriture : vérifie, applique une seule fois, tout ou rien.
create function public.apply_operation(p_op_id uuid, p_type text, p_payload jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_store uuid := private.my_store_id();
  p jsonb := p_payload;
  v_id uuid := (p_payload ->> 'id')::uuid;
  v_at timestamptz := coalesce((p_payload ->> 'at')::timestamptz, now());
  v_count int;
  v_total bigint := 0;
  v_qty numeric;
  v_cost numeric;
  item jsonb;
begin
  if v_store is null then raise exception 'Aucun magasin pour cet utilisateur'; end if;

  insert into public.processed_operations (store_id, op_id, op_type)
  values (v_store, p_op_id, p_type) on conflict do nothing;
  if not found then return 'duplicate'; end if;

  case p_type
  when 'update_store' then
    update public.stores set name = trim(p ->> 'name'), phone = p ->> 'phone', address = p ->> 'address'
     where id = v_store;

  when 'upsert_category' then
    insert into public.categories as t (id, store_id, name) values (v_id, v_store, trim(p ->> 'name'))
    on conflict (id) do update set name = excluded.name where t.store_id = v_store;
    get diagnostics v_count = row_count;
    if v_count = 0 then raise exception 'Accès refusé'; end if;

  when 'delete_category' then
    update public.products set category_id = null where store_id = v_store and category_id = v_id;
    update public.categories set deleted_at = now() where store_id = v_store and id = v_id;

  when 'upsert_product' then
    v_qty := coalesce((p ->> 'initial_quantity')::numeric, 0);
    if v_qty < 0 then raise exception 'Quantité initiale négative'; end if;
    select count(*) into v_count from public.products where id = v_id;
    insert into public.products as t
      (id, store_id, category_id, name, barcode, purchase_price, sale_price, min_stock)
    values (v_id, v_store, (p ->> 'category_id')::uuid, trim(p ->> 'name'),
            nullif(trim(p ->> 'barcode'), ''), (p ->> 'purchase_price')::bigint,
            (p ->> 'sale_price')::bigint, coalesce((p ->> 'min_stock')::numeric, 0))
    on conflict (id) do update set
      category_id = excluded.category_id, name = excluded.name, barcode = excluded.barcode,
      purchase_price = excluded.purchase_price, sale_price = excluded.sale_price,
      min_stock = excluded.min_stock
    where t.store_id = v_store;
    if not exists (select 1 from public.products where store_id = v_store and id = v_id) then
      raise exception 'Accès refusé';
    end if;
    -- La quantité initiale ne compte qu'à la création.
    if v_count = 0 and v_qty > 0 then
      perform private.add_lot(v_store, v_id, (p ->> 'lot_id')::uuid, null, v_qty,
        (p ->> 'purchase_price')::bigint, (p ->> 'expiry_date')::date, 'initial', v_id, v_at);
    end if;

  when 'delete_product' then
    update public.products set deleted_at = now() where store_id = v_store and id = v_id;

  when 'upsert_supplier' then
    insert into public.suppliers as t (id, store_id, name, phone)
    values (v_id, v_store, trim(p ->> 'name'), p ->> 'phone')
    on conflict (id) do update set name = excluded.name, phone = excluded.phone where t.store_id = v_store;
    get diagnostics v_count = row_count;
    if v_count = 0 then raise exception 'Accès refusé'; end if;

  when 'delete_supplier' then
    update public.suppliers set deleted_at = now() where store_id = v_store and id = v_id;

  when 'create_sale' then
    if coalesce(jsonb_array_length(p -> 'items'), 0) = 0 then raise exception 'Vente vide'; end if;
    insert into public.sales (id, store_id, invoice_number, sold_at)
    values (v_id, v_store, p ->> 'invoice_number', v_at);
    for item in select value from jsonb_array_elements(p -> 'items') loop
      v_qty := (item ->> 'quantity')::numeric(12,3);
      if v_qty is null or v_qty <= 0 then raise exception 'Quantité invalide'; end if;
      v_cost := private.consume_stock(v_store, (item ->> 'product_id')::uuid, v_qty, 'sale', v_id, null, v_at);
      insert into public.sale_items
        (id, store_id, sale_id, product_id, product_name, quantity, unit_price, unit_cost)
      values ((item ->> 'id')::uuid, v_store, v_id, (item ->> 'product_id')::uuid,
              item ->> 'product_name', v_qty, (item ->> 'unit_price')::bigint, round(v_cost / v_qty));
      v_total := v_total + round(v_qty * (item ->> 'unit_price')::bigint);
    end loop;
    update public.sales set total = v_total where id = v_id;

  when 'create_purchase' then
    if coalesce(jsonb_array_length(p -> 'items'), 0) = 0 then raise exception 'Achat vide'; end if;
    insert into public.purchases (id, store_id, supplier_id, note, purchased_at)
    values (v_id, v_store, (p ->> 'supplier_id')::uuid, p ->> 'note', v_at);
    for item in select value from jsonb_array_elements(p -> 'items') loop
      v_qty := (item ->> 'quantity')::numeric(12,3);
      if v_qty is null or v_qty <= 0 then raise exception 'Quantité invalide'; end if;
      insert into public.purchase_items
        (id, store_id, purchase_id, product_id, quantity, unit_cost, expiry_date)
      values ((item ->> 'id')::uuid, v_store, v_id, (item ->> 'product_id')::uuid, v_qty,
              (item ->> 'unit_cost')::bigint, (item ->> 'expiry_date')::date);
      perform private.add_lot(v_store, (item ->> 'product_id')::uuid, (item ->> 'lot_id')::uuid,
        (item ->> 'id')::uuid, v_qty, (item ->> 'unit_cost')::bigint,
        (item ->> 'expiry_date')::date, 'purchase', v_id, v_at);
      update public.products set purchase_price = (item ->> 'unit_cost')::bigint
       where store_id = v_store and id = (item ->> 'product_id')::uuid;
      v_total := v_total + round(v_qty * (item ->> 'unit_cost')::bigint);
    end loop;
    update public.purchases set total = v_total where id = v_id;

  when 'stock_adjustment' then
    v_qty := (p ->> 'quantity')::numeric(12,3);
    if v_qty is null or v_qty = 0 then raise exception 'Quantité invalide'; end if;
    if p ->> 'reason_type' in ('damaged','lost','expired') then
      if v_qty < 0 then raise exception 'La quantité perdue doit être positive'; end if;
      perform private.consume_stock(v_store, (p ->> 'product_id')::uuid, v_qty, p ->> 'reason_type',
        v_id, p ->> 'note', v_at, (p ->> 'lot_id')::uuid);
    elsif p ->> 'reason_type' = 'adjustment' then
      -- Correction d'inventaire : quantité positive (ajout) ou négative (retrait).
      if v_qty < 0 then
        perform private.consume_stock(v_store, (p ->> 'product_id')::uuid, -v_qty, 'adjustment',
          v_id, p ->> 'note', v_at);
      else
        perform private.add_lot(v_store, (p ->> 'product_id')::uuid, (p ->> 'new_lot_id')::uuid, null,
          v_qty, coalesce((select purchase_price from public.products
                            where store_id = v_store and id = (p ->> 'product_id')::uuid), 0),
          null, 'adjustment', v_id, v_at);
      end if;
    else
      raise exception 'Motif inconnu';
    end if;

  when 'upsert_expense' then
    insert into public.expenses as t (id, store_id, category, amount, spent_on, note)
    values (v_id, v_store, p ->> 'category', (p ->> 'amount')::bigint, (p ->> 'spent_on')::date, p ->> 'note')
    on conflict (id) do update set category = excluded.category, amount = excluded.amount,
      spent_on = excluded.spent_on, note = excluded.note
    where t.store_id = v_store;
    get diagnostics v_count = row_count;
    if v_count = 0 then raise exception 'Accès refusé'; end if;

  when 'delete_expense' then
    update public.expenses set deleted_at = now() where store_id = v_store and id = v_id;

  else
    raise exception 'Opération inconnue : %', p_type;
  end case;

  return 'applied';
end $$;

revoke execute on function public.create_store(text), public.apply_operation(uuid, text, jsonb)
  from public, anon;
grant execute on function public.create_store(text), public.apply_operation(uuid, text, jsonb)
  to authenticated;

commit;
