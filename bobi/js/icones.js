/* Les pictogrammes des cartes : des grilles de 9 x 9 écrites en données, rendues une fois sur de
   petites toiles (avec un liseré noir d'un pixel), puis agrandies par multiples entiers : nettes
   à toutes les échelles. Et la table qui range chaque sorte d'intérieur dans une catégorie. */

/* ---------- Sorte d'intérieur (b.sorte) : catégorie de la carte ----------
   Une sorte absente de la table (hall, appart, bureau, banque...) n'apparaît pas sur la carte.
   On peut en ajouter ici sans rien toucher d'autre. */
export const CATEGORIE_DE = {
  bar: 'bar', cafe: 'bar', pmu: 'bar',
  kebab: 'resto', resto: 'resto',
  station: 'station',
  garageAuto: 'garage', casse: 'garage',
  epicerie: 'commerce', tabac: 'commerce', laverie: 'commerce', halles: 'commerce',
  pharmacie: 'soins', clinique: 'soins',
  hotel: 'hotel',
  boite: 'boite',
  salleJeux: 'jeux',
  friperie: 'vetements'
};
export function categorieSorte(sorte) {
  return typeof sorte === 'string' && Object.prototype.hasOwnProperty.call(CATEGORIE_DE, sorte) ? CATEGORIE_DE[sorte] : null;
}
// quelques adresses se reconnaissent à leur nom plutôt qu'à leur sorte
const PAR_NOM = { 'Garage 15': 'qg', 'Chez Ivanka': 'ivanka', 'Laverie Offshore': 'garage', 'Clinique du Rebond': 'soins' };
export function categorieDe(b) {
  if (!b) return null;
  if (b.secret) return null;
  if (b.nom && Object.prototype.hasOwnProperty.call(PAR_NOM, b.nom)) return PAR_NOM[b.nom];
  if (b.refuge) return 'refuge';
  return categorieSorte(b.sorte);
}

// les catégories d'adresses : pictogramme, teinte, nom au pluriel (légende) et au singulier (survol)
export const CATEGORIES = {
  bar: { icone: 'bar', nom: 'Bars et cafés', un: 'Bar' },
  resto: { icone: 'resto', nom: 'Restaurants', un: 'Restaurant' },
  station: { icone: 'station', nom: 'Stations-service', un: 'Station-service' },
  garage: { icone: 'garage', nom: 'Garages, casse, laverie', un: 'Garage' },
  commerce: { icone: 'commerce', nom: 'Commerces', un: 'Commerce' },
  soins: { icone: 'soins', nom: 'Soins', un: 'Soins', teinte: 'vert' },
  hotel: { icone: 'hotel', nom: 'Hôtels', un: 'Hôtel' },
  boite: { icone: 'boite', nom: 'Boîtes de nuit', un: 'Boîte de nuit' },
  jeux: { icone: 'jeux', nom: 'Salles de jeux', un: 'Salle de jeux' },
  vetements: { icone: 'vetements', nom: 'Vêtements', un: 'Vêtements' },
  refuge: { icone: 'refuge', nom: 'Refuges, parkings', un: 'Refuge' }
};

export const TEINTES = { os: '#ebe8e1', os2: '#d6d2c8', gris: '#a19e96', vert: '#3dff6b', noir: '#020203' };

/* ---------- Les grilles ----------
   # : la teinte de l'icône ; x : noir (un trou qui ne laisse pas voir le plan) ; . : rien.
   Le liseré noir autour se calcule tout seul. */
export const ICONES = {
  // la voiture de Mercure, de face : pare-brise, phares, roues
  voiture: [
    '.........',
    '..#####..',
    '.#xxxxx#.',
    '.#xxxxx#.',
    '#########',
    '#x#####x#',
    '#########',
    '##.....##',
    '##.....##'
  ],
  // la dernière voiture conduite : la même, en creux
  voitureVide: [
    '.........',
    '..#####..',
    '.#xxxxx#.',
    '.#xxxxx#.',
    '#########',
    '#xxxxxxx#',
    '#########',
    '##.....##',
    '##.....##'
  ],
  // chez soi : une maison pleine, une porte
  domicile: [
    '....#....',
    '...###...',
    '..#####..',
    '.#######.',
    '#########',
    '.#######.',
    '.###x###.',
    '.###x###.',
    '.###x###.'
  ],
  // chez Ivanka : la maison, un cœur à la fenêtre
  foyer: [
    '....#....',
    '...###...',
    '..#####..',
    '.#######.',
    '#########',
    '.##x#x##.',
    '.#xxxxx#.',
    '.##xxx##.',
    '.###x###.'
  ],
  // refuge, parking : un toit, un rideau de fer
  refuge: [
    '....#....',
    '..#####..',
    '#########',
    '#xxxxxxx#',
    '#x#####x#',
    '#xxxxxxx#',
    '#x#####x#',
    '#xxxxxxx#',
    '#x#####x#'
  ],
  // bar : le verre à cocktail
  bar: [
    '#########',
    '.#######.',
    '..#####..',
    '...###...',
    '....#....',
    '....#....',
    '....#....',
    '....#....',
    '..#####..'
  ],
  // restaurant : fourchette et couteau
  resto: [
    '#.#.#..#.',
    '#.#.#.##.',
    '#.#.#.##.',
    '#####.##.',
    '.###..##.',
    '..#...##.',
    '..#....#.',
    '..#....#.',
    '..#....#.'
  ],
  // station-service : la pompe et son tuyau
  station: [
    '.####....',
    '.#xx#.#..',
    '.#xx#..#.',
    '.####..#.',
    '.####..#.',
    '.#####.#.',
    '.####.##.',
    '.####....',
    '######...'
  ],
  // garage : la clé plate, mâchoire ouverte
  garage: [
    '.....##..',
    '......##.',
    '.#...###.',
    '.##.###..',
    '..####...',
    '..###....',
    '.###.....',
    '###......',
    '.#.......'
  ],
  // commerce : le caddie
  commerce: [
    '##.......',
    '.#.......',
    '.########',
    '.#######.',
    '..######.',
    '..#####..',
    '..#......',
    '..######.',
    '...#..#..'
  ],
  // soins : la croix
  soins: [
    '.........',
    '...###...',
    '...###...',
    '.#######.',
    '.#######.',
    '.#######.',
    '...###...',
    '...###...',
    '.........'
  ],
  // hôtel : le lit, l'oreiller
  hotel: [
    '.........',
    '.........',
    '#........',
    '#.##.....',
    '#.##.....',
    '#########',
    '#########',
    '#.......#',
    '.........'
  ],
  // boîte de nuit : deux croches
  boite: [
    '..######.',
    '..######.',
    '..#....#.',
    '..#....#.',
    '..#....#.',
    '###..###.',
    '###..###.',
    '###..###.',
    '.........'
  ],
  // salle de jeux : le dé
  jeux: [
    '.#######.',
    '#########',
    '##x###x##',
    '#########',
    '####x####',
    '#########',
    '##x###x##',
    '#########',
    '.#######.'
  ],
  // vêtements : le tee-shirt
  vetements: [
    '..##.##..',
    '.###.###.',
    '#########',
    '#########',
    '..#####..',
    '..#####..',
    '..#####..',
    '..#####..',
    '..#####..'
  ],
  // un personnage qu'on peut aller voir
  perso: [
    '...###...',
    '..#####..',
    '..#####..',
    '..#####..',
    '...###...',
    '.........',
    '.#######.',
    '#########',
    '#########'
  ],
  // contrat : le viseur
  contrat: [
    '....#....',
    '..#####..',
    '.#..#..#.',
    '.#.....#.',
    '###.#.###',
    '.#.....#.',
    '.#..#..#.',
    '..#####..',
    '....#....'
  ],
  // objectif en cours : la cible
  objectif: [
    '...###...',
    '.##...##.',
    '.#.....#.',
    '#...#...#',
    '#..###..#',
    '#...#...#',
    '.#.....#.',
    '.##...##.',
    '...###...'
  ],
  // danger : le triangle, le point d'exclamation en creux
  danger: [
    '....#....',
    '...###...',
    '...#x#...',
    '..##x##..',
    '..##x##..',
    '.#######.',
    '.###x###.',
    '#########',
    '.........'
  ],
  // barrage : la barrière rayée
  barrage: [
    '.........',
    '.........',
    '#########',
    '#xx##xx##',
    '##xx##xx#',
    '#########',
    '.#.....#.',
    '.#.....#.',
    '.#.....#.'
  ],
  // événement : quelque chose éclate
  evenement: [
    '....#....',
    '.#..#..#.',
    '..#.#.#..',
    '...###...',
    '#########',
    '...###...',
    '..#.#.#..',
    '.#..#..#.',
    '....#....'
  ],
  // repère posé par le joueur : l'épingle
  repere: [
    '..#####..',
    '.#######.',
    '###xxx###',
    '###xxx###',
    '###xxx###',
    '.#######.',
    '..#####..',
    '...###...',
    '....#....'
  ],
  // Mercure, pour la légende (sur les cartes, une flèche qui tourne)
  mercure: [
    '....#....',
    '...###...',
    '...###...',
    '..#####..',
    '..#####..',
    '.#######.',
    '.###.###.',
    '###...###',
    '#.......#'
  ],
  // les plaques des missions : pleine (principale), en creux (secondaire)
  plaque: [
    '.#######.',
    '#########',
    '#########',
    '#########',
    '#########',
    '#########',
    '#########',
    '#########',
    '.#######.'
  ],
  plaqueCreuse: [
    '.#######.',
    '#xxxxxxx#',
    '#xxxxxxx#',
    '#xxxxxxx#',
    '#xxxxxxx#',
    '#xxxxxxx#',
    '#xxxxxxx#',
    '#xxxxxxx#',
    '.#######.'
  ]
};

// les lettres des missions (5 x 5), posées au milieu d'une plaque
export const LETTRES = {
  A: ['.###.', '#...#', '#####', '#...#', '#...#'],
  $: ['.####', '#.#..', '.###.', '..#.#', '####.'],
  C: ['.####', '#....', '#....', '#....', '.####'],
  F: ['#####', '#....', '####.', '#....', '#....'],
  L: ['#....', '#....', '#....', '#....', '#####'],
  I: ['#####', '..#..', '..#..', '..#..', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#'],
  '!': ['..#..', '..#..', '..#..', '.....', '..#..'],
  '?': ['.###.', '#...#', '..##.', '.....', '..#..']
};

/* ---------- Le rendu ----------
   Chaque combinaison (icône, teinte, lettre) devient une fois une toile de 11 x 11 :
   la grille au milieu, un pixel de liseré noir tout autour. */
const cache = new Map();
function grille(nom, lettre, creuse) {
  if (!lettre) return ICONES[nom] || ICONES.evenement;
  // une plaque et sa lettre : la lettre est en noir sur la plaque pleine, en couleur sur la creuse
  const fond = (creuse ? ICONES.plaqueCreuse : ICONES.plaque).map((l) => l.split(''));
  const g = LETTRES[lettre] || LETTRES['?'];
  for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) if (g[j][i] === '#') fond[j + 2][i + 2] = creuse ? '#' : 'x';
  return fond.map((l) => l.join(''));
}
export function sprite(nom, teinte = 'os2', lettre = null) {
  const creuse = nom === 'plaqueCreuse';
  const cle = nom + '|' + teinte + '|' + (lettre || '');
  let c = cache.get(cle);
  if (c) return c;
  const lignes = grille(nom, lettre, creuse);
  const h = lignes.length, w = lignes[0].length;
  c = document.createElement('canvas');
  c.width = w + 2; c.height = h + 2;
  const g = c.getContext('2d');
  const plein = (i, j) => j >= 0 && j < h && i >= 0 && i < w && lignes[j][i] !== '.';
  // le liseré : toute case vide qui touche (même en diagonale) une case pleine
  g.fillStyle = TEINTES.noir;
  for (let j = -1; j <= h; j++)
    for (let i = -1; i <= w; i++) {
      if (plein(i, j)) continue;
      let pres = false;
      for (let dj = -1; dj <= 1 && !pres; dj++) for (let di = -1; di <= 1; di++) if (plein(i + di, j + dj)) { pres = true; break; }
      if (pres) g.fillRect(i + 1, j + 1, 1, 1);
    }
  const coul = TEINTES[teinte] || teinte;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const ch = lignes[j][i];
      if (ch === '.') continue;
      g.fillStyle = ch === 'x' ? TEINTES.noir : coul;
      g.fillRect(i + 1, j + 1, 1, 1);
    }
  cache.set(cle, c);
  return c;
}

// dessine l'icône centrée sur (x, y), chaque pixel de la grille faisant n pixels de toile (n entier)
export function dessinerIcone(g, nom, x, y, n = 1, o = {}) {
  const c = sprite(nom, o.teinte, o.lettre);
  const w = c.width * n, h = c.height * n;
  const a = g.globalAlpha;
  if (o.alpha != null) g.globalAlpha = a * o.alpha;
  g.imageSmoothingEnabled = false;
  g.drawImage(c, Math.round(x - w / 2), Math.round(y - h / 2), w, h);
  g.globalAlpha = a;
}
// côté (en pixels de toile) d'une icône dessinée à l'échelle n
export const tailleIcone = (n = 1) => 11 * n;

// une lettre seule (le N de la mini-carte), sans liseré, coin haut gauche en (x, y)
export function dessinerLettre(g, ch, x, y, n = 1, teinte = 'os2') {
  const l = LETTRES[ch];
  if (!l) return;
  g.fillStyle = TEINTES[teinte] || teinte;
  for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) if (l[j][i] === '#') g.fillRect(Math.round(x) + i * n, Math.round(y) + j * n, n, n);
}

// une petite toile pour la légende (HTML), agrandie en CSS
export function toileIcone(nom, o = {}, n = 2) {
  const s = sprite(nom, o.teinte, o.lettre);
  const c = document.createElement('canvas');
  c.width = s.width * n; c.height = s.height * n;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(s, 0, 0, c.width, c.height);
  return c;
}
