# Épicerie : architecture du projet (étape 1)

## 1. Vue d'ensemble

```
Téléphone Android (PWA)
  Écrans React  ->  Dexie / IndexedDB (données + file d'attente)
                              |
                       Moteur de synchronisation
                              |  (quand Internet est là)
                    Supabase : Auth + PostgreSQL + RLS
Cloudflare Pages : héberge les fichiers de l'application (HTTPS)
```

Règle centrale : **l'application lit et écrit toujours dans la base locale**. Supabase reçoit les changements ensuite. Une vente fonctionne donc de la même façon avec ou sans Internet.

## 2. Arborescence

Les fichiers indiqués seront créés aux étapes suivantes.

```
epicerie/
  docs/ARCHITECTURE.md
  public/icons/             icônes de l'application
  supabase/migrations/      scripts SQL (étape 3)
  src/
    main.tsx, App.tsx
    app/                    routes, mise en page, navigation
    components/             boutons, champs, fenêtres, état de synchro
    features/
      auth/                 inscription, connexion, création du magasin
      dashboard/            tableau de bord
      products/             produits, catégories, scanner
      sales/                panier, ventes, factures
      purchases/            achats, fournisseurs
      stock/                alertes, lots, pertes, mouvements
      expenses/             charges : loyer, électricité, etc.
      reports/              statistiques
      settings/             réglages du magasin, déconnexion
    db/                     schéma Dexie
    sync/                   file d'attente, envoi, réception
    lib/                    client Supabase, argent, dates, identifiants
    types/                  types TypeScript partagés
  tests/                    tests automatiques
  .env.local                URL et clé publique Supabase (jamais publié)
  index.html, package.json, vite.config.ts, tsconfig.json
```

## 3. Modèle de données

Chaque table métier porte un `store_id`. Chaque identifiant est un UUID créé sur le téléphone.

| Table | Contenu |
|---|---|
| stores | magasin et son propriétaire (`owner_id`) |
| categories | catégories de produits |
| products | nom, code-barres, catégorie, prix d'achat et de vente, seuil d'alerte |
| suppliers | fournisseurs |
| purchases, purchase_items | achats et leurs lignes |
| product_lots | lot reçu : quantité restante, coût, date d'expiration |
| sales, sale_items | ventes ; chaque ligne garde le prix et le coût du moment |
| expenses | charges du magasin : catégorie, montant, date, note |
| stock_movements | historique : achat, vente, perte, casse, correction |
| processed_operations | opérations déjà reçues par le serveur (anti-doublon) |

Choix importants :

- **Argent** : stocké en centimes (nombres entiers), pour éviter les erreurs d'arrondi.
- **Stock** : la quantité est la somme des mouvements. On ne l'écrase jamais directement.
- **Lots** : une vente consomme d'abord le lot qui expire le plus tôt.
- **Suppression** : un produit supprimé est masqué, pour que les anciennes factures restent justes.
- **Factures** : le numéro contient un préfixe propre au téléphone, donc il reste unique hors ligne.

## 4. Synchronisation

1. Une action (par exemple une vente) est enregistrée localement **et** ajoutée à la file d'attente, dans une seule transaction : les deux réussissent ou aucune.
2. Quand Internet est disponible, les opérations sont envoyées dans l'ordre à une fonction SQL `apply_operation`.
3. Le serveur vérifie le magasin et les valeurs, puis applique tout en une transaction.
4. Si l'opération a déjà été reçue (même UUID), il répond « déjà fait » sans rien ajouter.
5. L'opération ne quitte la file qu'après confirmation. En cas d'erreur, elle y reste et l'erreur s'affiche.
6. L'application télécharge ensuite les changements du serveur.

États affichés : En ligne, Hors ligne, Synchronisation en cours, Synchronisation terminée, Erreur de synchronisation.

Limite à connaître : une vente pas encore synchronisée n'existe que sur le téléphone. Si le téléphone est perdu ou si les données de Chrome sont effacées avant la synchronisation, elle est perdue. L'application demandera un stockage persistant à Chrome et affichera le nombre d'opérations en attente.

## 5. Sécurité

- RLS activée sur toutes les tables : accès seulement si le magasin appartient à l'utilisateur connecté.
- Le frontend n'utilise que la clé publique Supabase. La clé Service Role n'apparaît nulle part.
- Déconnexion bloquée tant que des opérations sont en attente.
- La première connexion exige Internet ; ensuite la session reste sur le téléphone.

## 6. Navigation mobile

Barre en bas : Tableau de bord, Ventes, Produits, Stock, Plus.
Le menu « Plus » contient : Achats, Dépenses, Rapports, Paramètres.

## 7. Règles confirmées

- Devise : dinar algérien (DA), code DZD.
- Dépenses : achats fournisseurs et charges saisies séparément (loyer, électricité, etc.).
- Bénéfice estimé : chiffre d'affaires, moins le coût des produits vendus, moins les pertes, moins les charges. Les achats de marchandises ne sont pas déduits une seconde fois.
