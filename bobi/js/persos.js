/* Les personnages : apparence vue du dessus, déplacement à pied, collisions, dessin. */
import { TS } from './carte.js';
import { sortirDesMurs } from './vehicules.js';
import { H } from './util.js';

const PEAUX = ['#c9c1b3', '#a89f91', '#8a8175', '#6b6157', '#4f473f', '#d8d1c4'];
const HABITS = ['#17181b', '#222327', '#2f3035', '#45474c', '#5c5e63', '#74767b', '#8d8b84', '#b8b5ae'];
const CHEVEUX = ['#0d0e10', '#2b2a28', '#5c5850', '#9a958a', '#d8d1c4'];

// silhouettes : corps, tête, cheveux, détails
export const LOOKS = {
  mercure: { corps: '#121316', bas: '#0d0e10', chaussures: '#d8d1c4', bras: '#16171a', tete: '#0b0b0d', yeux: '#ebe8e1', accent: '#3dff6b', chapeau: 'capuche', taille: 1.08 },
  architecte: { corps: '#3a3c40', bas: '#1f2024', chaussures: '#0d0e10', bras: '#34363a', tete: '#c9c1b3', cheveux: '#2b2a28', chapeau: 'casquette', couleurChapeau: '#0f1012', visiere: '#ebe8e1', cigarette: 1, taille: 1 },
  ivanka: { corps: '#b8b5ae', bas: '#17181b', chaussures: '#2b2d31', bras: '#a5a29b', tete: '#d8d1c4', cheveux: '#e9e3d4', coupe: 'long', accent: '#3dff6b', manteau: 1, couleurManteau: '#b8b5ae', taille: 0.97 },
  courtier: { corps: '#45474c', bas: '#2b2d31', chaussures: '#0d0e10', bras: '#3c3e42', tete: '#a89f91', cheveux: '#2b2a28', coupe: 'court', cravate: '#3dff6b', col: '#d6d2c8', taille: 1 },
  comptable: { corps: '#5c5e63', bas: '#2f3035', chaussures: '#17181b', bras: '#54565b', tete: '#c9c1b3', cheveux: '#9a958a', coupe: 'rase', lunettes: 1, taille: 0.95 },
  fantome: { corps: '#0d0e10', bas: '#0d0e10', chaussures: '#17181b', bras: '#0d0e10', tete: '#ebe8e1', chapeau: 'capuche', masque: 1, manteau: 1, couleurManteau: '#08090a', taille: 1 },
  president: { corps: '#d6d2c8', bas: '#c9c5bb', chaussures: '#0d0e10', bras: '#c9c5bb', tete: '#c9c1b3', cheveux: '#9a958a', coupe: 'court', cravate: '#0f1012', col: '#ffffff', taille: 1.05 },
  liquidateur: { corps: '#0b0c0e', bas: '#0b0c0e', chaussures: '#000', bras: '#101113', tete: '#d8d1c4', coupe: 'chauve', oeil: '#3dff6b', manteau: 1, couleurManteau: '#060607', taille: 1.35 },
  agent: { corps: '#0d0e10', bas: '#0d0e10', chaussures: '#000', bras: '#111215', tete: '#a89f91', cheveux: '#0d0e10', coupe: 'rase', lunettesNoires: 1, col: '#ebe8e1', cravate: '#0d0e10', oreillette: 1, taille: 1 },
  lourd: { corps: '#2b2d31', bas: '#1f2024', chaussures: '#0d0e10', bras: '#1f2024', tete: '#2b2d31', chapeau: 'casque', visiereVerte: 1, gilet: '#45474c', taille: 1.2 },
  traitre: { corps: '#5c5e63', bas: '#2b2d31', chaussures: '#0d0e10', bras: '#45474c', tete: '#8a8175', cheveux: '#0d0e10', coupe: 'court', accent: '#3dff6b', taille: 1 }
};
const MANTEAUX = ['#17181b', '#222327', '#2f3035', '#45474c', '#5c5e63', '#3a3632', '#4a453e', '#6b6862', '#8d8b84', '#b8b5ae'];
const PANTALONS = ['#0d0e10', '#17181b', '#222327', '#2b2d31', '#2a3038', '#3a3632'];
const PARAPLUIES = ['#0d0e10', '#0d0e10', '#2b2d31', '#45474c', '#5c5e63', '#b8b5ae', '#d6d2c8', '#1c7a36'];
export function lookCivil(type) {
  const r = H, pick = (l) => l[Math.floor(r() * l.length)];
  const L = {
    corps: pick(MANTEAUX), bas: pick(PANTALONS), chaussures: pick(['#0d0e10', '#17181b', '#d8d1c4', '#5c5e63']), tete: pick(PEAUX), cheveux: pick(CHEVEUX),
    coupe: pick(['court', 'court', 'long', 'rase', 'boucles', 'chignon', 'chauve']), taille: 0.92 + r() * 0.18
  };
  L.bras = L.corps;
  if (r() < 0.28) L.chapeau = pick(['bonnet', 'casquette', 'capuche']);
  if (r() < 0.25) L.sac = pick(['dos', 'bandouliere']);
  if (r() < 0.16) L.telephone = 1;
  if (r() < 0.1) L.cigarette = 1;
  if (r() < 0.35) { L.manteau = 1; L.couleurManteau = L.corps; }
  if (r() < 0.45) L.parapluie = pick(PARAPLUIES);
  if (type === 'tapin') Object.assign(L, { corps: r() < 0.5 ? '#d6d2c8' : '#17181b', bas: '#0d0e10', accent: '#3dff6b', coupe: r() < 0.7 ? 'long' : 'chignon', talons: 1, manteau: r() < 0.6 ? 1 : 0, couleurManteau: pick(['#0d0e10', '#2b2d31', '#b8b5ae']), chapeau: null, taille: 0.95, parapluie: r() < 0.3 ? '#0d0e10' : null, cigarette: r() < 0.4 ? 1 : 0, telephone: r() < 0.3 ? 1 : 0 });
  if (type === 'crack') Object.assign(L, { corps: pick(['#3a3936', '#4a4842', '#2f2d2a']), bas: '#2b2a28', vouté: 1, sale: 1, chapeau: r() < 0.5 ? 'capuche' : null, parapluie: null, sac: r() < 0.3 ? 'bandouliere' : null, telephone: 0, taille: 0.9 });
  if (type === 'clodo') Object.assign(L, { corps: '#4a4842', bas: '#3a3936', sale: 1, couverture: 1, chapeau: 'bonnet', parapluie: null, sac: 'dos' });
  if (type === 'fetard') Object.assign(L, { accent: r() < 0.5 ? '#3dff6b' : null, parapluie: null, bouteille: r() < 0.4 ? 1 : 0, cigarette: r() < 0.3 ? 1 : 0 });
  if (type === 'costard') Object.assign(L, { corps: '#17181b', bas: '#17181b', bras: '#17181b', col: '#ebe8e1', cravate: pick(['#45474c', '#1c7a36', '#0d0e10']), coupe: pick(['court', 'rase', 'chauve']), chapeau: null, parapluie: r() < 0.65 ? '#0d0e10' : null, sac: r() < 0.4 ? 'mallette' : null, telephone: r() < 0.4 ? 1 : 0, manteau: r() < 0.5 ? 1 : 0, couleurManteau: '#0d0e10' });
  if (type === 'jeune') Object.assign(L, { corps: pick(['#17181b', '#2b2d31', '#0d0e10']), bas: '#17181b', bras: null, survet: pick(['#ebe8e1', '#3dff6b', '#74767b']), chapeau: pick(['casquette', 'capuche', 'capuche', null]), couleurChapeau: '#0d0e10', parapluie: null, manteau: 0, chaussures: '#ebe8e1' });
  if (type === 'commercant') Object.assign(L, { tablier: pick(['#d6d2c8', '#9a9890', '#2b2d31']), parapluie: null, manteau: 0, chapeau: null, sac: null });
  if (type === 'livreur') Object.assign(L, { corps: '#17181b', bas: '#0d0e10', sac: 'cube', couleurSac: pick(['#3dff6b', '#d6d2c8', '#1c7a36']), chapeau: 'casque', parapluie: null, manteau: 0 });
  L.bras = L.bras || L.corps;
  return L;
}

let prochainId = 1;
export function creerPerso(o) {
  return {
    id: prochainId++, x: 0, y: 0, ang: 0, vx: 0, vy: 0, r: 4.6, pv: 100, pvMax: 100, faction: 'civil', type: 'passant',
    look: LOOKS.agent, anim: 0, mort: false, vehicule: null, arme: null, armes: {}, recul: 0, rechargement: 0, cadence: 0,
    ia: null, nom: '', vitesse: 52, panique: 0, invisible: false, ...o
  };
}

// marche avec collisions contre les murs et les obstacles
export function deplacer(p, dx, dy, dt, obstacles) {
  p.x += dx * dt; p.y += dy * dt;
  for (let k = 0; k < 2; k++) {
    const q = sortirDesMurs(p.x, p.y, p.r);
    if (q) { p.x += q[0]; p.y += q[1]; }
  }
  if (obstacles) for (const o of obstacles(p.x, p.y)) {
    const ex = p.x - o.x, ey = p.y - o.y, d = Math.hypot(ex, ey), rr = p.r + o.r;
    if (d < rr && d > 0.001) { p.x += (ex / d) * (rr - d); p.y += (ey / d) * (rr - d); }
  }
  const v = Math.hypot(dx, dy);
  p.anim += v * dt * 0.22;
  p.bouge = v > 5;
}

/* ---------- Dessin ----------
   Vu du dessus, face vers +x. Une ombre, les jambes qui marchent, le manteau, le sac,
   le torse avec son contour, les bras qui balancent, la tête et ce qu'il y a dessus.
   Sous la pluie, beaucoup ouvrent un parapluie : on ne voit plus qu'un rond qui avance. */
const OUTLINE = '#050506';
function ell(g, x, y, rx, ry, c) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); }
function rond(g, x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
export function dessinerPerso(g, e, p, t, pluie = 0) {
  if (p.vehicule || p.invisible) return;
  const L = p.look, k = (L.taille || 1) * 1.22;
  g.save();
  g.translate(Math.round(p.x), Math.round(p.y));
  if (p.mort) { dessinerMort(g, p, k); g.restore(); return; }
  if (p.allonge || p.aTerre) { dessinerAllonge(g, p, k); g.restore(); if (p.aTerre && Math.floor(t * 3) % 2) { e.fillStyle = '#3dff6b'; e.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 9, 2, 2); } return; }
  g.rotate(p.ang + (L.vouté ? Math.sin(t * 1.3 + p.id) * 0.22 : 0));
  g.scale(k, k);
  // à genoux : plus bas, tassé, et un repère qui palpite au-dessus de lui
  if (p.agenou) { g.scale(0.8, 0.8); if (Math.floor(t * 2.5) % 2) { e.fillStyle = '#ebe8e1'; e.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 10, 2, 2); } }
  const pas = p.bouge ? Math.sin(p.anim * 2.4) : 0;
  const respire = Math.sin(t * 2 + p.id) * 0.12;
  // ombre
  ell(g, 1, 1.4, 4.6, 3.9, 'rgba(0,0,0,.42)');
  // jambes et chaussures
  for (const cote of [-1, 1]) {
    const av = pas * 2.6 * cote;
    g.fillStyle = L.bas || '#0d0e10'; g.fillRect(-1.2 + av, cote * 1.6 - 0.9, 3, 1.8);
    g.fillStyle = L.chaussures || '#0d0e10'; g.fillRect(1.6 + av, cote * 1.6 - 0.8, 1.3, 1.6);
    if (L.talons) { g.fillStyle = '#3dff6b'; g.fillRect(1.9 + av, cote * 1.6 - 0.3, 0.6, 0.6); }
  }
  // le manteau long qui flotte derrière
  if (L.manteau) { ell(g, -1.6, 0, 4.2, 4.4 + respire, OUTLINE); ell(g, -1.4, 0, 3.8, 4.0 + respire, L.couleurManteau || L.corps); }
  // le sac
  if (L.sac === 'dos') { g.fillStyle = OUTLINE; g.fillRect(-4.4, -2.2, 2.6, 4.4); g.fillStyle = '#3a3936'; g.fillRect(-4.1, -1.9, 2.1, 3.8); }
  if (L.sac === 'cube') { g.fillStyle = OUTLINE; g.fillRect(-6, -3.4, 5, 6.8); g.fillStyle = L.couleurSac || '#3dff6b'; g.fillRect(-5.6, -3, 4.3, 6); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(-5.6, 0, 4.3, 0.6); }
  // le torse, cerné
  ell(g, 0, 0, 2.9, 4.6 + respire, OUTLINE);
  ell(g, 0, 0, 2.45, 4.15 + respire, L.corps);
  if (L.survet) { g.fillStyle = L.survet; g.fillRect(-2, -4, 0.7, 8); g.fillRect(-2, 3.3, 3, 0.6); g.fillRect(-2, -3.9, 3, 0.6); }
  if (L.tablier) { g.fillStyle = L.tablier; g.fillRect(0.6, -2.6, 1.7, 5.2); }
  if (L.gilet) { g.fillStyle = L.gilet; g.fillRect(-1.6, -2.7, 3.2, 5.4); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(-0.2, -2.7, 0.4, 5.4); }
  if (L.col) { g.fillStyle = L.col; g.beginPath(); g.moveTo(0.4, -1.2); g.lineTo(2.2, 0); g.lineTo(0.4, 1.2); g.fill(); }
  if (L.cravate) { g.fillStyle = L.cravate; g.fillRect(1.2, -0.35, 1.3, 0.7); }
  if (L.accent && !L.talons) { g.fillStyle = L.accent; g.fillRect(-2.1, -0.45, 4.2, 0.9); }
  if (L.talons && L.accent) { g.fillStyle = L.accent; g.fillRect(-0.3, -3.6, 0.6, 7.2); }
  if (L.sale) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(-1.5, 1, 1, 1); g.fillRect(0.6, -2.2, 1, 0.8); }
  if (L.sac === 'bandouliere' || L.sac === 'mallette') { g.strokeStyle = '#2b2622'; g.lineWidth = 0.5; g.beginPath(); g.moveTo(-2, -3); g.lineTo(2, 3); g.stroke(); }
  // les bras
  const arme = p.arme;
  const peau = L.tete && !L.chapeau || L.chapeau !== 'casque' ? (L.mains || L.tete) : L.tete;
  if (arme && arme !== 'poing') {
    const lg = { dissuasif: 5, liquidite: 6.5, pompe: 8.5, opa: 10, brouilleur: 4 }[arme] || 5;
    const recul = (p.recul || 0) * 2;
    g.fillStyle = OUTLINE; g.fillRect(0, -3.2, 4.4 - recul, 2.2); g.fillRect(0, 1, 4.6 - recul, 2.2);
    g.fillStyle = L.bras; g.fillRect(0.2, -2.9, 4 - recul, 1.6); g.fillRect(0.2, 1.3, 4.2 - recul, 1.6);
    rond(g, 4.2 - recul, -0.2, 0.9, peau || '#a89f91');
    g.fillStyle = '#17181b'; g.fillRect(3.6 - recul, -0.8, lg, 1.6);
    g.fillStyle = '#5c5e63'; g.fillRect(3.6 - recul, -0.8, lg, 0.5);
    if (arme === 'opa') { g.fillStyle = '#2b2d31'; g.fillRect(-2 - recul, -1.2, lg, 2.4); }
  } else {
    const bal = p.bouge ? pas * 1.8 : 0, coup = p.coup > 0 ? 3 : 0;
    for (const cote of [-1, 1]) {
      const avance = cote === 1 ? bal + coup : -bal;
      g.fillStyle = OUTLINE; g.fillRect(-1.3 + avance, cote * 4.1 - 1.1, 3.4, 2.2);
      g.fillStyle = L.bras; g.fillRect(-1.1 + avance, cote * 4.1 - 0.8, 3, 1.6);
      rond(g, 2.1 + avance, cote * 4.1, 0.85, peau || '#a89f91');
    }
    if (L.telephone && !p.bouge) { g.fillStyle = '#17181b'; g.fillRect(2.6, -0.6, 1.2, 1.4); }
    if (L.bouteille) { g.fillStyle = '#1c7a36'; g.fillRect(2.6, 3.2, 2, 0.9); }
  }
  // la tête
  rond(g, 0.3, 0, 2.55, OUTLINE);
  rond(g, 0.3, 0, 2.15, L.tete || '#a89f91');
  const ch = L.chapeau;
  if (!ch && L.coupe !== 'chauve') {
    g.fillStyle = L.cheveux || '#2b2a28';
    if (L.coupe === 'long') { ell(g, -1.4, 0, 2.6, 2.5, L.cheveux); g.fillRect(-3.4, -1.6, 1.6, 3.2); }
    else if (L.coupe === 'chignon') { g.beginPath(); g.arc(-0.2, 0, 2.15, 1.6, 4.7); g.fill(); rond(g, -2.6, 0, 1, L.cheveux); }
    else if (L.coupe === 'boucles') { for (const [dx, dy] of [[-1.2, -1.2], [-1.6, 0.4], [-0.4, 1.6], [-0.3, -1.8], [0.6, 1.5]]) rond(g, dx, dy, 1, L.cheveux); }
    else if (L.coupe === 'rase') { g.globalAlpha = 0.6; g.beginPath(); g.arc(0.1, 0, 2.15, 1.4, 4.9); g.fill(); g.globalAlpha = 1; }
    else { g.beginPath(); g.arc(-0.2, 0, 2.2, 1.5, 4.8); g.fill(); }
  }
  if (ch === 'capuche') { g.fillStyle = OUTLINE; g.beginPath(); g.arc(-0.4, 0, 2.9, 1.25, 5.05); g.fill(); g.fillStyle = L.corps; g.beginPath(); g.arc(-0.4, 0, 2.6, 1.3, 5.0); g.fill(); }
  if (ch === 'casquette') { rond(g, 0, 0, 2.35, L.couleurChapeau || '#17181b'); g.fillStyle = L.visiere || (L.couleurChapeau || '#17181b'); g.fillRect(1.6, -1.3, 1.8, 2.6); }
  if (ch === 'bonnet') { rond(g, -0.2, 0, 2.3, L.couleurChapeau || '#2b2d31'); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(-1.4, -1.8, 0.6, 3.6); }
  if (ch === 'casque') { rond(g, 0, 0, 2.75, '#1a1b1e'); g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(-1, -2, 2, 0.6); }
  if (L.yeux) { g.fillStyle = L.yeux; g.fillRect(1.8, -1.2, 0.7, 0.7); g.fillRect(1.8, 0.5, 0.7, 0.7); }
  if (L.lunettes || L.lunettesNoires) { g.fillStyle = L.lunettesNoires ? '#050506' : '#9a958a'; g.fillRect(1.7, -1.4, 0.8, 2.8); }
  if (L.masque) { g.fillStyle = '#ebe8e1'; g.fillRect(1.1, -1.6, 1.4, 3.2); g.fillStyle = '#0d0e10'; g.fillRect(1.9, -1, 0.5, 0.5); g.fillRect(1.9, 0.5, 0.5, 0.5); }
  // le parapluie, par-dessus tout
  if (pluie > 0.25 && L.parapluie && !(arme && arme !== 'poing') && p.ia && p.ia.mode !== 'fuit') {
    rond(g, 1, 0, 7.4, 'rgba(0,0,0,.25)');
    rond(g, 0.6, -0.4, 7, L.parapluie);
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 0.4;
    for (let a = 0; a < 8; a++) { g.beginPath(); g.moveTo(0.6, -0.4); g.lineTo(0.6 + Math.cos(a * 0.785) * 7, -0.4 + Math.sin(a * 0.785) * 7); g.stroke(); }
    rond(g, -1.4, -2.2, 2.2, 'rgba(255,255,255,.12)');
    rond(g, 0.6, -0.4, 0.6, '#9a9890');
  }
  g.restore();
  // ce qui brille : l'œil du Liquidateur, cigarettes, téléphones, visières
  e.save(); e.translate(Math.round(p.x), Math.round(p.y)); e.rotate(p.ang); e.scale(k, k);
  if (L.oeil) { e.fillStyle = '#3dff6b'; e.fillRect(1.8, -1.4, 1, 1); }
  if (L.cigarette && (t * 0.7 + p.id) % 3 < 1.6) { e.fillStyle = '#ffdca0'; e.fillRect(3.2, 1, 0.9, 0.9); }
  if (L.telephone && !p.bouge && !(pluie > 0.25 && L.parapluie)) { e.fillStyle = 'rgba(190,210,235,.85)'; e.fillRect(2.7, -0.5, 1, 1.2); }
  if (L.visiereVerte) { e.fillStyle = 'rgba(61,255,107,.8)'; e.fillRect(1.8, -1.6, 0.9, 3.2); }
  if (L.oreillette) { e.fillStyle = 'rgba(61,255,107,.7)'; e.fillRect(-0.4, 2, 0.6, 0.6); }
  if (p.type === 'mercure') { e.fillStyle = 'rgba(61,255,107,.8)'; e.fillRect(-2.1, -0.45, 4.2, 0.9); e.fillStyle = 'rgba(235,232,225,.7)'; e.fillRect(1.8, -1.2, 0.7, 0.7); e.fillRect(1.8, 0.5, 0.7, 0.7); }
  e.restore();
}
function dessinerAllonge(g, p, k) {
  g.rotate(p.ang); g.scale(k, k);
  const L = p.look;
  if (L.couverture) { g.fillStyle = '#05050699'; g.fillRect(-7, -4, 14, 8); g.fillStyle = '#5a564c'; g.fillRect(-6.5, -3.4, 10, 6.8); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(-4, -3.4, 1, 6.8); }
  else { g.fillStyle = OUTLINE; g.fillRect(-5.5, -3, 11, 6); g.fillStyle = L.corps; g.fillRect(-5, -2.5, 10, 5); }
  rond(g, 5, 0, 2.4, OUTLINE); rond(g, 5, 0, 2, L.tete || '#a89f91');
  if (L.chapeau === 'bonnet') rond(g, 5.4, 0, 1.6, L.couleurChapeau || '#2b2d31');
}
function dessinerMort(g, p, k) {
  g.rotate(p.angMort || p.ang);
  g.scale(k, k);
  const L = p.look;
  ell(g, 0, 0, 3.2, 4.8, OUTLINE);
  ell(g, 0, 0, 2.8, 4.4, L.manteau ? L.couleurManteau : L.corps);
  g.fillStyle = L.bras || L.corps; g.fillRect(-2, -6.8, 3, 2); g.fillRect(1, 4.4, 3, 2);
  g.fillStyle = L.bas || '#0d0e10'; g.fillRect(-7, -2.4, 4.5, 1.8); g.fillRect(-7.4, 0.8, 4.5, 1.8);
  rond(g, 4.4, 0.5, 2.5, OUTLINE); rond(g, 4.4, 0.5, 2.1, L.tete || '#a89f91');
}
export { PEAUX };
