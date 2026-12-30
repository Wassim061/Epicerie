-- À exécuter une fois après 015 : nom/téléphone à l'inscription et messagerie d'aide.
begin;
create or replace function private.new_account() returns trigger language plpgsql security definer set search_path = '' as $$
declare v text := regexp_replace(regexp_replace(coalesce(new.raw_user_meta_data ->> 'phone', ''), '[^0-9]', '', 'g'), '^(00)?213', '0');
begin
  insert into private.accounts (user_id) values (new.id);
  if v ~ '^[0-9]{8,15}$' then
    insert into private.trial_phones select v, trial_ends_at from private.accounts where user_id = new.id on conflict do nothing;
    update private.accounts a set phone = v, trial_ends_at = least(a.trial_ends_at, t.trial_ends_at)
      from private.trial_phones t where a.user_id = new.id and t.phone = v;
  end if;
  return new;
end $$;

create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.admins where user_id = auth.uid())
$$;
create table public.support_messages (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  from_admin boolean not null default false,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
alter table public.support_messages enable row level security;
revoke all on public.support_messages from anon, authenticated;
grant select, insert on public.support_messages to authenticated;
create policy lire on public.support_messages for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy ecrire on public.support_messages for insert to authenticated
  with check ((user_id = auth.uid() and not from_admin) or (from_admin and public.is_admin()));

create function public.support_contacts() returns table (id uuid, name text, email text, phone text)
language sql stable security definer set search_path = '' as $$
  select u.id, trim(concat(u.raw_user_meta_data ->> 'last_name', ' ', u.raw_user_meta_data ->> 'first_name')), u.email::text, a.phone
  from auth.users u join private.accounts a on a.user_id = u.id
  where public.is_admin() and exists (select 1 from public.support_messages m where m.user_id = u.id)
$$;
revoke execute on function public.is_admin(), public.support_contacts() from public, anon;
grant execute on function public.is_admin(), public.support_contacts() to authenticated;
commit;
