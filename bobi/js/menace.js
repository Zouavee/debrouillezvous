/* L'indice de menace financière : ce que le CAC 40 pense de toi, de 0 à 5.
   Chaque niveau fait sortir d'autres forces. On le fait baisser en se cachant, en se réfugiant
   (parkings, QG), ou en blanchissant sa voiture à la Laverie Offshore. */
import { M, bus, autour, estVehicule, voit, ajouterPerso, ajouterVehicule, entrer, sortir, blesser } from './monde.js';
import { TS, T, tuile, roulable, marchable, batimentEn, aretes } from './carte.js';
import { LOOKS } from './persos.js';
import { majChamps, alerter } from './ia.js';
import { vitesse } from './vehicules.js';
import { ETAT, payer } from './etat.js';
import { H } from './util.js';
import { spriteVoiture, MODELES } from './vehicules.js';

export const NIVEAUX = ['Calme plat', 'Sous surveillance', 'Audit hostile', 'OPA hostile', 'Crise systémique', 'Effondrement du marché'];
export const MENACE = { valeur: 0, niveau: 0, vu: false, tCache: 0, min: 0, max: 5, gele: false, maxAtteint: 0 };

// la cote de Mercure change la sévérité du CAC 40 (cote.js règle ce facteur : soldé plus vite, premium presque pas)
let indulgence = () => 1;
export function reglerIndulgence(f) { indulgence = f; }
export function ajouterMenace(n, raison) {
  if (MENACE.gele) return;
  const avant = MENACE.niveau;
  try { n *= indulgence(); } catch (e) {}
  MENACE.valeur = Math.min(MENACE.max + 0.99, MENACE.valeur + n);
  MENACE.niveau = Math.max(MENACE.min, Math.floor(MENACE.valeur));
  MENACE.tCache = 0;
  if (MENACE.niveau > avant) { bus.emit('menaceMonte', { niveau: MENACE.niveau, raison }); MENACE.maxAtteint = Math.max(MENACE.maxAtteint, MENACE.niveau); }
}
export function fixerMenace(niveau, o = {}) {
  // pendant une mission, le niveau fixé par le scénario devient aussi un plafond (un cran au-dessus) : abattre des
  // agents ne déclenche plus une escalade jusqu'à 5, avec des renforts sans fin (remis à 5 à la fin de la mission)
  if (M.enMission) MENACE.max = Math.min(5, o.min != null ? Math.max(niveau, 1) : Math.max(niveau + 1, 2));
  MENACE.valeur = Math.max(MENACE.valeur, niveau + 0.5);
  if (o.min != null) MENACE.min = o.min;
  MENACE.niveau = Math.max(MENACE.min, Math.floor(MENACE.valeur));
  MENACE.tCache = 0;
  MENACE.maxAtteint = Math.max(MENACE.maxAtteint, MENACE.niveau);
  bus.emit('menaceMonte', { niveau: MENACE.niveau, raison: o.raison || 'mission' });
}
export function effacerMenace() {
  MENACE.valeur = 0; MENACE.niveau = 0; MENACE.min = 0; MENACE.tCache = 0; MENACE.envoiVoitures = 0; MENACE.envoiPietons = 0;
  for (const p of M.persos) if (p.faction === 'cac40' && !p.garde) p.retraite = true;
  for (const v of M.vehicules) if (v.mod.cac && !v.garde) { v.alerte = false; if (v.ia && v.conducteur) v.ia = { mode: 'fuite' }; v.retraite = true; }
  bus.emit('menaceZero');
}

// témoins : un crime ne compte que si quelqu'un le voit
function temoin(x, y) {
  for (const p of autour(x, y, 200, (e) => !estVehicule(e) && !e.mort && e !== M.joueur && (e.faction === 'civil' || e.faction === 'cac40'))) if (voit(p.x, p.y, x, y)) return p;
  return null;
}
let tTirSignale = 0;
bus.on('mort', ({ victime, tueur }) => {
  if (tueur !== M.joueur && !(tueur && tueur.vehicule && tueur.vehicule.conducteur === M.joueur)) return;
  if (victime.faction === 'civil') { ETAT.conscience.civils++; if (temoin(victime.x, victime.y)) ajouterMenace(0.65, 'meurtre'); }
  else if (victime.faction === 'cac40') { ETAT.conscience.agents++; ajouterMenace(0.9, 'agent abattu'); }
  else if (victime.faction === 'ennemi') ETAT.conscience.ennemis = (ETAT.conscience.ennemis || 0) + 1;
});
bus.on('blesse', ({ cible, source }) => {
  if (source !== M.joueur || cible.mort) return;
  if (cible.faction === 'cac40') ajouterMenace(0.3, 'agent blessé');
  else if (cible.faction === 'civil' && !cible.voleur && temoin(cible.x, cible.y)) ajouterMenace(0.12, 'agression');
});
bus.on('tir', ({ tireur, x, y }) => {
  if (tireur !== M.joueur) { alerter(x, y, 200); return; }
  alerter(x, y, 260);
  tTirSignale -= 1;
  if (tTirSignale > 0) return;
  tTirSignale = 3;
  const agents = autour(x, y, 240, (e) => !estVehicule(e) && e.faction === 'cac40' && !e.mort).length;
  if (agents) ajouterMenace(0.2, 'coups de feu');
  else if (temoin(x, y)) ajouterMenace(0.08, 'coups de feu signalés');
});
bus.on('renverse', ({ p, v }) => { if (v.conducteur === M.joueur && p.faction === 'civil' && temoin(p.x, p.y)) ajouterMenace(0.18, 'délit de fuite'); });
bus.on('carjacking', ({ victime }) => { if (temoin(victime.x, victime.y)) ajouterMenace(0.22, 'vol de véhicule'); });
bus.on('alarme', () => ajouterMenace(0.25, 'alarme'));
bus.on('vehiculeDetruit', ({ v }) => { if (v.mod.cac && v.dernierAgresseur === M.joueur) ajouterMenace(0.8, 'véhicule saisi'); });
bus.on('vehiculeTouche', ({ v }) => { if (v.mod.cac) ajouterMenace(0.15, 'véhicule visé'); });
// les agents qui t'agrippent : au bout d'un moment, c'est l'arrestation
bus.on('agrippe', ({ dt, voiture }) => {
  const j = M.joueur;
  if (j.mort || (j.vehicule && (!voiture || vitesse(j.vehicule) > 30))) return;
  j.agrippe = (j.agrippe || 0) + dt * 1.4;
  if (j.agrippe > 2.2) { j.agrippe = 0; bus.emit('arrete'); }
});

/* ---------- Les forces ---------- */
const PLAN = [
  { voitures: 0, pietons: 0, drones: 0 },
  { voitures: 1, pietons: 0, drones: 0, types: ['conformite'], role: 'suivre' },
  { voitures: 2, pietons: 2, drones: 0, types: ['conformite', 'audit'], role: 'percuter', arrestation: 1 },
  { voitures: 3, pietons: 2, drones: 0, types: ['conformite', 'opa', 'audit'], role: 'percuter', arme: 'dissuasif', barrages: 1 },
  { voitures: 4, pietons: 3, drones: 1, types: ['opa', 'conformite', 'opa', 'audit'], role: 'percuter', arme: 'liquidite', lourds: 1, barrages: 1 },
  { voitures: 5, pietons: 4, drones: 2, types: ['opa', 'opa', 'conformite', 'audit'], role: 'percuter', arme: 'liquidite', lourds: 1, barrages: 1 }
];
let tForces = 0, tBarrage = 12, tVue = 0;
// la piste est chaude tant qu'ils t'ont vu il y a moins de quatre secondes ; après, ils ne savent pas où tu es :
// ils fouillent l'endroit où ils t'ont vu pour la dernière fois (avant, ils te suivaient à travers les murs)
export function pisteChaude() { return MENACE.vu || !MENACE.derniere || M.t - MENACE.derniere.t < 4; }
export function majMenace(dt) {
  majChamps(dt);
  const j = M.joueur, e = j.vehicule || j;
  // vu ou pas ?
  tVue -= dt;
  if (tVue <= 0) {
    tVue = 0.25;
    MENACE.vu = false;
    if (MENACE.niveau > 0) {
      // dans un refuge (garage, parking), on n'est vu que par ceux qui sont entrés : une voiture garée devant la
      // porte ne voit rien. Avant, elle « voyait » par l'ouverture et la menace ne retombait jamais
      const abri = batimentEn(e.x, e.y);
      const cache = abri && abri.refuge;
      for (const p of M.persos) {
        if (p.mort || p.retraite || p.faction !== 'cac40') continue;
        const pv = p.vehicule || p;
        // un toit arrête les drones (même s'ils survolent le bâtiment) ; dehors, on ne voit pas dedans
        if (cache && (p.drone || batimentEn(pv.x, pv.y) !== abri)) continue;
        const d = Math.hypot(pv.x - e.x, pv.y - e.y);
        if (d < (p.drone ? 300 : 230) && (p.drone || voit(pv.x, pv.y, e.x, e.y))) { MENACE.vu = true; MENACE.derniere = { x: e.x, y: e.y, t: M.t }; break; }
      }
    }
  }
  const b = batimentEn(e.x, e.y);
  const refuge = b && b.refuge;
  if (MENACE.niveau > 0) {
    if (MENACE.vu) MENACE.tCache = 0;
    else {
      MENACE.tCache += dt * (refuge ? 3.5 : 1);
      const delai = 7 + MENACE.niveau * 2.6;
      if (MENACE.tCache > delai && MENACE.niveau > MENACE.min) {
        MENACE.tCache = 0;
        MENACE.valeur = Math.max(0, Math.floor(MENACE.valeur) - 1 + (MENACE.niveau - 1 > 0 ? 0.3 : 0));
        MENACE.niveau = Math.max(MENACE.min, Math.floor(MENACE.valeur));
        bus.emit('menaceBaisse', { niveau: MENACE.niveau });
        if (MENACE.niveau === 0) effacerMenace();
      }
    }
  }
  MENACE.refuge = !!refuge;
  // la ville réagit au niveau 5 : coupures, pannes
  M.panne = !!M.panneForcee || (MENACE.niveau >= 5 && Math.sin(M.t * 0.7) > 0.6);
  forces(dt);
  feux(dt);
}

function forces(dt) {
  tForces -= dt;
  if (tForces > 0) return;
  tForces = 0.6;
  const j = M.joueur, e = j.vehicule || j;
  const plan = PLAN[MENACE.niveau];
  // ceux qui sont loin ou en retraite disparaissent
  for (const v of M.vehicules) if ((v.mod.cac && v.retraite || v.horsCarte) && Math.hypot(v.x - e.x, v.y - e.y) > 420 && !v.garde) v.supprimer = true;
  for (const p of M.persos) if (p.faction === 'cac40' && (p.retraite || p.mort) && Math.hypot(p.x - e.x, p.y - e.y) > 420 && !p.garde) p.supprimer = true;
  M.vehicules = M.vehicules.filter((v) => !v.supprimer);
  const restantes = new Set(M.vehicules);
  M.persos = M.persos.filter((p) => (!p.supprimer && (!p.vehicule || restantes.has(p.vehicule) || p.garde)) || p === M.joueur);
  if (!MENACE.niveau) return;
  const voitures = M.vehicules.filter((v) => v.mod.cac && !v.detruit && !v.retraite && v.conducteur && !v.conducteur.mort && !v.garde);
  // les rôles suivent le niveau : discrets au 1, gyrophares et éperonnage au-dessus
  for (const v of voitures) {
    if (!v.ia || v.ia.mode !== 'poursuite') continue;
    v.alerte = MENACE.niveau >= 2;
    if (MENACE.niveau >= 2 && v.ia.role === 'suivre') v.ia.role = H() < 0.35 ? 'couper' : 'percuter';
    v.ia.descendre = MENACE.niveau >= 2 && !M.flotteSansTir;
  }
  // les renforts arrivent là où ils te savent : sur toi si la piste est chaude, sinon autour de ta dernière position
  const centre = pisteChaude() ? e : MENACE.derniere || e;
  // la Conformité compte ses pertes : un budget de renforts par poursuite, remis à zéro quand on l'a semée
  const budget = 2 + MENACE.niveau * 2;
  if (voitures.length < plan.voitures && (MENACE.envoiVoitures || 0) < 1 + MENACE.niveau) {
    const pt = surRoute(centre.x, centre.y, MENACE.niveau === 1 ? 300 : 340, MENACE.niveau === 1 ? 420 : 520);
    if (pt) {
      const type = plan.types[Math.floor(H() * plan.types.length)];
      const v = ajouterVehicule(type, pt[0], pt[1], Math.atan2(e.y - pt[1], e.x - pt[0]));
      MENACE.envoiVoitures = (MENACE.envoiVoitures || 0) + 1;
      v.alerte = MENACE.niveau >= 2;
      if (MENACE.niveau === 1) bus.emit('filature', { v });
      const c = ajouterPerso({ faction: 'cac40', type: 'agent', look: LOOKS.agent, pv: 70, pvMax: 70, arme: plan.arme || null, precision: 0.5 + MENACE.niveau * 0.08 });
      if (plan.arme) c.armes[plan.arme] = { chargeur: 30, reserve: 999 };
      entrer(c, v);
      v.ia = { mode: 'poursuite', role: plan.role === 'suivre' ? 'suivre' : H() < 0.35 ? 'couper' : 'percuter', hargne: 0.8 + MENACE.niveau * 0.05 + H() * 0.1, descendre: MENACE.niveau >= 2 && !M.flotteSansTir };
      // un équipage par voiture, deux pour un fourgon d'audit : ce sont eux qui descendent se battre
      v.equipage = MENACE.niveau >= 2 ? (type === 'audit' ? 2 : 1) : 0;
    }
  }
  const pietons = M.persos.filter((p) => p.faction === 'cac40' && !p.drone && !p.vehicule && !p.mort && !p.retraite && !p.garde).length;
  if (!j.vehicule && !M.flotteSansTir && pietons < plan.pietons && (MENACE.envoiPietons || 0) < budget) {
    MENACE.envoiPietons = (MENACE.envoiPietons || 0) + 1;
    const pt = aPied(centre.x, centre.y, 240, 380);
    if (pt) agent(pt[0], pt[1], plan);
  }
  const drones = M.persos.filter((p) => p.drone && !p.mort).length;
  if (drones < plan.drones && !M.flotteSansTir) {
    const a = H() * 6.3;
    const d = ajouterPerso({ x: centre.x + Math.cos(a) * 300, y: centre.y + Math.sin(a) * 300, faction: 'cac40', type: 'drone', drone: true, pv: 30, pvMax: 30, arme: MENACE.niveau >= 5 ? 'dissuasif' : null, r: 6 });
    if (d.arme) d.armes[d.arme] = { chargeur: 99, reserve: 999 };
    d.ia = { mode: 'drone' };
  }
  // barrages : deux voitures en travers, devant toi
  tBarrage -= 0.6;
  if (plan.barrages && j.vehicule && tBarrage <= 0 && vitesse(j.vehicule) > 90) {
    tBarrage = 22 + H() * 10;
    const v = j.vehicule, s = vitesse(v);
    const ux = v.vx / s, uy = v.vy / s;
    for (let dd = 300; dd < 420; dd += 20) {
      const x = v.x + ux * dd, y = v.y + uy * dd;
      if (tuile(Math.floor(x / TS), Math.floor(y / TS)) !== T.ROUTE) continue;
      const perp = Math.atan2(uy, ux) + Math.PI / 2;
      for (const k of [-1, 1]) {
        const bx = x + Math.cos(perp) * 15 * k, by = y + Math.sin(perp) * 15 * k;
        if (!roulable(tuile(Math.floor(bx / TS), Math.floor(by / TS)))) continue;
        const b = ajouterVehicule(H() < 0.5 ? 'opa' : 'conformite', bx, by, perp + (H() - 0.5) * 0.3, { alerte: true });
        b.ia = { mode: 'arret' }; b.barrage = true;
        b.conducteur = null;
        agent(bx - ux * 22, by - uy * 22, plan);
      }
      bus.emit('barrage', { x, y });
      break;
    }
  }
}
function agent(x, y, plan) {
  const lourd = plan.lourds && H() < 0.3;
  const arme = lourd ? 'pompe' : plan.arme || null;
  const p = ajouterPerso({ x, y, faction: 'cac40', type: lourd ? 'lourd' : 'agent', look: lourd ? LOOKS.lourd : LOOKS.agent, pv: lourd ? 160 : 70, pvMax: lourd ? 160 : 70, arme, vitesse: 58, precision: 0.45 + MENACE.niveau * 0.08 });
  if (arme) p.armes[arme] = { chargeur: 30, reserve: 999 };
  p.ia = plan.arrestation && !arme ? { mode: 'arrestation' } : { mode: 'combat', t: 0 };
  return p;
}
bus.on('agentsDescendent', ({ v }) => {
  if (!v.equipage) return;
  const plan = PLAN[MENACE.niveau] || PLAN[2];
  for (let i = 0; i < v.equipage; i++) {
    const a = v.ang + Math.PI / 2 * (i % 2 ? 1 : -1);
    agent(v.x + Math.cos(a) * 14 - Math.cos(v.ang) * i * 8, v.y + Math.sin(a) * 14 - Math.sin(v.ang) * i * 8, plan);
  }
  v.equipage = 0;
  if (v.conducteur && !v.conducteur.mort) { const c = v.conducteur; sortir(c); c.ia = plan.arme ? { mode: 'combat', t: 0 } : { mode: 'arrestation' }; }
});
function surRoute(x, y, dmin, dmax) {
  for (let essai = 0; essai < 30; essai++) {
    const a = H() * 6.3, d = dmin + H() * (dmax - dmin);
    const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
    const tx = Math.floor(px / TS), ty = Math.floor(py / TS);
    if (tuile(tx, ty) === T.ROUTE && tuile(tx + 1, ty) === T.ROUTE && tuile(tx, ty + 1) === T.ROUTE) return [(tx + 0.5) * TS, (ty + 0.5) * TS];
  }
  return null;
}
function aPied(x, y, dmin, dmax) {
  for (let essai = 0; essai < 30; essai++) {
    const a = H() * 6.3, d = dmin + H() * (dmax - dmin);
    const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
    const tx = Math.floor(px / TS), ty = Math.floor(py / TS);
    const t = tuile(tx, ty);
    if (t === T.TROTTOIR || t === T.ROUTE || t === T.PAVES) return [(tx + 0.5) * TS, (ty + 0.5) * TS];
  }
  return null;
}

/* ---------- Les feux de circulation ---------- */
import { noeuds } from './carte.js';
const DUREES = [9, 1.6, 9, 1.6];
function feux(dt) {
  for (const n of noeuds) {
    if (!n.feu) continue;
    n.feu.t += dt * (M.panne ? 4 : 1);
    if (n.feu.t > DUREES[n.feu.phase]) { n.feu.t = 0; n.feu.phase = (n.feu.phase + 1) % 4; }
  }
}

/* ---------- La Laverie Offshore : on blanchit la voiture, l'indice retombe ---------- */
export function laverie(b) {
  const j = M.joueur, v = j.vehicule;
  if (!v || !b || b.nom !== 'Laverie Offshore') return false;
  if (MENACE.niveau === 0) return 'propre';
  if (MENACE.min > 0) return 'impose';
  if (MENACE.vu) return 'vu';
  const prix = 350 * MENACE.niveau;
  if (ETAT.argent < prix) return 'pauvre';
  payer(prix);
  const couleurs = v.mod.couleurs.filter((c) => c !== v.couleur);
  v.couleur = couleurs.length ? couleurs[Math.floor(H() * couleurs.length)] : v.couleur;
  v.sprite = spriteVoiture(v.mod, v.couleur, v.id * 13 + 7);
  v.pv = Math.max(v.pv, v.pvMax * 0.85);
  effacerMenace();
  return prix;
}
