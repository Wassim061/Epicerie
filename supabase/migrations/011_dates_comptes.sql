-- À exécuter une fois après 010 : date de création et dernière connexion.
begin;
drop function public.admin_list_accounts();
create function public.admin_list_accounts() returns table (id uuid, email text, store_name text,
  verified boolean, blocked boolean, approved boolean, trial_ends_at timestamptz, created_at timestamptz, last_sign_in_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query select u.id, u.email::text, s.name, u.email_confirmed_at is not null, a.blocked, a.approved_at is not null,
      a.trial_ends_at, u.created_at, u.last_sign_in_at
    from auth.users u join private.accounts a on a.user_id = u.id
    left join public.stores s on s.owner_id = u.id
    where not exists (select 1 from private.admins m where m.user_id = u.id)
    order by u.created_at desc;
end $$;
revoke execute on function public.admin_list_accounts() from public, anon;
grant execute on function public.admin_list_accounts() to authenticated;
commit;
