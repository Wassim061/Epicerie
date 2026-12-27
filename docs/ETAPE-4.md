# Étape 4 : authentification et magasins

## Réglage Supabase (pour les tests)

Authentication > Sign In / Providers > Email : désactivez « Confirm email », puis enregistrez.
Le service d'e-mail gratuit de Supabase est très limité ; il sera réglé avant la mise en production.

## Tests

1. Créez un compte (mot de passe de 8 caractères minimum), puis un magasin « A ».
2. Rechargez la page : le magasin A reste affiché.
3. F12 > Network > Offline, rechargez : le magasin s'affiche, badge « Hors ligne ». Remettez « No throttling ».
4. Déconnectez-vous, essayez un mauvais mot de passe : message d'erreur.
5. Créez un second compte et un magasin « B » : le magasin A n'apparaît jamais.

La récupération d'un mot de passe oublié n'est pas incluse.

## Fichiers

Nouveaux : `src\features\auth\` (5 fichiers), `src\features\settings\AccountPanel.tsx`, `src\lib\localCache.ts`.
Modifiés : `src\App.tsx`, `src\lib\supabase.ts`, `package.json`.
