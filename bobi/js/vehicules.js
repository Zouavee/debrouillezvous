/* Les véhicules : modèles, dessin en pixels, physique arcade.
   Avant = +x quand l'angle vaut 0. Inertie, adhérence latérale (le frein à main la casse : dérapage),
   collisions par trois cercles alignés, dégâts jusqu'à l'incendie puis l'explosion. */
import { TS, solideCase, tuile, T } from './carte.js';
import { clamp, approche, hasard, H } from './util.js';

const GRIS = ['#17181b', '#222327', '#2f3035', '#45474c', '#5c5e63', '#74767b', '#9a9890', '#b8b5ae', '#d6d2c8'];
export const MODELES = {
  comete: { nom: 'La Comète', L: 28, l: 14, vmax: 300, acc: 240, grip: 9, braq: 3.1, masse: 1.1, pv: 160, couleurs: ['#0f1012'], bande: '#ebe8e1', prix: 0, forme: 'coupe' },
  pigeon: { nom: 'Pigeon 1.2', L: 21, l: 12, vmax: 205, acc: 170, grip: 10, braq: 3.6, masse: 0.75, pv: 80, couleurs: GRIS, prix: 2500, forme: 'citadine' },
  notable: { nom: 'Notable', L: 27, l: 13, vmax: 245, acc: 180, grip: 8.5, braq: 2.8, masse: 1.1, pv: 120, couleurs: GRIS, prix: 9000, forme: 'berline' },
  depot: { nom: 'Dépôt de Bilan', L: 29, l: 13, vmax: 215, acc: 150, grip: 8, braq: 2.6, masse: 1.2, pv: 130, couleurs: GRIS, prix: 3500, forme: 'break' },
  taf: { nom: 'Fourgon Taf', L: 31, l: 15, vmax: 190, acc: 130, grip: 8, braq: 2.4, masse: 1.6, pv: 170, couleurs: ['#d6d2c8', '#b8b5ae', '#45474c'], prix: 7000, forme: 'fourgon' },
  taxi: { nom: 'Taxi Tours', L: 26, l: 13, vmax: 235, acc: 175, grip: 8.5, braq: 2.9, masse: 1.05, pv: 120, couleurs: ['#d6d2c8'], prix: 0, forme: 'berline', taxi: 1 },
  goldenboy: { nom: 'Golden Boy', L: 26, l: 13, vmax: 330, acc: 290, grip: 9.5, braq: 3.2, masse: 0.95, pv: 100, couleurs: ['#d6d2c8', '#0f1012', '#74767b'], prix: 48000, forme: 'coupe', bande: '#3dff6b' },
  croissance: { nom: 'Croissance', L: 30, l: 15, vmax: 240, acc: 190, grip: 8, braq: 2.5, masse: 1.5, pv: 180, couleurs: GRIS, prix: 32000, forme: 'suv' },
  benne: { nom: 'Tri Sélectif', L: 38, l: 16, vmax: 150, acc: 95, grip: 7, braq: 2.0, masse: 2.6, pv: 260, couleurs: ['#5c5e63'], prix: 0, forme: 'benne' },
  corbillard: { nom: 'Dernier Trajet', L: 33, l: 13, vmax: 220, acc: 150, grip: 8, braq: 2.5, masse: 1.3, pv: 140, couleurs: ['#0f1012'], prix: 15000, forme: 'break', liseret: '#b8b5ae' },
  steppe: { nom: 'La Steppe', L: 24, l: 13, vmax: 200, acc: 150, grip: 8.5, braq: 3, masse: 1.0, pv: 150, couleurs: ['#b8b5ae'], prix: 0, forme: 'berline', bande: '#3dff6b' },
  // les forces du CAC 40
  conformite: { nom: 'Conformité', L: 28, l: 13, vmax: 285, acc: 230, grip: 9.5, braq: 3.0, masse: 1.2, pv: 150, couleurs: ['#0b0c0e'], prix: 0, forme: 'berline', gyro: 1, cac: 1 },
  audit: { nom: 'Audit', L: 32, l: 15, vmax: 230, acc: 170, grip: 8.5, braq: 2.4, masse: 1.7, pv: 220, couleurs: ['#0b0c0e'], prix: 0, forme: 'fourgon', gyro: 1, cac: 1 },
  opa: { nom: 'OPA Hostile', L: 31, l: 16, vmax: 275, acc: 240, grip: 9, braq: 2.7, masse: 2.0, pv: 300, couleurs: ['#0b0c0e'], prix: 0, forme: 'suv', gyro: 1, cac: 1, blinde: 1 },
  blinde: { nom: 'Transfert de fonds', L: 34, l: 16, vmax: 200, acc: 120, grip: 8, braq: 2.2, masse: 2.4, pv: 420, couleurs: ['#45474c'], prix: 0, forme: 'fourgon', blinde: 1 },
  velo: { nom: 'Vélo de livraison', L: 14, l: 5, vmax: 150, acc: 130, grip: 11, braq: 4, masse: 0.3, pv: 25, couleurs: ['#45474c', '#74767b', '#17181b'], prix: 0, forme: 'velo', velo: 1 },
  limousine: { nom: 'Présidentielle', L: 42, l: 15, vmax: 250, acc: 170, grip: 8, braq: 2.1, masse: 2.2, pv: 400, couleurs: ['#d6d2c8'], prix: 0, forme: 'limousine', blinde: 1 }
};
// un cran moins vite, un cran plus lourd : on sent la masse, la route ne pardonne pas tout
for (const m of Object.values(MODELES)) { m.vmax = Math.round(m.vmax * 0.8); m.acc = Math.round(m.acc * 0.74); m.braq = +(m.braq * 0.9).toFixed(2); }

export const CIRCULATION = ['pigeon', 'pigeon', 'notable', 'notable', 'depot', 'taf', 'taxi', 'croissance', 'pigeon', 'notable', 'depot', 'benne', 'corbillard', 'goldenboy'];

/* ---------- Dessin ---------- */
export function spriteVoiture(mod, couleur, germe = 0) {
  if (mod.velo) { const c = document.createElement('canvas'); c.width = mod.L; c.height = mod.l; const g = c.getContext('2d'); g.fillStyle = '#0d0e10'; g.fillRect(0, 2, 4, 1); g.fillRect(mod.L - 4, 2, 4, 1); g.fillStyle = couleur; g.fillRect(3, 2, mod.L - 6, 1); g.fillRect(mod.L - 4, 0, 1, 5); return c; }
  const r = hasard(germe + 7);
  const L = mod.L, l = mod.l;
  const c = document.createElement('canvas'); c.width = L; c.height = l;
  const g = c.getContext('2d');
  const sombre = assombrir(couleur, 0.55), clair = assombrir(couleur, 1.35);
  const vitre = '#0a0b0d';
  // carrosserie
  g.fillStyle = sombre; arrondi(g, 0, 0, L, l, 3);
  g.fillStyle = couleur; arrondi(g, 1, 1, L - 2, l - 2, 2);
  const f = mod.forme;
  if (f === 'fourgon' || f === 'benne') {
    const cab = f === 'benne' ? 0.72 : 0.68;
    g.fillStyle = clair; g.fillRect(2, 2, Math.round(L * cab) - 3, l - 4);
    g.fillStyle = sombre; for (let x = 4; x < L * cab - 2; x += 4) g.fillRect(x, 2, 1, l - 4);
    g.fillStyle = vitre; g.fillRect(Math.round(L * cab) + 1, 2, 3, l - 4);
    g.fillStyle = 'rgba(235,232,225,.35)'; g.fillRect(Math.round(L * cab) + 1, 3, 1, 2);
    if (f === 'benne') { g.fillStyle = '#2b2d31'; g.fillRect(0, 2, 4, l - 4); g.fillStyle = '#3dff6b'; g.fillRect(6, Math.floor(l / 2), 10, 1); }
  } else {
    // pare-brise, toit, lunette arrière
    const av = f === 'coupe' ? 0.6 : f === 'citadine' ? 0.62 : 0.64, ar = f === 'break' || f === 'limousine' ? 0.12 : 0.22;
    g.fillStyle = vitre; g.fillRect(Math.round(L * av) - 1, 2, 4, l - 4);
    g.fillStyle = 'rgba(235,232,225,.4)'; g.fillRect(Math.round(L * av), 3, 1, 3);
    g.fillStyle = clair; g.fillRect(Math.round(L * ar) + 3, 3, Math.round(L * (av - ar)) - 4, l - 6);
    g.fillStyle = vitre; g.fillRect(Math.round(L * ar), 3, 3, l - 6);
    if (f === 'limousine') { g.fillStyle = vitre; g.fillRect(Math.round(L * 0.35), 3, 2, l - 6); }
    if (f === 'suv') { g.fillStyle = sombre; g.fillRect(Math.round(L * ar) + 5, 4, Math.round(L * (av - ar)) - 8, 1); g.fillRect(Math.round(L * ar) + 5, l - 5, Math.round(L * (av - ar)) - 8, 1); }
    // capot : une nervure
    g.fillStyle = sombre; g.fillRect(Math.round(L * av) + 4, Math.floor(l / 2), Math.round(L * (1 - av)) - 6, 1);
  }
  if (mod.bande) { g.fillStyle = mod.bande; g.fillRect(2, Math.floor(l / 2) - 1, L - 4, 1); g.fillRect(2, Math.floor(l / 2) + 1, L - 4, 1); }
  if (mod.liseret) { g.fillStyle = mod.liseret; g.fillRect(3, 1, L - 6, 1); g.fillRect(3, l - 2, L - 6, 1); }
  if (mod.taxi) { g.fillStyle = '#0f1012'; g.fillRect(Math.round(L * 0.42), Math.floor(l / 2) - 2, 4, 4); g.fillStyle = '#3dff6b'; g.fillRect(Math.round(L * 0.42) + 1, Math.floor(l / 2) - 1, 2, 2); }
  if (mod.gyro) { g.fillStyle = '#1c7a36'; g.fillRect(Math.round(L * 0.45), 2, 2, l - 4); }
  // phares, feux arrière, rétroviseurs
  g.fillStyle = '#ebe8e1'; g.fillRect(L - 2, 2, 2, 2); g.fillRect(L - 2, l - 4, 2, 2);
  g.fillStyle = '#6f6b64'; g.fillRect(0, 2, 1, 2); g.fillRect(0, l - 4, 1, 2);
  g.fillStyle = sombre; g.fillRect(Math.round(L * 0.66), 0, 2, 1); g.fillRect(Math.round(L * 0.66), l - 1, 2, 1);
  // un peu d'usure : la ville abîme tout
  g.fillStyle = 'rgba(0,0,0,.25)';
  for (let i = 0; i < 6; i++) if (r.si(0.6)) g.fillRect(r.ent(2, L - 3), r.ent(1, l - 2), 1, 1);
  return c;
}
function arrondi(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); g.fill(); }
export function assombrir(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => clamp(Math.round(v * k + (k > 1 ? 10 : 0)), 0, 255);
  return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map((v) => v.toString(16).padStart(2, '0')).join('');
}

/* ---------- Création ---------- */
let prochainId = 1;
export function creerVehicule(type, x, y, ang, o = {}) {
  const mod = MODELES[type];
  const couleur = o.couleur || mod.couleurs[Math.floor(H() * mod.couleurs.length)];
  const v = {
    id: prochainId++, type, mod, x, y, ang, vx: 0, vy: 0, w: 0, L: mod.L, l: mod.l,
    pv: mod.pv, pvMax: mod.pv, couleur, sprite: spriteVoiture(mod, couleur, prochainId * 31),
    conducteur: null, passagers: [], frein: false, glisse: 0, feu: 0, detruit: false, gyro: !!mod.gyro,
    cmd: { gaz: 0, dir: 0, frein: false }, chocs: 0, klaxon: 0, fige: 0, ...o
  };
  return v;
}

/* ---------- Physique ---------- */
function adherence(x, y) {
  const t = tuile(Math.floor(x / TS), Math.floor(y / TS));
  if (t === T.HERBE) return 0.72;
  if (t === T.SABLE) return 0.55;
  if (t === T.RAIL) return 0.8;
  if (t === T.PAVES) return 0.93;
  return 1;
}
export function vitesse(v) { return Math.hypot(v.vx, v.vy); }
export function avancee(v) { return v.vx * Math.cos(v.ang) + v.vy * Math.sin(v.ang); }

export function majPhysique(v, dt, obstacles) {
  if (v.detruit) { v.vx *= Math.exp(-3 * dt); v.vy *= Math.exp(-3 * dt); v.w *= Math.exp(-4 * dt); v.x += v.vx * dt; v.y += v.vy * dt; v.ang += v.w * dt; collisionsDecor(v, obstacles); return; }
  const m = v.mod, cmd = v.cmd;
  const c = Math.cos(v.ang), s = Math.sin(v.ang);
  let vf = v.vx * c + v.vy * s, vl = -v.vx * s + v.vy * c;
  const sol = adherence(v.x, v.y);
  const usure = v.pv < v.pvMax * 0.3 ? 0.8 : 1; // une voiture qui brûle ne monte plus dans les tours
  const vmax = m.vmax * sol * usure * (v.bride || 1); // bride : le réservoir vide, par exemple
  v.frein = false;
  if (cmd.gaz > 0) {
    if (vf < -8) { vf = approche(vf, 0, 300 * dt); v.frein = true; }
    else vf += m.acc * cmd.gaz * dt * Math.max(0, 1 - Math.max(0, vf) / vmax);
  } else if (cmd.gaz < 0) {
    if (vf > 8) { vf = approche(vf, 0, 300 * dt / Math.sqrt(Math.max(1, m.masse))); v.frein = true; }
    else vf -= m.acc * 0.55 * dt * Math.max(0, 1 + vf / (vmax * 0.33));
  } else vf = approche(vf, 0, (30 + Math.abs(vf) * 0.3) * dt);
  let grip = m.grip * sol;
  if (cmd.frein) { grip *= 0.3; vf = approche(vf, 0, 95 * dt); v.frein = true; }
  vl *= Math.exp(-grip * dt);
  v.glisse = Math.abs(vl);
  const rapide = Math.abs(vf);
  const tenue = clamp(rapide / 50, 0, 1) * (1 - 0.4 * clamp(rapide / m.vmax, 0, 1));
  const cible = cmd.dir * m.braq * tenue * (vf < -1 ? -1 : 1) * (cmd.frein ? 1.45 : 1);
  v.w = approche(v.w, cible, 8.5 * dt / Math.sqrt(m.masse));
  v.ang += v.w * dt;
  const c2 = Math.cos(v.ang), s2 = Math.sin(v.ang);
  v.vx = c2 * vf - s2 * vl; v.vy = s2 * vf + c2 * vl;
  v.x += v.vx * dt; v.y += v.vy * dt;
  return collisionsDecor(v, obstacles);
}

// les trois cercles qui tiennent lieu de carrosserie
export function cercles(v) {
  const c = Math.cos(v.ang), s = Math.sin(v.ang), d = v.L * 0.32, r = v.l / 2;
  return [[v.x - c * d, v.y - s * d, r], [v.x, v.y, r], [v.x + c * d, v.y + s * d, r]];
}

// pousse un cercle hors des murs : renvoie le déplacement et la normale moyenne
export function sortirDesMurs(x, y, r) {
  let px = 0, py = 0, n = 0;
  const tx0 = Math.floor((x - r) / TS), tx1 = Math.floor((x + r) / TS), ty0 = Math.floor((y - r) / TS), ty1 = Math.floor((y + r) / TS);
  for (let ty = ty0; ty <= ty1; ty++)
    for (let tx = tx0; tx <= tx1; tx++) {
      if (!solideCase(tx, ty)) continue;
      const qx = clamp(x + px, tx * TS, tx * TS + TS), qy = clamp(y + py, ty * TS, ty * TS + TS);
      let dx = x + px - qx, dy = y + py - qy;
      let d = Math.hypot(dx, dy);
      if (d >= r) continue;
      if (d < 0.001) {
        // centre dans le mur : on sort par le côté le plus proche
        const cx = x + px - (tx * TS + TS / 2), cy = y + py - (ty * TS + TS / 2);
        if (Math.abs(cx) > Math.abs(cy)) { dx = Math.sign(cx) || 1; dy = 0; } else { dx = 0; dy = Math.sign(cy) || 1; }
        d = 1; const pen = r + TS / 2 - Math.abs(Math.abs(cx) > Math.abs(cy) ? cx : cy);
        px += dx * pen; py += dy * pen; n++;
        continue;
      }
      const pen = r - d;
      px += (dx / d) * pen; py += (dy / d) * pen; n++;
    }
  return n ? [px, py] : null;
}

function collisionsDecor(v, obstacles) {
  let choc = 0, nx = 0, ny = 0, couple = 0;
  const cs = cercles(v);
  for (let i = 0; i < 3; i++) {
    const [x, y, r] = cs[i];
    let p = sortirDesMurs(x, y, r);
    if (!p && obstacles) {
      // poteaux, arbres, bornes
      for (const o of obstacles(x, y)) {
        const dx = x - o.x, dy = y - o.y, d = Math.hypot(dx, dy), rr = r + o.r;
        if (d < rr && d > 0.001) { p = [(dx / d) * (rr - d), (dy / d) * (rr - d)]; break; }
      }
    }
    if (!p) continue;
    v.x += p[0]; v.y += p[1];
    const l = Math.hypot(p[0], p[1]) || 1;
    nx += p[0] / l; ny += p[1] / l;
    couple += (i - 1);
  }
  const ln = Math.hypot(nx, ny);
  if (ln < 0.01) return 0;
  nx /= ln; ny /= ln;
  const vn = v.vx * nx + v.vy * ny;
  if (vn < 0) {
    choc = -vn;
    v.vx -= 1.3 * vn * nx; v.vy -= 1.3 * vn * ny;
    v.vx *= 0.82; v.vy *= 0.82;
    v.w += couple * choc * 0.012 * (H() < 0.5 ? 1 : -1);
    if (choc > 70) degats(v, (choc - 70) * 0.22);
  }
  v.chocs = Math.max(v.chocs, choc);
  return choc;
}

// après un choc entre voitures ou une explosion : personne ne reste dans un mur
export function degager(v) {
  for (let k = 0; k < 3; k++) {
    let bouge = false;
    for (const [x, y, r] of cercles(v)) {
      const p = sortirDesMurs(x, y, r);
      if (p) { v.x += p[0]; v.y += p[1]; bouge = true; }
    }
    if (!bouge) return;
  }
}
export function degats(v, n) {
  if (v.detruit || v.invulnerable) return;
  v.pv -= n * (v.mod.blinde ? 0.45 : 1);
  if (v.pv <= 0 && !v.feu) { v.pv = 0; v.feu = 4.5; }
}

// contact entre deux voitures : on sépare, on échange l'élan
export function chocVoitures(a, b) {
  let touche = false;
  for (const [x1, y1, r1] of cercles(a))
    for (const [x2, y2, r2] of cercles(b)) {
      const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy), rr = r1 + r2 - 1;
      if (d >= rr || d < 0.001) continue;
      touche = true;
      const nx = dx / d, ny = dy / d, pen = rr - d;
      const ma = a.mod.masse, mb = b.mod.masse, tot = ma + mb;
      a.x -= nx * pen * (mb / tot); a.y -= ny * pen * (mb / tot);
      b.x += nx * pen * (ma / tot); b.y += ny * pen * (ma / tot);
      const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rv < 0) {
        const j = -(1.35) * rv / (1 / ma + 1 / mb);
        a.vx -= (j / ma) * nx; a.vy -= (j / ma) * ny;
        b.vx += (j / mb) * nx; b.vy += (j / mb) * ny;
        const force = -rv;
        a.w += (H() - 0.5) * force * 0.01; b.w += (H() - 0.5) * force * 0.01;
        if (force > 60) { degats(a, (force - 60) * 0.16 * (mb / tot) * 2); degats(b, (force - 60) * 0.16 * (ma / tot) * 2); }
        a.chocs = Math.max(a.chocs, force); b.chocs = Math.max(b.chocs, force);
        a.dernierChoc = b; b.dernierChoc = a;
      }
      return touche;
    }
  return touche;
}

/* ---------- Dessin ---------- */
export function dessinerVehicule(g, e, v, t, dessinerPersonnage) {
  if (v.mod.velo) {
    g.save(); g.translate(Math.round(v.x), Math.round(v.y)); g.rotate(v.ang);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(-6, -1, 14, 4);
    g.drawImage(v.sprite, -v.L / 2, -v.l / 2);
    g.restore();
    // le livreur est assis dessus : on le dessine à la place de la selle
    const c = v.conducteur;
    if (c && dessinerPersonnage) { const sv = c.vehicule; c.vehicule = null; const x = c.x, y = c.y, a = c.ang, b = c.bouge; c.x = v.x - Math.cos(v.ang) * 1; c.y = v.y - Math.sin(v.ang) * 1; c.ang = v.ang; c.bouge = false; dessinerPersonnage(c); c.x = x; c.y = y; c.ang = a; c.bouge = b; c.vehicule = sv; }
    if (c) { e.fillStyle = '#fff6e0'; e.fillRect(Math.round(v.x + Math.cos(v.ang) * 7), Math.round(v.y + Math.sin(v.ang) * 7), 1, 1); }
    return;
  }
  // le néon sous la caisse, posé sur la chaussée mouillée
  if (v.neon && !v.detruit && e) { e.save(); e.translate(Math.round(v.x), Math.round(v.y)); e.rotate(v.ang); e.globalAlpha = 0.22 + Math.sin(t * 2) * 0.04; e.fillStyle = v.neon; e.fillRect(-v.L / 2 - 2, -v.l / 2 - 3, v.L + 4, v.l + 6); e.globalAlpha = 0.5; e.fillRect(-v.L / 2 + 2, v.l / 2 + 1, v.L - 4, 1); e.fillRect(-v.L / 2 + 2, -v.l / 2 - 2, v.L - 4, 1); e.restore(); }
  // ombre portée
  g.save();
  g.translate(Math.round(v.x), Math.round(v.y));
  g.rotate(v.ang);
  g.fillStyle = 'rgba(0,0,0,.45)';
  g.fillRect(-v.L / 2 + 1, -v.l / 2 + 2, v.L, v.l);
  g.drawImage(v.sprite, -v.L / 2, -v.l / 2);
  if (v.detruit) { g.fillStyle = 'rgba(8,8,9,.78)'; g.fillRect(-v.L / 2, -v.l / 2, v.L, v.l); }
  g.restore();
  // ce qui brille : phares, feux stop, gyrophares
  if (v.detruit) return;
  e.save();
  e.translate(Math.round(v.x), Math.round(v.y));
  e.rotate(v.ang);
  if (v.conducteur || v.allume) {
    e.fillStyle = '#fffbf0'; e.fillRect(v.L / 2 - 1, -v.l / 2 + 2, 1, 2); e.fillRect(v.L / 2 - 1, v.l / 2 - 4, 1, 2);
    e.fillStyle = v.frein ? 'rgba(235,232,225,.95)' : 'rgba(150,145,138,.55)';
    e.fillRect(-v.L / 2, -v.l / 2 + 2, 1, 2); e.fillRect(-v.L / 2, v.l / 2 - 4, 1, 2);
  }
  if (v.gyro && v.alerte) {
    const p = Math.floor(t * 8) % 2;
    e.fillStyle = '#3dff6b';
    e.fillRect(Math.round(v.L * 0.45) - v.L / 2, p ? -v.l / 2 + 2 : v.l / 2 - 4, 2, 2);
  }
  e.restore();
}
