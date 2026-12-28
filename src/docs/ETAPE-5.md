# Étape 5 : produits, scanner et base locale

## Installation

Ctrl+C dans le terminal, puis :

```powershell
Expand-Archive "$HOME\Downloads\epicerie-etape5.zip" -DestinationPath "$HOME\Downloads" -Force
npm.cmd install
npm.cmd run build
npm.cmd run preview
```

## Tests

1. Ajoutez un produit avec une catégorie : « Synchronisation terminée » s'affiche, et il apparaît dans Supabase > Table Editor > products (prix en centimes).
2. F12 > Network > Offline : ajoutez un produit. « 1 en attente » s'affiche. Revenez en ligne : il part tout seul.
3. Modifiez la quantité : une ligne « adjustment » apparaît dans stock_movements.
4. Recherchez par nom, puis par code-barres.
5. « Scanner » : autorisez la caméra et présentez un code-barres bien éclairé.
6. Réutilisez un code-barres : un message le refuse.
7. Supprimez un produit : il disparaît de la liste.

## Fichiers

Nouveaux : `src\db\db.ts`, `src\sync\sync.ts`, `src\sync\SyncBar.tsx`, `src\lib\money.ts`,
`src\features\Workspace.tsx`, `src\features\products\` (ProductsPage, ProductForm, BarcodeScanner, actions).
Modifiés : `src\App.tsx`, `src\features\settings\AccountPanel.tsx`, `package.json`.
