/* L'histoire de BOBI : le moteur des missions, les dialogues, le téléphone, les fins.
   Une mission = une suite d'étapes (aller, parler, tuer, survivre, filer, livrer, choisir...).
   Les choix s'inscrivent dans ETAT.choix et les relations ; les missions suivantes et l'épilogue les relisent. */
import { M, bus, ajouterPerso, ajouterVehicule, entrer, sortir, autour, estVehicule, bulle, lieux, voit, tuer, paroles } from './monde.js';
import { LOOKS, lookCivil } from './persos.js';
import { TS, T, tuile, batimentEn, OX, OY, solideCase, nomRue } from './carte.js';
import { ctrl } from './joueur.js';
import { E } from './entree.js';
import { ETAT, sauver, gagner, payer, relation, choix as noterChoix } from './etat.js';
import { MENACE, fixerMenace, effacerMenace, laverie, ajouterMenace } from './menace.js';
import { notifier, annoncer } from './hud.js';
import { vitesse } from './vehicules.js';
import { ARMES } from './armes.js';
import { creerJoueur, donnerArme, sauverPartie, poserObjets, differer } from './main.js';
import * as audio from './audio.js';
import { H } from './util.js';
import { CAMPAGNE, CONTRATS, NOMS, FINS, BOUTIQUE, IVANKA, RUE } from './campagne.js';
import { sortiePossible, proposerSortie } from './quartier.js';
import { billard, passer } from './lieux.js';

const $ = (s) => document.getElementById(s);
let ctx = null;
export function init(o) { ctx = o; }

/* ======================================================================
   Dialogues
   ====================================================================== */
const D = { actif: false, file: [], fin: null, ligne: null, ecrit: 0, choix: null, sel: 0, attente: [] };
export function enDialogue() { return D.actif && (!D.roulant || !!D.choix); }
export function parler(lignes, o = {}) {
  return new Promise((ok) => {
    // un aparté en cours s'efface devant tout le reste ; un aparté ne s'empile jamais derrière quoi que ce soit
    if (D.actif && D.o && D.o.aparte && !o.aparte) finirDialogue();
    if (D.actif && o.aparte) { ok(); return; }
    // un dialogue en cours n'est jamais écrasé : le suivant attend son tour
    if (D.actif) { D.attente.push({ lignes, o, ok }); return; }
    demarrerDialogue(lignes, o, ok);
  });
}
function demarrerDialogue(lignes, o, ok) {
  {
    D.actif = true; D.file = lignes.slice(); D.fin = ok; D.o = o; D.choix = null;
    // un appel ou une conversation en voiture : on garde les mains sur le volant, les sous-titres défilent seuls
    D.roulant = !!o.enRoulant;
    $('dialogue').classList.toggle('roulant', D.roulant);
    $('dialogue').classList.toggle('distance', !!o.distance);
    $('dialogue').classList.toggle('aparte', !!o.aparte);
    if (!D.roulant) ctrl.actif = false;
    // une scène qui prend la main : le joueur ne peut pas y mourir (il ne peut pas se défendre)
    M.scene = !D.roulant;
    $('dialogue').hidden = false;
    $('dialogue').querySelector('.bandes').hidden = !!o.sansBandes;
    document.body.classList.toggle('cinema', !o.sansBandes);
    if (o.vise) M.camera.vise = o.vise;
    ligneSuivante();
  }
}
// couper net (reprise au point de contrôle, échec) : rien ne se résout, la file est vidée
function couperDialogues() { D.attente = []; D.fin = null; D.choix = null; if (D.actif) finirDialogue(); }
function ligneSuivante() {
  const l = D.file.shift();
  $('dChoix').textContent = '';
  if (!l) { finirDialogue(); return; }
  if (typeof l === 'function') { const r = l(); if (r === false) { ligneSuivante(); return; } if (Array.isArray(r)) { D.file.unshift(...r); ligneSuivante(); return; } ligneSuivante(); return; }
  if (l.choix || l.options) { montrerChoix(l); return; }
  if (!Array.isArray(l)) { ligneSuivante(); return; }
  const [qui, texte, o] = l;
  let t = typeof texte === 'function' ? texte() : texte;
  if (typeof t !== 'string') { console.warn('BOBI : réplique vide', l); t = String(t == null ? '...' : t); }
  D.ligne = { qui, texte: t, o: o || {} };
  D.ecrit = 0; D.lu = 0;
  $('dQui').textContent = qui in NOMS ? NOMS[qui] : qui;
  $('dQui').dataset.prefixe = qui === 'radio' ? 'antenne' : 'appel';
  $('dQui').style.color = qui === 'mercure' ? '#ebe8e1' : qui === 'president' || qui === 'liquidateur' ? '#b8b5ae' : '';
  $('dTexte').textContent = '';
  $('dSuite').hidden = true;
  if (D.ligne.o.vise) M.camera.vise = D.ligne.o.vise;
}
function montrerChoix(l) {
  D.choix = l; D.ligne = null;
  if (D.roulant) ctrl.actif = false;
  $('dQui').textContent = l.qui ? (l.qui in NOMS ? NOMS[l.qui] : l.qui) : 'Mercure';
  $('dTexte').textContent = l.question || '';
  $('dSuite').hidden = true;
  const c = $('dChoix');
  l.options.forEach((op, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `<b>${i + 1}</b>`;
    b.append(document.createTextNode(op.t));
    if (i === 0) b.classList.add('sel');
    b.addEventListener('click', () => choisir(op));
    c.appendChild(b);
  });
}
function choisir(op) {
  audio.son('menu');
  const l = D.choix;
  D.choix = null;
  if (l.cle) noterChoix(l.cle, op.v);
  if (op.effet) { try { op.effet(); } catch (e) { console.warn('BOBI : effet de choix', e); } }
  if (op.suite) D.file.unshift(...(typeof op.suite === 'function' ? op.suite() : op.suite));
  if (D.roulant && !M.cinematique) ctrl.actif = true;
  ligneSuivante();
}
function finirDialogue() {
  D.actif = false; D.choix = null; D.ligne = null; M.scene = false;
  document.body.classList.remove('cinema');
  $('dialogue').hidden = true;
  M.camera.vise = null;
  if (!M.cinematique && !(M.joueur && M.joueur.tombe)) ctrl.actif = true;
  const f = D.fin; D.fin = null;
  if (f) f();
  const n = D.attente.shift();
  if (n) demarrerDialogue(n.lignes, n.o, n.ok);
}
// la machine à écrire, et la touche pour passer
function majDialogue(dt) {
  if (!D.actif) return;
  if (D.choix) {
    for (let i = 1; i <= 4; i++) if (E.touche('Digit' + i) && D.choix.options[i - 1]) { choisir(D.choix.options[i - 1]); return; }
    return;
  }
  if (!D.ligne) return;
  const t = D.ligne.texte;
  if (D.ecrit < t.length) {
    const avant = Math.floor(D.ecrit);
    D.ecrit = Math.min(t.length, D.ecrit + dt * 52);
    if (Math.floor(D.ecrit) !== avant) { $('dTexte').textContent = t.slice(0, Math.floor(D.ecrit)); if (Math.floor(D.ecrit) % 3 === 0) audio.son('texte'); }
    // en roulant, Espace et E servent à conduire : seule Entrée accélère le texte
    if ((!D.roulant && E.vient('passer')) || E.touche('Enter')) { D.ecrit = t.length; $('dTexte').textContent = t; }
    if (D.ecrit >= t.length) $('dSuite').hidden = D.roulant;
    return;
  }
  if (D.roulant) { D.lu += dt; if (D.lu > 1.4 + t.length * 0.045 || E.touche('Enter')) ligneSuivante(); return; }
  if (E.vient('passer') || E.touche('Enter')) ligneSuivante();
}
$('dialogue').addEventListener('click', (e) => { if (e.target.closest('button') || D.choix) return; if (!D.ligne) return; if (D.ecrit < D.ligne.texte.length) { D.ecrit = D.ligne.texte.length; $('dTexte').textContent = D.ligne.texte; } else ligneSuivante(); });

/* ======================================================================
   Personnages de mission
   ====================================================================== */
const PROFILS = {
  agent: { look: 'agent', pv: 58, faction: 'cac40', arme: 'dissuasif', precision: 0.6 },
  lourd: { look: 'lourd', pv: 140, faction: 'cac40', arme: 'pompe', precision: 0.55 },
  garde: { look: 'agent', pv: 60, faction: 'ennemi', arme: 'dissuasif', precision: 0.6 },
  gardeLourd: { look: 'lourd', pv: 130, faction: 'ennemi', arme: 'liquidite', precision: 0.55 },
  liquidateur: { look: 'liquidateur', pv: 520, faction: 'ennemi', arme: 'pompe', precision: 0.8, boss: true, vitesse: 64, nom: 'Le Liquidateur' },
  president: { look: 'president', pv: 120, faction: 'ennemi', arme: 'dissuasif', precision: 0.5, nom: 'Le Président' },
  architecte: { look: 'architecte', pv: 220, faction: 'allie', arme: 'dissuasif', precision: 0.75, nom: "L'Architecte", compagnon: true },
  ivanka: { look: 'ivanka', pv: 180, faction: 'allie', arme: 'liquidite', precision: 0.7, nom: 'Ivanka', compagnon: true },
  courtier: { look: 'courtier', pv: 90, faction: 'civil', nom: 'Le Courtier' },
  comptable: { look: 'comptable', pv: 90, faction: 'civil', nom: 'Le Comptable' },
  fantome: { look: 'fantome', pv: 90, faction: 'civil', nom: 'Le Fantôme' },
  sacha: { look: 'traitre', pv: 140, faction: 'ennemi', arme: 'liquidite', precision: 0.6, nom: 'Sacha' },
  civil: { look: null, pv: 40, faction: 'civil' }
};
export function creer(def) {
  const pr = PROFILS[def.qui] || PROFILS.civil;
  const pos = position(def.ou || def);
  const p = ajouterPerso({
    x: pos.x + (def.dx || 0), y: pos.y + (def.dy || 0), faction: def.faction || pr.faction, type: def.type || def.qui,
    look: def.look ? (LOOKS[def.look] || def.look) : pr.look ? LOOKS[pr.look] : lookCivil(def.typeCivil || 'costard'),
    pv: def.pv || pr.pv, pvMax: def.pv || pr.pv, arme: def.arme === undefined ? pr.arme || null : def.arme, precision: def.precision || pr.precision,
    boss: def.boss || pr.boss, vitesse: def.vitesse || pr.vitesse || 52, nom: def.nom || pr.nom || '', garde: true, compagnon: def.compagnon || pr.compagnon,
    ang: def.ang || 0, mission: true, argent: def.argent
  });
  if (p.arme) p.armes[p.arme] = { chargeur: ARMES[p.arme].chargeur, reserve: 999 };
  // une copie : sinon l'état de l'IA (alerte, voiture) s'écrit dans la mission et survit à « Recommencer »
  p.ia = def.ia ? { ...def.ia } : (p.compagnon ? { mode: 'compagnon' } : p.faction === 'civil' ? { mode: 'immobile' } : { mode: 'combat', t: 0 });
  if (def.parler) { p.parler = def.parler; p.parlerTexte = def.parlerTexte || 'parler'; }
  if (def.jamaisFuir) p.jamaisFuir = true;
  if (def.invulnerable) p.invulnerable = true;
  if (def.genou) p.genou = def.genou;
  if (def.finGenou) p.finGenou = true;
  if (def.force) p.force = def.force;
  if (R.mission) R.mission.entites.push(p);
  return p;
}
export function vehicule(def) {
  const pos = position(def.ou || def);
  const v = ajouterVehicule(def.type, pos.x + (def.dx || 0), pos.y + (def.dy || 0), def.ang || 0, { garde: true, couleur: def.couleur });
  if (def.verrouille) v.verrouille = true;
  if (def.invulnerable) v.invulnerable = true;
  if (R.mission && !def.persiste) R.mission.entites.push(v);
  return v;
}
export function position(o) {
  if (typeof o === 'string') return lieux[o] || { x: 0, y: 0 };
  if (o.lieu) { const l = lieux[o.lieu]; return { x: l.x + (o.dx || 0), y: l.y + (o.dy || 0) }; }
  if (o.t) return { x: (o.t[0] + OX + 0.5) * TS, y: (o.t[1] + OY + 0.5) * TS };
  return { x: o.x, y: o.y };
}
function entite() { return M.joueur.vehicule || M.joueur; }
// un point où l'on peut se tenir : si la case est un mur, la case libre la plus proche
function pointLibre(p) {
  const tx = Math.floor(p.x / TS), ty = Math.floor(p.y / TS);
  if (!solideCase(tx, ty)) return p;
  for (let r = 1; r <= 5; r++) {
    let meilleur = null, md = 1e9;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || solideCase(tx + dx, ty + dy)) continue;
      const x = (tx + dx + 0.5) * TS, y = (ty + dy + 0.5) * TS, d = Math.hypot(x - p.x, y - p.y);
      if (d < md) { md = d; meilleur = { x, y }; }
    }
    if (meilleur) return meilleur;
  }
  return p;
}
function distanceA(p) { const e = entite(); return Math.hypot(p.x - e.x, p.y - e.y); }

/* ======================================================================
   Le moteur des missions
   ====================================================================== */
export const R = { mission: null };
const ETAPES = {
  dialogue: {
    debut(e, m) { m.attente = true; parler(typeof e.lignes === 'function' ? e.lignes(m) : e.lignes, e).then(() => { m.attente = false; m.etapeFaite = true; }); },
    maj() { return false; }
  },
  appel: {
    debut(e, m) { audio.son('telephone'); notifier('Appel entrant', NOMS[e.de] || e.de, { vert: true, duree: 2000 }); m.attente = true; differer(0.9, () => { if (!R.mission || R.mission.etat !== m) return; parler(e.lignes, { ...e, sansBandes: true, enRoulant: true, distance: true }).then(() => { m.etapeFaite = true; }); }); },
    maj() { return false; }
  },
  aller: {
    debut(e, m) { m.cible = position(e.cible); M.marqueurs = [{ ...m.cible, rayon: e.rayon || 24 }]; M.objectif = e.texte; },
    maj(e, m) {
      const ent = entite();
      if (e.vehicule && !M.joueur.vehicule) { M.objectif = e.texteVoiture || 'Trouve une voiture.'; return false; }
      if (e.aPied && M.joueur.vehicule) { M.objectif = 'Descends de la voiture.'; return false; }
      M.objectif = e.texte;
      if (e.sansMenace && MENACE.niveau > 0) { M.objectif = 'Sème le CAC 40 avant d\'y aller.'; return false; }
      return Math.hypot(ent.x - m.cible.x, ent.y - m.cible.y) < (e.rayon || 24) && (!e.lent || vitesse(ent) < 40 || !ent.mod);
    },
    fin() { M.marqueurs = []; }
  },
  voiture: {
    debut(e) { M.objectif = e.texte || 'Trouve une voiture. F pour monter, n\'importe laquelle.'; },
    // la voiture demandée, sauf si elle n'existe plus (brûlée, à la casse) : alors n'importe laquelle
    maj(e) { const v = M.joueur.vehicule; return !!v && (!e.modele || v.type === e.modele || !M.vehicules.some((x) => x.type === e.modele && !x.detruit)); }
  },
  ramasser: {
    debut(e, m) { const p = position(e.ou); m.objet = { type: 'objet', x: p.x, y: p.y, mission: true, nom: e.nom }; M.objets.push(m.objet); M.marqueurs = [{ x: p.x, y: p.y }]; M.objectif = e.texte; m.pris = false; m.ecoute = (o) => { if (o === m.objet) { m.pris = true; notifier(e.nom || 'Récupéré', e.detail || ''); } }; bus.on('objetMission', m.ecoute); },
    maj(e, m) { return m.pris; },
    fin(e, m) { M.marqueurs = []; if (m.ecoute) bus.off('objetMission', m.ecoute); }
  },
  eliminer: {
    debut(e, m) {
      m.cibles = (e.cibles || []).map((d) => { const p = creer(d); p.cible = true; return p; });
      if (e.ciblesMission) for (const p of e.ciblesMission(m.mission)) if (p && !p.mort) { p.cible = true; m.cibles.push(p); }
      if (e.gardes) for (const d of e.gardes) creer(d);
      if (e.vehicules) for (const d of e.vehicules) { const v = vehicule(d); if (d.pour != null) m.cibles[d.pour].ia.vehicule = v; }
      M.objectif = e.texte;
    },
    maj(e, m) {
      M.marqueurs = m.cibles.filter((p) => !p.mort).map((p) => ({ x: (p.vehicule || p).x, y: (p.vehicule || p).y }));
      // trop loin, ou sortie de la ville (elle n'existe plus dans le monde) : elle s'est échappée
      for (const p of m.cibles) if (!p.mort && !p.epargne && (distanceA(p.vehicule || p) > (e.fuiteMax || 1100) || !M.persos.includes(p))) echouer(e.echecFuite || 'La cible s\'est échappée.');
      return m.cibles.every((p) => p.mort || p.epargne || (p.finGenou && p.agenou));
    },
    fin() { M.marqueurs = []; }
  },
  vagues: {
    debut(e, m) { m.vague = 0; m.vivants = []; M.objectif = e.texte; lancerVague(e, m); },
    maj(e, m) {
      m.vivants = m.vivants.filter((p) => !p.mort);
      M.marqueurs = m.vivants.slice(0, 6).map((p) => ({ x: p.x, y: p.y }));
      if (!m.vivants.length) { m.vague++; if (m.vague >= e.vagues.length) return true; lancerVague(e, m); }
      return false;
    },
    fin() { M.marqueurs = []; }
  },
  survivre: {
    debut(e, m) { m.reste = e.duree; M.minuteur = e.duree; M.objectif = e.texte; if (e.menace) fixerMenace(e.menace, { min: e.menace }); },
    maj(e, m, dt) { m.reste -= dt; M.minuteur = m.reste; return m.reste <= 0; },
    fin(e) { M.minuteur = null; if (e.menace) MENACE.min = 0; }
  },
  semer: {
    debut(e) { M.objectif = e.texte || 'Sème le CAC 40. Cache-toi, ou trouve un refuge.'; MENACE.min = 0; },
    maj() { return MENACE.niveau === 0; }
  },
  menace: { debut(e) { fixerMenace(e.niveau, { min: e.min || 0 }); }, maj() { return true; } },
  minuteur: { debut(e, m) { m.mission.minuteur = e.duree; M.minuteur = e.duree; m.mission.texteMinuteur = e.echec; }, maj() { return true; } },
  stopMinuteur: { debut(e, m) { m.mission.minuteur = null; M.minuteur = null; }, maj() { return true; } },
  attendre: { debut(e, m) { m.reste = e.duree; if (e.texte) M.objectif = e.texte; }, maj(e, m, dt) { m.reste -= dt; return m.reste <= 0; } },
  code: { debut(e, m) { m.resultat = e.f(m.mission, m); }, maj(e, m, dt) { return e.jusque ? e.jusque(m.mission, m, dt) : true; } },
  compagnon: {
    debut(e, m) {
      const qui = e.qui;
      if (e.part) { const p = R.compagnons[qui]; if (p) { if (p.vehicule) sortir(p); p.ia = { mode: 'aller', cible: position(e.vers || 'qg') }; p.compagnon = false; p.garde = false; p.mission = false; delete R.compagnons[qui]; } return; }
      if (R.compagnons[qui] && !R.compagnons[qui].mort) return;
      const j = M.joueur;
      const p = creer({ qui, x: j.x - 14, y: j.y + 10, ...(e.def || {}) });
      p.ia = { mode: 'compagnon' };
      R.compagnons[qui] = p;
      if (R.mission) R.mission.entites = R.mission.entites.filter((x) => x !== p);
      if (j.vehicule) entrer(p, j.vehicule, 'passager');
    },
    maj() { return true; }
  },
  filer: {
    debut(e, m) {
      const v = vehicule(e.vehicule); v.allume = true;
      const c = creer({ qui: 'garde', ...(e.conducteur || {}), x: v.x, y: v.y });
      entrer(c, v);
      v.ia = { mode: 'itineraire', points: e.points.map((p) => { const q = position(p); return [q.x, q.y]; }), i: 0, vitesse: e.vitesse || 120 };
      m.v = v; m.tLoin = 0; m.tPres = 0; M.objectif = e.texte;
    },
    maj(e, m, dt) {
      const v = m.v; const d = distanceA(v);
      M.marqueurs = [{ x: v.x, y: v.y }];
      // trop près : il te repère ; trop loin : tu le perds
      // arrêtés tous les deux au même feu, ce n'est pas suspect : on ne compte que quand la limousine roule
      if (d < (e.min || 70) && !v.ia.arretee && vitesse(v) > 12 && voit(v.x, v.y, entite().x, entite().y)) { m.tPres += dt; M.invite = 'Trop près. Il va te repérer.'; } else { m.tPres = Math.max(0, m.tPres - dt); M.invite = null; }
      if (d > (e.max || 340)) { m.tLoin += dt; M.objectif = 'Tu le perds. Rattrape-le.'; } else { m.tLoin = 0; M.objectif = e.texte; }
      // il ralentit si on traîne trop
      v.ia.vitesse = d > 260 ? 70 : e.vitesse || 120;
      if (m.tPres > 3) echouer('Repéré. Le chauffeur a semé tout le monde et prévenu la Tour.');
      if (m.tLoin > 7) echouer('Perdu de vue. La limousine s\'est fondue dans la nuit.');
      return v.ia.fini;
    },
    fin() { M.marqueurs = []; M.invite = null; }
  },
  livrer: {
    debut(e, m) { m.cible = position(e.vers); M.marqueurs = [{ ...m.cible, rayon: 28 }]; M.objectif = e.texte; m.v = M.joueur.vehicule; m.pvDepart = m.v ? m.v.pv : 0; },
    maj(e, m) {
      const ent = entite();
      if (e.fragile && M.joueur.vehicule) { const v = M.joueur.vehicule; if (m.v !== v) { m.v = v; m.pvDepart = v.pv; m.pvPrec = v.pv; } m.casse = (m.casse || 0) + Math.max(0, (m.pvPrec || v.pv) - v.pv); m.pvPrec = v.pv; if (m.casse > e.fragile) echouer(e.echecFragile || 'Le colis n\'a pas aimé la route.'); M.invite = 'Colis : ' + Math.max(0, Math.round(100 - m.casse / e.fragile * 100)) + ' %'; }
      return Math.hypot(ent.x - m.cible.x, ent.y - m.cible.y) < 28 && (!e.vehicule || M.joueur.vehicule) && vitesse(ent.mod ? ent : { vx: 0, vy: 0 }) < 50;
    },
    fin() { M.marqueurs = []; M.invite = null; }
  },
  proteger: {
    debut(e, m) { m.reste = e.duree; M.minuteur = e.duree; M.objectif = e.texte; lancerVague(e, m); m.vague = 0; },
    maj(e, m, dt) {
      m.reste -= dt; M.minuteur = m.reste;
      m.vivants = (m.vivants || []).filter((p) => !p.mort);
      if (m.vivants.length < 2 && m.vague < e.vagues.length - 1) { m.vague++; lancerVague(e, m); }
      M.marqueurs = m.vivants.slice(0, 5).map((p) => ({ x: p.x, y: p.y }));
      return m.reste <= 0;
    },
    fin() { M.minuteur = null; M.marqueurs = []; }
  },
  infiltrer: {
    debut(e, m) {
      m.gardes = e.gardes.map((d) => { const p = creer({ ...d, ia: { mode: 'immobile', regarde: d.regarde ? position(d.regarde) : null } }); p.ronde = d.ronde ? d.ronde.map(position) : null; p.iRonde = 0; p.vue = d.vue || 95; return p; });
      m.points = e.points.map(position); m.i = 0; m.alerte = false; M.objectif = e.texte; M.discretion = true;
    },
    maj(e, m, dt) {
      const j = M.joueur;
      if (!m.alerte) for (const g of m.gardes) {
        if (g.mort) continue;
        if (g.ronde) { const c = g.ronde[g.iRonde]; if (Math.hypot(c.x - g.x, c.y - g.y) < 4) g.iRonde = (g.iRonde + 1) % g.ronde.length; else g.ia = { mode: 'aller', cible: c, vitesse: 26, ensuite: { mode: 'immobile' } }; }
        // un cône de vision devant lui
        const dx = j.x - g.x, dy = j.y - g.y, d = Math.hypot(dx, dy);
        const ecart = Math.abs(Math.atan2(dy, dx) - g.ang);
        const dansCone = d < g.vue && (Math.min(ecart, Math.PI * 2 - ecart) < 0.7 || d < 22) && voit(g.x, g.y, j.x, j.y);
        g.soupcon = Math.max(0, (g.soupcon || 0) + (dansCone ? dt * (E.tient('courir') ? 2.2 : 1.2) : -dt * 0.5));
        if (dansCone) M.invite = 'Repéré à ' + Math.round(Math.min(100, g.soupcon * 100)) + ' %';
        if (g.soupcon > 1 || g.pv < g.pvMax) { m.alerte = true; break; }
      }
      if (m.alerte && !m.alerteFaite) {
        m.alerteFaite = true; M.invite = null; M.discretion = false;
        for (const g of m.gardes) if (!g.mort) g.ia = { mode: 'combat', t: 0 };
        bus.emit('alerteInfiltration');
        if (e.siRepere === 'echec') echouer(e.echecRepere || 'Repéré. L\'opération est grillée.');
        else { notifier('Alarme', 'Ils savent. Finis le boulot, et sors vivant.'); if (e.menaceSiRepere) fixerMenace(e.menaceSiRepere); noterChoix(e.cleRepere || 'repere', true); }
      }
      const p = m.points[m.i];
      if (!p) return true;
      M.marqueurs = [{ x: p.x, y: p.y }];
      if (Math.hypot(j.x - p.x, j.y - p.y) < 14) {
        M.invite = '<b>E</b> ' + (e.action || 'poser le micro');
        if (E.vient('agir')) { m.i++; audio.son('ramasse'); notifier(e.actionFaite || 'Micro posé', (m.i) + ' / ' + m.points.length); }
      } else if (!m.alerte && !m.gardes.some((g) => g.soupcon > 0.05)) M.invite = null;
      return m.i >= m.points.length;
    },
    fin() { M.marqueurs = []; M.invite = null; M.discretion = false; }
  },
  pirater: {
    debut(e, m) {
      m.reste = e.duree; m.cible = pointLibre(position(e.ou)); M.objectif = e.texte; m.tCoince = 0; m.dPrec = 1e9;
      const a = R.compagnons.architecte;
      if (a) { if (a.vehicule) sortir(a); a.ia = { mode: 'aller', cible: m.cible, ensuite: { mode: 'immobile' }, pirate: true }; }
      lancerVague(e, m); m.vague = 0;
    },
    maj(e, m, dt) {
      const a = R.compagnons.architecte;
      if (!a || a.mort) { echouer('L\'Architecte est tombé. Plus personne pour parler aux machines.'); return false; }
      if (a.vehicule) sortir(a);
      const da = Math.hypot(a.x - m.cible.x, a.y - m.cible.y);
      const pres = da < 12;
      // il ne trouve pas le chemin (un mur, une voiture) : au bout de trois secondes sans progrès, il y est
      if (!pres) { if (da > m.dPrec - 0.5) m.tCoince += dt; else m.tCoince = 0; m.dPrec = Math.min(m.dPrec, da); if (m.tCoince > 3) { a.x = m.cible.x; a.y = m.cible.y; } }
      if (!pres && (!a.ia || a.ia.mode !== 'aller')) a.ia = { mode: 'aller', cible: m.cible, ensuite: { mode: 'immobile' }, pirate: true };
      if (pres && !a.aTerre) m.reste -= dt;
      M.minuteur = Math.max(0, m.reste);
      M.invite = pres ? 'Piratage : ' + Math.round((1 - m.reste / e.duree) * 100) + ' %' : 'L\'Architecte rejoint la machine...';
      m.vivants = (m.vivants || []).filter((p) => !p.mort);
      if (m.vivants.length < 2 && e.vagues && m.vague < e.vagues.length - 1) { m.vague++; lancerVague(e, m); }
      M.marqueurs = [{ x: m.cible.x, y: m.cible.y }];
      if (m.reste <= 0) { a.ia = { mode: 'compagnon' }; return true; }
      return false;
    },
    fin() { M.minuteur = null; M.marqueurs = []; M.invite = null; }
  },
  detruire: {
    debut(e, m) { m.cibles = e.cibles.map((c) => { const v = vehicule({ type: 'blinde', ...c, invulnerable: false }); v.pv = v.pvMax = c.pv || 160; v.relais = true; return v; }); M.objectif = e.texte; },
    maj(e, m) { M.marqueurs = m.cibles.filter((v) => !v.detruit && v.feu <= 0).map((v) => ({ x: v.x, y: v.y })); return m.cibles.every((v) => v.detruit || v.feu > 0); },
    fin() { M.marqueurs = []; }
  },
  reveiller: {
    debut(e, m) { const p = R.compagnons[e.qui]; m.p = p; if (p) { p.aTerre = true; p.pv = Math.max(1, p.pv); p.invulnerable = true; } m.reste = e.duree || 40; M.objectif = e.texte; },
    maj(e, m, dt) {
      const p = m.p; if (!p) return true;
      m.reste -= dt; M.minuteur = m.reste;
      M.marqueurs = [{ x: p.x, y: p.y }];
      if (m.reste <= 0) { p.invulnerable = false; tuer(p, null, 'saigne'); echouer(e.echec || 'Trop tard.'); return false; }
      if (Math.hypot(M.joueur.x - p.x, M.joueur.y - p.y) < 22 && !M.joueur.vehicule) { M.invite = '<b>E</b> le relever'; if (E.vient('agir')) { p.aTerre = false; p.invulnerable = false; p.pv = p.pvMax * 0.4; return true; } }
      else M.invite = null;
      return false;
    },
    fin() { M.minuteur = null; M.marqueurs = []; M.invite = null; }
  }
};
function lancerVague(e, m) {
  const v = (e.vagues || [])[m.vague || 0];
  if (!v) return;
  m.vivants = (m.vivants || []).concat(v.map((d) => creer(d)));
}

export function lancerMission(def) {
  if (R.mission) return;
  audio.son('mission');
  const m = { def, i: -1, etape: null, entites: [], t: 0, minuteur: null, debut: Date.now(), argentDebut: ETAT.argent, morts: ETAT.conscience.civils + ETAT.conscience.agents };
  if (M.joueur) { ETAT.heure = M.heure; ETAT.arme = M.joueur.arme; ETAT.blindage = M.joueur.blindage || 0; }
  m.depart = JSON.parse(JSON.stringify(ETAT));
  R.mission = m;
  ETAT.enCours = def.id;
  bus.emit('missionLancee', def);
  if (def.meteo) M.meteoForcee = def.meteo;
  M.reperes = [];
  annoncer(def.titre, def.chapitreNom || '');
  differer(0.9, () => { if (R.mission === m) etapeSuivante(); });
}
function etapeSuivante() {
  const m = R.mission;
  if (!m) return;
  if (m.etape && ETAPES[m.etape.type].fin) ETAPES[m.etape.type].fin(m.etape, m.etat);
  m.i++;
  let e = m.def.etapes[m.i];
  while (e && e.si && !e.si(m)) { m.i++; e = m.def.etapes[m.i]; }
  if (!e) { reussir(); return; }
  m.etape = e;
  m.etat = { mission: m };
  m.etapeFaite = false;
  m.point = pointDeControle(m);
  ETAPES[e.type].debut(e, m.etat);
}
export function maj(dt) {
  majDialogue(dt);
  majReperes();
  majCompagnons(dt);
  majPhoto(dt);
  const m = R.mission;
  if (!m || !m.etape || R.echec) return;
  m.t += dt;
  if (m.minuteur != null) { m.minuteur -= dt; M.minuteur = m.minuteur; if (m.minuteur <= 0) { echouer(m.texteMinuteur || 'Trop tard.'); return; } }
  // un compagnon indispensable qui tombe : c'est fini
  for (const qui of m.def.proteger || []) { const p = R.compagnons[qui]; if (p && p.mort) { echouer((NOMS[qui] || qui) + ' est mort. ' + (qui === 'ivanka' ? 'Tu entends encore son rire dans la voiture.' : 'Il avait toujours un coup d\'avance. Pas celui-là.')); return; } }
  const e = m.etape;
  if (m.etat.etapeFaite || ETAPES[e.type].maj(e, m.etat, dt)) etapeSuivante();
}
function nettoyer(m) {
  for (const x of m.entites) {
    if (estVehicule(x)) { if (x !== (M.joueur && M.joueur.vehicule)) { x.garde = false; if (!x.conducteur || x.conducteur.mission) M.vehicules = M.vehicules.filter((v) => v !== x); } }
    else if (x !== M.joueur) { x.garde = false; if (x.vehicule) sortir(x); M.persos = M.persos.filter((p) => p !== x); }
  }
  M.objets = M.objets.filter((o) => !o.mission);
  M.marqueurs = []; M.objectif = ''; M.minuteur = null; M.invite = null; M.alerteMission = false; M.discretion = false; M.panneForcee = false;
  if (!M.aube) M.meteoForcee = null;
  MENACE.min = 0;
}
function reussir() {
  const m = R.mission;
  const def = m.def;
  nettoyer(m);
  R.mission = null; R.repereArme = false;
  ETAT.enCours = null;
  if (!ETAT.missions.includes(def.id)) ETAT.missions.push(def.id);
  const r = typeof def.recompense === 'function' ? def.recompense() : def.recompense || {};
  if (r.argent) gagner(r.argent);
  if (r.relations) for (const k in r.relations) relation(k, r.relations[k]);
  if (r.arme) donnerArme(r.arme, ARMES[r.arme].chargeur * 3);
  if (def.apres) def.apres();
  audio.son('mission');
  const duree = Math.round((Date.now() - m.debut) / 1000);
  ecranFin(def, true, [
    ['Durée', Math.floor(duree / 60) + ' min ' + String(duree % 60).padStart(2, '0')],
    ['Récompense', r.argent ? '+' + r.argent.toLocaleString('fr-FR') + ' €' : 'rien, à part ta peau'],
    ['Menace atteinte', ['calme', 'surveillance', 'audit', 'OPA', 'crise', 'effondrement'][MENACE.maxAtteint] || 'calme'],
    ['Morts cette nuit', String(ETAT.conscience.civils + ETAT.conscience.agents - m.morts)]
  ], typeof def.morale === 'function' ? def.morale() : def.morale);
  MENACE.maxAtteint = 0;
  sauverPartie();
  R.calme = photo();
  if (def.fin) differer(0.4, () => def.fin());
}
export function echouer(raison) {
  const m = R.mission;
  if (!m || R.echec) return;
  R.echec = true;
  audio.son('echec');
  differer(0.7, () => {
    if (R.mission !== m) return;
    couperDialogues();
    ecranFin(m.def, false, [['Raison', raison]], m.def.moraleEchec || 'Personne ne te le reprochera. Personne ne se souviendra de toi non plus.');
  });
}
// on laisse tomber : la mission est démontée, les compagnons morts ou à protéger rentrent chez eux
function abandonner(m) {
  const def = m.def;
  if (m.etape && ETAPES[m.etape.type].fin) ETAPES[m.etape.type].fin(m.etape, m.etat);
  // laisser tomber ou recommencer : on revient à l'état d'avant la mission (rien n'est payé deux fois)
  if (m.depart) {
    const d = copie(m.depart), morts = ETAT.conscience.morts;
    for (const k of ['argent', 'dette', 'armes', 'arme', 'blindage', 'choix', 'relations', 'conscience', 'tampons', 'caisses', 'vehicules', 'vehicule', 'logement', 'loyer']) if (d[k] !== undefined) ETAT[k] = d[k];
    ETAT.conscience.morts = morts;
    if (M.joueur) { M.joueur.armes = ETAT.armes; if (!ETAT.armes[M.joueur.arme]) M.joueur.arme = 'poing'; }
  }
  nettoyer(m);
  R.mission = null; R.echec = false; ETAT.enCours = null; R.repereArme = false;
  for (const k of Object.keys(R.compagnons)) { const p = R.compagnons[k]; if (p && (p.mort || def.proteger && def.proteger.includes(k))) { if (p.vehicule) sortir(p); M.persos = M.persos.filter((q) => q !== p); delete R.compagnons[k]; } }
}

/* ======================================================================
   Points de contrôle : mourir ne fait rien perdre
   Au début de chaque étape, on photographie ce qui compte (argent, armes,
   munitions, choix, position, voiture, menace, minuteur, compagnons).
   Hors mission, on garde une photo du dernier moment calme.
   ====================================================================== */
const copie = (o) => JSON.parse(JSON.stringify(o));
function photo() {
  const j = M.joueur, v = j.vehicule && j.vehicule.conducteur === j ? j.vehicule : null;
  return {
    etat: copie({ argent: ETAT.argent, dette: ETAT.dette, armes: ETAT.armes, arme: j.arme, blindage: j.blindage || 0, choix: ETAT.choix, relations: ETAT.relations, conscience: ETAT.conscience, tampons: ETAT.tampons, caisses: ETAT.caisses, vehicules: ETAT.vehicules, vehicule: ETAT.vehicule, logement: ETAT.logement, loyer: ETAT.loyer }),
    t: M.t,
    x: (v || j).x, y: (v || j).y, ang: (v || j).ang || 0,
    vehicule: v ? { ref: v, type: v.type, couleur: v.couleur, pv: v.pv } : null,
    menace: { niveau: MENACE.niveau, min: MENACE.min }
  };
}
function pointDeControle(m) {
  // les gens et les voitures de la mission, tels qu'ils étaient : on les remettra en place
  const gens = [], autos = [];
  for (const x of m.entites) {
    if (estVehicule(x)) { if (!x.detruit) autos.push({ v: x, x: x.x, y: x.y, ang: x.ang, pv: x.pv }); }
    else if (!x.mort && !x.compagnon) gens.push({ p: x, x: x.x, y: x.y, ang: x.ang, pv: x.pv, ia: { ...x.ia }, v: x.vehicule, place: x.place, etat: { agenou: !!x.agenou, invulnerable: !!x.invulnerable, genou: x.genou || 0, epargne: !!x.epargne, faction: x.faction, supplie: !!x.supplie } });
  }
  return { ...photo(), nbEntites: m.entites.length, objets: M.objets.filter((o) => o.mission), minuteur: m.minuteur, texteMinuteur: m.texteMinuteur,
    compagnons: Object.keys(R.compagnons).filter((k) => R.compagnons[k] && !R.compagnons[k].mort).map((k) => { const c = R.compagnons[k]; return { k, qui: c.type, faction: c.faction, arme: c.arme, pv: c.pvMax, nom: c.nom, attendre: !!(c.ia && c.ia.attendre) }; }), gens, autos };
}
let tPhoto = 0;
function majPhoto(dt) {
  tPhoto -= dt;
  const j = M.joueur;
  if (tPhoto > 0 || R.mission || !j || j.mort) return;
  tPhoto = 2;
  if (MENACE.niveau === 0 && j.pv > 35 && !(j.vehicule && j.vehicule.feu > 0)) R.calme = photo();
}
// remettre le joueur et ses affaires comme sur la photo
function remettre(ph, { histoire = true } = {}) {
  const ancien = M.joueur;
  if (ancien.vehicule) sortir(ancien);
  couperDialogues();
  $('ecranMort').hidden = true;
  const s = copie(ph.etat);
  const morts = ETAT.conscience.morts;
  Object.assign(ETAT, { argent: s.argent, dette: s.dette, armes: s.armes, tampons: s.tampons, caisses: s.caisses, vehicules: s.vehicules || ETAT.vehicules, vehicule: s.vehicule || ETAT.vehicule, logement: s.logement || ETAT.logement, loyer: s.loyer == null ? ETAT.loyer : s.loyer });
  // en mission, l'étape rejouée défait ses choix ; hors mission, ce qui est fait est fait
  if (histoire) Object.assign(ETAT, { choix: s.choix, relations: s.relations, conscience: s.conscience });
  ETAT.conscience.morts = morts;
  ETAT.arme = s.armes[s.arme] ? s.arme : 'poing';
  ETAT.blindage = s.blindage; ETAT.pv = 100;
  // les renforts de la menace repartent, les corps anonymes aussi ; les gens de la mission restent
  M.persos = M.persos.filter((p) => p !== ancien && (p.mission || (p.faction !== 'cac40' && !p.mort)));
  M.vehicules = M.vehicules.filter((v) => v.garde || !v.mod.cac);
  effacerMenace();
  if (ph.menace.niveau > 0) fixerMenace(ph.menace.niveau, { min: ph.menace.min });
  const j = creerJoueur(ph.x, ph.y);
  j.ang = ph.ang;
  if (ph.vehicule) {
    let v = ph.vehicule.ref;
    if (!v || v.detruit || !M.vehicules.includes(v)) { v = ajouterVehicule(ph.vehicule.type, ph.x, ph.y, ph.ang, { couleur: ph.vehicule.couleur }); if (ph.vehicule.ref && ph.vehicule.ref.mienne) v.mienne = true; }
    else { if (v.conducteur && v.conducteur !== j) sortir(v.conducteur); Object.assign(v, { x: ph.x, y: ph.y, ang: ph.ang, vx: 0, vy: 0, w: 0, feu: 0, pv: Math.max(ph.vehicule.pv, v.pvMax * 0.5) }); }
    entrer(j, v);
  }
  poserObjets();
  R.repereArme = false;
  M.dernierBruit = null; M.balles = [];
  M.camera.x = ph.x; M.camera.y = ph.y;
  M.ralenti = 1;
  ctrl.actif = true;
  E.relacher();
  return j;
}
// reprendre la mission au début de l'étape en cours
function reprendreEtape(m) {
  const p = m.point;
  couperDialogues();
  const e = m.etape;
  if (e && ETAPES[e.type].fin) ETAPES[e.type].fin(e, m.etat);
  const j = remettre(p);
  // ce que l'étape avait fait apparaître disparaît, elle le recréera
  for (const x of m.entites.splice(p.nbEntites)) {
    if (estVehicule(x)) { for (const q of [x.conducteur, ...x.passagers]) if (q && q !== j) sortir(q); M.vehicules = M.vehicules.filter((v) => v !== x); }
    else { if (x.vehicule) sortir(x); M.persos = M.persos.filter((q) => q !== x); }
  }
  M.objets = M.objets.filter((o) => (!o.mission || p.objets.includes(o)) && !(o.lache && o.t >= p.t));
  // ceux qui vivaient au point de contrôle se relèvent, à leur place, sans rancune
  for (const a of p.autos) if (!a.v.detruit && M.vehicules.includes(a.v)) Object.assign(a.v, { x: a.x, y: a.y, ang: a.ang, vx: 0, vy: 0, w: 0, pv: a.pv, feu: 0 });
  for (const g of p.gens) {
    const q = g.p;
    if (q.vehicule) sortir(q);
    Object.assign(q, { mort: false, tMort: null, pv: g.pv, x: g.x, y: g.y, ang: g.ang, ia: { ...g.ia }, aTerre: false, cadence: 0, rechargement: 0, touche: 0 }, g.etat || {});
    if (!M.persos.includes(q)) M.persos.push(q);
    if (g.v && !g.v.detruit && M.vehicules.includes(g.v)) entrer(q, g.v, g.place || 'conducteur');
  }
  // un minuteur presque vide au point de contrôle, c'est un échec garanti : on laisse au moins 45 secondes
  m.minuteur = p.minuteur == null ? null : Math.max(p.minuteur, 45); m.texteMinuteur = p.texteMinuteur; M.minuteur = m.minuteur;
  // les compagnons qui étaient là reviennent, debout
  p.compagnons.forEach((d, i) => {
    const k = d.k;
    let c = R.compagnons[k];
    if (c && c.vehicule) sortir(c);
    const x = j.x - 14 - i * 10, y = j.y + 12;
    if (!c || c.mort || !M.persos.includes(c)) {
      if (c) M.persos = M.persos.filter((q) => q !== c);
      c = creer({ qui: d.qui || k, x, y, faction: d.faction, arme: d.arme, pv: d.pv, nom: d.nom, compagnon: true });
      m.entites = m.entites.filter((q) => q !== c);
      R.compagnons[k] = c;
    } else Object.assign(c, { x, y, pv: c.pvMax, aTerre: false });
    c.ia = { mode: 'compagnon', attendre: !!d.attendre };
    if (j.vehicule) entrer(c, j.vehicule, 'passager');
  });
  m.etat = { mission: m };
  m.etapeFaite = false;
  R.echec = false;
  M.objectif = '';
  if (e) ETAPES[e.type].debut(e, m.etat);
  sauverPartie();
}
// le joueur est tombé (ou s'est fait saisir) : on fige la mission le temps de l'écran
export function etatDeSauvegarde() {
  if (!R.mission || !R.mission.depart) return null;
  return { ...R.mission.depart, jour: ETAT.jour, heure: ETAT.heure, contratActif: ETAT.contratActif, rdvId: ETAT.rdvId, enCours: null };
}
const dernieresParoles = new Map();
let tAparte = -99;
function aparte(p, texte) {
  const qui = p === M.joueur ? 'mercure' : p.type;
  if (p.mort || p.aTerre || !texte) return;
  if (p !== M.joueur && Math.hypot(p.x - M.joueur.x, p.y - M.joueur.y) > 420) return;
  if (D.actif || M.scene || (ctx && ctx.JEU.ecran)) return;
  if (M.t - tAparte < 2.5 || M.t - (dernieresParoles.get(qui) || -99) < 7) return;
  tAparte = M.t; dernieresParoles.set(qui, M.t);
  parler([[qui, texte]], { sansBandes: true, enRoulant: true, aparte: true });
}
paroles.aparte = aparte;
export function gelerMission() { if (R.mission) R.echec = true; return !!R.mission; }
export function revenir() {
  const m = R.mission;
  if (m && m.point) { reprendreEtape(m); notifier('Point de contrôle', 'Reprise au début de : ' + (m.def.titre || 'la mission') + '. Tout est comme avant.', { duree: 3200 }); return; }
  remettre(R.calme || { ...photo(), x: lieux.clinique.x, y: lieux.clinique.y, vehicule: null, menace: { niveau: 0, min: 0 } }, { histoire: false });
  sauverPartie();
}
function ecranFin(def, ok, details, morale) {
  ctx.JEU.ecran = 'finMission';
  M.pause = true;
  $('finMission').hidden = false;
  $('fTampon').textContent = ok ? 'Accompli' : 'Échec';
  $('fTampon').className = 'tampon' + (ok ? '' : ' echec');
  $('fRef').textContent = 'Dossier ' + (def.chapitreNom || 'hors chapitre') + ', réf. ' + def.id.toUpperCase();
  $('fTitre').textContent = def.titre;
  const dl = $('fDetails'); dl.textContent = '';
  for (const [k, v] of details) { const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = v; dl.append(dt, dd); }
  $('fMorale').textContent = morale || '';
  const nav = $('fMenu'); nav.textContent = '';
  const bouton = (t, f) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = () => { $('finMission').hidden = true; ctx.JEU.ecran = null; M.pause = false; E.relacher(); f(); }; nav.appendChild(b); };
  const m = R.mission;
  if (ok) bouton('Continuer', () => {});
  else if (m && m.def === def) {
    if (m.point) bouton('Reprendre au dernier point', () => { reprendreEtape(m); });
    bouton('Recommencer la mission', () => { abandonner(m); const l = position(def.depart || def.lieu || 'qg'); placerJoueur(l.x, l.y); lancerMission(def); });
    bouton('Laisser tomber', () => abandonner(m));
  } else bouton('Continuer', () => {});
  nav.firstChild.classList.add('sel');
}
export function placerJoueur(x, y) {
  const j = M.joueur;
  if (j.vehicule) sortir(j);
  j.x = x; j.y = y; M.camera.x = x; M.camera.y = y;
}

/* ======================================================================
   Repères de mission sur la carte, et le déclenchement en marchant dessus
   ====================================================================== */
export function disponibles() {
  return CAMPAGNE.filter((d) => !ETAT.missions.includes(d.id) && (d.requis || []).every((r) => ETAT.missions.includes(r)) && (!d.condition || d.condition()));
}
// tout ce qu'on peut faire maintenant, dans le même ordre sur la carte et dans le téléphone :
// les missions de l'histoire, les rendez-vous d'Ivanka, les contrats du Courtier. Deux repères au même
// endroit sont écartés l'un de l'autre, pour qu'on puisse choisir celui sur lequel on marche.
export function aFaire() {
  const libre = (d) => !ETAT.missions.includes(d.id) && (d.requis || []).every((r) => ETAT.missions.includes(r)) && (!d.condition || d.condition());
  const l = [];
  const ajouter = (def, lettre, genre) => {
    let p = pointLibre(position(def.lieu));
    for (let k = 0; k < 4 && l.some((r) => Math.hypot(r.x - p.x, r.y - p.y) < 30); k++) p = pointLibre({ x: p.x + 32, y: p.y + (k % 2 ? 12 : 0) });
    l.push({ x: p.x, y: p.y, lettre, genre, def });
  };
  for (const d of disponibles()) ajouter(d, d.lettre || 'M', 'mission');
  if (ETAT.relations.ivanka > 0 && !ETAT.choix.mortivanka && !ETAT.choix.ivankaPartie) for (const d of IVANKA.rendezVous) if (libre(d)) ajouter(d, 'I', 'rdv');
  for (const c of CONTRATS) if (libre(c)) ajouter(c, 'C', 'contrat');
  return l;
}
let tReperes = 0;
function majReperes() {
  if (!ctx || ctx.JEU.etat !== 'jeu') return;
  tReperes -= M.dt;
  if (tReperes > 0) return;
  tReperes = 0.3;
  if (R.mission) { M.reperes = []; return; }
  M.reperes = aFaire();
  const e = entite();
  // le repère le plus proche, pas le premier de la liste
  let proche = null, md = 22;
  for (const r of M.reperes) { const d = Math.hypot(r.x - e.x, r.y - e.y); if (d < md) { md = d; proche = r; } }
  // on arrive sur la carte (chargement, réapparition, fin de mission) : il faut d'abord s'éloigner du repère
  if (!proche) { R.repereArme = true; if (R.inviteRepere) { R.inviteRepere = false; M.invite = null; } return; }
  if (!R.repereArme || R.mission || D.actif) return;
  // pendant une course clandestine, les repères attendent : on ne commence pas une mission à 200 km/h
  if (M.courseActive) { M.invite = 'Finis ta course d\'abord.'; R.inviteRepere = true; return; }
  if ((proche.def.aPied || proche.genre !== 'mission') && M.joueur.vehicule) { M.invite = 'Descends pour commencer : ' + proche.def.titre; R.inviteRepere = true; return; }
  if (MENACE.niveau > 0) { M.invite = 'Sème d\'abord le CAC 40.'; R.inviteRepere = true; return; }
  if (R.inviteRepere) { R.inviteRepere = false; M.invite = null; }
  lancerMission(proche.def);

}

/* ======================================================================
   Compagnons : Ivanka et l'Architecte peuvent venir avec toi
   ====================================================================== */
R.compagnons = {};
let tBavard = 30;
// au Garage 15, hors des missions : un mot, puis le passé, une bière sur le canapé, ou une partie de billard
export function parlerArchiQg() {
  const l = RUE.archiQg;
  const accueil = l[Math.floor(H() * l.length)][0][1];
  const vus = ETAT.souvenirs || (ETAT.souvenirs = []);
  const souvenir = RUE.souvenirs.find((s) => !vus.includes(s.id) && (!s.si || s.si()));
  const options = [];
  if (souvenir) options.push({ t: 'Parler du passé.', effet: () => { vus.push(souvenir.id); relation('architecte', 1); }, suite: souvenir.lignes });
  if (R.nuitCanape !== ETAT.jour) options.push({ t: 'Une bière sur le canapé (une heure passe).', effet: () => { R.nuitCanape = ETAT.jour; M.joueur.pv = Math.min(M.joueur.pvMax, M.joueur.pv + 20); passer(1); }, suite: () => RUE.canape() });
  options.push({ t: 'Une partie de billard, sur la table du fond.', effet: () => billard('L\'Architecte', 0.72, 0) });
  options.push({ t: 'Rien. Je passais.', effet: () => {} });
  parler([{ qui: 'architecte', question: accueil, options }], { sansBandes: true });
}
function majArchiQg() {
  const hospitalise = ETAT.missions.includes('deuxCerveaux') && !ETAT.missions.includes('chambre15');
  const doit = ETAT.missions.includes('arrivee') && !ETAT.choix.mortarchitecte && !hospitalise && !(R.compagnons.architecte && !R.compagnons.architecte.mort) && !(R.mission && ['personne', 'arrivee', 'chambre15'].includes(R.mission.def.id));
  let a = R.archiQg, la = a && !a.mort && M.persos.includes(a);
  if (doit && !la) {
    const rentre = M.persos.find((p) => p.type === 'architecte' && !p.mort && !p.compagnon && p !== a);
    if (rentre) { rentre.garde = true; rentre.mission = false; rentre.invulnerable = true; rentre.parler = () => parlerArchiQg(); rentre.parlerTexte = 'parler à l\'Architecte'; R.archiQg = rentre; return; }
  }
  if (doit && !la) {
    const p = creer({ qui: 'architecte', ou: 'qg', dx: -10, ia: { mode: 'immobile' } });
    p.ang = Math.PI / 2; p.compagnon = false; p.garde = true; p.mission = false; p.invulnerable = true;
    p.parler = () => parlerArchiQg(); p.parlerTexte = 'parler à l\'Architecte';
    if (R.mission) R.mission.entites = R.mission.entites.filter((x) => x !== p);
    R.archiQg = p;
  } else if (!doit && a && M.persos.includes(a)) { M.persos = M.persos.filter((p) => p !== a); R.archiQg = null; }
}
let tArchi = 0;
function majCompagnons(dt) {
  if (!ctx || ctx.JEU.etat !== 'jeu') return;
  tArchi -= dt; if (tArchi <= 0) { tArchi = 1; majArchiQg(); }
  // C : attendre ou suivre
  if (E.vient('compagnon')) for (const p of Object.values(R.compagnons)) if (p && !p.mort) { p.ia.attendre = !p.ia.attendre; bulle(p, p.ia.attendre ? ['J\'attends. Pas trop longtemps.', 'Je bouge pas.', 'Va. Je couvre.'][Math.floor(H() * 3)] : ['Je te suis.', 'On y va.', 'Enfin.'][Math.floor(H() * 3)]); }
  // en voiture, ils parlent
  tBavard -= dt;
  const j = M.joueur;
  if (tBavard <= 0 && j.vehicule && !D.actif && MENACE.niveau === 0 && !M.scene) {
    tBavard = 45 + H() * 40;
    const p = j.vehicule.passagers.find((q) => q.compagnon);
    if (p) {
      const cle = p.type === 'ivanka' ? 'ivanka' : 'architecte';
      const l = RUE.trajet[cle].filter((x) => !x.si || x.si());
      const r = l[Math.floor(H() * l.length)];
      if (r) parler(r.l, { sansBandes: true, enRoulant: true, aparte: true });
    }
  }
  for (const k of Object.keys(R.compagnons)) {
    const p = R.compagnons[k];
    if (!p) continue;
    // tu descends, ils descendent : personne ne reste assis dans une voiture arrêtée pendant une fusillade
    if (p.vehicule && p.place === 'passager' && p.vehicule !== j.vehicule && !p.mort && vitesse(p.vehicule) < 30) { sortir(p); if (!p.ia || p.ia.mode === 'compagnon') p.ia = { mode: 'compagnon', attendre: false }; }
    if (p.mort && !R.mission) { delete R.compagnons[k]; const nom = NOMS[k] || p.nom || 'Ton allié'; notifier(nom + (k === 'ivanka' ? ' est tombée' : ' est tombé'), k === 'ivanka' ? 'Tu l\'as laissée seule une seconde de trop.' : 'Tu l\'as laissé seul une seconde de trop.'); if (k === 'ivanka') relation('ivanka', -30); }
  }
}
bus.on('mort', ({ victime, tueur }) => {
  // les compagnons jugent
  if (tueur !== M.joueur || victime.faction !== 'civil') return;
  for (const p of Object.values(R.compagnons)) {
    if (!p || p.mort || Math.hypot(p.x - victime.x, p.y - victime.y) > 300) continue;
    if (p.type === 'ivanka') { relation('ivanka', -6); bulle(p, ['T\'es malade ? Il t\'avait rien fait !', 'Arrête. Arrête ça.', 'C\'est ça, ta révolution ? Buter des passants ?'][Math.floor(H() * 3)]); }
    if (p.type === 'architecte') { relation('architecte', -3); bulle(p, ['Inutile. Et ça se paie.', 'Tu leur donnes raison.', 'Chaque mort comme ça, c\'est un point pour eux.'][Math.floor(H() * 3)]); }
  }
});
bus.on('dormir', () => sauverPartie());
bus.on('aumone', () => { relation('ivanka', 1); if (R.compagnons.ivanka) bulle(R.compagnons.ivanka, 'T\'es moins con que t\'en as l\'air.'); });

/* ======================================================================
   Nouvelle partie, reprise
   ====================================================================== */
export function nouvellePartie() {
  R.calme = null; R.mission = null; R.echec = false; R.repereArme = false;
  creerJoueur(lieux.parvis.x, lieux.parvis.y + 8);
  M.camera.x = M.joueur.x; M.camera.y = M.joueur.y;
  M.heure = 23.25;
  differer(1.2, () => { if (!R.mission && !ETAT.missions.includes(CAMPAGNE[0].id)) lancerMission(CAMPAGNE[0]); });
}
export function reprendre() {
  R.calme = null; R.echec = false; R.repereArme = false;
  R.contratActif = ETAT.contratActif && !ETAT.missions.includes(ETAT.contratActif) ? ETAT.contratActif : null;
  R.rdv = IVANKA.rendezVous.find((d) => d.id === ETAT.rdvId && !ETAT.missions.includes(d.id)) || null;
  const qg = ETAT.logement === 'prebendes' ? lieux.appartIvanka || lieux.qg : lieux.qg;
  creerJoueur(qg.x, qg.y);
  M.camera.x = qg.x; M.camera.y = qg.y;
  garageVoiture();
  notifier('Garage 15', 'Nuit ' + ETAT.jour + '. Solde : ' + ETAT.argent + ' €.' + (ETAT.dette ? ' Dette : ' + ETAT.dette + ' €.' : ''));
  if (ETAT.fin) epilogue(ETAT.fin, true);
}
// la voiture de Mercure attend au garage
export function garageVoiture() {
  if (!ETAT.missions.includes('arrivee')) return;
  if (M.vehicules.some((v) => v.mienne)) return;
  const v = ajouterVehicule(ETAT.vehicule || 'comete', lieux.qgVoiture.x, lieux.qgVoiture.y, -Math.PI / 2, { garde: true });
  v.mienne = true;
  bus.emit('voitureSortie', v);
  return v;
}

/* ======================================================================
   Zones d'action fixes : le garage (réparer, sauver), la laverie, la planque d'Ivanka
   ====================================================================== */
M.zonesAction = [
  { x: lieux.qg.x + 40, y: lieux.qg.y - 30, r: 18, texte: 'dormir, sauvegarder', action: 'dormir' },
  { x: lieux.qg.x - 60, y: lieux.qg.y - 30, r: 18, texte: 'établi : réparer la voiture, munitions', action: 'etabli' }
];
bus.on('agir', (c) => {
  if (c.type === 'affiche') { notifier('Sur le mur', c.prop.texte, { duree: 7000 }); ETAT.secrets.includes('mur:' + c.prop.x) || ETAT.secrets.push('mur:' + c.prop.x); return; }
  if (c.type === 'cabine') { cabine(c.prop); return; }
  if (c.type === 'parler' && c.p.parler) { c.p.parler(c.p); return; }
  if (c.type !== 'zone') return;
  const z = c.zone;
  if (z.action === 'dormir') {
    sauverPartie();
    M.joueur.pv = M.joueur.pvMax;
    parler([['mercure', ETAT.logement === 'prebendes' && !ETAT.choix.mortivanka ? 'Ivanka dort déjà. Elle dort toujours mieux que moi.' : 'Le canapé du garage. Ressort numéro quatre dans le rein gauche. Chez moi.'], ['?', 'Partie sauvegardée. La pluie, elle, ne s\'arrête pas.']], { sansBandes: true });
  }
  if (z.action === 'etabli') {
    const v = M.vehicules.find((x) => x.mienne && Math.hypot(x.x - z.x, x.y - z.y) < 140);
    const prix = v ? Math.round((v.pvMax - v.pv) * 4) : 0;
    const mun = 300;
    parler([{ qui: 'comptable', question: 'Le Comptable a laissé une note sur l\'établi : « Tout se paie. Même ici. »', options: [
      { t: v && prix > 0 ? 'Réparer la voiture (' + prix + ' €)' : 'La voiture va bien.', effet: () => { if (v && prix > 0) { if (ETAT.argent < prix) { notifier('Fonds insuffisants', 'Le garage ne fait pas crédit. La banque, si. À 4 % la nuit.'); return; } payer(prix); v.pv = v.pvMax; v.feu = 0; notifier('Réparée', '-' + prix + ' €'); } } },
      { t: 'Munitions pour toutes les armes (' + mun + ' €)', effet: () => { if (ETAT.argent < mun) { notifier('Fonds insuffisants', 'Même les balles, maintenant, c\'est à crédit.'); return; } payer(mun); for (const k in ETAT.armes) if (ARMES[k].chargeur) ETAT.armes[k].reserve += ARMES[k].chargeur * 3; notifier('Munitions', '-' + mun + ' €'); } },
      { t: 'Rien.', effet: () => {} }
    ] }], { sansBandes: true });
  }
});
// la laverie : il suffit d'y entrer en voiture
let tLaverie = 0;
bus.on('entre', () => {});
setInterval(() => {
  if (!M.joueur || !M.joueur.vehicule || !ctx || ctx.JEU.etat !== 'jeu') return;
  const b = batimentEn(M.joueur.vehicule.x, M.joueur.vehicule.y);
  if (!b || b.nom !== 'Laverie Offshore') { tLaverie = 0; return; }
  if (Date.now() - tLaverie < 8000) return;
  tLaverie = Date.now();
  const r = laverie(b);
  if (r === 'propre') notifier('Laverie Offshore', 'Votre véhicule est déjà blanc comme un compte aux Caïmans.');
  else if (r === 'vu') notifier('Laverie Offshore', 'Pas devant les témoins, monsieur. Revenez quand personne ne regarde.');
  else if (r === 'pauvre') notifier('Laverie Offshore', 'L\'opacité a un coût. Vous ne l\'avez pas.');
  else if (r === 'impose') notifier('Laverie Offshore', 'Ce dossier-là est suivi en haut lieu, monsieur. Même nous, on ne le blanchit pas.');
  else if (typeof r === 'number') { notifier('Laverie Offshore', 'Nouvelle peinture, nouvelle identité fiscale. ' + r + ' €. Indice effacé.', { vert: true }); audio.son('ramasse'); }
}, 300);

/* ---------- Le Fantôme appelle depuis les cabines ---------- */
function cabine(prop) {
  if (ETAT.missions.includes('assemblee') && !ETAT.secrets.includes('cabine:' + prop.x)) {
    ETAT.secrets.push('cabine:' + prop.x);
    const l = RUE.cabines[Math.floor(H() * RUE.cabines.length)];
    parler(l, { sansBandes: true });
    return;
  }
  parler([['?', 'Tonalité. Puis une voix enregistrée : « Ce numéro n\'est plus attribué. Comme vous. »']], { sansBandes: true });
}

/* ======================================================================
   Le téléphone
   ====================================================================== */
export function telephone(ouvrir) {
  if (!ouvrir) { $('telephone').hidden = true; ctx.JEU.ecran = null; M.pause = false; E.relacher(); return; }
  if (R.mission && R.mission.etape && R.mission.etape.type === 'dialogue') return;
  ctx.JEU.ecran = 'telephone';
  M.pause = true;
  $('telephone').hidden = false;
  E.relacher();
  pageTel('accueil');
}
function pageTel(page) {
  const ecran = $('tEcran');
  ecran.textContent = '';
  $('tHeure').textContent = String(Math.floor(M.heure)).padStart(2, '0') + ':' + String(Math.floor((M.heure % 1) * 60)).padStart(2, '0');
  const titre = (t) => { const h = document.createElement('h3'); h.textContent = t; ecran.appendChild(h); };
  const bouton = (t, s, f, inactif) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `<b></b><span></span>`; b.querySelector('b').textContent = t; b.querySelector('span').textContent = s || ''; b.disabled = !!inactif; b.onclick = () => { audio.son('menu'); f(); }; ecran.appendChild(b); return b; };
  const msg = (de, t) => { const p = document.createElement('p'); p.className = 'msg'; p.innerHTML = '<b></b> '; p.querySelector('b').textContent = de; p.append(t); ecran.appendChild(p); };
  if (page === 'accueil') {
    titre('BOBI OS');
    bouton('Missions', R.mission ? 'une en cours' : aFaire().length + ' en attente', () => pageTel('missions'));
    if (ETAT.missions.includes('horsbilan')) bouton('Contrats', 'le Courtier a du travail', () => pageTel('contrats'));
    bouton('Le Mauvais Coin', 'voitures d\'occasion, sans questions', () => pageTel('voitures'));
    bouton('Armurerie du Comptable', 'livrée en main propre, sans facture', () => pageTel('armes'));
    if (ETAT.relations.ivanka > 0 && !ETAT.choix.mortivanka) bouton('Ivanka', ETAT.relations.ivanka >= 60 ? 'elle répond toujours' : 'elle répond parfois', () => pageTel('ivanka'));
    bouton('Conscience', 'ce que tu as fait', () => pageTel('conscience'));
    bouton('Sauvegarder', R.mission ? 'telle qu\'avant la mission en cours' : 'sur cet appareil', () => { sauverPartie(); notifier('Sauvegardé', R.mission ? 'Enregistré tel qu\'avant « ' + R.mission.def.titre + ' ». Si tu quittes, la mission reprendra du début.' : 'La nuit ' + ETAT.jour + ' est gardée en mémoire.'); telephone(false); });
  }
  if (page === 'missions') {
    titre('Missions');
    // pendant une mission, comme sur la carte : rien d'autre que la mission en cours
    if (R.mission) msg('BOBI', 'En cours : ' + R.mission.def.titre + '. ' + (M.objectif ? M.objectif.replace(/\.$/, '') + '. ' : '') + 'Les autres repères reviendront sur la carte à la fin.');
    const l = R.mission ? [] : aFaire();
    if (!l.length && !R.mission) msg('BOBI', 'Rien pour l\'instant. La ville te rappellera. Elle rappelle toujours.');
    for (const r of l) {
      const d = r.def, ou = nomRue(r.x, r.y);
      const qui = r.genre === 'rdv' ? 'Rendez-vous avec Ivanka' : r.genre === 'contrat' ? 'Contrat du Courtier, ' + d.prime.toLocaleString('fr-FR') + ' €' : 'Histoire, ' + (NOMS[d.donneur] || '');
      bouton(d.titre, qui + ' : ' + (d.resume || '').replace(/\.$/, '') + (ou ? '. ' + ou : ''), () => { M.gps = { x: r.x, y: r.y }; notifier('GPS', 'Repère posé : ' + d.titre); telephone(false); }, !!R.mission);
    }
    bouton('Retour', '', () => pageTel('accueil'));
  }
  if (page === 'contrats') {
    titre('Contrats');
    msg('Le Courtier', 'Des noms, des adresses, des chiffres. Moi je fais l\'intermédiaire, toi tu fais le reste.');
    for (const c of CONTRATS) {
      if (ETAT.missions.includes(c.id)) { bouton(c.titre, 'soldé', () => {}, true); continue; }
      if (!(c.requis || []).every((r) => ETAT.missions.includes(r))) continue;
      bouton(c.titre, c.resume + ' Prime : ' + c.prime + ' €', () => { const r = aFaire().find((x) => x.def === c); M.gps = r ? { x: r.x, y: r.y } : position(c.lieu); notifier('Contrat', c.titre + '. Le repère C est sur ta carte.'); telephone(false); });
    }
    bouton('Retour', '', () => pageTel('accueil'));
  }
  if (page === 'voitures') {
    titre('Le Mauvais Coin');
    for (const it of BOUTIQUE.voitures) {
      const a = ETAT.vehicules.includes(it.type);
      bouton(it.nom + (a ? ' (au garage)' : ''), a ? 'la sortir à la place de l\'autre' : it.texte + ' ' + it.prix.toLocaleString('fr-FR') + ' €', () => {
        if (!a) { if (ETAT.argent < it.prix) { notifier('Refusé', 'Le vendeur a ri. Fort.'); return; } payer(it.prix); ETAT.vehicules.push(it.type); }
        ETAT.vehicule = it.type;
        M.vehicules = M.vehicules.filter((v) => !v.mienne || v.conducteur === M.joueur);
        for (const v of M.vehicules) if (v.mienne) v.mienne = false;
        notifier(it.nom, 'Elle t\'attend au Garage 15.');
        garageVoiture();
        pageTel('voitures');
      });
    }
    bouton('Retour', '', () => pageTel('accueil'));
  }
  if (page === 'armes') {
    titre('Armurerie');
    msg('Le Comptable', 'Livraison au garage, paiement d\'avance, pas de reçu. Les reçus, c\'est pour les gens honnêtes.');
    for (const it of BOUTIQUE.armes) {
      const a = ETAT.armes[it.arme];
      if (it.requis && !ETAT.missions.includes(it.requis)) continue;
      bouton(ARMES[it.arme].nom + (a ? ' (munitions)' : ''), (a ? 'recharge complète ' + it.mun + ' €' : it.texte + ' ' + it.prix + ' €'), () => {
        const prix = a ? it.mun : it.prix;
        if (ETAT.argent < prix) { notifier('Refusé', 'Le Comptable ne vend pas à crédit. Il vend des crédits.'); return; }
        payer(prix); donnerArme(it.arme, ARMES[it.arme].chargeur * 4); pageTel('armes');
      });
    }
    bouton('Gilet pare-balles', '650 €', () => { if (ETAT.argent < 650) { notifier('Refusé', 'Pas assez.'); return; } payer(650); M.joueur.blindage = 100; notifier('Gilet', 'Il sent la sueur d\'un autre.'); });
    bouton('Retour', '', () => pageTel('accueil'));
  }
  if (page === 'ivanka') {
    titre('Ivanka');
    const r = ETAT.relations.ivanka;
    msg('Ivanka', r >= 60 ? 'T\'es où ? Je m\'inquiète. Me le fais pas répéter.' : r >= 25 ? 'Si c\'est pour une virée, je finis à 4 h. Si c\'est pour un cadavre, oublie-moi.' : 'Qui t\'a donné ce numéro ?');
    if (!R.compagnons.ivanka && !R.mission && r >= 25) bouton('Viens avec moi', 'elle te rejoint', () => { const j = M.joueur; const p = creer({ qui: 'ivanka', x: j.x + 30, y: j.y }); p.ia = { mode: 'compagnon' }; R.compagnons.ivanka = p; telephone(false); bulle(p, 'J\'étais à deux rues. Comme toujours.'); });
    if (!R.mission && !R.compagnons.ivanka && sortiePossible()) bouton('Sortir ce soir', 'elle choisit l\'endroit', () => { const mot = proposerSortie(); telephone(false); notifier('Ivanka', mot, { de: 'Ivanka', duree: 7000 }); });
    if (R.compagnons.ivanka) bouton('Rentre', 'elle repart', () => { const p = R.compagnons.ivanka; if (p.vehicule) sortir(p); p.ia = { mode: 'aller', cible: lieux.appartIvanka || lieux.qg }; p.compagnon = false; p.garde = false; delete R.compagnons.ivanka; telephone(false); });
    for (const d of IVANKA.rendezVous) if (!ETAT.missions.includes(d.id) && (!d.condition || d.condition()) && (d.requis || []).every((x) => ETAT.missions.includes(x))) bouton(d.titre, d.resume, () => { M.gps = position(d.lieu); R.rdv = d; ETAT.rdvId = d.id; notifier('Rendez-vous', d.titre + '. Repère posé.'); telephone(false); });
    bouton('Retour', '', () => pageTel('accueil'));
  }
  if (page === 'conscience') {
    titre('Conscience');
    const c = ETAT.conscience;
    msg('BOBI', `Passants tués : ${c.civils}. Agents tués : ${c.agents}. Gardes abattus : ${c.ennemis || 0}. Contrats exécutés : ${c.cibles}. Épargnés : ${c.epargnes}. Pièces données : ${c.aumones}. Fois où tu es tombé : ${c.morts}. Saisies : ${c.arrestations}.`);
    msg('BOBI', `Architecte : ${ETAT.relations.architecte}. Ivanka : ${ETAT.relations.ivanka}. Courtier : ${ETAT.relations.courtier}.`);
    msg('BOBI', `Tampons Article 15 : ${ETAT.tampons.length} / 15. Dette : ${ETAT.dette} €.`);
    bouton('Retour', '', () => pageTel('accueil'));
  }
  const premier = ecran.querySelector('button:not([disabled])');
  if (premier) premier.classList.add('sel');
}

/* ======================================================================
   Les fins
   ====================================================================== */
export function fin(cle) {
  ETAT.fin = cle;
  // mort seul dans la Tour : la partie n'est pas finie, la dernière nuit attend qu'on la rejoue autrement
  if (FINS[cle] && FINS[cle].mort) { ETAT.fin = null; ETAT.missions = ETAT.missions.filter((id) => id !== 'derniereCotation' && id !== 'retournement'); delete ETAT.choix.plan; }
  sauverPartie();
  epilogue(cle, false);
}
function epilogue(cle, reprise) {
  const f = FINS[cle];
  if (!f) return;
  if (f.aube) { M.aube = true; M.heure = 6.1; M.meteoForcee = 'aube'; }
  if (f.krach) { M.krach = true; M.bandeau = 'CAC40 -100%   DIVIDENDO -100%   SABLIER -100%   LE MARCHE : ERREUR 415   '; }
  if (f.bandeau) M.bandeau = f.bandeau;
  if (f.meteo) M.meteoForcee = f.meteo;
  if (reprise) return;
  // le générique
  const g = $('defile'); g.textContent = '';
  const ajout = (tag, t) => { const n = document.createElement(tag); n.textContent = t; g.appendChild(n); };
  ajout('h3', f.titre);
  for (const l of f.texte) { const v = typeof l === 'object' && l.get ? l.get() : l; for (const t of [].concat(v)) if (t) ajout('p', t); }
  ajout('h3', 'BOBI');
  for (const l of ['Bientôt On Braque Internet.', 'Une production DBV.', 'Mercure B101 dans son propre rôle, ou presque.', 'Code, ville, pluie : Mr Robot à la réal.', 'Aucun personnage n\'existe. Le CAC 40 non plus. Ou alors, pas comme ça.', 'Article 15 : débrouillez-vous.']) ajout('p', l);
  ctx.JEU.ecran = 'generique';
  M.pause = true;
  $('generique').hidden = false;
  let ferme = false;
  const fermer = () => { if (ferme) return; ferme = true; $('generique').hidden = true; ctx.JEU.ecran = null; M.pause = false; window.removeEventListener('keydown', touche); if (f.mort) ctx.retourTitre(); else notifier(f.apres || 'Épilogue', 'La ville est à toi. Ce qu\'il en reste.'); };
  const touche = (e) => { if (e.code === 'Escape' || e.code === 'Enter') fermer(); };
  window.addEventListener('keydown', touche);
  setTimeout(fermer, 62000);
}
export { notifier, annoncer, parler as dire, differer, pointLibre };
