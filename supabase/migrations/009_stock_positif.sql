-- À exécuter une fois après 008 : le stock ne descend jamais sous 0.
begin;
create function private.stock_min_zero() returns trigger language plpgsql set search_path = '' as $$
begin new.quantity := greatest(new.quantity, 0); return new; end $$;
create trigger stock_min_zero before insert or update on public.products
  for each row execute function private.stock_min_zero();
update public.products set quantity = 0 where quantity < 0;
commit;
