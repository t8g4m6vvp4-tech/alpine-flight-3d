# Alpine Flight 3D

Simulateur de vol dans les Alpes, en vue à la troisième personne, conçu pour l'iPhone 16 Pro Max (Safari, paysage). Le jeu tient dans un site statique : ni serveur, ni compte, ni ressource externe. Une fois chargé, il fonctionne sans connexion.

## Jouer

Il faut iOS 16.4 ou plus récent, ou un navigateur de bureau avec WebGL 2. Ouvre l'adresse où le jeu est hébergé, puis tourne le téléphone à l'horizontale. Le jeu se met en pause quand tu quittes la page, quand tu passes l'écran à la verticale ou quand une autre fenêtre prend le dessus.

## Installer sur iPhone

L'installation donne le vrai plein écran, sans les barres de Safari.

1. Ouvre l'adresse du jeu dans **Safari**.
2. Touche **Partager** (si le bouton n'est pas visible, ouvre d'abord le menu **•••**), puis **Sur l'écran d'accueil**.
3. Si l'option **Ouvrir comme app web** est proposée, laisse-la activée. Touche **Ajouter**.
4. Lance le jeu depuis son icône **avec une connexion** la première fois : iOS sépare les données de l'app de celles de Safari, elle doit donc télécharger ses propres fichiers. Au menu, « Prêt hors connexion » confirme que c'est terminé.

Pour éviter les sorties involontaires en vol, l'**Accès guidé** d'iOS (Réglages › Accessibilité) bloque le geste de retour à l'accueil.

## Héberger

Le site compilé est dans `dist/`, ou dans `release/alpine-flight-3d-web.zip`. Tous les chemins sont relatifs : il fonctionne à la racine d'un domaine comme dans un sous-dossier. Le mode hors connexion exige **HTTPS** (ou `localhost`).

**GitHub Pages.** `npm run build` puis `tools/publish-pages.sh` : `dist/` est envoyé sur la branche `gh-pages`, servie à `https://<compte>.github.io/<dépôt>/`.

**Netlify Drop.** Décompresse `alpine-flight-3d-web.zip` et dépose le dossier sur <https://app.netlify.com/drop>.

**En local.** `npm run build`, puis `npm run preview`. Depuis un iPhone du même réseau Wi-Fi, ouvre l'adresse « Network » affichée. En HTTP simple, le jeu se lance, mais iOS bloque le mode hors connexion et le gyroscope.

Quand une nouvelle version est en ligne, le jeu la télécharge en arrière-plan et propose « Nouvelle version disponible » au menu, jamais en vol. Seuls les fichiers modifiés sont téléchargés.

## Développer

Il faut Node.js 22.12 ou plus récent.

```sh
npm install
npm run dev
```

| Commande | Effet |
| --- | --- |
| `npm run dev` | serveur de développement (sans service worker) |
| `npm run build` | compilation dans `dist/`, avec la liste des fichiers hors connexion |
| `npm run preview` | sert `dist/` |
| `npm test` | tests de logique |
| `npm run bake` | recalcule le relief et les données du monde (`public/world/`) |
| `npm run shot -- --url "?auto=1" --out shots/a.png` | capture d'écran automatique |
| `node tools/make-icons.mjs` | régénère les icônes, les écrans de démarrage et l'illustration de chargement |
| `node tools/test-pwa.mjs` | test de bout en bout : sous-chemin, hors connexion, pause, rotation, mise à jour |
| `node tools/perf.mjs --scenario fighter` | mesures de performances (voir plus bas) |
| `node tools/package.mjs` | compile et crée les deux archives dans `release/` |

Les outils qui pilotent un navigateur utilisent Chromium : `npx playwright-core install chromium-headless-shell`, ou la variable `CHROMIUM=/chemin/vers/chromium` pour les icônes et le test PWA.

### Structure

| Dossier | Contenu |
| --- | --- |
| `src/core/` | boucle de jeu, réglages, qualité graphique |
| `src/physics/`, `src/aircraft/` | modèle de vol, avions |
| `src/world/`, `src/render/`, `src/weather/`, `src/fx/` | relief, rendu, météo, effets |
| `src/input/`, `src/camera/`, `src/audio/` | commandes, caméra, son |
| `src/missions/`, `src/ui/` | missions, affichage tête haute, menus |
| `src/pwa/` | écran de chargement, cycle de vie sur iPhone, installation, service worker |
| `public/` | fichiers servis tels quels (monde, icônes, manifeste) |
| `tools/` | génération du monde, icônes, captures, tests, archives |

Les conventions et contrats entre modules sont décrits dans `ARCHITECTURE.md`.

### Performances

`node tools/perf.mjs --scenario <nom> [--quality eco|balanced|high|ultra] [--seconds 40] [--json fichier]`

| Scénario | Mesure |
| --- | --- |
| `fighter`, `city`, `descent` | temps processeur par système (moyenne, p99, maximum) sur une trajectoire imposée, appels de dessin, envois |
| `heap` | octets alloués par image et principales fonctions responsables |
| `shaders` | programmes compilés après le chargement (doit rester à 0) |
| `load` | durée de chaque étape du chargement, tâches longues |
| `memory` | textures et tampons GPU, tableaux ; à lancer avec `--w 956 --h 440 --dpr 1.8` |
| `pacing` | limiteur 30/60/120 sur écran simulé |
| `gpu` | budget GPU par passe : **estimation** calculée à la main, pas une mesure |

Les outils tournent sans carte graphique : les appels de dessin sont neutralisés pendant les mesures. Seul un essai sur l'iPhone (Réglages, « Afficher les images par seconde ») donne la fluidité réelle.
