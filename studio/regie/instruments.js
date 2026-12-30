/* Les instruments dessinés : les bobines du magnéto, les deux aiguilles, la forme d'onde. */
const TAU = Math.PI * 2;
export function toile(c) {
  const t = { c, g: c.getContext('2d'), l: 0, h: 0, r: 1 };
  const caler = () => {
    const b = c.getBoundingClientRect(), r = Math.min(2.5, window.devicePixelRatio || 1);
    // la feuille est légèrement tournée, pas les instruments : la boîte mesurée est la bonne
    if (!b.width || !b.height) { t.l = 0; return; }
    if (Math.round(b.width * r) !== c.width || Math.round(b.height * r) !== c.height) { c.width = Math.round(b.width * r); c.height = Math.round(b.height * r); }
    t.l = b.width; t.h = b.height; t.r = r;
  };
  new ResizeObserver(caler).observe(c);
  caler();
  t.debut = () => { t.g.setTransform(t.r, 0, 0, t.r, 0, 0); t.g.clearRect(0, 0, t.l, t.h); return t.l > 0; };
  return t;
}

/* ---------- Les bobines ----------
   La bande passe de gauche à droite : une bobine maigrit, l'autre grossit, et chacune tourne d'autant plus vite
   qu'elle est maigre. Deux heures et demie de bande par bobine, la limite d'une émission. */
const PLEINE = 9000;
export class Bobines {
  constructor(c) { this.t = toile(c); this.ag = 0.4; this.ad = 2.1; this.v = 0; }
  dessiner(dt, duree, tourne) {
    const t = this.t;
    if (!t.debut()) return;
    const { g, l, h } = t, etroit = l < 180, R = Math.min(h * 0.45, l * 0.235), cy = h * 0.5 + (etroit ? 0 : 3), xg = etroit ? l * 0.27 : l * 0.255, xd = l - xg;
    this.v += ((tourne ? 1 : 0) - this.v) * Math.min(1, dt * 3.2);
    const f = Math.min(1, duree / PLEINE), r0 = R * 0.36, r1 = R * 0.93;
    const rayon = (x) => Math.sqrt(r0 * r0 + (r1 * r1 - r0 * r0) * x), rg = rayon(1 - f), rd = rayon(f);
    this.ag -= dt * this.v * 190 / rg; this.ad -= dt * this.v * 190 / rd;
    if (!etroit) { // le chemin de la bande, sous le bloc des têtes
      const y = h - 9, m = l / 2;
      g.strokeStyle = '#5b4334'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(xg - rg * 0.96, cy + rg * 0.28); g.lineTo(l * 0.075, y - 4); g.lineTo(l * 0.1, y); g.lineTo(l * 0.9, y); g.lineTo(l * 0.925, y - 4); g.lineTo(xd + rd * 0.96, cy + rd * 0.28); g.stroke();
      [l * 0.085, l * 0.915].forEach((x) => { this.galet(x, y - 5, 5); });
      const b = g.createLinearGradient(0, y - 24, 0, y + 6);
      b.addColorStop(0, '#d9d6cc'); b.addColorStop(0.5, '#a19c8f'); b.addColorStop(1, '#6b675d');
      g.fillStyle = b; g.beginPath(); g.roundRect(m - 40, y - 22, 80, 27, 3); g.fill();
      g.fillStyle = '#17160f'; g.font = '900 15px Pochoir'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('DBV', m, y - 8);
      g.fillStyle = tourne ? '#ff3a1d' : '#4a1208'; g.beginPath(); g.arc(m + 30, y - 9, 2.6, 0, TAU); g.fill();
    }
    this.bobine(xg, cy, R, rg, this.ag); this.bobine(xd, cy, R, rd, this.ad);
  }
  galet(x, y, r) { const { g } = this.t; g.fillStyle = '#c9c5b9'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.fillStyle = '#333'; g.beginPath(); g.arc(x, y, r * 0.35, 0, TAU); g.fill(); }
  bobine(x, y, R, r, a) {
    const { g } = this.t;
    g.save();
    g.translate(x, y);
    g.shadowColor = '#000'; g.shadowBlur = 9; g.shadowOffsetY = 4;
    g.fillStyle = '#0c0c0d'; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
    g.shadowColor = 'transparent';
    // la bande enroulée, avec un reflet qui ne tourne pas
    const p = g.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r);
    p.addColorStop(0, '#5a3d2c'); p.addColorStop(0.7, '#33211a'); p.addColorStop(1, '#231611');
    g.fillStyle = p; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
    g.strokeStyle = '#ffffff0b'; g.lineWidth = 0.7;
    for (let k = R * 0.42; k < r; k += Math.max(2.5, R / 22)) { g.beginPath(); g.arc(0, 0, k, 0, TAU); g.stroke(); }
    g.rotate(a);
    // la joue en aluminium, trois fenêtres
    const m = g.createConicGradient(-a, 0, 0);
    ['#f1efe8', '#a9a69b', '#e8e5dc', '#8f8c82', '#f4f2ec', '#a29f94', '#f1efe8'].forEach((c, i) => m.addColorStop(i / 6, c));
    g.fillStyle = m;
    g.beginPath(); g.arc(0, 0, R, 0, TAU);
    for (let i = 0; i < 3; i++) {
      const d = i * TAU / 3, o = 0.4;
      g.moveTo(Math.cos(d - o) * R * 0.9, Math.sin(d - o) * R * 0.9);
      g.arc(0, 0, R * 0.9, d - o, d + o);
      g.arc(0, 0, R * 0.38, d + o * 0.72, d - o * 0.72, true);
      g.closePath();
    }
    g.fill('evenodd');
    g.strokeStyle = '#0006'; g.lineWidth = 0.8; g.stroke();
    g.fillStyle = '#17160f'; g.beginPath(); g.arc(0, 0, R * 0.235, 0, TAU); g.fill();
    g.fillStyle = m; g.beginPath(); g.arc(0, 0, R * 0.15, 0, TAU); g.fill();
    g.fillStyle = '#17160f'; for (let i = 0; i < 3; i++) { g.save(); g.rotate(i * TAU / 3 + 0.5); g.fillRect(-R * 0.025, -R * 0.22, R * 0.05, R * 0.12); g.restore(); }
    g.restore();
  }
}

/* ---------- Les aiguilles ----------
   Un vrai vumètre met trois dixièmes de seconde à monter : l'aiguille danse, elle ne clignote pas. */
const GRADUATIONS = [[-20, '20'], [-10, '10'], [-7, '7'], [-5, '5'], [-3, '3'], [-2, ''], [-1, '1'], [0, '0'], [1, '1'], [2, '2'], [3, '3']];
export class Aiguilles {
  constructor(c) { this.t = toile(c); this.p = [0, 0]; this.vit = [0, 0]; this.chaud = [0, 0]; this.lampe = 0; }
  dessiner(dt, niveaux, allume) {
    const t = this.t;
    if (!t.debut()) return;
    this.lampe += ((allume ? 1 : 0) - this.lampe) * Math.min(1, dt * 2.6);
    const h = (t.h - 7) / 2;
    for (let i = 0; i < 2; i++) {
      // 0 VU correspond à -14 dB : c'est là que le programme doit vivre
      const but = Math.min(1.06, 0.71 * niveaux[i].rms / Math.pow(10, -14 / 20));
      for (let k = 0, n = 4, d = Math.min(dt, 0.05) / n; k < n; k++) { this.vit[i] += ((but - this.p[i]) * 210 - this.vit[i] * 23) * d; this.p[i] += this.vit[i] * d; }
      this.p[i] = Math.max(-0.01, Math.min(1.08, this.p[i]));
      this.chaud[i] = niveaux[i].crete > 0.84 ? 1 : Math.max(0, this.chaud[i] - dt * 1.4);
      this.cadran(0, i * (h + 7), t.l, h, this.p[i], i ? 'droite' : 'gauche', this.chaud[i]);
    }
  }
  cadran(x, y, l, h, p, nom, chaud) {
    const { g } = this.t, L = this.lampe;
    g.save();
    g.translate(x, y);
    g.beginPath(); g.roundRect(0, 0, l, h, 4); g.clip();
    g.fillStyle = '#57513f'; g.fillRect(0, 0, l, h);
    const f = g.createRadialGradient(l / 2, h * 1.15, 4, l / 2, h, l * 0.62);
    f.addColorStop(0, '#fff3cf'); f.addColorStop(0.45, '#f6dda0'); f.addColorStop(1, '#d6a758');
    g.globalAlpha = 0.12 + 0.88 * L; g.fillStyle = f; g.fillRect(0, 0, l, h); g.globalAlpha = 1;
    const cx = l / 2, R = l * 0.62, cy = h * 0.27 + R, A = Math.asin(Math.min(0.98, l * 0.41 / R));
    const angle = (v) => -A + 2 * A * v, pt = (v, r) => { const a = angle(v); return [cx + Math.sin(a) * r, cy - Math.cos(a) * r]; };
    g.lineWidth = 1.6; g.strokeStyle = '#1d1a12'; g.beginPath(); g.arc(cx, cy, R, angle(0.07) - Math.PI / 2, angle(0.71) - Math.PI / 2); g.stroke();
    g.lineWidth = 5; g.strokeStyle = '#c5260d'; g.beginPath(); g.arc(cx, cy, R + 2, angle(0.71) - Math.PI / 2, angle(1) - Math.PI / 2); g.stroke();
    g.font = '500 10px Plex'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    GRADUATIONS.forEach(([d, mot]) => {
      const v = 0.71 * Math.pow(10, d / 20), a = pt(v, R), b = pt(v, R + (mot ? 7 : 4)), c = pt(v, R + 11);
      g.strokeStyle = g.fillStyle = d > 0 ? '#a81c08' : '#1d1a12'; g.lineWidth = mot ? 1.4 : 1;
      g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke();
      if (mot) g.fillText(mot, c[0], c[1]);
    });
    g.fillStyle = '#1d1a12'; g.font = '900 17px Pochoir'; g.textAlign = 'left'; g.fillText('VU', l * 0.07, h - 15);
    g.font = 'italic 15px Note'; g.textAlign = 'right'; g.fillText(nom, l * 0.93, h - 15);
    g.fillStyle = chaud > 0.05 ? '#ff2a08' : '#5d1407'; if (chaud > 0.05) { g.shadowColor = '#ff3a1d'; g.shadowBlur = 12; }
    g.beginPath(); g.arc(l * 0.93, 13, 3.6, 0, TAU); g.fill(); g.shadowBlur = 0; g.shadowColor = 'transparent';
    const a = pt(p, R + 5), b = pt(p, R * 0.2);
    g.strokeStyle = '#0003'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(b[0] + 3, b[1] + 4); g.lineTo(a[0] + 3, a[1] + 4); g.stroke();
    g.strokeStyle = '#120f08'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(...b); g.lineTo(...a); g.stroke();
    const o = g.createLinearGradient(0, h - 13, 0, h); // le pivot est sous la fenêtre : l'aiguille en sort
    o.addColorStop(0, '#17130a00'); o.addColorStop(0.55, '#17130a66'); o.addColorStop(1, '#0c0a05');
    g.fillStyle = o; g.fillRect(0, h - 13, l, 13);
    const v = g.createLinearGradient(0, 0, l * 0.6, h);
    v.addColorStop(0, '#ffffff47'); v.addColorStop(0.36, '#ffffff14'); v.addColorStop(0.37, '#ffffff00');
    g.fillStyle = v; g.fillRect(0, 0, l, h);
    g.strokeStyle = '#000a'; g.lineWidth = 3; g.strokeRect(0, 0, l, h);
    g.restore();
  }
}

/* ---------- La forme d'onde ----------
   En grand : quinze secondes autour du point de lecture, le grave en vert. En bas : le morceau entier. */
const TETE = 0.34, FENETRE = 15;
export class Onde {
  constructor(grande, petite) { this.G = toile(grande); this.P = toile(petite); }
  secondeA(x) { return (x / Math.max(1, this.G.l) - TETE) * FENETRE; }
  dessiner(m, it, pos, fondu) {
    const a = it && it.a && it.a.crete ? it.a : null, t = this.G;
    if (t.debut()) {
      const { g, l, h } = t, mil = h / 2, tete = l * TETE, k = it && it.a ? it.a.gain : 1;
      g.fillStyle = '#ffffff14'; g.fillRect(0, Math.round(mil), l, 1);
      if (a) {
        const pas = 3, s0 = pos - TETE * FENETRE;
        for (let x = 0; x < l; x += pas) {
          const s = s0 + x / l * FENETRE, i0 = Math.floor(s * 100), i1 = Math.max(i0 + 1, Math.floor((s + pas / l * FENETRE) * 100));
          let c = 0, b = 0;
          for (let i = i0; i < i1; i++) if (i >= 0 && i < a.crete.length) { if (a.crete[i] > c) c = a.crete[i]; if (a.basses[i] > b) b = a.basses[i]; }
          if (!c) continue;
          const H = Math.min(mil - 2, Math.pow(c / 255 * k, 0.8) * mil), B = Math.min(H, Math.pow(b / 255 * k, 0.85) * mil * 0.92), passe = x < tete;
          g.fillStyle = passe ? '#6b6a66' : '#ebe8e1'; g.fillRect(x, mil - H, pas - 1, H * 2);
          g.fillStyle = passe ? '#1d7a36' : '#3dff6b'; g.fillRect(x, mil - B, pas - 1, B * 2);
        }
        // où le fondu commence, où le morceau s'arrête vraiment
        const X = (s) => tete + (s - pos) / FENETRE * l;
        if (fondu) { const x0 = X(fondu[0]), x1 = X(fondu[1]); if (x1 > 0 && x0 < l) { g.fillStyle = '#ff3a1d2e'; g.beginPath(); g.moveTo(x0, 0); g.lineTo(x1, mil); g.lineTo(x0, h); g.closePath(); g.fill(); g.fillStyle = '#ff3a1d'; g.fillRect(x0, 0, 1.5, h); } }
      } else if (it && it.type !== 'micro') { // pas encore analysé : une trame qui respire
        const q = performance.now() / 500;
        for (let x = 0; x < l; x += 3) { const H = 3 + 5 * Math.abs(Math.sin(x * 0.05 + q)); g.fillStyle = '#3a4a3e'; g.fillRect(x, mil - H, 2, H * 2); }
      } else { // rien dans la platine : ce qui sort de la console, en direct
        const an = m.mesures && m.mesures.gauche;
        if (an) {
          an.getFloatTimeDomainData(m.tampon);
          g.strokeStyle = '#3dff6b'; g.lineWidth = 1.5; g.shadowColor = '#3dff6b'; g.shadowBlur = 7;
          g.beginPath();
          for (let x = 0; x <= l; x += 2) { const v = m.tampon[Math.floor(x / l * 1023)]; g.lineTo(x, mil - Math.max(-1, Math.min(1, v * 1.7)) * (mil - 3)); }
          g.stroke(); g.shadowBlur = 0;
        }
      }
      if (it && it.type !== 'micro') { g.fillStyle = '#ff3a1d'; g.fillRect(tete - 1, 0, 2, h); g.beginPath(); g.moveTo(tete - 6, 0); g.lineTo(tete + 6, 0); g.lineTo(tete, 8); g.closePath(); g.fill(); }
    }
    const p = this.P;
    if (p.debut() && it && it.type !== 'micro') {
      const { g, l, h } = p, d = (a && a.duree) || it.duree || 1, part = pos / d;
      if (a) {
        if (this.vu !== a || this.larg !== l) { // calculé une fois par morceau
          const n = Math.floor(l / 2), v = new Uint8Array(n);
          for (let x = 0; x < n; x++) { let c = 0; for (let i = Math.floor(x / n * a.crete.length), f = Math.floor((x + 1) / n * a.crete.length); i < f; i++) if (a.crete[i] > c) c = a.crete[i]; v[x] = c; }
          this.vu = a; this.larg = l; this.v = v;
        }
        for (let x = 0; x < this.v.length; x++) { const H = Math.max(1, this.v[x] / 255 * h); g.fillStyle = x * 2 / l < part ? '#1d7a36' : '#8d8b85'; g.fillRect(x * 2, h - H, 1.3, H); }
      } else { g.fillStyle = '#2b2d31'; g.fillRect(0, h - 4, l, 3); g.fillStyle = '#1d7a36'; g.fillRect(0, h - 4, l * part, 3); }
      g.fillStyle = '#ff3a1d'; g.fillRect(l * part - 1, 0, 2, h);
      if (fondu && d) { g.fillStyle = '#ff3a1d99'; g.fillRect(fondu[0] / d * l, 0, 1, h); }
    }
  }
}
