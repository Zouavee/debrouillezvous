# debrouillez-vous.com

Site de l'association Débrouillez-vous (article 15). Page unique, sans compilation ni bibliothèque externe : on publie le dossier tel quel.

## Ce qu'il y a dedans

- `index.html` : tous les textes du site, section par section (signal, article 15, Mercure B101, pièces à conviction, dans la tête de B101, simulation, contact).
- `css/dbv.css` : la mise en page.
- `js/intrusion.js` : l'écran de piratage du début. Le mot attendu est dans `var MOT = 'DBV';`. Une fois entré, le visiteur n'y repasse plus jusqu'à la fermeture de l'onglet.
- `js/cosmos.js` : le fond spatial et la planète Mercure, calculés en direct (WebGL).
- `js/site.js` : déplacements de la planète au fil du défilement, clips, lecteur vidéo, formulaire.
- `js/radio.js` et `js/direct.js` : DBV Radio, la programmation et le direct.
- `js/jeu.js` : le jeu Make Tours Great Again, sept étapes : ciel de Tours (0), stratosphère (10), orbite basse (22), Mercure (36), couronne solaire (56), hors du système solaire (84), système B101 (120). La Terre et Mercure restent visibles au loin en rapetissant. Après la première invasion (20 points), la difficulté monte deux fois moins vite (fonction `difficulte`), et chaque invasion repoussée redonne un bouclier.
- `assets/` : polices, sons, images, vignettes des clips, vidéos de l'intro.
- `netlify.toml` : publication, redirections des anciennes adresses (/about, /media, /game...), en-têtes de sécurité.

## Modifier un texte

Ouvrir `index.html`, chercher la phrase, la remplacer. Les alinéas de l'article 15 sont dans la liste `<ol class="alineas">`.

## Ajouter ou retirer un clip

Dans le studio, onglet « Clips » (/studio/#clips ouvre directement cet onglet) : coller un lien YouTube, vérifier le titre et l'image, ajouter. Le site est à jour en une minute au plus.

- L'ordre se change en tenant le numéro (souris ou doigt), ou au clavier avec les flèches. Titre, légende et image se modifient. Un clip retiré va dans la corbeille : 30 jours pour le remettre.
- Les quatre clips du départ restent écrits dans `index.html` : c'est ce qui s'affiche si le serveur ne répond pas. La liste du studio passe devant. Sans aucun clip, la section disparaît et les affiches du mur correspondantes s'éteignent.
- Les vidéos restent chez YouTube : seules l'image et la légende sont chez nous.
- Code : `netlify/lib/clips.mjs`, `netlify/functions/clips.mjs`, `studio/clips.js`, `studio/glisser.js` (le rangement à la main), `js/site.js`.

## DBV Radio

Un direct lancé depuis la régie passe devant tout le reste (voir « La régie »). Un seul canal à l'écran (choix du 08/12/2026, tant qu'il n'y a pas d'émissions) : les émissions de la grille (heure de Paris) quand il y en a, sinon les morceaux en boucle avec un jingle tous les trois sons. Le canal 2 (la boucle seule) existe toujours dans js/radio.js, sans bouton : pour le remettre, rajouter une carte et un bouton avec data-canal="2". Personne ne lance un son : la position se calcule à partir de l'heure, donc tout le monde entend la même chose au même moment, sans serveur de diffusion.

Le site n'a plus de musique d'accueil : la radio est la seule musique, et seulement quand le visiteur l'allume. Elle continue pendant le jeu (bouton en haut à droite, ou touche R). Le lecteur vidéo et le moniteur du studio la coupent le temps de leur son.

1. Mettre les sons dans `radio/sons/` (MP3 ou M4A), les images dans `radio/images/`.
2. Les déclarer dans `radio/catalogue.txt` : une ligne par morceau, émission, jingle ou créneau de la grille (le fichier explique le format).
3. Lancer `python3 outils/radio.py` : le script calcule la durée exacte de chaque son et écrit `radio/programme.json`.

Les jingles d'essai (voix de synthèse) se refont avec `python3 outils/radio-jingles.py`. À remplacer par de vraies voix.

Attention aux droits : pas de mix contenant des morceaux d'autres artistes sans licence de webradio (Sacem et droits voisins).

## Formulaire de contact

Les messages arrivent dans Netlify, rubrique Forms, formulaire « contact ». Pour les recevoir par e-mail : Forms > Form notifications.

## Mise en ligne

Netlify publie automatiquement la branche `preview` du dépôt GitHub Zouavee/debrouillezvous. La refonte est sur la branche `refonte-mercure` : la fusionner dans `preview` et pousser met le site en ligne.

Pour essayer en local : `python3 -m http.server 8915` dans ce dossier, puis http://localhost:8915 (le formulaire ne marche que sur Netlify).

## Studio de Mercure (/studio)

Une page pour mettre DBV Radio à jour sans toucher au code, deux choix :

- **un son** (48 Mo au plus) : MP3, cover, titre, artiste, description. Il entre dans la rotation au prochain chargement du site.
- **une émission** (200 Mo au plus) : même chose, avec une date et une heure de début (heure de Paris). À l'heure prévue, la radio laisse finir le son en cours (7 minutes d'attente au plus), passe un jingle, puis l'émission démarre pour tout le monde ; ensuite la playlist reprend au début du son suivant (la boucle est en pause pendant l'émission). Elle apparaît avant dans « Émissions à venir », puis reste dans les archives. Deux émissions ne peuvent pas se chevaucher. Une date passée l'envoie directement dans les archives, sans la rediffuser.

La page montre tout ce qui a été envoyé (avec l'état des émissions : à venir, en direct, archives) et un bouton pour retirer. Ce qui est retiré va dans une **corbeille** : on peut le remettre pendant 30 jours, ensuite les fichiers sont effacés pour de bon (au premier passage dans le studio après ce délai).

- Mot de passe : variable d'environnement `STUDIO_MOT_DE_PASSE` sur Netlify (Site configuration > Environment variables), 8 caractères au moins. Après l'avoir créée ou changée, il faut republier le site.
- Les fichiers sont rangés dans Netlify Blobs (magasin `dbv-radio`), par tranches de 4 Mo. Code : `netlify/functions/studio.mjs` (envoi, protégé), `netlify/functions/radio.mjs` (lecture publique), `studio/` (la page).
- La cover est recadrée en carré et réduite dans le navigateur avant l'envoi.

## La régie (/studio/regie)

La console de DBV Radio, dans le navigateur. On y entre par le studio, avec le même mot de passe. Il faut un micro, un casque, et Chrome, Edge, Firefox ou Safari récents.

- **Tranches** : deux micros (voix naturelle, téléphone, masquée ou écho), musique, jingles, sortie. Un appui bref sur la touche du micro l'ouvre, un appui long ne l'ouvre que le temps de l'appui. « Baisse auto » descend la musique dès qu'on parle.
- **Conducteur** : sons de la radio, fichiers de l'appareil, vocaux, pauses micro. Les titres s'enchaînent en fondu, à niveau égal (chaque titre est mesuré), avec l'heure prévue de chacun.
- **Cartouches** : huit sons fabriqués par le code (`sons.js`), donc libres de droits. Chacun se remplace par un fichier.
- **Magnéto** : MP3 192 kb/s, rangé sur l'appareil toutes les deux secondes. Onglet planté, batterie vide : la prise est retrouvée à la réouverture. Appareil plein : la bande continue en mémoire et sort en fichier à la fin. Au bout de 196 Mo (2 h 20), une nouvelle bobine démarre sans coupure.
- **Envoyer une prise** : tout de suite dans les archives, à une date (elle passe en direct pour tout le monde) ou en rotation avec les sons (48 Mo au plus).
- **Direct** : lever le capot, basculer, confirmer. Le site passe sur la régie en une vingtaine de secondes. Si la régie disparaît plus de trente secondes, la programmation reprend toute seule.
- Les prises, le conducteur et les réglages restent sur l'appareil tant qu'ils ne sont pas envoyés : ils ne suivent pas d'un ordinateur à l'autre.

Fichiers, dans `studio/regie/` : `moteur.js` (le son), `noyau.js` (baisse automatique, censure, prise de son, dans le fil audio), `encodeur.js` (le MP3, dans un Worker), `stock.js` (rangement sur l'appareil), `analyse.js` (niveau, tempo, silences), `sons.js` (cartouches), `instruments.js` (bobines, aiguilles, forme d'onde), `envoi.js`, `regie.js` (les commandes). `lame/` : l'encodeur MP3 LAME compilé (licence jointe).

### Le direct, sans serveur de diffusion

La régie coupe le son en tranches MP3 de 3,984 s (166 trames tout juste, donc aucun trou entre deux) et les dépose dans Netlify Blobs. Le site les enchaîne : HLS sur Safari et iPhone, MediaSource sur Chrome, Edge et Android, tampons Web Audio ailleurs (`js/direct.js`). Serveur : `netlify/lib/direct.mjs`.

**Les plafonds de l'offre gratuite de Netlify** (100 Go et 125 000 appels de fonctions par mois ; au-delà, tous les sites du compte sont mis en pause) :

- Appels : environ 3 600 par heure d'antenne, quel que soit le nombre d'auditeurs. Compter 25 heures de direct par mois au plus. C'est possible parce que l'état et la liste sont dans le cache partagé de Netlify (`durable`), purgé à chaque tranche. Ne pas descendre sous 10 secondes de `max-age` : Netlify ne partage plus, et chaque auditeur se met à appeler la fonction.
- Bande passante : 58 Mo par auditeur et par heure de direct. Cent auditeurs pendant une heure font 5,8 Go.

## BARZ GEGNUS (/barz)

Les paroles expliquées passage par passage, à la manière de Genius, sur une page à part : https://debrouillez-vous.com/barz/ (aucun lien depuis l'accueil). Tout se fait dans le studio, onglet « BARZ GEGNUS » (/studio/#barz ouvre directement cet onglet).

1. **Écrire** : titre, artiste, présentation du son, les paroles (une barre par ligne), et si on veut le MP3 (48 Mo au plus) et la cover.
2. **Expliquer** : toucher une ligne la sélectionne, toucher une autre ligne étend la sélection jusqu'à elle ; on peut aussi sélectionner quelques mots au doigt ou à la souris (la sélection se cale sur des mots entiers). « expliquer » ouvre le panneau : le sens, et des **renvois** vers un autre passage du même texte, d'un autre texte, ou vers un texte entier (8 au plus). Une adresse web dans l'explication devient un lien. Deux passages ne peuvent pas se chevaucher.
3. **Caler sur le son** (si un MP3 est joint) : lancer le son et toucher « maintenant » au début de chaque ligne (Entrée sur ordinateur, Espace pour lecture et pause). Sur la page, la ligne chantée s'allume et la page suit la lecture.

Si on corrige les paroles après coup, les explications suivent leur passage ; celle dont le passage a été réécrit est marquée « perdue » et se replace avec « déplacer le passage » (impossible d'enregistrer avant). Le calage suit aussi : une ligne corrigée sur place garde son moment.

« Publié » rend le texte visible sur /barz/, sinon c'est un brouillon que seul le studio voit. Ce qui n'est pas encore enregistré est gardé sur l'appareil et proposé à la réouverture. Si le texte a été modifié ailleurs entre-temps (autre téléphone), l'enregistrement est refusé plutôt que d'écraser. Un texte supprimé reste 30 jours dans la corbeille, avec son son.

Sur la page publique : chaque passage expliqué est surligné ; un clic ouvre l'explication à sa hauteur (en bas de l'écran sur téléphone), avec « voir aussi » (les renvois), « cité dans » (les passages qui renvoient vers lui), « écouter ce passage » et « copier le lien » (chaque explication a son adresse : /barz/#texte/passage).

- Code : `netlify/lib/barz.mjs` (règles et routes du studio), `netlify/functions/barz.mjs` (lecture publique), `barz/` (la page publique et `commun.js`, partagé avec le studio), `studio/barz.js` (l'onglet du studio).
- Stockage : même magasin `dbv-radio` que la radio, clés `barz-index`, `barz-corbeille`, `barz/texte/<id>`, `barz/son/<id>/<version>/<n>`, `barz/pochette/<id>/<version>`. Un nouveau MP3 ou une nouvelle cover reçoit une nouvelle version : l'ancien fichier n'est effacé qu'une fois le nouveau enregistré, et un envoi jamais enregistré est effacé au bout d'un jour.
- Attention aux droits : n'y mettre que des sons dont on a les droits (ceux de Mercure et de DBV).

## BOBI (/bobi), le jeu de DBV

« Bientôt On Braque Internet ». Un jeu complet en vue de dessus, dans l'esprit des premiers GTA, jouable dans le navigateur au clavier et à la souris (AZERTY et QWERTY reconnus). Entrées cachées sur le site : le graffiti « B.O.B.I » du mur de « Dans la tête de B101 », ou taper « bobi » n'importe où. La page /bobi/ ne charge rien du site principal et le site principal ne charge rien du jeu.

- Moteur maison, sans bibliothèque : tout est dessiné dans une petite toile (environ 480 x 270) agrandie au plus proche voisin, avec une carte de lumière multipliée (la nuit), une couche émissive (néons, fenêtres, phares) et son halo, la pluie, le brouillard, les reflets sur la chaussée mouillée. Bâtiments extrudés en perspective.
- Tours en 352 x 272 cases : la Loire et ses ponts, le Vieux Tours et Plumereau, la rue Nationale, Jean-Jaurès, les Halles, la gare, la cathédrale, la Cote (quartier d'affaires fictif, Tour Indice), Saint-Symphorien, l'ouest industriel et la Casse à Dédé, le Cher et la cité Rabelais. Les routes du bord se perdent dans le noir : la circulation y entre et en sort.
- 182 bâtiments ouverts et meublés (bars, kebabs, tabacs, épiceries de nuit, laveries, pharmacies, hôtels, banques, halls, appartements, bureaux, entrepôts), reconnaissables à leur seuil éclairé ; on y achète à manger, on se soigne, on joue, on dort (sauvegarde), on revend des voitures volées chez Dédé.
- Circulation (feux, freinage derrière le joueur et devant les piétons), livreurs à vélo, passants (parapluies sous la pluie), prostituées, crackheads, sans-abri, dealers, file de la banque alimentaire, pigeons et rats. Météo variable : nuits sèches, brouillard, averses, orages ; certaines missions imposent leur temps.
- Indice de menace du CAC 40 (5 niveaux) : filature discrète au 1, arrestation au 2 (y compris en voiture), tirs, barrages, drones au-dessus. Refuges : parkings, garage. La Laverie Offshore efface l'indice contre de l'argent.
- Campagne en cinq chapitres (22 missions), contrats, 3 rendez-vous avec Ivanka (on peut emménager chez elle), des choix qui se répondent (tuer ou épargner, racheter la cote de sa mère, avouer ou non la signature) et sept fins, dont une secrète (Cote zéro). La bible de l'histoire (chronologie, personnages, indices, choix et fins) est dans `bobi/BIBLE.md`, que Netlify ne sert pas (redirection 404) pour ne rien divulgâcher.
- Paroles sur trois canaux : la scène (bandes noires), l'aparté des personnages de l'histoire (sous-titre discret, jamais une bulle) et la voix à distance (appels, antenne), avec une file d'attente et des priorités.
- La ville entre deux missions (`bobi/js/quartier.js`) : horaires d'ouverture (rideaux de fer, dernier verre), petits commerces soldés pour de bon à mesure que l'histoire avance (le Byzance de Momo au chapitre III), habitués qui reconnaissent Mercure (le barman du Dernier Métro à la troisième visite), Ivanka, le Courtier et Momo à leurs heures, passants qui réagissent quand Mercure saigne ou qu'on le cherche, voitures garées qui changent avec l'heure, dernière voiture conduite gardée et signalée.
- Lieux et dépenses (`bobi/js/lieux.js`) : restaurants, la boîte Le Krach (videur), friperies (cinq tenues), salle de jeux, Garage Pignon (réparation, peinture, néon), essence pour sa propre voiture et station Liquidité, télé (les infos racontent ce que Mercure a fait) et radio chez soi, sorties avec Ivanka (balades, rendez-vous par téléphone, scènes selon l'histoire). Mini-jeux : billard (`billard.js`), borne d'arcade Braque Internet (`arcade.js`), courses clandestines après minuit avec le Starter (`courses.js`, trois circuits).
- Économie : missions, contrats, loyer, dette à 4 % la nuit, amendes, réparations, achats (voitures, armes) depuis le téléphone (T).
- Mourir ne fait rien perdre : en mission, retour au début de l'étape en cours dans l'état d'avant (argent, armes, munitions, choix, voiture, ennemis et compagnons remis en place) ; hors mission, retour au dernier moment calme. Une sauvegarde prise pendant une mission enregistre l'état d'avant la mission.
- Scènes de rue qui arrivent sans le joueur et continuent sans lui : vol à l'arraché, expulsion, contrôle qui dérape, accrochage, et selon l'avancée de l'histoire une veillée (pour un mort refusé par la clinique, ou tué dans une fusillade si Mercure tire trop), un recalcul public par un drone de la Conformité, la répétition de la manif des parapluies d'Ivanka (`bobi/js/evenements.js`). Au Garage 15, hors missions, l'Architecte raconte le passé (un souvenir par soirée, dans l'ordre de l'histoire), partage une bière sur le canapé ou joue au billard. Les appels défilent pendant qu'on conduit ; les cinématiques ont leurs bandes noires.
- Personnages clés (Montaigu-Sablier, Sacha, le Liquidateur) : ils tombent à genoux au lieu de mourir d'un coup, pour que le choix reste possible.
- Son entièrement synthétisé (moteur, tirs, pluie, musique des bars) ; l'autoradio passe DBV Radio, c'est-à-dire la musique de la radio du site (le Freestyle CAC40 et les sons ajoutés au studio, lus depuis /api/radio/sons), sans jingle ni voix de synthèse entre les morceaux, à la demande de l'utilisateur. Radio Dividende (pubs en voix de synthèse) a été retirée ; `outils/bobi-radio.py` reste pour mémoire.
- Fiabilité (audit du 13/12/2026) : les véhicules scénarisés (la limousine de « La main invisible ») roulent comme la circulation sur un itinéraire calculé sur le réseau de routes, recalculé si une rue reste bouchée, et forcent le passage au pas en dernier recours ; une voiture qui enchaîne les marches arrière change de stratégie au lieu de boucler ; les bouchons sans issue se résorbent hors de l'écran ; les piétons scénarisés contournent, puis renoncent proprement au lieu de pousser contre un mur ; cibles, objets et repères n'apparaissent que sur des cases atteignables (`bobi/js/acces.js`) ; un refuge (garage, parking) cache vraiment Mercure, et le CAC 40 qui l'a perdu de vue fouille sa dernière position connue au lieu de le suivre à travers les murs ; une erreur dans une étape ou un comportement ne fige plus le jeu (journal BOBI.histoire.QA) ; le menu pause propose, en mission, de reprendre au dernier point de contrôle ou d'abandonner ; mourir ou recommencer efface le sang, les épaves et les corps de la tentative ratée.
- Infiltration (l'assemblée) : cônes de vision dessinés au sol, gardes qui balaient de la tête, soupçon progressif annoncé par le garde, neutralisation silencieuse par derrière (E), compagnons qui attendent à la porte. Black Monday : des charges explosives à poser (E) en plus du tir, cinq minutes au lieu de quatre.
- Contrôle qualité : avec `?essai` ou `?debug`, F9 affiche les itinéraires, chemins, états des PNJ, déclencheurs et le journal des garde-fous ; dans la console, `BOBI.qa.accessibilite()` (217 positions de missions, lieux, portes), `BOBI.qa.etapes()` (structure des missions), `await BOBI.qa.jouer('mainInvisible')` et `await BOBI.qa.jouerTout({ choix: 'premier' | 'dernier' })` (un joueur automatique qui marche et conduit le long de chemins réels, tire en combat, file à distance, s'infiltre en évitant les cônes, et chronomètre chaque étape ; il ne téléporte jamais Mercure sur un objectif).
- La cote de Mercure (`bobi/js/cote.js`, décembre 2026) : un nombre sous le solde, de 0 à 1 000 (solvabilité, conduite, apparence), détaillé dans le téléphone (« Ta cote »). Sous 300, Mercure est un soldé : portiques fermés (restaurants, salle de jeux, banque, Le Krach, hôtel), prix majorés de 25 %, contrôles de couvre-feu par drone avec amende, menace qui monte plus vite, passants qui changent de trottoir. Plus haut, les portes s'ouvrent, les prix baissent, le CAC 40 ferme les yeux. Les commerces en liquide (bars, tabac, friperies, garage) ne lisent pas la cote ; rien de tout ça ne s'applique pendant une mission. La cote des passants s'affiche au-dessus d'eux quand on marche. L'Architecte n'a ni prénom ni nom, nulle part.
- Guidage : entre deux missions, la ligne d'objectif donne la suite de l'histoire (qui, où), le GPS y mène, une flèche au bord de l'écran indique la direction et la distance ; la fin de chaque mission dit la suite ; le téléphone a une page « L'histoire » (ce qui s'est passé, chapitre par chapitre, et la suite) ; la personne qui attend se rappelle à Mercure au bout de huit minutes.
- Assassin, pas tueur en série (décembre 2026) : seules les cibles doivent mourir ; trois ennemis au plus par vague et deux vagues au plus par fusillade ; un groupe décroche quand la moitié est tombée ; un blessé grave peut se rendre (l'abattre est une exécution, notée et commentée) ; les poings assomment ; chaque mort qui n'était pas une cible est annoncée par le Registre avec un nom ; au plus trois tireurs visent Mercure à la fois ; une mission qui fixe la menace la plafonne ; budget de renforts par poursuite ; les voitures de la Conformité bousculent les passants sans les tuer. « Too Big to Fail » et « Mercure contre le marché » sont des poursuites en voiture où l'on percute sans tirer. Mesure de difficulté : `await BOBI.qa.mesurerTout()` (chaque mission jouée par un joueur automatique qui peut mourir : morts, dégâts, tirs ennemis).
- Morts et reprises : trois secondes et demie de répit à chaque reprise ; deux morts au même point donnent de l'aide (gilet, ennemis moins précis) et proposent de revenir avant le dernier choix ; une mission gagnée ne laisse jamais plus qu'une menace 2. Registre des anomalies et des tests : `bobi/QA.md` (non publié).
- Déblocage progressif (`bobi/js/deblocages.js`) : au début, seulement le Garage 15 et la rue ; les adresses, boutiques du téléphone et distractions s'ouvrent au fil des missions, annoncées une par une. Une voiture personnelle détruite revient au Garage 15.
- Code : `bobi/js/` (carte.js la ville, rendu.js l'image, monde.js la simulation, ia.js les comportements, menace.js le CAC 40, histoire.js le moteur des missions et les points de contrôle, campagne.js toute l'écriture, meubles.js et vie.js les intérieurs et la rue, evenements.js les scènes de rue, quartier.js et lieux.js la vie hors missions, hud.js et icones.js le HUD, la carte et ses pictogrammes). Pour tester en local : un serveur statique, puis /bobi/?essai (sauvegarde séparée, `window.BOBI` dans la console).

## Jingles

14 jingles dans `radio/jingles/`, fabriqués par `python3 outils/radio-jingles.py` (voix de synthèse de macOS, filtre radio, effets hachés). Pour en ajouter : une ligne dans la liste `JINGLES` du script, le lancer (il ne refait que les absents), ajouter le fichier dans `radio/catalogue.txt`, puis `python3 outils/radio.py`. La radio les tire au hasard, sans en repasser un avant que les autres soient passés : un entre chaque son tant qu'il y a moins de 4 sons, puis un tous les 2 à 4 sons.
- En local : `npm install`, mettre `STUDIO_MOT_DE_PASSE=...` dans un fichier `.env` (jamais versionné), puis `netlify dev`.

## Références cachées

Pour les retrouver, ou les retirer un par un :

- **Code source** : un DBV en ASCII et un message en tête de `index.html`, une balise `<meta name="b101">`, `humans.txt` (crédits) et `robots.txt` (interdit `/archives/` aux robots, donc le montre aux curieux).
- **Console du navigateur** (`js/secrets.js`) : DBV en ASCII, « Bonjour, l'ami. », la commande `b101()` qui « déchiffre » l'adresse des archives, et `fsociety()`.
- **Page `/archives/`** : cinq faux documents classés, noircis jusqu'au survol. On y arrive par la console, `robots.txt`, l'encre invisible, ou le point final de « Site : Mr Robot à la réal. » en bas de page (c'est un lien).
- **Page 404** (`404.html`) : « Fichier effacé avant 4 h 15. »
- **Encre invisible** sur le mur (`.uv` dans `index.html`) : dix messages verts qui n'apparaissent que sous la lampe, lumière éteinte.
- **Micro-textes au crayon** sur le mur (`.micro`) : cinq inscriptions de 7 pixels.
- **Texte qui n'apparaît qu'à la sélection** (`.selection-secrete`) : cinq phrases transparentes, à la fin de textes du site, visibles en sélectionnant ou en copiant.
- **Mots tapés au clavier**, n'importe où sur le site : b101, cac40, tours, mercure, article15, robot, fsociety, archives, 0415. Un murmure apparaît en bas à gauche.
- **Code Konami** (haut haut bas bas gauche droite gauche droite B A) : écran « Bonjour, l'ami. », page en noir et blanc.
- **Écran d'accès** : réponses à B101, MERCURE, FSOCIETY, AIDE, ROOT, ADMIN, CAC40, ROBOT, ARTICLE15, TOURS, 1234...
- **Horloge du HUD** : à 04:15 UTC « logs effacés », à 01:01 le zéro devient un B, à chaque xx:15:15 elle affiche 015:015:015.
- **Onglet** : quand on le quitte, « signal perdu », puis « reconnexion » au retour.
- **Jeu, le dossier secret** (`js/jeu.js`, liste `SECRETS`) : douze secrets, chacun annoncé par un tampon et un son, comptés dans le menu (« dossier secret : n sur 12 », liste avec indices) et gardés dans le navigateur. Mourir à 0, à 15 ou à 101 pile ; la pièce rouge (une sur vingt-cinq, 15 points) ; cinq passages au centre exact ; une tête volante détruite au bouclier ; une invasion repoussée ; 88 points ; décoller avec les six têtes ; quinze secondes de pause ; jouer entre minuit et 4 h 15 ; taper b101 dans le menu ou toucher cinq fois le titre. Treize secrets en tout. Deux têtes cachées, avec des pouvoirs, qu'il faut redébloquer à chaque visite en tapant leur code : **Mercure B101** (taper b101 dans le menu, ou toucher cinq fois le titre ; `assets/img/tetes/mercure.webp`) tire pendant les invasions presque trois fois plus vite et en éventail de trois balles (cinq avec le bonus) ; **Mr Robot**, l'architecte (taper mrrobot, ou garder le doigt deux secondes sur le titre ; mourir à 15 pile révèle ce code ; `assets/img/tetes/architecte.webp`) pirate les têtes volantes qui approchent (elles deviennent inoffensives), annule les éruptions solaires, et pendant les invasions pirate le CAC 40 toutes les 8 secondes et demie : les balles ennemies repartent vers les ennemis. Réglages dans `js/invasion.js` (variable `pouvoir`, objet `hack`) et `js/jeu.js` (liste `TETES`).
- **Terminal de pensées du mur** : quelques lignes de plus (« bonjour, l'ami. », « éteins la lumière. lis les murs. »...).
- **Impression** : imprimer la page n'imprime qu'une phrase.
