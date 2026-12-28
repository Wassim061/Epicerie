-- À exécuter UNE fois après 005. Catalogue commun + suppression d'un client.
begin;
-- Mêmes noms de colonnes que le fichier CSV. Lecture seule pour les magasins.
create table public.catalog (
  code_barre text primary key,
  reference text,
  designation text not null,
  tva_pct numeric
);
alter table public.catalog enable row level security;
revoke all on public.catalog from anon, authenticated;
grant select on public.catalog to authenticated;
create policy lecture on public.catalog for select to authenticated using (true);

alter function public.apply_operation(uuid, text, jsonb) rename to apply_operation_v3;
revoke execute on function public.apply_operation_v3(uuid, text, jsonb) from public, anon, authenticated;

create function public.apply_operation(p_op_id uuid, p_type text, p_payload jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare v_store uuid := private.my_store_id();
begin
  if v_store is null then raise exception 'Aucun magasin pour cet utilisateur'; end if;
  if p_type = 'delete_customer' then
    insert into public.processed_operations (store_id, op_id, op_type) values (v_store, p_op_id, p_type) on conflict do nothing;
    if not found then return 'duplicate'; end if;
    update public.customers set deleted_at = now(), updated_at = now()
    where store_id = v_store and id = (p_payload ->> 'id')::uuid;
    return 'applied';
  end if;
  return public.apply_operation_v3(p_op_id, p_type, p_payload);
end $$;
revoke execute on function public.apply_operation(uuid, text, jsonb) from public, anon;
grant execute on function public.apply_operation(uuid, text, jsonb) to authenticated;
commit;
