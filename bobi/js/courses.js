/* Les courses clandestines. La nuit, trois circuits dans Tours, trois voitures contre toi,
   une mise, une prime, et le Starter qui baisse le bras avant de disparaître.
   lancerCourse() pose ta voiture sur la grille et lance le compte à rebours ; majCourse(dt) fait tourner
   la course à chaque pas ; annulerCourse() range tout.
   Les pilotes de l'ordinateur ont leur propre conduite, ici : ils suivent le tracé en regardant devant eux,
   freinent avant les virages qui arrivent, tâtent les murs avec des antennes, contournent ce qui bouche
   la voie, et reculent en braquant quand ils sont coincés. Leur commande (v.cmd) est interceptée :
   la conduite de la circulation (ia.js) ne peut pas leur reprendre le volant. */
import { M, bus, bulle, ajouterVehicule, ajouterPerso, entrer, sortir, autour, estVehicule, obstacles, voit } from './monde.js';
import { TS, tuile, roulable, solideCase, aretes } from './carte.js';
import { MODELES, vitesse, avancee } from './vehicules.js';
import { lookCivil } from './persos.js';
import { ETAT, payer, gagner } from './etat.js';
import { notifier, annoncer } from './hud.js';
import { son } from './audio.js';
import { clamp, angleDiff, H } from './util.js';

/* ---------- Les pilotes de la nuit ---------- */
// gagne : ce qu'on voit quand il passe la ligne en tête (une au hasard) ; fin : ce qu'il dit en descendant
const pioche = (l) => l[Math.floor(H() * l.length)];
const RIVAUX = {
  kevin: {
    nom: 'Kévin Plus-Value', voiture: 'goldenboy', couleur: '#d4a62a', talent: 0.95, virage: 1, look: 'fetard',
    get gagne() { return pioche(['Il filme sa victoire pour sa story. Il la refait, il avait mal cadré.', 'Il descend, lève les bras, et attend des applaudissements qui ne viennent pas.']); },
    fin: ['Papa va me racheter la même. En mieux.', 'Je te laissais gagner. Pour l\'algorithme.', 'T\'as triché. Je sais pas comment, mais t\'as triché.', 'Ma story a fait douze vues. Douze, frère.']
  },
  jessy: {
    nom: 'Jessy Rachat', voiture: 'goldenboy', couleur: '#7f45d6', talent: 0.93, virage: 1.04, look: 'jeune',
    get gagne() { return pioche(['Elle klaxonne trois fois. Une par voiture battue.', 'Elle passe la ligne sans freiner et disparaît vers les Fontaines. Elle bosse à six heures.']); },
    fin: ['La prochaine fois, je te rachète.', 'T\'as une conduite de stagiaire.', 'Je bosse à six heures à Saint-Pierre. Faut que je dorme une heure.', 'Ma mère croit que je fais du baby-sitting.']
  },
  sandrine: {
    nom: 'Sandrine du Leasing', voiture: 'croissance', couleur: '#a8322b', talent: 0.98, virage: 0.98, look: 'costard',
    get gagne() { return pioche(['Le SUV de fonction a gagné. La fonction, personne ne sait laquelle.', 'Elle note son temps dans un tableur, sur son téléphone, avant même de couper le moteur.']); },
    fin: ['Elle est en leasing, je m\'en fous.', 'Je la rends lundi. Dans cet état. Ils vont me noter.', 'J\'ai un comité de direction à huit heures. C\'était le meilleur moment de ma semaine.', 'Mon coach dit que je dois canaliser mon agressivité. Je la canalise.']
  },
  stagiaire: {
    nom: 'Le Stagiaire', voiture: 'notable', couleur: '#3f6fd8', talent: 0.97, virage: 1.02, look: 'passant',
    get gagne() { return pioche(['Il gagne. Il ne sera pas payé pour autant. Il le mettra dans son rapport de stage.', 'Il gagne et s\'excuse. Par réflexe.']); },
    fin: ['Je dois rendre la voiture du boss avant six heures.', 'Ça compte comme une expérience ? Je peux le mettre sur mon CV ?', 'Six cents euros par mois, et je risque ma vie pour une gratification.', 'Si mon tuteur apprend ça, je valide pas mon semestre.']
  },
  mamie: {
    nom: 'Mamie Dividende', voiture: 'corbillard', couleur: '#d6d2c8', talent: 0.99, virage: 1.08, look: 'costard',
    get gagne() { return pioche(['Elle gagne en corbillard. Elle dit que c\'est pour anticiper.', 'Elle passe la ligne à fond, puis remet son clignotant pour se garer. Les règles, c\'est les règles.']); },
    fin: ['J\'ai connu Tours sans feux rouges, mon petit.', 'À mon âge, on ne freine plus, on prie.', 'Mon mari a fait trente ans de pompes funèbres. J\'ai gardé la voiture. Et la conduite.', 'Je fais ça pour ma retraite. Six cent douze euros. Vous comprenez.']
  },
  bebert: {
    nom: 'Bébert Escompte', voiture: 'taxi', couleur: '#3dff6b', talent: 0.97, virage: 1, look: 'passant',
    get gagne() { return pioche(['Pour une fois, il n\'a pas mis le compteur.', 'Il gagne et repart aussitôt chercher un client à la gare. Les affaires sont les affaires.']); },
    fin: ['La course, c\'est quarante euros. Plus la majoration de nuit.', 'Je connaissais un raccourci. Je l\'ai pas pris. Par respect.', 'Trente ans de taxi à Tours. Les VTC m\'ont tué. Je me venge sur les feux rouges.', 'Le client de dix heures m\'a mis une étoile parce que je parlais trop. Je parlais de lui.']
  }
};

/* ---------- Les circuits ----------
   Coordonnées en cases absolues (une case = 16 px), relevées sur carte.js. Sur les rues à quatre cases,
   le tracé suit l'axe de la chaussée et les pilotes tiennent leur droite ; sur les boulevards, le milieu
   de la demi-chaussée ; dans les ruelles, la troisième file, à l'écart des voitures garées.
   Le premier point est la ligne de départ (et d'arrivée pour une boucle) ; la grille est juste derrière.
   rayon : taille du point de passage ; ecart : demi-écart des deux files de la grille (px) ;
   marge : de combien un pilote peut s'écarter du tracé pour doubler (px) ; voies : où chaque pilote roule
   d'habitude, en part de la marge (positif : à droite) ; serre : vitesse dans les virages ; regard : jusqu'où
   il regarde devant lui. Un point peut porter une troisième valeur : sa vitesse de passage imposée (px/s).

   Relevés dans carte.js (cases absolues, décalage OX = 48, OY = 40 compris) :
   Vieux Tours : Béranger y 153 à 162, terre-plein planté en 157-158 ; Victor-Hugo x 89 à 92 ; rue du Commerce
   y 97 à 99 ; passage vers la place Plumereau x 122 à 124 en y 101-102 ; bornes de la place tous les 4 en x,
   rangées y 103 et 115 ; terrasses et lampadaires en (118-120, 106-109) et (124, 109) ; passage sud-ouest
   x 114 à 116 en y 116 à 122 ; rue des Halles y 124 à 126 ; Grandière x 149 à 151, lampadaires en x 148 et 152.
   Quais : quai d'Orléans y 72 à 75, quai Paul-Bert y 44 à 47, ponts Napoléon x 89 à 92 et République
   x 320 à 323 ; une cabine téléphonique plantée sur la chaussée en (92, 75), que le tracé laisse à 24 px.
   La Cote : rue Nationale x 171 à 180 ; anneau Jean-Jaurès entre 8 et 13,5 cases de (176, 158), fontaine
   et lampadaires au centre ; Grammont x 171 à 180 ; quai du Cher y 236 à 239 ; Actionnaires x 262 à 265 ;
   avenue de la Cote y 196 à 203 ; rails de la République en y 183 à 192 ; Heurteloup y 153 à 162 avec
   terre-plein ouvert aux carrefours ; Rapport-Annuel x 224 à 227.
   Les voitures garées des ruelles (rues de largeur 3, sans circulation) stationnent sur la première file
   (c0 + 0,6) : dans le Vieux Tours, le tracé tient la troisième file pour les laisser de côté.
   Vérification (refaite au chargement par verifier(), plus bas) : chaque point est sur une case roulable,
   chaque tronçon est libre de mur et d'obstacle fixe sur la largeur d'une voiture (7 px de part et d'autre),
   les quatre places de chaque grille aussi, aucun point n'est à plus de 1 000 px du précédent.
   Résultat : les trois circuits passent, aucune alerte. */
const DEFS = [
  {
    id: 'plumereau', nom: 'Le Petit Plumereau', quartier: 'Vieux Tours',
    lieu: 'boulevard Béranger, devant le parking des Halles',
    texte: 'Trois tours du Vieux Tours, de Béranger à la place Plumereau. Ça passe entre les bornes et les terrasses à une portière près. Béranger, Victor-Hugo, la rue du Commerce, la place, la rue des Halles, la Grandière, et on recommence.',
    boucle: true, tours: 3, prime: 900, rayon: 40, ecart: 12, marge: 22, voies: [-0.15, 0.15, 0], serre: 0.82, regard: 0.8,
    rivaux: ['mamie', 'stagiaire', 'kevin'],
    points: [
      [112, 155],        // départ et arrivée : boulevard Béranger, vers l'ouest
      [92, 155],         // à droite dans Victor-Hugo
      [92, 127],
      [92, 99.1],        // à droite dans la rue du Commerce
      [123.3, 99.2, 40], // à droite, au pas, dans le passage de trois cases vers la place Plumereau
      [123.6, 102.2],
      [122.4, 108.5],    // la place, entre la terrasse et le lampadaire
      [116, 114, 70],    // entre les bornes, vers le passage du sud-ouest
      [115.8, 121],
      [116.4, 125.8, 70],// à gauche dans la rue des Halles
      [150.9, 126, 60],  // à droite dans la Grandière, entre les voitures garées et les lampadaires
      [150.8, 141],
      [150.6, 155]       // à droite sur Béranger
    ]
  },
  {
    id: 'quais', nom: 'La Boucle de la Loire', quartier: 'Quais de Loire',
    lieu: 'quai d\'Orléans, au pied du pont Wilson',
    texte: 'Deux tours de quais, du pont de la République au pont Napoléon. Pas un radar, pas un feu, et la Loire juste à côté, qui ne rend jamais rien. Le quai d\'Orléans, le pont, le quai Paul-Bert d\'une traite, l\'autre pont, et on recommence.',
    boucle: true, tours: 2, prime: 1500, rayon: 56, ecart: 12, marge: 32, voies: [0.2, 0.5, 0.35], serre: 1.05, regard: 1,
    rivaux: ['kevin', 'jessy', 'sandrine'],
    points: [
      [164, 74],         // départ et arrivée : quai d'Orléans, avant le pont Wilson
      [208, 74],
      [250, 74],
      [290, 74],
      [322, 74],         // à gauche sur le pont de l'avenue de la République
      [322, 60],
      [322, 46],         // à gauche sur le quai Paul-Bert
      [280, 46],
      [236, 46],
      [192, 46],
      [146, 46],
      [91, 46],          // à gauche sur le pont Napoléon
      [91, 60],
      [91, 74],          // à gauche sur le quai d'Orléans
      [125, 74]
    ]
  },
  {
    id: 'cote', nom: 'La Clôture', quartier: 'La Cote',
    lieu: 'rue Nationale, au-dessus de la place Jean-Jaurès',
    texte: 'Une course en ligne, de la rue Nationale au Siège Hors-Normes, en passant devant la Tour Indice. La séance ferme quand tu passes la ligne. Jean-Jaurès, Grammont, le quai du Cher, le passage à niveau de la République, Heurteloup : les rails sont glissants et le passage ne prévient pas.',
    boucle: false, tours: 1, prime: 1200, rayon: 56, ecart: 12, marge: 32, voies: [0.2, 0.5, 0.35], serre: 1, regard: 1,
    rivaux: ['jessy', 'bebert', 'kevin'],
    points: [
      [173.5, 136],      // départ : rue Nationale, vers le sud
      [172.4, 147.8],    // le rond-point Jean-Jaurès, par l'ouest, dans le sens de l'anneau
      [166.6, 155.6],
      [167.4, 163.4],
      [173.4, 173],      // sortie sur l'avenue de Grammont
      [173.5, 205],
      [174, 238],        // à gauche sur le quai du Cher
      [220, 238],
      [264, 238],        // à gauche dans la rue des Actionnaires
      [264, 200],        // à droite sur l'avenue de la Cote, devant la Tour Indice
      [322, 200],        // à gauche sur l'avenue de la République, passage à niveau
      [322, 155],        // à gauche sur le boulevard Heurteloup
      [274, 155],
      [226, 155],        // à gauche dans la rue du Rapport-Annuel
      [226, 199],        // à droite sur l'avenue de la Cote
      [196, 199]         // arrivée : devant le Siège Hors-Normes
    ]
  }
];

const DEMI = 7;          // demi-largeur d'une voiture, pour vérifier les tracés (px)
const VU = 420;          // au-delà de cette distance du joueur, une voiture est hors de l'écran (px)
const FREIN = 185;       // la décélération que l'ordinateur s'autorise avant un virage (px/s²)
const PART = [1, 0.4, 0.15, 0];   // la part de la prime selon la place
// vitesse de passage selon l'angle du virage (radians) : un angle droit en ville, ça se prend à 90
const VIRAGES = [[0.25, 999], [0.5, 210], [0.8, 160], [1.2, 118], [1.6, 90], [2.2, 64], [3.2, 45]];
function vitesseVirage(a) {
  if (a <= VIRAGES[0][0]) return 999;
  for (let i = 1; i < VIRAGES.length; i++) {
    const [a1, v1] = VIRAGES[i], [a0, v0] = VIRAGES[i - 1];
    if (a <= a1) return i === 1 ? v1 : v0 + (v1 - v0) * (a - a0) / (a1 - a0);
  }
  return VIRAGES[VIRAGES.length - 1][1];
}

export const COURSES = DEFS.map((d) => {
  const points = d.points.map(([x, y, v]) => (v ? { x: x * TS, y: y * TS, v } : { x: x * TS, y: y * TS }));
  const [p0, p1] = points;
  const l = Math.hypot(p1.x - p0.x, p1.y - p0.y), ux = (p1.x - p0.x) / l, uy = (p1.y - p0.y) / l, ang = Math.atan2(uy, ux);
  // quatre places en épi : deux files décalées, chaque rang un peu plus loin derrière la ligne
  const grille = [0, 1, 2, 3].map((i) => {
    const recul = 30 + i * 28, cote = (i % 2 ? 1 : -1) * d.ecart;
    return { x: p0.x - ux * recul - uy * cote, y: p0.y - uy * recul + ux * cote, ang };
  });
  let longueur = 0;
  for (let i = 1; i < points.length; i++) longueur += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  if (d.boucle) longueur += Math.hypot(p0.x - points[points.length - 1].x, p0.y - points[points.length - 1].y);
  return {
    id: d.id, nom: d.nom, quartier: d.quartier, lieu: d.lieu, texte: d.texte,
    boucle: d.boucle, tours: d.boucle ? d.tours : 1, prime: d.prime, rayon: d.rayon,
    depart: { x: p0.x, y: p0.y }, points, grille,
    longueur: Math.round(longueur * (d.boucle ? d.tours : 1)),
    rivaux: d.rivaux.map((k) => RIVAUX[k].nom), cles: d.rivaux,
    marge: d.marge, voies: d.voies, serre: d.serre, regard: d.regard,
    valide: true, erreurs: []
  };
});

/* ---------- La vérification des tracés, au chargement ---------- */
// une case où une voiture peut passer : roulable, pas un mur, pas de poteau ni d'arbre à moins de r px
function libre(x, y, r) {
  const tx = Math.floor(x / TS), ty = Math.floor(y / TS);
  if (solideCase(tx, ty) || !roulable(tuile(tx, ty))) return false;
  for (const o of obstacles(x, y)) if (Math.hypot(o.x - x, o.y - y) < o.r + r) return false;
  return true;
}
function verifier(c) {
  const err = [], P = c.points, n = P.length;
  const ou = (x, y) => '(' + (x / TS).toFixed(1) + ', ' + (y / TS).toFixed(1) + ')';
  if (n < 8 || n > 16) err.push(n + ' points au lieu de 8 à 16');
  P.forEach((p, i) => { if (!libre(p.x, p.y, DEMI)) err.push('point ' + i + ' hors de la route en ' + ou(p.x, p.y)); });
  const troncons = [];
  for (let i = 1; i < n; i++) troncons.push([P[i - 1], P[i], i]);
  if (c.boucle) troncons.push([P[n - 1], P[0], 0]);
  for (const [a, b, k] of troncons) {
    const l = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / l, uy = (b.y - a.y) / l;
    if (l > 1000) err.push('point ' + k + ' à ' + Math.round(l) + ' px du précédent');
    for (let s = 0; s <= l; s += 4) {
      const x = a.x + ux * s, y = a.y + uy * s;
      if (!libre(x, y, DEMI) || !libre(x - uy * DEMI, y + ux * DEMI, 0) || !libre(x + uy * DEMI, y - ux * DEMI, 0)) {
        err.push('tronçon vers le point ' + k + ' bouché en ' + ou(x, y));
        break;
      }
    }
  }
  c.grille.forEach((g, i) => {
    const ca = Math.cos(g.ang), sa = Math.sin(g.ang);
    for (const [u, w] of [[0, 0], [16, 0], [-16, 0], [16, 8], [16, -8], [-16, 8], [-16, -8]]) {
      const x = g.x + ca * u - sa * w, y = g.y + sa * u + ca * w;
      if (!libre(x, y, 1)) { err.push('place ' + (i + 1) + ' de la grille gênée en ' + ou(x, y)); break; }
    }
  });
  return err;
}
for (const c of COURSES) {
  // si l'ordre de chargement des modules empêche de lire la carte maintenant, on vérifiera au premier départ
  try { c.erreurs = verifier(c); } catch (e) { c.erreurs = []; c.nonVerifie = true; }
  c.valide = !c.erreurs.length;
  if (!c.valide) console.warn('[courses] ' + c.nom + ' : ' + c.erreurs.join(' ; '));
}

/* ---------- Outils ---------- */
let course = null;
export function courseEnCours() { return !!course; }

const ordinal = (n) => (n === 1 ? '1er' : n + 'e');
const euros = (n) => Math.round(n).toLocaleString('fr-FR').replace(/\s/g, '\u00a0') + '\u00a0€';
const chrono = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0') + ',' + Math.floor((t * 10) % 10);
function loinXY(x, y, d) {
  const j = M.joueur;
  if (!j) return true;
  const e = j.vehicule || j;
  return Math.hypot(x - e.x, y - e.y) > d;
}
const loin = (o, d) => loinXY(o.x, o.y, d);

// la course déroulée : la suite des points à passer (tours compris), le chemin, les portes, les virages
function preparer(def) {
  const P = def.points, n = P.length, seq = [];
  if (def.boucle) for (let t = 0; t < def.tours; t++) { for (let i = 1; i < n; i++) seq.push(P[i]); seq.push(P[0]); }
  else for (let i = 1; i < n; i++) seq.push(P[i]);
  const chemin = [P[0], ...seq];
  // après la ligne d'arrivée, le tracé continue tout droit : personne ne pile sur la ligne
  const a = chemin[chemin.length - 2], b = chemin[chemin.length - 1], lb = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  chemin.push({ x: b.x + (b.x - a.x) / lb * 400, y: b.y + (b.y - a.y) / lb * 400 });
  const lens = [], dirs = [];
  for (let i = 0; i < chemin.length - 1; i++) {
    const dx = chemin[i + 1].x - chemin[i].x, dy = chemin[i + 1].y - chemin[i].y, l = Math.hypot(dx, dy) || 1;
    lens.push(l); dirs.push([dx / l, dy / l]);
  }
  // une porte par point : une ligne en travers de la bissectrice, qu'on franchit même en coupant le virage
  const cumul = [], portes = [];
  let total = 0;
  for (let k = 0; k < seq.length; k++) {
    total += lens[k]; cumul.push(total);
    let nx = dirs[k][0] + dirs[k + 1][0], ny = dirs[k][1] + dirs[k + 1][1], nl = Math.hypot(nx, ny);
    if (nl < 0.1) { nx = dirs[k][0]; ny = dirs[k][1]; nl = 1; }
    portes.push({ x: seq[k].x, y: seq[k].y, nx: nx / nl, ny: ny / nl });
  }
  const vVirage = [999];
  for (let i = 1; i < chemin.length - 1; i++) {
    const avant = Math.atan2(dirs[i - 1][1], dirs[i - 1][0]), apres = Math.atan2(dirs[i][1], dirs[i][0]);
    // un point peut imposer sa vitesse de passage (un passage de trois cases ne se prend pas à 100)
    vVirage.push(i >= seq.length ? 999 : chemin[i].v ? chemin[i].v / def.serre : vitesseVirage(Math.abs(angleDiff(avant, apres))));
  }
  return { seq, chemin, lens, dirs, cumul, portes, vVirage, total };
}
function franchit(c, k, x0, y0, x1, y1, demi) {
  const g = c.portes[k];
  if (Math.hypot(x1 - g.x, y1 - g.y) < c.def.rayon) return true;
  const s0 = (x0 - g.x) * g.nx + (y0 - g.y) * g.ny, s1 = (x1 - g.x) * g.nx + (y1 - g.y) * g.ny;
  if (!(s0 < 0 && s1 >= 0)) return false;
  const u = s0 / (s0 - s1), px = x0 + (x1 - x0) * u - g.x, py = y0 + (y1 - y0) * u - g.y;
  return Math.abs(-px * g.ny + py * g.nx) <= demi;
}
// où en est-on : la distance parcourue sur le tracé (approchée par la distance au prochain point)
function progression(c, k, x, y) {
  if (k >= c.seq.length) return c.total;
  const s = c.seq[k], d = Math.hypot(s.x - x, s.y - y);
  return c.cumul[k] - (k ? Math.min(c.lens[k], d) : d);
}
// un point du tracé, à d px devant la position t du tronçon k
function avancer(c, k, t, d) {
  let i = k, s = t + d;
  while (i < c.lens.length - 1 && s > c.lens[i]) { s -= c.lens[i]; i++; }
  const a = c.chemin[i], [ux, uy] = c.dirs[i];
  return [a.x + ux * s, a.y + uy * s, i];
}

/* ---------- Le volant des pilotes ----------
   Tant que le pilote tient son volant, la physique lit sa commande ; ce que les autres écrivent dans v.cmd
   (la conduite de la circulation, la portière qui s'ouvre, toi qui voles la voiture) est gardé de côté
   et reprend la main dès qu'il n'est plus au volant. */
function brancher(p) {
  const v = p.v;
  p.externe = { gaz: 0, dir: 0, frein: true };
  Object.defineProperty(v, 'cmd', {
    configurable: true, enumerable: true,
    get() { return p.actif && v.conducteur === p.perso && !p.perso.mort ? p.cmd : p.externe; },
    set(c) { p.externe = c; }
  });
  p.branche = true;
}
function debrancher(p) {
  if (!p.branche) return;
  p.branche = false;
  const c = p.externe || { gaz: 0, dir: 0, frein: true };
  delete p.v.cmd;
  p.v.cmd = c;
}

function creerPilote(c, cle, g, i) {
  const r = RIVAUX[cle];
  const v = ajouterVehicule(r.voiture, g.x, g.y, g.ang, { garde: true, couleur: r.couleur });
  v.ia = null; v.pilote = true;
  const q = ajouterPerso({ x: g.x, y: g.y, ang: g.ang, faction: 'civil', type: 'conducteur', look: lookCivil(r.look), pv: 70, pvMax: 70, nom: r.nom, garde: true, argent: 40 + Math.floor(H() * 160) });
  q.pilote = true;
  entrer(q, v);
  const base = c.def.voies[i] * c.def.marge;
  const p = {
    r, v, perso: q, cmd: { gaz: 0, dir: 0, frein: true }, actif: true, fini: false, abandon: null,
    k: 0, px: g.x, py: g.y, prog: 0, meilleur: -1e9, tSans: 0,
    decal: base, decalBase: base, decalVoulu: base, tGene: 0,
    tBloque: 0, tColle: 0, recule: 0, recDir: 1, reaction: 0.1 + H() * 0.35, elast: 1, blocages: 0, replacements: 0
  };
  p.prog = progression(c, 0, g.x, g.y);
  brancher(p);
  return p;
}

// les antennes : cinq points tâtés devant la voiture ; un mur à gauche, on braque à droite, et inversement
const ANTENNES = [[-0.5, 1, 0.7], [0.5, 1, -0.7], [-1.1, 0.6, 0.45], [1.1, 0.6, -0.45], [0, 1.25, 0]];
function antennes(v, vf) {
  let corr = 0, mur = false;
  for (const [a, d, k] of ANTENNES) {
    const r = v.L / 2 + 5 + Math.max(0, vf) * 0.09 * d, an = v.ang + a;
    if (libre(v.x + Math.cos(an) * r, v.y + Math.sin(an) * r, 2.5)) continue;
    if (k) corr += k; else mur = true;
  }
  return [corr, mur];
}
// les virages qui arrivent : la vitesse qui permet encore de freiner à temps pour chacun
function virages(c, p, k, t) {
  let d = c.lens[k] - t, lim = 1e9;
  const f = p.r.virage * c.def.serre * Math.max(1, p.elast);
  // le virage qu'on vient de passer : tant qu'on n'en est pas sorti, redressé, sa vitesse tient toujours
  if (k >= 1 && c.vVirage[k] < 900) {
    const sens = Math.atan2(c.dirs[k][1], c.dirs[k][0]);
    if (t < 40 || Math.abs(angleDiff(p.v.ang, sens)) > 0.3) lim = c.vVirage[k] * f + Math.min(40, t * 0.5);
  }
  for (let i = k + 1; i < c.lens.length && d < 560; i++) {
    const vc = c.vVirage[i];
    if (vc < 900) lim = Math.min(lim, Math.sqrt((vc * f) ** 2 + 2 * FREIN * Math.max(0, d - 6)));
    d += c.lens[i];
  }
  return lim;
}
// ce qui roule ou marche autour, vu depuis le tracé : devant (dev > 0) ou à côté ; lat : position en travers
// du tracé (lat > 0 : à droite), e : la nôtre ; ce qui fonce vers nous compte plus près qu'il n'est
function voisins(p, ux, uy, portee, e, vit) {
  const v = p.v, ang = Math.atan2(uy, ux), res = [];
  for (const o of autour(v.x + ux * portee * 0.4, v.y + uy * portee * 0.4, portee * 0.6 + 30)) {
    if (o === v) continue;
    const veh = estVehicule(o);
    if (!veh && (o.mort || o.vehicule || o.allonge)) continue;
    const dx = o.x - v.x, dy = o.y - v.y, dev = dx * ux + dy * uy;
    let demi = 4, long = 4;
    if (veh) { const ca = Math.abs(Math.cos(o.ang - ang)); demi = (ca * o.l + (1 - ca) * o.L) / 2; long = (ca * o.L + (1 - ca) * o.l) / 2; }
    if (dev < -(v.L / 2 + long) || dev > portee) continue;
    const rel = -dx * uy + dy * ux, large = v.l / 2 + demi + 3, vo = veh ? o.vx * ux + o.vy * uy : 0;
    // à côté : à la même hauteur, mais pas dans notre voie (dans notre voie et si près, c'est devant, et c'est urgent)
    const cote = dev < v.L / 2 + long + 2 && Math.abs(rel) >= large - 1;
    const proche = vo < -5 ? dev * Math.max(30, vit) / (Math.max(30, vit) - vo) : dev;
    res.push({ o, veh, dev, proche, lat: rel + e, large, cote, vo });
  }
  return res;
}
// la distance libre devant, si l'on tenait la position latérale L, et ce qui la bouche
function devantSur(obs, L, portee) {
  let d = portee, b = null;
  for (const q of obs) if (!q.cote && q.dev > 0 && Math.abs(q.lat - L) < q.large && q.proche < d) { d = q.proche; b = q; }
  return [d, b];
}
// la rue laisse-t-elle passer une voiture à L px du tracé, un peu plus loin ?
function rueLibre(c, v, k, t, L, vit) {
  for (const d of [16, 30 + vit * 0.12]) {
    const [x, y, s] = avancer(c, k, t, d), nx = -c.dirs[s][1], ny = c.dirs[s][0];
    const cx = x + nx * L, cy = y + ny * L, h = v.l / 2;
    if (!libre(cx, cy, 3) || !libre(cx + nx * h, cy + ny * h, 0) || !libre(cx - nx * h, cy - ny * h, 0)) return false;
  }
  return true;
}

function piloter(c, p, dt) {
  const v = p.v, cmd = p.cmd;
  cmd.gaz = 0; cmd.dir = 0; cmd.frein = true;
  if (c.phase !== 'course') return;
  if (p.reaction > 0) { p.reaction -= dt; return; }
  if (v.fige > 0) { v.fige -= dt; return; }   // le Brouilleur coupe aussi les moteurs des pilotes
  cmd.frein = false;
  const vf = avancee(v), vit = vitesse(v);
  if (p.recule > 0) { p.recule -= dt; cmd.gaz = -1; cmd.dir = p.recDir; return; }
  const k = Math.min(p.k, c.lens.length - 1), a = c.chemin[k], [ux, uy] = c.dirs[k];
  const t = clamp((v.x - a.x) * ux + (v.y - a.y) * uy, 0, c.lens[k]);
  // le point visé : sur le tracé, devant, décalé de la voie qu'on tient
  const [px, py, seg] = avancer(c, k, t, (22 + vit * 0.3) * c.def.regard);
  const [sx, sy] = c.dirs[seg];
  // la voie : neuf positions possibles de part et d'autre du tracé ; on garde celles où la rue passe
  // et où personne n'est à côté, puis celle qui laisse le plus de route libre devant, sans zigzaguer
  const e = (v.x - a.x) * -uy + (v.y - a.y) * ux;   // où l'on est vraiment, en travers du tracé
  const portee = 40 + vit * 0.8, obs = voisins(p, ux, uy, portee, e, vit), m = c.def.marge;
  const note = (L) => {
    if (!rueLibre(c, v, k, t, L, vit)) return -1e9;
    for (const q of obs) if (q.cote && (q.lat - e) * (L - e) > 0 && Math.abs(q.lat - e) < Math.abs(L - e) + q.large) return -1e9;
    return devantSur(obs, L, portee)[0] - Math.abs(L - p.decal) * 0.6 - Math.abs(L - p.decalBase) * 0.25;
  };
  let choix = p.decalVoulu, meilleure = note(choix) + 12;
  for (let i = -4; i <= 4; i++) { const L = i / 4 * m, n = note(L); if (n > meilleure) { meilleure = n; choix = L; } }
  if (meilleure < -1e8) choix = p.decalBase;
  p.decalVoulu = choix;
  // ce qui bouche la voie qu'on tient encore : on freine pour ne pas l'emboutir (toi compris, surtout toi)
  let limite = 1e9;
  const [, b] = devantSur(obs, e, portee);
  if (b && b.veh) {
    const ecartMin = (v.L + b.o.L) / 2 + 6;
    limite = Math.sqrt(Math.max(0, b.vo) ** 2 + 2 * 200 * Math.max(0, b.proche - ecartMin));
    // bloqué derrière une épave, une voiture garée, un bouchon : on pousse, au pas ; toi, on t'attend trois secondes
    // avant de te pousser, au pas aussi : en ligne droite, personne ne t'emboutit
    if (vit < 20) p.tGene += dt; else p.tGene = Math.max(0, p.tGene - dt);
    if (p.tGene > (b.o === M.joueur.vehicule ? 3 : 1.5)) limite = Math.max(limite, b.o === M.joueur.vehicule ? 25 : 40);
  } else {
    p.tGene = Math.max(0, p.tGene - dt);
    if (b && b.dev < 46) limite = 45;   // un piéton sur la voie : on le pousse au pas plutôt que de le faucher
  }
  // collé derrière quelqu'un, la voie d'à côté libre : on recule un peu en braquant, pour déboîter
  if (b && b.veh && vit < 15 && b.proche < (v.L + b.o.L) / 2 + 10 && Math.abs(p.decalVoulu - e) > 6) {
    if ((p.tColle += dt) > 0.6) { p.tColle = 0; p.blocages++; p.recule = 0.4 + H() * 0.2; p.recDir = -Math.sign(p.decalVoulu - e); return; }
  } else p.tColle = 0;
  p.decal += clamp(p.decalVoulu - p.decal, -60 * dt, 60 * dt);
  const tx = px - sy * p.decal, ty = py + sx * p.decal;
  const ecart = angleDiff(v.ang, Math.atan2(ty - v.y, tx - v.x)), ae = Math.abs(ecart);
  const [corr, mur] = antennes(v, vf);
  cmd.dir = clamp(ecart * 2.5 + corr, -1, 1);
  // la vitesse : la ligne droite, les virages qui viennent, ce qui gêne
  let voulue = Math.min(v.mod.vmax * Math.min(1, p.r.talent * p.elast), virages(c, p, k, t), limite);
  if (mur) voulue = Math.min(voulue, 75);
  if (ae > 1.5) voulue = Math.min(voulue, 45);
  else if (ae > 0.8) voulue = Math.min(voulue, 110);
  cmd.gaz = vf < voulue - 4 ? 1 : vf > voulue + 10 ? -1 : vf > voulue + 2 ? 0 : 0.4;
  // coincé contre un mur ou une voiture depuis une seconde : marche arrière en braquant du bon côté
  if (cmd.gaz > 0 && vit < 12) p.tBloque += dt; else p.tBloque = Math.max(0, p.tBloque - dt);
  if (p.tBloque > 1) {
    p.tBloque = 0; p.blocages++;
    p.recule = 0.75 + H() * 0.45;
    p.recDir = ae > 0.25 ? -Math.sign(ecart) : corr ? (corr > 0 ? -1 : 1) : (H() < 0.5 ? 1 : -1);
  }
}

// coincé loin des yeux depuis longtemps : on le remet sur le tracé, sans le faire avancer d'un mètre
function replacer(c, p) {
  const v = p.v, k = Math.min(p.k, c.lens.length - 1), a = c.chemin[k], [ux, uy] = c.dirs[k];
  const t = clamp((v.x - a.x) * ux + (v.y - a.y) * uy, 0, c.lens[k]);
  for (const recul of [0, 40, 80, 140]) {
    const s = t - recul;
    if (s < 0) break;
    const x = a.x + ux * s, y = a.y + uy * s;
    if (!libre(x, y, DEMI) || !libre(x + ux * 14, y + uy * 14, 2) || !libre(x - ux * 14, y - uy * 14, 2)) continue;
    if (autour(x, y, 34, estVehicule).some((o) => o !== v) || !loinXY(x, y, VU + 20)) continue;
    v.x = x; v.y = y; v.ang = Math.atan2(uy, ux); v.vx = v.vy = v.w = 0;
    p.px = x; p.py = y; p.recule = 0; p.tBloque = 0; p.tSans = 0; p.replacements++;
    p.meilleur = p.prog = progression(c, p.k, x, y);
    return;
  }
  p.tSans = 8;   // pas de place : on réessaiera dans quatre secondes
}

/* ---------- Les rivaux : suivi, abandon, arrivée, retour à la ville ---------- */
const ABANDONS = {
  ejecte: 'Éjecté de sa voiture. Il reste assis sur le trottoir, sonné, à chercher son téléphone.',
  mort: 'Le pilote ne bougera plus. Personne n\'arrête la course.',
  detruite: 'Voiture en feu. Son assureur a raccroché avant la fin de la phrase.'
};
function majPilote(c, p, dt) {
  if (!p.actif) return;
  const v = p.v, q = p.perso;
  const raison = !M.vehicules.includes(v) ? 'disparu' : q.mort ? 'mort' : v.detruit || v.feu > 0 ? 'detruite' : v.conducteur !== q ? 'ejecte' : null;
  if (raison) { abandonPilote(p, raison); return; }
  if (c.phase === 'course' && !p.fini) {
    if (franchit(c, p.k, p.px, p.py, v.x, v.y, c.def.rayon * 2.2)) {
      p.k++;
      if (p.k >= c.seq.length) { arriveePilote(c, p); return; }
    }
    p.prog = progression(c, p.k, v.x, v.y);
    if (p.prog > p.meilleur + 30) { p.meilleur = p.prog; p.tSans = 0; } else p.tSans += dt;
    if (p.tSans > 12 && loin(v, VU + 20)) replacer(c, p);
    // l'élastique, léger : qui traîne pousse un peu plus, qui mène se relâche un peu ; rien dans le dernier sixième
    const d = p.prog - c.progJ;
    p.elast = p.prog > c.total * 0.85 ? 1 : d < -300 ? 1 + Math.min(0.08, (-d - 300) / 3000) : d > 500 ? 1 - Math.min(0.06, (d - 500) / 4000) : 1;
  }
  p.px = v.x; p.py = v.y;
  piloter(c, p, dt);
}
function abandonPilote(p, raison) {
  p.actif = false; p.abandon = raison;
  debrancher(p);
  p.v.garde = false; p.perso.garde = false;
  if (ABANDONS[raison]) notifier(p.r.nom + ' abandonne', ABANDONS[raison], { duree: 4500 });
}
function arriveePilote(c, p) {
  p.fini = true; p.tFin = c.chrono; p.rang = ++c.arrivees; p.prog = c.total;
  if (p.rang === 1) notifier(p.r.nom + ' passe la ligne en tête', p.r.gagne, { duree: 5000 });
  rendre(p);
}
// la voie de circulation la plus proche, dans le sens où l'on roule, qu'on voit sans traverser d'immeuble
function voieProche(v) {
  const ca = Math.cos(v.ang), sa = Math.sin(v.ang);
  let meilleure = null, md = 150;
  for (const e of aretes) {
    if (e.b.bord) continue;
    const dx = e.b.x - e.a.x, dy = e.b.y - e.a.y, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
    if (ux * ca + uy * sa < 0.6) continue;
    const u = clamp((v.x - e.a.x) * ux + (v.y - e.a.y) * uy, 0, l * 0.85);
    const x = e.a.x + ux * u - uy * e.decal, y = e.a.y + uy * u + ux * e.decal, d = Math.hypot(x - v.x, y - v.y);
    if (d < md && voit(v.x, v.y, x, y)) { md = d; meilleure = e; }
  }
  return meilleure;
}
// rendre un rival à la ville : hors de vue, il disparaît ; sous tes yeux, il rejoint la circulation,
// ou se gare et descend dire ce qu'il en pense
function rendre(p) {
  const v = p.v, q = p.perso, j = M.joueur;
  p.actif = false;
  debrancher(p);
  v.garde = false; q.garde = false;
  if (!M.vehicules.includes(v) || (j && j.vehicule === v)) return;
  const auVolant = v.conducteur === q && !q.mort && !v.detruit && !(v.feu > 0);
  if (loin(v, VU)) {
    if (auVolant) M.persos = M.persos.filter((x) => x !== q);
    if (auVolant || !v.conducteur) M.vehicules = M.vehicules.filter((x) => x !== v);
    return;
  }
  if (!auVolant) return;
  const e = voieProche(v);
  if (e) { v.ia = { mode: 'circule', arete: e, t: 0 }; return; }
  v.ia = null;
  sortir(q);
  q.ia = { mode: 'flane', t: 2 + H() * 3, dir: H() * 6.3, base: { x: q.x, y: q.y }, pause: 1.5 };
  bulle(q, p.r.fin[Math.floor(H() * p.r.fin.length)]);
}

/* ---------- Le joueur ---------- */
const RAISONS = {
  dehors: 'Tu es descendu. Le Starter appelle ça une démission.',
  detruite: 'Ta voiture brûle. La mise aussi.',
  loin: 'Tu t\'es perdu. Tours la nuit, ça arrive aux meilleurs. Et à toi.',
  mission: 'Le travail appelle. Le Starter garde la mise : c\'est le règlement, il vient de l\'écrire.'
};
const PODIUM = [
  'La rue paie cash. Le reste du monde paie à quatre-vingt-dix jours.',
  'Premier des perdants. Le Marché adore ce profil.',
  'Troisième. Le podium, ici, c\'est un trottoir.',
  'Dernier. Le Starter te tapote l\'épaule. Il a l\'air sincèrement désolé, c\'est pire.'
];
const TITRES = ['Victoire', 'Deuxième', 'Troisième', 'Quatrième'];
const DECOMPTE = { 3: 'Moteurs.', 2: 'Le Starter lève le bras.', get 1() { return pioche(['Personne ne regarde. Comme d\'habitude.', 'Sur un balcon, quelqu\'un filme.', 'Le Starter ferme les yeux.']); } };

function suivreJoueur(c, dt) {
  const j = M.joueur, v = j.vehicule && j.vehicule.conducteur === j ? j.vehicule : null;
  // changer de voiture en route est permis : le règlement ne dit rien, il n'y a pas de règlement
  if (v) { c.voiture = v; c.tDehors = 0; c.dehorsDit = false; }
  else {
    c.tDehors += dt;
    if (!c.dehorsDit) { c.dehorsDit = true; annoncer('Remonte', 'Cinq secondes. Pas une de plus.', 1500); }
  }
  const e = j.vehicule || j;
  if (c.phase !== 'course') { if (v) v.fige = Math.max(v.fige || 0, 0.1); }   // gaz coupé jusqu'au bras du Starter
  else if (franchit(c, c.kJ, c.pxJ, c.pyJ, e.x, e.y, c.def.rayon * 1.7)) {
    c.kJ++;
    if (c.kJ >= c.seq.length) { arrivee(c); return; }
    const n = c.def.points.length;
    if (c.def.boucle && c.kJ % n === 0) { const tour = c.kJ / n + 1; annoncer(tour === c.def.tours ? 'Dernier tour' : 'Tour ' + tour, '', 1300); son('notif'); }
    else son('ramasse');
  }
  c.pxJ = e.x; c.pyJ = e.y;
  c.progJ = progression(c, c.kJ, e.x, e.y);
  const s = c.seq[c.kJ], d = Math.hypot(s.x - e.x, s.y - e.y);
  if (c.voiture.detruit || c.voiture.feu > 0) { abandonner(c, 'detruite'); return; }
  if (c.tDehors > 5) { abandonner(c, 'dehors'); return; }
  if (d > 1200) { abandonner(c, 'loin'); return; }
  c.invite = c.tDehors > 0 ? 'Remonte en voiture : ' + Math.ceil(5 - c.tDehors) + ' s' : d > 850 ? 'Tu sors du circuit. Reviens vers le point.' : null;
}
function arrivee(c) {
  const place = 1 + c.pilotes.filter((p) => p.fini).length, temps = c.chrono;
  const prime = Math.round(c.def.prime * PART[place - 1]);
  const credit = prime + (place === 1 ? c.mise * 2 : 0);
  const detteAvant = ETAT.dette;
  if (credit > 0) gagner(credit);
  const preleve = Math.max(0, detteAvant - ETAT.dette);
  if (!ETAT.record) ETAT.record = {};
  const cle = 'course-' + c.def.id, ancien = ETAT.record[cle], record = !ancien || temps < ancien;
  if (record) ETAT.record[cle] = Math.round(temps * 10) / 10;
  const l = [];
  if (prime) l.push('Prime : ' + euros(prime) + '.');
  if (c.mise) l.push(place === 1 ? 'Mise doublée : ' + euros(c.mise * 2) + '.' : 'Mise perdue : ' + euros(c.mise) + '.');
  if (preleve) l.push('La Banque du Sablier a prélevé ' + euros(preleve) + ' au passage.');
  l.push('Temps : ' + chrono(temps) + (record ? (ancien ? ', record battu.' : ', premier temps de référence.') : ', record : ' + chrono(ancien) + '.'));
  annoncer(ordinal(place) + ' sur 4', PODIUM[place - 1], 2600);
  notifier(TITRES[place - 1], l.join(' '), { vert: place === 1, duree: 7000 });
  son(place === 1 ? 'mission' : place === 4 ? 'echec' : 'notif');
  terminer(c, { place, gain: credit - c.mise, abandon: false, temps, prime, mise: c.mise, record });
}
function abandonner(c, raison) {
  if (raison === 'mission') notifier('Course annulée', RAISONS.mission);
  else if (raison !== 'mort' && raison !== 'saisi') {
    annoncer('Abandon', RAISONS[raison], 2600);
    son('echec');
    if (c.mise) notifier('Course perdue', 'Mise envolée : ' + euros(c.mise) + '. Le Starter la range dans sa chaussette, la gauche.');
  }
  terminer(c, { place: null, gain: -c.mise, abandon: true, raison, temps: c.chrono, prime: 0, mise: c.mise });
}
function terminer(c, res) {
  if (course !== c) return;
  course = null;
  nettoyer(c);
  res.course = c.def.id;
  bus.emit('courseFin', res);
  if (c.fin) { try { c.fin(res); } catch (e) { console.error(e); } }
}
function nettoyer(c) {
  for (const p of c.pilotes) {
    if (p.actif || p.branche) rendre(p);
    else { p.v.garde = false; p.perso.garde = false; }
  }
  for (const v of [c.voiture, M.joueur && M.joueur.vehicule]) if (v) v.fige = 0;
  M.marqueurs = []; M.objectif = ''; M.invite = null; M.minuteur = null;
  if (c.gps && !M.gps) M.gps = c.gps;
}
// le classement en direct : ceux qui sont arrivés, puis ceux qui ont fait plus de chemin que toi
function classer(c) {
  c.placeJ = 1 + c.pilotes.filter((p) => p.fini || (!p.abandon && p.prog > c.progJ)).length;
}
function afficher(c) {
  const s = c.seq[Math.min(c.kJ, c.seq.length - 1)];
  c.marqueur.x = s.x; c.marqueur.y = s.y;
  M.marqueurs = c.marqueurs;
  if (c.phase === 'course') {
    const parTour = c.def.boucle ? c.def.points.length : c.seq.length;
    const tour = Math.floor(c.kJ / parTour) + 1, pt = c.kJ % parTour + 1;
    M.objectif = ordinal(c.placeJ) + ' sur 4, ' + (c.def.tours > 1 ? 'tour ' + tour + ' / ' + c.def.tours + ', ' : '') + 'point ' + pt + ' / ' + parTour;
    M.minuteur = c.chrono;
  } else {
    M.objectif = c.def.nom + (c.phase === 'grille' ? ' : en place sur la grille' : ' : départ dans ' + c.compte);
    M.minuteur = 0;
  }
  M.invite = c.invite || null;
}
// les places de la grille : on dégage ce qui y traîne (voiture garée, circulation), jamais ce qui compte
function degager(g, garder) {
  for (const o of autour(g.x, g.y, 40, estVehicule)) {
    if (o === garder || o.garde || Math.hypot(o.x - g.x, o.y - g.y) > 36) continue;
    const gens = [o.conducteur, ...o.passagers].filter(Boolean);
    if (gens.some((q) => q === M.joueur || q.garde || q.compagnon)) continue;
    M.vehicules = M.vehicules.filter((x) => x !== o);
    M.persos = M.persos.filter((q) => !gens.includes(q));
  }
}

/* ---------- L'API ---------- */
// id : l'identifiant ('plumereau', 'quais', 'cote') ou l'indice dans COURSES.
// Renvoie true si la course est lancée ; false sinon (déjà une course, mission en cours, pas de voiture,
// mise au-dessus de ce que tu as), avec un message à l'écran quand c'est au joueur de faire quelque chose.
export function lancerCourse(id, { mise = 0, fin } = {}) {
  if (course) return false;
  const def = typeof id === 'number' ? COURSES[id] : COURSES.find((c) => c.id === id);
  if (!def) return false;
  if (def.nonVerifie) { def.erreurs = verifier(def); def.valide = !def.erreurs.length; def.nonVerifie = false; }
  const j = M.joueur;
  if (!j || j.mort || j.tombe) return false;
  if (ETAT.enCours) { notifier('Pas ce soir', 'Une mission en cours. Le Starter ne court pas deux lièvres à la fois. Toi non plus.'); return false; }
  if (!def.valide) { notifier('Circuit fermé', 'Travaux sur le tracé. Même les courses clandestines ont leurs arrêtés municipaux.'); return false; }
  const v = j.vehicule;
  if (!v || v.conducteur !== j) { notifier('Il te faut une voiture', 'Le Starter ne fait courir ni les piétons ni les passagers.'); return false; }
  if (v.mod.velo) { notifier('Refusé', 'Un vélo de livraison. Le Starter a ri longtemps, puis il a dit non.'); return false; }
  if (v.detruit || v.feu > 0) { notifier('Refusé', 'Ta voiture fume. Reviens avec quelque chose qui démarre.'); return false; }
  mise = Math.max(0, Math.round(Number(mise) || 0));
  if (mise > ETAT.argent) { notifier('Mise refusée', 'On mise ce qu\'on a. Ce qu\'on doit, c\'est l\'affaire de la Banque du Sablier.'); return false; }

  const c = {
    def, ...preparer(def), mise, fin: typeof fin === 'function' ? fin : null,
    phase: 'grille', t: 0, compte: 4, chrono: 0, kJ: 0, voiture: v, tDehors: 0, dehorsDit: false,
    placeJ: 4, progJ: 0, arrivees: 0, pilotes: [], invite: null,
    marqueur: { x: 0, y: 0, rayon: def.rayon }, gps: M.gps || null
  };
  c.marqueurs = [c.marqueur];
  // le nouveau ne part jamais en pole : deuxième, troisième ou quatrième place, au hasard
  const iJ = 1 + Math.floor(H() * 3);
  for (const g of def.grille) degager(g, v);
  const g = def.grille[iJ];
  v.x = g.x; v.y = g.y; v.ang = g.ang; v.vx = v.vy = v.w = 0; v.fige = 0.2;
  j.x = v.x; j.y = v.y;
  M.camera.x = v.x; M.camera.y = v.y; M.camera.vx = M.camera.vy = 0;
  c.pxJ = v.x; c.pyJ = v.y;
  c.progJ = progression(c, 0, v.x, v.y);
  const autres = [0, 1, 2, 3].filter((i) => i !== iJ);
  c.pilotes = def.cles.map((cle, n) => creerPilote(c, cle, def.grille[autres[n]], n));
  if (mise) payer(mise);
  M.gps = null; M.gpsChemin = null;
  course = c;
  annoncer(def.nom, def.quartier + '. ' + (mise ? 'Mise : ' + euros(mise) : 'Sans mise') + '. Prime : ' + euros(def.prime) + '.', 1700);
  notifier('Sur la grille', c.pilotes.map((p) => p.r.nom + ' (' + MODELES[p.r.voiture].nom + ')').join(', ') + '. Et toi, en ' + (iJ + 1) + 'e position.', { duree: 6500 });
  bus.emit('courseDepart', { course: def.id, mise });
  classer(c);
  afficher(c);
  return true;
}

// à appeler à chaque pas de simulation (1/60 s), avant ou après maj() : l'ordre n'importe pas.
// Elle termine seule la course (fin() appelée, abandon) si le joueur meurt, se fait saisir, ou si une mission démarre.
export function majCourse(dt) {
  const c = course;
  if (!c || !dt) return;
  const j = M.joueur;
  if (!j || j.mort || j.tombe) { abandonner(c, j && !j.mort ? 'saisi' : 'mort'); return; }
  if (ETAT.enCours) { abandonner(c, 'mission'); return; }
  c.t += dt;
  if (c.phase === 'grille' && c.t > 1.4) { c.phase = 'decompte'; c.t = 0; c.compte = 4; }
  if (c.phase === 'decompte') {
    const n = 3 - Math.floor(c.t);
    if (n >= 1 && n < c.compte) { c.compte = n; annoncer(String(n), DECOMPTE[n], 900); son('menu'); }
    if (c.t >= 3) { c.phase = 'course'; c.t = 0; annoncer('Partez', pioche(['Le premier qui freine paie la tournée.', 'Le bras tombe. Les pneus crient.', 'Go. Et pas de blessé, si possible.']), 1100); son('klaxon', { duree: 0.6 }); }
  } else if (c.phase === 'course') c.chrono += dt;
  for (const p of c.pilotes) majPilote(c, p, dt);
  suivreJoueur(c, dt);
  if (course !== c) return;
  classer(c);
  afficher(c);
}

// range tout sans appeler fin() : les rivaux quittent la course, le HUD est vidé.
// La mise est perdue, sauf annulerCourse({ rembourser: true }). Renvoie ce qui a été annulé, ou null.
// Le bus annonce 'courseDepart' { course, mise } au départ et 'courseFin' (le même objet que fin()) à la fin.
export function annulerCourse(o) {
  const c = course;
  if (!c) return null;
  course = null;
  const rendue = !!(o && o.rembourser && c.mise);
  if (rendue) ETAT.argent += c.mise;
  nettoyer(c);
  bus.emit('courseFin', { course: c.def.id, place: null, gain: rendue ? 0 : -c.mise, abandon: true, raison: 'annulee', temps: c.chrono, prime: 0, mise: c.mise });
  return { course: c.def.id, mise: c.mise, rembourse: rendue };
}
