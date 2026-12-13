/* L'interface : solde, heure, indice de menace, mini-carte, vie, arme, vitesse, radio, objectif,
   messages confidentiels, bulles, invite d'action, grande carte. */
import { M, bus } from './monde.js';
import { L, HT, TS, T, sol, nomRue, lieux, batiments, OX, OY } from './carte.js';
import { MENACE, NIVEAUX } from './menace.js';
import { ETAT } from './etat.js';
import { ARMES } from './armes.js';
import { vitesse } from './vehicules.js';
import { ecran, versEcran } from './rendu.js';
import { ctrl } from './joueur.js';
import { nomTouche } from './entree.js';

const $ = (s) => document.getElementById(s);
const el = {};
let imageCarte = null;
const ref = { solde: null, vie: null, menace: -1, arme: '', mun: '', rue: '', objectif: null, heure: '' };

export function initHud() {
  for (const k of ['hSolde', 'hDette', 'hHeure', 'hJour', 'hMeteo', 'hMenace', 'hMenaceNom', 'hFuiteBarre', 'hObjectif', 'hMinuteur', 'hNotifs', 'hCarte', 'hRue', 'hVie', 'hBlindage', 'hVitesse', 'hRadio', 'hArme', 'hMun', 'hAction', 'bulles', 'hCentre', 'hImpact', 'hImpactDir']) el[k] = $(k);
  el.segments = [...document.querySelectorAll('.indice i')];
  el.carte = el.hCarte.getContext('2d');
  imageCarte = dessinerPlan();
}

// le plan de la ville, une case = un pixel
const COUL = { [T.ROUTE]: '#5a5b60', [T.TROTTOIR]: '#3a3b3f', [T.PAVES]: '#4a4844', [T.HERBE]: '#16241b', [T.EAU]: '#0a1513', [T.RAIL]: '#2c2b29', [T.SOL]: '#2a2b2f', [T.PARKING]: '#2a2b2f', [T.QUAI]: '#3c3b38', [T.MUR]: '#1a1b1e', [T.BATI]: '#101113', [T.PASSAGE]: '#101113', [T.SABLE]: '#3a3833', [T.PORTE]: '#2a2b2f', [T.VIDE]: '#000' };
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
  el.hRadio.hidden = !v || !M.radioNom;
  if (v && M.radioNom && el.hRadio.textContent !== M.radioNom) el.hRadio.textContent = M.radioNom;
  // rue
  const e = v || j;
  const rue = nomRue(e.x, e.y);
  if (rue && rue !== ref.rue) { ref.rue = rue; el.hRue.textContent = rue; el.hRue.style.opacity = 1; clearTimeout(ref.tRue); ref.tRue = setTimeout(() => { el.hRue.style.transition = 'opacity 1s'; el.hRue.style.opacity = 0; }, 3500); el.hRue.style.transition = 'none'; }
  // objectif
  const obj = M.objectif || '';
  if (ref.objectif !== obj) { ref.objectif = obj; el.hObjectif.textContent = obj; }
  if (M.minuteur != null) { el.hMinuteur.hidden = false; const s = Math.max(0, Math.ceil(M.minuteur)); el.hMinuteur.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  else el.hMinuteur.hidden = true;
  // invite d'action
  const c = ctrl.interaction;
  if (c && !v) { el.hAction.hidden = false; const t = '<b>E</b> ' + c.texte; if (el.hAction.innerHTML !== t) el.hAction.innerHTML = t; }
  else if (M.invite) { el.hAction.hidden = false; if (el.hAction.innerHTML !== M.invite) el.hAction.innerHTML = M.invite; }
  else el.hAction.hidden = true;
  miniCarte();
  bulles();
}

function miniCarte() {
  const g = el.carte, j = M.joueur, e = j.vehicule || j;
  const W = 148, k = 2;
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#000'; g.fillRect(0, 0, W, W);
  const cx = e.x / TS, cy = e.y / TS;
  g.drawImage(imageCarte, cx - W / k / 2, cy - W / k / 2, W / k, W / k, 0, 0, W, W);
  const pt = (x, y) => [(x / TS - cx) * k + W / 2, (y / TS - cy) * k + W / 2];
  // les forces du CAC 40 clignotent
  if (Math.floor(M.t * 4) % 2) for (const p of M.persos) {
    if (p.faction !== 'cac40' || p.mort) continue;
    const q = p.vehicule || p;
    const [x, y] = pt(q.x, q.y);
    g.fillStyle = '#ebe8e1'; g.fillRect(Math.round(x) - 1, Math.round(y) - 1, p.vehicule ? 3 : 2, p.vehicule ? 3 : 2);
  }
  for (const p of M.persos) if (p.compagnon && !p.mort) { const q = p.vehicule || p; const [x, y] = pt(q.x, q.y); g.fillStyle = '#b8b5ae'; g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2); }
  // missions disponibles et objectifs (au bord si hors champ)
  for (const mk of (M.reperes || []).concat(M.marqueurs || [])) {
    let [x, y] = pt(mk.x, mk.y);
    const dx = x - W / 2, dy = y - W / 2, d = Math.hypot(dx, dy);
    const bord = d > W / 2 - 6;
    if (bord) { x = W / 2 + dx / d * (W / 2 - 7); y = W / 2 + dy / d * (W / 2 - 7); }
    g.fillStyle = mk.couleur || '#3dff6b';
    if (mk.lettre && !bord) { g.fillRect(Math.round(x) - 3, Math.round(y) - 3, 7, 7); g.fillStyle = '#000'; g.font = '700 7px Plex, monospace'; g.fillText(mk.lettre, Math.round(x) - 2, Math.round(y) + 3); }
    else { g.beginPath(); g.arc(x, y, bord ? 3 : 3.5, 0, 7); g.fill(); }
  }
  // l'itinéraire jusqu'au repère, par les rues
  if (M.gpsChemin && M.gpsChemin.length > 1) {
    g.strokeStyle = 'rgba(235,232,225,.75)'; g.lineWidth = 2; g.beginPath();
    M.gpsChemin.forEach(([tx, ty], i) => { const x = (tx + 0.5 - cx) * k + W / 2, y = (ty + 0.5 - cy) * k + W / 2; if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    g.stroke();
  }
  if (M.gps) {
    let [x, y] = pt(M.gps.x, M.gps.y);
    const dx = x - W / 2, dy = y - W / 2, d = Math.hypot(dx, dy);
    if (d > W / 2 - 6) { x = W / 2 + dx / d * (W / 2 - 7); y = W / 2 + dy / d * (W / 2 - 7); }
    g.fillStyle = '#ebe8e1'; g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillRect(-3, -3, 6, 6); g.restore();
  }
  // le joueur : une flèche
  g.save(); g.translate(W / 2, W / 2); g.rotate(e.ang);
  g.fillStyle = '#ebe8e1'; g.beginPath(); g.moveTo(5, 0); g.lineTo(-4, -3.5); g.lineTo(-2, 0); g.lineTo(-4, 3.5); g.closePath(); g.fill();
  g.restore();
}

// les bulles de paroles, accrochées aux personnages
const bullesDom = new Map();
function bulles() {
  const vus = new Set();
  for (const b of M.bulles) {
    const p = b.p;
    if (!p || p.vehicule && p !== M.joueur) continue;
    const ent = p.vehicule || p;
    const [sx, sy] = versEcran(ent.x, ent.y);
    if (sx < -20 || sy < -20 || sx > ecran.w + 20 || sy > ecran.h + 20) continue;
    let d = bullesDom.get(b);
    if (!d) { d = document.createElement('p'); d.className = 'bulle' + (p === M.joueur ? ' mercure' : ''); d.textContent = b.texte; el.bulles.appendChild(d); bullesDom.set(b, d); }
    d.style.left = (sx * ecran.echelle) + 'px';
    d.style.top = ((sy - 10) * ecran.echelle) + 'px';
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

/* ---------- La grande carte ---------- */
export function dessinerGrandeCarte(toile) {
  const k = 4;
  toile.width = L * k; toile.height = HT * k;
  const g = toile.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(imageCarte, 0, 0, L * k, HT * k);
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 0, L * k, HT * k);
  g.font = '500 13px Plex, monospace'; g.textAlign = 'center';
  const noms = [['Vieux Tours', 70, 50], ['place Plumereau', 76, 69], ['Les Halles', 55, 94], ['rue Nationale', 128, 70], ['place Jean-Jaurès', 128, 118], ['Gare', 214, 136], ['Cathédrale', 174, 47], ['La Cote', 190, 172], ['Tour Indice', 229, 176], ['La Loire', 60, 18], ['Saint-Symphorien', 128, -22], ['Prébendes', 68, 162], ['Garage 15', 28, 46], ['Le Cher', 20, 206], ['cité Rabelais', 200, 226], ['Casse à Dédé', -39, 157], ['voies ferrées', 270, 148], ['Tours-Ouest', -28, 100]];
  for (let [n, x, y] of noms) {
    x += OX; y += OY; g.fillStyle = 'rgba(0,0,0,.7)'; g.fillText(n, x * k + 1, y * k + 1); g.fillStyle = '#b8b5ae'; g.fillText(n, x * k, y * k); }
  for (const mk of (M.reperes || []).concat(M.marqueurs || [])) {
    g.fillStyle = mk.couleur || '#3dff6b';
    g.beginPath(); g.arc(mk.x / TS * k, mk.y / TS * k, 7, 0, 7); g.fill();
    if (mk.lettre) { g.fillStyle = '#000'; g.font = '700 10px Plex, monospace'; g.fillText(mk.lettre, mk.x / TS * k, mk.y / TS * k + 4); g.font = '500 13px Plex, monospace'; }
  }
  if (M.gpsChemin && M.gpsChemin.length > 1) {
    g.strokeStyle = 'rgba(235,232,225,.8)'; g.lineWidth = 3; g.beginPath();
    M.gpsChemin.forEach(([tx, ty], i) => { if (i) g.lineTo((tx + 0.5) * k, (ty + 0.5) * k); else g.moveTo((tx + 0.5) * k, (ty + 0.5) * k); });
    g.stroke();
  }
  if (M.gps) { g.save(); g.translate(M.gps.x / TS * k, M.gps.y / TS * k); g.rotate(Math.PI / 4); g.fillStyle = '#ebe8e1'; g.fillRect(-7, -7, 14, 14); g.strokeStyle = '#000'; g.lineWidth = 2; g.strokeRect(-7, -7, 14, 14); g.restore(); }
  const j = M.joueur, e = j.vehicule || j;
  g.fillStyle = '#ebe8e1'; g.beginPath(); g.arc(e.x / TS * k, e.y / TS * k, 6, 0, 7); g.fill();
  g.strokeStyle = '#000'; g.lineWidth = 2; g.stroke();
}
// clic sur la grande carte : on pose (ou on retire) un repère
export function cliquerCarte(toile, ev, droit) {
  if (droit) { M.gps = null; M.gpsChemin = null; dessinerGrandeCarte(toile); return; }
  const r = toile.getBoundingClientRect();
  const tx = Math.floor((ev.clientX - r.left) / r.width * L), ty = Math.floor((ev.clientY - r.top) / r.height * HT);
  M.gps = { x: (tx + 0.5) * TS, y: (ty + 0.5) * TS };
  M.gpsChemin = null; M.tGps = 0;
  dessinerGrandeCarte(toile);
}

/* ---------- GPS : le plus court chemin par les rues (ou à pied) ---------- */
let filePs = null, parents = null;
export function majGps(dt) {
  const j = M.joueur;
  if (!j) return;
  const e = j.vehicule || j;
  const cible = M.gps || (M.marqueurs && M.marqueurs[0]) || null;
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
