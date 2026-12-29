# Épicerie (Vite, React, Dexie, Supabase, PWA)

## Supabase
1. Créer un projet, puis dans SQL Editor exécuter `supabase/migrations/001_schema.sql` (seulement s'il ne l'a pas déjà été), puis tous les suivants dans l'ordre, de `002_caisse.sql` à `011_dates_comptes.sql`.
2. Copier `.env.example` en `.env.local` et remplir les deux variables (jamais la clé service_role).

## Lancer
`npm ci`, puis `npm run dev` ou `npm run build` (Node 22.12 ou plus).

## Déployer (Vercel)
Importer le projet, préréglage Vite (build `npm run build`, dossier `dist`), ajouter les mêmes variables. L'offre gratuite Hobby est réservée à un usage non commercial et a des quotas : pour un commerce, prévoir une offre adaptée ou Cloudflare Pages. Supabase gratuit met en pause un projet inactif et ne garantit pas la disponibilité. Vérifier les conditions actuelles.

## Android
Ouvrir l'adresse dans Chrome, menu, « Installer l'application ». Se connecter une première fois en ligne.

## Tests
Faits : compilation TypeScript et build ; caisse sur IndexedDB simulé (total, remise, stock, double clic, stock insuffisant, réouverture de la base).
SQL 001 à 003 testé sur PostgreSQL local (rôle auth simulé) : vente, remise, client, doublon.
À faire : SQL sur Supabase, synchronisation réelle, doublons côté serveur, installation et usage hors ligne sur téléphone, impression.

## Limites
ESLint non configuré. Une facture PDF et le ticket passent par les boutons de la facture.
