-- À exécuter UNE fois après 009 : essai 15 jours, blocage, validation à vie.
begin;
create table private.accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  trial_ends_at timestamptz not null default now() + interval '15 days',
  approved_at timestamptz,
  blocked boolean not null default false
);
revoke all on private.accounts from public, anon, authenticated;
-- Les comptes déjà existants restent valides à vie.
insert into private.accounts (user_id, approved_at) select id, now() from auth.users;

create function private.new_account() returns trigger language plpgsql security definer set search_path = '' as $$
begin insert into private.accounts (user_id) values (new.id); return new; end $$;
create trigger new_account after insert on auth.users for each row execute function private.new_account();

create function private.allowed(p_user uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.admins where user_id = p_user)
      or exists (select 1 from private.accounts where user_id = p_user and not blocked
                 and (approved_at is not null or trial_ends_at > now()))
$$;
revoke execute on function private.new_account(), private.allowed(uuid) from public, anon, authenticated;

-- Toutes les lectures et écritures passent par cette fonction : un compte bloqué n'accède plus à rien.
create or replace function private.my_store_id() returns uuid language sql stable security definer set search_path = '' as $$
  select id from public.stores where owner_id = (select auth.uid()) and private.allowed((select auth.uid()))
$$;

create function public.my_account() returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('allowed', private.allowed(a.user_id), 'blocked', a.blocked,
    'approved', a.approved_at is not null, 'trial_ends_at', a.trial_ends_at)
  from private.accounts a where a.user_id = (select auth.uid())
$$;

create function public.admin_list_accounts() returns table (id uuid, email text, store_name text,
  verified boolean, blocked boolean, approved boolean, trial_ends_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query select u.id, u.email::text, s.name, u.email_confirmed_at is not null, a.blocked, a.approved_at is not null, a.trial_ends_at
    from auth.users u join private.accounts a on a.user_id = u.id
    left join public.stores s on s.owner_id = u.id
    where not exists (select 1 from private.admins m where m.user_id = u.id)
    order by u.created_at desc;
end $$;

create function public.admin_set_account(p_user uuid, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if exists (select 1 from private.admins where user_id = p_user) then raise exception 'Compte administrateur protégé'; end if;
  if p_action = 'approve' then update private.accounts set approved_at = now(), blocked = false where user_id = p_user;
  elsif p_action = 'block' then update private.accounts set blocked = true where user_id = p_user;
  elsif p_action = 'unblock' then update private.accounts set blocked = false where user_id = p_user;
  elsif p_action = 'delete' then delete from auth.users where id = p_user;
  else raise exception 'Action inconnue';
  end if;
end $$;
revoke execute on function public.my_account(), public.admin_list_accounts(), public.admin_set_account(uuid, text) from public, anon;
grant execute on function public.my_account(), public.admin_list_accounts(), public.admin_set_account(uuid, text) to authenticated;
commit;
