# Lecteur de codes-barres et conflits

## Installation
1. Supabase > SQL Editor : exécuter `supabase/migrations/012_conflits_produit.sql` (une fois, après 011). Sauvegarder la base avant.
2. `npm ci && npm run build`, puis déployer comme d'habitude.

## Lecteur (USB, 2,4 GHz, Bluetooth)
- Le régler en mode clavier (HID), avec suffixe Entrée.
- Bluetooth : l'appairer dans les réglages du système, pas dans l'application. USB sur Android : câble OTG.
- Actif sur Vente, Produits et Achats, hors fenêtre ouverte et hors champ de saisie (sauf la recherche).

## Essais à faire sur appareil réel
1. En ligne : se connecter, attendre « À jour ».
2. Mode avion : scanner plusieurs produits, encaisser, fermer puis rouvrir : la vente est là.
3. Rétablir Internet : le compteur « en attente » revient à zéro ; vérifier sur un second appareil.
4. Conflit : modifier le même produit sur deux appareils, dont un hors ligne : un message apparaît.

## Limites
- Le mode série (SPP) n'est pas pris en charge ; certains téléphones n'alimentent pas un lecteur en OTG.
- Avec un lecteur Bluetooth, Android peut masquer le clavier tactile (réglage du système).
- Un lecteur très lent (plus de 60 ms entre deux caractères) est pris pour de la frappe.
- La première connexion exige Internet ; le catalogue commun aussi.
- Deux ventes hors ligne du dernier article sont gardées toutes les deux, mais le stock reste à 0 sans alerte.
- La saisie des dépenses n'a pas d'écran (la table et les opérations serveur existent).

## Étape 7 : dépenses, surventes, PIN, tests
- Exécuter aussi `013_surventes.sql` (après 012), avant de déployer.
- La survente est détectée à la synchronisation ; elle n'est pas reconstituée pour les ventes déjà envoyées avant 013.
- PIN et chiffrement : voir CHIFFREMENT.md (remplace le PIN décrit auparavant).
- La saisie des dépenses a désormais son écran (la limite notée plus haut est levée).
- `npm test` : les tests de synchronisation exécutent les migrations dans PostgreSQL embarqué (PGlite), avec Auth et réseau simulés.

## Étape 9 : licence
Exécuter `014_licence.sql` après 013. Numéros non vérifiés par SMS : un autre numéro permet un nouvel essai. Les comptes déjà validés restent validés. Activation : écran « Comptes clients » > valider. Hors ligne : essai jusqu’à son terme ; licence achetée : une connexion tous les 60 jours.
