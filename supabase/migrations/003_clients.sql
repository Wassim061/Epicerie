-- À exécuter UNE fois après 002.
begin;
create table public.customers (
  id uuid primary key,
  store_id uuid not null references public.stores (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  phone text,
  deleted_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (store_id, id)
);
alter table public.customers enable row level security;
revoke all on public.customers from anon, authenticated;
grant select on public.customers to authenticated;
create policy lecture on public.customers for select to authenticated using (store_id = (select private.my_store_id()));
alter table public.sales add column customer_id uuid,
  add foreign key (store_id, customer_id) references public.customers (store_id, id);

create or replace function public.apply_operation(p_op_id uuid, p_type text, p_payload jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_store uuid := private.my_store_id();
  v_result text;
begin
  if v_store is null then raise exception 'Aucun magasin pour cet utilisateur'; end if;
  if p_type = 'upsert_customer' then
    insert into public.processed_operations (store_id, op_id, op_type) values (v_store, p_op_id, p_type) on conflict do nothing;
    if not found then return 'duplicate'; end if;
    insert into public.customers as t (id, store_id, name, phone)
    values ((p_payload ->> 'id')::uuid, v_store, trim(p_payload ->> 'name'), p_payload ->> 'phone')
    on conflict (id) do update set name = excluded.name, phone = excluded.phone, updated_at = now() where t.store_id = v_store;
    if not found then raise exception 'Accès refusé'; end if;
    return 'applied';
  end if;
  v_result := public.apply_operation_v1(p_op_id, p_type, p_payload);
  if v_result = 'applied' and p_type = 'create_sale' then
    update public.sales set
      customer_id = (p_payload ->> 'customer_id')::uuid,
      discount = coalesce((p_payload ->> 'discount')::bigint, 0),
      total = total - coalesce((p_payload ->> 'discount')::bigint, 0),
      payment_method = coalesce(p_payload ->> 'payment_method', 'Espèces'),
      paid = coalesce((p_payload ->> 'paid')::bigint, total)
    where id = (p_payload ->> 'id')::uuid and store_id = v_store;
  end if;
  return v_result;
end $$;
commit;
