/* Les cerveaux : passants, gens de la rue, conducteurs, agents du CAC 40, compagnons, cibles.
   Pour traquer le joueur dans les rues, on garde deux cartes des distances (à pied, en voiture)
   autour de lui, recalculées en continu : il suffit de descendre la pente pour le rejoindre. */
import { TS, L, HT, T, tuile, solideCase, roulable, marchable, idx, noeuds, aretes } from './carte.js';
import { M, autour, estVehicule, voit, blesser, bus, bulle, obstacles, entrer, sortir } from './monde.js';
import { deplacer } from './persos.js';
import { tirer, ARMES } from './armes.js';
import { vitesse, avancee } from './vehicules.js';
import { H, clamp, angleDiff, dist } from './util.js';
import { REPLIQUES } from './textes.js';
import { MENACE, pisteChaude } from './menace.js';
import { pointAccessible } from './acces.js';

/* ---------- Cartes des distances ---------- */
const FEN = 112;
export const champs = { pied: { d: new Uint16Array(FEN * FEN), ox: 0, oy: 0, t: -1 }, roue: { d: new Uint16Array(FEN * FEN), ox: 0, oy: 0, t: -1 } };
const file = new Int32Array(FEN * FEN);
function calculer(ch, cx, cy, ok) {
  ch.ox = cx - FEN / 2; ch.oy = cy - FEN / 2;
  ch.d.fill(65535);
  const sx = cx - ch.ox, sy = cy - ch.oy;
  let a = 0, b = 0;
  ch.d[sy * FEN + sx] = 0; file[b++] = sy * FEN + sx;
  while (a < b) {
    const k = file[a++], x = k % FEN, y = (k / FEN) | 0, d = ch.d[k] + 1;
    for (let n = 0; n < 4; n++) {
      const nx = x + (n === 0 ? 1 : n === 1 ? -1 : 0), ny = y + (n === 2 ? 1 : n === 3 ? -1 : 0);
      if (nx < 0 || ny < 0 || nx >= FEN || ny >= FEN) continue;
      const kk = ny * FEN + nx;
      if (ch.d[kk] !== 65535) continue;
      if (!ok(tuile(nx + ch.ox, ny + ch.oy))) continue;
      ch.d[kk] = d; file[b++] = kk;
    }
  }
}
let tChamps = 0, bascule = 0;
export function majChamps(dt) {
  tChamps -= dt;
  if (tChamps > 0) return;
  tChamps = 0.18;
  const j = M.joueur, e = j.vehicule || j;
  const tx = Math.floor(e.x / TS), ty = Math.floor(e.y / TS);
  bascule ^= 1;
  if (bascule) calculer(champs.pied, tx, ty, (t) => t !== T.VIDE && t !== T.EAU && t !== T.MUR && t !== T.BATI);
  else calculer(champs.roue, tx, ty, roulable);
}
export function distanceChamp(ch, x, y) {
  const tx = Math.floor(x / TS) - ch.ox, ty = Math.floor(y / TS) - ch.oy;
  if (tx < 0 || ty < 0 || tx >= FEN || ty >= FEN) return 65535;
  return ch.d[ty * FEN + tx];
}
// le point vers lequel marcher : on descend la pente sur quelques cases (sens = -1 pour fuir)
export function pente(ch, x, y, pas = 3, sens = 1) {
  let tx = Math.floor(x / TS) - ch.ox, ty = Math.floor(y / TS) - ch.oy;
  if (tx < 0 || ty < 0 || tx >= FEN || ty >= FEN) return null;
  let d = ch.d[ty * FEN + tx];
  if (d === 65535) return null;
  for (let s = 0; s < pas; s++) {
    let meilleur = null, md = d;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const nx = tx + dx, ny = ty + dy;
      if (nx < 0 || ny < 0 || nx >= FEN || ny >= FEN) continue;
      const nd = ch.d[ny * FEN + nx];
      if (nd === 65535) continue;
      // en diagonale, il faut que les deux côtés soient libres (pas de coin de mur coupé)
      if (dx && dy && (ch.d[ty * FEN + nx] === 65535 || ch.d[ny * FEN + tx] === 65535)) continue;
      if (sens > 0 ? nd < md : nd > md) { md = nd; meilleur = [nx, ny]; }
    }
    if (!meilleur) break;
    [tx, ty] = meilleur; d = md;
  }
  return [(tx + ch.ox + 0.5) * TS, (ty + ch.oy + 0.5) * TS];
}

/* ---------- Paroles ---------- */
// les personnages de l'histoire ont leurs propres mots : ils ne crient pas « Maman ! » comme un passant, et Sacha
// ne récite pas le règlement des agents
const NOMMES = new Set(['architecte', 'ivanka', 'sacha', 'courtier', 'odile', 'liquidateur', 'comptable', 'fantome', 'president', 'huissier', 'duchesse', 'prophete', 'sablier', 'awa']);
export function dire(p, cat, force) {
  if (!cat.startsWith('compagnon') && (NOMMES.has(p.type) || p.nomme || (p.nom && p.faction !== 'cac40'))) return;
  if (!force && p.tParole && M.t - p.tParole < 7) return;
  const l = REPLIQUES[cat];
  if (!l || !l.length) return;
  p.tParole = M.t;
  const texte = l[Math.floor(H() * l.length)];
  bulle(p, texte);
  bus.emit('parole', { p, texte, cat });
}

/* ---------- Les piétons ---------- */
const PREFERE = new Set([T.TROTTOIR, T.PAVES, T.QUAI, T.HERBE, T.PARKING, T.SOL, T.PORTE, T.SABLE, T.PASSAGE]);
export function majPieton(p, dt) {
  const ia = p.ia;
  if (!ia) return;
  if (p.renverse > 0) return;
  if (p.etourdi > 0) { p.etourdi -= dt; return; }
  p.recul = Math.max(0, p.recul - dt * 4);
  p.coup = Math.max(0, (p.coup || 0) - dt);
  p.cadence = Math.max(0, (p.cadence || 0) - dt);
  if (p.drone) return p.planer ? planer(p, dt) : drone(p, dt);
  if (p.retraite) { const pt = pente(champs.pied, p.x, p.y, 3, -1); if (pt) marcherVers(p, pt[0], pt[1], p.vitesse, dt); return; }
  switch (ia.mode) {
    case 'flane': return flaner(p, dt);
    case 'attend': return attendre(p, dt);
    case 'allonge': return allonge(p, dt);
    case 'fuit': return fuir(p, dt);
    case 'combat': return combat(p, dt);
    case 'compagnon': return compagnon(p, dt);
    case 'quemande': return quemander(p, dt);
    case 'aller': return aller(p, dt);
    case 'immobile': return immobile(p, dt);
    case 'cible': return cible(p, dt);
    case 'arrestation': return arrestation(p, dt);
    default: return null;
  }
}
function marcherVers(p, x, y, v, dt) {
  const a = Math.atan2(y - p.y, x - p.x);
  p.ang += angleDiff(p.ang, a) * Math.min(1, dt * 10);
  deplacer(p, Math.cos(a) * v, Math.sin(a) * v, dt, obstacles);
}
function joueurEntite() { const j = M.joueur; return j.vehicule || j; }
// aller quelque part sans traverser les murs : tout droit si c'est en vue, sinon par un petit chemin
// calculé sur la grille (largeur d'abord, autour des deux points), gardé une seconde
function allerVers(p, x, y, v, dt) {
  if (voit(p.x, p.y, x, y)) { p.ia.chemin = null; marcherVers(p, x, y, v, dt); return; }
  const ia = p.ia;
  const cle = Math.floor(x / TS) + ',' + Math.floor(y / TS);
  if (!ia.chemin || ia.chemin.cle !== cle || M.t - ia.chemin.t > 1) ia.chemin = { cle, t: M.t, pas: chemin(p.x, p.y, x, y) };
  const pts = ia.chemin.pas;
  if (!pts || !pts.length) { marcherVers(p, x, y, v, dt); return; }
  // le point le plus loin du chemin qu'on voit déjà : on coupe les angles sans rien traverser
  let cible = pts[0];
  for (let i = Math.min(pts.length - 1, 8); i >= 0; i--) if (voit(p.x, p.y, pts[i][0], pts[i][1])) { cible = pts[i]; break; }
  if (Math.hypot(cible[0] - p.x, cible[1] - p.y) < 5 && pts.length > 1) pts.shift();
  marcherVers(p, cible[0], cible[1], v, dt);
}
function chemin(x0, y0, x1, y1) {
  const ax = Math.floor(x0 / TS), ay = Math.floor(y0 / TS), bx = Math.floor(x1 / TS), by = Math.floor(y1 / TS);
  const minx = Math.max(0, Math.min(ax, bx) - 10), miny = Math.max(0, Math.min(ay, by) - 10);
  const maxx = Math.min(L - 1, Math.max(ax, bx) + 10), maxy = Math.min(HT - 1, Math.max(ay, by) + 10);
  const w = maxx - minx + 1, h = maxy - miny + 1;
  if (w * h > 4000) return null;
  const prec = new Int32Array(w * h).fill(-1);
  const file = [(by - miny) * w + (bx - minx)];
  prec[file[0]] = file[0];
  for (let k = 0; k < file.length; k++) {
    const c = file[k], cx = c % w, cy = (c - cx) / w;
    if (cx + minx === ax && cy + miny === ay) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const n = ny * w + nx;
      if (prec[n] !== -1 || (solideCase(nx + minx, ny + miny) && !(nx + minx === ax && ny + miny === ay))) continue;
      prec[n] = c; file.push(n);
    }
  }
  let c = (ay - miny) * w + (ax - minx);
  if (prec[c] === -1) return null;
  const pts = [];
  while (prec[c] !== c && pts.length < 200) { c = prec[c]; const cx = c % w, cy = (c - cx) / w; pts.push([(cx + minx + 0.5) * TS, (cy + miny + 0.5) * TS]); }
  return pts;
}

function flaner(p, dt) {
  const ia = p.ia;
  ia.t -= dt;
  const crack = p.type === 'crack';
  if (ia.pause > 0) { ia.pause -= dt; p.bouge = false; if (crack && H() < dt * 0.3) { p.ang += (H() - 0.5) * 2; } return reagir(p, dt); }
  if (ia.t <= 0) { ia.t = (crack ? 1 : 3) + H() * (crack ? 2 : 6); ia.dir += (H() - 0.5) * (crack ? 3 : 1.2); if (H() < 0.25) ia.pause = 1 + H() * 3; }
  const v = p.vitesse * (crack ? 0.55 : 0.6);
  const ax = p.x + Math.cos(ia.dir) * 8, ay = p.y + Math.sin(ia.dir) * 8;
  const t = tuile(Math.floor(ax / TS), Math.floor(ay / TS));
  if (!PREFERE.has(t)) {
    // on ne traverse pas la route comme ça (sauf les crackheads, qui s'en foutent)
    if (!(crack && t === T.ROUTE && H() < 0.5)) { ia.dir += Math.PI * (0.5 + H()) * (H() < 0.5 ? 1 : -1); return; }
  }
  p.ang += angleDiff(p.ang, ia.dir) * Math.min(1, dt * 8);
  const x0 = p.x, y0 = p.y;
  deplacer(p, Math.cos(ia.dir) * v, Math.sin(ia.dir) * v, dt, obstacles);
  if (Math.hypot(p.x - x0, p.y - y0) < v * dt * 0.3) ia.dir += Math.PI * 0.7;
  reagir(p, dt);
}
function attendre(p, dt) {
  const ia = p.ia;
  // elle attend sur son bout de trottoir, fait quelques pas, revient
  if (!ia.cible || Math.hypot(ia.cible[0] - p.x, ia.cible[1] - p.y) < 3) {
    p.bouge = false;
    ia.t -= dt;
    if (ia.t <= 0) { ia.t = 3 + H() * 5; ia.cible = [ia.base.x + (H() - 0.5) * 30, ia.base.y + (H() - 0.5) * 30]; if (PREFERE.has(tuile(Math.floor(ia.cible[0] / TS), Math.floor(ia.cible[1] / TS))) === false) ia.cible = [ia.base.x, ia.base.y]; }
  } else marcherVers(p, ia.cible[0], ia.cible[1], 26, dt);
  reagir(p, dt);
}
function allonge(p, dt) {
  p.bouge = false;
  const j = M.joueur, e = joueurEntite();
  if (!j.vehicule && Math.hypot(e.x - p.x, e.y - p.y) < 26 && H() < dt * 0.8) dire(p, p.type === 'clodo' ? 'clodo' : 'crack');
}
bus.on('tir', ({ x, y }) => { M.dernierBruit = { x, y, t: M.t }; });
function immobile(p, dt) {
  p.bouge = false; reagir(p, dt);
  if (p.ia.regarde) p.ang = Math.atan2(p.ia.regarde.y - p.y, p.ia.regarde.x - p.x);
  // une sentinelle : elle fume, elle regarde ailleurs, et elle s'allume si on s'approche ou si on la touche
  if (p.ia.sentinelle) {
    const j = M.joueur;
    if (!p.ia.regarde && H() < dt * 0.4) p.ia.angBut = H() * 6.283;
    if (p.ia.angBut != null) p.ang += angleDiff(p.ang, p.ia.angBut) * Math.min(1, dt * 2);
    const d = Math.hypot(j.x - p.x, j.y - p.y);
    const b = M.dernierBruit, entendu = b && M.t - b.t < 0.6 && Math.hypot(b.x - p.x, b.y - p.y) < 260;
    const devant = Math.abs(angleDiff(p.ang, Math.atan2(j.y - p.y, j.x - p.x))) < 0.85;
    const court = Math.hypot(j.vx || 0, j.vy || 0) > 70 && d < p.ia.sentinelle * 1.3;
    if (p.pv < p.pvMax || d < 22 || court || (d < p.ia.sentinelle && devant && voit(p.x, p.y, j.x, j.y)) || M.alerteMission || entendu) { p.ia = { mode: 'combat', t: 0, reaction: 0.9 }; dire(p, 'agentTir'); }
  }
}
function fuir(p, dt) {
  const ia = p.ia;
  ia.t -= dt;
  if (ia.t <= 0) { p.ia = { mode: p.type === 'tapin' ? 'attend' : 'flane', t: 0, dir: H() * 6.3, base: ia.base || { x: p.x, y: p.y }, pause: 0 }; return; }
  const d = ia.danger || joueurEntite();
  let a = Math.atan2(p.y - d.y, p.x - d.x) + Math.sin(M.t * 2 + p.id) * 0.4;
  const ax = p.x + Math.cos(a) * 10, ay = p.y + Math.sin(a) * 10;
  if (solideCase(Math.floor(ax / TS), Math.floor(ay / TS))) a += 1.6 * (p.id % 2 ? 1 : -1);
  p.ang += angleDiff(p.ang, a) * Math.min(1, dt * 10);
  deplacer(p, Math.cos(a) * p.vitesse * 1.85, Math.sin(a) * p.vitesse * 1.85, dt, obstacles);
  if (H() < dt * 0.6) dire(p, 'panique');
}
// le crackhead qui te colle pour une pièce
function quemander(p, dt) {
  const j = M.joueur, e = joueurEntite();
  const d = Math.hypot(e.x - p.x, e.y - p.y);
  p.ia.t -= dt;
  if (j.vehicule || d > 140 || p.ia.t <= 0) { p.ia = { mode: 'flane', t: 0, dir: H() * 6.3, pause: 0 }; return; }
  if (d > 18) marcherVers(p, e.x, e.y, p.vitesse * 1.1, dt); else { p.bouge = false; p.ang = Math.atan2(e.y - p.y, e.x - p.x); }
  if (H() < dt * 0.5) dire(p, 'crack');
}
// réactions : un flingue braqué, un tir, une voiture qui fonce
function reagir(p, dt) {
  // un garde, un agent de mission : il tient son poste, il ne fuit pas comme un passant devant une arme
  if (p.mission && p.faction !== 'civil') return;
  const j = M.joueur, e = joueurEntite();
  const d = Math.hypot(e.x - p.x, e.y - p.y);
  if (d > 160) return;
  // les gens d'une scène de rue ont leur texte ; les agents ne fuient pas une arme, ils y répondent
  if (p.evenement) return;
  if (!j.vehicule && j.arme && j.arme !== 'poing' && d < 70 && j.vise && H() < dt * 2) {
    if (p.type === 'costard' && H() < 0.3) { dire(p, 'costard'); M.flashs.push({ x: p.x, y: p.y, r: 30, c: 'blanc', i: 1, vie: 0.08, max: 0.08 }); return; }
    p.ia = { mode: 'fuit', t: 4 + H() * 3, danger: { x: e.x, y: e.y }, base: p.ia.base };
    return;
  }
  if (d < 30 && !j.vehicule && H() < dt * 0.25 && !p.evenement) {
    if (p.type === 'tapin') dire(p, 'tapin');
    else if (p.type === 'crack' && H() < 0.5) { p.ia = { mode: 'quemande', t: 12, base: p.ia.base }; dire(p, 'crack', true); }
    else if (p.type === 'fetard') dire(p, 'fetard');
    else if (p.type === 'costard') dire(p, 'costard');
    else dire(p, 'passant');
  }
  if (j.vehicule && d < 50 && vitesse(j.vehicule) < 25 && p.type === 'tapin' && H() < dt * 0.5) dire(p, 'tapinVoiture');
}
export function alerter(x, y, rayon, cause) {
  for (const p of autour(x, y, rayon, (e) => !estVehicule(e) && !e.mort && e.faction === 'civil' && e.ia)) {
    if (p.ia.mode === 'fuit') continue;
    // les gens d'une mission gardent leur rôle : une cible entend le coup de feu et file vers sa voiture, les autres ne bougent pas
    if (p.mission) { if (p.ia.mode === 'cible') p.ia.alerte = true; continue; }
    if (p.type === 'costard' && H() < 0.25) { dire(p, 'costard'); continue; }
    if (p.allonge) { p.allonge = false; p.type = 'clodo'; }
    p.ia = { mode: 'fuit', t: 5 + H() * 4, danger: { x, y }, base: p.ia.base };
    if (H() < 0.3) dire(p, 'panique');
  }
}

/* ---------- Combat à pied (agents, hommes de main, compagnons armés) ---------- */
function ennemiDe(p) {
  if (p.faction === 'allie') {
    // en infiltration, un compagnon ne tire pas le premier
    if (M.discretion) return null;
    // un compagnon vise ceux qui visent le joueur : pas une patrouille au calme, pas un garde qui fume. Sinon
    // l'Architecte, à la sortie du Siège, ouvrait le feu sur des agents qui ne lui demandaient rien, et mourait.
    let meilleur = null, md = 220;
    const hostile = (e) => (e.ia && (e.ia.mode === 'combat' || e.ia.alerte)) || (e.faction === 'cac40' && MENACE.niveau > 0 && !e.mission) || e.ia && e.ia.cibleForcee === p;
    for (const q of autour(p.x, p.y, 220, (e) => !estVehicule(e) && !e.mort && (e.faction === 'cac40' || e.faction === 'ennemi') && !e.invisible && hostile(e))) {
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d < md && voit(p.x, p.y, q.x, q.y)) { md = d; meilleur = q; }
    }
    return meilleur;
  }
  if (p.ia.cibleForcee && !p.ia.cibleForcee.mort) return p.ia.cibleForcee;
  const j = M.joueur;
  // un ennemi tire aussi sur le compagnon s'il est plus près
  let c = j.vehicule || j;
  for (const q of M.persos) if (q.faction === 'allie' && !q.mort && !q.vehicule && Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(c.x - p.x, c.y - p.y) * 0.6) c = q;
  return c;
}
function combat(p, dt) {
  const ia = p.ia;
  // on ne tire pas sur un mort : on baisse l'arme, on regarde
  if (M.joueur.mort && p.faction !== 'allie') { p.bouge = false; return; }
  const c = ennemiDe(p);
  if (!c) { if (p.faction === 'allie') return; ia.mode = 'flane'; return; }
  const d = Math.hypot(c.x - p.x, c.y - p.y);
  const vue = voit(p.x, p.y, c.x, c.y);
  const arme = ARMES[p.arme] || ARMES.poing;
  const portee = arme.melee ? 14 : arme.roquette ? 260 : arme.plombs ? 110 : 200;
  ia.t = (ia.t || 0) - dt;
  // le moral : blessé, il cherche un abri ; à bout, il fuit
  if (!ia.sous && p.pv < p.pvMax * 0.55 && H() < dt * 0.6 && !p.boss) ia.sous = 'couvert';
  if (p.pv < p.pvMax * 0.25 && !p.boss && !p.jamaisFuir && H() < dt * 0.4) { ia.sous = 'fuite'; }
  if (ia.sous === 'fuite') {
    const pt = pente(champs.pied, p.x, p.y, 3, -1);
    if (pt) marcherVers(p, pt[0], pt[1], p.vitesse * 1.6, dt);
    if (H() < dt * 0.4) dire(p, 'agentFuit');
    return;
  }
  if (ia.sous === 'couvert') {
    if (!ia.abri || ia.t <= 0) { ia.abri = abri(p, c); ia.t = 2 + H() * 2.5; if (!ia.abri) ia.sous = null; }
    if (ia.abri) {
      if (Math.hypot(ia.abri[0] - p.x, ia.abri[1] - p.y) > 3) marcherVers(p, ia.abri[0], ia.abri[1], p.vitesse * 1.5, dt);
      else { p.bouge = false; p.ang = Math.atan2(c.y - p.y, c.x - p.x); if (ia.t < 0.8) ia.sous = 'sortie'; }
      if (p.arme && vue && H() < dt * 2) tirerSur(p, c, dt);
      return;
    }
  }
  if (ia.sous === 'sortie' && ia.t <= 0) { ia.sous = H() < 0.5 ? 'couvert' : null; ia.t = 2; }
  // perdu de vue : un agent du CAC 40 ne sait pas où tu es ; il va voir là où tu étais, puis il cherche autour
  if (p.faction === 'cac40' && !vue && !pisteChaude() && MENACE.derniere) {
    const r = MENACE.derniere;
    if (Math.hypot(r.x - p.x, r.y - p.y) > 20) allerVers(p, r.x, r.y, p.vitesse * 1.2, dt);
    else { p.bouge = false; p.ang += dt * 1.5; }
    return;
  }
  // s'approcher par les rues, puis tenir la distance et tirer
  if (!vue || d > portee) {
    const ch = p.faction === 'allie' ? null : champs.pied;
    const pt = ch ? pente(ch, p.x, p.y, 3) : [c.x, c.y];
    if (pt) marcherVers(p, pt[0], pt[1], p.vitesse * (d > 160 ? 1.5 : 1.1), dt);
    else marcherVers(p, c.x, c.y, p.vitesse, dt);
    return;
  }
  p.ang += angleDiff(p.ang, Math.atan2(c.y - p.y, c.x - p.x)) * Math.min(1, dt * (p.boss ? 8 : 5));
  // un pas de côté de temps en temps : on ne reste pas planté
  ia.lat = ia.lat || (H() < 0.5 ? 1 : -1);
  if (H() < dt * 0.5) ia.lat *= -1;
  const recule = d < portee * 0.4 && !arme.melee ? -1 : 0;
  const a = p.ang + (Math.PI / 2) * ia.lat;
  deplacer(p, Math.cos(a) * 18 + Math.cos(p.ang) * 30 * recule, Math.sin(a) * 18 + Math.sin(p.ang) * 30 * recule, dt, obstacles);
  if (arme.melee) { if (d < 14 && p.cadence <= 0) { p.cadence = arme.cadence * 1.6; p.coup = 0.15; blesser(c, arme.degats * (p.force || 1), p, 'coup'); } else if (d >= 14) marcherVers(p, c.x, c.y, p.vitesse * 1.3, dt); return; }
  tirerSur(p, c, dt);
}
// trop de monde qui tire en même temps, c'est illisible et injouable : à chaque instant, seuls les trois tireurs
// à pied les plus proches (et les chefs) ont le droit de viser Mercure ; les autres se placent et attendent leur tour
const MAX_TIREURS = 3;
let tJetons = -1, jetons = new Set();
function aLeJeton(p) {
  if (p.boss || p.faction === 'allie') return true;
  if (M.t - tJetons > 0.5 || M.t < tJetons) {
    tJetons = M.t;
    const e = joueurEntite();
    const l = [];
    for (const q of M.persos) if (!q.mort && !q.drone && !q.vehicule && q.arme && q.ia && q.ia.mode === 'combat' && q.faction !== 'allie' && q.faction !== 'civil') l.push([Math.hypot(q.x - e.x, q.y - e.y), q]);
    l.sort((a, b) => a[0] - b[0]);
    jetons = new Set(l.slice(0, MAX_TIREURS).map((x) => x[1]));
  }
  return jetons.has(p);
}
function tirerSur(p, c, dt) {
  const ia = p.ia;
  if ((c === M.joueur || c.conducteur === M.joueur) && !aLeJeton(p)) return;
  // après une reprise, un répit : personne ne tire sur Mercure le temps qu'il se mette à couvert
  if ((M.treve || 0) > M.t && (c === M.joueur || c.conducteur === M.joueur || c.compagnon)) return;
  ia.reaction = (ia.reaction == null ? 0.7 + H() * 0.8 : ia.reaction) - dt;
  if (ia.reaction > 0 || p.cadence > 0 || p.rechargement > 0) { if (p.rechargement > 0) { p.rechargement -= dt; if (p.rechargement <= 0) remplir(p); } return; }
  const arme = ARMES[p.arme];
  const m = p.armes[p.arme] || (p.armes[p.arme] = { chargeur: arme.chargeur, reserve: 999 });
  if (m.chargeur <= 0) { p.rechargement = arme.recharge * 1.2; return; }
  // on vise là où la cible va être
  const tvol = Math.hypot(c.x - p.x, c.y - p.y) / (arme.vitesse || 600);
  const ax = c.x + (c.vx || 0) * tvol, ay = c.y + (c.vy || 0) * tvol;
  const surJoueur = c === M.joueur || (c.conducteur && c.conducteur === M.joueur);
  // contre le joueur, on vise moins bien quand il bouge, et le premier tir rate souvent
  const bouge = Math.hypot(c.vx || 0, c.vy || 0) > 20;
  const precision = (p.precision || 0.7) * (c.vehicule || c.mod ? 0.9 : 1) * (surJoueur ? (bouge ? 0.42 : 0.6) * (ia.premier ? 1 : 0.6) * (M.secoursPrecision || 1) : 1);
  ia.premier = true;
  const r = tirer(M, p, Math.atan2(ay - p.y, ax - p.x), { precision });
  if (r && r.bruit) bus.emit('tir', { tireur: p, x: r.x, y: r.y, arme: p.arme });
  p.cadence = arme.cadence * (p.boss ? 1.5 : surJoueur ? 2.5 : 1.6) * (0.8 + H() * 0.5);
  if (H() < 0.05) dire(p, p.faction === 'allie' ? 'compagnonCombat' : 'agentTir');
}
function remplir(p) { const a = ARMES[p.arme]; if (p.armes[p.arme]) p.armes[p.arme].chargeur = a.chargeur; }
// un abri : une case libre collée à un mur, que la cible ne voit pas
function abri(p, c) {
  const tx = Math.floor(p.x / TS), ty = Math.floor(p.y / TS);
  let meilleur = null, md = 1e9;
  for (let dy = -6; dy <= 6; dy++)
    for (let dx = -6; dx <= 6; dx++) {
      const x = tx + dx, y = ty + dy;
      if (solideCase(x, y)) continue;
      const colle = solideCase(x + 1, y) || solideCase(x - 1, y) || solideCase(x, y + 1) || solideCase(x, y - 1);
      if (!colle) continue;
      const px = (x + 0.5) * TS, py = (y + 0.5) * TS;
      if (voit(c.x, c.y, px, py)) continue;
      const d = Math.hypot(dx, dy) + Math.hypot(px - c.x, py - c.y) * 0.01;
      if (d < md) { md = d; meilleur = [px, py]; }
    }
  return meilleur;
}
// niveaux 1 et 2 : on veut t'attraper, pas te tuer
function arrestation(p, dt) {
  const j = M.joueur, e = joueurEntite();
  const d = Math.hypot(e.x - p.x, e.y - p.y);
  if (j.vehicule) {
    // la portière : s'il ne repart pas, ils l'en sortent
    if (d < 20 && vitesse(j.vehicule) < 30) { p.bouge = false; p.ang = Math.atan2(e.y - p.y, e.x - p.x); bus.emit('agrippe', { p, dt, voiture: true }); if (H() < dt) dire(p, 'arrestation'); return; }
    const pt = d < 120 && voit(p.x, p.y, e.x, e.y) ? [e.x, e.y] : pente(champs.pied, p.x, p.y, 3);
    if (pt) marcherVers(p, pt[0], pt[1], p.vitesse * 1.45, dt);
    return;
  }
  if (d < 11) { p.bouge = false; p.ang = Math.atan2(e.y - p.y, e.x - p.x); bus.emit('agrippe', { p, dt }); if (H() < dt) dire(p, 'arrestation'); return; }
  const pt = voit(p.x, p.y, e.x, e.y) && d < 120 ? [e.x, e.y] : pente(champs.pied, p.x, p.y, 3);
  if (pt) marcherVers(p, pt[0], pt[1], p.vitesse * 1.45, dt);
  if (H() < dt * 0.3) dire(p, 'arrestation');
}
function aller(p, dt) {
  const ia = p.ia;
  if (!ia.cible) return;
  // une destination murée : on vise la case atteignable la plus proche, une fois pour toutes
  if (!ia.verifie) { ia.verifie = true; const c = pointAccessible(ia.cible); if (c && c !== ia.cible) ia.cible = { x: c.x, y: c.y }; }
  const d = Math.hypot(ia.cible.x - p.x, ia.cible.y - p.y);
  if (d < 4) { p.bouge = false; if (ia.ensuite) p.ia = ia.ensuite; return; }
  // pas de progrès : on oublie le chemin et on fait un pas de côté ; au bout de 15 s, on renonce proprement
  // (au lieu de pousser contre un mur jusqu'à la fin des temps)
  if (ia.meilleur == null || d < ia.meilleur - 3) { ia.meilleur = d; ia.tSans = 0; }
  else ia.tSans = (ia.tSans || 0) + dt;
  if (ia.tSans > 4 && !(ia.cote > 0)) { ia.chemin = null; ia.cote = 0.8; ia.coteAng = (p.ang || 0) + (H() < 0.5 ? 1.6 : -1.6); }
  if (ia.cote > 0) { ia.cote -= dt; marcherVers(p, p.x + Math.cos(ia.coteAng) * 20, p.y + Math.sin(ia.coteAng) * 20, ia.vitesse || p.vitesse, dt); if (ia.cote <= 0) ia.tSans = Math.min(ia.tSans, 2); return; }
  if (ia.tSans > 15) { bus.emit('qa', { msg: 'piéton bloqué 15 s, il renonce à sa destination (' + (p.type || '?') + ')', x: p.x, y: p.y }); p.bouge = false; p.ia = ia.ensuite || { mode: 'immobile', base: { x: p.x, y: p.y } }; return; }
  allerVers(p, ia.cible.x, ia.cible.y, ia.vitesse || p.vitesse, dt);
}
// une cible de contrat : tranquille tant qu'on ne l'a pas repérée, puis elle fuit ou se bat
function cible(p, dt) {
  const ia = p.ia;
  const e = joueurEntite();
  const d = Math.hypot(e.x - p.x, e.y - p.y);
  if (!ia.alerte && (d < (ia.vue || 70) && voit(p.x, p.y, e.x, e.y) || p.pv < p.pvMax)) { ia.alerte = true; bus.emit('cibleAlerte', { p }); dire(p, ia.cri || 'cible', true); }
  if (!ia.alerte) { p.bouge = false; if (ia.regarde) p.ang = Math.atan2(ia.regarde.y - p.y, ia.regarde.x - p.x); return; }
  if (ia.vehicule && !p.vehicule && !ia.vehicule.detruit) {
    const v = ia.vehicule;
    if (Math.hypot(v.x - p.x, v.y - p.y) < v.L / 2 + 9) { entrer(p, v); v.ia = { mode: 'fuite', t: 0 }; return; }
    allerVers(p, v.x, v.y, p.vitesse * 1.7, dt); return;
  }
  if (p.arme) { p.ia = { mode: 'combat', t: 0 }; return; }
  p.ia.mode = 'fuit'; p.ia.t = 30; p.ia.danger = e;
}

/* ---------- Compagnons : l'Architecte, Ivanka ---------- */
function compagnon(p, dt) {
  const ia = p.ia, j = M.joueur;
  if (p.aTerre) { p.bouge = false; return; }
  // monter avec le joueur
  if (j.vehicule && !p.vehicule) {
    const v = j.vehicule;
    if (Math.hypot(v.x - p.x, v.y - p.y) < v.L / 2 + 10 && vitesse(v) < 40) { entrer(p, v, 'passager'); bus.emit('compagnonMonte', { p, v }); return; }
    if (Math.hypot(v.x - p.x, v.y - p.y) > 160) { ia.attendVoiture = true; }
    allerVers(p, v.x, v.y, p.vitesse * 1.7, dt);
    return;
  }
  if (ia.attendre) { p.bouge = false; const en = ennemiDe(p); if (en && p.arme) { p.ang = Math.atan2(en.y - p.y, en.x - p.x); tirerSur(p, en, dt); } return; }
  const en = p.arme ? ennemiDe(p) : null;
  if (en && Math.hypot(en.x - p.x, en.y - p.y) < 200) {
    p.ang += angleDiff(p.ang, Math.atan2(en.y - p.y, en.x - p.x)) * Math.min(1, dt * 6);
    tirerSur(p, en, dt);
    const d = Math.hypot(j.x - p.x, j.y - p.y);
    if (d > 60) { const pt = pente(champs.pied, p.x, p.y, 2); if (pt) marcherVers(p, pt[0], pt[1], p.vitesse * 1.3, dt); }
    return;
  }
  const d = Math.hypot(j.x - p.x, j.y - p.y);
  if (d > 26) {
    const pt = d < 90 && voit(p.x, p.y, j.x, j.y) ? [j.x - Math.cos(j.ang) * 14, j.y - Math.sin(j.ang) * 14] : pente(champs.pied, p.x, p.y, 3);
    if (pt) marcherVers(p, pt[0], pt[1], p.vitesse * (d > 70 ? 1.8 : 1.1), dt);
    // trop loin, perdu : il rattrape le coup
    if (d > 500) { p.x = j.x - Math.cos(j.ang) * 20; p.y = j.y - Math.sin(j.ang) * 20; }
  } else { p.bouge = false; p.ang += angleDiff(p.ang, j.ang) * Math.min(1, dt * 3); }
}

/* ---------- Drones du CAC 40 (niveau 4 et plus) ---------- */
function planer(p, dt) {
  const c = p.planer, k = 1 - Math.exp(-dt * 1.6);
  const tx = c.x + Math.cos(M.t * 0.9) * 3, ty = c.y + Math.sin(M.t * 1.3) * 2;
  p.x += (tx - p.x) * k; p.y += (ty - p.y) * k;
  if (c.regarde) p.ang = Math.atan2(c.regarde.y - p.y, c.regarde.x - p.x);
}
function drone(p, dt) {
  // un drone qui t'a perdu tourne au-dessus de ta dernière position connue
  const e = pisteChaude() || !MENACE.derniere ? joueurEntite() : MENACE.derniere;
  p.ia.a = (p.ia.a || H() * 6) + dt * 0.8;
  const tx = e.x + Math.cos(p.ia.a) * 70, ty = e.y + Math.sin(p.ia.a) * 70;
  const k = 1 - Math.exp(-dt * 2.2);
  p.x += (tx - p.x) * k; p.y += (ty - p.y) * k;
  p.ang = Math.atan2(e.y - p.y, e.x - p.x);
  p.cadence = Math.max(0, (p.cadence || 0) - dt);
  if (p.arme && !M.flotteSansTir && p.cadence <= 0 && pisteChaude() && (M.treve || 0) <= M.t && H() < dt * 3) {
    const r = tirer(M, p, p.ang, { precision: 0.55 });
    if (r) bus.emit('tir', { tireur: p, x: r.x, y: r.y, arme: p.arme });
    p.cadence = 1.1;
    if (p.armes[p.arme]) p.armes[p.arme].chargeur = 99;
  }
}

/* ---------- Conduite ---------- */
export function majConduite(v, dt) {
  const ia = v.ia;
  if (!ia) { v.cmd = { gaz: 0, dir: 0, frein: true }; return; }
  if (v.fige > 0) { v.fige -= dt; v.cmd = { gaz: 0, dir: 0, frein: true }; return; }
  if (v.conducteur && v.conducteur.mort) { v.cmd = { gaz: 0, dir: 0, frein: true }; return; }
  switch (ia.mode) {
    case 'circule': return circuler(v, dt);
    case 'poursuite': return poursuivre(v, dt);
    case 'fuite': return fuirEnVoiture(v, dt);
    case 'itineraire': return itineraire(v, dt);
    case 'arret': v.cmd = { gaz: 0, dir: 0, frein: true }; return;
    default: v.cmd = { gaz: 0, dir: 0, frein: true };
  }
}
function piloter(v, tx, ty, vitesseVoulue, dt, o = {}) {
  const a = Math.atan2(ty - v.y, tx - v.x);
  const ecart = angleDiff(v.ang, a);
  const vf = avancee(v);
  let gaz = vf < vitesseVoulue - 2 ? 1 : vf > vitesseVoulue + 6 ? -1 : 0;
  // virage serré à pleine vitesse : on lève le pied
  if (Math.abs(ecart) > 0.9 && vf > 120) gaz = -0.5;
  let dir = clamp(ecart * 2.6, -1, 1);
  if (o.marcheArriere) { gaz = -1; dir = -dir; }
  v.cmd = { gaz, dir, frein: !!o.frein || (Math.abs(ecart) > 1.4 && vf > 150 && !!o.derapage) };
}
// coincé contre un mur : marche arrière en braquant à l'opposé
function debloquer(v, dt) {
  const ia = v.ia;
  const vf = avancee(v);
  if (ia.recule > 0) { ia.recule -= dt; v.cmd = { gaz: -1, dir: ia.recDir, frein: false }; return true; }
  if (Math.abs(vf) < 8 && v.cmd.gaz > 0) { ia.bloque = (ia.bloque || 0) + dt; } else ia.bloque = 0;
  if (ia.bloque > 1.1) {
    ia.bloque = 0;
    // on compte les marches arrière ; si l'on n'a pas bougé de plus de 3 cases depuis la première, ce n'est pas
    // un mauvais créneau, c'est une boucle : on alterne le côté, puis on repart d'une voie proprement
    const ici = { x: v.x, y: v.y, t: M.t };
    if (!ia.manoeuvres || M.t - ia.manoeuvres.t > 25 || Math.hypot(v.x - ia.manoeuvres.x, v.y - ia.manoeuvres.y) > 48) ia.manoeuvres = { ...ici, n: 0 };
    ia.manoeuvres.n++;
    ia.recule = 0.9 + H() * 0.5;
    ia.recDir = ia.manoeuvres.n % 2 ? 1 : -1;
    if (ia.manoeuvres.n >= 3) { ia.manoeuvres.n = 0; ia.recule = 1.6; reprendreVoie(v); }
    return true;
  }
  return false;
}
// après une boucle de manœuvres : la voiture reprend la voie la plus proche dans son sens, et une voiture
// qui a une destination retient la rue où elle s'est coincée et passe par ailleurs
function reprendreVoie(v) {
  const ia = v.ia;
  if (ia.mode === 'circule') {
    if (ia.route) replanifier(v);
    const r = rueProche(v.x, v.y, v.ang);
    if (r && r.d < 60) { ia.arete = r.arete; ia.suivante = null; }
    ia.depasse = 0;
  }
  ia.boucles = (ia.boucles || 0) + 1;
}
// au carrefour : deux mouvements se coupent-ils ? (on roule à droite ; un angle positif tourne à droite)
function croise(a, b) {
  if (a.e === b.e) return false;                       // même file : c'est le suivi qui gère
  const ia = Math.atan2(a.e.b.y - a.e.a.y, a.e.b.x - a.e.a.x), ib = Math.atan2(b.e.b.y - b.e.a.y, b.e.b.x - b.e.a.x);
  const rel = Math.abs(angleDiff(ia, ib));
  const gA = a.tourne < -0.4, gB = b.tourne < -0.4, dA = a.tourne > 0.4, dB = b.tourne > 0.4;
  if (a.s === b.s) return true;                         // on vise la même rue : un seul à la fois
  if (rel < 0.5) return false;                          // même sens, deux files
  if (rel > 2.6) return gA !== gB;                      // face à face : seul un tourne-à-gauche coupe l'autre
  return !(dA && dB);                                   // perpendiculaires : se coupent, sauf deux tourne-à-droite
}
// faut-il céder ? à ceux déjà engagés ; sinon au rond-point, à l'anneau ; sinon le tourne-à-gauche cède ; sinon le plus proche passe
function doitCeder(v, moi) {
  const n = moi.n;
  // entrer sur le rond-point : on cède à tout ce qui tourne déjà et arrive vers nous, même de loin
  if (!moi.e.anneau && n.entrees.some((x) => x.anneau)) {
    for (const u of autour(n.x, n.y, 110, estVehicule)) {
      if (u === v || !u.ia || !u.ia.arete || !u.ia.arete.anneau || u.detruit || vitesse(u) < 8) continue;
      const vers = (n.x - u.x) * Math.cos(u.ang) + (n.y - u.y) * Math.sin(u.ang);
      if (vers > -6 && Math.hypot(n.x - u.x, n.y - u.y) < 105) return true;
    }
  }
  for (const u of autour(n.x, n.y, 120, estVehicule)) {
    const m = u.ia && u.ia.mvt;
    if (u === v || !m || m.n !== n || M.t - m.t > 0.25 || u.detruit || m.rouge) continue;
    if (!croise(moi, m)) continue;
    if (m.dedans) { if ((u.ia.arretT || 0) > 5) continue; return true; }
    // on attend depuis trop longtemps : on y va, en ne cédant plus qu'à ceux déjà engagés
    if ((v.ia.cede || 0) > 4) continue;
    const anA = !!moi.e.anneau, anU = !!m.e.anneau;
    if (anU !== anA) { if (anU) return true; continue; }
    const gA = moi.tourne < -0.4, gU = m.tourne < -0.4;
    if (gA !== gU) { if (gA) return true; continue; }
    if (vitesse(u) < 4 && m.reste > 40) continue;      // à l'arrêt loin du carrefour : il ne passe pas maintenant
    if (m.reste < moi.reste - 4 || (Math.abs(m.reste - moi.reste) <= 4 && u.id < v.id)) return true;
  }
  return false;
}
// la circulation : on suit sa voie, à droite, on s'arrête aux feux et derrière les autres
function circuler(v, dt) {
  const ia = v.ia;
  let e = ia.arete;
  if (!e) return;
  // jamais initialisée, la panique valait « undefined » : et « undefined <= 0 » est faux, donc ni feux, ni freinage, ni priorité
  if (ia.panique > 0) ia.panique -= dt; else ia.panique = 0;
  const ax = e.a.x, ay = e.a.y, bx = e.b.x, by = e.b.y;
  const lx = bx - ax, ly = by - ay, l = Math.hypot(lx, ly) || 1, ux = lx / l, uy = ly / l;
  const ox = -uy * e.decal * -1, oy = ux * e.decal; // à droite du sens de marche
  const rx = -uy, ry = ux;
  const pax = ax + rx * e.decal, pay = ay + ry * e.decal;
  const prog = (v.x - pax) * ux + (v.y - pay) * uy;
  void ox; void oy;
  // on vient de traverser un carrefour : tant qu'on n'en est pas sorti, on y compte encore
  if (ia.mvt && ia.mvt.n === e.a && prog < 34) { ia.mvt.t = M.t; ia.mvt.dedans = true; ia.mvt.rouge = false; }
  // la sortie de la ville : la voiture file dans le noir et disparaît
  if (e.b.bord && prog > l - 70) { v.supprimer = true; if (v.conducteur) v.conducteur.supprimer = true; return; }
  // on choisit la rue suivante avant d'arriver au carrefour : le clignotant, c'est dans la tête
  if (ia.suivante && ia.suivante.a !== e.b) ia.suivante = null;
  if (ia.recherche) {
    if (pisteChaude() && ia.prec) { v.ia = ia.prec; v.ia.bloque = 0; return; }
    if (ia.route && ia.route.fini) { ia.route = null; ia.fini = false; }
  }
  // un véhicule qui a une destination (la limousine qu'on file...) : la rue suivante est celle de l'itinéraire
  if (ia.route && !ia.route.fini) {
    const r = ia.route;
    // arrivé : sur la dernière rue, à hauteur de la destination, on se range et on coupe le moteur
    if (e === r.arete && prog >= r.prog - 10) { r.fini = true; ia.fini = true; }
    else if (!ia.suivante && prog > l - 90) ia.suivante = prochaineRue(e, r, ia);
  }
  if (ia.route && ia.route.fini) { ia.fini = true; v.cmd = { gaz: avancee(v) > 1 ? -1 : 0, dir: 0, frein: true }; ia.arretT = (ia.arretT || 0) + dt; return; }
  if (!ia.suivante && prog > l - 90 && ia.fuyard) {
    // qui fuit prend la rue qui l'éloigne le plus, et jamais la sortie de la ville s'il a le choix
    const c = joueurEntite();
    let choix = e.b.sorties.filter((s) => s.b !== e.a && !s.b.bord);
    if (!choix.length) choix = e.b.sorties;
    ia.suivante = choix.reduce((a, b) => (Math.hypot(b.b.x - c.x, b.b.y - c.y) > Math.hypot(a.b.x - c.x, a.b.y - c.y) ? b : a));
  }
  if (!ia.suivante && prog > l - 90) {
    const n = e.b;
    let choix = n.sorties.filter((s) => s.b !== e.a);
    if (!choix.length) choix = n.sorties;
    const tout = choix.filter((s) => Math.abs(angleDiff(Math.atan2(uy, ux), Math.atan2(s.b.y - s.a.y, s.b.x - s.a.x))) < 0.4);
    const pris = tout.length && H() < 0.55 ? tout : choix;
    ia.suivante = pris[Math.floor(H() * pris.length)] || choix[0];
  }
  if (prog > l - 6) { ia.arete = ia.suivante || e; ia.suivante = null; return; }
  const avance = Math.min(l, prog + 26 + Math.min(40, vitesse(v) * 0.2));
  let tx = pax + ux * avance, ty = pay + uy * avance;
  // dans le dernier bout, on vise déjà l'entrée de la rue suivante pour tourner rond
  const s2 = ia.suivante;
  let tourne = 0, ex = 0, ey = 0, dx2 = 0, dy2 = 0;
  if (s2) {
    const sx = s2.b.x - s2.a.x, sy = s2.b.y - s2.a.y, sl = Math.hypot(sx, sy) || 1;
    dx2 = sx / sl; dy2 = sy / sl;
    tourne = Math.abs(angleDiff(Math.atan2(uy, ux), Math.atan2(sy, sx)));
    // l'entrée réelle de la voie suivante : décalée à droite, et après la largeur de la rue qu'on quitte
    // (sans ça, sortir d'une avenue ou du rond-point obligeait à reculer à contresens)
    const entre = Math.max(e.decal, 8);
    ex = s2.a.x - dy2 * s2.decal + dx2 * entre; ey = s2.a.y + dx2 * s2.decal + dy2 * entre;
    if (l - prog < 70 && (ex - v.x) * ux + (ey - v.y) * uy < 6) { ia.arete = s2; ia.suivante = null; return; }
    if (l - prog < 34 && tourne > 0.3) { tx = ex + dx2 * 16; ty = ey + dy2 * 16; }
  }
  let voulue = Math.min(e.vit, v.mod.vmax * 0.6) * (ia.panique > 0 ? 1.5 : 1);
  if (ia.vitesseMax) voulue = Math.min(voulue, ia.vitesseMax);
  // on ralentit avant de tourner, d'autant plus que le virage est serré
  if (l - prog < 75 && !e.anneau && tourne > 0.3) voulue = Math.min(voulue, tourne > 1.2 ? 46 : 62);
  else if (l - prog < 40 && !e.anneau) voulue = Math.min(voulue, 70);
  // la ligne d'arrêt : avant la voie la plus large de la rue qu'on croise, le nez compris
  const n = e.b;
  const reste = l - prog;
  let large = 0;
  for (const x of n.entrees) if (x.route !== e.route && !x.anneau) large = Math.max(large, x.decal);
  for (const x of n.sorties) if (x.route !== e.route && !x.anneau) large = Math.max(large, x.decal);
  // au rond-point, la chaussée de l'anneau est large : on attend avant elle
  if (!e.anneau && n.entrees.some((x) => x.anneau)) large = Math.max(large, 26);
  const arret = large + 11 + v.L / 2;
  // feux
  let rouge = false;
  if (n.feu && ia.panique <= 0) {
    const axe = e.route && e.route.axe ? e.route.axe : Math.abs(ux) > Math.abs(uy) ? 'h' : 'v';
    const vert = (n.feu.phase === 0 && axe === 'v') || (n.feu.phase === 2 && axe === 'h');
    rouge = !vert && reste > arret - 8;
    if (!vert && reste > arret - 4 && reste < arret + 40) voulue = Math.min(voulue, Math.max(0, (reste - arret) * 2));
    else if (!vert && reste >= arret + 40 && reste < arret + 80) voulue = Math.min(voulue, 60);
  }
  ia.arretT = vitesse(v) < 3 ? (ia.arretT || 0) + dt : 0;
  // le carrefour : on annonce son mouvement ; on n'entre pas si quelqu'un y passe et nous coupe la route,
  // ni si la rue où l'on va est bouchée (on ne reste pas planté au milieu)
  if (s2 && reste < arret + 50 && !n.bord) {
    ia.mvt = { n, e, s: s2, tourne: angleDiff(Math.atan2(uy, ux), Math.atan2(s2.b.y - s2.a.y, s2.b.x - s2.a.x)), reste, t: M.t, dedans: reste < arret - 6, rouge };
    if (ia.panique <= 0 && !ia.mvt.dedans && !rouge) {
      const bouche = (ia.cede || 0) < 6 && autour(ex + dx2 * 22, ey + dy2 * 22, 24, estVehicule).some((o) => o !== v && vitesse(o) < 8 && o.ia && o.ia.mode === 'circule' && o.conducteur);
      if (bouche || doitCeder(v, ia.mvt)) { ia.cede = (ia.cede || 0) + dt; voulue = Math.min(voulue, Math.max(0, (reste - arret) * 2)); }
      else ia.cede = 0;
    }
  }
  // ce qui est devant : une voiture arrêtée, un piéton qui traverse, toi
  const vf = Math.max(0, avancee(v));
  // en train de contourner une épave : la cible passe sur l'autre voie, et l'épave ne compte plus
  if (ia.depasse > 0) { ia.depasse -= dt; const k = Math.max(14, e.decal * 2); tx += uy * k; ty -= ux * k; }
  let { gene, gd } = obstacleDevant(v, tx, ty, ia.depasse > 0 ? ia.depasseGene : null);
  ia.depasse = ia.depasse > 0 ? ia.depasse : 0;
  if (ia.forcer > 0) { ia.forcer -= dt; if (gene && estVehicule(gene)) { gene = null; voulue = Math.min(voulue, 38); } }
  if (attendreOuContourner(v, gene, dt)) return;
  if (gene && ia.panique <= 0) {
    // on s'arrête à bonne distance : un pare-chocs de marge derrière une voiture, un pas devant un piéton
    voulue = Math.min(voulue, vitesseSure(v, gene, gd));
    const moi = gene === M.joueur || gene === M.joueur.vehicule;
    if (moi && voulue < 5) {
      ia.klaxon = (ia.klaxon || 0) + dt;
      if (ia.klaxon > 2 && H() < dt * 0.8) { v.klaxon = 0.4; bus.emit('klaxon', { v }); if (v.conducteur && H() < 0.6) dire(v.conducteur, 'conducteur'); }
    }
  } else ia.klaxon = 0;
  if (voulue < 3) {
    // à l'arrêt : on freine pour de bon, on ne manœuvre pas
    v.cmd = { gaz: vf > 1 ? -1 : 0, dir: 0, frein: false };
    ia.bloque = 0;
    return;
  }
  if (debloquer(v, dt)) return;
  piloter(v, tx, ty, voulue, dt);
}
// les poursuivants : la pente de la carte routière, puis l'éperonnage quand ils te voient
function poursuivre(v, dt) {
  const ia = v.ia, j = M.joueur, c = joueurEntite();
  const d = Math.hypot(c.x - v.x, c.y - v.y);
  const vue = d < 260 && voit(v.x, v.y, c.x, c.y);
  if (v.mod.cac && !vue && !pisteChaude() && MENACE.derniere) {
    const r = MENACE.derniere, prec = ia;
    if (conduireVers(v, r.x, r.y, { vitesse: 150 })) { v.ia.recherche = true; v.ia.prec = prec; v.ia.panique = 0; }
    return;
  }
  // niveau 1 : la filature. On reste loin, on se fait voir sans se faire sentir
  if (ia.role === 'suivre') {
    const pt = pente(champs.roue, v.x, v.y, 4);
    const vc = c.mod ? vitesse(c) : 0;
    let voulue = d > 240 ? v.mod.vmax * 0.75 : d > 150 ? vc + 25 : d > 110 ? vc * 0.7 : 0;
    if (voulue < 3) { v.cmd = { gaz: avancee(v) > 3 ? -1 : 0, dir: 0, frein: false }; ia.bloque = 0; return; }
    if (debloquer(v, dt)) return;
    piloter(v, pt ? pt[0] : c.x, pt ? pt[1] : c.y, voulue, dt);
    return;
  }
  if (debloquer(v, dt)) return;
  let tx, ty, voulue = v.mod.vmax * (ia.hargne || 0.9);
  // à partir du niveau 3, on tire depuis la voiture
  const cond = v.conducteur;
  if (MENACE.niveau >= 4 && !M.flotteSansTir && vue && d < 200 && cond && cond.arme && (M.treve || 0) <= M.t) {
    cond.cadence = (cond.cadence || 0) - dt;
    if (cond.cadence <= 0) {
      cond.x = v.x; cond.y = v.y;
      const r = tirer(M, cond, Math.atan2(c.y + (c.vy || 0) * 0.2 - v.y, c.x + (c.vx || 0) * 0.2 - v.x), { precision: 0.22 + MENACE.niveau * 0.04 });
      if (cond.armes[cond.arme]) cond.armes[cond.arme].chargeur = 30;
      if (r && r.bruit) bus.emit('tir', { tireur: cond, x: r.x, y: r.y, arme: cond.arme });
      cond.cadence = 1.1 + H() * 0.8;
    }
  }
  // niveau 2 : toi à l'arrêt, ou presque, à côté d'eux : ils descendent te sortir de là
  if (MENACE.niveau === 2 && j.vehicule && d < 75 && vitesse(j.vehicule) < 28 && ia.descendre) {
    v.cmd = { gaz: avancee(v) > 3 ? -1 : 0, dir: 0, frein: false };
    if (vitesse(v) < 30) bus.emit('agentsDescendent', { v });
    return;
  }
  if (vue && d < 170) {
    // anticiper : viser là où il sera (les couteurs visent devant lui)
    const k = ia.role === 'couper' ? 0.9 : 0.35;
    tx = c.x + (c.vx || 0) * k; ty = c.y + (c.vy || 0) * k;
  } else {
    const pt = pente(champs.roue, v.x, v.y, 4);
    if (pt) { tx = pt[0]; ty = pt[1]; } else { tx = c.x; ty = c.y; }
    if (!pt && d > 700) { v.horsCarte = true; }
  }
  // à pied, le joueur : on s'arrête à côté, les agents descendent
  if (!j.vehicule && d < 80 && ia.descendre) {
    v.cmd = { gaz: 0, dir: 0, frein: true };
    if (vitesse(v) < 30) bus.emit('agentsDescendent', { v });
    return;
  }
  piloter(v, tx, ty, voulue, dt, { derapage: true });
}
function fuirEnVoiture(v, dt) {
  // d'abord la rue la plus proche, dans le sens qui éloigne du joueur ; ensuite on suit les rues à tombeau ouvert
  const c = joueurEntite();
  let choisie = null, meilleur = 1e9;
  for (const e of aretes) {
    const dx = e.b.x - e.a.x, dy = e.b.y - e.a.y, l = Math.hypot(dx, dy) || 1;
    const u = clamp(((v.x - e.a.x) * dx + (v.y - e.a.y) * dy) / (l * l), 0, 1);
    const px = e.a.x + dx * u - (dy / l) * e.decal, py = e.a.y + dy * u + (dx / l) * e.decal;
    const d = Math.hypot(px - v.x, py - v.y);
    // une rue qu'on peut rejoindre sans traverser d'immeuble
    if (d > 280 || !voit(v.x, v.y, px, py)) continue;
    const gagne = Math.hypot(e.b.x - c.x, e.b.y - c.y) - Math.hypot(e.a.x - c.x, e.a.y - c.y);
    const score = d - gagne * 0.15 + (e.b.bord ? 400 : 0);
    if (score < meilleur) { meilleur = score; choisie = e; }
  }
  // une cible fuit à tombeau ouvert ; les agents qui lèvent la filature repartent en respectant le code de la route
  if (choisie) { v.ia = { mode: 'circule', arete: choisie, t: 0, panique: v.retraite ? 0 : 1e6, fuyard: true }; return; }
  if (debloquer(v, dt)) return;
  const pt = pente(champs.roue, v.x, v.y, 4, -1);
  if (pt) piloter(v, pt[0], pt[1], v.mod.vmax, dt, { derapage: true });
  else piloter(v, v.x - (c.x - v.x), v.y - (c.y - v.y), v.mod.vmax, dt);
}
/* ---------- Aller quelque part par la route ----------
   Un véhicule scénarisé (la limousine qu'on file) roule exactement comme la circulation (sa voie, les feux, les
   priorités, les virages) mais choisit à chaque carrefour la rue qui le rapproche de sa destination, par le plus
   court chemin sur le réseau. Si une rue reste bouchée, il la retient et passe par ailleurs. */
// la rue la plus proche d'un point, et la position du point le long de sa voie
function rueProche(x, y, dirAng = null) {
  let meilleure = null, md = 1e9, mp = 0;
  for (const e of aretes) {
    if (e.a.bord || e.b.bord) continue;
    const dx = e.b.x - e.a.x, dy = e.b.y - e.a.y, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
    const pax = e.a.x - uy * e.decal, pay = e.a.y + ux * e.decal;
    const u = clamp((x - pax) * ux + (y - pay) * uy, 0, l);
    const d = Math.hypot(pax + ux * u - x, pay + uy * u - y);
    let score = d;
    if (dirAng != null) { const ecart = Math.abs(angleDiff(dirAng, Math.atan2(dy, dx))); if (ecart > 1.2) continue; score += ecart * 30; }
    if (score < md) { md = score; meilleure = e; mp = u; }
  }
  return meilleure ? { arete: meilleure, prog: mp, d: md } : null;
}
// le plus court chemin, en longueur, du carrefour n jusqu'au début de la rue d'arrivée ; renvoie la première rue
function premiereRue(n, cible, evite) {
  if (n === cible.a) return cible;
  const dist = new Map([[n, 0]]), venu = new Map(), fait = new Set();
  for (;;) {
    let u = null, du = Infinity;
    for (const [k, d] of dist) if (!fait.has(k) && d < du) { du = d; u = k; }
    if (!u) return null;
    if (u === cible.a) break;
    fait.add(u);
    for (const s of u.sorties) {
      if (s.b.bord || (evite && evite.has(s))) continue;
      const nd = du + Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y) + (s.anneau ? 8 : 0);
      if (nd < (dist.has(s.b) ? dist.get(s.b) : Infinity)) { dist.set(s.b, nd); venu.set(s.b, s); }
    }
  }
  let s = venu.get(cible.a);
  while (s && s.a !== n) s = venu.get(s.a);
  return s || null;
}
function prochaineRue(e, r, ia) {
  if (e.b === r.arete.a) return r.arete;
  const s = premiereRue(e.b, r.arete, ia.evite) || premiereRue(e.b, r.arete, null);
  if (s) return s;
  // aucune route depuis ici : on prend la rue la plus dans l'axe et on recalculera au carrefour suivant
  const choix = e.b.sorties.filter((x) => x.b !== e.a && !x.b.bord);
  return choix.reduce((a, b) => (Math.hypot(b.b.x - r.x, b.b.y - r.y) < Math.hypot(a.b.x - r.x, a.b.y - r.y) ? b : a), choix[0] || e.b.sorties[0]);
}
// lancer un véhicule vers une destination, depuis l'endroit où il est
export function conduireVers(v, x, y, o = {}) {
  const depart = rueProche(v.x, v.y, v.ang) || rueProche(v.x, v.y);
  const arrivee = rueProche(x, y);
  if (!depart || !arrivee) return false;
  v.ia = { mode: 'circule', arete: depart.arete, t: 0, panique: 0, route: { x, y, arete: arrivee.arete, prog: arrivee.prog, fini: false }, vitesseMax: o.vitesse || null, evite: new Set(), scenarise: true };
  return true;
}
// pour le calque de débogage : les points de passage restants d'un véhicule qui a une destination
export function cheminRoute(v) {
  const ia = v.ia;
  if (!ia || !ia.route || !ia.arete) return [];
  const pts = [[v.x, v.y], [ia.arete.b.x, ia.arete.b.y]];
  let e = ia.suivante || ia.arete, n = 0;
  while (e && e !== ia.route.arete && n++ < 40) { const s2 = e === ia.arete ? (ia.suivante || prochaineRue(e, ia.route, ia)) : prochaineRue(e, ia.route, ia); if (!s2 || s2 === e) break; pts.push([s2.b.x, s2.b.y]); e = s2; }
  pts.push([ia.route.x, ia.route.y]);
  return pts;
}
// un véhicule à destination qui n'avance plus : on retient la rue bouchée et on repasse par ailleurs
export function replanifier(v) {
  const ia = v.ia;
  if (!ia || !ia.route || !ia.arete) return;
  ia.evite.add(ia.suivante || ia.arete);
  ia.suivante = null;
}
// suivre une liste de points (gardé pour d'éventuels usages simples ; la limousine passe par conduireVers)
function itineraire(v, dt) {
  const ia = v.ia;
  if (!ia.points || ia.i >= ia.points.length) { v.cmd = { gaz: 0, dir: 0, frein: true }; ia.fini = true; return; }
  const [x, y] = ia.points[ia.i];
  if (Math.hypot(x - v.x, y - v.y) < 30) { ia.i++; return; }
  // le chauffeur tient sa droite, garde ses distances et respecte les feux : il ne veut pas se faire remarquer
  const [px, py] = ia.i > 0 ? ia.points[ia.i - 1] : [v.x - Math.cos(v.ang), v.y - Math.sin(v.ang)];
  const sx = x - px, sy = y - py, sl = Math.hypot(sx, sy) || 1;
  const tx = x - (sy / sl) * 12, ty = y + (sx / sl) * 12;
  let voulue = ia.vitesse || 140;
  let cx = tx, cy = ty;
  if (ia.depasse > 0) { ia.depasse -= dt; cx = tx + (sy / sl) * 26; cy = ty - (sx / sl) * 26; }
  const devant = obstacleDevant(v, cx, cy, ia.depasse > 0 ? ia.depasseGene : null);
  if (attendreOuContourner(v, devant.gene, dt)) return;
  if (devant.gene) voulue = Math.min(voulue, vitesseSure(v, devant.gene, devant.gd));
  const feu = feuDevant(v);
  if (feu != null) voulue = Math.min(voulue, feu);
  ia.arretee = voulue < 3;
  if (voulue < 3) { v.cmd = { gaz: avancee(v) > 1 ? -1 : 0, dir: 0, frein: false }; ia.bloque = 0; return; }
  if (debloquer(v, dt)) return;
  piloter(v, cx, cy, voulue, dt);
}
// arrêté derrière quelque chose qui ne repartira pas (épave, voiture vide, barrage, file figée, piéton planté) :
// au bout de quelques secondes, on passe à côté. Renvoie true seulement si l'on vient de lancer le contournement
function attendreOuContourner(v, gene, dt) {
  const ia = v.ia;
  if (!gene || vitesse(v) > 4 || vitesse(gene) > 3) { ia.attente = 0; return false; }
  const veh = estVehicule(gene);
  // une file au feu rouge n'est pas une épave : on ne double que ce qui est arrêté plus longtemps qu'un cycle de feux
  const auFeu = veh && gene.ia && gene.ia.mvt && gene.ia.mvt.rouge && M.t - gene.ia.mvt.t < 0.5;
  const mort = !veh || !gene.conducteur || gene.detruit || !gene.ia || gene.ia.mode !== 'circule' || (!auFeu && (gene.ia.arretT || 0) > 22);
  ia.attente = mort ? (ia.attente || 0) + dt : 0;
  if (ia.attente < 2.5 || ia.depasse > 0) return false;
  ia.attente = 0; ia.depasse = 3.5; ia.depasseGene = gene;
  return false;
}
// le premier obstacle devant (sur l'axe du véhicule et vers le point visé), et sa distance
function obstacleDevant(v, tx, ty, ignore = null) {
  const vf = Math.max(0, avancee(v));
  const portee = 34 + vf * 0.65;
  let gene = null, gd = 1e9;
  const axes = [v.ang];
  const aCible = Math.atan2(ty - v.y, tx - v.x);
  if (Math.abs(angleDiff(v.ang, aCible)) > 0.15) axes.push(aCible);
  for (const ang of axes) {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    for (const o of autour(v.x + ca * portee * 0.5, v.y + sa * portee * 0.5, portee)) {
      if (o === v || o === ignore || o.mort || o.vehicule || o.allonge) continue;
      const dx = o.x - v.x, dy = o.y - v.y;
      const devant = dx * ca + dy * sa;
      const cote = Math.abs(-dx * sa + dy * ca);
      const veh = estVehicule(o);
      const large = veh ? v.l / 2 + o.l / 2 + 4 : 11;
      // une voiture d'en face, sur sa voie : elle passe, on ne pile pas pour elle
      if (veh && cote > 9 && Math.cos(o.ang - v.ang) < -0.6) continue;
      if (devant > 4 && devant < portee && cote < large && devant < gd) { gd = devant; gene = o; }
    }
  }
  return { gene, gd };
}
// la vitesse qui permet de s'arrêter à temps derrière ce qui est devant
function vitesseSure(v, gene, gd) {
  const veh = estVehicule(gene);
  const marge = veh ? (v.L + gene.L) / 2 + 8 : v.L / 2 + 10;
  const ecart = gd - marge;
  if (ecart <= 0) return 0;
  const freins = 300 / Math.sqrt(Math.max(1, v.mod.masse)) * 0.7;
  const vDevant = veh ? Math.max(0, gene.vx * Math.cos(v.ang) + gene.vy * Math.sin(v.ang)) : 0;
  const sure = Math.sqrt(Math.max(0, vDevant * vDevant * 0.6 + 2 * freins * Math.max(0, ecart - 6)));
  return Math.min(sure, ecart * 2.2 + vDevant * 0.6);
}
// un feu rouge devant, pour qui ne suit pas le graphe des rues (itinéraires de mission)
function feuDevant(v) {
  const ca = Math.cos(v.ang), sa = Math.sin(v.ang);
  const axe = Math.abs(ca) > Math.abs(sa) ? 'h' : 'v';
  for (const n of noeuds) {
    if (!n.feu) continue;
    const dx = n.x - v.x, dy = n.y - v.y, devant = dx * ca + dy * sa;
    if (devant < 10 || devant > 150 || Math.abs(-dx * sa + dy * ca) > 56) continue;
    const vert = (n.feu.phase === 0 && axe === 'v') || (n.feu.phase === 2 && axe === 'h');
    if (vert) return null;
    let large = 0;
    for (const x of n.entrees.concat(n.sorties)) if (x.route && x.route.axe !== axe) large = Math.max(large, x.decal);
    const arret = large + 11 + v.L / 2;
    if (devant < arret - 6) return null;                 // déjà engagé : on dégage le carrefour
    return devant < arret + 40 ? Math.max(0, (devant - arret) * 2) : 60;
  }
  return null;
}
