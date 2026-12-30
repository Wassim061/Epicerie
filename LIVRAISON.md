# Mise en service

## Ordre
1. Sauvegarder la base Supabase.
2. SQL Editor : exécuter dans l'ordre les fichiers de `supabase/migrations` pas encore appliqués (jusqu'à 015). Chacun une seule fois.
3. Variables d'hébergement : `VITE_SUPABASE_URL` et `VITE_SUPABASE_PUBLISHABLE_KEY` (jamais la clé `service_role`).
4. `npm ci && npm test && npm run build`, puis déployer (HTTPS obligatoire).

## Recette avant ouverture aux clients (appareil Android réel)
- [ ] Créer un compte : numéro demandé, magasin créé, jours d'essai affichés.
- [ ] Mode avion : scanner avec le lecteur, vendre, fermer, rouvrir.
- [ ] Internet rétabli : la vente arrive sur un second appareil.
- [ ] Activer le chiffrement, noter le code de secours, attendre 5 minutes, déverrouiller : le panier est là.
- [ ] Fin d'essai (compte test) : demande d'achat, puis validation dans « Comptes clients ».

## Limites connues
- Un PIN de 4 ou 6 chiffres ne protège pas contre une copie des fichiers : préférer une phrase longue.
- Numéros de téléphone non vérifiés par SMS ; aucun paiement en ligne.
- Contrôle d'essai hors ligne contournable par un utilisateur technique.
- Tant qu'une modification refusée n'est pas abandonnée, l'appareil ne reçoit pas les nouveautés des autres.
- Seul le panier de vente est conservé au verrouillage, pas une saisie d'achat en cours.
- La synchronisation retélécharge tout l'historique.

Détails : `src/docs/CHIFFREMENT.md`, `src/docs/ETAPE-6.md`.
