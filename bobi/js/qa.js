/* Contrôle qualité de BOBI. Chargé seulement avec ?essai ou ?debug.
   - F9 : calque de débogage (itinéraires des véhicules, chemins et états des PNJ, déclencheurs, objectifs,
     journal des garde-fous).
   - Dans la console : BOBI.qa.accessibilite(), BOBI.qa.etapes(), BOBI.qa.journal(). */
import { M, bus } from './monde.js';
import { TS, OX, OY, lieux, batiments, L, HT, props } from './carte.js';
import { ecran, versEcran } from './rendu.js';
import { cheminRoute } from './ia.js';
import { accessible, pointAccessible } from './acces.js';
import * as histoire from './histoire.js';
import { CAMPAGNE, CONTRATS, IVANKA } from './campagne.js';
import { ETAT } from './etat.js';

let toile = null, g = null, actif = false;
function preparer() {
  toile = document.createElement('canvas');
  toile.id = 'qaCalque';
  Object.assign(toile.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: 50, imageRendering: 'pixelated' });
  document.body.appendChild(toile);
  g = toile.getContext('2d');
}
addEventListener('keydown', (e) => {
  if (e.code !== 'F9') return;
  e.preventDefault();
  actif = !actif;
  if (!toile) preparer();
  toile.hidden = !actif;
  if (actif) requestAnimationFrame(dessiner);
});

const K = 2; // le calque est deux fois plus fin que l'écran du jeu
function dessiner() {
  if (!actif) return;
  requestAnimationFrame(dessiner);
  const W = ecran.w * K, Hh = ecran.h * K;
  if (toile.width !== W || toile.height !== Hh) { toile.width = W; toile.height = Hh; }
  g.clearRect(0, 0, W, Hh);
  g.font = '9px monospace'; g.lineWidth = 1;
  const e = (x, y) => { const [sx, sy] = versEcran(x, y); return [sx * K, sy * K]; };
  const visible = (x, y) => { const [sx, sy] = e(x, y); return sx > -40 && sy > -40 && sx < W + 40 && sy < Hh + 40; };
  const texte = (t, x, y, c = '#3dff6b') => { g.fillStyle = 'rgba(0,0,0,.7)'; const w = g.measureText(t).width; g.fillRect(x - 1, y - 8, w + 2, 10); g.fillStyle = c; g.fillText(t, x, y); };
  // les véhicules : mode, vitesse, temps à l'arrêt, et l'itinéraire de ceux qui ont une destination
  for (const v of M.vehicules) {
    if (!visible(v.x, v.y) || !v.ia) continue;
    const [x, y] = e(v.x, v.y);
    const ia = v.ia;
    const route = ia.route ? cheminRoute(v) : null;
    if (route && route.length > 1) {
      g.strokeStyle = 'rgba(61,255,107,.85)'; g.setLineDash([4, 3]); g.beginPath();
      route.forEach(([px, py], i) => { const [a, b] = e(px, py); if (i) g.lineTo(a, b); else g.moveTo(a, b); });
      g.stroke(); g.setLineDash([]);
      const [dx, dy] = e(ia.route.x, ia.route.y); g.strokeRect(dx - 5, dy - 5, 10, 10);
    }
    const arret = Math.round(ia.arretT || 0);
    const alerte = arret > 20 || (ia.boucles || 0) > 0 || ia.forcer > 0;
    texte(ia.mode + (arret ? ' ' + arret + 's' : '') + (ia.forcer > 0 ? ' force' : '') + (ia.boucles ? ' boucles ' + ia.boucles : ''), x + 8, y - 6, alerte ? '#ff6b5c' : '#3dff6b');
  }
  // les personnages : mode, destination, chemin calculé
  for (const p of M.persos) {
    if (p.mort || p.vehicule || !p.ia || !visible(p.x, p.y) || p === M.joueur) continue;
    if (!p.mission && !p.compagnon && !p.routine && !p.evenement && p.faction === 'civil') continue;
    const [x, y] = e(p.x, p.y);
    const ia = p.ia;
    if (ia.cible && Number.isFinite(ia.cible.x)) { const [cx, cy] = e(ia.cible.x, ia.cible.y); g.strokeStyle = 'rgba(235,232,225,.6)'; g.beginPath(); g.moveTo(x, y); g.lineTo(cx, cy); g.stroke(); }
    if (ia.chemin && ia.chemin.pas) { g.strokeStyle = 'rgba(255,214,90,.7)'; g.beginPath(); g.moveTo(x, y); for (const [px, py] of ia.chemin.pas) { const [a, b] = e(px, py); g.lineTo(a, b); } g.stroke(); }
    texte((p.nom || p.type) + ' ' + ia.mode + (ia.tSans > 2 ? ' bloqué ' + Math.round(ia.tSans) + 's' : ''), x + 6, y - 6, ia.tSans > 4 ? '#ff6b5c' : '#ebe8e1');
  }
  // les déclencheurs : objectifs (avec leur rayon), repères de missions (22 px), zones d'action
  g.strokeStyle = 'rgba(61,255,107,.9)';
  for (const mk of M.marqueurs || []) { const [x, y] = e(mk.x, mk.y); g.beginPath(); g.arc(x, y, (mk.rayon || 14) * K, 0, 7); g.stroke(); }
  g.strokeStyle = 'rgba(120,200,255,.8)';
  for (const r of M.reperes || []) { const [x, y] = e(r.x, r.y); g.beginPath(); g.arc(x, y, 22 * K, 0, 7); g.stroke(); texte(r.lettre + ' ' + r.def.id, x + 6, y + 14, '#78c8ff'); }
  g.strokeStyle = 'rgba(255,214,90,.6)';
  for (const z of M.zonesAction || []) { const [x, y] = e(z.x, z.y); g.beginPath(); g.arc(x, y, (z.r || 20) * K, 0, 7); g.stroke(); }
  // l'état de la mission et le journal des garde-fous
  const m = histoire.R.mission;
  const lignes = [m ? 'mission ' + m.def.id + ' / étape ' + (m.i + 1) + ' ' + (m.etape ? m.etape.type : '?') + ' / ' + Math.round(m.t) + ' s' : 'pas de mission', 'objectif : ' + (M.objectif || '-'), 'menace ' + (window.BOBI && window.BOBI.MENACE ? window.BOBI.MENACE.niveau : '?') + ' / heure ' + M.heure.toFixed(2)];
  for (const q of histoire.QA.slice(-5)) lignes.push('QA ' + q.t + 's ' + (q.mission || '') + ' : ' + q.msg);
  lignes.forEach((l, i) => texte(l, 6, 14 + i * 11, i > 2 ? '#ffb35c' : '#3dff6b'));
}

/* ---------- Les tests ---------- */
// toutes les positions qu'une mission peut demander d'atteindre, lues dans les définitions
function positionsDeMissions() {
  const l = [];
  const vus = new Set();
  const lire = (o, chemin, mission) => {
    if (!o || typeof o !== 'object' || vus.has(o)) return;
    vus.add(o);
    if (Array.isArray(o)) { o.forEach((x, i) => lire(x, chemin + '[' + i + ']', mission)); return; }
    for (const k of ['cible', 'vers', 'ou', 'lieu', 'depart']) {
      const v = o[k];
      if (v == null || typeof v === 'function') continue;
      if (typeof v === 'string' && !lieux[v]) { l.push({ mission, chemin: chemin + '.' + k, erreur: 'lieu inconnu « ' + v + ' »' }); continue; }
      if (typeof v === 'string' || (typeof v === 'object' && (v.t || v.lieu))) l.push({ mission, chemin: chemin + '.' + k, def: v, dx: o.dx || 0, dy: o.dy || 0 });
    }
    if (Array.isArray(o.t) && !o.cible) l.push({ mission, chemin, def: { t: o.t }, dx: o.dx || 0, dy: o.dy || 0 });
    for (const [k, v] of Object.entries(o)) if (v && typeof v === 'object') lire(v, chemin + '.' + k, mission);
  };
  for (const d of [...CAMPAGNE, ...CONTRATS, ...IVANKA.rendezVous]) lire(d, d.id, d.id);
  return l;
}
export function accessibilite() {
  const ko = [];
  for (const [k, p] of Object.entries(lieux)) if (Number.isFinite(p.x) && !accessible(p.x, p.y) && !voisinAccessible(p.x, p.y)) ko.push('lieu ' + k);
  for (const b of batiments) {
    if (!b.interieur || b.secret || !b.w || !b.portes.length) continue;
    const ok = b.portes.some((p) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => accessible((p[0] + dx + 0.5) * TS, (p[1] + dy + 0.5) * TS)));
    if (!ok) ko.push('porte de ' + (b.nom || b.sorte || b.id));
  }
  for (const r of positionsDeMissions()) {
    if (r.erreur) { ko.push(r.mission + ' ' + r.chemin + ' : ' + r.erreur); continue; }
    const p = histoire.position(r.def);
    if (!p || !Number.isFinite(p.x)) { ko.push(r.mission + ' ' + r.chemin + ' : position illisible'); continue; }
    const x = p.x + r.dx, y = p.y + r.dy;
    if (!accessible(x, y) && !voisinAccessible(x, y)) ko.push(r.mission + ' ' + r.chemin + ' : case ' + Math.floor(x / TS - OX) + ',' + Math.floor(y / TS - OY) + ' inaccessible');
  }
  return { controles: positionsDeMissions().length + Object.keys(lieux).length, anomalies: ko };
}
// atteignable si une case voisine l'est (un repère sur un mur, un objet contre une façade)
function voisinAccessible(x, y) { for (const [dx, dy] of [[16, 0], [-16, 0], [0, 16], [0, -16]]) if (accessible(x + dx, y + dy)) return true; return false; }

// la structure des missions : types d'étapes connus, choix bien formés, dépendances qui existent
export function etapes() {
  const types = new Set(['dialogue', 'appel', 'aller', 'voiture', 'ramasser', 'eliminer', 'vagues', 'survivre', 'semer', 'menace', 'minuteur', 'stopMinuteur', 'attendre', 'code', 'compagnon', 'filer', 'livrer', 'proteger', 'infiltrer', 'pirater', 'detruire', 'reveiller']);
  const ids = new Set([...CAMPAGNE, ...CONTRATS, ...IVANKA.rendezVous].map((d) => d.id));
  const ko = [];
  for (const d of [...CAMPAGNE, ...CONTRATS, ...IVANKA.rendezVous]) {
    for (const r of d.requis || []) if (!ids.has(r)) ko.push(d.id + ' : requis inconnu ' + r);
    (d.etapes || []).forEach((e, i) => {
      if (!types.has(e.type)) ko.push(d.id + ' étape ' + (i + 1) + ' : type inconnu ' + e.type);
      if ((e.type === 'eliminer') && !(e.cibles || []).length && !e.ciblesMission) ko.push(d.id + ' étape ' + (i + 1) + ' : rien à éliminer');
      if (e.type === 'vagues' && !(e.vagues || []).length) ko.push(d.id + ' étape ' + (i + 1) + ' : vagues vides');
      if (e.type === 'filer' && !(e.points || []).length) ko.push(d.id + ' étape ' + (i + 1) + ' : filature sans destination');
      const lignes = Array.isArray(e.lignes) ? e.lignes : [];
      for (const l of lignes) if (l && l.options) {
        if (!l.options.length) ko.push(d.id + ' : choix sans option');
        for (const o of l.options) if (!o.t) ko.push(d.id + ' : option sans texte');
      }
    });
  }
  return { missions: ids.size, anomalies: ko };
}
export function journal() { return histoire.QA.slice(); }
window.BOBI && (window.BOBI.qa = { accessibilite, etapes, journal, get etat() { return ETAT; } });
export const qa = { accessibilite, etapes, journal };
void L; void HT;

/* ---------- Le joueur automatique : jouer une mission en conditions réelles ----------
   Il ne téléporte jamais Mercure sur un objectif : il marche ou conduit le long d'un chemin calculé sur la carte
   (cases réellement praticables), à vitesse de jeu. Il tire sur les cibles qu'il voit, file à distance, choisit
   dans les dialogues, et chronomètre chaque étape. Une étape qui dépasse son délai est signalée comme bloquée.
   Usage : await BOBI.qa.jouer('mainInvisible', { choix: 'premier' }) ; await BOBI.qa.jouerTout({ choix: 'dernier' }) */
import { solideCase, tuile, roulable } from './carte.js';
import { blesser, entrer, sortir, voit, estVehicule } from './monde.js';
import { E } from './entree.js';
import { angleDiff } from './util.js';

const B = () => window.BOBI;
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
// un chemin de cases, du point a au point b, à pied ou en voiture (parcours en largeur, 4 directions)
// les cases occupées par un objet solide du décor (lampadaire, poubelle, abribus, épave...) : un joueur les contourne
let encombre = null, encombreLeger = null;
function encombrement(leger) {
  if (!encombre) {
    encombre = new Uint8Array(L * HT); encombreLeger = new Uint8Array(L * HT);
    // les gros obstacles seulement : un lampadaire se contourne dans la case. Les tables (rangées de blocs du
    // mobilier, r >= 5) comptent aussi : le joueur automatique restait collé contre celle du Siège.
    for (const p of props) {
      if (!p.solide || (p.r || 0) < 4) continue;
      const x = Math.floor(p.x / TS), y = Math.floor(p.y / TS);
      if (x < 0 || y < 0 || x >= L || y >= HT) continue;
      if (p.type !== 'bloc') { encombre[y * L + x] = 1; encombreLeger[y * L + x] = 1; } else if (p.r >= 5) encombre[y * L + x] = 1;
    }
  }
  return leger ? encombreLeger : encombre;
}
function cheminCases(ax, ay, bx, by, voiture, marge = voiture, evite = null, strict = false, leger = false) {
  const sx = Math.floor(ax / TS), sy = Math.floor(ay / TS), tx = Math.floor(bx / TS), ty = Math.floor(by / TS);
  const enc = encombrement(leger);
  const libre = (x, y) => x >= 0 && y >= 0 && x < L && y < HT && !solideCase(x, y) && (!voiture || roulable(tuile(x, y))) && ((!enc[y * L + x] && !(evite && evite.has(y * L + x))) || (x === sx && y === sy) || (x === tx && y === ty));
  // une voiture fait presque deux cases de long : on lui laisse une case de marge avec les murs
  const ok = (x, y) => libre(x, y) && (!marge || (x === sx && y === sy) || (x === tx && y === ty) || [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].every(([dx, dy]) => !solideCase(x + dx, y + dy)));
  if (!ok(sx, sy)) {
    // départ dans un bâtiment (un refuge, des halles) : on repart de la case praticable la plus proche
    for (let r = 1; r <= 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !ok(sx + dx, sy + dy)) continue;
      const c = cheminCases((sx + dx + 0.5) * TS, (sy + dy + 0.5) * TS, bx, by, voiture, marge, evite, strict, leger);
      if (c) { c.pts.unshift([(sx + dx + 0.5) * TS, (sy + dy + 0.5) * TS]); return c; }
    }
    // plus loin (le fond d'un grand bâtiment) : le point praticable le plus proche selon le jeu lui-même
    const p = pointAccessible({ x: ax, y: ay }, voiture);
    if (p && (Math.floor(p.x / TS) !== sx || Math.floor(p.y / TS) !== sy)) { const c = cheminCases(p.x, p.y, bx, by, voiture, marge, evite, strict, leger); if (c) { c.pts.unshift([p.x, p.y]); return c; } }
    return null;
  }
  const venu = new Int32Array(L * HT).fill(-1), k0 = sy * L + sx;
  venu[k0] = k0;
  const f = [k0]; let i = 0, fin = -1, meilleur = k0, md = 1e9;
  while (i < f.length) {
    const k = f[i++], x = k % L, y = (k / L) | 0;
    const d = Math.abs(x - tx) + Math.abs(y - ty);
    if (d < md) { md = d; meilleur = k; }
    if (x === tx && y === ty) { fin = k; break; }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, nk = ny * L + nx;
      if (!ok(nx, ny) || venu[nk] >= 0) continue;
      venu[nk] = k; f.push(nk);
    }
  }
  if (fin < 0 && marge) return cheminCases(ax, ay, bx, by, voiture, false, evite, strict, leger);
  if (fin < 0 && evite && evite.size && !strict) return cheminCases(ax, ay, bx, by, voiture, marge, null, strict, leger);
  // pas de chemin en contournant les tables : on retente en ne contournant que les gros obstacles
  if (fin < 0 && !leger) return cheminCases(ax, ay, bx, by, voiture, marge, evite, strict, true);
  if (fin < 0) fin = meilleur; // pas atteignable : on va au plus près, et c'est noté
  const pts = [];
  for (let k = fin; k !== k0; k = venu[k]) pts.push([(k % L + 0.5) * TS, (((k / L) | 0) + 0.5) * TS]);
  pts.reverse();
  return { pts, atteint: fin !== meilleur || md === 0 };
}
// un pas de déplacement le long du chemin (la voiture du joueur ou Mercure à pied)
function avancer(bot, dt) {
  const j = M.joueur, e = j.vehicule || j;
  const c = bot.chemin;
  if (!c || !c.pts.length) return true;
  const [nx, ny] = c.pts[0], dn = Math.hypot(nx - e.x, ny - e.y);
  if (bot.dPrec != null && dn > bot.dPrec - 0.3) bot.tColle = (bot.tColle || 0) + dt; else bot.tColle = 0;
  bot.dPrec = dn;
  if (bot.tColle > 1) { bot.tColle = 0; bot.colles = (bot.colles || 0) + 1; (bot.evite ||= new Set()).add(Math.floor(ny / TS) * L + Math.floor(nx / TS)); bot.chemin = null; bot.dest = null; return false; }
  let reste = (j.vehicule ? 150 : 82) * dt;
  while (reste > 0 && c.pts.length) {
    const [x, y] = c.pts[0];
    const d = Math.hypot(x - e.x, y - e.y);
    if (d <= reste) { e.x = x; e.y = y; reste -= d; c.pts.shift(); }
    else { e.x += (x - e.x) / d * reste; e.y += (y - e.y) / d * reste; e.ang = Math.atan2(y - e.y, x - e.x); reste = 0; }
  }
  if (e.vx !== undefined) { e.vx = 0; e.vy = 0; }
  return !c.pts.length;
}
function viser(bot, x, y, voiture) {
  const e = M.joueur.vehicule || M.joueur;
  if (bot.dest && Math.hypot(bot.dest.x - x, bot.dest.y - y) < 12 && bot.chemin && M.t - bot.tChemin < 2) return;
  bot.dest = { x, y }; bot.tChemin = M.t;
  if (bot.evite && bot.evite.size > 60) bot.evite.clear();
  bot.chemin = cheminCases(e.x, e.y, x, y, voiture, voiture, bot.evite);
  if (bot.chemin && !bot.chemin.atteint) bot.note('destination inaccessible en ' + (voiture ? 'voiture' : 'marchant') + ' : ' + Math.floor(x / TS - OX) + ',' + Math.floor(y / TS - OY));
}
function tirer(bot, dt) {
  const j = M.joueur;
  bot.cadence = (bot.cadence || 0) - dt;
  if (bot.cadence > 0) return;
  const ennemis = M.persos.filter((p) => !p.mort && (p.mission || p.faction === 'cac40') && (p.faction === 'ennemi' || p.faction === 'cac40' || p.cible) && !p.invulnerable && !p.epargne && !p.agenou && !p.drone);
  const e = j.vehicule || j;
  const vise = ennemis.filter((p) => Math.hypot(p.x - e.x, p.y - e.y) < 230 && voit(e.x, e.y, p.x, p.y)).sort((a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y))[0];
  if (vise) { bot.cadence = 0.35; blesser(vise, 28, j, 'balle'); }
}
async function repondre(bot) {
  // une ligne de dialogue : Entrée ; un choix : l'option demandée
  const boutons = [...document.querySelectorAll('#dChoix button')];
  if (boutons.length) {
    // choix : 'premier', 'dernier', 'hasard', ou une liste d'expressions : la première qui correspond à une option l'emporte
    let i = bot.o.choix === 'dernier' ? boutons.length - 1 : bot.o.choix === 'hasard' ? Math.floor(Math.random() * boutons.length) : 0;
    if (Array.isArray(bot.o.preferer)) for (const re of bot.o.preferer) { const k = boutons.findIndex((b) => new RegExp(re, 'i').test(b.textContent)); if (k >= 0) { i = k; break; } }
    bot.choix.push(boutons[i].textContent.slice(1, 50));
    boutons[i].click();
    return;
  }
  E.simuler('Enter', true); B().etape(1 / 60); E.simuler('Enter', false);
}
const pas = (n) => { for (let i = 0; i < n; i++) B().etape(1 / 60); };
// les délais par type d'étape (secondes de jeu) au-delà desquels on considère l'étape bloquée
const DELAIS = { aller: 150, voiture: 30, ramasser: 120, eliminer: 180, vagues: 240, survivre: 200, semer: 240, filer: 260, livrer: 200, proteger: 240, infiltrer: 200, pirater: 220, detruire: 160, reveiller: 60, code: 120, dialogue: 90, appel: 60, attendre: 120 };
export async function jouer(id, o = {}) {
  const H = histoire, j0 = M.joueur;
  const tous = [...CAMPAGNE, ...CONTRATS, ...IVANKA.rendezVous];
  const def = tous.find((d) => d.id === id);
  if (!def) return { id, ok: false, raison: 'mission inconnue' };
  const bot = { o, choix: [], notes: [], note(t) { if (!this.notes.includes(t)) this.notes.push(t); }, chemin: null };
  const rapport = { id, ok: false, etapes: [], qa: [], notes: bot.notes, choix: bot.choix };
  const qa0 = H.QA.length;
  // le repère de la mission : on part à 8 cases et on y va à pied (ou en voiture), comme un joueur
  // le repère tel que le joueur le voit (sur la carte et dans le téléphone), pas la position brute de la définition
  const rep = H.aFaire().find((r) => r.def === def);
  const l = rep ? { x: rep.x, y: rep.y } : H.position(def.lieu || 'qg');
  M.joueur.pv = M.joueur.pvMax;
  if (!o.surPlace) {
    // un point de départ dans la rue (pas dans une boutique voisine), à une centaine de pixels du repère
    const { accessible } = await import('./acces.js');
    const { batimentEn } = await import('./carte.js');
    let p = null;
    for (let r = 6; r <= 14 && !p; r++) for (let a = 0; a < 6.28 && !p; a += 0.4) { const x = l.x + Math.cos(a) * r * TS, y = l.y + Math.sin(a) * r * TS; if (accessible(x, y) && !batimentEn(x, y)) p = { x, y }; }
    p = p || l;
    if (M.joueur.vehicule) sortir(M.joueur);
    M.joueur.x = p.x; M.joueur.y = p.y; M.camera.x = p.x; M.camera.y = p.y; pas(20);
    const t0 = M.t;
    // on rend la main au navigateur tous les 30 tours quoi qu'il arrive, et on abandonne si l'horloge du jeu est figée
    // (générique, pause) : sinon la page se fige pour de bon
    let tours0 = 0, tFige = M.t, nFige = 0;
    while (!H.R.mission && M.t - t0 < 300) {
      if (++tours0 % 30 === 0) await attendre(0);
      if (M.t === tFige) { if (++nFige > 600) break; } else { tFige = M.t; nFige = 0; }
      // encore recherché : le jeu ne lance pas de mission tant qu'on n'a pas semé le CAC 40 ; on file au refuge
      const MEN = B().MENACE;
      if (MEN && MEN.niveau > 0) {
        const j = M.joueur, refs = [lieux.qg, lieux.parkingHalles, lieux.parkingGare].filter(Boolean).sort((a, b) => Math.hypot(a.x - j.x, a.y - j.y) - Math.hypot(b.x - j.x, b.y - j.y));
        viser(bot, refs[0].x, refs[0].y, false); avancer(bot, 1 / 60); pas(1);
        continue;
      }
      viser(bot, l.x, l.y, false); avancer(bot, 1 / 60); pas(1);
      if (!document.getElementById('dialogue').hidden) await repondre(bot);
      if ((M.t * 60 | 0) % 30 === 0) await attendre(0);
    }
    if (!H.R.mission) { rapport.raison = 'le repère n\'a pas lancé la mission' + (M.invite ? ' (' + String(M.invite).replace(/<[^>]+>/g, '') + ')' : ''); return rapport; }
  } else if (o.surPlace !== 'reprise') H.lancerMission(def);
  const m = H.R.mission;
  if (!m) { rapport.raison = 'aucune mission en cours'; return rapport; }
  let etape = null, tEtape = M.t, tours = 0;
  while (H.R.mission === m && tours++ < 200000) {
    const e = m.etape;
    if (e !== etape) { if (etape) rapport.etapes.push([etape.type, Math.round(M.t - tEtape)]); etape = e; tEtape = M.t; bot.chemin = null; bot.dest = null; if (M.joueur) M.joueur.allonge = false; }
    if (e && M.t - tEtape > (DELAIS[e.type] || 120)) { rapport.raison = 'étape bloquée : ' + e.type + ' (' + Math.round(M.t - tEtape) + ' s)'; rapport.etapes.push([e.type, Math.round(M.t - tEtape), 'BLOQUÉE']); break; }
    if (!document.getElementById('finMission').hidden) break;
    if (window.__qaStop || (o.arreterA && e && e.type === o.arreterA)) { rapport.raison = 'arrêté à la demande'; break; }
    if (!document.getElementById('dialogue').hidden) { await repondre(bot); pas(3); if (tours % 8 === 0) await attendre(0); continue; }
    if (!M.joueur || M.joueur.mort) { pas(10); continue; }
    if (!o.mortel) M.joueur.pv = Math.max(M.joueur.pv, 60); // le bot ne meurt pas : on teste les missions, pas ses réflexes
    if (o.sansPoursuite && B().MENACE.niveau > 0) { B().MENACE.min = 0; B().MENACE.valeur = 0; B().MENACE.niveau = 0; }
    const dt = 1 / 60;
    // comme un joueur : une voiture qui brûle va exploser, on s'en écarte avant de reprendre l'objectif
    const brule = !M.joueur.vehicule && M.vehicules.find((v) => v.feu > 0 && !v.detruit && Math.hypot(v.x - M.joueur.x, v.y - M.joueur.y) < 85);
    if (brule) { const a = Math.atan2(M.joueur.y - brule.y, M.joueur.x - brule.x); viser(bot, M.joueur.x + Math.cos(a) * 150, M.joueur.y + Math.sin(a) * 150, false); avancer(bot, dt); bot.note('s\'écarte d\'une voiture en feu'); }
    else if (e) await piloter(bot, e, m, dt);
    if (!o.sansTir && (e && ['eliminer', 'vagues', 'proteger', 'pirater', 'detruire', 'code'].includes(e.type) || legitimeDefense() || m.etat && m.etat.alerte)) tirer(bot, dt);
    pas(1);
    if (tours % 20 === 0) await attendre(0);
  }
  if (etape) rapport.etapes.push([etape.type, Math.round(M.t - tEtape)]);
  if (M.joueur) M.joueur.allonge = false;
  const fin = document.getElementById('finMission');
  rapport.ok = ETAT.missions.includes(id);
  if (!fin.hidden) {
    rapport.ecran = fin.querySelector('#fTampon').textContent + ' : ' + (fin.querySelector('#fDetails').textContent || '').slice(0, 120);
    const boutons = [...fin.querySelectorAll('#fMenu button')];
    if (rapport.ok) boutons[0] && boutons[0].click();
    else {
      const reprise = boutons.find((b) => /point|reprendre ici/i.test(b.textContent));
      if (reprise && !o.dejaRepris) { reprise.click(); pas(10); rapport.reprise = await jouer(id, { ...o, surPlace: 'reprise', dejaRepris: true }); rapport.ok = ETAT.missions.includes(id); }
      else { const lt = boutons.find((b) => /tomber/i.test(b.textContent)) || boutons[boutons.length - 1]; if (lt) lt.click(); }
    }
  } else if (!rapport.ok && H.R.mission === m && rapport.raison !== 'arrêté à la demande') { H.secours('abandon'); }
  rapport.qa = H.QA.slice(qa0).map((q) => q.msg);
  rapport.duree = Math.round(rapport.etapes.reduce((s, x) => s + x[1], 0));
  void j0;
  return rapport;
}
// en fuite, on ne tire que pour se défendre : un tireur armé, en combat, tout près
function legitimeDefense() {
  const j = M.joueur;
  return M.persos.some((p) => !p.mort && p.arme && p.ia && p.ia.mode === 'combat' && (p.faction === 'ennemi' || p.faction === 'cac40') && !p.vehicule && Math.hypot(p.x - j.x, p.y - j.y) < 140);
}
async function piloter(bot, e, m, dt) {
  const j = M.joueur, s = m.etat || {};
  const voitureProche = () => M.vehicules.filter((v) => !v.detruit && !v.mod.cac && !v.verrouille && v !== s.v).sort((a, b) => Math.hypot(a.x - j.x, a.y - j.y) - Math.hypot(b.x - j.x, b.y - j.y))[0];
  // une voiture à moins de 400 px : on va la prendre ; sinon, on renonce (et on marche)
  const prendreVoiture = () => { const v = voitureProche(); if (!v || Math.hypot(v.x - j.x, v.y - j.y) > 400) return false; if (Math.hypot(v.x - j.x, v.y - j.y) > 30) { viser(bot, v.x, v.y, false); avancer(bot, dt); } else { if (v.conducteur) sortir(v.conducteur); entrer(j, v); bot.chemin = null; } return true; };
  switch (e.type) {
    case 'aller': case 'livrer': {
      const c = s.cible; if (!c) return;
      if ((e.vehicule || e.type === 'livrer' && e.vehicule) && !j.vehicule) return prendreVoiture();
      if (e.aPied && j.vehicule) { sortir(j); bot.chemin = null; return; }
      viser(bot, c.x, c.y, !!j.vehicule); avancer(bot, dt); return;
    }
    case 'voiture': {
      // la voiture demandée, si l'étape en demande une : on y va, même si une autre est plus proche
      if (j.vehicule && e.modele && j.vehicule.type !== e.modele) { sortir(j); return; }
      const voulue = e.modele && M.vehicules.find((v) => v.type === e.modele && !v.detruit);
      if (!j.vehicule && voulue) { if (Math.hypot(voulue.x - j.x, voulue.y - j.y) > 30) { viser(bot, voulue.x, voulue.y, false); avancer(bot, dt); } else { if (voulue.conducteur) sortir(voulue.conducteur); entrer(j, voulue); bot.chemin = null; } return; }
      if (!j.vehicule) prendreVoiture(); return;
    }
    case 'ramasser': { const o = s.objet; if (o) { if (j.vehicule) sortir(j); viser(bot, o.x, o.y, false); avancer(bot, dt); } return; }
    case 'filer': {
      const v = s.v; if (!v) return;
      // à pied, en retrait, comme un fantôme : on ne bouche pas les carrefours ; la limousine roule pour de vrai
      if (j.vehicule) sortir(j);
      j.allonge = true;
      const ang = v.ang; j.x = v.x - Math.cos(ang) * 140 + Math.sin(ang) * 26; j.y = v.y - Math.sin(ang) * 140 - Math.cos(ang) * 26;
      return;
    }
    case 'eliminer': case 'vagues': case 'detruire': {
      j.allonge = false;
      const cibles = (s.cibles || s.vivants || []).filter((p) => p && !p.mort && !p.detruit && !p.agenou);
      const c = cibles.sort((a, b) => Math.hypot(a.x - j.x, a.y - j.y) - Math.hypot(b.x - j.x, b.y - j.y))[0];
      if (!c) return;
      const ec = c.vehicule || c;
      const moi = j.vehicule || j;
      // loin (plus de 600 px) et à pied : comme un joueur, on prend une voiture
      if (!j.vehicule && Math.hypot(ec.x - moi.x, ec.y - moi.y) > 600 && prendreVoiture()) return;
      if (e.type === 'detruire') {
        const d = Math.hypot(ec.x - moi.x, ec.y - moi.y);
        // comme un joueur : on descend, on pose une charge, on s'éloigne ; sans charge, on tire
        if (s.charges > 0 && d < 70) { if (j.vehicule) { sortir(j); bot.chemin = null; } if (d < ec.L / 2 + 12) { E.simuler('KeyE', true); B().etape(1 / 60); E.simuler('KeyE', false); bot.fuite = M.t; } else { viser(bot, ec.x, ec.y, false); avancer(bot, dt); } return; }
        if (!(s.charges > 0) && d < 200) { blesser(ec, 11, j, 'balle'); return; }
        if (s.charges > 0) { viser(bot, ec.x, ec.y, !!j.vehicule); avancer(bot, dt); return; }
      }
      if (Math.hypot(ec.x - (j.vehicule || j).x, ec.y - (j.vehicule || j).y) > 150 || !voit(j.x, j.y, ec.x, ec.y)) { viser(bot, ec.x, ec.y, !!j.vehicule); avancer(bot, dt); }
      return;
    }
    case 'proteger': case 'pirater': case 'attendre': case 'minuteur': return;
    case 'survivre': if (!B().MENACE.niveau || bot.o.survieSurPlace) return; // sinon, comme un joueur : vers un refuge
    case 'semer': {
      // vers le refuge le plus proche : le Garage 15 ou un parking
      const refs = [lieux.qg, lieux.parkingHalles, lieux.parkingGare].filter(Boolean).sort((a, b) => Math.hypot(a.x - j.x, a.y - j.y) - Math.hypot(b.x - j.x, b.y - j.y));
      viser(bot, refs[0].x, refs[0].y, !!j.vehicule); avancer(bot, dt); return;
    }
    case 'infiltrer': {
      const p = s.points && s.points[s.i]; if (!p) return;
      if (j.vehicule) sortir(j);
      if (Math.hypot(p.x - j.x, p.y - j.y) < 12) { E.simuler('KeyE', true); B().etape(1 / 60); E.simuler('KeyE', false); return; }
      // comme un joueur prudent : les cases dans un cône de vision (avec une marge) sont interdites ; si aucun
      // chemin ne passe, on attend que la ronde ou le balayage ouvre un passage
      if (!bot.tCones || M.t - bot.tCones > 0.25) {
        bot.tCones = M.t;
        const interdit = new Set();
        for (const g of s.gardes || []) {
          if (g.mort || g.neutralise) continue;
          const r = g.vue + 18, gx = Math.floor(g.x / TS), gy = Math.floor(g.y / TS), n = Math.ceil(r / TS);
          for (let y = gy - n; y <= gy + n; y++) for (let x = gx - n; x <= gx + n; x++) {
            const cx = (x + 0.5) * TS, cy = (y + 0.5) * TS, d = Math.hypot(cx - g.x, cy - g.y);
            if (d < 26 || (d < r && Math.abs(angleDiff(g.ang, Math.atan2(cy - g.y, cx - g.x))) < g.demi + 0.25)) interdit.add(y * L + x);
          }
        }
        const c = cheminCases(j.x, j.y, p.x, p.y, false, false, interdit, true);
        bot.chemin = c && c.atteint ? c : null;
      }
      if (bot.chemin) avancer(bot, dt);
      return;
    }
    case 'reveiller': {
      const p = s.p; if (!p) return;
      if (j.vehicule) sortir(j);
      if (Math.hypot(p.x - j.x, p.y - j.y) < 18) { E.simuler('KeyE', true); B().etape(1 / 60); E.simuler('KeyE', false); return; }
      viser(bot, p.x, p.y, false); avancer(bot, dt); return;
    }
    case 'code': {
      // une attente scénarisée : le boss à mettre à genoux, le traître à régler
      const cible = (m.boss && !m.boss.mort && !m.boss.agenou && m.boss) || (m.traitre && !m.traitre.mort && m.traitre);
      if (cible && Math.hypot(cible.x - j.x, cible.y - j.y) > 150) { viser(bot, cible.x, cible.y, false); avancer(bot, dt); }
      return;
    }
    default: return;
  }
}
// toute la campagne, dans l'ordre, avec les rendez-vous et un contrat, depuis une partie neuve
export async function jouerTout(o = {}) {
  const ordre = ['arrivee', 'odile', 'dividende', 'horsbilan', 'canape', 'depanneuse', 'mainInvisible', 'rdv1', 'liquidation', 'rdv2', 'assemblee', 'quinze', 'cHuissier', 'tooBig', 'deuxCerveaux', 'contreMarche', 'conseil', 'rdv3', 'chambre15', 'trahison', 'liquidateur', 'personne', 'ennemi', 'blackMonday', 'retournement', 'derniereCotation'];
  const res = [];
  ETAT.relations.ivanka = Math.max(ETAT.relations.ivanka, 40);
  for (const id of o.seulement || ordre) {
    if (ETAT.missions.includes(id)) continue;
    const r = await jouer(id, o);
    res.push(r);
    window.__qaProgres = res.map((x) => x.id + (x.ok ? ' ok' : ' KO')).join(', ');
    window.__qaPartiel = res;
    if (!r.ok && !o.continuer) break;
    pas(30); await attendre(10);
  }
  return res;
}
// la difficulté réelle : chaque mission jouée par un joueur automatique qui PEUT mourir. On compte ses morts,
// les dégâts qu'il encaisse et les tirs ennemis. Une mission ratée en mode mortel est rejouée en mode normal pour
// que la campagne continue, et l'échec reste noté.
export async function mesurerTout(o = {}) {
  const ordre = ['arrivee', 'odile', 'dividende', 'horsbilan', 'canape', 'depanneuse', 'mainInvisible', 'rdv1', 'liquidation', 'cOffshore', 'rdv2', 'assemblee', 'quinze', 'cHuissier', 'cBaron', 'tooBig', 'cKevin', 'deuxCerveaux', 'contreMarche', 'conseil', 'rdv3', 'chambre15', 'trahison', 'liquidateur', 'personne', 'ennemi', 'blackMonday', 'retournement', 'derniereCotation'];
  const res = [];
  let cpt = null;
  const H = histoire;
  const surMission = () => cpt && H.R.mission && H.R.mission.def.id === cpt.id;
  bus.on('mort', ({ victime }) => { if (surMission() && victime === M.joueur) cpt.morts++; });
  bus.on('blesse', ({ cible, n }) => { if (surMission() && cible === M.joueur) cpt.degats += n; });
  bus.on('tir', ({ tireur }) => { if (surMission() && tireur && tireur !== M.joueur) cpt.tirs++; });
  ETAT.relations.ivanka = Math.max(ETAT.relations.ivanka, 40);
  for (const id of o.seulement || ordre) {
    if (ETAT.missions.includes(id)) continue;
    cpt = { id, morts: 0, degats: 0, tirs: 0 };
    const r = await jouer(id, { ...o, mortel: true });
    const ligne = { id, ok: r.ok, morts: cpt.morts, degats: Math.round(cpt.degats), tirs: cpt.tirs, duree: r.duree, etapes: r.etapes.map((x) => x[0] + ' ' + x[1] + (x[2] ? ' ' + x[2] : '')).join(', ') };
    cpt = null;
    if (!r.ok) { const r2 = await jouer(id, { ...o, mortel: false }); ligne.rattrapage = r2.ok; }
    res.push(ligne);
    window.__mesuresMissions = res;
    window.__qaProgres = res.map((x) => x.id + ' ' + (x.ok ? 'ok' : 'KO') + ' ' + x.morts + 'm').join(', ');
    if (!ETAT.missions.includes(id) && !o.continuer) break;
    pas(30); await attendre(10);
  }
  return res;
}
Object.assign(qa, { jouer, jouerTout, cheminCases, mesurerTout });
if (window.BOBI) window.BOBI.qa = qa;
