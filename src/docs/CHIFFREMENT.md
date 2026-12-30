# Chiffrement local

Activation : Paramètres > Mon compte > « Chiffrement de cet appareil ». Il est INACTIF tant qu'on ne l'active pas.
Un ancien PIN (version précédente) est supprimé à l'activation : sans activation, plus aucun verrouillage.

## Fonctionnement
- AES-256-GCM (@noble/ciphers), IV aléatoire de 12 octets à chaque chiffrement.
- Clé de données aléatoire, chiffrée par le PIN et par le code de secours (PBKDF2-SHA256, 600 000 itérations, un sel chacun). Argon2id non utilisé (absent du navigateur).
- La clé reste en mémoire. Après 5 minutes d'inactivité elle est effacée et la page rechargée (le panier non validé est perdu).

## Chiffré
- Le contenu des tables IndexedDB : produits, catégories, ventes et articles, achats, lots, mouvements, clients, fournisseurs, paiements, dépenses, surventes, file d'attente.
- localStorage : session Supabase (`sb-*`), identité (e-mail), magasin, état du compte.

## EN CLAIR
- Identifiants des enregistrements, numéros d'ordre de la file, dates des ventes et des mouvements (index).
- Noms des bases et clés (contiennent les identifiants du magasin et du compte), nombre d'enregistrements.
- Enveloppes chiffrées de la clé, compteur d'essais, préférences d'affichage.
- Fichiers de l'application (cache PWA), factures imprimées ou exportées, captures d'écran.

## Limites
- Un PIN de 4 ou 6 chiffres se retrouve rapidement par essais sur une copie des fichiers. Utiliser une phrase longue (10 caractères ou plus, difficile à deviner). La temporisation après erreurs ne protège que l'écran.
- Les anciennes données en clair peuvent subsister dans les fichiers internes du navigateur après activation, jusqu'à leur réécriture par celui-ci.
- Appareil déverrouillé, extension malveillante ou code injecté : les données sont accessibles.
- Quelqu'un qui modifie les fichiers peut supprimer ou remplacer des enregistrements.
- Pas de synchronisation tant que l'application est verrouillée.
- Supabase n'est pas concerné : les données du serveur ne sont pas chiffrées par ce mécanisme.

## Perte du PIN
1. Code de secours (affiché une fois à l'activation) : permet de choisir un nouveau PIN.
2. Sinon : effacement de l'appareil, puis reconnexion. Les opérations non envoyées sont perdues.
