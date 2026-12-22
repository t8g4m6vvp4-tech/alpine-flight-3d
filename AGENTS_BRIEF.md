# Consignes communes aux agents
Projet : /home/user/alpine-flight. Lis d'abord ARCHITECTURE.md (contrats), src/core/Game.js, src/render/atmosphere.js, src/core/Quality.js, src/core/Settings.js.
But : le meilleur jeu possible sur iPhone 16 Pro Max (Safari iOS, WebGL2). Priorités : jouabilité iPhone > fluidité > sensations de pilotage > réalisme physique > beauté > richesse.
- Travaille seul, ne lance pas de sous-agents. Ne modifie QUE les fichiers dont tu es propriétaire ; d'autres agents écrivent en même temps dans le même dossier. Pas de git commit/stash/checkout.
- Remplace les versions « Provisoire » de tes fichiers en respectant exactement les noms exportés et contrats. Code soigné, lisible, modulaire (sous-fichiers dans ton dossier), sans `console.log` ni TODO ni fonctionnalité factice.
- Teste vraiment ce que tu fais (node --test pour la logique ; captures `npm run shot` pour le visuel, que tu REGARDES avec Read, puis tu améliores). Le verrou GPU est partagé : regroupe tes captures, évite les boucles inutiles, jamais plus de ~25 captures. Une commande bloquée sur le verrou est normale : timeout Bash de 600000 ms.
- Ne prétends jamais avoir testé ce qui ne l'a pas été.
- Rapport final (< 300 mots) : ce qui est fait, API ajoutée utile aux autres, ce qui a été réellement vérifié et comment, limites connues, changements souhaités dans des fichiers d'autrui.

# Vague 3 (intégration) : règles supplémentaires
Tout le jeu est intégré et fonctionne (211 tests). Quatre agents travaillent en même temps : tu peux modifier n'importe quel fichier utile à TA mission, par petites éditions ciblées (relis le fichier juste avant), sans réécrire ni reformater ceux des autres ; signale chaque fichier touché hors de ton domaine. Relance les tests concernés après chaque changement (`node --test test/<x>*.test.mjs`, pas toute la suite en boucle). Commandes courtes (≈ 1 min), découpées en parties indépendantes ; un seul navigateur à la fois via le verrou.
