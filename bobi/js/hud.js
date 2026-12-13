/* L'interface : solde, heure, indice de menace, mini-carte, vie, arme, vitesse, radio, objectif,
   messages confidentiels, bulles, invite d'action, grande carte. */
import { M, bus } from './monde.js';
import { L, HT, TS, T, sol, nomRue, lieux, batiments, batimentEn, routes, OX, OY } from './carte.js';
import { MENACE, NIVEAUX } from './menace.js';
import { ETAT } from './etat.js';
import { ARMES } from './armes.js';
import { vitesse } from './vehicules.js';
import { ecran, versEcran } from './rendu.js';
import { ctrl } from './joueur.js';
import { nomTouche, E } from './entree.js';
import { debloque, sorteDebloquee } from './deblocages.js';
import { CATEGORIES, categorieDe, dessinerIcone, dessinerLettre, toileIcone, tailleIcone, TEINTES } from './icones.js';

const $ = (s) => document.getElementById(s);
const el = {};
let imageCarte = null;
const ref = { solde: null, vie: null, menace: -1, arme: '', mun: '', rue: '', objectif: null, heure: '' };

export function initHud() {
  for (const k of ['hSolde', 'hDette', 'hHeure', 'hJour', 'hMeteo', 'hMenace', 'hMenaceNom', 'hFuiteBarre', 'hObjectif', 'hMinuteur', 'hNotifs', 'hCarte', 'hRue', 'hVie', 'hBlindage', 'hVitesse', 'hEssence', 'hRadio', 'hArme', 'hMun', 'hAction', 'bulles', 'hCentre', 'hImpact', 'hImpactDir']) el[k] = $(k);
  el.segments = [...document.querySelectorAll('.indice i')];
  el.carte = el.hCarte.getContext('2d');
  imageCarte = dessinerPlan();
  preparerAdresses();
  initGrandeCarte();
}

// le plan de la ville, une case = un pixel
const COUL = { [T.ROUTE]: '#5a5b60', [T.TROTTOIR]: '#3a3b3f', [T.PAVES]: '#4a4844', [T.HERBE]: '#16241b', [T.EAU]: '#0b1920', [T.RAIL]: '#2c2b29', [T.SOL]: '#2a2b2f', [T.PARKING]: '#2a2b2f', [T.QUAI]: '#3c3b38', [T.MUR]: '#1a1b1e', [T.BATI]: '#101113', [T.PASSAGE]: '#101113', [T.SABLE]: '#3a3833', [T.PORTE]: '#2a2b2f', [T.VIDE]: '#000' };
function dessinerPlan() {
  const c = document.createElement('canvas'); c.width = L; c.height = HT;
  const g = c.getContext('2d');
  const img = g.createImageData(L, HT);
  for (let i = 0; i < L * HT; i++) {
    const h = COUL[sol[i]] || '#000', n = parseInt(h.slice(1), 16);
    img.data[i * 4] = n >> 16; img.data[i * 4 + 1] = (n >> 8) & 255; img.data[i * 4 + 2] = n & 255; img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

const fmt = (n) => Math.round(n).toLocaleString('fr-FR').replace(/ /g, ' ') + ' €';
export function majHud(dt) {
  const j = M.joueur;
  if (!j) return;
  // solde
  if (ref.solde !== ETAT.argent) { ref.solde = ETAT.argent; el.hSolde.textContent = fmt(ETAT.argent); }
  const dette = ETAT.dette > 0 ? 'dette ' + fmt(ETAT.dette) : '';
  if (el.hDette.textContent !== dette) el.hDette.textContent = dette;
  // heure
  const h = Math.floor(M.heure), mn = Math.floor((M.heure - h) * 60);
  const hh = String(h).padStart(2, '0') + ':' + String(mn).padStart(2, '0');
  if (ref.heure !== hh) {
    ref.heure = hh; el.hHeure.textContent = hh === '04:15' ? '04:15' : hh;
    el.hJour.textContent = M.aube ? 'le jour se lève' : 'nuit ' + ETAT.jour;
    el.hMeteo.textContent = { sec: 'nuit sèche', nuageux: 'couvert', bruine: 'bruine', pluie: 'pluie', averse: 'averse', orage: 'orage', brouillard: 'brouillard', aube: 'éclaircie' }[M.meteo.etat] || '';
  }
  // menace
  if (ref.menace !== MENACE.niveau) {
    ref.menace = MENACE.niveau;
    el.segments.forEach((s, i) => s.classList.toggle('on', i < MENACE.niveau));
    el.hMenaceNom.textContent = NIVEAUX[MENACE.niveau];
  }
  el.hMenace.classList.toggle('vu', MENACE.vu && MENACE.niveau > 0);
  const delai = 7 + MENACE.niveau * 2.6;
  el.hFuiteBarre.style.transform = `scaleX(${MENACE.niveau && !MENACE.vu ? Math.min(1, MENACE.tCache / delai).toFixed(3) : 0})`;
  // l'impact : le bord de l'écran pâlit, une flèche montre d'où ça tire
  const im = j.impact, age = im ? M.t - im.t : 9;
  const fort = age < 1.1 ? 1 - age / 1.1 : 0;
  if (fort > 0 || ref.impact) {
    ref.impact = fort > 0;
    el.hImpact.style.opacity = fort.toFixed(2);
    if (im) {
      const a = Math.atan2(im.y - j.y, im.x - j.x);
      const r = Math.min(innerWidth, innerHeight) * 0.3;
      el.hImpactDir.style.transform = `translate(${(Math.cos(a) * r - 13).toFixed(0)}px, ${(Math.sin(a) * r - 10).toFixed(0)}px) rotate(${(a + Math.PI / 2).toFixed(3)}rad)`;
    }
  }
  // vie
  const vie = Math.max(0, j.pv / j.pvMax);
  el.hVie.style.transform = `scaleX(${vie.toFixed(3)})`;
  el.hVie.parentNode.classList.toggle('bas', vie < 0.3);
  el.hBlindage.style.transform = `scaleX(${Math.min(1, (j.blindage || 0) / 100).toFixed(3)})`;
  // arme
  const a = ARMES[j.arme] || ARMES.poing, m = ETAT.armes[j.arme];
  if (ref.arme !== j.arme) { ref.arme = j.arme; el.hArme.textContent = a.nom; }
  const mun = a.melee ? '' : j.rechargement > 0 ? 'rechargement' : m ? m.chargeur + ' / ' + m.reserve : '';
  if (ref.mun !== mun) { ref.mun = mun; el.hMun.textContent = mun; }
  // véhicule
  const v = j.vehicule;
  el.hVitesse.hidden = !v;
  if (v) el.hVitesse.firstChild.textContent = Math.round(vitesse(v) * 0.42);
  const ess = v && v.mienne && M.jaugeEssence != null ? Math.round(M.jaugeEssence * 100) : null;
  el.hEssence.hidden = ess == null;
  if (ess != null) { const t = 'essence ' + ess + ' %'; if (el.hEssence.textContent !== t) el.hEssence.textContent = t; el.hEssence.classList.toggle('bas', ess < 12); }
  el.hRadio.hidden = !v || !M.radioNom;
  if (v && M.radioNom && el.hRadio.textContent !== M.radioNom) el.hRadio.textContent = M.radioNom;
  // rue
  const e = v || j;
  const rue = nomRue(e.x, e.y);
  if (rue && rue !== ref.rue) { ref.rue = rue; el.hRue.textContent = rue; el.hRue.style.opacity = 1; clearTimeout(ref.tRue); ref.tRue = setTimeout(() => { el.hRue.style.transition = 'opacity 1s'; el.hRue.style.opacity = 0; }, 3500); el.hRue.style.transition = 'none'; }
  // objectif
  const obj = M.objectif || M.fil || '';
  if (ref.objectif !== obj) { ref.objectif = obj; el.hObjectif.textContent = obj; el.hObjectif.classList.toggle('fil', !M.objectif && !!M.fil); }
  flecheBord(M.objectif || M.fil ? ((M.marqueurs && M.marqueurs[0]) || (!M.objectif ? M.filCible : null)) : null);
  if (M.minuteur != null) { el.hMinuteur.hidden = false; const s = Math.max(0, Math.ceil(M.minuteur)); el.hMinuteur.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  else el.hMinuteur.hidden = true;
  // invite d'action
  const c = ctrl.interaction;
  if (c && !v) { el.hAction.hidden = false; const t = '<b>E</b> ' + c.texte; if (el.hAction.innerHTML !== t) el.hAction.innerHTML = t; }
  else if (M.invite) { el.hAction.hidden = false; if (el.hAction.innerHTML !== M.invite) el.hAction.innerHTML = M.invite; }
  else el.hAction.hidden = true;
  majDecouvertes(dt);
  miniCarte();
  if (carteOuverte()) majGrandeCarte(dt);
  bulles();
}

/* ---------- Les adresses de la ville : préparées une fois, découvertes en passant ----------
   Un établissement n'apparaît qu'une fois découvert : Mercure est passé à moins de 180 px de sa porte,
   ou il y est entré. Le Garage 15, la clinique et les domiciles sont toujours connus. */
const RAYON_DECOUVERTE = 180;
let adresses = [];
const adresseDe = new Map();
function preparerAdresses() {
  adresses = []; adresseDe.clear();
  for (const b of batiments) {
    const cat = categorieDe(b);
    if (!cat) continue;
    const portes = (b.portes || []).map((p) => ({ x: (p[0] + (p[2] || 1) / 2) * TS, y: (p[1] + (p[3] || 1) / 2) * TS }));
    // la clinique n'a pas de porte : on prend le trottoir devant
    if (!portes.length) {
      const l = b.nom === 'Clinique du Rebond' && lieux.clinique;
      portes.push(l ? { x: l.x, y: l.y } : { x: (b.x + b.w / 2) * TS, y: (b.y + b.h + 0.5) * TS });
    }
    const a = { b, cat, cle: b.x + ',' + b.y, x: (b.x + b.w / 2) * TS, y: (b.y + b.h / 2) * TS, porte: portes[0], portes, toujours: cat === 'qg' || b.nom === 'Clinique du Rebond', deblocage: cat === 'ivanka' ? 'ivanka' : null, montree: cat === 'ivanka', rue: null };
    adresses.push(a);
    adresseDe.set(b, a);
  }
}
// les clés des adresses découvertes ; ETAT peut être remplacé au chargement (on le relit à chaque fois),
// et la liste complétée d'ailleurs : on refait l'ensemble dès que le tableau ou sa longueur change
let refDecouverts = null, longueurDecouverts = -1, connues = new Set();
function decouverts() {
  ETAT.decouverts ||= [];
  if (!Array.isArray(ETAT.decouverts)) ETAT.decouverts = [];
  if (ETAT.decouverts !== refDecouverts || ETAT.decouverts.length !== longueurDecouverts) {
    refDecouverts = ETAT.decouverts; longueurDecouverts = refDecouverts.length; connues = new Set(refDecouverts);
  }
  return connues;
}
// une adresse s'affiche si elle est ouverte (au fil de l'histoire) et connue : d'office, montrée par quelqu'un, ou repérée
const ouverte = (a) => (!a.deblocage || debloque(a.deblocage)) && (!a.b.sorte || sorteDebloquee(a.b.sorte));
const estConnue = (a) => ouverte(a) && (a.toujours || a.montree || decouverts().has(a.cle));
let tDecouverte = 0;
function majDecouvertes(dt) {
  tDecouverte -= dt;
  if (tDecouverte > 0) return;
  tDecouverte = 0.3;
  const j = M.joueur;
  if (!j || j.invisible) return;
  const e = j.vehicule || j, deja = decouverts(), r = RAYON_DECOUVERTE;
  for (const a of adresses) {
    if (a.toujours || deja.has(a.cle) || !ouverte(a)) continue;
    let vu = a.b === M.dedans;
    if (!vu) for (const p of a.portes) if (Math.abs(p.x - e.x) < r && Math.abs(p.y - e.y) < r && Math.hypot(p.x - e.x, p.y - e.y) < r) { vu = true; break; }
    if (vu) { deja.add(a.cle); refDecouverts.push(a.cle); longueurDecouverts = refDecouverts.length; }
  }
}

/* ---------- Ce qu'on montre sur les cartes ----------
   Chaque élément : position (px monde), pictogramme, teinte, priorité (les plus hautes passent devant
   et gardent leur place), bord (collé au bord quand il sort du cadre), cull (s'efface s'il en chevauche
   un autre), cible (où poser le repère si on clique dessus), nom (au survol). */
const NOMS_PNJ = { architecte: 'L\'Architecte', ivanka: 'Ivanka', courtier: 'Le Courtier', habitant: 'Quelqu\'un du quartier' };
// une adresse qui n'est pas un bâtiment (la station Liquidité, sur un trottoir) : elle se découvre pareil
export function ajouterAdresse(o) {
  const pt = { x: o.x, y: o.y };
  adresses.push({ b: { nom: o.nom }, cat: o.cat, cle: o.cle, x: o.x, y: o.y, porte: pt, portes: [pt], toujours: false, deblocage: o.deblocage || null, rue: null });
}
function maVoiture() { for (const v of M.vehicules) if (v.mienne) return v; return null; }
function elements(cx, cy, portee, mini) {
  const l = [], j = M.joueur, ici = (x, y) => Math.abs(x - cx) <= portee && Math.abs(y - cy) <= portee;
  const deja = decouverts(), chezMoi = ETAT.logement === 'prebendes' ? 'ivanka' : 'qg';
  // les adresses connues ; le domicile de Mercure en vert
  for (const a of adresses) {
    if (!ici(a.x, a.y) || !ouverte(a) || (!a.toujours && !a.montree && !deja.has(a.cle))) continue;
    if (a.cat === 'qg' || a.cat === 'ivanka') {
      const moi = a.cat === chezMoi;
      l.push({ x: a.x, y: a.y, icone: a.cat === 'ivanka' ? 'foyer' : moi ? 'domicile' : 'refuge', teinte: moi ? 'vert' : 'os', prio: moi ? 55 : 50, nom: (a.b.nom || 'Domicile') + (moi ? ', chez toi' : ''), cible: a.porte, a });
      continue;
    }
    const c = CATEGORIES[a.cat];
    if (!c) continue;
    l.push({ x: a.x, y: a.y, icone: c.icone, teinte: c.teinte || 'os2', prio: a.toujours ? 30 : 10, cull: !a.toujours, alpha: mini ? 0.85 : 1, nom: a.b.nom || c.un, cible: a.porte, a });
  }
  // les gens qu'on peut aller voir (les habitants seulement sur la grande carte)
  for (const p of M.pnjCarte || []) {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || !ici(p.x, p.y)) continue;
    const hab = !NOMS_PNJ[p.type] || p.type === 'habitant';
    if (hab && mini) continue;
    l.push({ x: p.x, y: p.y, icone: 'perso', teinte: hab ? 'os2' : 'os', prio: hab ? 20 : 45, cull: hab, nom: p.nom || NOMS_PNJ[p.type] || 'Quelqu\'un', cible: { x: p.x, y: p.y } });
  }
  // la voiture de Mercure, toujours signalée ; la dernière conduite, plus discrète
  const mienne = maVoiture();
  if (mienne && mienne !== j.vehicule) l.push({ x: mienne.x, y: mienne.y, icone: 'voiture', teinte: 'vert', prio: 60, bord: true, nom: 'Ta voiture' + (mienne.mod && mienne.mod.nom ? ', ' + mienne.mod.nom : '') + (mienne.detruit ? ' (épave)' : ''), cible: { x: mienne.x, y: mienne.y } });
  const der = M.derniereVoiture;
  if (der && der !== mienne && der !== j.vehicule && !der.detruit && M.vehicules.includes(der) && ici(der.x, der.y)) l.push({ x: der.x, y: der.y, icone: 'voitureVide', teinte: 'gris', prio: 40, nom: 'Dernière voiture' + (der.mod && der.mod.nom ? ', ' + der.mod.nom : ''), cible: { x: der.x, y: der.y } });
  // le danger : voitures du CAC 40, barrages (un seul pictogramme par barrage)
  const barrages = [];
  for (const v of M.vehicules) {
    if (!v.mod || !v.mod.cac || v.detruit || v.retraite || !ici(v.x, v.y)) continue;
    if (v.barrage) { if (barrages.some((b) => Math.hypot(b.x - v.x, b.y - v.y) < 60)) continue; barrages.push(v); }
    l.push({ x: v.x, y: v.y, icone: v.barrage ? 'barrage' : 'danger', teinte: 'os', prio: v.barrage ? 66 : 65, anim: 'clignote', nom: v.barrage ? 'Barrage du CAC 40' : 'CAC 40' + (v.mod.nom ? ', ' + v.mod.nom : '') });
  }
  // ce qui se passe en ce moment
  const ev = M.evenementCarte;
  if (ev && Number.isFinite(ev.x) && Number.isFinite(ev.y)) l.push({ x: ev.x, y: ev.y, icone: 'evenement', teinte: 'os', prio: 70, bord: true, anim: 'pouls', nom: ev.nom || ev.titre || 'Il se passe quelque chose', cible: { x: ev.x, y: ev.y } });
  // missions, rendez-vous, contrats
  for (const r of M.reperes || []) {
    const d = r.def || {};
    let o;
    if (d.chapitreNom) o = { icone: 'plaque', lettre: r.lettre || 'M', prio: 80, nom: 'Mission : ' + (d.titre || '') };
    else if (r.lettre === 'C') o = { icone: 'contrat', prio: 78, nom: 'Contrat : ' + (d.titre || '') + (d.prime ? ', ' + fmt(d.prime) : '') };
    else o = { icone: 'plaqueCreuse', lettre: r.lettre || 'M', prio: 76, nom: (r.lettre === 'I' ? 'Rendez-vous : ' : '') + (d.titre || 'Mission') };
    l.push({ ...o, x: r.x, y: r.y, teinte: 'vert', bord: true, cible: { x: r.x, y: r.y } });
  }
  // les objectifs de la mission en cours
  for (const mk of M.marqueurs || []) l.push({ x: mk.x, y: mk.y, icone: 'objectif', teinte: 'vert', prio: 85, bord: true, anim: 'pouls', nom: M.objectif || 'Objectif', cible: { x: mk.x, y: mk.y } });
  // le repère du joueur
  if (M.gps) l.push({ x: M.gps.x, y: M.gps.y, icone: 'repere', teinte: 'os', prio: 90, bord: true, repere: true, nom: 'Ton repère. Clic pour le retirer.' });
  return l.sort((a, b) => b.prio - a.prio);
}

// un élément, avec son clignotement ou son onde
function dessinerElement(g, it, x, y, n, t, bord) {
  let alpha = it.alpha != null ? it.alpha : 1;
  if (it.anim === 'clignote' && Math.floor(t * 4) % 2) alpha *= 0.3;
  if (it.anim === 'pouls') {
    const f = (t * 0.8) % 1, r = (5 + f * 8) * n;
    g.strokeStyle = (it.teinte === 'vert' ? 'rgba(61,255,107,' : 'rgba(235,232,225,') + (0.65 * (1 - f)).toFixed(2) + ')';
    g.lineWidth = n; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
  }
  dessinerIcone(g, it.icone, x, y, n, { teinte: it.teinte, lettre: it.lettre, alpha: bord ? alpha * 0.9 : alpha });
}
// Mercure : une flèche qui suit son regard (ou son capot), cernée de noir
function fleche(g, x, y, ang, s) {
  g.save(); g.translate(x, y); g.rotate(ang);
  g.beginPath(); g.moveTo(s, 0); g.lineTo(-s * 0.8, -s * 0.75); g.lineTo(-s * 0.35, 0); g.lineTo(-s * 0.8, s * 0.75); g.closePath();
  g.lineJoin = 'round'; g.strokeStyle = TEINTES.noir; g.lineWidth = Math.max(2, s * 0.45); g.stroke();
  g.fillStyle = TEINTES.os; g.fill();
  g.restore();
}
// l'itinéraire : blanc pour le repère du joueur, vert quand on suit l'objectif de la mission
function itineraire(g, ox, oy, k, lw) {
  const ch = M.gpsChemin;
  if (!ch || ch.length < 2) return;
  g.beginPath();
  ch.forEach(([tx, ty], i) => { const x = ox + (tx + 0.5) * k, y = oy + (ty + 0.5) * k; if (i) g.lineTo(x, y); else g.moveTo(x, y); });
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.strokeStyle = 'rgba(2,2,3,.75)'; g.lineWidth = lw * 2; g.stroke();
  g.strokeStyle = M.gps ? TEINTES.os : TEINTES.vert; g.lineWidth = lw; g.stroke();
}
// la Cote sous alerte : des hachures accrochées au plan, un liseré pointillé
const COTE = { x0: 134 + OX, y0: 155 + OY, x1: 256 + OX, y1: 192 + OY };
const motifs = new Map();
function hachures(g, pas) {
  const m = motifs.get(g);
  if (m && m.pas === pas) return m.motif;
  const c = document.createElement('canvas'); c.width = c.height = pas;
  const h = c.getContext('2d'), ep = Math.max(1, Math.round(pas / 6));
  h.fillStyle = 'rgba(235,232,225,.3)';
  for (let i = 0; i < pas; i++) h.fillRect(i, pas - ep - i, ep, ep);
  const motif = g.createPattern(c, 'repeat');
  motifs.set(g, { pas, motif });
  return motif;
}
function zoneCote(g, ox, oy, k, d, fort) {
  const w = (COTE.x1 - COTE.x0) * k, h = (COTE.y1 - COTE.y0) * k;
  g.save(); g.translate(ox + COTE.x0 * k, oy + COTE.y0 * k);
  g.globalAlpha = fort ? 1 : 0.55;
  g.fillStyle = hachures(g, Math.max(4, Math.round(6 * d))); g.fillRect(0, 0, w, h);
  g.globalAlpha = 1;
  g.setLineDash([3 * d, 3 * d]); g.strokeStyle = 'rgba(235,232,225,.55)'; g.lineWidth = d; g.strokeRect(d / 2, d / 2, w - d, h - d); g.setLineDash([]);
  g.restore();
}

/* ---------- La mini-carte : nord en haut, Mercure au centre ---------- */
function miniCarte() {
  const g = el.carte, j = M.joueur, e = j.vehicule || j;
  const W = 148, c = W / 2, R = c - 1, k = 2;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.imageSmoothingEnabled = false;
  g.fillStyle = TEINTES.noir; g.fillRect(0, 0, W, W);
  // le plan, calé sur un pixel entier : il glisse sans trembler
  const ox = Math.round(c - e.x / TS * k), oy = Math.round(c - e.y / TS * k);
  g.drawImage(imageCarte, ox, oy, L * k, HT * k);
  const pt = (x, y) => [ox + x / TS * k, oy + y / TS * k];
  const allume = Math.floor(M.t * 4) % 2 === 0;
  if (MENACE.niveau > 0) zoneCote(g, ox, oy, k, 1, allume);
  itineraire(g, ox, oy, k, 2);
  // les agents à pied et les drones clignotent ; les compagnons suivent
  for (const p of M.persos) {
    if (p.mort || p.vehicule || p === j) continue;
    const cac = p.faction === 'cac40' && !p.retraite;
    if (!(cac && allume) && !p.compagnon) continue;
    const [x, y] = pt(p.x, p.y);
    if (Math.hypot(x - c, y - c) > R - 3) continue;
    g.fillStyle = TEINTES.noir; g.fillRect(Math.round(x) - 2, Math.round(y) - 2, 4, 4);
    g.fillStyle = cac ? TEINTES.os : TEINTES.os2; g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
  }
  // les pictogrammes : ceux qui comptent restent collés au bord du cercle, dans leur direction
  const t = tailleIcone(1), places = [];
  for (const it of elements(e.x, e.y, (R + 8) / k * TS, true)) {
    let [x, y] = pt(it.x, it.y), bord = false;
    const dx = x - c, dy = y - c, d = Math.hypot(dx, dy);
    if (d > R - 7) {
      if (!it.bord) continue;
      x = c + dx / d * (R - 7); y = c + dy / d * (R - 7); bord = true;
    }
    if (it.cull && places.some((p) => Math.abs(p.x - x) < t - 2 && Math.abs(p.y - y) < t - 2)) continue;
    places.push({ it, x, y, bord });
  }
  for (let i = places.length - 1; i >= 0; i--) { const p = places[i]; dessinerElement(g, p.it, p.x, p.y, 1, M.t, p.bord); }
  const [mx, my] = pt(e.x, e.y);
  fleche(g, mx, my, e.ang || 0, 5);
  // le cadre et le nord
  g.strokeStyle = 'rgba(235,232,225,.22)'; g.lineWidth = 1;
  g.beginPath(); g.arc(c, c, R - 0.5, 0, Math.PI * 2); g.stroke();
  g.fillStyle = TEINTES.noir; g.fillRect(c - 4, 0, 9, 8);
  dessinerLettre(g, 'N', c - 2, 1, 1, 'os2');
}

// la flèche au bord de l'écran : l'objectif est hors du champ, elle montre où, et à combien de mètres
let elFleche = null;
function flecheBord(c) {
  if (!elFleche) {
    elFleche = document.createElement('div'); elFleche.className = 'fleche-bord'; elFleche.innerHTML = '<i></i><span></span>';
    document.getElementById('hud').appendChild(elFleche);
  }
  const j = M.joueur;
  if (!c || !j || M.pause || document.body.classList.contains('cinema')) { elFleche.hidden = true; return; }
  const e = j.vehicule || j;
  const [sx, sy] = versEcran(c.x, c.y);
  const k = ecran.echelle, W = ecran.w * k, Ht = ecran.h * k, x = sx * k, y = sy * k, marge = 70;
  if (x > marge && x < W - marge && y > marge && y < Ht - marge) { elFleche.hidden = true; return; }
  const cx = W / 2, cy = Ht / 2, dx = x - cx, dy = y - cy;
  const t = Math.min((W / 2 - 46) / Math.abs(dx || 1e-6), (Ht / 2 - 46) / Math.abs(dy || 1e-6));
  elFleche.style.left = (cx + dx * t) + 'px';
  elFleche.style.top = (cy + dy * t) + 'px';
  elFleche.querySelector('i').style.transform = 'rotate(' + Math.atan2(dy, dx) + 'rad)';
  const m = Math.round(Math.hypot(c.x - e.x, c.y - e.y) / 4 / 10) * 10;
  const txt = m >= 1000 ? (m / 1000).toFixed(1).replace('.', ',') + ' km' : m + ' m';
  const sp = elFleche.querySelector('span'); if (sp.textContent !== txt) sp.textContent = txt;
  elFleche.hidden = false;
}

// les bulles de paroles, accrochées aux personnages
const bullesDom = new Map();
function bulles() {
  const vus = new Set(), poses = [];
  for (const b of M.bulles) {
    const p = b.p;
    if (!p || p.vehicule && p !== M.joueur) continue;
    const ent = p.vehicule || p;
    const [sx, sy] = versEcran(ent.x, ent.y);
    if (sx < -20 || sy < -20 || sx > ecran.w + 20 || sy > ecran.h + 20) continue;
    let d = bullesDom.get(b);
    if (!d) { d = document.createElement('p'); d.className = 'bulle' + (p === M.joueur ? ' mercure' : ''); d.textContent = b.texte; el.bulles.appendChild(d); bullesDom.set(b, d); }
    const x = sx * ecran.echelle;
    let y = (sy - 10) * ecran.echelle;
    const w = d.offsetWidth || 120, h = d.offsetHeight || 24;
    for (let k = 0; k < 4; k++) { const g = poses.find((r) => Math.abs(r.x - x) < (r.w + w) / 2 + 4 && y > r.y - h - 4 && y - h < r.y + 4); if (!g) break; y = g.y - g.h - 6; }
    poses.push({ x, y, w, h });
    d.style.left = x + 'px';
    d.style.top = y + 'px';
    d.style.opacity = Math.min(1, b.vie * 2);
    vus.add(b);
  }
  for (const [b, d] of bullesDom) if (!vus.has(b)) { d.remove(); bullesDom.delete(b); }
}

/* ---------- Messages confidentiels ---------- */
let numero = 4150;
export function notifier(titre, texte, o = {}) {
  const d = document.createElement('div');
  d.className = 'notif' + (o.vert ? ' vert' : '');
  d.innerHTML = `<span class="ref">${o.de ? 'de : ' + o.de : 'confidentiel n° ' + (numero++)}</span><b></b><p></p>`;
  d.querySelector('b').textContent = titre;
  d.querySelector('p').textContent = texte || '';
  el.hNotifs.prepend(d);
  while (el.hNotifs.children.length > 4) el.hNotifs.lastChild.remove();
  setTimeout(() => { d.classList.add('part'); setTimeout(() => d.remove(), 450); }, o.duree || 5200);
}
export function annoncer(gros, petit, duree = 2300) {
  el.hCentre.hidden = false;
  el.hCentre.innerHTML = '';
  el.hCentre.append(document.createTextNode(gros));
  if (petit) { const s = document.createElement('small'); s.textContent = petit; el.hCentre.append(s); }
  el.hCentre.style.animation = 'none'; void el.hCentre.offsetWidth; el.hCentre.style.animation = '';
  clearTimeout(annoncer.t); annoncer.t = setTimeout(() => { el.hCentre.hidden = true; }, duree);
}

/* ---------- La grande carte ----------
   Une toile plein écran, nette au pixel près : chaque cran de zoom est un nombre entier de pixels
   de toile par case. Molette ou + et − pour zoomer, glisser pour déplacer, Espace pour revenir
   sur Mercure. Clic : poser un repère (ou viser un pictogramme), clic droit : l'effacer. */
const ZOOMS = [2, 3, 4, 6, 9];  // pixels d'écran par case, du plus loin au plus près
const QUARTIERS = [['Vieux Tours', 70, 50], ['Saint-Symphorien', 128, -22], ['Prébendes', 68, 162], ['La Cote', 190, 172], ['cité Rabelais', 200, 226], ['Tours-Ouest', -28, 100]];
const LIEUX_NOMMES = [['place Plumereau', 76, 69], ['Les Halles', 55, 98], ['place Jean-Jaurès', 128, 118], ['Gare', 214, 136], ['Cathédrale', 174, 47], ['Tour Indice', 229, 176], ['voies ferrées', 270, 148]];
const EAUX = [['la Loire', 60, 18], ['la Loire', 226, 18], ['le Cher', 20, 206], ['le Cher', 236, 206]];
let gc = null;
let rues = [];
const vue = { x: L / 2, y: HT / 2, niveau: 1, k: 0, kCible: 0, ancre: null, vers: null, glisse: null, aGlisse: false, sale: true, tPeint: 0, chemin: null, legende: true, souris: null, places: [], molette: 0, tMolette: -1e9, tPas: -1e9, caseSurvol: '', texteSurvol: '' };
const dpr = () => Math.max(1, Math.min(3, window.devicePixelRatio || 1));
const kDe = (n) => Math.max(1, Math.round(ZOOMS[n] * dpr()));
const doux = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
const tailleCarte = () => Math.max(2, Math.round(2 * dpr()));  // un pixel d'icône = 2 pixels d'écran
function carteOuverte() { return !!(el.ecranCarte && !el.ecranCarte.hidden); }

function initGrandeCarte() {
  for (const k of ['carteOu', 'carteObjectif', 'carteInfo', 'carteLegende', 'carteLegendeBouton', 'carteLegendeCorps', 'carteCompte', 'carteNiveaux', 'cartePlus', 'carteMoins', 'carteCentrer']) el[k] = $(k);
  el.ecranCarte = $('carte');
  gc = $('grandeCarte');
  if (!gc) return;
  rues = routes.filter((r) => r.nom).map((r) => r.axe === 'h'
    ? { nom: r.nom, vert: false, x: (r.a0 + r.a1 + 1) / 2, y: r.c0 + r.larg / 2, long: r.a1 - r.a0 + 1, grand: !!r.t }
    : { nom: r.nom, vert: true, x: r.c0 + r.larg / 2, y: (r.a0 + r.a1 + 1) / 2, long: r.a1 - r.a0 + 1, grand: !!r.t });
  remplirLegende();
  if (el.carteNiveaux) el.carteNiveaux.innerHTML = ZOOMS.map(() => '<i></i>').join('');
  const bouton = (b, f) => { if (b) b.addEventListener('click', (ev) => { ev.preventDefault(); f(); b.blur(); }); };
  bouton(el.cartePlus, () => zoomer(1));
  bouton(el.carteMoins, () => zoomer(-1));
  bouton(el.carteCentrer, () => centrer(true));
  bouton(el.carteLegendeBouton, basculerLegende);
  // la molette : un cran à la fois, même avec un pavé tactile bavard
  gc.addEventListener('wheel', (e) => {
    e.preventDefault();
    const now = performance.now();
    if (now - vue.tMolette > 250) vue.molette = 0;
    vue.tMolette = now;
    vue.molette += e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
    if (Math.abs(vue.molette) < 40 || now - vue.tPas < 130) return;
    const sens = vue.molette > 0 ? -1 : 1;
    vue.molette = 0; vue.tPas = now;
    const [sx, sy] = versToile(e);
    zoomer(sens, sx, sy);
  }, { passive: false });
  // glisser pour déplacer ; un clic qui a glissé ne pose pas de repère
  gc.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    vue.glisse = { x: e.clientX, y: e.clientY, vx: vue.x, vy: vue.y, loin: false };
    vue.aGlisse = false;
  });
  window.addEventListener('mousemove', (e) => {
    if (!carteOuverte()) return;
    const gl = vue.glisse;
    // bouton relâché hors de la fenêtre : le glissement s'arrête là
    if (gl && !(e.buttons & 1)) { vue.glisse = null; gc.classList.remove('glisse'); }
    else if (gl) {
      const dx = e.clientX - gl.x, dy = e.clientY - gl.y;
      if (!gl.loin && Math.hypot(dx, dy) > 4) { gl.loin = true; gc.classList.add('glisse'); vue.ancre = null; vue.vers = null; vue.k = vue.kCible; }
      if (gl.loin) { const d = dpr(); vue.x = gl.vx - dx * d / vue.k; vue.y = gl.vy - dy * d / vue.k; borner(); }
    }
    vue.souris = e.target === gc ? versToile(e) : null;
    vue.sale = true;
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button !== 0 || !vue.glisse) return;
    if (vue.glisse.loin) vue.aGlisse = true;
    vue.glisse = null;
    gc.classList.remove('glisse');
  });
  gc.addEventListener('mouseleave', () => { vue.souris = null; vue.sale = true; });
  window.addEventListener('keydown', (e) => {
    if (!carteOuverte() || e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') { e.preventDefault(); zoomer(1); }
    else if (e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract') { e.preventDefault(); zoomer(-1); }
    else if (e.code === 'Space') { e.preventDefault(); centrer(true); }
    else if (e.code === 'KeyL' && !e.repeat) basculerLegende();
  });
  window.addEventListener('resize', () => { if (carteOuverte()) ajuster(); });
}

// à l'ouverture (main.js) : la toile prend la taille de l'écran, la vue revient sur Mercure
export function dessinerGrandeCarte(toile) {
  remplirLegende();
  if (toile) gc = toile;
  if (!gc) return;
  ajuster();
  centrer(false);
  majDecouvertes(1);
  majEntete();
  majBoutons();
  vue.souris = null;
  peindre();
}
function ajuster() {
  const r = gc.getBoundingClientRect(), d = dpr();
  const w = Math.max(16, Math.round((r.width || innerWidth) * d)), h = Math.max(16, Math.round((r.height || innerHeight) * d));
  if (gc.width !== w) gc.width = w;
  if (gc.height !== h) gc.height = h;
  vue.kCible = kDe(vue.niveau);
  if (!vue.ancre) vue.k = vue.kCible;
  vue.sale = true;
}
function borner() { vue.x = Math.max(0, Math.min(L, vue.x)); vue.y = Math.max(0, Math.min(HT, vue.y)); }
function centrer(anime) {
  const j = M.joueur;
  if (!j) return;
  const e = j.vehicule || j;
  vue.ancre = null; vue.k = vue.kCible || kDe(vue.niveau);
  if (anime && doux()) vue.vers = { x: e.x / TS, y: e.y / TS };
  else { vue.x = e.x / TS; vue.y = e.y / TS; vue.vers = null; }
  vue.sale = true;
}
// un cran de zoom ; le point sous le curseur (ou le centre) reste en place
function zoomer(sens, sx, sy) {
  if (!gc) return;
  const n = Math.max(0, Math.min(ZOOMS.length - 1, vue.niveau + sens));
  if (n === vue.niveau) return;
  if (sx == null) { sx = gc.width / 2; sy = gc.height / 2; }
  const k = vue.k || kDe(vue.niveau);
  const [wx, wy] = versCase(sx, sy, k);
  vue.niveau = n; vue.kCible = kDe(n); vue.vers = null;
  vue.ancre = { wx, wy, sx, sy };
  if (!doux()) { vue.k = vue.kCible; poserAncre(); vue.ancre = null; }
  majBoutons();
  vue.sale = true;
}
function poserAncre() {
  const a = vue.ancre;
  // l'inverse de versCase : le point (wx, wy) revient sous (sx, sy)
  vue.x = (gc.width / 2 - a.sx) / vue.k + a.wx;
  vue.y = (gc.height / 2 - a.sy) / vue.k + a.wy;
  borner();
}
function majBoutons() {
  if (el.carteNiveaux) [...el.carteNiveaux.children].forEach((i, n) => i.classList.toggle('on', n <= vue.niveau));
  if (el.cartePlus) el.cartePlus.disabled = vue.niveau >= ZOOMS.length - 1;
  if (el.carteMoins) el.carteMoins.disabled = vue.niveau <= 0;
}
function basculerLegende() {
  vue.legende = !vue.legende;
  if (el.carteLegende) el.carteLegende.classList.toggle('ferme', !vue.legende);
  if (el.carteLegendeBouton) el.carteLegendeBouton.setAttribute('aria-expanded', String(vue.legende));
}
function majEntete() {
  const j = M.joueur, e = j.vehicule || j;
  const h = Math.floor(M.heure), mn = Math.floor((M.heure - h) * 60);
  const ou = nomRue(e.x, e.y);
  if (el.carteOu) el.carteOu.textContent = 'nuit ' + ETAT.jour + ', ' + String(h).padStart(2, '0') + ':' + String(mn).padStart(2, '0') + (ou ? ', ' + ou : '');
  if (el.carteObjectif) el.carteObjectif.textContent = M.objectif || '';
  if (el.carteCompte) {
    const deja = decouverts();
    let n = 0, tout = 0;
    for (const a of adresses) if (!a.toujours && ouverte(a)) { tout++; if (deja.has(a.cle)) n++; }
    el.carteCompte.textContent = n + (n > 1 ? ' adresses repérées' : ' adresse repérée') + ' sur ' + tout + '. Les autres attendent qu\'on passe devant.';
  }
}
// coordonnées : souris, toile, cases
function versToile(ev) {
  const r = gc.getBoundingClientRect();
  return [(ev.clientX - r.left) * gc.width / (r.width || 1), (ev.clientY - r.top) * gc.height / (r.height || 1)];
}
function origine(k) { return [Math.round(gc.width / 2 - vue.x * k), Math.round(gc.height / 2 - vue.y * k)]; }
function versCase(sx, sy, k = vue.k) { const [ox, oy] = origine(k); return [(sx - ox) / k, (sy - oy) / k]; }

// à chaque image, tant que la carte est ouverte (le jeu est en pause, pas l'interface)
function majGrandeCarte(dt) {
  if (!gc) return;
  const d = dpr();
  // flèches ou ZQSD : la carte défile
  const hx = (E.tient('droite') ? 1 : 0) - (E.tient('gauche') ? 1 : 0), hy = (E.tient('bas') ? 1 : 0) - (E.tient('haut') ? 1 : 0);
  if (hx || hy) { const v = 700 * d / vue.k * dt; vue.x += hx * v; vue.y += hy * v; vue.vers = null; borner(); vue.sale = true; }
  // le zoom glisse jusqu'au cran visé
  if (vue.ancre) {
    vue.k += (vue.kCible - vue.k) * Math.min(1, dt * 16);
    if (Math.abs(vue.kCible - vue.k) < 0.05) vue.k = vue.kCible;
    poserAncre();
    if (vue.k === vue.kCible) vue.ancre = null;
    vue.sale = true;
  }
  if (vue.vers) {
    const f = Math.min(1, dt * 9);
    vue.x += (vue.vers.x - vue.x) * f; vue.y += (vue.vers.y - vue.y) * f;
    if (Math.hypot(vue.vers.x - vue.x, vue.vers.y - vue.y) * vue.k < 0.5) { vue.x = vue.vers.x; vue.y = vue.vers.y; vue.vers = null; }
    vue.sale = true;
  }
  if (M.gpsChemin !== vue.chemin) { vue.chemin = M.gpsChemin; vue.sale = true; }
  // les clignotements et les ondes : vingt images par seconde suffisent
  if (vue.sale || performance.now() - vue.tPeint > 50) peindre();
}

function peindre() {
  if (!gc || !imageCarte) return;
  const g = gc.getContext('2d'), W = gc.width, H = gc.height, d = dpr(), k = vue.k || kDe(vue.niveau);
  const t = performance.now() / 1000;
  vue.sale = false; vue.tPeint = performance.now();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.imageSmoothingEnabled = false;
  g.fillStyle = TEINTES.noir; g.fillRect(0, 0, W, H);
  const [ox, oy] = origine(k);
  const ecr = (x, y) => [ox + x / TS * k, oy + y / TS * k];
  // le plan, un voile pour que les pictogrammes passent devant, le bord de la ville
  g.drawImage(imageCarte, ox, oy, L * k, HT * k);
  g.fillStyle = 'rgba(2,2,3,.22)'; g.fillRect(ox, oy, L * k, HT * k);
  g.strokeStyle = 'rgba(235,232,225,.12)'; g.lineWidth = d; g.strokeRect(ox - d / 2, oy - d / 2, L * k + d, HT * k + d);
  if (MENACE.niveau > 0) zoneCote(g, ox, oy, k, d, Math.floor(t * 2) % 2 === 0);
  etiquettes(g, ox, oy, k, d);
  itineraire(g, ox, oy, k, Math.max(2 * d, Math.round(k * 0.45)));
  // agents à pied et drones (clignotent), compagnons
  const j = M.joueur, e = j.vehicule || j, allume = Math.floor(t * 4) % 2 === 0, s = Math.max(2, Math.round(2 * d));
  for (const p of M.persos) {
    if (p.mort || p.vehicule || p === j) continue;
    const cac = p.faction === 'cac40' && !p.retraite;
    if (!(cac && allume) && !p.compagnon) continue;
    const [x, y] = ecr(p.x, p.y);
    if (x < -10 || y < -10 || x > W + 10 || y > H + 10) continue;
    g.fillStyle = TEINTES.noir; g.fillRect(Math.round(x - s / 2) - d, Math.round(y - s / 2) - d, s + 2 * d, s + 2 * d);
    g.fillStyle = cac ? TEINTES.os : TEINTES.os2; g.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s);
  }
  // les pictogrammes : les plus importants d'abord ; une adresse qui en chevauche une autre attend qu'on zoome
  const n = tailleCarte(), taille = tailleIcone(n), marge = taille / 2 + 10 * d;
  const places = [];
  for (const it of elements(e.x, e.y, Infinity, false)) {
    let [x, y] = ecr(it.x, it.y), bord = false;
    if (x < marge || y < marge || x > W - marge || y > H - marge) {
      if (it.bord) { [x, y] = auBord(x, y, W, H, marge); bord = true; }
      else if (x < -taille || y < -taille || x > W + taille || y > H + taille) continue;
    }
    if (it.cull && places.some((p) => Math.abs(p.x - x) < taille * 0.85 && Math.abs(p.y - y) < taille * 0.85)) continue;
    // au plus loin, les adresses s'effacent un peu : les missions et les repères passent devant
    if (it.cull && vue.niveau === 0) it.alpha = 0.75;
    places.push({ it, x, y, bord });
  }
  for (let i = places.length - 1; i >= 0; i--) {
    const p = places[i];
    if (p.bord) pointe(g, p.x, p.y, W, H, n);
    dessinerElement(g, p.it, p.x, p.y, n, t, p.bord);
  }
  vue.places = places;
  // Mercure, et son onde
  let [mx, my] = ecr(e.x, e.y), mBord = false;
  if (mx < marge || my < marge || mx > W - marge || my > H - marge) { [mx, my] = auBord(mx, my, W, H, marge); mBord = true; }
  const f = (t * 0.7) % 1;
  g.strokeStyle = 'rgba(235,232,225,' + (0.5 * (1 - f)).toFixed(2) + ')'; g.lineWidth = d;
  g.beginPath(); g.arc(mx, my, (7 + f * 16) * d, 0, Math.PI * 2); g.stroke();
  if (mBord) pointe(g, mx, my, W, H, n);
  fleche(g, mx, my, e.ang || 0, 7 * d);
  // le survol : un cadre autour du pictogramme, son nom en bas de l'écran (sinon, la rue sous le curseur)
  const sv = vue.souris && !(vue.glisse && vue.glisse.loin) ? toucher(vue.souris[0], vue.souris[1]) : null;
  if (sv) {
    const r = taille / 2 + 2 * d;
    g.strokeStyle = TEINTES.os; g.lineWidth = d;
    g.strokeRect(Math.round(sv.x - r) + d / 2, Math.round(sv.y - r) + d / 2, Math.round(2 * r) - d, Math.round(2 * r) - d);
  }
  let texte = '';
  if (sv) {
    texte = sv.it.nom + (sv.it.a ? rueDe(sv.it.a) : '');
    if (sv.it.cible && !sv.it.repere) texte += (/[.!?…]$/.test(texte) ? ' ' : '. ') + 'Clic : y aller.';
  }
  else if (vue.souris) {
    const [cx, cy] = versCase(vue.souris[0], vue.souris[1], k);
    const cle = Math.floor(cx) + ',' + Math.floor(cy);
    if (cle !== vue.caseSurvol) { vue.caseSurvol = cle; vue.texteSurvol = cx >= 0 && cy >= 0 && cx < L && cy < HT ? lieuSous(cx * TS, cy * TS) : ''; }
    texte = vue.texteSurvol;
  }
  if (el.carteInfo && el.carteInfo.textContent !== texte) el.carteInfo.textContent = texte;
  gc.classList.toggle('survol', !!sv);
}
// un point hors du cadre, ramené sur le bord dans sa direction
function auBord(x, y, W, H, m) {
  const cx = W / 2, cy = H / 2, dx = x - cx, dy = y - cy;
  const s = Math.min(1, (cx - m) / Math.max(1e-6, Math.abs(dx)), (cy - m) / Math.max(1e-6, Math.abs(dy)));
  return [cx + dx * s, cy + dy * s];
}
// la petite pointe qui dit « c'est par là » à côté d'un pictogramme collé au bord
function pointe(g, x, y, W, H, n) {
  const a = Math.atan2(y - H / 2, x - W / 2), r = tailleIcone(n) / 2 + n * 2.5, s = n * 2;
  g.save(); g.translate(x + Math.cos(a) * r, y + Math.sin(a) * r); g.rotate(a);
  g.beginPath(); g.moveTo(s, 0); g.lineTo(-s * 0.7, -s); g.lineTo(-s * 0.7, s); g.closePath();
  g.strokeStyle = TEINTES.noir; g.lineWidth = n; g.stroke();
  g.fillStyle = TEINTES.os; g.fill();
  g.restore();
}
// le pictogramme sous le curseur (le plus important d'abord)
function toucher(sx, sy) {
  const r = tailleIcone(tailleCarte()) * 0.6;
  let mieux = null, md = Infinity;
  for (const p of vue.places) {
    const dd = Math.hypot(p.x - sx, p.y - sy);
    if (dd < r * 0.6) return p;
    if (dd < r && dd < md) { md = dd; mieux = p; }
  }
  return mieux;
}
// la rue d'une adresse : on regarde sur le trottoir, devant la porte
function rueDe(a) {
  if (a.rue == null) {
    a.rue = '';
    cherche: for (const p of a.portes) for (const [dx, dy] of [[0, 2], [0, -2], [2, 0], [-2, 0]]) {
      const x = p.x + dx * TS, y = p.y + dy * TS;
      if (batimentEn(x, y)) continue;
      const n = nomRue(x, y);
      if (n) { a.rue = n; break cherche; }
    }
  }
  return a.rue ? ', ' + a.rue : '';
}
// ce qu'il y a sous le curseur quand ce n'est pas un pictogramme ; une adresse pas encore vue garde son secret
function lieuSous(x, y) {
  const b = batimentEn(x, y);
  if (b) {
    if (b.secret) return '';
    const a = adresseDe.get(b);
    if (a && !estConnue(a)) return '';
  }
  return nomRue(x, y);
}
// les noms : l'eau en italique, les quartiers en capitales espacées, les rues quand on est assez près
function etiquettes(g, ox, oy, k, d) {
  const css = k / d, W = gc.width, H = gc.height;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.strokeStyle = 'rgba(2,2,3,.85)'; g.lineWidth = 3 * d;
  const ecrireNom = (s, x, y, coul, vertical) => {
    if (x < -300 * d || y < -60 * d || x > W + 300 * d || y > H + 60 * d) return;
    g.fillStyle = coul;
    if (vertical) { g.save(); g.translate(x, y); g.rotate(-Math.PI / 2); g.strokeText(s, 0, 0); g.fillText(s, 0, 0); g.restore(); }
    else { g.strokeText(s, x, y); g.fillText(s, x, y); }
  };
  g.font = 'italic 400 ' + Math.round(14 * d) + 'px Note, Georgia, serif';
  for (const [s, x, y] of EAUX) ecrireNom(s, ox + (x + OX) * k, oy + (y + OY) * k, 'rgba(184,181,174,.55)');
  if (css >= 4) {
    g.font = '400 ' + Math.round(9.5 * d) + 'px Plex, monospace';
    for (const r of rues) {
      if (!r.grand && css < 6) continue;
      const x = ox + r.x * k, y = oy + r.y * k;
      if (x < -r.long * k || y < -r.long * k || x > W + r.long * k || y > H + r.long * k) continue;
      if (g.measureText(r.nom).width + 24 * d > r.long * k) continue;
      ecrireNom(r.nom, x, y, 'rgba(235,232,225,.6)', r.vert);
    }
  }
  if (css >= 3) {
    g.font = '400 ' + Math.round(10 * d) + 'px Plex, monospace';
    for (const [s, x, y] of LIEUX_NOMMES) ecrireNom(s, ox + (x + OX) * k, oy + (y + OY) * k, 'rgba(214,210,200,.62)');
  }
  g.font = '500 ' + Math.round(11 * d) + 'px Plex, monospace';
  const espace = 'letterSpacing' in g;
  if (espace) g.letterSpacing = Math.round(3 * d) + 'px';
  for (const [s, x, y] of QUARTIERS) ecrireNom(s.toUpperCase(), ox + (x + OX) * k, oy + (y + OY) * k, 'rgba(214,210,200,.5)');
  if (espace) g.letterSpacing = '0px';
}

// la légende : les pictogrammes rendus en petites toiles, rangés par familles
const LEGENDE = [
  ['Toi', [['mercure', 'os', 'Mercure'], ['voiture', 'vert', 'Ta voiture'], ['voitureVide', 'gris', 'Dernière voiture conduite'], ['domicile', 'vert', 'Chez toi'], ['foyer', 'os', 'Chez Ivanka'], ['repere', 'os', 'Ton repère']]],
  ['À faire', [['plaque', 'vert', 'Mission', 'A'], ['plaqueCreuse', 'vert', 'Rendez-vous', 'I'], ['contrat', 'vert', 'Contrat'], ['objectif', 'vert', 'Objectif en cours'], ['perso', 'os', 'Quelqu\'un à voir'], ['evenement', 'os', 'Ça se passe maintenant']]],
  ['Danger', [['danger', 'os', 'Voiture du CAC 40'], ['barrage', 'os', 'Barrage'], ['zone', '', 'La Cote, sous alerte']]],
  ['Adresses', Object.values(CATEGORIES).map((c) => [c.icone, c.teinte || 'os2', c.nom])]
];
// les lignes de la légende qui attendent un déblocage
const LEGENDE_VERROUS = { foyer: 'ivanka', boite: 'boite', jeux: 'salleJeux', vetements: 'friperie' };
let legendeFaite = '';
function remplirLegende() {
  const corps = el.carteLegendeCorps;
  if (!corps) return;
  const cle = Object.values(LEGENDE_VERROUS).map((k) => (debloque(k) ? 1 : 0)).join('');
  if (cle === legendeFaite) return;
  legendeFaite = cle;
  corps.textContent = '';
  for (const [titre, lignes] of LEGENDE) {
    const h = document.createElement('h3'); h.textContent = titre;
    const ul = document.createElement('ul');
    for (const [icone, teinte, nom, lettre] of lignes) {
      if (LEGENDE_VERROUS[icone] && !debloque(LEGENDE_VERROUS[icone])) continue;
      const li = document.createElement('li');
      li.append(icone === 'zone' ? toileZone() : toileIcone(icone, { teinte, lettre }, 2), document.createTextNode(nom));
      ul.append(li);
    }
    corps.append(h, ul);
  }
}
function toileZone() {
  const c = document.createElement('canvas'); c.width = c.height = 22;
  const g = c.getContext('2d');
  g.fillStyle = TEINTES.noir; g.fillRect(2, 2, 18, 18);
  g.fillStyle = hachures(g, 5); g.fillRect(2, 2, 18, 18);
  g.setLineDash([2, 2]); g.strokeStyle = 'rgba(235,232,225,.6)'; g.lineWidth = 1; g.strokeRect(2.5, 2.5, 17, 17);
  return c;
}

// clic sur la grande carte : on pose un repère (sur le pictogramme visé, ou sur la case), clic droit : on l'efface
export function cliquerCarte(toile, ev, droit) {
  if (toile) gc = toile;
  if (!gc) return;
  if (droit) { M.gps = null; M.gpsChemin = null; vue.sale = true; peindre(); return; }
  if (vue.aGlisse) { vue.aGlisse = false; return; }
  const [sx, sy] = versToile(ev);
  const p = toucher(sx, sy);
  if (p && p.it.repere) { M.gps = null; M.gpsChemin = null; vue.sale = true; peindre(); return; }
  let cible = p && p.it.cible;
  if (!cible) {
    const [cx, cy] = versCase(sx, sy);
    const tx = Math.max(0, Math.min(L - 1, Math.floor(cx))), ty = Math.max(0, Math.min(HT - 1, Math.floor(cy)));
    cible = { x: (tx + 0.5) * TS, y: (ty + 0.5) * TS };
  }
  M.gps = { x: cible.x, y: cible.y };
  M.gpsChemin = null; M.tGps = 0;
  vue.sale = true;
  peindre();
}

/* ---------- GPS : le plus court chemin par les rues (ou à pied) ---------- */
let filePs = null, parents = null;
export function majGps(dt) {
  const j = M.joueur;
  if (!j) return;
  const e = j.vehicule || j;
  const cible = M.gps || (M.marqueurs && M.marqueurs[0]) || M.filCible || null;
  if (M.gps && Math.hypot(M.gps.x - e.x, M.gps.y - e.y) < 40) { M.gps = null; M.gpsChemin = null; notifier('Arrivé', 'Le repère est retiré.', { duree: 1500 }); return; }
  if (!cible) { M.gpsChemin = null; return; }
  M.tGps = (M.tGps || 0) - dt;
  if (M.tGps > 0) return;
  M.tGps = 1.1;
  M.gpsChemin = chemin(Math.floor(e.x / TS), Math.floor(e.y / TS), Math.floor(cible.x / TS), Math.floor(cible.y / TS), !!j.vehicule);
}
function chemin(x0, y0, x1, y1, voiture) {
  const N = L * HT;
  if (!filePs) { filePs = new Int32Array(N); parents = new Int32Array(N); }
  parents.fill(-1);
  const ok = (t) => voiture ? t === T.ROUTE || t === T.PORTE || t === T.PARKING || t === T.PAVES : t !== T.VIDE && t !== T.EAU && t !== T.MUR && t !== T.BATI;
  const depart = y0 * L + x0;
  let a = 0, b = 0;
  parents[depart] = depart; filePs[b++] = depart;
  // la cible peut être dans un bâtiment ou sur un trottoir : on s'arrête dès qu'on passe à côté
  let fin = -1;
  while (a < b) {
    const k = filePs[a++], x = k % L, y = (k / L) | 0;
    if (Math.abs(x - x1) <= 2 && Math.abs(y - y1) <= 2) { fin = k; break; }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= L || ny >= HT) continue;
      const kk = ny * L + nx;
      if (parents[kk] !== -1) continue;
      const t = sol[kk];
      if (!ok(t) && !(Math.abs(nx - x1) <= 2 && Math.abs(ny - y1) <= 2 && t !== T.BATI && t !== T.EAU)) continue;
      parents[kk] = k; filePs[b++] = kk;
    }
  }
  if (fin < 0) return voiture ? chemin(x0, y0, x1, y1, false) : null;
  const pts = [];
  for (let k = fin, n = 0; k !== depart && n < 5000; k = parents[k], n++) if (n % 2 === 0) pts.push([k % L, (k / L) | 0]);
  pts.push([x0, y0]);
  return pts.reverse();
}
export { nomTouche };
