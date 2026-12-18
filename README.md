# Velours

Incarne Miso ou Plume dans un appartement parisien et sur sa terrasse. Le chat que tu ne contrôles pas choisit ses activités selon ses besoins et son tempérament.

![Miso et Plume dans le salon](press/shots/fr-1.png)

## Jouer

Ouvre `index.html` dans un navigateur récent. Le jeu fonctionne hors connexion, sans installation.

Clique sur la souris en tissu au milieu du tapis. Attends que Miso s’aplatisse, puis appuie sur **Espace** quand le curseur passe dans le vert. Si la souris s’échappe, cherche-la de l’autre côté du tapis.

| Geste | Commande |
| --- | --- |
| Marcher, courir | Clic, double-clic ou flèches avec Maj pour courir |
| Interagir | Cliquer sur un objet, une envie ou une jauge. E près d’une cible |
| Suivre une odeur | F, puis cliquer sur les trois traces dorées |
| Appeler l’autre chat, changer de chat | M, C |
| Se saluer, jouer, se toiletter ou dormir ensemble | Cliquer sur l’autre chat dans le décor |
| Se lécher, dormir sur place | T, N |
| Mettre en pause ou bondir à l’affût | Espace |
| Ralentir ou accélérer | 1, 2 et 3 pour les vitesses normale, triple et octuple |
| Interrompre, consulter le carnet | Échap, J |

Chaque chat a trois envies par jour. Le carnet garde treize souvenirs pour les deux chats. Les indices restent accessibles sur les pages à remplir.

La partie se sauvegarde dans le navigateur. Pour la retrouver, garde le même fichier au même endroit et utilise le même profil. Les réglages signalent si le stockage local est indisponible. Le premier clic active le son.

## Vérifier et reconstruire

Les outils de développement utilisent Node.js 22 ou supérieur. À la racine du dépôt, lance une première fois `npm run setup` pour installer les dépendances et Chromium.

```sh
npm test
npm run build
npm run smoke
```

Le test navigateur ouvre le fichier autonome `dist/Velours.html` hors connexion. Les captures sont dans `dist/shots/`. Pour déplacer le jeu, emporte ce seul fichier HTML. Les sauvegardes restent dans le profil du navigateur.

Pour préparer une archive avec `index.html` à la racine, lance `npm run package`.

## Version installable

`npm run pwa` reconstruit `dist/Velours.html` et crée la version installable dans `dist/pwa/`. Pour la publier, sers le contenu de ce dossier en HTTPS. Après une première ouverture en ligne, le jeu peut redémarrer hors connexion.

`npm run pwa:check` sert cette version sur `localhost` et vérifie dans Chromium que tu peux reprendre une partie avec Plume après la coupure du réseau.

## Repères

`src/world.js` décrit les lieux et les actions. `src/life.js` fait évoluer les chats et l’horloge. Les dessins animés sont dans `src/cats.js`, `src/fauna.js` et `src/paint.js`. Les sons sont synthétisés dans `src/sound.js`. L’interface et la sauvegarde se trouvent dans `src/game.js`.

Le choix des refuges, la séparation entre eau et nourriture, les hauteurs, le jeu de prédation et le marquage s’inspirent des [recommandations AAFP et ISFM sur le milieu de vie des chats](https://pmc.ncbi.nlm.nih.gov/articles/PMC11383066/). La possibilité de se retirer ou de refuser un contact suit les [recommandations AAFP sur les tensions entre chats](https://journals.sagepub.com/doi/full/10.1177/1098612X241263465). Les rythmes, les jauges et les seuils de confiance sont des choix de jeu.

## Décors, polices et droits

Conception du jeu · **Geo Geo**

Le dossier [art](art/) contient les versions de jour et de nuit du salon et de la terrasse. Les polices [Nunito](fonts/OFL-nunito.txt) et [Fraunces](fonts/OFL-fraunces.txt) sont fournies sous SIL Open Font License 1.1. Aucune licence générale de réutilisation n’est accordée pour les autres éléments du jeu.
