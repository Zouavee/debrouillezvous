/* Où l'on peut vraiment aller. La carte ne bouge pas : on calcule une fois, depuis la place Jean-Jaurès, toutes
   les cases qu'un piéton peut atteindre (portes comprises), et toutes celles qu'une voiture peut atteindre.
   Les missions s'en servent pour ne jamais faire apparaître une cible, un objet ou un repère dans un endroit
   muré ; le contrôle qualité s'en sert pour vérifier chaque destination. */
import { L, HT, TS, lieux, solideCase, tuile, roulable } from './carte.js';

let aPied = null, enVoiture = null;
function inonder(ok) {
  const vu = new Uint8Array(L * HT);
  const d = [Math.floor(lieux.jeanJaures.x / TS), Math.floor(lieux.jeanJaures.y / TS)];
  const f = [d]; vu[d[1] * L + d[0]] = 1;
  while (f.length) {
    const [x, y] = f.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= L || ny >= HT) continue;
      const k = ny * L + nx;
      if (vu[k] || !ok(nx, ny)) continue;
      vu[k] = 1; f.push([nx, ny]);
    }
  }
  return vu;
}
function cartes() {
  if (!aPied) {
    aPied = inonder((x, y) => !solideCase(x, y));
    enVoiture = inonder((x, y) => !solideCase(x, y) && roulable(tuile(x, y)));
  }
}
export function accessible(px, py, voiture = false) {
  cartes();
  const x = Math.floor(px / TS), y = Math.floor(py / TS);
  if (x < 0 || y < 0 || x >= L || y >= HT) return false;
  return !!(voiture ? enVoiture : aPied)[y * L + x];
}
// le point atteignable le plus proche (le point lui-même s'il l'est) ; null si rien dans un rayon de 16 cases
export function pointAccessible(p, voiture = false) {
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return p;
  if (accessible(p.x, p.y, voiture)) return p;
  const tx = Math.floor(p.x / TS), ty = Math.floor(p.y / TS);
  for (let r = 1; r <= 16; r++) {
    let meilleur = null, md = 1e9;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = (tx + dx + 0.5) * TS, y = (ty + dy + 0.5) * TS;
      if (!accessible(x, y, voiture)) continue;
      const d = Math.hypot(x - p.x, y - p.y);
      if (d < md) { md = d; meilleur = { ...p, x, y }; }
    }
    if (meilleur) return meilleur;
  }
  return null;
}
