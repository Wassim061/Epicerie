-- À exécuter UNE fois après 004. Carnet de crédit.
begin;
create table public.customer_payments (
  id uuid primary key,
  store_id uuid not null references public.stores (id) on delete cascade,
  customer_id uuid not null,
  amount bigint not null check (amount > 0),
  paid_at timestamptz not null,
  foreign key (store_id, customer_id) references public.customers (store_id, id)
);
alter table public.customer_payments enable row level security;
revoke all on public.customer_payments from anon, authenticated;
grant select on public.customer_payments to authenticated;
create policy lecture on public.customer_payments for select to authenticated using (store_id = (select private.my_store_id()));

alter function public.apply_operation(uuid, text, jsonb) rename to apply_operation_v2;
revoke execute on function public.apply_operation_v2(uuid, text, jsonb) from public, anon, authenticated;

create function public.apply_operation(p_op_id uuid, p_type text, p_payload jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare v_store uuid := private.my_store_id();
begin
  if v_store is null then raise exception 'Aucun magasin pour cet utilisateur'; end if;
  if p_type = 'customer_payment' then
    insert into public.processed_operations (store_id, op_id, op_type) values (v_store, p_op_id, p_type) on conflict do nothing;
    if not found then return 'duplicate'; end if;
    insert into public.customer_payments (id, store_id, customer_id, amount, paid_at)
    values ((p_payload ->> 'id')::uuid, v_store, (p_payload ->> 'customer_id')::uuid, (p_payload ->> 'amount')::bigint, (p_payload ->> 'at')::timestamptz);
    return 'applied';
  end if;
  if p_type = 'create_sale' and p_payload ->> 'payment_method' = 'Crédit' and p_payload ->> 'customer_id' is null then
    raise exception 'Client obligatoire pour une vente à crédit';
  end if;
  return public.apply_operation_v2(p_op_id, p_type, p_payload);
end $$;
revoke execute on function public.apply_operation(uuid, text, jsonb) from public, anon;
grant execute on function public.apply_operation(uuid, text, jsonb) to authenticated;
commit;
