-- À exécuter APRÈS 007. PRIX DE TEST, pas des prix réels.
-- Repères : relevé DCW Mila (février 2026) pour café, eau, jus, soda, yaourt, fromage, pâtes.
-- Le reste est approximatif. Achat = environ 88 % de la vente.
begin;
alter table public.catalog add column prix_estime boolean not null default false;
with base as (
  select code_barre, case
    when d ~ '^(EAU DE (TOIL|PARF)|PARFUM|COFFRET|E/T |EDT |EDP )' then 1500
    when d ~ '^EAU.*JAVEL|^JAVEL' then 90
    when d ~ '^EAU.*(5 ?L)' then 90
    when d ~ '^EAU.*(0[.,]5|50 ?CL|33 ?CL)' then 25
    when d ~ '^EAU' then 40
    when d ~ '^(JUS|NECTAR)' then 100
    when d ~ '^(SODA|LIMONADE|COCA|PEPSI|HAMOUD|FANTA|SPRITE)' then 100
    when d ~ '^(YAOURT|YOGHOURT|YAOUR)' then 25
    when d ~ '^CAMEMBERT' then 190
    when d ~ '^FROMAGE.*(16 ?P)' then 160
    when d ~ '^FROMAGE' then 200
    when d ~ '^LAIT.*(CORPS|TOILETTE|DEMAQ)' then 350
    when d ~ '^LAIT' then 140
    when d ~ '^BEURRE' then 300
    when d ~ '^MARGARINE' then 180
    when d ~ '^CAFE.*(1 ?KG?)( |$)' then 1000
    when d ~ '^CAFE.*500' then 550
    when d ~ '^CAFE' then 300
    when d ~ '^(PATE|SPAGHETTI|MACARONI|COUSCOUS).*500' then 75
    when d ~ '^(PATE|SPAGHETTI|MACARONI|COUSCOUS)' then 120
    when d ~ '^HUILE' then 600
    when d ~ '^SUCRE' then 150
    when d ~ '^SEMOULE' then 300
    when d ~ '^FARINE' then 80
    when d ~ '^RIZ' then 250
    when d ~ '^THE( |$)' then 150
    when d ~ '^(BISCUIT|GAUFRETTE|GALETTE|GAUFRE)' then 80
    when d ~ '^(CHOCOLAT|TABLETTE|CHOC )' then 200
    when d ~ '^(BONBON|CHEWING|SUCETTE|CHEW)' then 20
    when d ~ '^CHIPS' then 60
    when d ~ '^(CONFITURE|MIEL)' then 250
    when d ~ '^(THON|SARDINE)' then 220
    when d ~ '^(TOMATE|HARISSA|MAYONNAISE|KETCHUP)' then 180
    when d ~ '^(SHAMPO|SH |GEL DOUCHE)' then 380
    when d ~ '^SAVON' then 110
    when d ~ '^DENTIFRICE' then 200
    when d ~ '^(DEO|DEODORANT)' then 380
    when d ~ '^(COUCHE|SERVIETTE)' then 450
    when d ~ '^(LESSIVE|DETERGENT)' then 400
    else 100 + (hashtext(code_barre) & 2147483647) % 9 * 50
  end as prix
  from (select code_barre, upper(trim(designation)) as d from public.catalog where prix_vente is null) x
), varie as (
  -- variation de -10 % à +10 %, arrondie à 5 DA
  select code_barre, greatest(10, round(prix * (90 + (hashtext(code_barre) & 2147483647) % 21) / 100.0 / 5) * 5) as vente
  from base
)
update public.catalog c set prix_vente = v.vente, prix_achat = round(v.vente * 0.88), prix_estime = true
from varie v where c.code_barre = v.code_barre;
commit;
