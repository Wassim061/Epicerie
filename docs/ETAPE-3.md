# Étape 3 : Supabase

## 1. Créer le projet

1. Sur https://supabase.com, créez un compte puis « New project » (région en Europe).
2. Notez le mot de passe de la base dans un endroit sûr. Il ne va jamais dans le code.

## 2. Créer la base

1. Menu « SQL Editor » > nouvelle requête.
2. Collez **tout** `supabase\migrations\001_schema.sql`, puis « Run ». Attendu : « Success ».
3. Nouvelle requête : collez tout `supabase\tests\test_isolation.sql`, puis « Run ». Attendu : « TOUS LES TESTS SONT RÉUSSIS ». Le test annule ses données fictives.

Pour copier un fichier sans erreur :

```powershell
Get-Content -Raw -Encoding UTF8 supabase\migrations\001_schema.sql | Set-Clipboard
```

`001_schema.sql` ne s'exécute qu'une fois. Un second essai répond « already exists » et ne change rien.

## 3. Configurer l'application

Dans Supabase, copiez la « Project URL » (bouton « Connect ») et la clé **publishable** (Project Settings > API Keys).

```powershell
cd C:\Projets\epicerie
Copy-Item .env.example .env.local
notepad .env.local
```

Remplacez les deux valeurs, enregistrez, puis :

```powershell
npm.cmd install
npm.cmd run build
npm.cmd run preview
```

Refaites `build` après chaque changement de `.env.local`.

## 4. Tests

1. Le script de test SQL réussit.
2. « Table Editor » montre 12 tables, toutes avec RLS activée et vides.
3. L'application affiche « Serveur Supabase connecté. » (si une mise à jour est proposée, acceptez-la).
4. Hors ligne (F12 > Network > Offline) : le message indique que le serveur sera vérifié plus tard.

## Fichiers ajoutés ou modifiés

| Fichier | |
|---|---|
| `supabase\migrations\001_schema.sql` | nouveau |
| `supabase\tests\test_isolation.sql` | nouveau |
| `src\lib\supabase.ts` | nouveau |
| `src\components\SupabaseStatus.tsx` | nouveau |
| `src\vite-env.d.ts`, `.env.example` | nouveaux |
| `src\App.tsx`, `package.json` | modifiés |
