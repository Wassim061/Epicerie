# Étape 2 : React, TypeScript, Tailwind et PWA

## 1. Placer les fichiers

Téléchargez `epicerie.zip` dans `Téléchargements`, puis dans PowerShell :

```powershell
Expand-Archive "$HOME\Downloads\epicerie.zip" -DestinationPath C:\Projets -Force
cd C:\Projets\epicerie
```

| Fichier | Rôle |
|---|---|
| `package.json` | dépendances et commandes |
| `vite.config.ts` | Vite, Tailwind, manifeste et Service Worker |
| `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json` | TypeScript |
| `index.html` | page de départ |
| `.gitignore` | fichiers à ne pas publier |
| `src\main.tsx`, `src\App.tsx`, `src\index.css` | application et styles |
| `src\components\ConnectionBadge.tsx` | En ligne / Hors ligne |
| `src\components\InstallButton.tsx` | bouton d'installation |
| `src\components\UpdateBanner.tsx` | mise à jour et mode hors ligne |
| `src\lib\useOnlineStatus.ts`, `src\lib\installPrompt.ts` | état réseau et installation |
| `public\icons\` | icônes |
| `docs\` | architecture et ce guide |

## 2. Commandes

```powershell
node -v              # 22.12 ou plus
npm.cmd install
npm.cmd run build
npm.cmd run preview
```

`npm.cmd` évite l'erreur PowerShell « l'exécution de scripts est désactivée ».

Ouvrez ensuite http://localhost:4173 dans Chrome.

## 3. Tests

1. `npm.cmd run build` se termine sans erreur et crée `dist\sw.js` et `dist\manifest.webmanifest`.
2. La page affiche « Épicerie » et « En ligne ».
3. F12 > Application > Manifest : nom et icônes présents, sans erreur.
4. F12 > Application > Service workers : « activated and is running ».
5. F12 > Network > choisir « Offline », puis recharger : la page s'affiche encore. Remettez « No throttling ».
6. Coupez le Wi-Fi du PC : le badge affiche « Hors ligne ».
7. Une icône d'installation apparaît dans la barre d'adresse (ou le bouton « Installer l'application »). Rien n'apparaît si l'application est déjà installée.

Le Service Worker ne se teste pas avec `npm run dev` : utilisez `build` puis `preview`.

## 4. Tester sur le téléphone Android (facultatif)

L'installation exige HTTPS ou `localhost`. Une adresse du type `http://192.168...` ne suffit pas.

1. Activez le « Débogage USB » sur le téléphone et branchez-le au PC.
2. Sur le PC, ouvrez `chrome://inspect/#devices` > « Port forwarding » : port `4173` vers `localhost:4173`, puis cochez l'activation.
3. Sur le téléphone, ouvrez `http://localhost:4173`, puis menu > « Installer l'application ».

L'écran de démarrage est créé par Android à partir de l'icône et de la couleur du manifeste.

## En cas d'erreur

Copiez **tout** le message affiché par PowerShell et envoyez-le avant de passer à l'étape 3.
