/* La carte de Tours, de nuit. Tout est construit ici, une fois, au lancement :
   le sol (cases de 16 px), les bâtiments (rectangles extrudés au rendu), les objets du décor,
   les lieux nommés des missions et le réseau routier de la circulation.
   Nord en haut : la Loire, les quais, le Vieux Tours à l'ouest, la rue Nationale au centre
   jusqu'à la place Jean-Jaurès, la gare au sud-est, le quartier d'affaires de la Cote au sud. */
import { hasard, graine } from './util.js';
import { meubler, convertir, SORTES_PAR_ZONE, ENSEIGNE_DE } from './meubles.js';

export const L = 352, HT = 272, TS = 16;
// le centre-ville a été dessiné sur 256 x 192 cases ; la ville a poussé autour : on le décale d'autant
export const OX = 48, OY = 40;
const D = { x: 0, y: 0 }; // décalage appliqué aux coordonnées écrites à la main
export const LARGEUR = L * TS, HAUTEUR = HT * TS;
export const T = { VIDE: 0, ROUTE: 1, TROTTOIR: 2, PAVES: 3, HERBE: 4, EAU: 5, RAIL: 6, SOL: 7, PARKING: 8, QUAI: 9, MUR: 10, BATI: 11, PASSAGE: 12, SABLE: 13, PORTE: 14 };
export const SOLIDE = new Uint8Array(16);
SOLIDE[T.VIDE] = SOLIDE[T.EAU] = SOLIDE[T.MUR] = SOLIDE[T.BATI] = 1;
// quartiers : style des toits, hauteurs, ambiance
export const Z = { RIVE: 1, VIEUX: 2, CENTRE: 3, EST: 4, GARE: 5, AFFAIRES: 6, SUD: 7, PARC: 8, INDUS: 9, CITE: 10 };

export const sol = new Uint8Array(L * HT);
export const pont = new Uint8Array(L * HT);
export const zone = new Uint8Array(L * HT);
export const chaussee = new Uint8Array(L * HT);   // nombre de chaussées qui passent sur la case (2 = carrefour)
export const batiments = [];
export const props = [];
export const lieux = {};
export const routes = [];
export const proprio = new Int16Array(L * HT).fill(-1); // index du bâtiment qui occupe la case

const R = hasard(0x70075);
const idx = (x, y) => y * L + x;
export const dans = (x, y) => x >= 0 && y >= 0 && x < L && y < HT;
export function tuile(x, y) { return dans(x, y) ? sol[idx(x, y)] : T.VIDE; }
export function solideCase(x, y) { return !dans(x, y) || SOLIDE[sol[idx(x, y)]] === 1; }
export function solidePx(px, py) { return solideCase(Math.floor(px / TS), Math.floor(py / TS)); }

function rect(x0, y0, x1, y1, t, seulSi) {
  x0 += D.x; x1 += D.x; y0 += D.y; y1 += D.y;
  for (let y = Math.max(0, y0); y <= Math.min(HT - 1, y1); y++)
    for (let x = Math.max(0, x0); x <= Math.min(L - 1, x1); x++) {
      if (seulSi !== undefined && sol[idx(x, y)] !== seulSi) continue;
      sol[idx(x, y)] = t;
    }
}
function zoneRect(x0, y0, x1, y1, z) {
  x0 += D.x; x1 += D.x; y0 += D.y; y1 += D.y;
  for (let y = Math.max(0, y0); y <= Math.min(HT - 1, y1); y++)
    for (let x = Math.max(0, x0); x <= Math.min(L - 1, x1); x++) zone[idx(x, y)] = z;
}
function disque(cx, cy, r0, r1, t) {
  cx += D.x; cy += D.y;
  for (let y = Math.floor(cy - r1 - 1); y <= Math.ceil(cy + r1); y++)
    for (let x = Math.floor(cx - r1 - 1); x <= Math.ceil(cx + r1); x++) {
      if (!dans(x, y)) continue;
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d >= r0 && d < r1 && !(t === T.TROTTOIR && sol[idx(x, y)] === T.ROUTE)) sol[idx(x, y)] = t;
    }
}

/* ---------- Les rues ----------
   h(y, x0, x1, larg, trot) : rue horizontale, chaussée sur les lignes y..y+larg-1, trottoirs de part et d'autre.
   v(x, y0, y1, larg, trot) : rue verticale, chaussée sur les colonnes x..x+larg-1.
   t : la circulation l'emprunte (deux sens). Les ruelles étroites restent aux piétons et aux fous du volant. */
function h(y, x0, x1, larg, trot, o = {}) { routes.push({ axe: 'h', c0: y + D.y, a0: Math.max(0, x0 + D.x), a1: Math.min(L - 1, x1 + D.x), larg, trot, ...o }); }
function v(x, y0, y1, larg, trot, o = {}) { routes.push({ axe: 'v', c0: x + D.x, a0: Math.max(0, y0 + D.y), a1: Math.min(HT - 1, y1 + D.y), larg, trot, ...o }); }
function peindreRues() {
  for (const r of routes) {
    for (let a = r.a0; a <= r.a1; a++)
      for (let k = 1; k <= r.trot; k++) {
        const p1 = r.c0 - k, p2 = r.c0 + r.larg - 1 + k;
        const cases = r.axe === 'h' ? [[a, p1], [a, p2]] : [[p1, a], [p2, a]];
        for (const [x, y] of cases) {
          if (!dans(x, y)) continue;
          const t = sol[idx(x, y)];
          if (t === T.ROUTE) continue;
          if (t === T.EAU) { pont[idx(x, y)] = 1; }
          sol[idx(x, y)] = T.TROTTOIR;
        }
      }
  }
  for (const r of routes) {
    for (let a = r.a0; a <= r.a1; a++)
      for (let k = 0; k < r.larg; k++) {
        const [x, y] = r.axe === 'h' ? [a, r.c0 + k] : [r.c0 + k, a];
        if (!dans(x, y)) continue;
        if (sol[idx(x, y)] === T.EAU || pont[idx(x, y)]) pont[idx(x, y)] = 1;
        if (r.terreplein && (k === r.larg / 2 - 1 || k === r.larg / 2)) { sol[idx(x, y)] = T.HERBE; continue; }
        sol[idx(x, y)] = T.ROUTE;
        chaussee[idx(x, y)]++;
      }
  }
}

/* ---------- Bâtiments ---------- */
const HAUTEURS = {
  [Z.RIVE]: [14, 22], [Z.VIEUX]: [16, 26], [Z.CENTRE]: [26, 38], [Z.EST]: [20, 32],
  [Z.GARE]: [20, 30], [Z.AFFAIRES]: [60, 150], [Z.SUD]: [16, 28], [Z.PARC]: [10, 14]
};
const TOITS = {
  [Z.RIVE]: ['tuile', 'tuile', 'ardoise'], [Z.VIEUX]: ['colombage', 'tuile', 'ardoise'], [Z.CENTRE]: ['zinc', 'zinc', 'ardoise'],
  [Z.EST]: ['ardoise', 'zinc'], [Z.GARE]: ['zinc', 'plat'], [Z.AFFAIRES]: ['verre', 'plat', 'verre'], [Z.SUD]: ['tuile', 'ardoise', 'plat'], [Z.PARC]: ['plat']
};
const LOTMAX = { [Z.AFFAIRES]: 14, [Z.CENTRE]: 9, [Z.VIEUX]: 6, [Z.EST]: 9, [Z.GARE]: 10, [Z.SUD]: 8, [Z.RIVE]: 7, [Z.PARC]: 6, [Z.INDUS]: 14, [Z.CITE]: 9 };
HAUTEURS[Z.INDUS] = [12, 20]; HAUTEURS[Z.CITE] = [46, 76];
TOITS[Z.INDUS] = ['zinc', 'plat', 'zinc']; TOITS[Z.CITE] = ['plat'];

function batiment(x, y, w, hh, o = {}) {
  x += D.x; y += D.y;
  const b = {
    id: batiments.length, x, y, w, h: hh,
    haut: o.haut || 24, toit: o.toit || 'ardoise', nom: o.nom || '', interieur: !!o.interieur,
    sol: o.sol || T.SOL, portes: o.portes || [], refuge: !!o.refuge, secret: !!o.secret,
    monument: o.monument || '', germe: graine(x, y, 15), zone: zone[idx(x, y)] || Z.CENTRE
  };
  for (let j = y; j < y + hh; j++)
    for (let i = x; i < x + w; i++) {
      if (!dans(i, j)) continue;
      proprio[idx(i, j)] = b.id;
      if (!b.interieur) sol[idx(i, j)] = T.BATI;
      else sol[idx(i, j)] = (i === x || j === y || i === x + w - 1 || j === y + hh - 1) ? T.MUR : b.sol;
    }
  for (const p of b.portes) rect(p[0], p[1], p[0] + (p[2] || 1) - 1, p[1] + (p[3] || 1) - 1, T.PORTE);
  b.portes = b.portes.map((p) => [p[0] + D.x, p[1] + D.y, p[2], p[3]]);
  batiments.push(b);
  return b;
}

// le reste de la ville : chaque case encore vide devient immeuble, découpé en lots
function remplir() {
  const pris = new Uint8Array(L * HT);
  for (let y = 0; y < HT; y++)
    for (let x = 0; x < L; x++) {
      if (sol[idx(x, y)] !== T.VIDE || pris[idx(x, y)]) continue;
      let w = 0;
      while (x + w < L && sol[idx(x + w, y)] === T.VIDE && !pris[idx(x + w, y)]) w++;
      let hh = 1;
      outer: while (y + hh < HT) {
        for (let i = 0; i < w; i++) if (sol[idx(x + i, y + hh)] !== T.VIDE || pris[idx(x + i, y + hh)]) break outer;
        hh++;
      }
      for (let j = 0; j < hh; j++) for (let i = 0; i < w; i++) pris[idx(x + i, y + j)] = 1;
      decouper(x, y, w, hh);
    }
}
function decouper(x, y, w, hh) {
  const z = zone[idx(x, y)] || Z.CENTRE, max = LOTMAX[z] || 8;
  if ((w > max || hh > max) && (w >= 4 || hh >= 4)) {
    if (w >= hh) { const c = Math.max(2, Math.min(w - 2, Math.round(w * R.entre(0.35, 0.65)))); decouper(x, y, c, hh); decouper(x + c, y, w - c, hh); }
    else { const c = Math.max(2, Math.min(hh - 2, Math.round(hh * R.entre(0.35, 0.65)))); decouper(x, y, w, c); decouper(x, y + c, w, hh - c); }
    return;
  }
  const [a, b] = HAUTEURS[z] || [18, 28];
  let haut = R.ent(a, b);
  if (w <= 1 || hh <= 1) haut = Math.min(haut, 10);
  if (z === Z.AFFAIRES && (w < 5 || hh < 5)) haut = R.ent(30, 50);
  // une partie des immeubles s'ouvre : bars, kebabs, halls, appartements... avec une porte sur le trottoir
  const sortes = SORTES_PAR_ZONE[z];
  if (sortes && w >= 5 && hh >= 4 && w <= 18 && hh <= 16 && R.si(z === Z.PARC ? 0 : 0.3)) {
    const porte = chercherPorte(x, y, w, hh);
    if (porte) {
      const sorte = R.choix(sortes);
      const b = batiment(x, y, w, hh, { haut, toit: R.choix(TOITS[z] || ['ardoise']), interieur: 1, portes: [porte], nom: NOM_SORTE[sorte] || '' });
      ouverts.push([b, sorte]);
      return;
    }
  }
  batiment(x, y, w, hh, { haut, toit: R.choix(TOITS[z] || ['ardoise']) });
}
const NOM_SORTE = { bar: 'Bar', kebab: 'Kebab', tabac: 'Tabac-presse', epicerie: 'Épicerie de nuit', laverie: 'Laverie', pharmacie: 'Pharmacie de garde', hotel: 'Hôtel', banque: 'Banque du Sablier', hall: 'Hall d\'immeuble', appart: 'Appartement', bureau: 'Bureaux', entrepot: 'Entrepôt' };
const ouverts = [];
// une porte au milieu d'un côté qui donne sur un trottoir ou une place
function chercherPorte(x, y, w, hh) {
  const ok = (t) => t === T.TROTTOIR || t === T.PAVES || t === T.QUAI;
  const cotes = [];
  const mx = x + Math.floor(w / 2) - 1, my = y + Math.floor(hh / 2) - 1;
  if (ok(tuile(mx, y + hh)) && ok(tuile(mx + 1, y + hh))) cotes.push([mx, y + hh - 1, 2, 1]);
  if (ok(tuile(mx, y - 1)) && ok(tuile(mx + 1, y - 1))) cotes.push([mx, y, 2, 1]);
  if (ok(tuile(x - 1, my)) && ok(tuile(x - 1, my + 1))) cotes.push([x, my, 1, 2]);
  if (ok(tuile(x + w, my)) && ok(tuile(x + w, my + 1))) cotes.push([x + w - 1, my, 1, 2]);
  return cotes.length ? R.choix(cotes) : null;
}

/* ---------- Décor ---------- */
// prop, propPx, lieu : coordonnées écrites à la main (décalées) ; propA : coordonnées déjà absolues
function prop(type, tx, ty, o = {}) { return propA(type, tx + D.x, ty + D.y, o); }
function propA(type, tx, ty, o = {}) {
  const p = { type, x: (tx + 0.5) * TS, y: (ty + 0.5) * TS, ...o };
  props.push(p);
  return p;
}
function propPx(type, x, y, o = {}) { const p = { type, x: x + D.x * TS, y: y + D.y * TS, ...o }; if (o.x2 != null) { p.x2 = o.x2 + D.x * TS; p.y2 = o.y2 + D.y * TS; } props.push(p); return p; }
function lieu(nom, tx, ty) { lieux[nom] = { x: (tx + 0.5 + D.x) * TS, y: (ty + 0.5 + D.y) * TS }; }

/* ---------- Construction ---------- */
function construire() {
  D.x = OX; D.y = OY;
  // quartiers (le centre)
  zoneRect(-48, -40, 303, 9, Z.RIVE);
  zoneRect(-48, 10, -1, 231, Z.SUD); zoneRect(-48, 118, -1, 200, Z.INDUS);
  zoneRect(256, 10, 303, 200, Z.INDUS);
  zoneRect(-48, 192, 303, 231, Z.CITE);
  zoneRect(0, 0, 255, 9, Z.RIVE);
  zoneRect(0, 36, 120, 111, Z.VIEUX);
  zoneRect(121, 36, 160, 111, Z.CENTRE);
  zoneRect(161, 36, 255, 111, Z.EST);
  zoneRect(0, 112, 255, 191, Z.SUD);
  zoneRect(134, 124, 255, 154, Z.GARE);
  zoneRect(134, 155, 255, 191, Z.AFFAIRES);
  zoneRect(100, 88, 160, 111, Z.CENTRE);

  // la Loire, ses îles, ses quais
  rect(-48, 10, 303, 27, T.EAU);
  // le Cher, au sud : la ville s'arrête là, ou presque
  rect(-48, 202, 303, 211, T.EAU); rect(-48, 201, 303, 201, T.QUAI); rect(-48, 212, 303, 213, T.QUAI);
  rect(60, 205, 96, 208, T.SABLE);
  rect(72, 15, 112, 21, T.HERBE); rect(74, 14, 108, 14, T.SABLE); rect(76, 22, 110, 22, T.SABLE);
  rect(166, 13, 196, 16, T.SABLE); rect(20, 23, 34, 24, T.SABLE);
  rect(-48, 9, 303, 9, T.QUAI);
  rect(-48, 28, 303, 30, T.QUAI);
  zoneRect(72, 14, 112, 22, Z.PARC);

  // rives et grands axes (circulation)
  h(4, -48, 303, 4, 1, { t: 1, nom: 'quai Paul-Bert' });
  h(32, -48, 303, 4, 1, { t: 1, nom: "quai d'Orléans" });
  v(41, -40, 5, 4, 1, { t: 1, nom: 'rue de la Croix-Montoire' });
  v(41, 4, 35, 4, 1, { t: 1, nom: 'pont Napoléon' });
  v(123, -40, 5, 10, 2, { t: 1, tram: 1, nom: 'avenue de la Tranchée' });
  v(123, 4, 35, 10, 2, { t: 1, tram: 1, nom: 'pont Wilson' });
  v(123, 32, 104, 10, 2, { t: 1, tram: 1, nom: 'rue Nationale' });
  v(41, 32, 231, 4, 1, { t: 1, nom: 'rue Victor-Hugo' });
  h(113, -48, 114, 10, 2, { t: 1, terreplein: 1, nom: 'boulevard Béranger' });
  h(113, 142, 303, 10, 2, { t: 1, terreplein: 1, nom: 'boulevard Heurteloup' });
  v(123, 132, 231, 10, 2, { t: 1, nom: 'avenue de Grammont' });
  v(190, 32, 122, 4, 1, { t: 1, nom: 'rue Bernard-Palissy' });
  v(176, 113, 231, 4, 1, { t: 1, nom: 'rue du Rapport-Annuel' });
  h(156, 125, 303, 8, 2, { t: 1, nom: 'avenue de la Cote' });
  v(214, 156, 199, 4, 1, { t: 1, nom: 'rue des Actionnaires' });
  h(140, -48, 130, 4, 1, { t: 1, nom: 'rue Giraudeau' });
  h(172, -48, 130, 4, 1, { t: 1, nom: 'boulevard Thiers' });
  // la ville autour : Saint-Symphorien au nord, l'ouest, l'est des voies ferrées, les rives du Cher
  h(-30, -48, 303, 4, 1, { t: 1, nom: 'avenue Maginot' });
  h(-14, -48, 303, 4, 1, { t: 1, nom: 'boulevard Preuilly' });
  v(200, -40, 7, 4, 1, { t: 1, nom: 'rue du Pont-Volant' });
  v(-30, -40, 231, 4, 1, { t: 1, nom: 'boulevard Tonnellé' });
  v(272, -40, 231, 4, 1, { t: 1, nom: 'avenue de la République' });
  h(196, -48, 303, 4, 1, { t: 1, nom: 'quai du Cher' });
  h(215, -48, 303, 4, 1, { t: 1, nom: 'avenue des Rives-du-Cher' });
  v(80, -40, 3, 3, 1, { nom: 'rue Losserand' }); v(160, -40, 3, 3, 1, { nom: 'rue de la Pierre' }); v(240, -40, 3, 3, 1, { nom: 'rue Saint-Gatien' });
  h(64, -48, -1, 3, 1, { nom: 'rue des Tanneries' }); h(92, -48, -1, 3, 1, { nom: 'rue du Rempart' }); h(186, -48, 40, 3, 1, { nom: 'rue des Ferrailleurs' });
  h(60, 256, 303, 3, 1, { nom: 'rue des Docks' }); h(92, 256, 303, 3, 1, { nom: 'rue du Triage' }); h(176, 230, 303, 3, 1, { nom: 'rue des Wagons' });
  v(100, 219, 231, 3, 1, { nom: 'allée Gargantua' }); v(160, 219, 231, 3, 1, { nom: 'allée Pantagruel' }); v(230, 219, 231, 3, 1, { nom: 'allée Panurge' });
  h(80, 125, 193, 4, 1, { t: 1, nom: 'rue de la Scellerie' });
  // ruelles
  h(57, 46, 122, 3, 1, { nom: 'rue du Commerce' });
  h(57, 135, 189, 3, 1, { nom: 'rue Colbert' });
  h(84, 46, 122, 3, 1, { nom: 'rue des Halles' });
  h(53, 6, 40, 3, 1, { nom: "impasse de l'Article-15" });
  v(56, 61, 83, 3, 1, { nom: 'rue Georges-Courteline' });
  v(104, 36, 56, 3, 1, { nom: 'rue du Change' });
  v(101, 87, 112, 3, 1, { nom: 'rue de la Grandière' });
  v(88, 124, 191, 3, 1, { nom: 'rue des Prébendes' });
  v(150, 60, 79, 3, 1, { nom: 'rue Lavoisier' });
  v(225, 36, 112, 3, 1, { nom: 'rue de la Fuye' });
  v(240, 164, 191, 3, 1, { nom: 'impasse du Bilan' });
  h(104, 194, 255, 3, 1, { nom: 'rue Blaise-Pascal' });
  { const d = { ...D }; D.x = 0; D.y = 0; peindreRues(); D.x = d.x; D.y = d.y; }

  // place Jean-Jaurès : rond-point, esplanade, fontaine
  const CX = 128, CY = 118;
  disque(CX, CY, 13.5, 15.6, T.TROTTOIR);
  disque(CX, CY, 8, 13.5, T.ROUTE);
  disque(CX, CY, 0, 8, T.PAVES);
  disque(CX, CY, 0, 2.6, T.EAU);
  for (let y = CY - 16; y <= CY + 16; y++)
    for (let x = CX - 16; x <= CX + 16; x++) {
      const d = Math.hypot(x + 0.5 - CX, y + 0.5 - CY);
      if (d >= 8 && d < 13.5) chaussee[idx(x + D.x, y + D.y)] = 2;
      zone[idx(x + D.x, y + D.y)] = Z.CENTRE;
    }
  lieu('jeanJaures', CX - 6, CY);

  // place Plumereau et passages du Vieux Tours
  rect(66, 63, 86, 75, T.PAVES); rect(74, 61, 76, 62, T.PAVES); rect(66, 76, 68, 83, T.PAVES);
  rect(87, 68, 99, 69, T.PAVES);
  lieu('plumereau', 76, 69);
  // place de la cathédrale, parvis, gare
  rect(156, 46, 163, 55, T.PAVES);
  rect(184, 125, 189, 130, T.PAVES); rect(194, 125, 233, 129, T.PAVES);
  // parcs
  rect(52, 146, 84, 168, T.HERBE); rect(62, 152, 70, 158, T.EAU); rect(52, 156, 84, 157, T.PAVES); rect(67, 146, 68, 168, T.PAVES);
  zoneRect(52, 146, 84, 168, Z.PARC);
  rect(0, 146, 37, 168, T.HERBE); rect(6, 150, 12, 154, T.EAU); zoneRect(0, 146, 37, 168, Z.PARC);
  rect(164, 61, 186, 69, T.HERBE); zoneRect(164, 61, 186, 69, Z.PARC);
  rect(181, 166, 212, 191, T.PAVES); // esplanade du Dividende
  // voies ferrées
  rect(192, 143, 303, 152, T.RAIL);
  // la passerelle Saint-Symphorien (piétons seulement)
  rect(196, 9, 197, 30, T.PAVES); for (let y = 10; y <= 27; y++) pont[idx(196 + D.x, y + D.y)] = pont[idx(197 + D.x, y + D.y)] = 1;

  // ---- lieux qui comptent ----
  // le QG de DBV : le Garage 15
  batiment(20, 40, 17, 12, { interieur: 1, haut: 18, toit: 'zinc', nom: 'Garage 15', refuge: 1, portes: [[26, 51, 3, 1], [20, 45, 1, 1]] });
  // le tunnel secret du QG jusqu'au quai
  batiment(11, 43, 9, 4, { interieur: 1, sol: T.PASSAGE, haut: 16, toit: 'tuile', secret: 1, portes: [[19, 45, 1, 1], [12, 43, 1, 1]] });
  batiment(11, 37, 4, 7, { interieur: 1, sol: T.PASSAGE, haut: 16, toit: 'tuile', secret: 1, portes: [[12, 37, 2, 1], [12, 43, 2, 1]] });
  lieu('qg', 28, 46); lieu('qgPorte', 27, 54); lieu('qgVoiture', 27, 49);
  // la clinique où l'on se réveille
  batiment(6, 57, 13, 10, { haut: 30, toit: 'plat', nom: 'Clinique du Rebond' });
  lieu('clinique', 12, 56);
  // les Halles (intérieur) et leur parking
  rect(46, 86, 46, 112, T.TROTTOIR);
  batiment(47, 88, 17, 13, { interieur: 1, haut: 20, toit: 'verriere', nom: 'Les Halles', portes: [[53, 88, 3, 1], [47, 93, 1, 2]] });
  batiment(47, 101, 16, 10, { interieur: 1, sol: T.PARKING, haut: 6, toit: 'dalle', nom: 'Parking des Halles', refuge: 1, portes: [[47, 104, 1, 3], [55, 110, 3, 1]] });
  lieu('halles', 55, 94); lieu('parkingHalles', 55, 105);
  // Saint-Martin, Charlemagne
  batiment(86, 89, 13, 10, { haut: 44, toit: 'monument', monument: 'basilique', nom: 'Basilique Saint-Martin' });
  batiment(87, 78, 4, 4, { haut: 60, toit: 'monument', monument: 'tour', nom: 'Tour Charlemagne' });
  // passage secret du Vieux Tours : une porte cochère qui traverse l'îlot
  batiment(93, 61, 5, 7, { interieur: 1, sol: T.PASSAGE, haut: 22, toit: 'colombage', secret: 1, portes: [[95, 61, 1, 1], [95, 67, 1, 1]] });
  // laverie offshore (ouest)
  batiment(70, 101, 11, 10, { interieur: 1, haut: 14, toit: 'plat', nom: 'Laverie Offshore', portes: [[74, 110, 3, 1]] });
  lieu('laverieOuest', 75, 106);
  // Hôtel de Ville, Palais de justice
  batiment(108, 92, 13, 9, { haut: 40, toit: 'monument', monument: 'hotelDeVille', nom: 'Hôtel de Ville' });
  batiment(135, 92, 15, 9, { haut: 36, toit: 'monument', monument: 'palais', nom: 'Palais de justice' });
  lieu('palais', 134, 96);
  // château, cathédrale, musée (et son cèdre)
  batiment(146, 37, 10, 8, { haut: 34, toit: 'monument', monument: 'chateau', nom: 'Château de Tours' });
  batiment(164, 40, 20, 14, { haut: 56, toit: 'monument', monument: 'cathedrale', nom: 'Cathédrale Saint-Gatien' });
  batiment(164, 70, 23, 7, { haut: 28, toit: 'ardoise', nom: 'Musée des Beaux-Arts' });
  lieu('cathedrale', 160, 50); lieu('musee', 175, 65);
  // la gare et son parking
  batiment(196, 130, 36, 12, { interieur: 1, haut: 30, toit: 'verriere', nom: 'Gare de Tours', portes: [[204, 130, 3, 1], [214, 130, 3, 1], [224, 130, 3, 1]] });
  batiment(234, 125, 20, 15, { interieur: 1, sol: T.PARKING, haut: 22, toit: 'dalle', nom: 'Parking Gare', refuge: 1, portes: [[239, 125, 3, 1]] });
  lieu('gare', 214, 135); lieu('parvis', 212, 127); lieu('parkingGare', 244, 133);
  // laverie offshore (est)
  batiment(150, 125, 11, 9, { interieur: 1, haut: 14, toit: 'plat', nom: 'Laverie Offshore', portes: [[154, 125, 3, 1]] });
  lieu('laverieEst', 155, 129);
  // la Tour Indice, siège du Président
  batiment(220, 166, 19, 20, { interieur: 1, haut: 170, toit: 'verre', nom: 'Tour Indice', portes: [[227, 166, 4, 1]] });
  lieu('tourIndice', 229, 172); lieu('esplanade', 196, 176);
  // la planque du Fantôme, dans les caves de la rive nord
  batiment(150, 0, 12, 3, { interieur: 1, sol: T.PASSAGE, haut: 14, toit: 'tuile', secret: 1, portes: [[155, 2, 1, 1]] });
  lieu('caveFantome', 155, 1);
  // l'entrepôt de la rive nord, la salle du conseil (affaires)
  batiment(60, 0, 14, 3, { interieur: 1, haut: 16, toit: 'zinc', nom: 'Entrepôt Bertin' , portes: [[66, 2, 2, 1]] });
  lieu('entrepot', 66, 1);
  batiment(138, 166, 16, 14, { interieur: 1, haut: 90, toit: 'verre', nom: 'Siège Hors-Normes', portes: [[144, 166, 3, 1]] });
  lieu('siege', 145, 172);
  // les squats
  batiment(229, 40, 12, 10, { interieur: 1, haut: 16, toit: 'tuile', nom: 'Le Squat', portes: [[229, 44, 1, 2]] });
  lieu('squat', 234, 45);
  // chez Ivanka, aux Prébendes
  batiment(92, 145, 8, 6, { interieur: 1, haut: 26, toit: 'ardoise', nom: 'Chez Ivanka', refuge: 1, portes: [[92, 147, 1, 2]] });
  lieu('appartIvanka', 95, 147); lieu('appartPorte', 90, 147);
  // la casse à Dédé, à l'ouest : on y revend ce qu'on a volé
  batiment(-46, 150, 15, 14, { interieur: 1, sol: T.PARKING, haut: 10, toit: 'zinc', nom: 'Casse à Dédé', portes: [[-32, 154, 1, 4]] });
  lieu('casse', -39, 156);
  // la cité Rabelais, de l'autre côté du Cher
  rect(184, 222, 222, 229, T.PAVES); rect(30, 222, 70, 228, T.HERBE); zoneRect(30, 222, 70, 228, Z.PARC);
  lieu('cite', 200, 225);
  // le terrain vague sous le périphérique, où personne ne pose de questions
  rect(-46, 40, -33, 56, T.SABLE); lieu('terrainVague', -40, 48);

  D.x = 0; D.y = 0;
  remplir();
  decor();
  reseau();
  lieuxDeRue();
  amenager();
  rueReelle();
  ouvrirPassages();
}

/* ---------- Des passages là où le remplissage avait tout fermé ----------
   Le remplissage de la ville avait entouré deux endroits de barres d'immeubles sans une seule ouverture :
   la place de la cité Rabelais (la tour 4, la file de la banque alimentaire, plusieurs missions) et le terrain
   vague sous le périphérique (une mission du chapitre IV). On retire quelques barres : au nord de la cité, face
   à la tour 4 (assez large pour une voiture), à l'ouest de la cité, et à l'est du terrain vague, sur la rue.
   Fait tout à la fin, pour ne rien changer au tirage du reste de la ville. */
function ouvrirPassages() {
  const passages = [[199, 220, 6, 2], [181, 222, 3, 5], [-32, 48, 1, 6]].map(([x, y, w, h]) => [x + OX, y + OY, w, h]);
  for (const [zx, zy, zw, zh] of passages) {
    for (const b of batiments) {
      if (b.interieur || b.nom || !b.w) continue;
      if (b.x >= zx + zw || b.x + b.w <= zx || b.y >= zy + zh || b.y + b.h <= zy) continue;
      for (let j = b.y; j < b.y + b.h; j++) for (let i = b.x; i < b.x + b.w; i++) if (dans(i, j)) { sol[idx(i, j)] = T.PAVES; proprio[idx(i, j)] = -1; }
      // ce qui était accroché à ses murs tombe avec lui
      for (let k = props.length - 1; k >= 0; k--) {
        const q = props[k];
        if (q.type !== 'affiche' && q.type !== 'enseigne') continue;
        const tx = Math.floor(q.x / TS), ty = Math.floor(q.y / TS);
        if (tx >= b.x - 1 && tx <= b.x + b.w && ty >= b.y - 1 && ty <= b.y + b.h) props.splice(k, 1);
      }
      b.w = 0; b.h = 0; b.retire = true;
    }
  }
  // la place de la cité n'avait aucune lumière, puisque personne ne pouvait y entrer : quatre réverbères,
  // dont un qui clignote (c'est la cité)
  for (const [x, y] of [[188, 223], [202, 222], [214, 223], [200, 228]]) if (tuile(x + OX, y + OY) === T.PAVES) propA('lampadaire', x + OX, y + OY, { solide: 1, r: 2, place: 1 });
}

/* ---------- Les intérieurs : meubles, entrées éclairées ---------- */
const SPECIAUX = { 'Garage 15': 'garage', 'Les Halles': 'halles', 'Gare de Tours': 'gare', 'Le Squat': 'squat', 'Chez Ivanka': 'ivanka', 'Tour Indice': 'tour', 'Siège Hors-Normes': 'siege', 'Casse à Dédé': 'casse', 'Entrepôt Bertin': 'entrepot' };
function amenager() {
  const outils = { TS, R, ajouter: (p) => props.push(p) };
  for (const b of batiments) if (b.interieur && SPECIAUX[b.nom]) meubler(b, SPECIAUX[b.nom], outils);
  convertir(ouverts, lieux, TS);
  for (const [b, sorte] of ouverts) meubler(b, sorte, outils);
  // devant chaque porte ouverte au public : un seuil éclairé, et l'enseigne quand il y en a une
  for (const b of batiments) {
    if (!b.interieur || b.secret) continue;
    for (const p of b.portes) {
      const vertical = p[2] === 1 && (p[3] || 1) > 1;
      let ox = p[0], oy = p[1], ax = 0, ay = 0;
      if (p[1] === b.y) { oy = p[1] - 1; ay = -1; } else if (p[1] === b.y + b.h - 1) { oy = p[1] + 1; ay = 1; } else if (p[0] === b.x) { ox = p[0] - 1; ax = -1; } else { ox = p[0] + 1; ax = 1; }
      const cx = (ox + (vertical ? 0.5 : (p[2] || 1) / 2)) * TS, cy = (oy + (vertical ? (p[3] || 1) / 2 : 0.5)) * TS;
      props.push({ type: 'entree', x: cx, y: cy, axe: [ax, ay], b: b.id });
      const texte = ENSEIGNE_DE[b.sorte] || (b.nom && b.nom.length <= 12 && !/Parking|Garage|Chez/.test(b.nom) ? b.nom.toUpperCase() : '');
      if (texte) props.push({ type: 'enseigne', b: b.id, texte, vert: b.sorte === 'pharmacie' || b.sorte === 'kebab' || b.sorte === 'epicerie' || R.si(0.3), axe: ay ? 'h' : 'v', cote: ay || ax, x: cx, y: cy, clignote: R.si(0.12) });
    }
  }
}

/* ---------- La rue telle qu'elle est ---------- */
function rueReelle() {
  const ok = (x, y, ...t) => t.includes(tuile(x, y));
  // une grille d'occupation : une case qui a déjà un objet (ou un voisin qui en a un) reste libre de tout le reste
  const pris = new Uint8Array(L * HT);
  for (const p of props) { const tx = Math.floor(p.x / TS), ty = Math.floor(p.y / TS); if (dans(tx, ty)) pris[idx(tx, ty)] = 1; }
  const libre = (px, py, d) => {
    const tx = Math.floor(px / TS), ty = Math.floor(py / TS), r = Math.ceil(d / TS);
    for (let y = ty - r + 1; y < ty + r; y++) for (let x = tx - r + 1; x < tx + r; x++) if (dans(x, y) && pris[idx(x, y)]) return false;
    pris[idx(tx, ty)] = 1;
    return true;
  };
  // campements sous les ponts et le long des quais
  const camps = [[108, 121, 28, 30], [135, 146, 28, 30], [30, 39, 28, 30], [46, 52, 28, 30], [112, 121, 212, 213], [134, 142, 212, 213], [180, 195, 28, 30]];
  for (const [a, b, c, d] of camps) {
    for (let i = 0; i < 4; i++) {
      const tx = R.ent(a, b) + OX, ty = R.ent(c, d) + OY;
      if (!ok(tx, ty, T.QUAI)) continue;
      const px = (tx + 0.5) * TS, py = (ty + 0.5) * TS;
      if (!libre(px, py, 14)) continue;
      props.push({ type: 'tente', x: px, y: py, ang: R.entre(-0.3, 0.3), couleur: R.choix(['#4a4d52', '#3a4a3e', '#5c5a52', '#2b2d31', '#6b6862']), lampe: R.si(0.5), solide: 1, r: 6, camp: 1 });
    }
    const tx = Math.round((a + b) / 2) + OX, ty = c + OY;
    if (ok(tx, ty, T.QUAI)) { props.push({ type: 'brasero', x: (tx + 0.5) * TS, y: (ty + 0.5) * TS, solide: 1, r: 3, camp: 1 }); props.push({ type: 'caddie', x: (tx + 1.5) * TS, y: (ty + 0.5) * TS, solide: 1, r: 4 }); }
  }
  // sacs-poubelle, encombrants, épaves, abribus
  for (let i = 0; i < 9000; i++) {
    const tx = R.ent(2, L - 3), ty = R.ent(2, HT - 3);
    if (!ok(tx, ty, T.TROTTOIR)) continue;
    const contreMur = [[0, -1], [0, 1], [-1, 0], [1, 0]].some(([dx, dy]) => tuile(tx + dx, ty + dy) === T.BATI || tuile(tx + dx, ty + dy) === T.MUR);
    if (!contreMur) continue;
    const px = (tx + 0.5) * TS, py = (ty + 0.5) * TS;
    if (!libre(px, py, 32)) continue;
    const z = zone[idx(tx, ty)];
    const r = R();
    if (r < 0.62) props.push({ type: 'sacs', x: px, y: py, forme: Array.from({ length: R.ent(2, 5) }, () => [R.ent(-4, 4), R.ent(-3, 3), R.ent(2, 3)]), solide: 1, r: 3 });
    else if (r < 0.8) props.push({ type: 'encombrant', x: px, y: py, quoi: R.choix(['matelas', 'matelas', 'frigo', 'carton']), solide: 1, r: 4 });
    else if (r < 0.88 && (z === Z.CITE || z === Z.INDUS || z === Z.GARE)) props.push({ type: 'epaveRue', x: px, y: py, ang: R.entre(-0.4, 0.4) + (R.si(0.5) ? Math.PI / 2 : 0), solide: 1, r: 8 });
    else if (r < 0.95) props.push({ type: 'caddie', x: px, y: py, solide: 1, r: 4 });
  }
  for (const r of routes) {
    if (!r.t) continue;
    for (let a = r.a0 + 12; a < r.a1 - 6; a += 38) {
      const p = r.c0 - 1;
      const [tx, ty] = r.axe === 'h' ? [a, p] : [p, a];
      if (!ok(tx, ty, T.TROTTOIR)) continue;
      const px = (tx + 0.5) * TS, py = (ty + 0.5) * TS;
      if (libre(px, py, 20)) props.push({ type: 'abribus', x: px, y: py, solide: 1, r: 5, arret: 1 });
    }
  }
  // la file d'attente de la banque alimentaire, cité Rabelais
  const fx = (190 + OX) * TS, fy = (223 + OY) * TS;
  props.push({ type: 'file', x: fx, y: fy, n: 9, ecart: 9 });
  props.push({ type: 'enseigne', texte: 'RESTO DERNIERE CHANCE', vert: false, axe: 'h', cote: -1, x: fx + 50, y: fy - 4 });
}

/* ---------- Le décor : lampadaires, arbres, bornes, feux, enseignes ---------- */
const ENSEIGNES = ['BAR', 'TABAC', 'HOTEL', 'KEBAB', 'CASH', 'OUVERT', 'PMU', '5 ETOILES', 'DBV', 'SOLDES', 'RACHAT', 'CREDIT 0%', 'BAR', 'PHARMA', 'LAVERIE', 'PRET 24H', 'RACHAT OR', 'TATOUAGE'];
function decor() {
  // lampadaires le long des trottoirs
  for (const r of routes) {
    const pas = r.t ? 7 : 6;
    for (let a = r.a0 + 2; a <= r.a1 - 1; a += pas) {
      for (const cote of [-1, 1]) {
        if (!r.t && cote === 1 && (a / pas) % 2 < 1) continue;
        const p = cote === -1 ? r.c0 - 1 : r.c0 + r.larg;
        const [x, y] = r.axe === 'h' ? [a, p] : [p, a];
        if (tuile(x, y) !== T.TROTTOIR || pont[idx(x, y)] && R.si(0.5)) continue;
        const o = { solide: 1, r: 2, cote, axe: r.axe };
        if (r.axe === 'h') propA('lampadaire', x, y, { ...o, dy: cote * 5 });
        else propA('lampadaire', x, y, { ...o, dx: cote * 5 });
      }
    }
    // terre-plein planté
    if (r.terreplein) for (let a = r.a0 + 1; a <= r.a1; a += 3) {
      const c = r.c0 + r.larg / 2 - 1;
      const [x, y] = r.axe === 'h' ? [a, c] : [c, a];
      if (tuile(x, y) === T.HERBE) propA('arbre', x, y, { solide: 1, r: 4, taille: R.ent(9, 12), dx: r.axe === 'h' ? 0 : 8, dy: r.axe === 'h' ? 8 : 0 });
    }
  }
  // quais plantés
  for (const yq of [29 + OY, 212 + OY]) for (let x = 2; x < L; x += 4) if (tuile(x, yq) === T.QUAI) propA('arbre', x, yq, { solide: 1, r: 4, taille: R.ent(10, 13) });
  for (const yq of [28 + OY, 201 + OY, 213 + OY]) for (let x = 4; x < L; x += 9) if (tuile(x, yq) === T.QUAI) propA('lampadaire', x, yq, { solide: 1, r: 2, quai: 1 });
  // parcs : arbres au hasard, jamais sur les allées
  for (let y = 0; y < HT; y++)
    for (let x = 0; x < L; x++) {
      if (tuile(x, y) !== T.HERBE || zone[idx(x, y)] !== Z.PARC) continue;
      if (R.si(0.11)) propA('arbre', x, y, { solide: 1, r: 4, taille: R.ent(9, 15), dx: R.ent(-4, 4), dy: R.ent(-4, 4) });
    }
  D.x = OX; D.y = OY; // à partir d'ici : coordonnées écrites à la main
  // le cèdre du musée
  prop('arbre', 175, 65, { solide: 1, r: 14, taille: 34, cedre: 1 });
  // Plumereau : bornes, bancs, lumière de terrasse
  for (let x = 66; x <= 86; x += 4) { prop('borne', x, 63, { solide: 1, r: 1.5 }); prop('borne', x, 75, { solide: 1, r: 1.5 }); }
  for (let i = 0; i < 6; i++) prop('terrasse', R.ent(68, 84), R.ent(65, 73), { solide: 1, r: 3 });
  prop('lampadaire', 70, 66, { solide: 1, r: 2, place: 1 }); prop('lampadaire', 82, 72, { solide: 1, r: 2, place: 1 });
  prop('lampadaire', 76, 69, { solide: 1, r: 2, place: 1 });
  for (const [x1, y1, x2, y2] of [[66, 64, 86, 66], [66, 70, 86, 68], [66, 74, 86, 72], [70, 63, 72, 75], [80, 63, 82, 75]]) propPx('guirlande', x1 * TS, y1 * TS, { x2: x2 * TS, y2: y2 * TS, n: 18 });
  for (const [x, y] of [[70, 65], [82, 65], [70, 73], [82, 73], [76, 64], [76, 74]]) prop('terrasseLum', x, y);
  // passerelle : bornes aux deux bouts (les voitures ne passent pas)
  for (const y of [8, 31]) { propPx('borne', 196 * TS + 4, y * TS + 8, { solide: 1, r: 2 }); propPx('borne', 197 * TS + 12, y * TS + 8, { solide: 1, r: 2 }); propPx('borne', 197 * TS, y * TS + 8, { solide: 1, r: 2 }); }
  // parvis de la gare, esplanade du Dividende
  for (let x = 196; x <= 232; x += 6) prop('lampadaire', x, 127, { solide: 1, r: 2, place: 1 });
  for (let x = 184; x <= 208; x += 6) for (let y = 168; y <= 188; y += 7) prop('lampadaire', x, y, { solide: 1, r: 2, place: 1 });
  prop('taureau', 196, 178, { solide: 1, r: 12 });
  prop('ticker', 196, 167, { largeur: 22 });
  // rond-point : lampadaires en couronne
  for (let k = 0; k < 12; k++) {
    const a = k / 12 * Math.PI * 2;
    propPx('lampadaire', 128 * TS + Math.cos(a) * 7 * TS, 118 * TS + Math.sin(a) * 7 * TS, { solide: 1, r: 2, place: 1 });
  }
  D.x = 0; D.y = 0;
  // enseignes lumineuses : sur les trottoirs le long des façades des rues commerçantes
  const rues = routes.filter((r) => ['rue Nationale', 'rue du Commerce', 'rue Colbert', 'boulevard Heurteloup', 'rue des Halles', 'boulevard Béranger', 'rue de la Scellerie', 'avenue de Grammont'].includes(r.nom));
  for (const r of rues) {
    for (let a = r.a0 + 3; a <= r.a1 - 2; a += R.ent(5, 9)) {
      for (const cote of [-1, 1]) {
        if (R.si(0.45)) continue;
        const p = cote === -1 ? r.c0 - r.trot : r.c0 + r.larg + r.trot - 1;
        const q = cote === -1 ? p - 1 : p + 1; // la façade
        const [x, y] = r.axe === 'h' ? [a, p] : [p, a];
        const [fx, fy] = r.axe === 'h' ? [a, q] : [q, a];
        if (tuile(x, y) !== T.TROTTOIR || tuile(fx, fy) !== T.BATI) continue;
        propA('enseigne', x, y, { texte: R.choix(ENSEIGNES), vert: R.si(0.5), axe: r.axe, cote, clignote: R.si(0.18) });
      }
    }
  }
  // poubelles, cabines, affiches
  for (let i = 0; i < 140; i++) {
    const x = R.ent(1, L - 2), y = R.ent(1, HT - 2);
    if (tuile(x, y) === T.TROTTOIR && !props.some((p) => Math.abs(p.x - (x + 0.5) * TS) < 20 && Math.abs(p.y - (y + 0.5) * TS) < 20)) propA('poubelle', x, y, { solide: 1, r: 2.5 });
  }
}

/* ---------- Le réseau routier de la circulation ----------
   Un nœud à chaque bout de rue et à chaque croisement entre deux rues à circulation.
   Chaque tronçon donne deux arêtes (une par sens) ; on roule à droite. Le rond-point est un anneau à sens unique. */
export const noeuds = [];
export const aretes = [];
function noeud(x, y, o = {}) {
  for (const n of noeuds) if (Math.abs(n.x - x) < 1 && Math.abs(n.y - y) < 1) { Object.assign(n, o); return n; }
  const n = { id: noeuds.length, x, y, sorties: [], entrees: [], feu: null, ...o };
  noeuds.push(n);
  return n;
}
function arete(a, b, o = {}) {
  const e = { id: aretes.length, a, b, longueur: Math.hypot(b.x - a.x, b.y - a.y), ...o };
  aretes.push(e); a.sorties.push(e); b.entrees.push(e);
  return e;
}
function reseau() {
  const CX = (128 + OX) * TS, CY = (118 + OY) * TS, RAYON = 10.8 * TS;
  const circu = routes.filter((r) => r.t);
  const centre = (r) => (r.c0 + r.larg / 2) * TS;
  for (const r of circu) {
    const c = centre(r);
    let pts = [];
    const bout = (a) => (r.axe === 'h' ? [a, c] : [c, a]);
    let d0 = r.a0 * TS, d1 = (r.a1 + 1) * TS;
    // les rues qui butent sur le rond-point s'arrêtent sur l'anneau
    const ecart = (a) => { const [x, y] = bout(a); return Math.hypot(x - CX, y - CY); };
    for (const sens of [0, 1]) {
      let a = sens ? d1 : d0;
      if (ecart(a) < 17 * TS) {
        const versCentre = (r.axe === 'h' ? CX : CY) > a ? 2 : -2;
        for (let n = 0; n < 300 && ecart(a) > RAYON; n++) a += versCentre;
        if (sens) d1 = a; else d0 = a;
      }
    }
    pts.push(d0, d1);
    for (const o of circu) {
      if (o === r || o.axe === r.axe) continue;
      const oc = centre(o);
      if (oc < d0 - 1 || oc > d1 + 1) continue;
      if (c < o.a0 * TS - 1 || c > (o.a1 + 1) * TS + 1) continue;
      pts.push(oc);
    }
    pts = [...new Set(pts.map((p) => Math.round(p)))].sort((p, q) => p - q);
    // un bout de rue qui dépasse à peine d'un carrefour n'est pas une impasse : on l'absorbe
    if (pts.length > 2 && pts[1] - pts[0] < 6 * TS) pts.shift();
    if (pts.length > 2 && pts[pts.length - 1] - pts[pts.length - 2] < 6 * TS) pts.pop();
    // les bords de carte ne sont pas des impasses : on y fait demi-tour au ralenti
    const ns = pts.map((a) => { const [x, y] = bout(a); return noeud(x, y); });
    const vit = r.larg >= 8 ? 130 : 95;
    // décalage vers la droite : le milieu de la moitié de chaussée de chaque sens
    const decal = r.terreplein ? 3 * TS : r.larg >= 8 ? (r.larg / 4) * TS : TS;
    for (let i = 0; i < ns.length - 1; i++) {
      arete(ns[i], ns[i + 1], { route: r, decal, vit });
      arete(ns[i + 1], ns[i], { route: r, decal, vit });
    }
  }
  for (const n of noeuds) n.bord = n.x <= TS || n.y <= TS || n.x >= (L - 1) * TS || n.y >= (HT - 1) * TS;
  // l'anneau : on y entre et on en sort par les nœuds posés sur le cercle, sens antihoraire vu du ciel
  const surAnneau = noeuds.filter((n) => Math.abs(Math.hypot(n.x - CX, n.y - CY) - RAYON) < TS * 1.5);
  const anneau = [...surAnneau];
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const x = CX + Math.cos(a) * RAYON, y = CY + Math.sin(a) * RAYON;
    if (!anneau.some((n) => Math.hypot(n.x - x, n.y - y) < TS * 3)) anneau.push(noeud(x, y, { anneau: 1 }));
  }
  anneau.forEach((n) => { n.angle = Math.atan2(n.y - CY, n.x - CX); n.rond = 1; });
  anneau.sort((p, q) => q.angle - p.angle);
  for (let i = 0; i < anneau.length; i++) arete(anneau[i], anneau[(i + 1) % anneau.length], { anneau: 1, decal: 0, vit: 80 });
  // feux tricolores (ici : os pour s'arrêter, vert pour passer) aux grands carrefours
  for (const n of noeuds) {
    if (n.rond) continue;
    const axes = new Set(n.sorties.concat(n.entrees).map((e) => e.route && e.route.axe));
    if (axes.size === 2 && n.sorties.length >= 3) {
      n.feu = { phase: R.ent(0, 3), t: R.entre(0, 8) };
      // poteaux de feux aux coins
      for (const [dx, dy] of [[-1, -1], [1, 1]]) {
        const tx = Math.floor(n.x / TS + dx * 6), ty = Math.floor(n.y / TS + dy * 6);
        if (tuile(tx, ty) === T.TROTTOIR) propA('feu', tx, ty, { noeud: n.id, solide: 1, r: 1.5 });
      }
    }
  }
}

/* ---------- Les gens de la rue qui ont un nom ---------- */
export const habitants = [];
function lieuxDeRue() {
  D.x = OX; D.y = OY;
  // cabines téléphoniques : le Fantôme y appelle
  for (const [x, y] of [[62, 56], [119, 79], [186, 111], [101, 139], [174, 153], [44, 35]]) prop('cabine', x, y, { solide: 1, r: 3 });
  lieux.cabines = props.filter((p) => p.type === 'cabine').map((p) => ({ x: p.x, y: p.y }));
  // affiches et murs qui parlent (on les lit avec E)
  const MOTS = [
    'BANQUE DU SABLIER. Prêt Lendemain : empruntez dès ce soir l’argent que vous gagnerez peut-être. Taux de nuit : 4 %.',
    'TOURS PERFORMANCE. La ville qui vous note. Vous aussi, notez votre ville, de cinq à cinq étoiles.',
    'HORS-BILAN ASSURANCES. Ce qui n’apparaît pas dans les comptes ne peut pas vous arriver.',
    'tag : ARTICLE 15. débrouillez-vous.',
    'avis municipal : il est déconseillé de dormir dehors entre 22 h et 6 h. Dormir dedans reste possible, à partir de 900 € par mois.',
    'CLINIQUE DU REBOND. Votre santé a une valeur. Vérifiez-la avant de venir.',
    'tag : B101 était là. il y a longtemps. ou demain.',
    'PRÉBENDES PATRIMOINE. Studio de 9 m², vue sur cour, champignons fournis. Cote exigée : 650. Garant : 800. Enfants, animaux : non.',
    'petite annonce, scotchée de travers : « Cherche chambre. Cote 280. Calme, propre, solvable jusqu’en mars. »',
    'INDICE. Énergie, données, stationnement. Vous consommez, nous mesurons. La météo vous est offerte par Indice.',
    'tag : à Joué il fait beau',
    'tag : 04:15',
    'LIQUIDATION TOTALE. Tout doit partir : le stock, le mobilier, les locataires.',
    'avis de la Conformité : en cas de contrôle, gardez les mains visibles et votre cote à jour.',
    'tag : la main invisible a des empreintes'
  ];
  let k = 0;
  D.x = 0; D.y = 0;
  for (let i = 0; i < 900 && k < MOTS.length * 3; i++) {
    const x = R.ent(2, L - 3), y = R.ent(2, HT - 3);
    if (tuile(x, y) !== T.TROTTOIR) continue;
    const voisin = [[0, -1], [0, 1], [-1, 0], [1, 0]].find(([dx, dy]) => tuile(x + dx, y + dy) === T.BATI);
    if (!voisin) continue;
    if (props.some((p) => p.type === 'affiche' && Math.abs(p.x - (x + 0.5) * TS) < 200 && Math.abs(p.y - (y + 0.5) * TS) < 200)) continue;
    propA('affiche', x, y, { texte: MOTS[k % MOTS.length], mur: voisin });
    k++;
  }
  D.x = OX; D.y = OY;
  // les tampons « Article 15 », cachés : quinze
  const CACHES = [[13, 40], [96, 64], [155, 1], [84, 17], [6, 166], [244, 133], [70, 106], [212, 136], [237, 46], [250, 189], [62, 1], [181, 145], [16, 152], [105, 101], [199, 186]];
  CACHES.forEach(([x, y], i) => prop('tampon', x, y, { n: i + 1 }));
  // planques d'armes et de soins
  for (const [x, y, quoi] of [[34, 42, 'munitions'], [58, 88, 'soin'], [98, 66, 'arme:pompe'], [237, 48, 'arme:liquidite'], [6, 1, 'soin'], [152, 2, 'arme:opa'], [246, 138, 'munitions'], [55, 108, 'arme:dissuasif'], [210, 189, 'blindage'], [64, 166, 'soin'], [-40, 48, 'arme:pompe'], [200, 226, 'soin'], [290, 150, 'munitions'], [-38, 160, 'blindage'], [180, -30, 'munitions']]) prop('caisse', x, y, { contenu: quoi });
  D.x = 0; D.y = 0;
}

construire();
// un objet caché doit rester atteignable : on le pose sur la case marchable la plus proche
for (const p of props) {
  if (p.type !== 'tampon' && p.type !== 'caisse') continue;
  const tx = Math.floor(p.x / TS), ty = Math.floor(p.y / TS);
  if (marchable(tuile(tx, ty))) continue;
  outer: for (let r = 1; r < 12; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (marchable(tuile(tx + dx, ty + dy))) { p.x = (tx + dx + 0.5) * TS; p.y = (ty + dy + 0.5) * TS; break outer; }
      }
}

/* ---------- Requêtes ---------- */
// les cases d'où l'on peut partir à pied (pour faire apparaître des passants)
export function marchable(t) { return t === T.TROTTOIR || t === T.PAVES || t === T.QUAI || t === T.HERBE || t === T.SOL || t === T.PORTE || t === T.PARKING || t === T.PASSAGE || t === T.SABLE; }
export function roulable(t) { return t === T.ROUTE || t === T.TROTTOIR || t === T.PAVES || t === T.HERBE || t === T.QUAI || t === T.RAIL || t === T.PARKING || t === T.PORTE || t === T.SABLE || t === T.SOL; }
export function batimentEn(px, py) {
  const tx = Math.floor(px / TS), ty = Math.floor(py / TS);
  if (!dans(tx, ty)) return null;
  const i = proprio[idx(tx, ty)];
  return i >= 0 ? batiments[i] : null;
}
export function nomRue(px, py) {
  const tx = px / TS, ty = py / TS;
  let meilleure = null, d = 1e9;
  for (const r of routes) {
    const dans1 = r.axe === 'h' ? tx >= r.a0 && tx <= r.a1 + 1 : ty >= r.a0 && ty <= r.a1 + 1;
    if (!dans1) continue;
    const c = r.c0 + r.larg / 2, e = Math.abs((r.axe === 'h' ? ty : tx) - c) - r.larg / 2 - r.trot;
    if (e < d) { d = e; meilleure = r; }
  }
  if (Math.hypot(tx - 128 - OX, ty - 118 - OY) < 16) return 'place Jean-Jaurès';
  if (tx >= 66 + OX && tx <= 86 + OX && ty >= 63 + OY && ty <= 75 + OY) return 'place Plumereau';
  if (tx >= 184 + OX && tx <= 222 + OX && ty >= 219 + OY) return 'cité Rabelais';
  const b = batimentEn(px, py);
  if (b && b.nom) return b.nom;
  return meilleure && d < 3 ? meilleure.nom : '';
}
export { idx };
