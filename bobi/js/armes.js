/* Les armes (noms réels, sauf le Brouilleur de l'Architecte), les balles, les explosions, les coups de poing. */
import { TS, solideCase } from './carte.js';
import { H } from './util.js';

export const ARMES = {
  poing: { nom: 'Poings', degats: 16, portee: 13, cadence: 0.36, melee: 1, bruit: 0 },
  dissuasif: { nom: 'Glock 17', degats: 24, cadence: 0.22, chargeur: 12, recharge: 1.1, vitesse: 720, dispersion: 0.035, bruit: 260, recul: 0.5, prix: 600, munPrix: 60 },
  liquidite: { nom: 'Uzi', degats: 13, cadence: 0.075, chargeur: 32, recharge: 1.7, vitesse: 760, dispersion: 0.1, bruit: 300, recul: 0.3, prix: 2400, munPrix: 120 },
  pompe: { nom: 'Fusil à pompe', degats: 15, plombs: 7, cadence: 0.85, chargeur: 6, recharge: 2.3, vitesse: 600, dispersion: 0.28, bruit: 380, recul: 1.3, prix: 3200, munPrix: 150 },
  opa: { nom: 'RPG-7', degats: 130, cadence: 1.4, chargeur: 1, recharge: 2.6, vitesse: 290, roquette: 1, rayon: 62, bruit: 520, recul: 1.6, prix: 9000, munPrix: 900 },
  brouilleur: { nom: 'Le Brouilleur', degats: 0, cadence: 6, chargeur: 1, recharge: 6, impulsion: 1, rayon: 120, bruit: 120, recul: 0.2, prix: 0 }
};
export const ORDRE = ['poing', 'dissuasif', 'liquidite', 'pompe', 'opa', 'brouilleur'];

// tir : crée les projectiles et renvoie ce qu'il faut pour le son et la lumière
export function tirer(m, tireur, ang, o = {}) {
  const a = ARMES[tireur.arme];
  if (!a || a.melee) return null;
  const munitions = tireur.armes[tireur.arme];
  if (munitions && munitions.chargeur <= 0) return { vide: true };
  if (munitions) munitions.chargeur--;
  const precision = o.precision == null ? 1 : o.precision;
  const n = a.plombs || 1;
  const bout = 9;
  const sx = tireur.x + Math.cos(ang) * bout, sy = tireur.y + Math.sin(ang) * bout;
  if (a.impulsion) {
    m.impulsions.push({ x: tireur.x, y: tireur.y, r: 0, max: a.rayon, tireur });
    return { x: sx, y: sy, arme: tireur.arme };
  }
  for (let i = 0; i < n; i++) {
    const d = (H() - 0.5) * 2 * a.dispersion / Math.max(0.3, precision) + (n > 1 ? (i / (n - 1) - 0.5) * a.dispersion : 0);
    const an = ang + d;
    const v = a.vitesse * (n > 1 ? 0.85 + H() * 0.3 : 1);
    m.balles.push({ x: sx, y: sy, px: sx, py: sy, vx: Math.cos(an) * v + (tireur.vx || 0) * 0.5, vy: Math.sin(an) * v + (tireur.vy || 0) * 0.5, vie: a.roquette ? 3 : 0.9, degats: a.degats, tireur, arme: tireur.arme, roquette: !!a.roquette, rayon: a.rayon || 0 });
  }
  tireur.recul = a.recul;
  // douille éjectée sur le côté
  if (!a.roquette) m.particules.push({ type: 'douille', x: tireur.x, y: tireur.y, vx: Math.cos(ang + 1.6) * 60 + (H() - 0.5) * 30, vy: Math.sin(ang + 1.6) * 60 + (H() - 0.5) * 30, vie: 2.5, max: 2.5, rot: H() * 6 });
  m.lumieres.push({ x: sx, y: sy, r: 46, c: 'os', i: 1, vie: 0.05 });
  m.eclats.push({ x: sx, y: sy, ang, vie: 0.05, taille: a.plombs ? 5 : 3 });
  return { x: sx, y: sy, arme: tireur.arme, bruit: a.bruit };
}

// le trajet d'une balle : on avance par petits pas, mur ou cible
export function avancerBalle(b, dt) {
  const pas = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vy) * dt / 4));
  b.px = b.x; b.py = b.y;
  for (let i = 0; i < pas; i++) {
    const nx = b.x + b.vx * dt / pas, ny = b.y + b.vy * dt / pas;
    if (solideCase(Math.floor(nx / TS), Math.floor(ny / TS))) { b.mur = true; return 'mur'; }
    b.x = nx; b.y = ny;
  }
  b.vie -= dt;
  return b.vie <= 0 ? 'fin' : null;
}

// la balle touche-t-elle ce cercle pendant son dernier pas ?
export function segmentCercle(x1, y1, x2, y2, cx, cy, r) {
  const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
  let t = l2 ? ((cx - x1) * dx + (cy - y1) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  const px = x1 + dx * t - cx, py = y1 + dy * t - cy;
  return px * px + py * py <= r * r;
}
