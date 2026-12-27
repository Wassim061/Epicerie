-- À exécuter UNE fois après 003 : comptes administrateurs.
begin;

create table private.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
revoke all on private.admins from public, anon, authenticated;

create function private.require_admin() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.admins where user_id = (select auth.uid())) then
    raise exception 'Accès refusé';
  end if;
end $$;
revoke execute on function private.require_admin() from public, anon, authenticated;

create function public.admin_list_users() returns table (id uuid, email text, store_name text)
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query
    select u.id, u.email::text, s.name
      from auth.users u
      left join public.stores s on s.owner_id = u.id
     where not exists (select 1 from private.admins a where a.user_id = u.id)
     order by u.email;
end $$;

create function public.admin_reset_password(p_user uuid, p_password text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if length(p_password) < 8 then raise exception 'Mot de passe trop court'; end if;
  if exists (select 1 from private.admins where user_id = p_user) then
    raise exception 'Impossible de modifier un autre administrateur';
  end if;
  update auth.users
     set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')),
         updated_at = now()
   where id = p_user;
  if not found then raise exception 'Compte introuvable'; end if;
  -- Déconnecte les anciens appareils de ce compte.
  delete from auth.sessions where user_id = p_user;
end $$;

revoke execute on function public.admin_list_users(), public.admin_reset_password(uuid, text) from public, anon;
grant execute on function public.admin_list_users(), public.admin_reset_password(uuid, text) to authenticated;

commit;
