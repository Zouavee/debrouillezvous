/* Le rendu de BOBI. Tout est dessiné dans une petite toile (environ 480 x 270), puis agrandi
   au plus proche voisin : de vrais pixels. Par-dessus, une carte de lumière multipliée (la nuit),
   une couche « émissive » (fenêtres, néons, phares) qui garde son éclat, un halo, la pluie et le brouillard.
   Les bâtiments sont des boîtes extrudées : le toit fuit loin de la caméra, les murs côté caméra se voient. */
import { L, HT, TS, T, sol, pont, zone, chaussee, batiments, props, routes, idx, tuile, Z, noeuds } from './carte.js';
import { graine, hasard, clamp } from './util.js';
import { ecrire, largeurTexte } from './pixel.js';

export const ecran = { w: 480, h: 270, echelle: 4 };
let cv, ctx, buf, bx, lum, lx, em, ex, halo, hx, brume;
const CAM_H = 430;

export function initRendu(toile) {
  cv = toile;
  ctx = cv.getContext('2d');
  buf = document.createElement('canvas'); bx = buf.getContext('2d');
  lum = document.createElement('canvas'); lx = lum.getContext('2d');
  em = document.createElement('canvas'); ex = em.getContext('2d');
  halo = document.createElement('canvas'); hx = halo.getContext('2d');
  brume = fabriquerBrume();
  redimensionner();
  window.addEventListener('resize', redimensionner);
}
export function redimensionner() {
  const W = window.innerWidth, Hh = window.innerHeight;
  ecran.echelle = Math.max(2, Math.round(Hh / 290));
  ecran.w = Math.ceil(W / ecran.echelle);
  ecran.h = Math.ceil(Hh / ecran.echelle);
  cv.width = W * (window.devicePixelRatio > 1 ? 1 : 1); cv.height = Hh;
  for (const c of [buf, lum, em]) { c.width = ecran.w; c.height = ecran.h; }
  halo.width = Math.ceil(ecran.w / 4); halo.height = Math.ceil(ecran.h / 4);
  ctx.imageSmoothingEnabled = false;
}

/* ---------- Couleurs ---------- */
export const C = {
  noir: '#020203', nuit: '#08090b', encre: '#0d0e10', g3: '#141518', g2: '#2b2d31', gris: '#74767b', os2: '#b8b5ae', os: '#ebe8e1',
  vert: '#3dff6b', vertSombre: '#1c7a36', vertNuit: '#0b2a15'
};

/* ---------- Tuiles du sol ---------- */
const VAR = 4;
const tuiles = {};
function tuileCanvas(dessin, n) {
  const c = document.createElement('canvas'); c.width = c.height = TS;
  const g = c.getContext('2d');
  dessin(g, hasard(0xb0b1 + n * 977));
  return c;
}
function bruit(g, r, base, taches, densite) {
  g.fillStyle = base; g.fillRect(0, 0, TS, TS);
  for (let i = 0; i < TS * TS * densite; i++) { g.fillStyle = r.choix(taches); g.fillRect(r.ent(0, 15), r.ent(0, 15), 1, 1); }
}
function preparerTuiles() {
  const D = {
    [T.ROUTE]: (g, r) => {
      bruit(g, r, '#3b3c41', ['#35363b', '#414247', '#323337', '#46474c'], 0.22);
      if (r.si(0.12)) { g.fillStyle = '#2c2d31'; let x = r.ent(2, 12), y = r.ent(2, 12); for (let i = 0; i < 6; i++) { g.fillRect(x, y, 1, 1); x += r.ent(-1, 1); y += 1; } }
      if (r.si(0.1)) { g.fillStyle = '#2a2b2f'; g.beginPath(); g.ellipse(r.ent(4, 11), r.ent(4, 11), r.ent(2, 4), r.ent(1, 3), 0, 0, 7); g.fill(); g.fillStyle = '#55565c'; g.fillRect(r.ent(4, 10), r.ent(4, 10), 1, 1); }
    },
    [T.TROTTOIR]: (g, r) => {
      bruit(g, r, '#56575c', ['#5d5e63', '#505156', '#4b4c51'], 0.18);
      g.fillStyle = '#48494e'; g.fillRect(0, 7, TS, 1); g.fillRect(7 + (r.si(0.5) ? 0 : -4), 0, 1, 7); g.fillRect(11, 8, 1, 8);
      if (r.si(0.15)) { g.fillStyle = '#3c3d41'; g.fillRect(r.ent(1, 13), r.ent(1, 13), 2, 1); }
    },
    [T.PAVES]: (g, r) => {
      g.fillStyle = '#38363a'; g.fillRect(0, 0, TS, TS);
      for (let y = 0; y < TS; y += 4) for (let x = (y / 4) % 2 ? -2 : 0; x < TS; x += 4) {
        g.fillStyle = r.choix(['#57544f', '#504d49', '#5d5a55', '#4a4844']); g.fillRect(x + 1, y + 1, 3, 3);
        g.fillStyle = '#625f5a'; g.fillRect(x + 1, y + 1, 1, 1);
      }
    },
    [T.HERBE]: (g, r) => { bruit(g, r, '#232e28', ['#2b382f', '#1d2621', '#30402f', '#26332b'], 0.5); },
    [T.EAU]: (g, r) => { bruit(g, r, '#0f1917', ['#0b1412', '#13201d', '#0d1715'], 0.3); },
    [T.RAIL]: (g, r) => {
      bruit(g, r, '#3c3a37', ['#45423e', '#34322f', '#4b4844'], 0.5);
      g.fillStyle = '#2b2824'; for (let x = 1; x < TS; x += 4) g.fillRect(x, 2, 2, 12);
      g.fillStyle = '#8b8c90'; g.fillRect(0, 4, TS, 1); g.fillRect(0, 11, TS, 1);
    },
    [T.SOL]: (g, r) => {
      for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { g.fillStyle = (x + y) % 2 ? '#3f4045' : '#37383d'; g.fillRect(x * 8, y * 8, 8, 8); }
      if (r.si(0.2)) { g.fillStyle = '#2f3034'; g.fillRect(r.ent(0, 12), r.ent(0, 12), 3, 2); }
    },
    [T.PARKING]: (g, r) => { bruit(g, r, '#3a3b3f', ['#35363a', '#3f4044', '#2e2f33'], 0.25); if (r.si(0.25)) { g.fillStyle = '#2a2b2e'; g.beginPath(); g.ellipse(8, 8, r.ent(2, 5), r.ent(1, 3), r.entre(0, 3), 0, 7); g.fill(); } },
    [T.QUAI]: (g, r) => { bruit(g, r, '#4c4b47', ['#53524e', '#45443f', '#504f4a'], 0.2); g.fillStyle = '#3f3e3a'; g.fillRect(0, 0, TS, 1); g.fillRect(r.ent(3, 12), 0, 1, TS); },
    [T.MUR]: (g, r) => { bruit(g, r, '#2a2b30', ['#26272b', '#2f3035'], 0.2); },
    [T.BATI]: (g) => { g.fillStyle = '#101113'; g.fillRect(0, 0, TS, TS); },
    [T.PASSAGE]: (g, r) => {
      g.fillStyle = '#2b2927'; g.fillRect(0, 0, TS, TS);
      for (let y = 0; y < TS; y += 4) for (let x = (y / 4) % 2 ? -3 : 0; x < TS; x += 6) { g.fillStyle = r.choix(['#36332f', '#3a3733', '#312e2b']); g.fillRect(x + 1, y + 1, 5, 3); }
    },
    [T.SABLE]: (g, r) => { bruit(g, r, '#5f5c54', ['#67645b', '#57544d', '#6d6a61'], 0.35); },
    [T.PORTE]: (g, r) => { bruit(g, r, '#3d3e43', ['#36373b', '#44454a'], 0.2); }
  };
  for (const t in D) tuiles[t] = Array.from({ length: VAR }, (_, n) => tuileCanvas(D[t], +t * 10 + n));
}

/* ---------- Morceaux de sol pré-dessinés (32 x 32 cases) ---------- */
const CH = 32, CHPX = CH * TS;
const morceaux = new Map();
function morceau(cx, cy) {
  const cle = cx + ',' + cy;
  let m = morceaux.get(cle);
  if (m) { morceaux.delete(cle); morceaux.set(cle, m); return m; }
  m = document.createElement('canvas'); m.width = m.height = CHPX;
  peindreMorceau(m.getContext('2d'), cx, cy);
  morceaux.set(cle, m);
  if (morceaux.size > 42) morceaux.delete(morceaux.keys().next().value);
  return m;
}
function peindreMorceau(g, cx, cy) {
  g.imageSmoothingEnabled = false;
  const x0 = cx * CH, y0 = cy * CH;
  for (let ty = y0; ty < y0 + CH; ty++)
    for (let tx = x0; tx < x0 + CH; tx++) {
      const t = tuile(tx, ty), px = (tx - x0) * TS, py = (ty - y0) * TS;
      const v = graine(tx, ty) % VAR;
      g.drawImage((tuiles[t] || tuiles[T.BATI])[v], px, py);
      if (t === T.TROTTOIR) {
        g.fillStyle = '#76777c';
        if (tuile(tx, ty - 1) === T.ROUTE) g.fillRect(px, py, TS, 1);
        if (tuile(tx, ty + 1) === T.ROUTE) g.fillRect(px, py + TS - 1, TS, 1);
        if (tuile(tx - 1, ty) === T.ROUTE) g.fillRect(px, py, 1, TS);
        if (tuile(tx + 1, ty) === T.ROUTE) g.fillRect(px + TS - 1, py, 1, TS);
      }
      if (t === T.QUAI || t === T.SABLE || t === T.HERBE && zone[idx(tx, ty)] === Z.PARC) {
        g.fillStyle = '#8d8a82';
        if (tuile(tx, ty - 1) === T.EAU) g.fillRect(px, py, TS, 2);
        if (tuile(tx, ty + 1) === T.EAU) g.fillRect(px, py + TS - 2, TS, 2);
      }
      if (pont[idx(tx, ty)] && t !== T.EAU) {
        // parapets des ponts et ombre portée sur l'eau
        g.fillStyle = '#9a9b9f';
        if (tuile(tx - 1, ty) === T.EAU) { g.fillRect(px, py, 2, TS); }
        if (tuile(tx + 1, ty) === T.EAU) { g.fillRect(px + TS - 2, py, 2, TS); }
      }
      if (t === T.EAU && (pont[idx(tx - 1, ty)] && tuile(tx - 1, ty) !== T.EAU || pont[idx(tx + 1, ty)] && tuile(tx + 1, ty) !== T.EAU)) {
        g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(px, py, TS, TS);
      }
      if (t === T.MUR) { g.fillStyle = '#6a6b70'; if (tuile(tx, ty - 1) !== T.MUR) g.fillRect(px, py, TS, 1); if (tuile(tx - 1, ty) !== T.MUR) g.fillRect(px, py, 1, TS); }
      if (t === T.PORTE) { g.fillStyle = '#8f9094'; g.fillRect(px + 2, py + 7, TS - 4, 2); }
      if (t === T.PARKING && graine(tx, ty, 3) % 3 === 0) { g.fillStyle = '#9b988f'; g.fillRect(px, py, 1, TS); }
      // marquages : passages piétons à l'entrée des carrefours, tirets au milieu
      if (t === T.ROUTE && chaussee[idx(tx, ty)] === 1) zebre(g, tx, ty, px, py);
    }
  for (const r of routes) {
    if (r.larg < 4) continue;
    const c = (r.c0 + r.larg / 2) * TS;
    g.fillStyle = '#c9c6bd';
    for (let a = r.a0 * TS; a < (r.a1 + 1) * TS; a += 16) {
      const [x, y] = r.axe === 'h' ? [a, c] : [c, a];
      if (x < x0 * TS - 16 || y < y0 * TS - 16 || x > (x0 + CH) * TS || y > (y0 + CH) * TS) continue;
      const tx = Math.floor(x / TS), ty = Math.floor(y / TS);
      if (chaussee[idx(tx, ty)] !== 1 || tuile(tx, ty) !== T.ROUTE) continue;
      if (r.tram) {
        g.fillStyle = '#6d6e73';
        if (r.axe === 'v') { g.fillRect(x - 5 - x0 * TS, y - y0 * TS, 1, 16); g.fillRect(x + 4 - x0 * TS, y - y0 * TS, 1, 16); }
        else { g.fillRect(x - x0 * TS, y - 5 - y0 * TS, 16, 1); g.fillRect(x - x0 * TS, y + 4 - y0 * TS, 16, 1); }
        g.fillStyle = '#c9c6bd';
        continue;
      }
      if (r.terreplein) continue;
      if (r.axe === 'h') g.fillRect(x - x0 * TS, y - y0 * TS, 8, 1); else g.fillRect(x - x0 * TS, y - y0 * TS, 1, 8);
    }
  }
}
function zebre(g, tx, ty, px, py) {
  const horizontale = tuile(tx - 1, ty) === T.ROUTE && tuile(tx + 1, ty) === T.ROUTE && (tuile(tx, ty - 1) !== T.ROUTE || tuile(tx, ty + 1) !== T.ROUTE || true);
  for (const [dx, dy, axe] of [[1, 0, 'h'], [-1, 0, 'h'], [0, 1, 'v'], [0, -1, 'v']]) {
    let pres = false;
    for (let k = 1; k <= 2; k++) if (chaussee[idx(tx + dx * k, ty + dy * k)] >= 2) pres = k;
    if (!pres || pres === 1) continue;
    g.fillStyle = '#b9b6ad';
    if (axe === 'h') for (let y = 1; y < TS; y += 4) g.fillRect(px + 2, py + y, TS - 4, 2);
    else for (let x = 1; x < TS; x += 4) g.fillRect(px + x, py + 2, 2, TS - 4);
    return;
  }
  void horizontale;
}

/* ---------- Toits ---------- */
const toits = new Map();
function toitDe(b) {
  let c = toits.get(b.id);
  if (c) return c;
  c = document.createElement('canvas'); c.width = b.w * TS; c.height = b.h * TS;
  peindreToit(c.getContext('2d'), b, c.width, c.height);
  toits.set(b.id, c);
  if (toits.size > 260) toits.delete(toits.keys().next().value);
  return c;
}
function peindreToit(g, b, w, h) {
  const r = hasard(b.germe);
  const long = w >= h;
  const fond = (col, taches, d) => { g.fillStyle = col; g.fillRect(0, 0, w, h); for (let i = 0; i < w * h * d; i++) { g.fillStyle = r.choix(taches); g.fillRect(r.ent(0, w - 1), r.ent(0, h - 1), 1, 1); } };
  switch (b.toit) {
    case 'tuile': case 'colombage': {
      fond(b.toit === 'tuile' ? '#4a4846' : '#3c3b3a', ['#53514f', '#42403e', '#5a5856'], 0.08);
      g.fillStyle = 'rgba(0,0,0,.25)';
      if (long) for (let y = 2; y < h; y += 3) g.fillRect(0, y, w, 1); else for (let x = 2; x < w; x += 3) g.fillRect(x, 0, 1, h);
      // faîtage et pans
      g.fillStyle = '#6c6a66';
      if (long) g.fillRect(1, Math.floor(h / 2), w - 2, 1); else g.fillRect(Math.floor(w / 2), 1, 1, h - 2);
      g.fillStyle = 'rgba(0,0,0,.3)';
      if (long) g.fillRect(0, Math.floor(h / 2) + 1, w, Math.ceil(h / 2)); else g.fillRect(Math.floor(w / 2) + 1, 0, Math.ceil(w / 2), h);
      if (b.toit === 'colombage') { g.fillStyle = 'rgba(184,181,174,.35)'; g.fillRect(0, 0, w, 1); g.fillRect(0, 0, 1, h); }
      cheminees(g, r, w, h, 2);
      break;
    }
    case 'ardoise': {
      fond('#3a3c42', ['#33353a', '#43454b', '#2e3035'], 0.1);
      g.fillStyle = 'rgba(255,255,255,.04)';
      for (let k = -h; k < w; k += 4) { g.save(); g.beginPath(); g.moveTo(k, 0); g.lineTo(k + h, h); g.strokeStyle = 'rgba(0,0,0,.18)'; g.stroke(); g.restore(); }
      g.fillStyle = '#5d6066';
      if (long) g.fillRect(2, Math.floor(h / 2), w - 4, 1); else g.fillRect(Math.floor(w / 2), 2, 1, h - 4);
      lucarnes(g, r, w, h, long);
      cheminees(g, r, w, h, 3);
      break;
    }
    case 'zinc': {
      fond('#5a5d63', ['#53565c', '#62656b', '#4d5056'], 0.06);
      g.fillStyle = 'rgba(0,0,0,.22)';
      if (long) for (let x = 3; x < w; x += 4) g.fillRect(x, 0, 1, h); else for (let y = 3; y < h; y += 4) g.fillRect(0, y, w, 1);
      g.fillStyle = '#7d8086'; g.fillRect(0, 0, w, 1); g.fillRect(0, 0, 1, h);
      lucarnes(g, r, w, h, long);
      cheminees(g, r, w, h, 4);
      break;
    }
    case 'plat': {
      fond('#45464a', ['#3f4044', '#4c4d51', '#38393d', '#515256'], 0.25);
      g.fillStyle = '#5b5c60'; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h); g.fillStyle = '#2e2f33'; g.fillRect(w - 2, 0, 2, h); g.fillRect(0, h - 2, w, 2);
      for (let i = 0; i < Math.max(1, (w * h) / 400); i++) {
        const x = r.ent(3, Math.max(3, w - 10)), y = r.ent(3, Math.max(3, h - 10));
        g.fillStyle = '#6a6b70'; g.fillRect(x, y, 6, 5); g.fillStyle = '#2b2c30'; g.fillRect(x + 1, y + 1, 4, 3); g.fillStyle = '#8a8b90'; g.fillRect(x + 2, y + 2, 2, 1);
      }
      if (r.si(0.35)) { g.fillStyle = '#9d9a92'; ecrire(g, r.choix(['DBV', 'B101', 'BOBI', 'ART15', '0415']), r.ent(3, Math.max(3, w - 18)), r.ent(3, Math.max(3, h - 8))); }
      break;
    }
    case 'verre': {
      g.fillStyle = '#1b1e22'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#262a30';
      for (let y = 0; y < h; y += 6) g.fillRect(0, y, w, 1);
      for (let x = 0; x < w; x += 6) g.fillRect(x, 0, 1, h);
      g.fillStyle = 'rgba(235,232,225,.06)';
      g.beginPath(); g.moveTo(0, 0); g.lineTo(w * 0.6, 0); g.lineTo(0, h * 0.6); g.fill();
      g.fillStyle = '#4a4e55'; g.fillRect(0, 0, w, 1); g.fillRect(0, 0, 1, h); g.fillRect(w - 1, 0, 1, h); g.fillRect(0, h - 1, w, 1);
      if (w > 60 && h > 60) {
        const cx = w / 2, cy = h / 2;
        g.strokeStyle = '#6b6f76'; g.beginPath(); g.arc(cx, cy, 14, 0, 7); g.stroke();
        g.fillStyle = '#6b6f76'; ecrire(g, '€', cx - 1, cy - 2);
      }
      break;
    }
    case 'verriere': {
      g.fillStyle = '#2b3034'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#3d4348';
      for (let x = 0; x < w; x += 5) g.fillRect(x, 0, 1, h);
      for (let y = 0; y < h; y += 8) g.fillRect(0, y, w, 1);
      g.fillStyle = '#5e646a'; g.fillRect(0, Math.floor(h / 2), w, 2); g.fillRect(0, 0, w, 1); g.fillRect(0, h - 1, w, 1);
      break;
    }
    case 'dalle': {
      fond('#2c3a31', ['#34443a', '#25322a', '#3a4a3f'], 0.4);
      g.fillStyle = '#5a5852'; g.fillRect(0, Math.floor(h / 2) - 1, w, 3); g.fillRect(Math.floor(w / 2) - 1, 0, 3, h);
      g.fillStyle = '#7b7972'; g.fillRect(0, 0, w, 1); g.fillRect(0, h - 1, w, 1); g.fillRect(0, 0, 1, h); g.fillRect(w - 1, 0, 1, h);
      for (let i = 0; i < 6; i++) { g.fillStyle = '#1c2620'; g.beginPath(); g.arc(r.ent(6, w - 6), r.ent(6, h - 6), r.ent(3, 5), 0, 7); g.fill(); }
      break;
    }
    case 'monument': monumentToit(g, b, r, w, h); break;
    default: fond('#3a3c42', ['#33353a'], 0.1);
  }
}
function cheminees(g, r, w, h, n) {
  for (let i = 0; i < n; i++) {
    if (r.si(0.4)) continue;
    const x = r.ent(2, Math.max(2, w - 6)), y = r.ent(2, Math.max(2, h - 6));
    g.fillStyle = '#2a2b2e'; g.fillRect(x, y, 4, 3); g.fillStyle = '#8b8c90'; g.fillRect(x, y, 4, 1); g.fillStyle = '#111'; g.fillRect(x + 1, y + 1, 2, 1);
  }
}
function lucarnes(g, r, w, h, long) {
  const n = Math.floor((long ? w : h) / 14);
  for (let i = 0; i < n; i++) {
    if (r.si(0.5)) continue;
    const a = 6 + i * 14 + r.ent(0, 4);
    const [x, y] = long ? [a, 2] : [2, a];
    g.fillStyle = '#2a2b2e'; g.fillRect(x, y, 4, 4); g.fillStyle = '#9b988f'; g.fillRect(x, y, 4, 1);
  }
}
function monumentToit(g, b, r, w, h) {
  g.fillStyle = '#2f3136'; g.fillRect(0, 0, w, h);
  const contour = (x, y, ww, hh) => { g.fillStyle = '#6f7277'; g.fillRect(x, y, ww, 1); g.fillRect(x, y, 1, hh); g.fillStyle = '#1b1c20'; g.fillRect(x + ww - 1, y, 1, hh); g.fillRect(x, y + hh - 1, ww, 1); };
  const ardoise = (x, y, ww, hh) => { g.fillStyle = '#3a3d43'; g.fillRect(x, y, ww, hh); g.fillStyle = '#33363b'; for (let k = 0; k < ww * hh * 0.1; k++) g.fillRect(x + r.ent(0, ww - 1), y + r.ent(0, hh - 1), 1, 1); contour(x, y, ww, hh); };
  switch (b.monument) {
    case 'cathedrale': {
      g.fillStyle = '#08090b'; g.fillRect(0, 0, w, h);
      ardoise(28, 60, w - 60, 104);        // nef
      ardoise(w * 0.55, 20, 40, h - 40);   // transept
      ardoise(0, 52, 36, 56);              // façade
      ardoise(0, 32, 30, 30); ardoise(0, h - 62, 30, 30); // les deux tours
      g.fillStyle = '#9da0a6'; g.fillRect(14, 46, 2, 2); g.fillRect(14, h - 48, 2, 2);
      g.fillStyle = '#3a3d43'; g.beginPath(); g.arc(w - 36, h / 2, 34, -1.57, 1.57); g.fill();
      g.fillStyle = '#5e6167'; g.fillRect(28, Math.floor(h / 2), w - 64, 1);
      break;
    }
    case 'basilique': {
      g.fillStyle = '#08090b'; g.fillRect(0, 0, w, h);
      ardoise(0, 30, w, h - 60);
      g.fillStyle = '#4b4e55'; g.beginPath(); g.arc(w * 0.62, h / 2, 34, 0, 7); g.fill();
      g.strokeStyle = '#7d8086'; for (let k = 0; k < 8; k++) { g.beginPath(); g.moveTo(w * 0.62, h / 2); g.lineTo(w * 0.62 + Math.cos(k * 0.785) * 34, h / 2 + Math.sin(k * 0.785) * 34); g.stroke(); }
      g.fillStyle = '#c8c5bc'; g.fillRect(w * 0.62 - 2, h / 2 - 2, 4, 4);
      break;
    }
    case 'tour': {
      ardoise(0, 0, w, h);
      g.fillStyle = '#7b7e84'; for (let k = 0; k < w; k += 6) { g.fillRect(k, 0, 3, 3); g.fillRect(k, h - 3, 3, 3); }
      break;
    }
    case 'chateau': {
      ardoise(0, 0, w, h);
      g.fillStyle = '#4a4d53'; g.beginPath(); g.arc(w - 18, 18, 16, 0, 7); g.fill();
      g.strokeStyle = '#8a8d93'; g.beginPath(); g.arc(w - 18, 18, 16, 0, 7); g.stroke();
      break;
    }
    case 'hotelDeVille': case 'palais': {
      g.fillStyle = '#4e5157'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#3c3f45'; g.fillRect(6, 6, w - 12, h - 12);
      contour(0, 0, w, h); contour(6, 6, w - 12, h - 12);
      if (b.monument === 'hotelDeVille') {
        g.fillStyle = '#5c5f65'; g.beginPath(); g.arc(w / 2, h / 2, 16, 0, 7); g.fill();
        g.strokeStyle = '#9da0a6'; g.beginPath(); g.arc(w / 2, h / 2, 16, 0, 7); g.stroke();
      } else {
        g.fillStyle = '#8d9096'; for (let k = 8; k < w - 8; k += 8) g.fillRect(k, h - 6, 3, 3);
      }
      break;
    }
    default: ardoise(0, 0, w, h);
  }
}

/* ---------- Index des bâtiments et des lumières fixes ---------- */
const CELL = 256;
const grilleB = new Map(), grilleL = new Map();
function ajouterGrille(grille, x0, y0, x1, y1, v) {
  for (let cy = Math.floor(y0 / CELL); cy <= Math.floor(y1 / CELL); cy++)
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) {
      const k = cx + ',' + cy;
      if (!grilleB.has(k) && grille === grilleB) grilleB.set(k, []);
      if (!grilleL.has(k) && grille === grilleL) grilleL.set(k, []);
      grille.get(k).push(v);
    }
}
export const lumieresFixes = [];
export function preparer() {
  preparerTuiles();
  for (const b of batiments) if (b.w && b.h) ajouterGrille(grilleB, b.x * TS, b.y * TS, (b.x + b.w) * TS, (b.y + b.h) * TS, b);
  const R = hasard(0x1a3);
  for (const p of props) {
    if (p.type === 'lampadaire') {
      const etat = R.si(0.1) ? 'mort' : R.si(0.14) ? 'tremble' : 'ok';
      p.etat = etat;
      if (etat !== 'mort') { p.lum = { x: p.x + (p.dx || 0), y: p.y + (p.dy || 0), r: p.place ? 62 : 74, c: 'os', i: 0.95, tremble: etat === 'tremble', germe: R() * 100, reflet: 1, source: p }; lumieresFixes.push(p.lum); }
    } else if (p.type === 'enseigne') { p.lum = { x: p.x, y: p.y, r: 40, c: p.vert ? 'vert' : 'os', i: 0.75, clignote: p.clignote, germe: R() * 100, reflet: 1, source: p, _i: 1 }; lumieresFixes.push(p.lum); }
    else if (p.type === 'cabine') lumieresFixes.push({ x: p.x, y: p.y, r: 26, c: 'os', i: 0.6 });
    else if (p.type === 'terrasseLum') lumieresFixes.push({ x: p.x, y: p.y, r: 58, c: 'os', i: 0.55, reflet: 1 });
    else if (p.type === 'entree') lumieresFixes.push({ x: p.x, y: p.y, r: 36, c: 'os', i: 0.55, reflet: 1, source: p });
    else if (p.type === 'brasero') lumieresFixes.push({ x: p.x, y: p.y, r: 54, c: 'os', i: 0.85, tremble: 1, germe: R() * 100 });
    else if (p.type === 'abribus') lumieresFixes.push({ x: p.x, y: p.y, r: 28, c: 'os', i: 0.45 });
    else if (p.type === 'tente' && p.lampe) lumieresFixes.push({ x: p.x, y: p.y, r: 16, c: 'os', i: 0.4 });
    else if (p.type === 'meuble' && (p.sorte === 'ecrans' || p.sorte === 'loto' || p.sorte === 'arcade')) lumieresFixes.push({ x: p.x + (p.w || 0) / 2, y: p.y + (p.h || 0) / 2, r: 30, c: 'vert', i: 0.5, interieurDe: 1 });
    else if (p.type === 'guirlande') lumieresFixes.push({ x: (p.x + p.x2) / 2, y: (p.y + p.y2) / 2, r: 70, c: 'os', i: 0.35 });
    else if (p.type === 'ticker') lumieresFixes.push({ x: p.x, y: p.y, r: 120, c: 'vert', i: 0.7 });
    else if (p.type === 'taureau') lumieresFixes.push({ x: p.x, y: p.y + 20, r: 60, c: 'os', i: 0.5 });
  }
  // intérieurs : néons des parkings, écrans du QG, verrières
  for (const b of batiments) {
    if (!b.interieur) continue;
    const pas = b.sol === T.PARKING ? 5 : 6;
    for (let y = b.y + 2; y < b.y + b.h - 1; y += pas)
      for (let x = b.x + 2; x < b.x + b.w - 1; x += pas)
        lumieresFixes.push({ x: (x + 0.5) * TS, y: (y + 0.5) * TS, r: b.sol === T.PARKING ? 54 : 46, c: b.nom === 'Garage 15' ? 'vert' : 'os', i: b.secret ? 0.35 : 0.6, interieur: b.id, tremble: b.sol === T.PARKING && R.si(0.3), germe: R() * 100 });
  }
  for (const l of lumieresFixes) ajouterGrille(grilleL, l.x - l.r, l.y - l.r, l.x + l.r, l.y + l.r, l);
}
function dansGrille(grille, x0, y0, x1, y1, f) {
  const vus = new Set();
  for (let cy = Math.floor(y0 / CELL); cy <= Math.floor(y1 / CELL); cy++)
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) {
      const l = grille.get(cx + ',' + cy);
      if (!l) continue;
      for (const v of l) if (!vus.has(v)) { vus.add(v); f(v); }
    }
}

/* ---------- Taches de lumière pré-calculées ---------- */
const tachesLum = {};
function tache(couleur, cone) {
  const k = couleur + (cone ? 'c' : '');
  if (tachesLum[k]) return tachesLum[k];
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const rgb = { os: '255,240,215', vert: '90,255,140', blanc: '255,255,255', sombre: '120,130,140' }[couleur];
  if (cone) {
    const gr = g.createRadialGradient(0, 64, 0, 0, 64, 128);
    gr.addColorStop(0, `rgba(${rgb},.95)`); gr.addColorStop(0.5, `rgba(${rgb},.35)`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.beginPath(); g.moveTo(0, 64); g.lineTo(128, 8); g.lineTo(128, 120); g.closePath(); g.fill();
  } else {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(0.35, `rgba(${rgb},.5)`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  }
  tachesLum[k] = c;
  return c;
}
function fabriquerBrume() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), r = hasard(415);
  for (let i = 0; i < 70; i++) {
    const x = r.ent(0, 255), y = r.ent(0, 255), rr = r.ent(20, 70);
    for (const [dx, dy] of [[0, 0], [256, 0], [-256, 0], [0, 256], [0, -256]]) {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rr);
      gr.addColorStop(0, 'rgba(200,205,210,.12)'); gr.addColorStop(1, 'rgba(200,205,210,0)');
      g.fillStyle = gr; g.fillRect(x + dx - rr, y + dy - rr, rr * 2, rr * 2);
    }
  }
  return c;
}

/* ---------- La frame ---------- */
let camX = 0, camY = 0;
export function versEcran(x, y) { return [x - camX + ecran.w / 2, y - camY + ecran.h / 2]; }
export function versMonde(sx, sy) { return [sx + camX - ecran.w / 2, sy + camY - ecran.h / 2]; }
export function vueRect(marge = 0) { return [camX - ecran.w / 2 - marge, camY - ecran.h / 2 - marge, camX + ecran.w / 2 + marge, camY + ecran.h / 2 + marge]; }

const gouttes = [];
export function dessiner(m, dessinsEntites) {
  const W = ecran.w, Hh = ecran.h;
  camX = Math.round(m.camera.x + m.camera.sx); camY = Math.round(m.camera.y + m.camera.sy);
  const ox = Math.round(W / 2 - camX), oy = Math.round(Hh / 2 - camY);
  bx.setTransform(1, 0, 0, 1, 0, 0);
  bx.imageSmoothingEnabled = false;
  bx.fillStyle = C.noir; bx.fillRect(0, 0, W, Hh);
  ex.setTransform(1, 0, 0, 1, 0, 0); ex.clearRect(0, 0, W, Hh);
  const [vx0, vy0, vx1, vy1] = vueRect(0);

  // le sol
  for (let cy = Math.floor(vy0 / CHPX); cy <= Math.floor(vy1 / CHPX); cy++)
    for (let cx = Math.floor(vx0 / CHPX); cx <= Math.floor(vx1 / CHPX); cx++) {
      if (cx < 0 || cy < 0 || cx * CH >= L || cy * CH >= HT) continue;
      bx.drawImage(morceau(cx, cy), cx * CHPX + ox, cy * CHPX + oy);
    }
  bx.setTransform(1, 0, 0, 1, ox, oy);
  ex.setTransform(1, 0, 0, 1, ox, oy);
  eau(m, vx0, vy0, vx1, vy1);

  // traces, objets au sol, entités
  dessinsEntites.sol(bx, ex);
  dessinsEntites.entites(bx, ex);

  // les bâtiments, du plus loin au plus proche de la caméra
  const visibles = [];
  dansGrille(grilleB, vx0 - 220, vy0 - 220, vx1 + 220, vy1 + 220, (b) => visibles.push(b));
  for (const b of visibles) b._d = Math.hypot((b.x + b.w / 2) * TS - camX, (b.y + b.h / 2) * TS - camY);
  visibles.sort((p, q) => q._d - p._d);
  const dedans = m.dedans; // le bâtiment où se trouve le joueur
  for (const b of visibles) dessinerBatiment(b, b === dedans, m);
  dessinsEntites.hauts(bx, ex);

  // la nuit : lumière multipliée
  eclairer(m, vx0, vy0, vx1, vy1, dessinsEntites);
  bx.setTransform(1, 0, 0, 1, 0, 0);
  bx.globalCompositeOperation = 'multiply'; bx.drawImage(lum, 0, 0);
  bx.globalCompositeOperation = 'lighter';
  // halo : la couche émissive floutée par réduction
  hx.clearRect(0, 0, halo.width, halo.height); hx.imageSmoothingEnabled = true;
  hx.drawImage(em, 0, 0, halo.width, halo.height);
  bx.imageSmoothingEnabled = true; bx.globalAlpha = 0.85; bx.drawImage(halo, 0, 0, W, Hh); bx.globalAlpha = 1; bx.imageSmoothingEnabled = false;
  bx.drawImage(em, 0, 0);
  bx.globalCompositeOperation = 'source-over';

  meteo(m, W, Hh);
  bordsDeVille(ox, oy, vx0, vy0, vx1, vy1);
  postTraitement(m, W, Hh);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(buf, 0, 0, W * ecran.echelle, Hh * ecran.echelle);
}

// au-delà de la carte, la ville continue dans le noir : les routes s'y enfoncent
function bordsDeVille(ox, oy, x0, y0, x1, y1) {
  const B = 12 * TS, W = L * TS, Hh = HT * TS;
  bx.setTransform(1, 0, 0, 1, ox, oy);
  const bande = (gx0, gy0, gx1, gy1, ax, ay, bxx, byy, x, y, w, h) => {
    if (x + w < x0 || y + h < y0 || x > x1 || y > y1) return;
    const g = bx.createLinearGradient(ax, ay, bxx, byy);
    g.addColorStop(0, 'rgba(2,2,3,1)'); g.addColorStop(0.35, 'rgba(2,2,3,.9)'); g.addColorStop(1, 'rgba(2,2,3,0)');
    bx.fillStyle = g; bx.fillRect(x, y, w, h);
  };
  bande(0, 0, 0, 0, 0, 0, B, 0, -40, -40, B + 40, Hh + 80);
  bande(0, 0, 0, 0, W, 0, W - B, 0, W - B, -40, B + 40, Hh + 80);
  bande(0, 0, 0, 0, 0, 0, 0, B, -40, -40, W + 80, B + 40);
  bande(0, 0, 0, 0, 0, Hh, 0, Hh - B, -40, Hh - B, W + 80, B + 40);
  bx.setTransform(1, 0, 0, 1, 0, 0);
}

function eau(m, x0, y0, x1, y1) {
  const t = m.t;
  const tx0 = Math.max(0, Math.floor(x0 / TS)), ty0 = Math.max(0, Math.floor(y0 / TS)), tx1 = Math.min(L - 1, Math.floor(x1 / TS)), ty1 = Math.min(HT - 1, Math.floor(y1 / TS));
  bx.fillStyle = 'rgba(160,170,175,.13)';
  for (let ty = ty0; ty <= ty1; ty++)
    for (let tx = tx0; tx <= tx1; tx++) {
      if (sol[idx(tx, ty)] !== T.EAU) continue;
      const g = graine(tx, ty);
      // le courant de la Loire file vers l'ouest
      const ph = (t * 10 + (g % 64)) % 16;
      bx.fillRect(tx * TS + 16 - ph, ty * TS + (g % 13) + 1, 3 + (g % 3), 1);
      if (g % 3 === 0) bx.fillRect(tx * TS + ((t * 6 + g) % 16), ty * TS + ((g >> 4) % 14) + 1, 2, 1);
    }
}

/* ---------- Bâtiments extrudés ---------- */
const fenetresCache = new Map();
function dessinerBatiment(b, dedans, m) {
  const x0 = b.x * TS, y0 = b.y * TS, x1 = (b.x + b.w) * TS, y1 = (b.y + b.h) * TS;
  if (b.interieur && dedans) {
    // vu de l'intérieur : pas de toit, des murs en coupe
    ex.globalCompositeOperation = 'source-over';
    return;
  }
  const hh = Math.min(b.haut, 155);
  const f = hh / (CAM_H - hh);
  const px = (x) => x + (x - camX) * f, py = (y) => y + (y - camY) * f;
  const X0 = px(x0), Y0 = py(y0), X1 = px(x1), Y1 = py(y1);
  const murs = [];
  if (camY > y1) murs.push(['s', [x0, y1, x1, y1, X1, Y1, X0, Y1]]);
  if (camY < y0) murs.push(['n', [x0, y0, x1, y0, X1, Y0, X0, Y0]]);
  if (camX > x1) murs.push(['e', [x1, y0, x1, y1, X1, Y1, X1, Y0]]);
  if (camX < x0) murs.push(['o', [x0, y0, x0, y1, X0, Y1, X0, Y0]]);
  const mur = couleurMur(b);
  for (const [cote, q] of murs) {
    const ombre = cote === 'n' || cote === 'o' ? 0.75 : 1;
    bx.fillStyle = ombre < 1 ? mur.sombre : mur.fond;
    poly(bx, q);
    ex.globalCompositeOperation = 'destination-out'; ex.fillStyle = '#000'; poly(ex, q); ex.globalCompositeOperation = 'source-over';
    facade(b, cote, q, hh, mur);
  }
  // le toit
  ex.globalCompositeOperation = 'destination-out'; ex.fillStyle = '#000'; ex.fillRect(X0, Y0, X1 - X0, Y1 - Y0); ex.globalCompositeOperation = 'source-over';
  const toit = toitDe(b);
  bx.drawImage(toit, Math.round(X0), Math.round(Y0), Math.round(X1 - X0), Math.round(Y1 - Y0));
  bx.fillStyle = 'rgba(235,232,225,.10)'; bx.fillRect(Math.round(X0), Math.round(Y0), Math.round(X1 - X0), 1);
  // les tours ont un feu au sommet qui clignote, et parfois une enseigne
  if (b.haut >= 60) {
    const on = (m.t * 0.8 + (b.germe % 10) / 10) % 1 < 0.15;
    if (on) { ex.fillStyle = C.vert; ex.fillRect(Math.round(X0) + 3, Math.round(Y0) + 3, 2, 2); ex.fillRect(Math.round(X1) - 5, Math.round(Y1) - 5, 2, 2); }
  }
}
function couleurMur(b) {
  if (b.toit === 'verre') return { fond: '#1f2328', sombre: '#16191d', lignes: '#2c3137', fen: 0.55, vert: 0.4 };
  if (b.toit === 'colombage') return { fond: '#5a5752', sombre: '#45433f', lignes: '#1a1918', fen: 0.45, vert: 0.05 };
  if (b.toit === 'monument') return { fond: '#53555a', sombre: '#404247', lignes: '#35373c', fen: 0.15, vert: 0 };
  if (b.toit === 'zinc') return { fond: '#4e4d4a', sombre: '#3c3b39', lignes: '#3a3937', fen: 0.32, vert: 0.08 };
  if (b.toit === 'plat') return { fond: '#3b3c40', sombre: '#2e2f33', lignes: '#2a2b2f', fen: 0.25, vert: 0.15 };
  return { fond: '#46464a', sombre: '#36363a', lignes: '#2f2f33', fen: 0.28, vert: 0.06 };
}
function poly(g, q) { g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(q[2], q[3]); g.lineTo(q[4], q[5]); g.lineTo(q[6], q[7]); g.closePath(); g.fill(); }
// fenêtres et colombages : on interpole entre l'arête du bas (q0-q1) et l'arête du haut (q3-q2)
function facade(b, cote, q, hh, mur) {
  const etages = Math.max(1, Math.floor(hh / 9));
  const lx = Math.hypot(q[2] - q[0], q[3] - q[1]);
  const n = Math.floor(lx / 6);
  const pt = (u, v) => [q[0] + (q[2] - q[0]) * u + ((q[6] - q[0]) + ((q[4] - q[2]) - (q[6] - q[0])) * u) * v, q[1] + (q[3] - q[1]) * u + ((q[7] - q[1]) + ((q[5] - q[3]) - (q[7] - q[1])) * u) * v];
  if (b.toit === 'colombage') {
    bx.strokeStyle = 'rgba(20,19,18,.8)'; bx.lineWidth = 1;
    for (let i = 1; i < n; i += 2) { const a = pt(i / n, 0), c = pt(i / n, 1); bx.beginPath(); bx.moveTo(a[0], a[1]); bx.lineTo(c[0], c[1]); bx.stroke(); }
    for (let k = 1; k < etages; k++) { const a = pt(0, k / etages), c = pt(1, k / etages); bx.beginPath(); bx.moveTo(a[0], a[1]); bx.lineTo(c[0], c[1]); bx.stroke(); }
    for (let i = 1; i < n - 1; i += 4) { const a = pt(i / n, 0), c = pt((i + 2) / n, 1 / etages); bx.beginPath(); bx.moveTo(a[0], a[1]); bx.lineTo(c[0], c[1]); bx.stroke(); }
  }
  // l'arête du haut, éclairée
  bx.fillStyle = 'rgba(235,232,225,.08)';
  const h0 = pt(0, 1), h1 = pt(1, 1);
  bx.beginPath(); bx.moveTo(h0[0], h0[1]); bx.lineTo(h1[0], h1[1]); bx.lineTo(h1[0], h1[1] + 1); bx.lineTo(h0[0], h0[1] + 1); bx.fill();
  const cle = b.id + cote;
  let motif = fenetresCache.get(cle);
  if (!motif) {
    motif = [];
    const r = hasard(graine(b.germe, cote.charCodeAt(0)));
    for (let k = 0; k < etages; k++)
      for (let i = 0; i < n; i++)
        if (r.si(mur.fen)) motif.push([(i + 0.5) / n, (k + 0.45) / etages, r.si(mur.vert) ? 1 : 0, r.si(0.06) ? 1 : 0]);
    fenetresCache.set(cle, motif);
    if (fenetresCache.size > 1500) fenetresCache.delete(fenetresCache.keys().next().value);
  }
  for (const [u, v, vert, tele] of motif) {
    const [x, y] = pt(u, v);
    ex.fillStyle = vert ? 'rgba(61,255,107,.85)' : tele ? 'rgba(170,185,215,.8)' : 'rgba(255,236,200,.78)';
    ex.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
}

/* ---------- La lumière ---------- */
function eclairer(m, x0, y0, x1, y1, d) {
  const W = ecran.w, Hh = ecran.h;
  lx.setTransform(1, 0, 0, 1, 0, 0);
  lx.globalCompositeOperation = 'source-over';
  const a = m.meteo.ambiance;
  lx.fillStyle = `rgb(${a[0]},${a[1]},${a[2]})`;
  lx.fillRect(0, 0, W, Hh);
  lx.globalCompositeOperation = 'lighter';
  const ox = Math.round(W / 2 - camX), oy = Math.round(Hh / 2 - camY);
  lx.setTransform(1, 0, 0, 1, ox, oy);
  const t = m.t;
  const dedans = m.dedans;
  dansGrille(grilleL, x0 - 80, y0 - 80, x1 + 80, y1 + 80, (l) => {
    if (l.interieur !== undefined && (!dedans || dedans.id !== l.interieur)) return;
    let i = l.i;
    if (l.tremble) { const s = Math.sin(t * 23 + l.germe) + Math.sin(t * 7.3 + l.germe * 2); i *= s > 1.2 ? 0.15 : s > 0.9 ? 0.6 : 1; }
    if (l.clignote && ((t * 1.3 + l.germe) % 2) < 0.4) i *= 0.2;
    if (m.panne && !l.interieur) i *= 0.1;
    if (l.source && l.source.eteinte) i = 0;
    l._i = i;
    if (i <= 0.02) return;
    lx.globalAlpha = Math.min(1, i);
    lx.drawImage(tache(l.c), l.x - l.r, l.y - l.r, l.r * 2, l.r * 2);
  });
  // lumières mobiles : phares, gyrophares, tirs, explosions, le halo du joueur
  for (const s of m.lumieres) {
    lx.globalAlpha = Math.min(1, s.i);
    if (s.cone) {
      lx.save(); lx.translate(s.x, s.y); lx.rotate(s.ang); lx.drawImage(tache(s.c, 1), 0, -s.r / 2, s.r, s.r); lx.restore();
    } else lx.drawImage(tache(s.c), s.x - s.r, s.y - s.r, s.r * 2, s.r * 2);
  }
  lx.globalAlpha = 1;
  // reflets sur la chaussée mouillée : chaque lumière se répète, étirée vers le bas
  if (m.meteo.mouille > 0.1) {
    bx.setTransform(1, 0, 0, 1, ox, oy);
    ex.globalAlpha = 0.2 * m.meteo.mouille;
    dansGrille(grilleL, x0 - 40, y0 - 10, x1 + 40, y1 + 80, (l) => {
      if (!l.reflet || !l._i || l._i < 0.3) return;
      const tt = tuile(Math.floor(l.x / TS), Math.floor((l.y + 14) / TS));
      if (tt !== T.ROUTE && tt !== T.PAVES && tt !== T.TROTTOIR) return;
      ex.drawImage(tache(l.c), l.x - 5, l.y + 4, 10, 34 + Math.sin(t * 3 + l.x) * 2);
    });
    ex.globalAlpha = 1;
  }
}

/* ---------- Pluie, brouillard, éclairs ---------- */
function meteo(m, W, Hh) {
  const mt = m.meteo;
  bx.setTransform(1, 0, 0, 1, 0, 0);
  // brouillard qui dérive
  if (mt.brouillard > 0.01) {
    bx.globalAlpha = mt.brouillard;
    const dx = (-(camX * 0.9) - m.t * 6) % 256, dy = (-(camY * 0.9) - m.t * 2) % 256;
    for (let y = dy - 256; y < Hh; y += 256) for (let x = dx - 256; x < W; x += 256) bx.drawImage(brume, Math.round(x), Math.round(y));
    bx.globalAlpha = 1;
  }
  // la pluie, en traits fins, poussée par le vent
  const n = Math.floor(mt.pluie * 260 * (W * Hh) / (480 * 270));
  while (gouttes.length < n) gouttes.push({ x: Math.random() * W, y: Math.random() * Hh, v: 260 + Math.random() * 160, l: 3 + Math.random() * 4 });
  gouttes.length = Math.min(gouttes.length, n);
  const dt = m.dt, vent = mt.vent;
  bx.fillStyle = 'rgba(200,205,210,.32)';
  // sous un toit, il ne pleut pas : on n'en dessine aucune goutte au-dessus de la pièce où se trouve Mercure
  const abri = m.dedans, ax0 = abri ? abri.x * TS - camX + W / 2 : 0, ay0 = abri ? abri.y * TS - camY + Hh / 2 : 0, ax1 = abri ? ax0 + abri.w * TS : 0, ay1 = abri ? ay0 + abri.h * TS : 0;
  const sec = (x, y) => abri && x > ax0 && x < ax1 && y > ay0 && y < ay1;
  for (const g of gouttes) {
    g.y += g.v * dt; g.x += vent * g.v * dt * 0.25 - m.camera.vx * dt * 0.15;
    if (g.y > Hh) { g.y -= Hh + 8; g.x = Math.random() * W; }
    if (g.x < 0) g.x += W; if (g.x > W) g.x -= W;
    if (sec(g.x, g.y)) continue;
    bx.fillRect(Math.round(g.x), Math.round(g.y), 1, Math.round(g.l));
    if (g.l > 6) bx.fillRect(Math.round(g.x + vent), Math.round(g.y + g.l), 1, 1);
  }
  // éclaboussures
  bx.fillStyle = 'rgba(210,215,220,.35)';
  for (let i = 0; i < n * 0.25; i++) {
    const x = (Math.random() * W) | 0, y = (Math.random() * Hh) | 0;
    if (sec(x, y)) continue;
    bx.fillRect(x, y, 1, 1); if (Math.random() < 0.3) { bx.fillRect(x - 1, y + 1, 1, 1); bx.fillRect(x + 1, y + 1, 1, 1); }
  }
  if (mt.eclair > 0) { bx.fillStyle = `rgba(225,230,235,${mt.eclair * 0.45})`; bx.fillRect(0, 0, W, Hh); }
}
let grain = null;
function postTraitement(m, W, Hh) {
  // vignette et grain de pellicule
  if (!grain || grain.width !== W) {
    grain = document.createElement('canvas'); grain.width = W; grain.height = Hh;
    const g = grain.getContext('2d');
    const gr = g.createRadialGradient(W / 2, Hh / 2, Math.min(W, Hh) * 0.35, W / 2, Hh / 2, Math.max(W, Hh) * 0.75);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.55)');
    g.fillStyle = gr; g.fillRect(0, 0, W, Hh);
  }
  bx.drawImage(grain, 0, 0);
  bx.fillStyle = 'rgba(255,255,255,.025)';
  for (let i = 0; i < 90; i++) bx.fillRect((Math.random() * W) | 0, (Math.random() * Hh) | 0, 1, 1);
  if (m.flash > 0) { bx.fillStyle = `rgba(61,255,107,${m.flash * 0.18})`; bx.fillRect(0, 0, W, Hh); }
  if (m.rouge > 0) { bx.fillStyle = `rgba(0,0,0,${m.rouge * 0.5})`; bx.fillRect(0, 0, W, Hh); }
}

/* ---------- Petits outils de dessin pour les autres modules ---------- */
export { ecrire, largeurTexte, tache };
export function contexte() { return { bx, ex }; }
