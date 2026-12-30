-- À exécuter une fois après 013 : téléphone du propriétaire, un seul essai par numéro, demande d'achat.
begin;
alter table private.accounts add column phone text, add column purchase_requested_at timestamptz;
-- Sans lien vers le compte : supprimer un compte ne redonne pas un essai.
create table private.trial_phones (phone text primary key, trial_ends_at timestamptz not null);
revoke all on private.trial_phones from public, anon, authenticated;

create function public.set_phone(p_phone text) returns void language plpgsql security definer set search_path = '' as $$
declare v text := regexp_replace(regexp_replace(p_phone, '[^0-9]', '', 'g'), '^(00)?213', '0');
begin
  if v !~ '^[0-9]{8,15}$' then raise exception 'Numéro de téléphone invalide'; end if;
  insert into private.trial_phones select v, trial_ends_at from private.accounts where user_id = auth.uid() and phone is null on conflict do nothing;
  update private.accounts a set phone = v, trial_ends_at = least(a.trial_ends_at, t.trial_ends_at)
    from private.trial_phones t where a.user_id = auth.uid() and a.phone is null and t.phone = v;
end $$;

create function public.request_purchase() returns void language sql security definer set search_path = '' as $$
  update private.accounts set purchase_requested_at = now() where user_id = auth.uid()
$$;

create or replace function public.my_account() returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('allowed', private.allowed(a.user_id), 'blocked', a.blocked,
    'approved', a.approved_at is not null or m.user_id is not null, 'trial_ends_at', a.trial_ends_at, 'now', now(),
    'needs_phone', a.phone is null and a.approved_at is null and m.user_id is null,
    'purchase_requested', a.purchase_requested_at is not null)
  from private.accounts a left join private.admins m on m.user_id = a.user_id where a.user_id = (select auth.uid())
$$;

drop function public.admin_list_accounts();
create function public.admin_list_accounts() returns table (id uuid, email text, store_name text,
  verified boolean, blocked boolean, approved boolean, trial_ends_at timestamptz, created_at timestamptz, last_sign_in_at timestamptz,
  phone text, purchase_requested_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query select u.id, u.email::text, s.name, u.email_confirmed_at is not null, a.blocked, a.approved_at is not null,
      a.trial_ends_at, u.created_at, u.last_sign_in_at, a.phone, a.purchase_requested_at
    from auth.users u join private.accounts a on a.user_id = u.id left join public.stores s on s.owner_id = u.id
    where not exists (select 1 from private.admins m where m.user_id = u.id)
    order by u.created_at desc;
end $$;
revoke execute on function public.admin_list_accounts(), public.set_phone(text), public.request_purchase() from public, anon;
grant execute on function public.admin_list_accounts(), public.set_phone(text), public.request_purchase() to authenticated;
commit;
