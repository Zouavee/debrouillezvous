/* BOBI : le billard des bars de Tours.
   Une table vue de dessus, quatre billes chacun, la noire en dernier. La partie s'ouvre
   par-dessus le jeu, se joue à la souris (ou au clavier) contre un habitué piloté par
   l'ordinateur, puis se démonte et rend la main : fin({ gagne, abandon }).
   Règles de bar : tu as les pleines (vertes), lui les rayées. Tu rejoues tant que tu
   empoches une des tiennes. Faute (blanche en poche, mauvaise bille touchée en premier,
   rien touché) : l'autre a la bille en main, où il veut. La noire se joue en dernier ;
   empochée trop tôt, ou avec une faute, la partie est perdue. */
import { ecrire } from './pixel.js';

/* ---------- La table (unités : pixels logiques) ---------- */
const LW = 480, LH = 270;
const R = 5, D = 2 * R;
const X0 = 40, X1 = 440, Y0 = 46, Y1 = 246;
const XM = (X0 + X1) / 2, YM = (Y0 + Y1) / 2;
const COIN = 17, MILIEU = 10, MACHOIRE = 9;    // ouvertures des poches
const PAS = 1 / 60, SOUS = 8;                  // pas fixe, sous-pas de physique
const FROT = 90, TRAINEE = 0.2;                // roulement : freinage constant et proportionnel
const GLISSE = 800;                            // glissement : la rotation rattrape la vitesse
const E_BANDE = 0.76, E_BILLE = 0.96;
const VMAX = 760, VCASSE = 1800, LIGNE = 84;  // la casse a droit à plus de force
const ECART = D + 0.05;                        // billes du triangle, presque jointives
const PIED = { x: X0 + 290 + 2 * ECART * Math.sqrt(3) / 2, y: YM };
const DEPART = { x: X0 + 100, y: YM };
const S2 = Math.SQRT1_2;

// x, y, r : la poche (capture) ; nx, ny : vers où elle avale ; ax, ay : où l'ordinateur envoie la bille
const POCHES = [
  { x: X0 - 3, y: Y0 - 3, r: 10, nx: -S2, ny: -S2, ax: X0 - 2, ay: Y0 - 2 },
  { x: XM, y: Y0 - 6, r: 9, nx: 0, ny: -1, ax: XM, ay: Y0 - 4, cote: true },
  { x: X1 + 3, y: Y0 - 3, r: 10, nx: S2, ny: -S2, ax: X1 + 2, ay: Y0 - 2 },
  { x: X0 - 3, y: Y1 + 3, r: 10, nx: -S2, ny: S2, ax: X0 - 2, ay: Y1 + 2 },
  { x: XM, y: Y1 + 6, r: 9, nx: 0, ny: 1, ax: XM, ay: Y1 + 4, cote: true },
  { x: X1 + 3, y: Y1 + 3, r: 10, nx: S2, ny: S2, ax: X1 + 2, ay: Y1 + 2 }
];

// les bandes : des segments (le nez des bandes et les mâchoires des poches)
const BANDES = [];
function bande(ax, ay, bx, by) { BANDES.push({ ax, ay, bx, by, ex: bx - ax, ey: by - ay, l2: (bx - ax) ** 2 + (by - ay) ** 2 }); }
bande(X0 + COIN, Y0, XM - MILIEU, Y0); bande(XM + MILIEU, Y0, X1 - COIN, Y0);
bande(X0 + COIN, Y1, XM - MILIEU, Y1); bande(XM + MILIEU, Y1, X1 - COIN, Y1);
bande(X0, Y0 + COIN, X0, Y1 - COIN); bande(X1, Y0 + COIN, X1, Y1 - COIN);
for (const [cx, cy, sx, sy] of [[X0, Y0, 1, 1], [X1, Y0, -1, 1], [X0, Y1, 1, -1], [X1, Y1, -1, -1]]) {
  bande(cx + sx * COIN, cy, cx + sx * (COIN - MACHOIRE), cy - sy * MACHOIRE);
  bande(cx, cy + sy * COIN, cx - sx * MACHOIRE, cy + sy * (COIN - MACHOIRE));
}
for (const [y, s] of [[Y0, -1], [Y1, 1]]) {
  bande(XM - MILIEU, y, XM - MILIEU + 2, y + s * MACHOIRE);
  bande(XM + MILIEU, y, XM + MILIEU - 2, y + s * MACHOIRE);
}

const EFFETS = [
  { nom: 'RETRO FORT', e: -3 }, { nom: 'RETRO', e: -2.2 }, { nom: 'ARRET', e: -1.6 },
  { nom: 'NORMAL', e: 0 }, { nom: 'COULE', e: 0.8 }
];
const NORMAL = 3;

/* ---------- Ce que dit l'adversaire ---------- */
const REPLIQUES = {
  debut: [
    'Une partie. Le perdant paie la tournée. Et s\'il a pas de quoi, il paie la suivante.',
    'Table de bar, règles de bar. Si tu triches, je triche mieux. Je suis là depuis plus longtemps.',
    'La table penche vers la porte. Je te le dis parce que tu le verrais de toute façon.',
    'J\'ai perdu mon appart sur cette table, en 2017. Je viens le récupérer. Un peu tous les soirs.',
    'Vas-y, casse. Fort. Ça fait du bien de casser un truc qui se répare.',
    'Craie ? Tiens. Elle est usée. Comme tout, ici.',
    'Tu casses. Moi j\'ai cassé assez de choses dans ma vie.'
  ],
  ilEmpoche: [
    'Dans le trou.', 'Et une.', 'Propre.', 'Tu vois ? La table m\'aime bien.',
    'Celle-là, je la voyais depuis le début de la soirée.', 'Je m\'entraîne tous les soirs depuis quinze ans. Ma femme appelle ça autrement.',
    'Je vise mieux que mon banquier. Lui, il vise que moi.'
  ],
  ilRate: [
    'Merde.', 'C\'est la bière. C\'est toujours la bière.', 'La table penche. Je t\'avais dit qu\'elle penchait.',
    'J\'ai visé celle d\'à côté. Exprès. Non.', 'Quelqu\'un m\'a parlé pendant que je tirais. Non ? J\'ai cru.', 'Correction technique.'
  ],
  tuEmpoches: [
    'Pas mal.', 'T\'as appris où, toi ? En prison ou en école de commerce ?', 'D\'accord. D\'accord. Je note.',
    'Coup de chance. Les riches appellent ça du talent.', 'Profite. Ici, rien ne dure.', 'Ma mère aurait applaudi. Elle applaudissait tout, remarque.'
  ],
  tuRates: [
    'Belle bande. Inutile, mais belle.', 'Ah.', 'Ça arrive. Surtout à toi.',
    'Tu tires comme on rembourse : à côté.', 'Prends ton temps, la prochaine fois. Pas trop quand même.', 'Elle a eu peur, ta bille.'
  ],
  tuFautes: [
    'Faute. Merci pour le cadeau.', 'Bille en main. Comme un huissier : je me sers.', 'La blanche en poche. Elle aussi, elle se barre.',
    'T\'as la main qui tremble. C\'est la fin du mois ?', 'Faute. Je dis rien. Je souris, c\'est tout.'
  ],
  ilFaute: ['Merde. Même la blanche démissionne.', 'Faute. Je conteste, mais pas fort.', 'Vas-y, sers-toi. Tout le monde se sert, de toute façon.', 'Je l\'ai pas fait exprès. Je te jure. Enfin, fais-en ce que tu veux.'],
  noire: ['Plus que la noire.', 'La noire. Elle a l\'air calme. Elle ment.', 'Il me reste la noire. À la fin du mois, il reste toujours un truc noir.'],
  ilGagne: ['Allez, paie. Tout le monde paie, à la fin.', 'Rien de personnel.', 'Reviens quand tu veux. J\'ai toujours besoin d\'argent.', 'Merci pour la partie. Et pour le reste.'],
  ilPerd: ['Prends-la. Elle était à crédit, de toute façon.', 'Bien joué. Tu le dis à personne.', 'Encore une ? Non. T\'as raison, il est tard. Il est toujours tard.', 'D\'accord. Je paie. Avec le sourire, c\'est tout ce que j\'ai en liquide.'],
  noireTot: ['La noire avant l\'heure. Ça arrive aux meilleurs. Là, c\'est toi.', 'Trop tôt, la noire. Même la Bourse attend la clôture.', 'Ah non. La noire, c\'est à la fin. Tout le monde sait ça.'],
  saNoireTot: ['Non. Non non non. Elle a glissé.', 'Elle est partie toute seule. Comme ma retraite.', 'J\'ai rien vu. Toi non plus ? Bon. T\'as gagné.'],
  attente: ['Tu vises ou tu médites ?', 'Le bar ferme à 2 h. En théorie.', 'Prends ton temps. Les intérêts, eux, courent.', 'Tu veux que je sorte fumer, le temps que tu te décides ?', 'On est pas à la Bourse, tu peux tirer sans réfléchir.']
};

/* ---------- Teintes des billes : ombre, base, clair, reflet ---------- */
const RGB = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const TEINTES = {
  blanche: { corps: ['#96938b', '#cecbc3', '#ebe8e1', '#fffffc'].map(RGB), motif: ['#5a5c61', '#74767b', '#8c8e93', '#b8b5ae'].map(RGB), dans: (z) => z > 0.94 },
  noire: { corps: ['#020203', '#141518', '#2b2d31', '#a09e98'].map(RGB), motif: ['#9a9890', '#cecbc3', '#ebe8e1', '#fffffc'].map(RGB), dans: (z) => z > 0.8 },
  pleine: { corps: ['#0e6e2a', '#24c450', '#3dff6b', '#cdffd7'].map(RGB), motif: ['#041209', '#0b2a15', '#123c20', '#3c6e4b'].map(RGB), dans: (z) => z > 0.82 },
  rayee: { corps: ['#34363a', '#5a5c61', '#74767b', '#b8b5ae'].map(RGB), motif: ['#96938b', '#cecbc3', '#ebe8e1', '#fffffc'].map(RGB), dans: (z) => Math.abs(z) < 0.45 }
};
const LUM = (() => { const l = Math.hypot(-0.45, -0.55, 0.7); return [-0.45 / l, -0.55 / l, 0.7 / l]; })();

/* ---------- Petits outils ---------- */
const hasard = (a, b) => a + Math.random() * (b - a);
const pioche = (l) => l[Math.floor(Math.random() * l.length)];
function gauss() { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
function melanger(l) { for (let i = l.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [l[i], l[k]] = [l[k], l[i]]; } return l; }
const angleEcart = (a, b) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };
// la police pixel ne connaît ni les accents ni grand-chose d'autre
function pourPixel(t) {
  return String(t).toUpperCase().replace(/Œ/g, 'OE').replace(/Æ/g, 'AE').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[’`]/g, '\'').replace(/[^A-Z0-9 .:\-+%/!?€,']/g, ' ');
}
const largeur = (t, n = 1) => (t.length * 4 - 1) * n;

/* ---------- La physique (pure : sert au jeu et aux calculs de l'ordinateur) ---------- */
function nouvelleBille(sorte, x, y) { return { sorte, x, y, vx: 0, vy: 0, sx: 0, sy: 0, sur: true }; }

// un sous-pas : glissement, roulement, bandes, chocs, poches. ev(type, a, b, force) raconte ce qui arrive
function avancer(billes, dt, ev) {
  const n = billes.length;
  for (let i = 0; i < n; i++) {
    const b = billes[i];
    if (!b.sur) continue;
    // (vx, vy) : vitesse du centre ; (sx, sy) : vitesse qu'imposerait la rotation seule.
    // Tant qu'elles diffèrent, la bille glisse et le tapis les rapproche (2/7 contre 5/7).
    let dx = b.vx - b.sx, dy = b.vy - b.sy;
    const dl = Math.hypot(dx, dy);
    const glisse = dl > 0.5;
    if (glisse) {
      const a = Math.min(dl, GLISSE * dt) / dl;
      dx *= a; dy *= a;
      b.vx -= dx * 2 / 7; b.vy -= dy * 2 / 7; b.sx += dx * 5 / 7; b.sy += dy * 5 / 7;
    }
    const v = Math.hypot(b.vx, b.vy);
    if (v > 0) {
      const k = Math.max(0, v - (FROT + TRAINEE * v) * dt) / v;
      b.vx *= k; b.vy *= k;
    }
    if (!glisse) { b.sx = b.vx; b.sy = b.vy; }
    if (Math.abs(b.vx) + Math.abs(b.vy) < 2 && Math.abs(b.sx) + Math.abs(b.sy) < 2) { b.vx = b.vy = b.sx = b.sy = 0; continue; }
    b.x += b.vx * dt; b.y += b.vy * dt;
  }
  // bandes : seulement pour les billes près du bord
  for (let i = 0; i < n; i++) {
    const b = billes[i];
    if (!b.sur || (b.x > X0 + R + 1 && b.x < X1 - R - 1 && b.y > Y0 + R + 1 && b.y < Y1 - R - 1)) continue;
    for (const s of BANDES) {
      let t = ((b.x - s.ax) * s.ex + (b.y - s.ay) * s.ey) / s.l2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = s.ax + s.ex * t, py = s.ay + s.ey * t;
      let nx = b.x - px, ny = b.y - py;
      const d2 = nx * nx + ny * ny;
      if (d2 >= R * R || d2 === 0) continue;
      const d = Math.sqrt(d2);
      nx /= d; ny /= d;
      b.x = px + nx * R; b.y = py + ny * R;
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) {
        b.vx -= (1 + E_BANDE) * vn * nx; b.vy -= (1 + E_BANDE) * vn * ny;
        const sn = b.sx * nx + b.sy * ny;
        if (sn < 0) { b.sx -= (1 + E_BANDE) * sn * nx; b.sy -= (1 + E_BANDE) * sn * ny; }
        if (ev) ev('bande', b, null, -vn);
      }
    }
  }
  // chocs entre billes : masses égales, on échange la composante normale
  for (let i = 0; i < n; i++) {
    const a = billes[i];
    if (!a.sur) continue;
    for (let j = i + 1; j < n; j++) {
      const b = billes[j];
      if (!b.sur) continue;
      const dx = b.x - a.x; if (dx > D || dx < -D) continue;
      const dy = b.y - a.y; if (dy > D || dy < -D) continue;
      const d2 = dx * dx + dy * dy;
      if (d2 >= D * D || d2 === 0) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, rec = (D - d) / 2;
      a.x -= nx * rec; a.y -= ny * rec; b.x += nx * rec; b.y += ny * rec;
      const vr = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (vr < 0) {
        const imp = -(1 + E_BILLE) * vr / 2;
        a.vx -= imp * nx; a.vy -= imp * ny; b.vx += imp * nx; b.vy += imp * ny;
        if (ev) ev('choc', a, b, -vr);
      }
    }
  }
  // poches (et filet de sécurité : une bille sortie de la table finit dans la poche la plus proche)
  for (let i = 0; i < n; i++) {
    const b = billes[i];
    if (!b.sur) continue;
    let p = null;
    for (const q of POCHES) { const dx = b.x - q.x, dy = b.y - q.y; if (dx * dx + dy * dy < q.r * q.r) { p = q; break; } }
    if (!p && (b.x < X0 - 13 || b.x > X1 + 13 || b.y < Y0 - 13 || b.y > Y1 + 13)) {
      let m = Infinity;
      for (const q of POCHES) { const d = Math.hypot(b.x - q.x, b.y - q.y); if (d < m) { m = d; p = q; } }
    }
    if (p) { b.sur = false; b.vx = b.vy = b.sx = b.sy = 0; if (ev) ev('poche', b, p, 0); }
  }
}
const arretees = (billes) => billes.every((b) => !b.sur || (b.vx === 0 && b.vy === 0 && b.sx === 0 && b.sy === 0));
function frapper(blanche, angle, vitesse, effet) {
  blanche.vx = Math.cos(angle) * vitesse; blanche.vy = Math.sin(angle) * vitesse;
  blanche.sx = blanche.vx * (1 + effet); blanche.sy = blanche.vy * (1 + effet);
}

/* ---------- L'arbitre ---------- */
const autreFamille = (f) => (f === 'pleine' ? 'rayee' : 'pleine');
function arbitrer(coup, famille, restantsAvant, casse) {
  const cible = restantsAvant > 0 ? famille : 'noire';
  const raison = coup.blanche ? 'blanche' : !coup.premier ? 'rien' : (!casse && coup.premier !== cible) ? 'mauvaise' : null;
  const faute = !!raison;
  const noire = coup.empochees.includes('noire');
  const miennes = coup.empochees.filter((s) => s === famille).length;
  const siennes = coup.empochees.filter((s) => s === autreFamille(famille)).length;
  let issue = null;
  if (noire && !casse) issue = restantsAvant > 0 || faute ? 'perd' : 'gagne';
  return { faute, raison, noire, miennes, siennes, issue, rejoue: !issue && !faute && miennes > 0, noireTot: noire && !casse && restantsAvant > 0 };
}

/* ---------- L'ordinateur : il essaie des coups en pensée, garde le meilleur, puis tremble ---------- */
const copier = (billes) => billes.map((b) => ({ sorte: b.sorte, x: b.x, y: b.y, vx: 0, vy: 0, sx: 0, sy: 0, sur: b.sur }));
function simuler(base, angle, vitesse, effet) {
  const c = copier(base), bl = c[0];
  frapper(bl, angle, vitesse, effet);
  const coup = { premier: null, empochees: [], blanche: false };
  const ev = (type, a, b) => {
    if (type === 'choc') { if (!coup.premier) { if (a === bl) coup.premier = b.sorte; else if (b === bl) coup.premier = a.sorte; } }
    else if (type === 'poche') { if (a === bl) coup.blanche = true; else coup.empochees.push(a.sorte); }
  };
  for (let k = 0; k < 60 * SOUS * 14; k++) { avancer(c, PAS / SOUS, ev); if ((k & 7) === 7 && arretees(c)) break; }
  coup.billes = c;
  return coup;
}
// le chemin de a vers b est-il libre pour une bille ?
function libre(billes, ax, ay, bx, by, sauf) {
  const ex = bx - ax, ey = by - ay, l2 = ex * ex + ey * ey || 1;
  for (const o of billes) {
    if (!o.sur || sauf.includes(o)) continue;
    let t = ((o.x - ax) * ex + (o.y - ay) * ey) / l2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    if (Math.hypot(o.x - ax - ex * t, o.y - ay - ey * t) < D - 0.3) return false;
  }
  return true;
}
const approcheOk = (p, ux, uy) => ux * p.nx + uy * p.ny > (p.cote ? 0.6 : 0.3);
function placeValide(billes, x, y) {
  if (x < X0 + R + 0.5 || x > X1 - R - 0.5 || y < Y0 + R + 0.5 || y > Y1 - R - 0.5) return false;
  for (let i = 1; i < billes.length; i++) { const o = billes[i]; if (o.sur && Math.hypot(o.x - x, o.y - y) < D + 0.5) return false; }
  return true;
}
// les coups qui mettent une bille visée dans une poche (méthode de la bille fantôme)
function coupsPossibles(base, cible, depuis) {
  const bl = depuis || base[0], out = [];
  for (const t of base) {
    if (!t.sur || t.sorte !== cible) continue;
    for (const p of POCHES) {
      let ux = p.ax - t.x, uy = p.ay - t.y;
      const lp = Math.hypot(ux, uy); ux /= lp; uy /= lp;
      if (!approcheOk(p, ux, uy)) continue;
      const gx = t.x - ux * D, gy = t.y - uy * D;
      if (gx < X0 + R - 1 || gx > X1 - R + 1 || gy < Y0 + R - 1 || gy > Y1 - R + 1) continue;
      let vx = gx - bl.x, vy = gy - bl.y;
      const lv = Math.hypot(vx, vy);
      if (lv < 1) continue;
      vx /= lv; vy /= lv;
      const cos = vx * ux + vy * uy;
      if (cos < 0.17) continue;
      const ouvert = libre(base, bl.x, bl.y, gx, gy, [base[0], t]) && libre(base, t.x, t.y, p.ax, p.ay, [base[0], t]);
      out.push({ angle: Math.atan2(vy, vx), cos, t, p, lv, lp, ouvert, note: (ouvert ? 1 : 0.25) * cos * cos / (1 + lv / 260 + lp / 180) * (p.cote ? 0.8 : 1) });
    }
  }
  return out.sort((a, b) => b.note - a.note);
}
function noter(r, coup, famille) {
  if (r.issue === 'gagne') return 1000;
  if (r.issue === 'perd') return -1000;
  let n = r.miennes * 100 - r.siennes * 30 - (r.faute ? 120 : 0);
  // la suite : ce qui reste de jouable depuis là où s'arrête la blanche
  if (!r.faute) {
    const reste = coup.billes.filter((b) => b.sur && b.sorte === famille).length;
    const suiv = coupsPossibles(coup.billes, reste > 0 ? famille : 'noire').filter((c) => c.ouvert && c.cos > 0.55);
    n += Math.min(3, suiv.length) * (r.rejoue ? 12 : -6);
  }
  return n + Math.random() * 2;
}
function choisirPlace(base, famille, niveau) {
  const reste = base.filter((b) => b.sur && b.sorte === famille).length;
  const cible = reste > 0 ? famille : 'noire';
  let mieux = null, note = -Infinity;
  for (const t of base) {
    if (!t.sur || t.sorte !== cible) continue;
    for (const p of POCHES) {
      let ux = p.ax - t.x, uy = p.ay - t.y;
      const lp = Math.hypot(ux, uy); ux /= lp; uy /= lp;
      if (!approcheOk(p, ux, uy) || !libre(base, t.x, t.y, p.ax, p.ay, [base[0], t])) continue;
      for (const recul of [30, 48, 72]) {
        const x = t.x - ux * (D + recul) + gauss() * 6 * (1 - niveau), y = t.y - uy * (D + recul) + gauss() * 6 * (1 - niveau);
        if (!placeValide(base, x, y) || !libre(base, x, y, t.x - ux * D, t.y - uy * D, [base[0], t])) continue;
        const n = 1 / (lp + 50) - recul * 0.00008 + Math.random() * 0.004 * (1 - niveau);
        if (n > note) { note = n; mieux = { x, y }; }
      }
    }
  }
  for (let k = 0; !mieux && k < 400; k++) { const x = hasard(X0 + 20, X1 - 20), y = hasard(Y0 + 20, Y1 - 20); if (placeValide(base, x, y)) mieux = { x, y }; }
  return mieux || { x: DEPART.x, y: DEPART.y };
}
// réfléchir sans geler l'image : un générateur qui rend la main après chaque essai
function* reflechir(billes, famille, niveau, enMain, casse) {
  const base = copier(billes);
  let place = null;
  if (enMain) { place = choisirPlace(base, famille, niveau); base[0].x = place.x; base[0].y = place.y; base[0].sur = true; }
  const restants = base.filter((b) => b.sur && b.sorte === famille).length;
  const cible = restants > 0 ? famille : 'noire';
  const essais = [];
  const essayer = (angle, vitesse, effet) => {
    const coup = simuler(base, angle, vitesse, effet);
    const r = arbitrer(coup, famille, restants, casse);
    essais.push({ angle, vitesse, effet, note: noter(r, coup, famille) });
  };
  const cands = coupsPossibles(base, cible).slice(0, 12);
  for (const c of cands) {
    for (const f of [0.3, 0.45, 0.65, 0.9]) { essayer(c.angle, f * VMAX, 0); yield; }
    if (c.cos > 0.95) { for (const f of [0.45, 0.65]) { essayer(c.angle, f * VMAX, EFFETS[2].e); yield; } }
  }
  // rien ne rentre ? au moins toucher une des siennes, franchement
  for (const t of base) {
    if (!t.sur || t.sorte !== cible) continue;
    const a = Math.atan2(t.y - base[0].y, t.x - base[0].x);
    for (const da of [0, 0.06, -0.06]) for (const f of [0.35, 0.6]) { essayer(a + da, f * VMAX, 0); yield; }
  }
  essais.sort((a, b) => b.note - a.note);
  let choix = essais[0] || { angle: Math.random() * 6.28, vitesse: 300, effet: 0 };
  // un habitué moyen ne choisit pas toujours le meilleur coup
  if (essais.length > 2 && Math.random() < 0.45 * (1 - niveau)) choix = essais[1 + Math.floor(Math.random() * 2)];
  return { place, angle: choix.angle, vitesse: choix.vitesse, effet: choix.effet, note: choix.note };
}
// la main qui tremble : l'erreur de visée dépend du niveau
function trembler(choix, niveau) {
  const sigma = 0.0015 + 0.022 * Math.pow(1 - niveau, 1.3);
  return {
    angle: choix.angle + gauss() * sigma,
    vitesse: Math.max(60, Math.min(VMAX, choix.vitesse * (1 + gauss() * 0.09 * (1 - niveau)))),
    effet: choix.effet
  };
}

/* ---------- Le son : quelques bips de synthèse, un contexte créé au premier geste ---------- */
let ac = null, sortie = null, souffleBuf = null;
const muet = () => { try { return localStorage.getItem('bobi-son') === '0'; } catch (e) { return false; } };
function reveillerSon() {
  if (muet()) return;
  if (!ac) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    ac = new C();
    sortie = ac.createGain(); sortie.gain.value = 0.3; sortie.connect(ac.destination);
    souffleBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = souffleBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume();
}
function bip(freq, duree, vol, type = 'square', glisse = 0, retard = 0) {
  if (!ac || ac.state !== 'running' || muet()) return;
  const t = ac.currentTime + retard, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (glisse) o.frequency.exponentialRampToValueAtTime(glisse, t + duree);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + duree);
  o.connect(g); g.connect(sortie); o.start(t); o.stop(t + duree + 0.02);
}
function souffle(duree, freq, q, vol, type = 'bandpass', retard = 0) {
  if (!ac || ac.state !== 'running' || muet()) return;
  const t = ac.currentTime + retard, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = souffleBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + duree);
  s.connect(f); f.connect(g); g.connect(sortie); s.start(t, Math.random() * 0.5); s.stop(t + duree + 0.02);
}
const derniersSons = {};
function son(nom, force = 1) {
  if (!ac) return;
  const t = performance.now();
  if (derniersSons[nom] && t - derniersSons[nom] < 18) return;
  derniersSons[nom] = t;
  const k = Math.max(0.05, Math.min(1, force));
  switch (nom) {
    case 'choc': bip(1900 + Math.random() * 500, 0.02, 0.22 * k, 'square'); souffle(0.02, 5000, 1, 0.12 * k, 'highpass'); break;
    case 'bande': bip(105, 0.07, 0.25 * k, 'sine', 70); souffle(0.05, 400, 0.8, 0.15 * k, 'lowpass'); break;
    case 'poche': bip(240, 0.12, 0.2, 'triangle', 90); souffle(0.16, 600, 0.8, 0.12, 'lowpass', 0.05); bip(140, 0.08, 0.12, 'sine', 70, 0.14); break;
    case 'queue': souffle(0.04, 2600, 1.4, 0.3 * k + 0.05); bip(640, 0.025, 0.12 * k + 0.03, 'square'); break;
    case 'faute': bip(196, 0.22, 0.12, 'triangle'); bip(147, 0.32, 0.12, 'triangle', 0, 0.16); break;
    case 'tour': bip(880, 0.05, 0.06, 'square'); break;
    case 'gagne': [392, 523, 659, 784].forEach((f, i) => bip(f, 0.32, 0.1, 'triangle', 0, i * 0.11)); break;
    case 'perd': [392, 370, 349, 262].forEach((f, i) => bip(f, 0.4, 0.11, 'triangle', 0, i * 0.17)); break;
    case 'texte': bip(2200 + Math.random() * 300, 0.015, 0.025, 'square'); break;
    case 'clic': bip(660, 0.04, 0.08, 'square'); break;
  }
}

/* ---------- Dessin en pixels ---------- */
function disque(ctx, cx, cy, r) {
  for (let y = Math.floor(cy - r); y <= cy + r; y++)
    for (let x = Math.floor(cx - r); x <= cx + r; x++) { const dx = x + 0.5 - cx, dy = y + 0.5 - cy; if (dx * dx + dy * dy <= r * r) ctx.fillRect(x, y, 1, 1); }
}
function anneau(ctx, cx, cy, r) {
  for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++)
    for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) { const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); if (Math.abs(d - r) < 0.5) ctx.fillRect(x, y, 1, 1); }
}
function polygone(ctx, pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  for (let y = Math.floor(y0); y <= y1; y++)
    for (let x = Math.floor(x0); x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5;
      let dedans = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) dedans = !dedans;
      }
      if (dedans) ctx.fillRect(x, y, 1, 1);
    }
}
function trait(ctx, x0, y0, x1, y1, pointille = 0, decal = 0) {
  const dx = x1 - x0, dy = y1 - y0, n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
  for (let i = 0; i <= n; i++) {
    if (pointille && (i + decal) % pointille >= pointille / 2) continue;
    ctx.fillRect(Math.round(x0 + dx * i / n), Math.round(y0 + dy * i / n), 1, 1);
  }
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const toile = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// la table, dessinée une fois : sol du bar, cadre, tapis éclairé par la lampe, poches, mouches
function dessinerTable() {
  const c = toile(LW, LH), x = c.getContext('2d');
  const SOL = ['#020203', '#060607', '#0b0c0e', '#101114'].map(RGB);
  const TAPIS = ['#04140a', '#071d0e', '#0b2a15', '#0e3419', '#123e1f', '#16482a'].map(RGB);
  const CADRE = RGB('#141518'), GRAIN = RGB('#18191d'), BORD = RGB('#2b2d31'), NUIT = RGB('#020203'), BAS = RGB('#0d0e10');
  const ton = (liste, lum, px, py) => { const n = liste.length - 1, v = Math.max(0, Math.min(n, lum * n)), b = Math.floor(v); return liste[Math.min(n, b + ((v - b) * 16 > BAYER[(py & 3) * 4 + (px & 3)] ? 1 : 0))]; };
  const img = x.createImageData(LW, LH), d = img.data;
  const cx0 = X0 - 16, cx1 = X1 + 16, cy0 = Y0 - 16, cy1 = Y1 + 16;
  for (let py = 0; py < LH; py++)
    for (let px = 0; px < LW; px++) {
      let col;
      if (px >= X0 - 5 && px < X1 + 5 && py >= Y0 - 5 && py < Y1 + 5) {
        // le tapis, plus clair sous la lampe
        col = ton(TAPIS, Math.max(0, 1 - Math.hypot((px - XM) / 250, (py - YM) / 150)) + (Math.random() - 0.5) * 0.06, px, py);
      } else if (px >= cx0 - 2 && px < cx1 + 2 && py >= cy0 - 2 && py < cy1 + 2) {
        // le cadre, avec un biseau, et le bord des poches
        if (px < cx0 || px >= cx1 || py < cy0 || py >= cy1) col = NUIT;
        else if (POCHES.some((p) => Math.hypot(px + 0.5 - p.x, py + 0.5 - p.y) < (p.cote ? 10 : 11.5))) col = BORD;
        else if (px === cx0 || py === cy0) col = BORD;
        else if (px === cx1 - 1 || py === cy1 - 1) col = BAS;
        else col = Math.random() < 0.04 ? GRAIN : CADRE;
      } else {
        col = ton(SOL, Math.max(0, 1 - Math.hypot((px - XM) / 330, (py - YM) / 210)) * (py % 14 === 0 ? 0.6 : 1), px, py);
      }
      const k = (py * LW + px) * 4;
      d[k] = col[0]; d[k + 1] = col[1]; d[k + 2] = col[2]; d[k + 3] = 255;
    }
  x.putImageData(img, 0, 0);
  // les bandes en caoutchouc : un peu plus sombres, nez souligné
  x.fillStyle = '#061a0c';
  const B = 5;
  polygone(x, [[X0 + COIN, Y0], [XM - MILIEU, Y0], [XM - MILIEU + 1, Y0 - B], [X0 + COIN - B, Y0 - B]]);
  polygone(x, [[XM + MILIEU, Y0], [X1 - COIN, Y0], [X1 - COIN + B, Y0 - B], [XM + MILIEU - 1, Y0 - B]]);
  polygone(x, [[X0 + COIN, Y1], [XM - MILIEU, Y1], [XM - MILIEU + 1, Y1 + B], [X0 + COIN - B, Y1 + B]]);
  polygone(x, [[XM + MILIEU, Y1], [X1 - COIN, Y1], [X1 - COIN + B, Y1 + B], [XM + MILIEU - 1, Y1 + B]]);
  polygone(x, [[X0, Y0 + COIN], [X0, Y1 - COIN], [X0 - B, Y1 - COIN + B], [X0 - B, Y0 + COIN - B]]);
  polygone(x, [[X1, Y0 + COIN], [X1, Y1 - COIN], [X1 + B, Y1 - COIN + B], [X1 + B, Y0 + COIN - B]]);
  x.fillStyle = '#16482a';
  trait(x, X0 + COIN, Y0, XM - MILIEU, Y0); trait(x, XM + MILIEU, Y0, X1 - COIN, Y0);
  trait(x, X0, Y0 + COIN, X0, Y1 - COIN);
  x.fillStyle = '#04140a';
  trait(x, X0 + COIN, Y1 - 1, XM - MILIEU, Y1 - 1); trait(x, XM + MILIEU, Y1 - 1, X1 - COIN, Y1 - 1);
  trait(x, X1 - 1, Y0 + COIN, X1 - 1, Y1 - COIN);
  // la gorge des poches, entre les mâchoires, puis le trou
  x.fillStyle = '#020a05';
  for (const [cx, cy, sx, sy] of [[X0, Y0, 1, 1], [X1, Y0, -1, 1], [X0, Y1, 1, -1], [X1, Y1, -1, -1]])
    polygone(x, [[cx + sx * COIN, cy], [cx + sx * (COIN - MACHOIRE), cy - sy * MACHOIRE], [cx - sx * MACHOIRE, cy + sy * (COIN - MACHOIRE)], [cx, cy + sy * COIN]]);
  for (const [y, sg] of [[Y0, -1], [Y1, 1]])
    polygone(x, [[XM - MILIEU, y], [XM + MILIEU, y], [XM + MILIEU - 2, y + sg * MACHOIRE], [XM - MILIEU + 2, y + sg * MACHOIRE]]);
  x.fillStyle = '#000';
  for (const p of POCHES) disque(x, p.x, p.y, p.cote ? 8.5 : 9.5);
  // ligne de départ et mouches, presque invisibles
  x.fillStyle = '#16482a';
  trait(x, DEPART.x, Y0 + 2, DEPART.x, Y1 - 2, 4);
  x.fillRect(Math.round(PIED.x), YM, 1, 1); x.fillRect(DEPART.x, YM, 1, 1);
  // les mouches du cadre
  x.fillStyle = '#9a9890';
  for (let k = 1; k < 8; k++) if (k !== 4) { const mx = X0 + k * 50; for (const my of [Y0 - 10, Y1 + 10]) { x.fillRect(mx, my - 1, 1, 3); x.fillRect(mx - 1, my, 3, 1); } }
  for (let k = 1; k < 4; k++) { const my = Y0 + k * 50; for (const mx of [X0 - 10, X1 + 10]) { x.fillRect(mx, my - 1, 1, 3); x.fillRect(mx - 1, my, 3, 1); } }
  // une pinte posée sur le cadre, une craie sur la bande du bas
  x.fillStyle = '#74767b'; disque(x, X1 + 9, Y0 + 28, 5.2);
  x.fillStyle = '#ebe8e1'; disque(x, X1 + 9, Y0 + 28, 4.2);
  x.fillStyle = '#b8b5ae'; x.fillRect(X1 + 7, Y0 + 27, 1, 1); x.fillRect(X1 + 10, Y0 + 30, 1, 1); x.fillRect(X1 + 9, Y0 + 26, 1, 1);
  x.fillStyle = '#2b2d31'; x.fillRect(X0 + 66, Y1 + 7, 4, 4);
  x.fillStyle = '#74767b'; x.fillRect(X0 + 67, Y1 + 8, 2, 2);
  return c;
}
// petites billes du tableau de marque
function icone(sorte, vide) {
  const c = toile(7, 7), x = c.getContext('2d');
  if (vide) { x.fillStyle = '#2b2d31'; anneau(x, 3.5, 3.5, 3); return c; }
  const t = TEINTES[sorte];
  const rgb = (a) => `rgb(${a[0]},${a[1]},${a[2]})`;
  x.fillStyle = rgb(t.corps[2]); disque(x, 3.5, 3.5, 3.5);
  if (sorte === 'rayee') { x.fillStyle = rgb(t.motif[2]); x.fillRect(0, 2, 7, 3); x.fillStyle = rgb(t.corps[2]); x.fillRect(0, 2, 1, 1); x.fillRect(6, 2, 1, 1); x.fillRect(0, 4, 1, 1); x.fillRect(6, 4, 1, 1); }
  if (sorte === 'noire') { x.fillStyle = rgb(t.motif[2]); x.fillRect(3, 3, 1, 1); }
  if (sorte === 'pleine') { x.fillStyle = rgb(t.motif[1]); x.fillRect(3, 3, 1, 1); }
  return c;
}

/* ---------- Le style du calque, injecté une fois ---------- */
const CSS = `
.bil-calque{position:fixed;inset:0;z-index:2000;display:grid;grid-template-rows:auto 1fr auto;background:radial-gradient(ellipse at 50% 45%,#0d0e10 0,#020203 72%);color:var(--os,#ebe8e1);font:400 13px/1.5 var(--mono,ui-monospace,monospace);user-select:none;outline:none;animation:bil-fondu .25s ease-out}
@keyframes bil-fondu{from{opacity:0}}
.bil-haut{display:flex;align-items:baseline;gap:14px;padding:12px 18px 9px;border-bottom:1px solid var(--g2,#2b2d31)}
.bil-haut b{font:900 24px/1 var(--pochoir,Impact,sans-serif);text-transform:uppercase;letter-spacing:.02em}
.bil-haut span{font-size:12px;color:var(--os2,#b8b5ae)}
.bil-haut .bil-mise{color:var(--vert,#3dff6b)}
.bil-quitter{margin-left:auto;padding:6px 12px 5px;border:1px solid var(--g2,#2b2d31);background:none;color:var(--os2,#b8b5ae);font:900 15px/1 var(--pochoir,Impact,sans-serif);text-transform:uppercase;cursor:pointer}
.bil-quitter small{margin-left:8px;font:500 10px var(--mono,monospace);text-transform:none;color:var(--gris,#74767b)}
.bil-quitter:hover{background:var(--vert,#3dff6b);border-color:var(--vert,#3dff6b);color:#000}
.bil-quitter:hover small{color:#000}
.bil-scene{position:relative;display:grid;place-items:center;min-height:0;overflow:hidden}
.bil-scene canvas{display:block;image-rendering:pixelated;cursor:crosshair}
.bil-bas{position:relative;height:96px}
.bil-replique{position:absolute;left:50%;top:16px;transform:translateX(-50%);width:min(640px,92vw);padding:12px 16px 10px;background:#050506;border:2px solid var(--os,#ebe8e1);outline:2px solid #000;box-shadow:4px 4px 0 #000;opacity:0;transition:opacity .3s}
.bil-replique.vue{opacity:1}
.bil-replique b{position:absolute;top:-12px;left:12px;padding:3px 8px 2px;background:var(--vert,#3dff6b);color:#000;border:2px solid #000;font:900 13px/1 var(--pochoir,Impact,sans-serif);text-transform:uppercase;letter-spacing:.04em}
.bil-replique p{margin:0;font:500 15px/1.45 var(--mono,monospace);text-shadow:2px 2px 0 #000}
.bil-aide{position:absolute;left:12px;right:12px;bottom:8px;margin:0;text-align:center;font-size:11px;color:var(--gris,#74767b)}
.bil-aide b{color:var(--vert,#3dff6b);font-weight:500}
.bil-fin{position:absolute;inset:0;display:grid;place-items:center;background:rgba(2,2,3,.62);animation:bil-fondu .4s}
.bil-fin[hidden]{display:none}
.bil-dossier{position:relative;width:min(520px,90vw);padding:26px 28px 22px;background:#e4e0d5;color:#0d0d0f;box-shadow:0 30px 70px rgba(0,0,0,.8);transform:rotate(-1deg)}
.bil-tampon{position:absolute;right:20px;top:16px;margin:0;padding:2px 10px;border:3px solid #0d0d0f;font:900 20px/1 var(--pochoir,Impact,sans-serif);text-transform:uppercase;transform:rotate(9deg)}
.bil-tampon.perdu{background:#0d0d0f;color:#e4e0d5}
.bil-ref{margin:0 0 6px;font-size:10px;color:#555}
.bil-dossier h2{margin:0 0 14px;font:900 clamp(2rem,6vw,3rem)/.9 var(--pochoir,Impact,sans-serif);text-transform:uppercase}
.bil-dossier dl{display:grid;grid-template-columns:auto 1fr;gap:4px 16px;margin:0 0 14px;font-size:13px}
.bil-dossier dt{color:#555}
.bil-dossier dd{margin:0;font-weight:500}
.bil-morale{margin:0 0 16px;padding-left:10px;border-left:3px solid #0d0d0f;font:500 15px/1.5 var(--mono,monospace)}
.bil-dossier button{padding:7px 14px 6px;border:1px solid #0d0d0f;background:#0d0d0f;color:#e4e0d5;font:900 18px/1 var(--pochoir,Impact,sans-serif);text-transform:uppercase;cursor:pointer}
.bil-dossier button:hover{background:var(--vert,#3dff6b);border-color:var(--vert,#3dff6b);color:#000}
`;
function poserStyle() {
  if (document.getElementById('bobi-billard-style')) return;
  const s = document.createElement('style');
  s.id = 'bobi-billard-style';
  s.textContent = CSS;
  document.head.appendChild(s);
}

/* ---------- La partie ---------- */
let ouvert = false;

export function jouerBillard({ adversaire = 'Un habitué', niveau = 0.5, mise = 0, fin } = {}) {
  if (ouvert) return;
  ouvert = true;
  niveau = Math.max(0, Math.min(1, Number(niveau)));
  if (!Number.isFinite(niveau)) niveau = 0.5;
  mise = Math.max(0, Number(mise) || 0);
  const nom = String(adversaire || 'Un habitué');
  const nomPixel = pourPixel(nom).slice(0, 22).trim() || 'L\'HABITUE';
  const euros = (n) => n.toLocaleString('fr-FR') + ' €';
  poserStyle();

  // le calque
  const calque = document.createElement('div');
  calque.className = 'bil-calque';
  calque.tabIndex = -1;
  calque.setAttribute('role', 'dialog');
  calque.setAttribute('aria-modal', 'true');
  calque.setAttribute('aria-label', 'Billard');
  calque.innerHTML = `
    <header class="bil-haut"><b>Billard</b><span class="bil-contre"></span><span class="bil-mise"></span><span>tes billes : les vertes, puis la noire</span>
      <button type="button" class="bil-quitter" data-act="quitter">Quitter<small>Échap</small></button></header>
    <div class="bil-scene"><canvas width="${LW}" height="${LH}" aria-label="Table de billard"></canvas>
      <div class="bil-fin" hidden><div class="bil-dossier"><p class="bil-tampon"></p><p class="bil-ref"></p><h2></h2><dl></dl><p class="bil-morale"></p>
        <button type="button" data-act="continuer">Continuer</button></div></div></div>
    <footer class="bil-bas"><div class="bil-replique"><b></b><p></p></div><p class="bil-aide"></p></footer>`;
  const $ = (s) => calque.querySelector(s);
  $('.bil-contre').textContent = 'contre ' + nom;
  $('.bil-mise').textContent = mise > 0 ? 'mise ' + euros(mise) : 'pour l\'honneur';
  const az = /^fr/i.test(navigator.language || '');
  $('.bil-aide').innerHTML = `<b>Souris</b> viser, <b>clic maintenu</b> tirer en arrière puis lâcher, <b>molette</b> ou <b>${az ? 'Z S' : 'W S'}</b> effet, `
    + `<b>${az ? 'Q D' : 'A D'}</b> ou <b>flèches</b> viser fin, <b>Espace</b> maintenu frapper au clavier, <b>Échap</b> quitter.`;
  document.body.appendChild(calque);
  const avantFocus = document.activeElement;
  if (avantFocus && avantFocus.blur) avantFocus.blur();
  calque.focus({ preventScroll: true });

  const canvas = $('canvas'), ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const fond = dessinerTable();
  const ICONES = { pleine: icone('pleine'), rayee: icone('rayee'), noire: icone('noire'), vide: icone('pleine', true) };
  const ombre = toile(12, 12);
  { const o = ombre.getContext('2d'); o.fillStyle = 'rgba(0,0,0,.5)'; disque(o, 6, 6, 5); }

  // mise à l'échelle : des pixels entiers quand c'est possible
  function redimensionner() {
    const h = $('.bil-haut').offsetHeight + $('.bil-bas').offsetHeight;
    const dpr = window.devicePixelRatio || 1;
    const smax = Math.max(0.5, Math.min((window.innerWidth - 24) / LW, (window.innerHeight - h - 12) / LH));
    let s = Math.floor(smax * dpr) / dpr;
    if (s < smax * 0.8 || s <= 0) s = smax;
    canvas.style.width = Math.round(LW * s) + 'px';
    canvas.style.height = Math.round(LH * s) + 'px';
  }
  redimensionner();

  /* état */
  const billes = [];
  const S = {
    t: 0, etat: 'visee', tour: 'joueur', casse: true, enMain: false,
    angle: 0, angleAff: 0, effet: NORMAL, tire: null, charge: null, puissance: 0,
    souris: { x: DEPART.x + 120, y: YM, dedans: false }, touches: new Set(),
    main: { x: DEPART.x, y: YM }, coup: null, frappe: null, apres: 0, ia: null, chutes: [],
    msg: null, coups: { joueur: 0, ia: 0 }, fautes: { joueur: 0, ia: 0 }, attente: 0, resultat: null, finPanneau: 0,
    replique: { t: 0, derniere: -99, dites: new Set() }
  };
  const bl = () => billes[0];
  const famille = (qui) => (qui === 'joueur' ? 'pleine' : 'rayee');
  const autre = (qui) => (qui === 'joueur' ? 'ia' : 'joueur');
  const restants = (f) => billes.filter((b) => b.sur && b.sorte === f).length;

  function installer() {
    billes.length = 0;
    billes.push(nouvelleBille('blanche', DEPART.x, DEPART.y));
    const autres = melanger(['pleine', 'pleine', 'pleine', 'pleine', 'rayee', 'rayee', 'rayee', 'rayee']);
    let k = 0;
    [1, 2, 3, 2, 1].forEach((c, ci) => {
      for (let i = 0; i < c; i++) {
        const x = X0 + 290 + ci * ECART * Math.sqrt(3) / 2 + hasard(-0.04, 0.04), y = YM + (i - (c - 1) / 2) * ECART + hasard(-0.04, 0.04);
        billes.push(nouvelleBille(ci === 2 && i === 1 ? 'noire' : autres[k++], x, y));
      }
    });
    for (const b of billes) { b.q = orientationAuHasard(); b.sprite = toile(10, 10); b.img = b.sprite.getContext('2d').createImageData(10, 10); b.sale = true; }
    S.angle = S.angleAff = 0;
  }
  function orientationAuHasard() {
    const u1 = Math.random(), u2 = Math.random() * 2 * Math.PI, u3 = Math.random() * 2 * Math.PI;
    const a = Math.sqrt(1 - u1), b = Math.sqrt(u1);
    return [a * Math.sin(u2), a * Math.cos(u2), b * Math.sin(u3), b * Math.cos(u3)];
  }

  /* répliques */
  const boite = $('.bil-replique');
  $('.bil-replique b').textContent = nom;
  function dire(cle, proba = 1, force = false) {
    if (!force && (S.t - S.replique.derniere < 9 || Math.random() > proba)) return;
    const l = REPLIQUES[cle];
    if (!l) return;
    let choix = l.filter((r) => !S.replique.dites.has(r));
    if (!choix.length) { for (const r of l) S.replique.dites.delete(r); choix = l; }
    const r = pioche(choix);
    S.replique.dites.add(r);
    S.replique.derniere = S.t;
    S.replique.t = 3.2 + r.length * 0.035;
    $('.bil-replique p').textContent = r;
    boite.classList.add('vue');
    son('texte');
  }
  function message(texte, duree = 1.5, vert = false) { S.msg = { texte: pourPixel(texte), t: duree, vert }; }

  /* tours */
  function demarrerTour() {
    S.attente = 0;
    if (S.tour === 'joueur') {
      S.etat = S.enMain ? 'main' : 'visee';
      if (S.enMain) { S.main.x = bl().sur ? bl().x : DEPART.x; S.main.y = bl().sur ? bl().y : YM; }
      viserSouris();
    } else {
      S.etat = 'ia';
      S.ia = { gen: reflechir(billes, 'rayee', niveau, S.enMain, S.casse), choix: null, phase: 'pense', t: 0, duree: hasard(0.7, 1.3) + (S.enMain ? 0.4 : 0), depart: null };
    }
  }
  function tirer(angle, vitesse, effet) {
    S.frappe = { angle, vitesse, effet, t: 0, p: Math.min(1, vitesse / (S.casse ? VCASSE : VMAX)) };
    S.etat = 'frappe';
    S.enMain = false;
  }
  function lancer() {
    const f = S.frappe;
    frapper(bl(), f.angle, f.vitesse, f.effet);
    son('queue', f.p);
    S.coup = { premier: null, empochees: [], blanche: false, casse: S.casse, restantsAvant: restants(famille(S.tour)) };
    S.coups[S.tour]++;
    S.etat = 'roule';
    S.apres = 0;
  }
  const evReel = (type, a, b, force) => {
    if (type === 'choc') {
      if (S.coup && !S.coup.premier) { if (a === bl()) S.coup.premier = b.sorte; else if (b === bl()) S.coup.premier = a.sorte; }
      son('choc', force / 500);
    } else if (type === 'bande') son('bande', force / 500);
    else if (type === 'poche') {
      if (S.coup) { if (a === bl()) S.coup.blanche = true; else S.coup.empochees.push(a.sorte); }
      S.chutes.push({ b: a, p: b, x: a.x, y: a.y, t: 0 });
      son('poche');
    }
  };
  function remettreNoire() {
    const n = billes.find((b) => b.sorte === 'noire');
    n.sur = true; n.vx = n.vy = n.sx = n.sy = 0; n.y = PIED.y;
    for (let x = PIED.x; x < X1 - R; x += 1) { if (billes.every((o) => o === n || !o.sur || Math.hypot(o.x - x, o.y - PIED.y) >= D + 0.5)) { n.x = x; return; } }
    for (let x = PIED.x; x > X0 + R; x -= 1) { if (billes.every((o) => o === n || !o.sur || Math.hypot(o.x - x, o.y - PIED.y) >= D + 0.5)) { n.x = x; return; } }
  }
  function resoudre() {
    const qui = S.tour, f = famille(qui), casse = S.casse;
    const r = arbitrer(S.coup, f, S.coup.restantsAvant, casse);
    S.casse = false;
    if (r.noire && casse) { remettreNoire(); message('La noire revient', 1.4); }
    if (r.issue) {
      if (r.issue === 'gagne') terminer(qui, qui === 'joueur' ? 'ilPerd' : 'ilGagne');
      else terminer(autre(qui), qui === 'joueur' ? (r.noireTot ? 'noireTot' : 'ilGagne') : (r.noireTot ? 'saNoireTot' : 'ilPerd'));
      return;
    }
    if (r.faute) {
      S.fautes[qui]++;
      if (S.coup.blanche) bl().sur = false;
      message(r.raison === 'blanche' ? 'Faute : blanche en poche' : r.raison === 'rien' ? 'Faute : rien touché' : 'Faute : mauvaise bille', 1.8);
      son('faute');
      S.tour = autre(qui);
      S.enMain = true;
      dire(qui === 'joueur' ? 'tuFautes' : 'ilFaute', 0.75);
    } else if (r.rejoue) {
      if (qui === 'ia') dire('ilEmpoche', 0.4); else dire('tuEmpoches', 0.3);
    } else {
      if (qui === 'ia') dire('ilRate', 0.45); else if (!casse) dire('tuRates', 0.35);
      S.tour = autre(qui);
    }
    if (!r.faute && !r.rejoue) son('tour');
    // l'un des deux n'a plus que la noire
    for (const w of ['joueur', 'ia']) {
      const fam = famille(w);
      if (restants(fam) === 0 && !S['noireAnnoncee_' + w]) {
        S['noireAnnoncee_' + w] = true;
        if (w === 'joueur') message('Plus que la noire', 1.8, true); else dire('noire', 1, true);
      }
    }
    demarrerTour();
  }
  function terminer(gagnant, cle) {
    S.etat = 'fin';
    S.resultat = { gagne: gagnant === 'joueur' };
    S.finPanneau = 1.3;
    son(S.resultat.gagne ? 'gagne' : 'perd');
    dire(cle, 1, true);
    S.moraleFin = $('.bil-replique p').textContent;
  }
  function montrerPanneau() {
    const g = S.resultat.gagne, panneau = $('.bil-fin');
    const tampon = $('.bil-tampon');
    tampon.textContent = g ? 'Gagné' : 'Perdu';
    tampon.classList.toggle('perdu', !g);
    $('.bil-ref').textContent = 'Billard, table du fond. Contre ' + nom + '.';
    $('.bil-dossier h2').textContent = g ? 'Partie gagnée' : 'Partie perdue';
    const min = Math.floor(S.t / 60), sec = Math.floor(S.t % 60);
    const dl = $('.bil-dossier dl');
    dl.textContent = '';
    const ligne = (a, b) => { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = a; dd.textContent = b; dl.append(dt, dd); };
    ligne('Durée', (min ? min + ' min ' : '') + sec + ' s');
    ligne('Tes coups', String(S.coups.joueur));
    ligne('Tes fautes', String(S.fautes.joueur));
    ligne('Mise', mise > 0 ? (g ? 'Tu ramasses ' + euros(mise) + '.' : nom + ' ramasse ' + euros(mise) + '.') : (g ? 'L\'honneur est sauf.' : 'L\'honneur, c\'est déjà ça de perdu.'));
    $('.bil-morale').textContent = '« ' + (S.moraleFin || '...') + ' »';
    panneau.hidden = false;
    boite.classList.remove('vue');
  }

  /* visée */
  function viserSouris() {
    if (S.etat !== 'visee' || S.tire || !S.souris.dedans) return;
    const dx = S.souris.x - bl().x, dy = S.souris.y - bl().y;
    if (dx * dx + dy * dy > 9) S.angle = Math.atan2(dy, dx);
  }
  function premierObstacle(ox, oy, dx, dy) {
    let best = Infinity, cible = null;
    for (const b of billes) {
      if (b === bl() || !b.sur) continue;
      const fx = b.x - ox, fy = b.y - oy, t = fx * dx + fy * dy;
      if (t < 0) continue;
      const h2 = fx * fx + fy * fy - t * t;
      if (h2 > D * D) continue;
      const tt = t - Math.sqrt(D * D - h2);
      if (tt < best) { best = tt; cible = b; }
    }
    const tb = Math.min(dx > 0 ? (X1 - R - ox) / dx : dx < 0 ? (X0 + R - ox) / dx : Infinity, dy > 0 ? (Y1 - R - oy) / dy : dy < 0 ? (Y0 + R - oy) / dy : Infinity);
    if (tb < best) { best = tb; cible = null; }
    return { t: Math.max(0, best), cible };
  }

  /* entrées : tout passe par ici, en phase de capture, et le jeu derrière ne reçoit rien
     (sauf les relâchements, mouseup et keyup, pour qu'aucune touche ne reste coincée chez lui) */
  const versTable = (e) => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * LW, y: (e.clientY - r.top) / r.height * LH, dedans: e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom }; };
  function surSouris(e) {
    if (e.type !== 'mouseup' && e.type !== 'pointerup') e.stopPropagation();
    if (e.type.startsWith('pointer')) return;
    const surBouton = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (e.type === 'contextmenu' || e.type === 'dblclick' || e.type === 'auxclick') { e.preventDefault(); return; }
    if (e.type === 'wheel') {
      e.preventDefault();
      if (S.etat === 'visee' && S.tour === 'joueur' && e.deltaY) { S.effet = Math.max(0, Math.min(EFFETS.length - 1, S.effet + (e.deltaY < 0 ? 1 : -1))); son('clic'); }
      return;
    }
    if (e.type === 'click') {
      if (surBouton && calque.contains(surBouton)) { e.preventDefault(); agir(surBouton.dataset.act); }
      return;
    }
    const p = versTable(e);
    S.souris.x = p.x; S.souris.y = p.y; S.souris.dedans = p.dedans || !!S.tire;
    if (e.type === 'mousedown') {
      reveillerSon();
      if (surBouton) return;
      e.preventDefault();
      if (e.button === 2) { S.tire = null; return; }
      if (e.button !== 0) return;
      if (S.etat === 'main' && S.tour === 'joueur') { S.main.x = p.x; S.main.y = p.y; poserBlanche(); }
      else if (S.etat === 'visee' && S.tour === 'joueur' && !S.charge) { viserSouris(); S.tire = { x: p.x, y: p.y, p: 0 }; }
    } else if (e.type === 'mousemove') {
      if (S.tire) {
        const tx = Math.cos(S.angle), ty = Math.sin(S.angle);
        const recul = -((p.x - S.tire.x) * tx + (p.y - S.tire.y) * ty);
        S.tire.p = Math.max(0, Math.min(1, recul / 70));
      } else if (S.etat === 'main') { S.main.x = p.x; S.main.y = p.y; }
      else viserSouris();
    } else if (e.type === 'mouseup' && e.button === 0 && S.tire) {
      const pw = S.tire.p;
      S.tire = null;
      if (pw > 0.02 && S.etat === 'visee') tirer(S.angle, 25 + pw * ((S.casse ? VCASSE : VMAX) - 25), EFFETS[S.effet].e);
    }
  }
  function poserBlanche() {
    const x = Math.max(X0 + R + 0.5, Math.min(X1 - R - 0.5, S.main.x)), y = Math.max(Y0 + R + 0.5, Math.min(Y1 - R - 0.5, S.main.y));
    if (!placeValide(billes, x, y)) { son('faute'); return; }
    const b = bl();
    b.x = x; b.y = y; b.sur = true; b.vx = b.vy = b.sx = b.sy = 0; b.sale = true;
    S.etat = 'visee';
    son('clic');
    viserSouris();
  }
  function surTouche(e) {
    if (e.type === 'keyup') {
      // on laisse filer les relâchements : le jeu derrière ne garde pas de touche coincée
      S.touches.delete(e.code);
      if (e.code === 'Space' && S.charge) {
        const pw = S.charge.p;
        S.charge = null;
        if (pw > 0.02 && S.etat === 'visee') tirer(S.angle, 25 + pw * ((S.casse ? VCASSE : VMAX) - 25), EFFETS[S.effet].e);
      }
      return;
    }
    e.stopPropagation();
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    reveillerSon();
    S.touches.add(e.code);
    if (e.repeat) return;
    const c = e.code;
    if (c === 'Escape') {
      if (S.tire || S.charge) { S.tire = null; S.charge = null; return; }
      agir(S.etat === 'fin' ? 'continuer' : 'quitter');
      return;
    }
    if (S.etat === 'fin') { if ((c === 'Enter' || c === 'Space' || c === 'NumpadEnter') && S.finPanneau <= 0) agir('continuer'); return; }
    if (S.tour !== 'joueur') return;
    if (S.etat === 'visee') {
      if (c === 'KeyW' || c === 'ArrowUp') { S.effet = Math.min(EFFETS.length - 1, S.effet + 1); son('clic'); }
      if (c === 'KeyS' || c === 'ArrowDown') { S.effet = Math.max(0, S.effet - 1); son('clic'); }
      if (c === 'Space' && !S.tire) S.charge = { p: 0, t: 0 };
    } else if (S.etat === 'main' && (c === 'Enter' || c === 'Space' || c === 'NumpadEnter')) poserBlanche();
  }
  function agir(act) {
    if (act === 'quitter') fermer({ gagne: false, abandon: true });
    else if (act === 'continuer' && S.etat === 'fin' && S.finPanneau <= 0) fermer({ gagne: S.resultat.gagne, abandon: false });
  }
  const opt = { capture: true, passive: false };
  const SOURIS = ['mousedown', 'mousemove', 'mouseup', 'click', 'dblclick', 'auxclick', 'contextmenu', 'wheel', 'pointerdown', 'pointermove', 'pointerup'];
  const stop = (e) => e.stopPropagation();
  const surFlou = () => { S.touches.clear(); S.tire = null; S.charge = null; };
  for (const t of SOURIS) window.addEventListener(t, surSouris, opt);
  window.addEventListener('keydown', surTouche, opt);
  window.addEventListener('keypress', stop, opt);
  window.addEventListener('keyup', surTouche, opt);
  window.addEventListener('resize', redimensionner);
  window.addEventListener('blur', surFlou);
  function fermer(resultat) {
    if (!ouvert) return;
    ouvert = false;
    cancelAnimationFrame(raf);
    for (const t of SOURIS) window.removeEventListener(t, surSouris, opt);
    window.removeEventListener('keydown', surTouche, opt);
    window.removeEventListener('keypress', stop, opt);
    window.removeEventListener('keyup', surTouche, opt);
    window.removeEventListener('resize', redimensionner);
    window.removeEventListener('blur', surFlou);
    calque.remove();
    if (ac && ac.state === 'running') ac.suspend();
    if (typeof fin === 'function') fin(resultat);
  }

  /* mise à jour, à pas fixe */
  function maj(dt) {
    S.t += dt;
    if (S.replique.t > 0) { S.replique.t -= dt; if (S.replique.t <= 0) boite.classList.remove('vue'); }
    if (S.msg) { S.msg.t -= dt; if (S.msg.t <= 0) S.msg = null; }
    for (const c of S.chutes) c.t += dt;
    S.chutes = S.chutes.filter((c) => c.t < 0.2);
    // visée fine au clavier
    if (S.etat === 'visee' && S.tour === 'joueur' && !S.tire) {
      // un appui bref déplace d'un rien, un appui tenu accélère ; Maj pour tourner vite
      const k = S.touches, g = k.has('ArrowLeft') || k.has('KeyA'), d = k.has('ArrowRight') || k.has('KeyD');
      S.tVise = g || d ? (S.tVise || 0) + dt : 0;
      const vite = k.has('ShiftLeft') || k.has('ShiftRight') ? 0.02 : 0.0008 + Math.min(0.01, S.tVise * 0.008);
      if (g) S.angle -= vite;
      if (d) S.angle += vite;
      if (S.charge) S.charge.p = Math.min(1, S.charge.p + dt / 1.3);
      S.attente += dt;
      if (S.attente > 25) { S.attente = -30; dire('attente', 1); }
    }
    if (S.etat === 'main' && S.tour === 'joueur') {
      const k = S.touches, v = 70 * dt;
      if (k.has('ArrowLeft') || k.has('KeyA')) S.main.x -= v;
      if (k.has('ArrowRight') || k.has('KeyD')) S.main.x += v;
      if (k.has('ArrowUp') || k.has('KeyW')) S.main.y -= v;
      if (k.has('ArrowDown') || k.has('KeyS')) S.main.y += v;
      S.main.x = Math.max(X0 + R, Math.min(X1 - R, S.main.x)); S.main.y = Math.max(Y0 + R, Math.min(Y1 - R, S.main.y));
    }
    // l'angle affiché suit l'angle visé (l'ordinateur tourne sa queue, le joueur la voit tout de suite)
    if (S.etat === 'ia' && S.ia.phase !== 'pense') S.angleAff += angleEcart(S.angleAff, S.angle) * Math.min(1, dt * 9);
    else S.angleAff = S.angle;
    if (S.etat === 'ia') majIA(dt);
    if (S.etat === 'frappe') { S.frappe.t += dt; if (S.frappe.t >= 0.07) lancer(); }
    if (S.etat === 'roule') {
      for (let k = 0; k < SOUS; k++) avancer(billes, dt / SOUS, evReel);
      for (const b of billes) if (b.sur && (b.sx || b.sy)) tourner(b, b.sx * dt, b.sy * dt);
      if (arretees(billes)) { S.apres += dt; if (S.apres > 0.3) resoudre(); }
    }
    if (S.etat === 'fin' && S.finPanneau > 0) {
      S.finPanneau -= dt;
      if (S.finPanneau <= 0) montrerPanneau();
    }
  }
  function majIA(dt) {
    const I = S.ia;
    I.t += dt;
    if (I.phase === 'pense') {
      if (!I.choix) {
        for (let k = 0; k < 5; k++) { const r = I.gen.next(); if (r.done) { I.choix = r.value; break; } }
        if (I.choix && I.choix.place) { I.depart = bl().sur ? { x: bl().x, y: bl().y } : null; I.tPose = I.t; }
      }
      // bille en main : la blanche glisse jusqu'à sa place
      let pose = true;
      if (I.choix && I.choix.place) {
        const k = Math.min(1, (I.t - I.tPose) / 0.45), b = bl(), p = I.choix.place;
        if (I.depart) { b.x = I.depart.x + (p.x - I.depart.x) * k; b.y = I.depart.y + (p.y - I.depart.y) * k; }
        else { b.x = p.x; b.y = p.y; }
        b.sur = true; b.sale = true;
        pose = k >= 1;
      }
      if (I.choix && pose && I.t >= I.duree) {
        I.tir = trembler(I.choix, niveau);
        S.angle = I.tir.angle;
        I.phase = 'vise'; I.t = 0;
      }
    } else if (I.phase === 'vise') {
      if (I.t > 0.55) { I.phase = 'arme'; I.t = 0; }
    } else if (I.phase === 'arme') {
      S.puissance = Math.min(1, I.t / 0.45) * (I.tir.vitesse / VMAX);
      if (I.t > 0.65) { S.puissance = 0; tirer(I.tir.angle, I.tir.vitesse, I.tir.effet); }
    }
  }
  // fait rouler l'image de la bille : rotation autour de l'axe horizontal perpendiculaire au déplacement
  function tourner(b, dx, dy) {
    const l = Math.hypot(dx, dy);
    if (l < 1e-6) return;
    const th = l / R, s = Math.sin(th / 2), ax = -dy / l * s, ay = dx / l * s, aw = Math.cos(th / 2);
    const [w, x, y, z] = b.q;
    const q = [aw * w - ax * x - ay * y, aw * x + ax * w + ay * z, aw * y - ax * z + ay * w, aw * z + ax * y - ay * x];
    const n = Math.hypot(q[0], q[1], q[2], q[3]);
    b.q = [q[0] / n, q[1] / n, q[2] / n, q[3] / n];
    b.sale = true;
  }
  function peindre(b) {
    const [w, x, y, z] = b.q;
    // dernière colonne de la matrice de rotation (corps vers monde) : l'axe propre de la bille, vu du monde
    const m2 = 2 * (x * z + w * y), m5 = 2 * (y * z - w * x), m8 = 1 - 2 * (x * x + y * y);
    const t = TEINTES[b.sorte], d = b.img.data;
    for (let j = 0; j < 10; j++)
      for (let i = 0; i < 10; i++) {
        const k = (j * 10 + i) * 4, nx = (i - 4.5) / R, ny = (j - 4.5) / R, r2 = nx * nx + ny * ny;
        if (r2 > 1) { d[k + 3] = 0; continue; }
        const nz = Math.sqrt(1 - r2);
        const bz = m2 * nx + m5 * ny + m8 * nz;
        const lum = nx * LUM[0] + ny * LUM[1] + nz * LUM[2];
        const ton = lum > 0.95 ? 3 : lum > 0.6 ? 2 : lum > 0.12 ? 1 : 0;
        const c = (t.dans(bz) ? t.motif : t.corps)[ton];
        d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255;
      }
    b.sprite.getContext('2d').putImageData(b.img, 0, 0);
    b.sale = false;
  }

  /* dessin */
  function dessiner() {
    ctx.drawImage(fond, 0, 0);
    const b0 = bl();
    // billes et ombres
    for (const b of billes) if (b.sur && !(S.etat === 'main' && b === b0 && S.tour === 'joueur')) ctx.drawImage(ombre, Math.round(b.x) - 4, Math.round(b.y) - 4);
    for (const b of billes) {
      if (!b.sur || (S.etat === 'main' && b === b0 && S.tour === 'joueur')) continue;
      if (b.sale) peindre(b);
      ctx.drawImage(b.sprite, Math.round(b.x) - 5, Math.round(b.y) - 5);
    }
    // les billes qui tombent
    for (const c of S.chutes) {
      const k = c.t / 0.2, x = c.x + (c.p.x - c.x) * k, y = c.y + (c.p.y - c.y) * k, s = Math.max(2, Math.round(10 * (1 - k * 0.7)));
      if (c.b.sale) peindre(c.b);
      ctx.globalAlpha = 1 - k * 0.6;
      ctx.drawImage(c.b.sprite, Math.round(x - s / 2), Math.round(y - s / 2), s, s);
      ctx.globalAlpha = 1;
    }
    // bille en main : le fantôme suit la souris
    if (S.etat === 'main' && S.tour === 'joueur') {
      const x = Math.max(X0 + R + 0.5, Math.min(X1 - R - 0.5, S.main.x)), y = Math.max(Y0 + R + 0.5, Math.min(Y1 - R - 0.5, S.main.y));
      if (placeValide(billes, x, y)) { ctx.globalAlpha = 0.55 + 0.25 * Math.sin(S.t * 8); if (b0.sale) peindre(b0); ctx.drawImage(b0.sprite, Math.round(x) - 5, Math.round(y) - 5); ctx.globalAlpha = 1; }
      else { ctx.fillStyle = '#74767b'; anneauRapide(Math.round(x), Math.round(y)); }
    }
    // visée et queue
    const visee = (S.etat === 'visee' && S.tour === 'joueur') || (S.etat === 'ia' && S.ia.phase !== 'pense') || S.etat === 'frappe';
    if (visee && b0.sur) {
      const a = S.etat === 'frappe' ? S.frappe.angle : S.angleAff, dx = Math.cos(a), dy = Math.sin(a);
      if (S.tour === 'joueur' && S.etat === 'visee') {
        const o = premierObstacle(b0.x, b0.y, dx, dy), lg = Math.min(o.t, LIGNE);
        ctx.fillStyle = 'rgba(235,232,225,.55)';
        trait(ctx, b0.x + dx * (R + 2), b0.y + dy * (R + 2), b0.x + dx * lg, b0.y + dy * lg, 4, Math.floor(S.t * 12));
        if (o.cible && o.t <= LIGNE) {
          const gx = b0.x + dx * o.t, gy = b0.y + dy * o.t;
          ctx.fillStyle = 'rgba(235,232,225,.7)';
          anneau(ctx, gx, gy, R - 0.5);
          let nx = o.cible.x - gx, ny = o.cible.y - gy; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
          ctx.fillStyle = 'rgba(61,255,107,.75)';
          trait(ctx, o.cible.x + nx * (R + 2), o.cible.y + ny * (R + 2), o.cible.x + nx * (R + 9), o.cible.y + ny * (R + 9));
        }
      }
      const p = S.etat === 'frappe' ? S.frappe.p * Math.max(0, 1 - S.frappe.t / 0.07) : S.tire ? S.tire.p : S.charge ? S.charge.p : S.etat === 'ia' ? S.puissance : 0;
      queue(b0.x, b0.y, a, p);
    }
    dessinerMarque();
  }
  function anneauRapide(x, y) { anneau(ctx, x, y, R - 0.5); trait(ctx, x - 3, y - 3, x + 3, y + 3); trait(ctx, x - 3, y + 3, x + 3, y - 3); }
  function queue(x, y, a, p) {
    const dx = -Math.cos(a), dy = -Math.sin(a), d0 = R + 2 + p * 22;
    const ex = Math.abs(dx) > Math.abs(dy) ? 0 : 1, ey = 1 - ex;
    const seg = (a0, a1, coul, epais) => {
      ctx.fillStyle = coul;
      trait(ctx, x + dx * a0, y + dy * a0, x + dx * a1, y + dy * a1);
      if (epais) trait(ctx, x + dx * a0 + ex, y + dy * a0 + ey, x + dx * a1 + ex, y + dy * a1 + ey);
    };
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    trait(ctx, x + dx * d0 + 3, y + dy * d0 + 3, x + dx * (d0 + 120) + 3, y + dy * (d0 + 120) + 3);
    seg(d0, d0 + 2, '#ebe8e1');
    seg(d0 + 2, d0 + 60, '#b8b5ae');
    seg(d0 + 60, d0 + 63, '#3dff6b', true);
    seg(d0 + 63, d0 + 120, '#2b2d31', true);
  }
  function dessinerMarque() {
    const n1 = (t, x, y, c) => { ctx.fillStyle = c; ecrire(ctx, t, x, y, 1); };
    const joueurJoue = S.tour === 'joueur' && S.etat !== 'fin', clign = Math.floor(S.t * 3) % 2 === 0;
    // toi, à gauche
    n1('TOI', X0 + (joueurJoue ? 6 : 0), 6, joueurJoue ? '#3dff6b' : '#b8b5ae');
    if (joueurJoue && clign) { ctx.fillStyle = '#3dff6b'; ctx.fillRect(X0, 7, 3, 3); }
    rangee('pleine', X0, 15, false);
    // lui, à droite
    const lui = nomPixel;
    const w = largeur(lui);
    n1(lui, X1 - w - (!joueurJoue && S.etat !== 'fin' ? 6 : 0), 6, !joueurJoue && S.etat !== 'fin' ? '#3dff6b' : '#b8b5ae');
    if (!joueurJoue && S.etat !== 'fin' && clign) { ctx.fillStyle = '#3dff6b'; ctx.fillRect(X1 - 3, 7, 3, 3); }
    rangee('rayee', X1, 15, true);
    // au centre : où en est le coup
    let etat = '';
    if (S.etat === 'fin') etat = S.resultat.gagne ? 'GAGNE' : 'PERDU';
    else if (S.tour === 'joueur') etat = S.etat === 'main' ? 'BILLE EN MAIN : POSE-LA' : S.casse ? 'A TOI DE CASSER' : S.etat === 'visee' ? 'A TOI' : '';
    else etat = S.etat === 'ia' ? (S.ia.phase === 'pense' ? (S.enMain ? 'IL PLACE LA BLANCHE' : 'IL REFLECHIT') : 'IL VISE') : '';
    if (etat) n1(etat, Math.round(XM - largeur(etat) / 2), 6, S.etat === 'fin' ? '#3dff6b' : '#ebe8e1');
    if (S.tour === 'joueur' && (S.etat === 'visee' || S.etat === 'frappe')) {
      const e = 'EFFET ' + EFFETS[S.effet].nom;
      n1(e, Math.round(XM - largeur(e) / 2), 15, S.effet === NORMAL ? '#74767b' : '#3dff6b');
    }
    // la jauge de force, dans la marge de droite
    const p = S.tire ? S.tire.p : S.charge ? S.charge.p : S.etat === 'frappe' ? S.frappe.p : S.etat === 'ia' ? S.puissance : 0;
    if ((S.etat === 'visee' && S.tour === 'joueur') || p > 0) {
      const gx = X1 + 22, gy0 = Y0 + 10, gh = Y1 - Y0 - 20;
      ctx.fillStyle = '#141518'; ctx.fillRect(gx, gy0, 5, gh);
      ctx.fillStyle = '#2b2d31'; ctx.fillRect(gx, gy0, 5, 1); ctx.fillRect(gx, gy0 + gh - 1, 5, 1);
      const h = Math.round(p * (gh - 2));
      ctx.fillStyle = p > 0.85 ? '#ebe8e1' : '#3dff6b'; ctx.fillRect(gx + 1, gy0 + gh - 1 - h, 3, h);
      for (let k = 1; k < 4; k++) { ctx.fillStyle = '#020203'; ctx.fillRect(gx + 1, gy0 + Math.round(gh * k / 4), 3, 1); }
    }
    // l'effet : où la queue touche la blanche, dans la marge de gauche
    if (S.tour === 'joueur' && (S.etat === 'visee' || S.etat === 'frappe')) {
      const cx = 12, cy = YM;
      ctx.fillStyle = '#cecbc3'; disque(ctx, cx, cy, 7);
      ctx.fillStyle = '#ebe8e1'; disque(ctx, cx - 1, cy - 1, 5);
      const oy = [5, 3, 1, -1, -4][S.effet];
      ctx.fillStyle = '#0b2a15'; ctx.fillRect(cx - 1, cy + oy - 1, 3, 3);
      ctx.fillStyle = '#3dff6b'; ctx.fillRect(cx, cy + oy, 1, 1);
      n1('EFFET', 2, cy + 11, '#74767b');
    }
    // les annonces
    if (S.msg) {
      const t = S.msg.texte, w2 = largeur(t, 2), x = Math.round(XM - w2 / 2), y = Math.round(YM - 5);
      ctx.fillStyle = 'rgba(2,2,3,.82)'; ctx.fillRect(x - 6, y - 5, w2 + 12, 20);
      ctx.fillStyle = S.msg.vert ? '#3dff6b' : '#ebe8e1';
      ecrire(ctx, t, x, y, 2);
    }
  }
  function rangee(sorte, x, y, droite) {
    const total = 4, reste = restants(sorte);
    for (let k = 0; k < total; k++) {
      const ic = k < reste ? ICONES[sorte] : ICONES.vide;
      ctx.drawImage(ic, droite ? x - 7 - k * 9 : x + k * 9, y);
    }
    // la noire, quand c'est elle qu'il faut viser
    if (reste === 0 && billes.some((b) => b.sorte === 'noire' && b.sur)) ctx.drawImage(ICONES.noire, droite ? x - 7 - 4 * 9 - 4 : x + 4 * 9 + 4, y);
  }

  /* la boucle */
  let raf = 0, dernier = performance.now(), cumul = 0;
  function cadre(t) {
    if (!ouvert) return;
    raf = requestAnimationFrame(cadre);
    cumul += Math.min(0.25, Math.max(0, (t - dernier) / 1000));
    dernier = t;
    let n = 0;
    while (cumul >= PAS && n < 8) { maj(PAS); cumul -= PAS; n++; }
    if (n === 8) cumul = 0;
    dessiner();
  }
  installer();
  demarrerTour();
  setTimeout(() => { if (ouvert) dire('debut', 1, true); }, 600);
  raf = requestAnimationFrame((t) => { dernier = t; cadre(t); });
}
