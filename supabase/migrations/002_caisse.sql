-- À exécuter UNE fois après 001 : remise, mode de paiement, montant reçu.
begin;
alter table public.sales
  add column discount bigint not null default 0 check (discount >= 0),
  add column payment_method text not null default 'Espèces',
  add column paid bigint not null default 0;

alter function public.apply_operation(uuid, text, jsonb) rename to apply_operation_v1;
revoke execute on function public.apply_operation_v1(uuid, text, jsonb) from public, anon, authenticated;

create function public.apply_operation(p_op_id uuid, p_type text, p_payload jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare v_result text := public.apply_operation_v1(p_op_id, p_type, p_payload);
begin
  if v_result = 'applied' and p_type = 'create_sale' then
    update public.sales set
      discount = coalesce((p_payload ->> 'discount')::bigint, 0),
      total = total - coalesce((p_payload ->> 'discount')::bigint, 0),
      payment_method = coalesce(p_payload ->> 'payment_method', 'Espèces'),
      paid = coalesce((p_payload ->> 'paid')::bigint, total)
    where id = (p_payload ->> 'id')::uuid and store_id = private.my_store_id();
  end if;
  return v_result;
end $$;
revoke execute on function public.apply_operation(uuid, text, jsonb) from public, anon;
grant execute on function public.apply_operation(uuid, text, jsonb) to authenticated;
commit;
