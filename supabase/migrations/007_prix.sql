-- À exécuter APRÈS l'import du CSV. Prix indicatifs en DA, modifiables dans chaque magasin.
-- Vente : prix plafonnés. Achat : officiel pour le lait, ESTIMÉ pour l'huile et le sucre.
begin;
alter table public.catalog add column prix_achat numeric, add column prix_vente numeric;
update public.catalog c set prix_achat = v.achat, prix_vente = v.vente
from (values
  ('6130803000014', 23, 25),    -- lait sachet 1 L
  ('6132503570651', 90, 95),    -- sucre blanc 1 kg
  ('6130236002373', 450, 475),  -- sucre 5 kg
  ('6130234002373', 450, 475),  -- sucre Cevital 5 kg
  ('6130234001017', 118, 125),  -- huile Elio 1 L
  ('6130234001024', 237, 250)  -- huile Elio 2 L
) as v(code, achat, vente)
where c.code_barre = v.code;
commit;
