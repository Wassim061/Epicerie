-- À exécuter une fois après 011 : refuse d'écraser un produit modifié sur un autre appareil.
begin;
alter function public.apply_operation(uuid, text, jsonb) rename to apply_operation_v4;
revoke execute on function public.apply_operation_v4(uuid, text, jsonb) from public, anon, authenticated;

create function public.apply_operation(p_op_id uuid, p_type text, p_payload jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_store uuid := private.my_store_id();
  b jsonb := p_payload -> 'base';
  r public.products;
begin
  if v_store is null then raise exception 'Aucun magasin pour cet utilisateur'; end if;
  if p_type = 'upsert_product' and b is not null and not exists
     (select 1 from public.processed_operations where store_id = v_store and op_id = p_op_id) then
    select * into r from public.products where store_id = v_store and id = (p_payload ->> 'id')::uuid for update;
    if found and (r.name, r.barcode, r.purchase_price, r.sale_price, r.min_stock, r.category_id)
       is distinct from (b ->> 'name', b ->> 'barcode', (b ->> 'purchase_price')::bigint,
         (b ->> 'sale_price')::bigint, (b ->> 'min_stock')::numeric, (b ->> 'category_id')::uuid) then
      raise exception 'Conflit : « % » a été modifié sur un autre appareil. Abandonnez cette modification, puis refaites-la.', r.name;
    end if;
  end if;
  return public.apply_operation_v4(p_op_id, p_type, p_payload);
end $$;
revoke execute on function public.apply_operation(uuid, text, jsonb) from public, anon;
grant execute on function public.apply_operation(uuid, text, jsonb) to authenticated;
commit;
