# debrouillez-vous.com

Site de l'association Débrouillez-vous (article 15). Page unique, sans compilation ni bibliothèque externe : on publie le dossier tel quel.

## Ce qu'il y a dedans

- `index.html` : tous les textes du site, section par section (signal, article 15, Mercure B101, pièces à conviction, dans la tête de B101, simulation, contact).
- `css/dbv.css` : la mise en page.
- `js/intrusion.js` : l'écran de piratage du début. Le mot attendu est dans `var MOT = 'DBV';`. Une fois entré, le visiteur n'y repasse plus jusqu'à la fermeture de l'onglet.
- `js/cosmos.js` : le fond spatial et la planète Mercure, calculés en direct (WebGL).
- `js/site.js` : musique, déplacements de la planète au fil du défilement, lecteur vidéo, formulaire.
- `js/jeu.js` : le jeu Make Tours Great Again (quatre zones, de Tours à Mercure).
- `assets/` : polices, sons, images, vignettes des clips, vidéos de l'intro.
- `netlify.toml` : publication, redirections des anciennes adresses (/about, /media, /game...), en-têtes de sécurité.

## Modifier un texte

Ouvrir `index.html`, chercher la phrase, la remplacer. Les alinéas de l'article 15 sont dans la liste `<ol class="alineas">`.

## Ajouter un clip

1. Copier un bloc `<li class="piece">` (Mercure B101) ou un bloc `<li>` de la liste `journal` (productions DBV).
2. Remplacer l'identifiant YouTube dans `data-video` (la partie après `watch?v=`) et le titre.
3. Mettre la vignette dans `assets/img/pieces/IDENTIFIANT.webp` (1280 × 720).

## Formulaire de contact

Les messages arrivent dans Netlify, rubrique Forms, formulaire « contact ». Pour les recevoir par e-mail : Forms > Form notifications.

## Mise en ligne

Netlify publie automatiquement la branche `preview` du dépôt GitHub Zouavee/debrouillezvous. La refonte est sur la branche `refonte-mercure` : la fusionner dans `preview` et pousser met le site en ligne.

Pour essayer en local : `python3 -m http.server 8915` dans ce dossier, puis http://localhost:8915 (le formulaire ne marche que sur Netlify).
