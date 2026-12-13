/* Clavier et souris. On lit la position physique des touches (event.code) :
   ZQSD sur un clavier AZERTY et WASD sur un QWERTY tombent au même endroit, sans réglage.
   Pour l'affichage, on devine la disposition (Z ou W). */
const bas = new Set(), appuis = new Set();
export const souris = { x: 0, y: 0, bas: false, clic: false, droit: false, molette: 0, bouge: false };
export let disposition = /^fr/i.test(navigator.language || '') ? 'azerty' : 'qwerty';

const ACTIONS = {
  haut: ['KeyW', 'ArrowUp'], bas: ['KeyS', 'ArrowDown'], gauche: ['KeyA', 'ArrowLeft'], droite: ['KeyD', 'ArrowRight'],
  frein: ['Space'], courir: ['ShiftLeft', 'ShiftRight'], vehicule: ['KeyF'], agir: ['KeyE'],
  recharger: ['KeyR'], pause: ['Escape', 'KeyP'], carte: ['Tab'], telephone: ['KeyT'], klaxon: ['KeyH'],
  compagnon: ['KeyC'], armeSuivante: ['KeyX'], radio: ['KeyR'], tir: ['ControlLeft'], passer: ['Space', 'Enter', 'KeyE'],
  arme1: ['Digit1'], arme2: ['Digit2'], arme3: ['Digit3'], arme4: ['Digit4'], arme5: ['Digit5'], arme6: ['Digit6']
};
const JEU = new Set(Object.values(ACTIONS).flat());

export function initEntree(toile) {
  if (navigator.keyboard && navigator.keyboard.getLayoutMap) {
    navigator.keyboard.getLayoutMap().then((m) => { const w = m.get('KeyW'); if (w) disposition = w.toLowerCase() === 'z' ? 'azerty' : 'qwerty'; }).catch(() => {});
  }
  window.addEventListener('keydown', (e) => {
    if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (e.code === 'KeyW' && e.key) disposition = e.key.toLowerCase() === 'z' ? 'azerty' : e.key.toLowerCase() === 'w' ? 'qwerty' : disposition;
    if (JEU.has(e.code)) e.preventDefault();
    if (!bas.has(e.code)) appuis.add(e.code);
    bas.add(e.code);
  });
  window.addEventListener('keyup', (e) => { bas.delete(e.code); });
  window.addEventListener('blur', () => { bas.clear(); souris.bas = false; });
  const pos = (e) => { souris.x = e.clientX; souris.y = e.clientY; souris.bouge = true; };
  toile.addEventListener('mousemove', pos);
  toile.addEventListener('mousedown', (e) => { pos(e); if (e.button === 0) { souris.bas = true; souris.clic = true; } if (e.button === 2) souris.droit = true; });
  window.addEventListener('mouseup', (e) => { if (e.button === 0) souris.bas = false; if (e.button === 2) souris.droit = false; });
  toile.addEventListener('contextmenu', (e) => e.preventDefault());
  toile.addEventListener('wheel', (e) => { souris.molette += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
}

export const E = {
  tient(a) { for (const c of ACTIONS[a]) if (bas.has(c)) return true; return false; },
  vient(a) { for (const c of ACTIONS[a]) if (appuis.has(c)) return true; return false; },
  touche(code) { return appuis.has(code); },
  // une touche lue hors simulation (menus) : on la consomme pour ne pas la relire à l'image suivante
  consommer(...codes) { for (const c of codes) appuis.delete(c); },
  fin() { appuis.clear(); souris.clic = false; souris.molette = 0; },
  relacher() { bas.clear(); appuis.clear(); souris.bas = false; },
  // pour les essais automatisés
  simuler(code, etat) { if (etat) { if (!bas.has(code)) appuis.add(code); bas.add(code); } else bas.delete(code); }
};

// le nom à afficher pour une action, selon le clavier
export function nomTouche(a) {
  const az = disposition === 'azerty';
  return {
    haut: az ? 'Z' : 'W', gauche: az ? 'Q' : 'A', bas: 'S', droite: 'D', deplacer: az ? 'ZQSD' : 'WASD',
    vehicule: 'F', agir: 'E', recharger: 'R', radio: 'R', frein: 'Espace', courir: 'Maj', carte: 'Tab', telephone: 'T',
    pause: 'Échap', klaxon: 'H', compagnon: 'C', armeSuivante: 'X', tir: 'clic'
  }[a] || a;
}
