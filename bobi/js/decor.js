/* Ce qui se dessine par-dessus le sol : traces, objets, décor, entités, effets. */
import { props, TS, noeuds } from './carte.js';
import { M } from './monde.js';
import { dessinerVehicule } from './vehicules.js';
import { dessinerPerso } from './persos.js';
import { vueRect, ecrire, largeurTexte } from './rendu.js';
import { dessinerMeuble, dessinerRue } from './meubles.js';
import { dessinerFaune } from './vie.js';

const visible = (x, y, marge = 40) => { const [a, b, c, d] = vueRect(marge); return x > a && x < c && y > b && y < d; };

export function dessinerSol(bx, ex) {
  // pendant une infiltration : le cône de vision de chaque garde, au sol, qui rougit avec son soupçon
  for (const g of M.cones || []) {
    if (g.mort || g.neutralise || !visible(g.x, g.y, 120)) continue;
    const s = Math.min(1, g.soupcon || 0);
    // sur la couche lumineuse : la nuit ne l'éteint pas, on le voit toujours
    ex.fillStyle = `rgba(${Math.round(235 + 20 * s)},${Math.round(232 - 170 * s)},${Math.round(225 - 175 * s)},${0.13 + 0.22 * s})`;
    ex.beginPath(); ex.moveTo(g.x, g.y); ex.arc(g.x, g.y, g.vue, g.ang - g.demi, g.ang + g.demi); ex.closePath(); ex.fill();
    ex.strokeStyle = `rgba(235,232,225,${0.25 + 0.4 * s})`; ex.lineWidth = 0.6; ex.stroke();
  }
  // traces : pneus, flaques de sang, brûlures
  for (const t of M.traces) {
    if (!visible(t.x, t.y, 60)) continue;
    if (t.type === 'pneu') { bx.strokeStyle = `rgba(8,8,9,${t.a})`; bx.lineWidth = 1.6; bx.beginPath(); bx.moveTo(t.x, t.y); bx.lineTo(t.x2, t.y2); bx.stroke(); }
    else if (t.type === 'flaque') { bx.fillStyle = 'rgba(112,6,10,.9)'; bx.beginPath(); bx.ellipse(t.x, t.y, t.r * 1.3, t.r, 0.4, 0, 7); bx.fill(); bx.fillStyle = 'rgba(168,16,20,.8)'; bx.beginPath(); bx.ellipse(t.x - t.r * 0.2, t.y - t.r * 0.15, t.r * 0.7, t.r * 0.5, 0.4, 0, 7); bx.fill(); bx.fillStyle = 'rgba(255,190,190,.18)'; bx.fillRect(Math.round(t.x - t.r * 0.4), Math.round(t.y - t.r * 0.5), 2, 1); }
    else if (t.type === 'brulure') { const g = bx.createRadialGradient(t.x, t.y, 0, t.x, t.y, t.r); g.addColorStop(0, 'rgba(0,0,0,.8)'); g.addColorStop(1, 'rgba(0,0,0,0)'); bx.fillStyle = g; bx.fillRect(t.x - t.r, t.y - t.r, t.r * 2, t.r * 2); }
  }
  // le décor bas
  for (const p of props) {
    if (!visible(p.x, p.y, p.type === 'ticker' || p.type === 'guirlande' ? 340 : 30)) continue;
    if (p.type === 'meuble') { dessinerMeuble(bx, ex, p, M.t); continue; }
    if (p.type === 'tente' || p.type === 'sacs' || p.type === 'encombrant' || p.type === 'caddie' || p.type === 'epaveRue' || p.type === 'abribus' || p.type === 'brasero' || p.type === 'entree') { dessinerRue(bx, ex, p, M.t); continue; }
    switch (p.type) {
      case 'bougie': bx.fillStyle = '#d6d2c8'; bx.fillRect(p.x, p.y, 1, 2); ex.fillStyle = Math.sin(M.t * 11 + p.x) > -0.3 ? 'rgba(255,210,140,.95)' : 'rgba(255,190,110,.6)'; ex.fillRect(p.x, p.y - 1, 1, 1); break;
      case 'photo': bx.fillStyle = '#d6d2c8'; bx.fillRect(p.x - 2, p.y - 2, 5, 4); bx.fillStyle = '#45474c'; bx.fillRect(p.x - 1, p.y - 1, 3, 2); break;
      case 'distrib': bx.fillStyle = 'rgba(0,0,0,.4)'; bx.fillRect(p.x - 6, p.y - 7, 14, 16); bx.fillStyle = '#b8b5ae'; bx.fillRect(p.x - 5, p.y - 8, 10, 15); bx.fillStyle = '#7d6a50'; bx.fillRect(p.x - 4, p.y - 6, 4, 4); bx.fillRect(p.x + 1, p.y - 1, 3, 4); bx.fillRect(p.x - 4, p.y + 3, 4, 3); ex.fillStyle = 'rgba(255,236,200,.4)'; ex.fillRect(p.x - 1, p.y - 2, 1, 1); break;
      case 'pompe': bx.fillStyle = 'rgba(0,0,0,.4)'; bx.fillRect(p.x - 3, p.y - 3, 8, 9); bx.fillStyle = '#d6d2c8'; bx.fillRect(p.x - 3, p.y - 4, 6, 8); bx.fillStyle = '#1c7a36'; bx.fillRect(p.x - 3, p.y - 4, 6, 2); bx.fillStyle = '#17181b'; bx.fillRect(p.x + 3, p.y - 1, 2, 1); ex.fillStyle = 'rgba(61,255,107,.85)'; ex.fillRect(p.x - 2, p.y - 1, 4, 1); break;
      case 'borne': bx.fillStyle = '#2b2d31'; bx.fillRect(p.x - 1, p.y - 1, 3, 3); bx.fillStyle = '#9a9890'; bx.fillRect(p.x - 1, p.y - 1, 3, 1); break;
      case 'poubelle': bx.fillStyle = '#1f2024'; bx.fillRect(p.x - 3, p.y - 3, 6, 6); bx.fillStyle = '#45474c'; bx.fillRect(p.x - 3, p.y - 3, 6, 1); if (p.renversee) { bx.fillStyle = '#5c5e63'; bx.fillRect(p.x + 3, p.y, 4, 2); } break;
      case 'terrasse': bx.fillStyle = '#3a3936'; bx.beginPath(); bx.arc(p.x, p.y, 3, 0, 7); bx.fill(); bx.fillStyle = '#5c5a55'; bx.fillRect(p.x - 6, p.y - 1, 2, 2); bx.fillRect(p.x + 4, p.y - 1, 2, 2); break;
      case 'affiche': {
        const [dx, dy] = p.mur;
        bx.fillStyle = '#c9c6bd'; bx.fillRect(p.x + dx * 7 - (dy ? 4 : 1), p.y + dy * 7 - (dx ? 4 : 1), dy ? 8 : 2, dx ? 8 : 2);
        bx.fillStyle = '#2b2d31'; bx.fillRect(p.x + dx * 7 - (dy ? 3 : 0), p.y + dy * 7 - (dx ? 3 : 0), dy ? 5 : 1, dx ? 5 : 1);
        break;
      }
      case 'cabine': bx.fillStyle = '#1a1b1e'; bx.fillRect(p.x - 4, p.y - 4, 8, 8); bx.fillStyle = '#74767b'; bx.fillRect(p.x - 4, p.y - 4, 8, 1); ex.fillStyle = 'rgba(235,232,225,.7)'; ex.fillRect(p.x - 2, p.y - 2, 4, 3); break;
      case 'taureau': {
        bx.fillStyle = '#3a3936'; bx.beginPath(); bx.ellipse(p.x, p.y, 13, 7, 0, 0, 7); bx.fill();
        bx.fillStyle = '#48463f'; bx.beginPath(); bx.ellipse(p.x + 12, p.y, 5, 4, 0, 0, 7); bx.fill();
        bx.strokeStyle = '#8d8a82'; bx.beginPath(); bx.moveTo(p.x + 14, p.y - 3); bx.quadraticCurveTo(p.x + 18, p.y - 8, p.x + 21, p.y - 6); bx.moveTo(p.x + 14, p.y + 3); bx.quadraticCurveTo(p.x + 18, p.y + 8, p.x + 21, p.y + 6); bx.stroke();
        if (M.taureauGonfle) { bx.fillStyle = 'rgba(61,255,107,.25)'; bx.beginPath(); bx.ellipse(p.x, p.y, 26, 15, 0, 0, 7); bx.fill(); }
        break;
      }
      case 'enseigne': {
        const l = p.lum;
        // un commerce soldé : l'enseigne éteinte, et un mot à la bombe sur le rideau
        if (p.solde) { ex.fillStyle = 'rgba(141,138,130,.85)'; const t = 'SOLDÉ'; if (p.axe === 'h') ecrire(ex, t, p.x - largeurTexte(t) / 2, p.y + (p.cote === -1 ? -7 : 2)); else { const x = p.x + (p.cote === -1 ? -7 : 4); for (let i = 0; i < t.length; i++) ecrire(ex, t[i], x, p.y - t.length * 3 + i * 6); } break; }
        if (l && l._i < 0.25) break;
        ex.fillStyle = p.vert ? '#3dff6b' : '#f2ece0';
        if (p.axe === 'h') ecrire(ex, p.texte, p.x - largeurTexte(p.texte) / 2, p.y + (p.cote === -1 ? -7 : 2));
        else { const x = p.x + (p.cote === -1 ? -7 : 4); for (let i = 0; i < p.texte.length; i++) ecrire(ex, p.texte[i], x, p.y - p.texte.length * 3 + i * 6); }
        break;
      }
      case 'guirlande': {
        for (let k = 0; k <= p.n; k++) {
          const u = k / p.n, x = p.x + (p.x2 - p.x) * u, y = p.y + (p.y2 - p.y) * u + Math.sin(u * Math.PI) * 4;
          const on = Math.sin(M.t * 2 + k * 1.7 + p.x) > -0.6;
          ex.fillStyle = on ? (k % 3 ? 'rgba(255,230,180,.9)' : 'rgba(61,255,107,.9)') : 'rgba(120,110,90,.4)';
          ex.fillRect(Math.round(x), Math.round(y), 1, 1);
        }
        bx.strokeStyle = 'rgba(20,20,22,.6)'; bx.beginPath(); bx.moveTo(p.x, p.y); bx.quadraticCurveTo((p.x + p.x2) / 2, (p.y + p.y2) / 2 + 8, p.x2, p.y2); bx.stroke();
        break;
      }
      case 'ticker': {
        const w = p.largeur * TS;
        bx.fillStyle = '#060607'; bx.fillRect(p.x - w / 2, p.y - 5, w, 9);
        ex.save(); ex.beginPath(); ex.rect(p.x - w / 2 + 1, p.y - 4, w - 2, 7); ex.clip();
        ex.fillStyle = M.krach ? '#ebe8e1' : '#3dff6b';
        const t = M.bandeau || 'CAC40 +4,15%   SABLIER +3,2%   INDICE +7%   PREBENDES PATRIMOINE +22%   REBOND +11%   DIVIDENDO +12%   HORS-BILAN +8%   LOYERS +22%   SALAIRES 0,0%   COTE MOYENNE +0,4%   EXPULSIONS : OBJECTIF ATTEINT   URGENCES : FERME   BANQUE ALIMENTAIRE +31%   CONFIANCE : STABLE   PARAPLUIES +18%   MERCURE -100%   PLUIE +100%   PROCHAIN RECALCUL 4:15   ';
        const lt = largeurTexte(t);
        const o = (M.t * 22) % lt;
        ecrire(ex, t, p.x - w / 2 - o, p.y - 3); ecrire(ex, t, p.x - w / 2 - o + lt, p.y - 3);
        ex.restore();
        break;
      }
    }
  }
  // ce qu'on peut ramasser
  for (const o of M.objets) {
    if (!visible(o.x, o.y)) continue;
    const pulse = 0.5 + Math.sin(M.t * 5 + o.x) * 0.5;
    if (o.type === 'tampon') { ex.fillStyle = `rgba(61,255,107,${0.5 + pulse * 0.5})`; ecrire(ex, '15', o.x - 3, o.y - 2); ex.fillRect(o.x - 5, o.y - 4, 1, 8); ex.fillRect(o.x + 5, o.y - 4, 1, 8); }
    else if (o.type === 'argent') { bx.fillStyle = '#1c7a36'; bx.fillRect(o.x - 3, o.y - 2, 6, 4); bx.fillStyle = '#3dff6b'; bx.fillRect(o.x - 2, o.y - 1, 1, 2); ex.fillStyle = `rgba(61,255,107,${pulse * 0.5})`; ex.fillRect(o.x - 3, o.y - 2, 6, 1); }
    else if (o.type === 'arme') { bx.fillStyle = '#2b2d31'; bx.fillRect(o.x - 4, o.y - 1, 8, 2); bx.fillStyle = '#74767b'; bx.fillRect(o.x - 4, o.y - 1, 8, 1); ex.fillStyle = `rgba(235,232,225,${pulse * 0.6})`; ex.fillRect(o.x - 5, o.y - 3, 1, 1); }
    else if (o.type === 'caisse') { bx.fillStyle = '#4a463e'; bx.fillRect(o.x - 4, o.y - 4, 8, 8); bx.strokeStyle = '#2a2722'; bx.beginPath(); bx.moveTo(o.x - 4, o.y - 4); bx.lineTo(o.x + 4, o.y + 4); bx.moveTo(o.x + 4, o.y - 4); bx.lineTo(o.x - 4, o.y + 4); bx.stroke(); ex.fillStyle = `rgba(61,255,107,${pulse * 0.7})`; ex.fillRect(o.x - 1, o.y - 6, 2, 1); }
    else if (o.type === 'objet') { ex.fillStyle = `rgba(235,232,225,${0.6 + pulse * 0.4})`; ex.fillRect(o.x - 3, o.y - 2, 6, 4); ex.fillStyle = '#0d0e10'; ex.fillRect(o.x - 2, o.y - 1, 4, 1); }
  }
  // repères de mission au sol
  for (const mk of M.marqueurs || []) {
    if (!visible(mk.x, mk.y, 20)) continue;
    const r = 7 + Math.sin(M.t * 4) * 2;
    ex.strokeStyle = 'rgba(61,255,107,.85)'; ex.lineWidth = 1; ex.beginPath(); ex.ellipse(mk.x, mk.y, r * (mk.rayon ? mk.rayon / 10 : 1), r * 0.7 * (mk.rayon ? mk.rayon / 10 : 1), 0, 0, 7); ex.stroke();
  }
}

export function dessinerEntites(bx, ex) {
  const t = M.t;
  const pluie = M.meteo.pluie;
  for (const p of M.persos) if (p.mort && visible(p.x, p.y)) dessinerPerso(bx, ex, p, t, pluie);
  dessinerFaune(bx, ex);
  for (const v of M.vehicules) if (visible(v.x, v.y, 30)) dessinerVehicule(bx, ex, v, t, (c) => dessinerPerso(bx, ex, c, t, 0));
  for (const p of M.persos) if (!p.mort && !p.drone && visible(p.x, p.y)) {
    dessinerPerso(bx, ex, p, t, pluie);
    if (p.touche > 0) { p.touche -= M.dt; ex.fillStyle = 'rgba(235,232,225,.5)'; ex.fillRect(Math.round(p.x) - 2, Math.round(p.y) - 2, 4, 4); }
  }
  // balles traçantes
  for (const b of M.balles) {
    if (b.roquette) { bx.fillStyle = '#9a9890'; bx.fillRect(Math.round(b.x) - 1, Math.round(b.y) - 1, 3, 3); ex.fillStyle = '#ffe9c0'; ex.fillRect(Math.round(b.x - b.vx * 0.012), Math.round(b.y - b.vy * 0.012), 2, 2); continue; }
    ex.strokeStyle = b.tireur && b.tireur.faction === 'cac40' ? 'rgba(61,255,107,.9)' : 'rgba(255,248,230,.9)';
    ex.lineWidth = 1; ex.beginPath(); ex.moveTo(b.x - b.vx * 0.016, b.y - b.vy * 0.016); ex.lineTo(b.x, b.y); ex.stroke();
  }
  // éclairs de bouche
  for (const e of M.eclats) {
    ex.save(); ex.translate(e.x, e.y); ex.rotate(e.ang);
    ex.fillStyle = '#fff6e0'; ex.fillRect(0, -1, e.taille + 1, 2); ex.fillRect(1, -2, 1, 4);
    ex.restore();
  }
  for (const p of M.particules) {
    if (!visible(p.x, p.y, 30)) continue;
    const k = p.vie / p.max;
    switch (p.type) {
      case 'etincelle': ex.fillStyle = k > 0.5 ? '#fff6e0' : '#3dff6b'; ex.fillRect(Math.round(p.x), Math.round(p.y), 1, 1); break;
      case 'feu': ex.fillStyle = k > 0.6 ? '#fff6e0' : k > 0.3 ? '#d9cfa8' : '#3dff6b'; ex.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 2 + (k > 0.5 ? 1 : 0), 2); break;
      case 'fumee': bx.fillStyle = `rgba(70,72,78,${0.35 * k})`; bx.beginPath(); bx.arc(p.x, p.y, p.taille || 3, 0, 7); bx.fill(); break;
      case 'debris': bx.fillStyle = '#26272b'; bx.fillRect(Math.round(p.x), Math.round(p.y), 2, 1); break;
      case 'douille': bx.fillStyle = '#b8a77a'; bx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1); break;
      case 'encre': bx.fillStyle = 'rgba(176,14,18,.95)'; bx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1); break;
      case 'poussiere': bx.fillStyle = `rgba(140,140,138,${0.5 * k})`; bx.beginPath(); bx.arc(p.x, p.y, (p.taille || 2) * (2 - k), 0, 7); bx.fill(); break;
      case 'billet': bx.save(); bx.translate(p.x, p.y); bx.rotate(p.rot || 0); bx.fillStyle = '#1c7a36'; bx.fillRect(-2, -1, 4, 2); bx.restore(); break;
    }
  }
}

export function dessinerHauts(bx, ex) {
  const t = M.t, cx = M.camera.x, cy = M.camera.y;
  for (const p of props) {
    if (!visible(p.x, p.y, 40)) continue;
    if (p.type === 'lampadaire') {
      const hx = p.x + (p.dx || 0), hy = p.y + (p.dy || 0);
      const f = 0.06;
      const tx = hx + (hx - cx) * f, ty = hy + (hy - cy) * f;
      bx.strokeStyle = '#3a3c41'; bx.lineWidth = 1; bx.beginPath(); bx.moveTo(p.x, p.y); bx.lineTo(tx, ty); bx.stroke();
      bx.fillStyle = '#5c5e63'; bx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 2, 2);
      bx.fillStyle = '#2b2d31'; bx.fillRect(Math.round(tx) - 2, Math.round(ty) - 1, 4, 2);
      const l = p.lum;
      if (l && l._i > 0.3) { ex.fillStyle = '#fff6e0'; ex.fillRect(Math.round(tx) - 1, Math.round(ty), 2, 1); }
    } else if (p.type === 'arbre') {
      const f = (p.taille || 10) / 430;
      const x = p.x + (p.dx || 0), y = p.y + (p.dy || 0);
      const tx = x + (x - cx) * f, ty = y + (y - cy) * f, r = (p.taille || 10) * (p.cedre ? 1.1 : 0.62);
      bx.fillStyle = 'rgba(0,0,0,.35)'; bx.beginPath(); bx.arc(x + 2, y + 3, r * 0.9, 0, 7); bx.fill();
      bx.fillStyle = '#18221c'; bx.beginPath(); bx.arc(tx, ty, r, 0, 7); bx.fill();
      bx.fillStyle = '#22302a'; bx.beginPath(); bx.arc(tx - r * 0.25, ty - r * 0.25, r * 0.68, 0, 7); bx.fill();
      bx.fillStyle = '#2c3d33'; bx.beginPath(); bx.arc(tx - r * 0.35, ty - r * 0.35, r * 0.3, 0, 7); bx.fill();
      // l'eau qui goutte des feuilles
      if (M.meteo.pluie > 0.4 && Math.random() < 0.05) { bx.fillStyle = 'rgba(200,205,210,.4)'; bx.fillRect(Math.round(tx + (Math.random() - 0.5) * r * 2), Math.round(ty + (Math.random() - 0.5) * r * 2), 1, 1); }
    } else if (p.type === 'feu') {
      const n = noeuds[p.noeud];
      bx.fillStyle = '#1a1b1e'; bx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 2, 3, 5);
      if (n && n.feu) {
        const ph = n.feu.phase;
        ex.fillStyle = ph === 0 ? '#3dff6b' : '#ebe8e1'; ex.fillRect(Math.round(p.x), Math.round(p.y) - 1, 1, 1);
        ex.fillStyle = ph === 2 ? '#3dff6b' : '#ebe8e1'; ex.fillRect(Math.round(p.x), Math.round(p.y) + 1, 1, 1);
      }
    }
  }
  // les drones, au-dessus de tout
  for (const p of M.persos) {
    if (!p.drone || p.mort || !visible(p.x, p.y)) continue;
    bx.save(); bx.translate(Math.round(p.x), Math.round(p.y)); bx.rotate(p.ang);
    bx.fillStyle = 'rgba(0,0,0,.35)'; bx.fillRect(-4, 6, 8, 4);
    bx.fillStyle = '#0d0e10'; bx.fillRect(-3, -3, 6, 6);
    bx.fillStyle = '#45474c'; for (const [dx, dy] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) { bx.fillRect(dx - 2, dy, 4, 1); }
    bx.restore();
    // un contrôle de cote : le drone tient sa cible dans un faisceau
    if (p.scan) {
      const c = p.scan, a = 0.16 + 0.08 * Math.sin(t * 18);
      ex.fillStyle = `rgba(235,232,225,${a})`;
      ex.beginPath(); ex.moveTo(p.x - 1.5, p.y); ex.lineTo(c.x - 9, c.y + 2); ex.lineTo(c.x + 9, c.y + 2); ex.lineTo(p.x + 1.5, p.y); ex.closePath(); ex.fill();
      ex.strokeStyle = `rgba(61,255,107,${0.5 + 0.4 * Math.sin(t * 9)})`; ex.lineWidth = 0.8;
      ex.beginPath(); ex.ellipse(c.x, c.y + 2, 10, 4, 0, 0, 7); ex.stroke();
      const yb = c.y - 6 + ((t * 14) % 12); ex.fillStyle = 'rgba(61,255,107,.7)'; ex.fillRect(c.x - 7, yb, 14, 1);
    }
    ex.fillStyle = Math.floor(t * 6) % 2 ? '#3dff6b' : '#0b2a15'; ex.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
  }
  // le chevron au-dessus des objectifs
  for (const mk of M.marqueurs || []) {
    if (!visible(mk.x, mk.y, 20)) continue;
    const y = mk.y - 18 - Math.sin(t * 4) * 3;
    ex.fillStyle = '#3dff6b';
    ex.beginPath(); ex.moveTo(mk.x - 4, y - 4); ex.lineTo(mk.x + 4, y - 4); ex.lineTo(mk.x, y + 2); ex.closePath(); ex.fill();
  }
}
