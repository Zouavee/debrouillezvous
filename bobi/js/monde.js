/* Le monde qui tourne : entités, peuplement, collisions, dégâts, morts, objets, caméra, lumières. */
import { TS, L, HT, T, tuile, props, lieux, aretes, noeuds, marchable, roulable, batimentEn, solideCase, batiments, routes, OX, OY } from './carte.js';
import { creerVehicule, majPhysique, chocVoitures, cercles, degats as degatsVehicule, vitesse, CIRCULATION, MODELES, degager } from './vehicules.js';
import { creerPerso, lookCivil, LOOKS, deplacer } from './persos.js';
import { avancerBalle, segmentCercle, ARMES } from './armes.js';
import { H, clamp, dist, angleDiff } from './util.js';

/* ---------- Bus d'événements ---------- */
const abonnes = {};
export const bus = {
  on(nom, f) { (abonnes[nom] = abonnes[nom] || []).push(f); },
  off(nom, f) { if (abonnes[nom]) abonnes[nom] = abonnes[nom].filter((g) => g !== f); },
  emit(nom, d) { for (const f of abonnes[nom] || []) f(d); }
};

export const M = {
  t: 0, dt: 1 / 60, heure: 23.25, camera: { x: 0, y: 0, sx: 0, sy: 0, vx: 0, vy: 0, secousse: 0 },
  meteo: { etat: 'pluie', pluie: 0.7, brouillard: 0.12, vent: -0.35, mouille: 1, eclair: 0, ambiance: [58, 60, 68] },
  joueur: null, dedans: null, persos: [], vehicules: [], balles: [], particules: [], traces: [], lumieres: [], flashs: [], eclats: [], impulsions: [], objets: [], bulles: [],
  flash: 0, rouge: 0, panne: false, pause: false, ralenti: 1, peuplement: true, aube: 0
};

/* ---------- Obstacles fixes (poteaux, arbres, bornes) ---------- */
const OB = 64, grilleOb = new Map();
for (const p of props) {
  if (!p.solide) continue;
  const o = { x: p.x, y: p.y, r: p.r || 2, p };
  const k = Math.floor(p.x / OB) + ',' + Math.floor(p.y / OB);
  if (!grilleOb.has(k)) grilleOb.set(k, []);
  grilleOb.get(k).push(o);
}
export function obstacles(x, y) {
  const res = [];
  const cx = Math.floor(x / OB), cy = Math.floor(y / OB);
  for (let j = cy - 1; j <= cy + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) { const l = grilleOb.get(i + ',' + j); if (l) for (const o of l) if (!o.p.abattu) res.push(o); }
  return res;
}

/* ---------- Grille des entités, refaite à chaque pas ---------- */
const GE = 64;
let grilleE = new Map();
function indexer() {
  grilleE = new Map();
  const ajout = (e) => { const k = Math.floor(e.x / GE) + ',' + Math.floor(e.y / GE); let l = grilleE.get(k); if (!l) grilleE.set(k, (l = [])); l.push(e); };
  for (const p of M.persos) if (!p.vehicule) ajout(p);
  for (const v of M.vehicules) ajout(v);
}
export function autour(x, y, r, filtre) {
  const res = [];
  for (let j = Math.floor((y - r) / GE); j <= Math.floor((y + r) / GE); j++)
    for (let i = Math.floor((x - r) / GE); i <= Math.floor((x + r) / GE); i++) {
      const l = grilleE.get(i + ',' + j);
      if (!l) continue;
      for (const e of l) if (Math.abs(e.x - x) <= r && Math.abs(e.y - y) <= r && (!filtre || filtre(e))) res.push(e);
    }
  return res;
}
export const estVehicule = (e) => e.mod !== undefined;

/* ---------- Ligne de vue (les murs arrêtent tout) ---------- */
export function voit(x1, y1, x2, y2) {
  const d = Math.hypot(x2 - x1, y2 - y1), n = Math.ceil(d / 6);
  for (let i = 1; i < n; i++) if (solideCase(Math.floor((x1 + (x2 - x1) * i / n) / TS), Math.floor((y1 + (y2 - y1) * i / n) / TS))) return false;
  return true;
}

/* ---------- Création ---------- */
export function ajouterPerso(o) { const p = creerPerso(o); M.persos.push(p); return p; }
export function ajouterVehicule(type, x, y, ang, o) { const v = creerVehicule(type, x, y, ang, o); M.vehicules.push(v); return v; }

export function entrer(p, v, place = 'conducteur') {
  if (place === 'conducteur') {
    if (v.conducteur && v.conducteur !== p) ejecter(v.conducteur, v, p === M.joueur);
    v.conducteur = p;
  } else if (!v.passagers.includes(p)) v.passagers.push(p);
  p.vehicule = v; p.place = place; p.vx = p.vy = 0;
  if (p === M.joueur) bus.emit('entre', { p, v });
}
export function sortir(p) {
  const v = p.vehicule;
  if (!v) return;
  const c = Math.cos(v.ang), s = Math.sin(v.ang), d = v.l / 2 + 6;
  // la portière du conducteur est à gauche, celle du passager à droite ; si c'est muré, on sort de l'autre côté
  const g = p.place === 'conducteur' ? 1 : -1;
  let x = v.x + s * d * g, y = v.y - c * d * g;
  if (solideCase(Math.floor(x / TS), Math.floor(y / TS))) { x = v.x - s * d * g; y = v.y + c * d * g; }
  if (solideCase(Math.floor(x / TS), Math.floor(y / TS))) { x = v.x - c * (v.L / 2 + 6); y = v.y - s * (v.L / 2 + 6); }
  p.x = x; p.y = y; p.ang = v.ang;
  if (v.conducteur === p) { v.conducteur = null; v.cmd = { gaz: 0, dir: 0, frein: true }; }
  v.passagers = v.passagers.filter((q) => q !== p);
  p.vehicule = null;
  if (p === M.joueur) bus.emit('sort', { p, v });
}
// on arrache le conducteur : il fuit, ou il se bat si c'est son genre
function ejecter(q, v, parJoueur) {
  sortir(q);
  if (parJoueur) {
    q.ia = { mode: q.faction === 'cac40' ? 'combat' : 'fuit', danger: { x: v.x, y: v.y }, t: 5 };
    bus.emit('carjacking', { victime: q, v });
  }
}

/* ---------- Dégâts et morts ---------- */
export function blesser(cible, n, source, type = 'balle') {
  if (estVehicule(cible)) {
    const avant = cible.pv;
    degatsVehicule(cible, n);
    if (source && source === M.joueur && cible.pv < avant) bus.emit('vehiculeTouche', { v: cible, source });
    // une balle traverse parfois la vitre
    if (type === 'balle' && cible.conducteur && H() < 0.22) blesser(cible.conducteur, n * 0.8, source, 'balle');
    return;
  }
  if (cible.mort || cible.invulnerable) return;
  // les poings de Mercure assomment, ils ne tuent pas : il reste par terre, désarmé, hors du combat
  if (type === 'coup' && source === M.joueur && cible !== M.joueur && !cible.drone && !cible.cible && !cible.boss && cible.pv - n <= 0) {
    cible.pv = 1; cible.ko = true; cible.allonge = true; cible.arme = null; cible.bouge = false;
    if (cible.faction !== 'civil') cible.faction = 'neutre';
    cible.ia = { mode: 'immobile', base: { x: cible.x, y: cible.y } };
    bus.emit('ko', { p: cible });
    return;
  }
  if (cible === M.joueur && M.scene) return;
  // les secondes qui suivent une reprise : Mercure ne peut pas retomber avant d'avoir bougé
  if (cible === M.joueur && (cible.protege || 0) > M.t) return;
  // les compagnons de l'histoire encaissent comme Mercure, et un pare-chocs les bouscule sans les tuer : leur mort
  // fait échouer la mission, elle ne doit pas tenir à une patrouille qui passe
  if (cible.compagnon && source !== M.joueur) { n *= type === 'ecrase' ? 0 : 0.4; if (type === 'ecrase') n = Math.min(cible.pv - 1, 18); }
  if (cible === M.joueur && type === 'ecrase' && M.flotteSansTir) n = Math.min(n, 30);
  // le joueur encaisse mieux que les figurants : c'est un jeu, pas une statistique
  if (cible === M.joueur && source !== M.joueur) {
    n *= (type === 'explosion' ? 0.55 : 0.38) * (M.secoursDegats || 1);
    cible.tBlesse = M.t;
    if (source && source.x != null) cible.impact = { x: source.x, y: source.y, t: M.t };
  }
  // un personnage clé ne passe pas de debout à mort d'un seul coup : il tombe à genoux, et le choix reste possible
  if (cible.genou && !cible.agenou && !cible.vehicule && cible.pv - n <= cible.pvMax * cible.genou) {
    cible.pv = Math.max(1, Math.min(cible.pv, cible.pvMax * cible.genou));
    cible.agenou = true; cible.invulnerable = true; cible.ia = { mode: 'immobile' }; cible.bouge = false; cible.touche = 0.15;
    cible.dernierAgresseur = source;
    bus.emit('blesse', { cible, source, n, type });
    bus.emit('agenou', { p: cible, source });
    return;
  }
  if (cible.blindage > 0 && type !== 'chute') { const a = Math.min(cible.blindage, n * 0.6); cible.blindage -= a; n -= a; }
  cible.pv -= n;
  cible.touche = 0.15;
  cible.dernierAgresseur = source;
  if (type === 'balle' || type === 'coup') for (let i = 0; i < 3; i++) M.particules.push({ type: 'encre', x: cible.x, y: cible.y, vx: (H() - 0.5) * 80, vy: (H() - 0.5) * 80, vie: 0.5, max: 0.5 });
  bus.emit('blesse', { cible, source, n, type });
  if (cible.pv <= 0) tuer(cible, source, type);
}
export function tuer(p, source, type) {
  if (p.mort) return;
  if (p.vehicule) sortir(p);
  p.mort = true; p.pv = 0; p.angMort = p.ang + (H() - 0.5) * 1.5; p.tMort = M.t;
  M.traces.push({ type: 'flaque', x: p.x, y: p.y, r: 2, max: 5 + H() * 3, a: 0.85, t: M.t });
  // ce qu'il laisse tomber
  if (p !== M.joueur) {
    if (p.arme && p.arme !== 'poing' && H() < 0.7) M.objets.push({ type: 'arme', lache: true, t: M.t, arme: p.arme, x: p.x + 4, y: p.y + 3, mun: Math.ceil((ARMES[p.arme].chargeur || 1) * (1 + H())) });
    const sous = p.argent != null ? p.argent : (p.faction === 'cac40' ? 40 + Math.floor(H() * 160) : Math.floor(H() * 45));
    if (sous > 0) M.objets.push({ type: 'argent', lache: true, t: M.t, x: p.x - 3, y: p.y - 2, valeur: sous });
  }
  bus.emit('mort', { victime: p, tueur: source, type });
}
export function exploser(x, y, rayon, force, source) {
  M.camera.secousse = Math.max(M.camera.secousse, 9);
  M.flashs.push({ x, y, r: rayon * 3, c: 'os', i: 1.6, vie: 0.35, max: 0.35 });
  M.flashs.push({ x, y, r: rayon * 1.6, c: 'vert', i: 0.6, vie: 0.6, max: 0.6 });
  for (let i = 0; i < 40; i++) { const a = H() * 6.3, v = 40 + H() * 200; M.particules.push({ type: H() < 0.5 ? 'etincelle' : 'debris', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vie: 0.4 + H() * 0.8, max: 1.2 }); }
  for (let i = 0; i < 14; i++) M.particules.push({ type: 'fumee', x: x + (H() - 0.5) * 20, y: y + (H() - 0.5) * 20, vx: (H() - 0.5) * 20, vy: (H() - 0.5) * 20, vie: 2 + H() * 2, max: 4, taille: 6 + H() * 8 });
  M.traces.push({ type: 'brulure', x, y, r: rayon * 0.5, a: 0.8, t: M.t });
  for (const e of autour(x, y, rayon)) {
    const d = Math.hypot(e.x - x, e.y - y);
    if (d > rayon) continue;
    const k = 1 - d / rayon, a = Math.atan2(e.y - y, e.x - x);
    if (estVehicule(e)) { e.vx += Math.cos(a) * 260 * k / e.mod.masse; e.vy += Math.sin(a) * 260 * k / e.mod.masse; e.w += (H() - 0.5) * 8 * k; blesser(e, force * k * 1.2, source, 'explosion'); }
    else { e.vx += Math.cos(a) * 300 * k; e.vy += Math.sin(a) * 300 * k; e.renverse = 0.8 * k; blesser(e, force * k, source, 'explosion'); }
  }
  bus.emit('explosion', { x, y, rayon });
}

/* ---------- Peuplement : passants, gens de la rue, circulation, voitures garées ---------- */
const QUOTA_PIETONS = 46, QUOTA_VOITURES = 16;
function zoneDeRue(x, y) {
  const tx = x / TS - OX, ty = y / TS - OY;
  if (ty > 214) return 'cite';
  if (tx >= 222 && tx <= 230 && ty >= 36 && ty <= 112) return 'fuye';
  if (tx >= 180 && tx <= 240 && ty >= 120 && ty <= 134) return 'gare';
  if (tx >= 60 && tx <= 90 && ty >= 56 && ty <= 80) return 'plumereau';
  if (ty >= 26 && ty <= 38) return 'quai';
  if (tx >= 134 && ty >= 155) return 'affaires';
  if (tx >= 226 && tx <= 245 && ty >= 36 && ty <= 52) return 'squat';
  return 'ville';
}
function typePassant(z) {
  const r = H();
  if (z === 'fuye') return r < 0.45 ? 'tapin' : r < 0.6 ? 'crack' : r < 0.7 ? 'clodo' : 'passant';
  if (z === 'gare') return r < 0.22 ? 'tapin' : r < 0.42 ? 'crack' : r < 0.55 ? 'clodo' : r < 0.65 ? 'costard' : 'passant';
  if (z === 'squat') return r < 0.6 ? 'crack' : r < 0.8 ? 'clodo' : 'passant';
  if (z === 'quai') return r < 0.25 ? 'crack' : r < 0.45 ? 'clodo' : 'passant';
  if (z === 'plumereau') return r < 0.55 ? 'fetard' : r < 0.65 ? 'crack' : 'passant';
  if (z === 'affaires') return r < 0.6 ? 'costard' : r < 0.7 ? 'clodo' : 'passant';
  if (z === 'cite') return r < 0.3 ? 'crack' : r < 0.4 ? 'clodo' : r < 0.5 ? 'tapin' : 'passant';
  return r < 0.08 ? 'crack' : r < 0.14 ? 'clodo' : r < 0.2 ? 'fetard' : 'passant';
}
function pointHorsEcran(jx, jy, dmin, dmax, ok) {
  for (let essai = 0; essai < 24; essai++) {
    const a = H() * Math.PI * 2, d = dmin + H() * (dmax - dmin);
    const x = jx + Math.cos(a) * d, y = jy + Math.sin(a) * d;
    const tx = Math.floor(x / TS), ty = Math.floor(y / TS);
    if (ok(tuile(tx, ty), tx, ty)) return [(tx + 0.5) * TS, (ty + 0.5) * TS];
  }
  return null;
}
let tPeuple = 0;
function distSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
  const u = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
  return Math.hypot(px - ax - dx * u, py - ay - dy * u);
}
function peupler(dt) {
  tPeuple -= dt;
  if (tPeuple > 0 || !M.peuplement) return;
  tPeuple = 0.25;
  const j = M.joueur, jx = j.vehicule ? j.vehicule.x : j.x, jy = j.vehicule ? j.vehicule.y : j.y;
  // ceux qui sont trop loin s'en vont
  M.persos = M.persos.filter((p) => p === j || p.garde || p.vehicule || Math.hypot(p.x - jx, p.y - jy) < (p.mort ? 520 : 700));
  M.vehicules = M.vehicules.filter((v) => v.garde || v === j.vehicule || v.conducteur === j || Math.hypot(v.x - jx, v.y - jy) < 800 || v.passagers.some((p) => p.garde));
  // un bouchon qui ne se résout pas : les voitures ordinaires coincées depuis longtemps disparaissent, mais
  // seulement hors de l'écran (on ne voit jamais une voiture s'évaporer)
  const cx = M.camera.x, cy = M.camera.y;
  for (const v of M.vehicules) {
    const ia = v.ia;
    if (!ia || ia.mode !== 'circule' || ia.scenarise || v.garde || v.mienne || !v.conducteur || v.conducteur === j || v.conducteur.mission || v.passagers.length) continue;
    if ((ia.arretT || 0) < 35 && (ia.boucles || 0) < 3) continue;
    if (Math.abs(v.x - cx) < 280 && Math.abs(v.y - cy) < 180) continue;
    v.supprimer = true; v.conducteur.supprimer = true;
  }
  if (M.vehicules.some((v) => v.supprimer)) {
    const partis = new Set(M.vehicules.filter((v) => v.supprimer));
    M.vehicules = M.vehicules.filter((v) => !partis.has(v));
    M.persos = M.persos.filter((p) => !p.supprimer || p === j);
  }
  for (const v of M.vehicules) if (v.conducteur && !M.persos.includes(v.conducteur)) M.persos.push(v.conducteur);
  // les conducteurs et passagers d'une voiture disparue s'en vont avec elle
  const restantes = new Set(M.vehicules);
  M.persos = M.persos.filter((p) => !p.vehicule || restantes.has(p.vehicule) || p === j || p.garde);
  const civils = M.persos.filter((p) => p.faction === 'civil' && !p.mort && !p.vehicule).length;
  if (civils < QUOTA_PIETONS * (M.densite || 1) * (M.densiteHeure || 1)) {
    const pt = pointHorsEcran(jx, jy, 215, 420, (t) => t === T.TROTTOIR || t === T.PAVES || t === T.QUAI || t === T.HERBE || t === T.PARKING);
    if (pt) {
      const z = zoneDeRue(pt[0], pt[1]), type = typePassant(z);
      // les fêtards et les passants vont souvent par deux ou trois
      const groupe = type === 'fetard' ? 1 + Math.floor(H() * 3) : type === 'passant' && H() < 0.25 ? 2 : 1;
      const dir = H() * 6.3;
      for (let g = 0; g < groupe; g++) {
        const x = pt[0] + (g ? (H() - 0.5) * 14 : 0), y = pt[1] + (g ? (H() - 0.5) * 14 : 0);
        const p = ajouterPerso({ x, y, faction: 'civil', type, look: lookCivil(type), ang: dir, pv: 40, pvMax: 40, vitesse: type === 'crack' ? 34 : 46 + H() * 10, argent: Math.floor(H() * 60) });
        p.ia = { mode: type === 'clodo' ? 'allonge' : type === 'tapin' ? 'attend' : 'flane', t: 2 + H() * 3, dir, base: { x, y }, pause: 0 };
        if (type === 'clodo') p.allonge = true;
      }
    }
  }
  const circulation = M.vehicules.filter((v) => v.ia && v.ia.mode === 'circule').length;
  if (circulation < QUOTA_VOITURES * (M.densite || 1) * Math.min(1, M.densiteHeure || 1) && aretes.length) {
    // les rues du coin : c'est là que la circulation naît, pas à l'autre bout de la ville
    const proches = aretes.filter((a) => !a.b.bord && distSegment(jx, jy, a.a.x, a.a.y, a.b.x, a.b.y) < 640);
    const entrees = aretes.filter((a) => a.a.bord && Math.hypot(a.a.x - jx, a.a.y - jy) < 950);
    for (let essai = 0; essai < 6; essai++) {
      // de temps en temps, la voiture arrive de l'extérieur de la ville, par une sortie
      const deDehors = entrees.length && H() < 0.3;
      if (!deDehors && !proches.length) break;
      const e = deDehors ? entrees[Math.floor(H() * entrees.length)] : proches[Math.floor(H() * proches.length)];
      const u = deDehors ? 0.04 : 0.2 + H() * 0.6;
      const nx = e.b.x - e.a.x, ny = e.b.y - e.a.y, l = Math.hypot(nx, ny) || 1;
      // sur sa voie, à droite du sens de marche (même calcul que la conduite : sinon, contresens sur les rues nord-sud)
      const x = e.a.x + nx * u - (ny / l) * e.decal, y = e.a.y + ny * u + (nx / l) * e.decal;
      const d = Math.hypot(x - jx, y - jy);
      if (d < (deDehors ? 200 : 300) || d > (deDehors ? 900 : 560)) continue;
      if (autour(x, y, 90, estVehicule).length) continue;
      const type = H() < 0.18 ? 'velo' : CIRCULATION[Math.floor(H() * CIRCULATION.length)];
      const v = ajouterVehicule(type, x, y, Math.atan2(ny, nx));
      const conducteur = ajouterPerso({ faction: 'civil', type: type === 'velo' ? 'livreur' : 'conducteur', look: lookCivil(type === 'corbillard' ? 'costard' : type === 'velo' ? 'livreur' : 'passant'), pv: 50, pvMax: 50 });
      entrer(conducteur, v);
      v.ia = { mode: 'circule', arete: e, t: 0 };
      const vf = Math.min(e.vit, 90);
      v.vx = Math.cos(v.ang) * vf; v.vy = Math.sin(v.ang) * vf;
      break;
    }
  }
  garees(jx, jy);
}
// voitures garées : des places fixes, remplies quand on passe à côté
const places = [];
(function preparerPlaces() {
  const R = (a, b) => ((a * 7919 + b * 104729) % 1000) / 1000;
  for (const b of batiments) if (b.sol === T.PARKING) for (let y = b.y + 2; y < b.y + b.h - 2; y += 3) for (let x = b.x + 2; x < b.x + b.w - 2; x += 4) if (R(x, y) < 0.55) places.push({ x: (x + 0.5) * TS, y: (y + 0.5) * TS + 8, ang: Math.PI / 2, v: null });
  for (const r of routes) {
    if (r.t || r.larg !== 3) continue;
    for (let a = r.a0 + 3; a < r.a1 - 2; a += 4) {
      if (R(a, r.c0) > 0.45) continue;
      const [x, y] = r.axe === 'h' ? [(a + 0.5) * TS, (r.c0 + 0.6) * TS] : [(r.c0 + 0.6) * TS, (a + 0.5) * TS];
      if (tuile(Math.floor(x / TS), Math.floor(y / TS)) !== T.ROUTE) continue;
      places.push({ x, y, ang: r.axe === 'h' ? 0 : Math.PI / 2, v: null });
    }
  }
})();
// une place est occupée ou non selon l'heure, et c'est la même voiture tant que l'heure ne change pas :
// on repasse vingt minutes plus tard, la Golden Boy est toujours là ; à 4 h, elle est partie et une
// camionnette de livraison a pris sa place
const GAREES = {
  soir: ['pigeon', 'notable', 'goldenboy', 'notable', 'croissance', 'pigeon', 'depot', 'goldenboy', 'corbillard', 'taf'],
  nuit: ['pigeon', 'pigeon', 'depot', 'notable', 'taf', 'corbillard', 'depot', 'pigeon'],
  matin: ['taf', 'taf', 'depot', 'pigeon', 'depot', 'taf', 'notable']
};
const melange = (a, b) => (Math.imul(a ^ Math.imul(b, 374761393), 668265263) >>> 0) / 4294967296;
function garees(jx, jy) {
  const h = M.heure < 12 ? M.heure + 24 : M.heure;
  const creneau = Math.floor(h), periode = h < 25.5 ? 'soir' : h < 28.5 ? 'nuit' : 'matin';
  const remplissage = h < 25 ? 0.9 : h < 27 ? 0.72 : h < 28.5 ? 0.55 : 0.7;
  for (let i = 0; i < places.length; i++) {
    const pl = places[i];
    const d = Math.hypot(pl.x - jx, pl.y - jy);
    if (pl.v && !M.vehicules.includes(pl.v)) pl.v = null;
    if (pl.v || d <= 300 || d >= 560 || pl.vide) continue;
    const r = melange(i + 1, creneau * 7 + ETAT_JOUR() * 31);
    if (r > remplissage) continue;
    const types = GAREES[periode];
    pl.v = ajouterVehicule(types[Math.floor(melange(i + 3, creneau) * types.length)], pl.x, pl.y, pl.ang + (melange(i, 5) < 0.5 ? Math.PI : 0), { garee: 1, alarme: melange(i, creneau + 11) < 0.3 });
  }
}
// le numéro de la nuit, sans dépendre de l'état sauvegardé (monde ne connaît pas ETAT)
let jourDuMonde = 1;
const ETAT_JOUR = () => jourDuMonde;
bus.on('nuitRecommence', () => { jourDuMonde++; });

/* ---------- Le pas de simulation ---------- */
export const systemes = { joueur: null, ia: null, conduite: null, menace: null, missions: null, vie: null };
const erreursIA = new Set();
function erreurIA(e, err) {
  const cle = (e.type || '?') + ':' + (e.ia && e.ia.mode) + ':' + (err && err.message);
  if (erreursIA.has(cle)) return;
  erreursIA.add(cle);
  console.error('BOBI : comportement en erreur (' + cle + ')', err);
  bus.emit('qa', { msg: 'comportement en erreur : ' + cle, x: e.x, y: e.y });
}
export function maj(dt) {
  M.dt = dt; M.t += dt;
  // l'horloge : une minute de jeu par seconde ; la nuit recommence à 5 h 59 (sauf à l'aube de la fin)
  M.heure += dt / 60;
  if (M.heure >= 24) M.heure -= 24;
  if (!M.aube && M.heure >= 5.98 && M.heure < 7) { M.heure = 22; bus.emit('nuitRecommence'); }
  meteo(dt);
  indexer();
  if (systemes.joueur) systemes.joueur(dt);
  for (const p of M.persos) {
    if (p === M.joueur || p.mort) { if (p.mort) { p.vx *= 0.8; p.vy *= 0.8; } continue; }
    if (p.vehicule) continue;
    // un comportement qui plante ne fige pas la ville : le personnage s'arrête, la suite continue
    if (systemes.ia) { try { systemes.ia(p, dt); } catch (err) { erreurIA(p, err); p.ia = { mode: 'immobile', base: { x: p.x, y: p.y } }; } }
  }
  for (const v of M.vehicules) {
    if (v.conducteur && v.conducteur !== M.joueur && systemes.conduite) { try { systemes.conduite(v, dt); } catch (err) { erreurIA(v, err); v.ia = { mode: 'arret' }; } }
    if (!v.conducteur && !v.detruit) v.cmd = { gaz: 0, dir: 0, frein: true };
    const choc = majPhysique(v, dt, obstacles);
    // ceux qui sont à bord sont là où est la voiture (sinon les distances aux passagers étaient fausses)
    if (v.conducteur && v.conducteur !== M.joueur) { v.conducteur.x = v.x; v.conducteur.y = v.y; }
    for (const q of v.passagers) { q.x = v.x; q.y = v.y; }
    if (choc > 70) bus.emit('choc', { v, force: choc });
    // le feu, puis l'explosion
    if (v.mod.velo && v.pv <= 0 && !v.detruit) {
      v.detruit = true; v.feu = 0;
      const c = v.conducteur;
      if (c) { sortir(c); c.vx = v.vx * 0.8; c.vy = v.vy * 0.8; c.renverse = 0.8; blesser(c, 20, v.dernierAgresseur || null, 'chute'); }
    }
    if (v.feu > 0 && !v.detruit && v.mod.velo) v.feu = 0;
    if (v.feu > 0 && !v.detruit) {
      v.feu -= dt;
      if (H() < 0.5) M.particules.push({ type: 'feu', x: v.x + (H() - 0.5) * v.L * 0.5, y: v.y + (H() - 0.5) * v.l * 0.5, vx: (H() - 0.5) * 10, vy: (H() - 0.5) * 10, vie: 0.5, max: 0.5 });
      if (v.feu <= 0) {
        v.detruit = true;
        for (const p of [v.conducteur, ...v.passagers]) if (p) { sortir(p); blesser(p, 140, v.dernierAgresseur, 'explosion'); }
        exploser(v.x, v.y, 70, 90, v.dernierAgresseur || null);
        bus.emit('vehiculeDetruit', { v });
      }
    } else if (!v.detruit && v.pv < v.pvMax * 0.4 && H() < (v.pv < v.pvMax * 0.2 ? 0.5 : 0.15)) {
      const c = Math.cos(v.ang), s = Math.sin(v.ang);
      M.particules.push({ type: 'fumee', x: v.x + c * v.L * 0.35, y: v.y + s * v.L * 0.35, vx: (H() - 0.5) * 12 - v.vx * 0.2, vy: (H() - 0.5) * 12 - v.vy * 0.2, vie: 1.4, max: 1.4, taille: 3 });
    }
    // traces de pneus quand ça glisse ou que ça freine fort
    if ((v.glisse > 55 || v.frein && vitesse(v) > 120) && !v.detruit) {
      const c = Math.cos(v.ang), s = Math.sin(v.ang);
      for (const k of [-1, 1]) {
        const x = v.x - c * v.L * 0.3 - s * k * v.l * 0.35, y = v.y - s * v.L * 0.3 + c * k * v.l * 0.35;
        const avant = v['tr' + k];
        if (avant && M.t - avant.t < 0.1) M.traces.push({ type: 'pneu', x: avant.x, y: avant.y, x2: x, y2: y, a: 0.6, t: M.t });
        v['tr' + k] = { x, y, t: M.t };
      }
      if (v.conducteur === M.joueur) bus.emit('derape', { v, force: v.glisse });
    }
    v.chocs *= 0.85;
    if (v.alarmeSonne > 0) v.alarmeSonne -= dt;
  }
  // voitures entre elles
  for (let i = 0; i < M.vehicules.length; i++) {
    const a = M.vehicules[i];
    for (const b of autour(a.x, a.y, 48, estVehicule)) if (b.id > a.id && chocVoitures(a, b)) { degager(a); degager(b); if (a.conducteur === M.joueur || b.conducteur === M.joueur) bus.emit('chocVoiture', { a, b }); }
  }
  pietonsEtVoitures(dt);
  balles(dt);
  impulsions(dt);
  objets();
  if (systemes.menace) systemes.menace(dt);
  if (systemes.missions) systemes.missions(dt);
  if (systemes.vie) systemes.vie(dt);
  peupler(dt);
  effets(dt);
  camera(dt);
  dedans();
  lumieres();
}

// les piétons contre les voitures : on est poussé, ou renversé si ça roule
function pietonsEtVoitures(dt) {
  for (const p of M.persos) {
    if (p.vehicule) continue;
    if (p.renverse > 0) { p.renverse -= dt; deplacer(p, p.vx, p.vy, dt, obstacles); p.vx *= Math.exp(-4 * dt); p.vy *= Math.exp(-4 * dt); }
    else if (p.mort && (Math.abs(p.vx) > 1 || Math.abs(p.vy) > 1)) { deplacer(p, p.vx, p.vy, dt, obstacles); }
    for (const v of autour(p.x, p.y, 30, estVehicule)) {
      for (const [x, y, r] of cercles(v)) {
        const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy), rr = r + p.r;
        if (d >= rr || d < 0.001) continue;
        const vit = vitesse(v);
        if (vit > 50 && !p.mort) {
          const dg = (vit - 30) * 0.5;
          p.vx = v.vx * 0.9 + (dx / d) * 80; p.vy = v.vy * 0.9 + (dy / d) * 80; p.renverse = 0.6;
          // un choc, pas un broyage : une voiture qui pousse un piéton devant elle ne le blesse qu'une fois par seconde
          // les voitures de la Conformité bousculent les passants sans les tuer : une poursuite n'est pas un carnage
          const auVolant = v.conducteur || v.dernierConducteur || null;
          const bouscule = auVolant && auVolant.faction === 'cac40' && p.faction === 'civil';
          if (!(M.t - (p.tEcrase || -9) < 1)) { p.tEcrase = M.t; blesser(p, bouscule ? Math.min(dg, p.pv - 1, 12) : dg, auVolant, 'ecrase'); }
          v.vx *= 0.93; v.vy *= 0.93;
          bus.emit('renverse', { p, v, force: vit });
        }
        p.x += (dx / d) * (rr - d); p.y += (dy / d) * (rr - d);
        if (p.mort) { p.vx = v.vx * 0.5; p.vy = v.vy * 0.5; }
        break;
      }
    }
  }
  // les piétons ne se traversent pas
  for (const p of M.persos) {
    if (p.vehicule || p.mort || p.allonge) continue;
    for (const q of autour(p.x, p.y, 10, (e) => !estVehicule(e) && e !== p && !e.mort && !e.allonge)) {
      const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy), rr = p.r + q.r;
      if (d < rr && d > 0.001) { const k = (rr - d) / 2; p.x += (dx / d) * k; p.y += (dy / d) * k; q.x -= (dx / d) * k; q.y -= (dy / d) * k; }
    }
  }
}

function balles(dt) {
  for (const b of M.balles) {
    const r = avancerBalle(b, dt);
    let touche = null;
    for (const e of autour(b.x, b.y, 24)) {
      if (e === b.tireur || e === (b.tireur && b.tireur.vehicule)) continue;
      if (estVehicule(e)) {
        if (e.detruit && !b.roquette) continue;
        if (cercles(e).some(([x, y, rr]) => segmentCercle(b.px, b.py, b.x, b.y, x, y, rr))) { touche = e; break; }
      } else if (!e.mort && !e.allonge && segmentCercle(b.px, b.py, b.x, b.y, e.x, e.y, e.r + 1)) { touche = e; break; }
      else if (e.allonge && !e.mort && segmentCercle(b.px, b.py, b.x, b.y, e.x, e.y, e.r) && H() < 0.3) { touche = e; break; }
    }
    if (touche) {
      if (b.roquette) { exploser(b.x, b.y, b.rayon, b.degats, b.tireur); }
      else {
        blesser(touche, b.degats, b.tireur, 'balle');
        if (estVehicule(touche)) for (let i = 0; i < 3; i++) M.particules.push({ type: 'etincelle', x: b.x, y: b.y, vx: (H() - 0.5) * 120 - b.vx * 0.1, vy: (H() - 0.5) * 120 - b.vy * 0.1, vie: 0.25, max: 0.25 });
        bus.emit('impact', { x: b.x, y: b.y, cible: touche, b });
      }
      b.fini = true;
    } else if (r === 'mur') {
      if (b.roquette) exploser(b.px, b.py, b.rayon, b.degats, b.tireur);
      else {
        for (let i = 0; i < 4; i++) M.particules.push({ type: 'etincelle', x: b.px, y: b.py, vx: (H() - 0.5) * 140 - b.vx * 0.15, vy: (H() - 0.5) * 140 - b.vy * 0.15, vie: 0.2, max: 0.2 });
        M.particules.push({ type: 'poussiere', x: b.px, y: b.py, vx: 0, vy: 0, vie: 0.6, max: 0.6, taille: 2 });
        bus.emit('impact', { x: b.px, y: b.py, mur: true, b });
      }
      b.fini = true;
    } else if (r === 'fin') b.fini = true;
    if (b.roquette && !b.fini) M.particules.push({ type: 'fumee', x: b.x, y: b.y, vx: 0, vy: 0, vie: 0.8, max: 0.8, taille: 2 });
  }
  M.balles = M.balles.filter((b) => !b.fini);
}

// le Brouilleur : une onde qui coupe les moteurs, les drones, les feux
function impulsions(dt) {
  for (const i of M.impulsions) {
    i.r += 260 * dt;
    for (const e of autour(i.x, i.y, i.r)) {
      if (e._brouille === i) continue;
      if (Math.hypot(e.x - i.x, e.y - i.y) > i.r) continue;
      e._brouille = i;
      if (estVehicule(e) && e.conducteur !== M.joueur) { e.fige = 4; e.vx *= 0.3; e.vy *= 0.3; }
      else if (e.drone) blesser(e, 999, i.tireur, 'impulsion');
      else if (e.faction === 'cac40') e.etourdi = 2.5;
    }
    bus.emit('impulsion', i);
  }
  M.impulsions = M.impulsions.filter((i) => i.r < i.max);
}

// ramasser : armes, argent, soins, blindage, tampons
function objets() {
  const j = M.joueur;
  if (!j || j.mort || j.vehicule) return;
  for (const o of M.objets) {
    // un objet de mission se prend de plus loin : posé contre un meuble, il était hors d'atteinte à 9 px
    if (o.pris || Math.hypot(o.x - j.x, o.y - j.y) > (o.mission ? 20 : 11)) continue;
    o.pris = true;
    bus.emit('ramasse', o);
  }
  M.objets = M.objets.filter((o) => !o.pris);
}

function effets(dt) {
  for (const p of M.particules) {
    p.vie -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    const fr = p.type === 'fumee' ? 1.5 : p.type === 'douille' ? 5 : p.type === 'billet' ? 2 : 3;
    p.vx *= Math.exp(-fr * dt); p.vy *= Math.exp(-fr * dt);
    if (p.type === 'fumee') { p.taille = (p.taille || 3) + dt * 6; p.vx += M.meteo.vent * 8 * dt; }
    if (p.type === 'billet') p.rot = (p.rot || 0) + dt * 6;
  }
  M.particules = M.particules.filter((p) => p.vie > 0);
  if (M.particules.length > 900) M.particules.splice(0, M.particules.length - 900);
  for (const t of M.traces) if (t.type === 'flaque' && t.r < t.max) t.r += dt * 3;
  if (M.traces.length > 500) M.traces.splice(0, M.traces.length - 500);
  for (const f of M.flashs) f.vie -= dt;
  M.flashs = M.flashs.filter((f) => f.vie > 0);
  for (const e of M.eclats) e.vie -= dt;
  M.eclats = M.eclats.filter((e) => e.vie > 0);
  for (const b of M.bulles) b.vie -= dt;
  M.bulles = M.bulles.filter((b) => b.vie > 0);
  M.flash = Math.max(0, M.flash - dt * 2);
  M.rouge = Math.max(0, M.rouge - dt * 0.8);
}

function camera(dt) {
  const j = M.joueur, cible = j.vehicule || j;
  const k = j.vehicule ? 0.55 : 0.25;
  const tx = cible.x + (cible.vx || 0) * k, ty = cible.y + (cible.vy || 0) * k;
  const c = M.camera;
  const lissage = 1 - Math.exp(-dt * 5);
  const ox = c.x, oy = c.y;
  c.x += (tx - c.x) * lissage; c.y += (ty - c.y) * lissage;
  if (c.vise) { c.x += (c.vise.x - c.x) * 0.08; c.y += (c.vise.y - c.y) * 0.08; }
  c.vx = (c.x - ox) / dt; c.vy = (c.y - oy) / dt;
  c.secousse *= Math.exp(-dt * 7);
  c.sx = (H() - 0.5) * c.secousse; c.sy = (H() - 0.5) * c.secousse;
}

function dedans() {
  const j = M.joueur, e = j.vehicule || j;
  const b = batimentEn(e.x, e.y);
  M.dedans = b && b.interieur ? b : null;
}

/* ---------- Les lumières qui bougent ---------- */
function lumieres() {
  const l = [];
  for (const v of M.vehicules) {
    if (v.detruit) { continue; }
    const c = Math.cos(v.ang), s = Math.sin(v.ang);
    if (v.conducteur || v.allume) l.push({ x: v.x + c * v.L * 0.45, y: v.y + s * v.L * 0.45, ang: v.ang, r: 130, c: 'os', i: 0.85, cone: 1 });
    if (v.frein && v.conducteur) l.push({ x: v.x - c * v.L * 0.5, y: v.y - s * v.L * 0.5, r: 16, c: 'os', i: 0.35 });
    if (v.gyro && v.alerte) { const p = Math.floor(M.t * 8) % 2; l.push({ x: v.x - s * (p ? 8 : -8), y: v.y + c * (p ? 8 : -8), r: 60, c: 'vert', i: 0.9 }); }
    if (v.feu > 0) l.push({ x: v.x, y: v.y, r: 50 + H() * 10, c: 'os', i: 0.9 });
  }
  for (const p of M.persos) if (p.drone && !p.mort) l.push({ x: p.x + 6, y: p.y + 20, r: 46, c: 'blanc', i: 0.8 });
  for (const b of M.bougies || []) l.push({ x: b.x, y: b.y, r: 20, c: 'os', i: 0.45 + Math.sin(M.t * 9 + b.x) * 0.08 });
  const j = M.joueur;
  if (j) { const e = j.vehicule || j; l.push({ x: e.x, y: e.y, r: 84, c: 'sombre', i: 0.55 }); }
  for (const f of M.flashs) l.push({ x: f.x, y: f.y, r: f.r, c: f.c, i: f.i * (f.vie / f.max) });
  for (const p of M.particules) if (p.type === 'feu' && H() < 0.3) l.push({ x: p.x, y: p.y, r: 26, c: 'os', i: 0.4 });
  M.lumieres = l;
}

/* ---------- Le temps qu'il fait : jamais beau ---------- */
const ETATS = {
  sec: { pluie: 0, brouillard: 0.06, ambiance: [64, 66, 74], vent: -0.1 },
  nuageux: { pluie: 0, brouillard: 0.16, ambiance: [60, 62, 70], vent: -0.2 },
  bruine: { pluie: 0.3, brouillard: 0.2, ambiance: [62, 64, 72], vent: -0.2 },
  pluie: { pluie: 0.8, brouillard: 0.12, ambiance: [58, 60, 68], vent: -0.35 },
  averse: { pluie: 1.0, brouillard: 0.18, ambiance: [52, 54, 62], vent: -0.6 },
  orage: { pluie: 1.0, brouillard: 0.1, ambiance: [46, 48, 56], vent: -0.9, eclairs: 1 },
  brouillard: { pluie: 0.15, brouillard: 0.45, ambiance: [66, 68, 74], vent: -0.1 },
  aube: { pluie: 0, brouillard: 0.2, ambiance: [150, 140, 128], vent: 0 }
};
let tMeteo = 50;
function meteo(dt) {
  const m = M.meteo;
  tMeteo -= dt;
  if (tMeteo <= 0 && !M.aube) {
    tMeteo = 80 + H() * 110;
    // des nuits sèches, des nuits de brouillard, et quand il pleut, il pleut
    const l = ['sec', 'sec', 'sec', 'nuageux', 'nuageux', 'brouillard', 'bruine', 'pluie', 'pluie', 'averse', 'orage'];
    m.etat = l[Math.floor(H() * l.length)];
  }
  if (M.meteoForcee) m.etat = M.meteoForcee;
  if (M.aube) m.etat = 'aube';
  const c = ETATS[m.etat];
  const k = 1 - Math.exp(-dt * 0.4);
  m.pluie += (c.pluie - m.pluie) * k; m.brouillard += (c.brouillard - m.brouillard) * k; m.vent += (c.vent - m.vent) * k;
  for (let i = 0; i < 3; i++) m.ambiance[i] += (c.ambiance[i] * (M.panne ? 0.7 : 1) - m.ambiance[i]) * k;
  m.mouille = Math.max(0.15, Math.min(1, m.mouille + (m.pluie > 0.2 ? dt * 0.1 : -dt * 0.006)));
  m.eclair = Math.max(0, m.eclair - dt * 5);
  if (c.eclairs && H() < dt * 0.08) { m.eclair = 1; bus.emit('eclair'); }
}

// trois canaux de parole : la scène (interface narrative), l'aparté des personnages de l'histoire (sous-titre
// narratif, jamais une bulle), et les bulles des passants. histoire.js branche le canal narratif ici.
export const paroles = { aparte: null };
const PERSONNAGES = new Set(['architecte', 'ivanka', 'courtier', 'comptable', 'fantome', 'president', 'liquidateur', 'sacha', 'odile']);
export function bulle(p, texte, duree = 3.2) {
  if (!p || p.mort || p.aTerre) return;
  if ((p === M.joueur || p.compagnon || PERSONNAGES.has(p.type)) && paroles.aparte) { paroles.aparte(p, texte); return; }
  if (M.scene) return; // pendant une scène, la rue se tait
  M.bulles = M.bulles.filter((b) => b.p !== p); M.bulles.push({ p, texte, vie: duree });
}
export { lieux, LOOKS, MODELES };
