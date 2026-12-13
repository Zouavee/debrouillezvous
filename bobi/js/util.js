/* Outils communs : maths, hasard reproductible. */
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
export function angleDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
export function approche(v, cible, pas) {
  return v < cible ? Math.min(cible, v + pas) : Math.max(cible, v - pas);
}

// mulberry32 : le même germe donne toujours la même ville
export function hasard(germe) {
  let s = germe >>> 0;
  const f = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.ent = (a, b) => a + Math.floor(f() * (b - a + 1));
  f.choix = (l) => l[Math.floor(f() * l.length)];
  f.si = (p) => f() < p;
  f.entre = (a, b) => a + f() * (b - a);
  return f;
}
export const H = hasard((Date.now() ^ 0x15) >>> 0);

// petite empreinte pour dériver des germes de coordonnées
export function graine(a, b, c = 0) {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}
