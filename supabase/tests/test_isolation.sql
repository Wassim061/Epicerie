-- Test du schéma : crée deux comptes fictifs, vérifie, puis ANNULE tout.
do $test$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid();
  prod uuid := gen_random_uuid(); sale uuid := gen_random_uuid(); op uuid := gen_random_uuid();
  sale_payload jsonb; r text; n numeric;
begin
  begin
    insert into auth.users (id, email) values (a, a || '@test.invalid'), (b, b || '@test.invalid');

    -- Magasin A
    set local role authenticated;
    perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', a::text, true);
    perform public.create_store('Magasin A');
    perform public.create_store('Magasin A bis');
    assert (select count(*) from public.stores) = 1, 'un seul magasin par compte';

    perform public.apply_operation(gen_random_uuid(), 'upsert_product', jsonb_build_object(
      'id', prod, 'name', 'Lait', 'barcode', '613', 'purchase_price', 8000, 'sale_price', 10000,
      'initial_quantity', 10, 'lot_id', gen_random_uuid()));
    perform public.apply_operation(gen_random_uuid(), 'create_purchase', jsonb_build_object(
      'id', gen_random_uuid(), 'items', jsonb_build_array(jsonb_build_object(
        'id', gen_random_uuid(), 'lot_id', gen_random_uuid(), 'product_id', prod,
        'quantity', 5, 'unit_cost', 9000, 'expiry_date', '2030-01-01'))));

    sale_payload := jsonb_build_object('id', sale, 'invoice_number', 'T-1', 'items',
      jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'product_id', prod,
        'product_name', 'Lait', 'quantity', 7, 'unit_price', 10000)));
    r := public.apply_operation(op, 'create_sale', sale_payload);
    assert r = 'applied', 'vente appliquée';
    r := public.apply_operation(op, 'create_sale', sale_payload);
    assert r = 'duplicate', 'vente rejouée ignorée';

    select quantity into n from public.products where id = prod;
    assert n = 8, 'stock attendu 8, obtenu ' || n;
    assert (select total from public.sales where id = sale) = 70000, 'total de la vente';
    -- 5 unités du lot daté (9000) puis 2 du lot sans date (8000)
    assert (select unit_cost from public.sale_items where sale_id = sale) = 8714, 'coût par lots';
    assert (select sum(quantity) from public.stock_movements where product_id = prod) = 8, 'mouvements';
    assert (select sum(quantity_remaining) from public.product_lots where product_id = prod) = 8, 'lots';

    perform public.apply_operation(gen_random_uuid(), 'stock_adjustment', jsonb_build_object(
      'id', gen_random_uuid(), 'product_id', prod, 'quantity', 1, 'reason_type', 'damaged'));
    perform public.apply_operation(gen_random_uuid(), 'upsert_expense', jsonb_build_object(
      'id', gen_random_uuid(), 'category', 'loyer', 'amount', 3000000, 'spent_on', '2026-12-01'));
    assert (select quantity from public.products where id = prod) = 7, 'perte déduite';

    -- Écriture directe interdite
    begin
      update public.products set sale_price = 1;
      raise exception 'ECHEC : écriture directe possible';
    exception when insufficient_privilege then null;
    end;

    -- Magasin B : ne voit rien et ne peut rien modifier chez A
    perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', b::text, true);
    perform public.create_store('Magasin B');
    assert (select count(*) from public.stores) = 1, 'B ne voit que son magasin';
    assert (select count(*) from public.products) = 0, 'B voit les produits de A';
    assert (select count(*) from public.sales) = 0, 'B voit les ventes de A';
    assert (select count(*) from public.expenses) = 0, 'B voit les charges de A';
    begin
      perform public.apply_operation(gen_random_uuid(), 'upsert_product', jsonb_build_object(
        'id', prod, 'name', 'Volé', 'purchase_price', 0, 'sale_price', 0));
      raise exception 'ECHEC : B a modifié un produit de A';
    exception when others then
      if sqlerrm <> 'Accès refusé' then raise; end if;
    end;
    begin
      perform public.apply_operation(gen_random_uuid(), 'create_sale',
        jsonb_set(sale_payload, '{id}', to_jsonb(gen_random_uuid())));
      raise exception 'ECHEC : B a vendu un produit de A';
    exception when others then
      if sqlerrm <> 'Produit introuvable' then raise; end if;
    end;

    -- Visiteur non connecté
    set local role anon;
    begin
      perform count(*) from public.products;
      raise exception 'ECHEC : lecture anonyme possible';
    exception when insufficient_privilege then null;
    end;
    begin
      perform public.create_store('Anonyme');
      raise exception 'ECHEC : création anonyme possible';
    exception when insufficient_privilege then null;
    end;

    raise exception 'ANNULER_LE_TEST';
  exception when others then
    if sqlerrm <> 'ANNULER_LE_TEST' then raise; end if;
  end;
end
$test$;

select 'TOUS LES TESTS SONT RÉUSSIS' as resultat;
