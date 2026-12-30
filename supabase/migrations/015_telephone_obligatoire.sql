-- À exécuter une fois après 014 : le serveur exige le numéro avant de créer un magasin à l'essai.
begin;
create function private.require_phone() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from private.accounts where user_id = new.owner_id and approved_at is null and phone is null)
     and not exists (select 1 from private.admins where user_id = new.owner_id) then
    raise exception 'Enregistrez d’abord votre numéro de téléphone';
  end if;
  return new;
end $$;
revoke execute on function private.require_phone() from public, anon, authenticated;
create trigger require_phone before insert on public.stores for each row execute function private.require_phone();
commit;
