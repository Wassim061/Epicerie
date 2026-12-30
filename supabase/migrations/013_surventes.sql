-- À exécuter une fois après 012 : garde la trace de chaque quantité manquante.
begin;
create table public.stock_shortages (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  product_id uuid not null,
  missing numeric(12,3) not null check (missing > 0),
  occurred_at timestamptz not null default now(),
  resolved_at timestamptz
);
alter table public.stock_shortages enable row level security;
revoke all on public.stock_shortages from anon, authenticated;
grant select on public.stock_shortages to authenticated;
create policy lecture on public.stock_shortages for select to authenticated using (store_id = (select private.my_store_id()));

create or replace function private.stock_min_zero() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.quantity < 0 and tg_op = 'UPDATE' and new.name <> 'Article sans code-barres' then
    insert into public.stock_shortages (store_id, product_id, missing) values (new.store_id, new.id, -new.quantity);
  end if;
  new.quantity := greatest(new.quantity, 0);
  return new;
end $$;

alter function public.apply_operation(uuid, text, jsonb) rename to apply_operation_v5;
revoke execute on function public.apply_operation_v5(uuid, text, jsonb) from public, anon, authenticated;
create function public.apply_operation(p_op_id uuid, p_type text, p_payload jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare v_store uuid := private.my_store_id();
begin
  if v_store is null then raise exception 'Aucun magasin pour cet utilisateur'; end if;
  if p_type = 'resolve_shortage' then
    update public.stock_shortages set resolved_at = now() where store_id = v_store and id = (p_payload ->> 'id')::uuid;
    return 'applied';
  end if;
  return public.apply_operation_v5(p_op_id, p_type, p_payload);
end $$;
revoke execute on function public.apply_operation(uuid, text, jsonb) from public, anon;
grant execute on function public.apply_operation(uuid, text, jsonb) to authenticated;
commit;
