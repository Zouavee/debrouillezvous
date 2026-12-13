/* Mercure sous tes doigts : marcher, courir, viser à la souris, tirer, cogner, voler une voiture,
   conduire, tirer par la fenêtre, interagir avec le monde. */
import { E, souris } from './entree.js';
import { M, bus, autour, estVehicule, entrer, sortir, blesser, bulle, obstacles } from './monde.js';
import { deplacer } from './persos.js';
import { tirer, ARMES, ORDRE } from './armes.js';
import { vitesse, avancee, cercles } from './vehicules.js';
import { ecran, versMonde } from './rendu.js';
import { ETAT, payer } from './etat.js';
import { props, TS } from './carte.js';
import { angleDiff, H } from './util.js';
import { MERCURE } from './textes.js';
import { dire } from './ia.js';

export const ctrl = { actif: true, vise: false, interaction: null };

export function majJoueur(dt) {
  const j = M.joueur;
  if (!j || j.mort) return;
  j.recul = Math.max(0, j.recul - dt * 5);
  j.coup = Math.max(0, (j.coup || 0) - dt);
  j.cadence = Math.max(0, (j.cadence || 0) - dt);
  if (j.rechargement > 0) {
    j.rechargement -= dt;
    if (j.rechargement <= 0) finirRecharge(j);
  }
  if (j.agrippe > 0) j.agrippe = Math.max(0, j.agrippe - dt * 0.5);
  if (M.t - (j.tBlesse == null ? -99 : j.tBlesse) > 4.5 && j.pv < 70) j.pv = Math.min(70, j.pv + dt * 7);
  if (!ctrl.actif) { if (j.vehicule && j.vehicule.conducteur === j) j.vehicule.cmd = { gaz: 0, dir: 0, frein: true }; j.bouge = false; return; }
  const [mx, my] = versMonde(souris.x / ecran.echelle, souris.y / ecran.echelle);
  j.mire = { x: mx, y: my };
  changerArme(j);
  if (j.vehicule) return conduire(j, dt, mx, my);
  // à pied
  let dx = (E.tient('droite') ? 1 : 0) - (E.tient('gauche') ? 1 : 0);
  let dy = (E.tient('bas') ? 1 : 0) - (E.tient('haut') ? 1 : 0);
  const n = Math.hypot(dx, dy) || 1;
  const court = E.tient('courir');
  const v = (court ? 84 : 54) * (j.blesse ? 0.8 : 1);
  if (j.renverse > 0) { dx = dy = 0; }
  deplacer(j, (dx / n) * v, (dy / n) * v, dt, obstacles);
  j.vx = (dx / n) * v; j.vy = (dy / n) * v;
  // le regard suit la souris (ou la marche si la souris dort)
  const aMire = Math.atan2(my - j.y, mx - j.x);
  if (souris.bouge || souris.bas) j.ang = aMire; else if (dx || dy) j.ang += angleDiff(j.ang, Math.atan2(dy, dx)) * Math.min(1, dt * 12);
  j.vise = j.arme !== 'poing';
  if (souris.bas || E.tient('tir')) feu(j, j.ang);
  if (E.vient('recharger')) recharger(j);
  if (E.vient('vehicule')) monter(j);
  if (E.vient('agir')) agir(j);
  interactionsProches(j);
}

function conduire(j, dt, mx, my) {
  const v = j.vehicule;
  if (v.conducteur !== j) { if (E.vient('vehicule')) sortir(j); return; }
  const gaz = (E.tient('haut') ? 1 : 0) - (E.tient('bas') ? 1 : 0);
  const dir = (E.tient('droite') ? 1 : 0) - (E.tient('gauche') ? 1 : 0);
  v.cmd = { gaz, dir, frein: E.tient('frein') };
  if (v.fige > 0) { v.fige -= dt; v.cmd = { gaz: 0, dir: 0, frein: true }; }
  if (E.vient('klaxon')) { v.klaxon = 0.35; bus.emit('klaxon', { v, joueur: true }); }
  if (E.vient('radio')) bus.emit('radioSuivante');
  if (E.vient('vehicule')) {
    if (vitesse(v) < 70) { sortir(j); return; }
    // sauter d'une voiture lancée : ça fait mal
    sortir(j); blesser(j, 12 + vitesse(v) * 0.05, null, 'chute'); j.renverse = 0.6; j.vx = v.vx * 0.5; j.vy = v.vy * 0.5;
    return;
  }
  // tir par la fenêtre, sur les côtés (pistolet et pistolet-mitrailleur)
  const a = ARMES[j.arme];
  if ((souris.bas || E.tient('tir')) && a && !a.melee && !a.roquette && !a.plombs && !a.impulsion) {
    let ang = Math.atan2(my - v.y, mx - v.x);
    const ecart = angleDiff(v.ang, ang);
    if (Math.abs(ecart) < 0.5) ang = v.ang + Math.sign(ecart || 1) * 0.5;
    feu(j, ang, { x: v.x, y: v.y });
  }
  j.x = v.x; j.y = v.y;
}

function feu(j, ang, depuis) {
  const a = ARMES[j.arme];
  if (j.cadence > 0 || j.rechargement > 0) return;
  if (a.melee) { coup(j); return; }
  const m = ETAT.armes[j.arme];
  if (!m) return;
  if (m.chargeur <= 0) { if (m.reserve > 0) recharger(j); else { bus.emit('cliquetis'); j.cadence = 0.3; } return; }
  j.armes = ETAT.armes;
  const sx = j.x, sy = j.y;
  if (depuis) { j.x = depuis.x; j.y = depuis.y; }
  const r = tirer(M, j, ang, { precision: depuis ? 0.7 : 1 });
  j.x = sx; j.y = sy;
  j.cadence = a.cadence;
  if (r && !r.vide) { bus.emit('tir', { tireur: j, x: r.x, y: r.y, arme: j.arme }); M.camera.secousse = Math.max(M.camera.secousse, a.recul * 2.2); }
}
function coup(j) {
  j.cadence = ARMES.poing.cadence; j.coup = 0.15;
  bus.emit('coupDePoing', { j });
  for (const q of autour(j.x, j.y, 16, (e) => !estVehicule(e) && e !== j && !e.mort)) {
    const d = Math.hypot(q.x - j.x, q.y - j.y);
    if (d > 15 || Math.abs(angleDiff(j.ang, Math.atan2(q.y - j.y, q.x - j.x))) > 0.9) continue;
    blesser(q, ARMES.poing.degats, j, 'coup');
    q.vx = Math.cos(j.ang) * 120; q.vy = Math.sin(j.ang) * 120; q.renverse = 0.25;
    if (q.faction === 'civil' && !q.mort && q.ia) {
      if (q.type === 'fetard' && H() < 0.5) q.ia = { mode: 'combat', t: 0 };
      else q.ia = { mode: 'fuit', t: 5, danger: { x: j.x, y: j.y } };
    }
    return;
  }
}
function recharger(j) {
  const a = ARMES[j.arme], m = ETAT.armes[j.arme];
  if (!m || a.melee || m.reserve <= 0 || m.chargeur >= a.chargeur || j.rechargement > 0) return;
  j.rechargement = a.recharge;
  bus.emit('recharge', { j });
}
function finirRecharge(j) {
  const a = ARMES[j.arme], m = ETAT.armes[j.arme];
  if (!m) return;
  const n = Math.min(a.chargeur - m.chargeur, m.reserve);
  m.chargeur += n; m.reserve -= n;
}
function changerArme(j) {
  const dispo = ORDRE.filter((k) => ETAT.armes[k]);
  let i = dispo.indexOf(j.arme);
  let nouvelle = null;
  if (souris.molette) nouvelle = dispo[(i + Math.sign(souris.molette) + dispo.length) % dispo.length];
  if (E.vient('armeSuivante')) nouvelle = dispo[(i + 1) % dispo.length];
  for (let k = 1; k <= 6; k++) if (E.vient('arme' + k) && ETAT.armes[ORDRE[k - 1]]) nouvelle = ORDRE[k - 1];
  if (nouvelle && nouvelle !== j.arme) { j.arme = nouvelle; ETAT.arme = nouvelle; j.rechargement = 0; bus.emit('changeArme', { arme: nouvelle }); }
}

// monter dans la voiture la plus proche (et virer le conducteur s'il y en a un)
function monter(j) {
  // la distance à la carrosserie, pas au centre : on monte dans une limousine par l'arrière aussi
  let meilleur = null, md = 12;
  for (const v of autour(j.x, j.y, 40, estVehicule)) {
    if (v.detruit || v.feu > 0) continue;
    let d = 1e9;
    for (const [cx, cy, r] of cercles(v)) d = Math.min(d, Math.hypot(cx - j.x, cy - j.y) - r);
    if (d < md) { md = d; meilleur = v; }
  }
  if (!meilleur) return;
  const v = meilleur, avant = v.conducteur;
  if (v.verrouille) { bulle(j, 'Fermée.'); return; }
  if (avant && avant !== j) {
    if (H() < 0.6) bulle(j, MERCURE.carjack[Math.floor(H() * MERCURE.carjack.length)]);
    setTimeout(() => { if (!avant.mort) dire(avant, 'vole', true); }, 400);
  }
  if (v.garee && v.alarme && !avant) { v.alarmeSonne = 8; bus.emit('alarme', { v }); }
  entrer(j, v);
  v.garee = false;
  v.dernierConducteur = j;
  if (v.ia && v.ia.mode === 'circule') v.ia = null;
  for (const p of M.persos) if (p.ia && p.ia.mode === 'compagnon' && p.compagnon && !p.vehicule) p.ia.attendVoiture = false;
}

// E : lire une affiche, décrocher une cabine, filer une pièce, parler aux gens qui ont un nom
function agir(j) {
  const c = ctrl.interaction;
  if (c) { bus.emit('agir', c); return; }
}
let tInter = 0;
function interactionsProches(j) {
  tInter -= M.dt;
  if (tInter > 0) return;
  tInter = 0.12;
  let meilleur = null, md = 22;
  // les personnages qui ont quelque chose à dire ou à donner
  for (const p of autour(j.x, j.y, 24, (e) => !estVehicule(e) && e !== j && !e.mort)) {
    const d = Math.hypot(p.x - j.x, p.y - j.y);
    if (d >= md) continue;
    if (p.parler) { md = d; meilleur = { type: 'parler', p, texte: p.parlerTexte || 'parler' }; }
    else if (p.ia && p.ia.mode === 'quemande') { md = d; meilleur = { type: 'aumone', p, texte: 'donner 5 €' }; }
  }
  if (!meilleur) for (const pr of props) {
    if (pr.type !== 'affiche' && pr.type !== 'cabine' && pr.type !== 'guichet') continue;
    const d = Math.hypot(pr.x - j.x, pr.y - j.y);
    if (d < md) { md = d; meilleur = { type: pr.type, prop: pr, texte: pr.type === 'affiche' ? 'lire' : pr.type === 'cabine' ? 'décrocher' : pr.texteAction || 'utiliser' }; }
  }
  for (const z of M.zonesAction || []) {
    const d = Math.hypot(z.x - j.x, z.y - j.y);
    if (d < (z.r || 20) && d < md + 6) { md = d; meilleur = { type: 'zone', zone: z, texte: z.texte }; }
  }
  ctrl.interaction = meilleur;
}

bus.on('agir', (c) => {
  if (c.type === 'aumone') {
    if (ETAT.argent < 5) { bulle(M.joueur, 'J\'ai rien. Comme toi.'); return; }
    payer(5);
    ETAT.conscience.aumones++;
    bulle(c.p, ['Que Dieu te... non, laisse, merci.', 'T\'es un vrai. Un vrai.', 'Je te le rends mardi. Quel mardi, je sais pas.'][Math.floor(H() * 3)]);
    c.p.ia = { mode: 'flane', t: 0, dir: H() * 6.3, pause: 0 };
    bus.emit('aumone', c.p);
  }
});
