/* Les intérieurs (bars, kebabs, tabacs, épiceries de nuit, laveries, halls de cité, appartements...),
   leurs meubles, les gens qui y sont, et le mobilier de la rue qui raconte la ville :
   tentes sous les ponts, matelas, sacs-poubelle, épaves, abribus, braseros. */

// sortes d'intérieurs ordinaires, et ce qu'on écrit au-dessus de la porte
export const ENSEIGNE_DE = { resto: 'RESTO', boite: 'LE KRACH', friperie: 'FRIPES', salleJeux: 'JACKPOT', garageAuto: 'GARAGE', bar: 'BAR', kebab: 'KEBAB', tabac: 'TABAC', epicerie: 'EPICERIE', laverie: 'LAVERIE', pharmacie: '+', hotel: 'HOTEL', banque: 'BANQUE', hall: '', appart: '', bureau: '', entrepot: '' };
export const SORTES_PAR_ZONE = {
  2: ['bar', 'bar', 'kebab', 'tabac', 'appart', 'appart', 'epicerie', 'pharmacie'],
  3: ['bar', 'pharmacie', 'hotel', 'tabac', 'banque', 'kebab', 'appart', 'epicerie'],
  4: ['appart', 'appart', 'bar', 'tabac', 'epicerie', 'laverie'],
  5: ['kebab', 'hotel', 'laverie', 'bar', 'epicerie', 'tabac'],
  6: ['bureau', 'bureau', 'banque', 'hotel'],
  7: ['appart', 'appart', 'epicerie', 'laverie', 'bar', 'kebab'],
  1: ['appart', 'bar', 'epicerie'],
  9: ['entrepot', 'entrepot', 'appart'],
  10: ['hall', 'hall', 'epicerie', 'kebab', 'laverie']
};

/* ---------- Les adresses qui changent de métier ----------
   Quelques commerces tirés au hasard deviennent ce que la ville n'avait pas encore : un restaurant, une boîte,
   une friperie, une salle de jeux, un garage. Toujours les mêmes, choisis par leur distance à un lieu connu. */
export function convertir(ouverts, lieux, TS) {
  const centre = (b) => ({ x: (b.x + b.w / 2) * TS, y: (b.y + b.h / 2) * TS });
  const pris = new Set();
  const prendre = (sortes, l, rang, nouvelle, nom) => {
    if (!l) return;
    const c = ouverts.filter(([b, s]) => sortes.includes(s) && !pris.has(b)).sort((a, z) => { const ca = centre(a[0]), cz = centre(z[0]); return Math.hypot(ca.x - l.x, ca.y - l.y) - Math.hypot(cz.x - l.x, cz.y - l.y); });
    const e = c[rang];
    if (!e) return;
    pris.add(e[0]); e[1] = nouvelle; e[0].nom = nom;
  };
  // le plus proche de Plumereau reste un bar (le Dernier Métro) : on prend le suivant
  prendre(['bar'], lieux.plumereau, 1, 'resto', 'Chez Paulette');
  prendre(['bar'], lieux.jeanJaures, 0, 'boite', 'Le Krach');
  prendre(['kebab', 'bar'], lieux.gare, 1, 'resto', 'Le Relais de la Gare');
  prendre(['epicerie', 'tabac'], lieux.halles, 0, 'friperie', 'Friperie Solidaire');
  prendre(['epicerie', 'laverie'], lieux.cite, 0, 'friperie', 'Fripes de la Cité');
  prendre(['tabac', 'bar'], lieux.gare, 0, 'salleJeux', 'Salle Jackpot');
  prendre(['entrepot', 'laverie', 'epicerie'], lieux.casse || lieux.gare, 0, 'garageAuto', 'Garage Pignon');
}

/* ---------- Meubler un intérieur ---------- */
// h : outils de la carte { propA, TS, R, tuile, T, solide(x,y) }
export function meubler(b, sorte, h) {
  const { TS, R } = h;
  b.sorte = sorte;
  b.occupants = [];
  const x0 = (b.x + 1) * TS, y0 = (b.y + 1) * TS, x1 = (b.x + b.w - 1) * TS, y1 = (b.y + b.h - 1) * TS;
  const W = x1 - x0, Hh = y1 - y0;
  if (W < 32 || Hh < 32) return;
  const p = b.portes[0];
  // le mur du fond : à l'opposé de la porte
  const porteH = p ? p[1] === b.y || p[1] === b.y + b.h - 1 : true;
  const porteHaut = p && p[1] === b.y, porteGauche = p && p[0] === b.x;
  const fond = porteH ? (porteHaut ? 'bas' : 'haut') : (porteGauche ? 'droite' : 'gauche');
  const m = (sorte, x, y, w, hh, o = {}) => meuble(h, sorte, x, y, w, hh, o);
  const occ = (role, x, y, ang = 0, o = {}) => b.occupants.push({ role, x, y, ang, ...o });
  // le long du fond
  const longFond = (sorteM, epaisseur, recul = 4) => {
    if (fond === 'haut') return m(sorteM, x0 + 6, y0 + recul, W - 12, epaisseur);
    if (fond === 'bas') return m(sorteM, x0 + 6, y1 - recul - epaisseur, W - 12, epaisseur);
    if (fond === 'gauche') return m(sorteM, x0 + recul, y0 + 6, epaisseur, Hh - 12);
    return m(sorteM, x1 - recul - epaisseur, y0 + 6, epaisseur, Hh - 12);
  };
  const derriere = (d) => fond === 'haut' ? [x0 + W / 2, y0 + d] : fond === 'bas' ? [x0 + W / 2, y1 - d] : fond === 'gauche' ? [x0 + d, y0 + Hh / 2] : [x1 - d, y0 + Hh / 2];
  const angFace = fond === 'haut' ? Math.PI / 2 : fond === 'bas' ? -Math.PI / 2 : fond === 'gauche' ? 0 : Math.PI;
  const auHasard = (marge = 12) => [x0 + marge + R() * Math.max(1, W - marge * 2), y0 + marge + R() * Math.max(1, Hh - marge * 2)];
  switch (sorte) {
    case 'bar': {
      longFond('bouteilles', 3, 1);
      longFond('comptoir', 6, 7);
      const [bxx, byy] = derriere(4); occ('barman', bxx, byy, angFace);
      const n = Math.max(1, Math.floor(W * Hh / 2600));
      for (let i = 0; i < n; i++) { const [x, y] = auHasard(18); m('table', x, y, 9, 9, { rond: 1 }); for (const a of [0, 1.6, 3.2, 4.7]) m('chaise', x + Math.cos(a) * 8, y + Math.sin(a) * 8, 3, 3); if (R() < 0.7) occ('client', x + 8, y, Math.PI); }
      if (W > 70) { const [x, y] = auHasard(10); m('arcade', x, y, 7, 6); }
      m('juke', x0 + 4, y0 + 4, 5, 6);
      occ('fumeur', null, null);
      break;
    }
    case 'resto': {
      // des nappes, des bougies, un serveur fatigué
      longFond('comptoir', 5, 4);
      const [sx, sy] = derriere(9); occ('serveur', sx, sy, angFace);
      const n = Math.max(2, Math.floor(W * Hh / 2200));
      for (let i = 0; i < n; i++) { const [x, y] = auHasard(18); m('nappe', x, y, 12, 9); m('chaise', x - 3, y + 11, 3, 3); m('chaise', x + 9, y - 3, 3, 3); if (R() < 0.6) occ('client', x + 4, y + 12, -Math.PI / 2, { assis: 1 }); }
      m('plante', x0 + 6, y0 + 6, 6, 6, { rond: 1 });
      break;
    }
    case 'boite': {
      // une piste, des platines, un bar au fond, un videur à la porte
      longFond('bouteilles', 3, 1);
      longFond('comptoir', 5, 6);
      const [bxx, byy] = derriere(4); occ('barmaid', bxx, byy, angFace);
      m('piste', x0 + W / 2 - Math.min(40, W / 3), y0 + Hh / 2 - Math.min(26, Hh / 4), Math.min(80, W * 0.66), Math.min(52, Hh / 2));
      m('platines', x0 + 4, y0 + Hh / 2 - 8, 6, 16);
      for (let i = 0; i < Math.max(3, Math.floor(W * Hh / 1800)); i++) { const [x, y] = [x0 + W / 2 + (R() - 0.5) * Math.min(70, W * 0.6), y0 + Hh / 2 + (R() - 0.5) * Math.min(44, Hh * 0.4)]; occ('danseur', x, y, R() * 6.3); }
      occ('videur', null, null);
      break;
    }
    case 'friperie': {
      for (let k = 0; k < Math.max(2, Math.floor(W / 20)); k++) m('portant', x0 + 8 + k * 20, y0 + 10, 4, Math.max(14, Hh - 30));
      m('miroir', x1 - 6, y0 + 6, 3, 14);
      const [x, y] = derriere(10); m('caisse', x, y, 10, 6); occ('fripier', x, y - 6, angFace);
      break;
    }
    case 'salleJeux': {
      for (let k = 0; k < Math.max(3, Math.floor((W - 12) / 10)); k++) m('arcade', x0 + 6 + k * 10, y0 + 4, 7, 6);
      m('billard', x0 + W / 2 - 14, y0 + Hh / 2 - 4, 28, 15);
      const [x, y] = derriere(8); occ('gerant', x, y, angFace);
      occ('client', x0 + W / 2, y0 + Hh / 2 + 16, -Math.PI / 2);
      break;
    }
    case 'garageAuto': {
      m('pont', x0 + W / 2 - 15, y0 + Hh / 2 - 9, 30, 18);
      m('etabli', x0 + 4, y0 + 4, Math.min(30, W - 10), 5);
      m('pneus', x1 - 10, y1 - 10, 7, 7, { rond: 1 });
      occ('mecano', x0 + W / 2, y0 + Hh / 2 + 14, -Math.PI / 2);
      break;
    }
    case 'kebab': {
      longFond('comptoir', 6, 6);
      const [bxx, byy] = derriere(10); m('broche', bxx, byy, 5, 5, { rond: 1 }); occ('cuisto', bxx + 8, byy, angFace);
      m('frigo', x0 + 3, y0 + 3, 6, 10);
      for (let i = 0; i < 2; i++) { const [x, y] = auHasard(16); m('table', x, y, 10, 7); occ('client', x, y + 7, -Math.PI / 2); }
      break;
    }
    case 'tabac': {
      longFond('etagere', 4, 2);
      longFond('comptoir', 6, 9);
      const [bxx, byy] = derriere(6); occ('buraliste', bxx, byy, angFace);
      m('loto', x0 + 4, y1 - 10, 6, 6);
      occ('client', x0 + W / 2, y0 + Hh / 2, angFace + Math.PI);
      break;
    }
    case 'epicerie': {
      for (let k = 0; k < Math.floor(W / 18); k++) m('rayon', x0 + 10 + k * 18, y0 + 10, 5, Hh - 26);
      m('frigos', fond === 'haut' || fond === 'bas' ? x0 + 4 : x0 + 4, y0 + 3, Math.min(W - 8, 40), 5);
      const [x, y] = derriere(10); m('caisse', x, y, 10, 6); occ('epicier', x, y - 6, angFace);
      break;
    }
    case 'laverie': {
      for (let k = 0; k < Math.floor((W - 8) / 11); k++) m('machine', x0 + 6 + k * 11, y0 + 4, 9, 9, { tourne: R() < 0.6 });
      m('banc', x0 + 6, y1 - 10, W - 12, 5);
      occ('client', x0 + W / 2, y1 - 14, -Math.PI / 2, { assis: 1 });
      break;
    }
    case 'pharmacie': {
      longFond('etagere', 4, 2);
      longFond('comptoir', 6, 9);
      const [bxx, byy] = derriere(6); occ('pharmacien', bxx, byy, angFace);
      break;
    }
    case 'hotel': {
      longFond('comptoir', 6, 8);
      const [bxx, byy] = derriere(5); occ('veilleur', bxx, byy, angFace);
      m('canape', x0 + 6, y1 - 12, 16, 7); m('plante', x1 - 8, y1 - 8, 6, 6, { rond: 1 }); m('plante', x0 + 6, y0 + 6, 6, 6, { rond: 1 });
      break;
    }
    case 'banque': {
      longFond('guichet', 6, 8);
      const [bxx, byy] = derriere(5); occ('guichetier', bxx, byy, angFace);
      m('coffre', x0 + 5, y0 + 5, 9, 9);
      m('dab', x1 - 9, y1 - 9, 5, 6);
      occ('vigile', x0 + W / 2, y1 - 10, -Math.PI / 2);
      break;
    }
    case 'hall': {
      m('boites', x0 + 4, y0 + 4, Math.min(30, W - 8), 4);
      m('escalier', x1 - 16, y0 + 4, 12, Math.min(20, Hh - 8));
      m('ascenseur', x1 - 16, y1 - 12, 10, 8);
      for (let i = 0; i < 3; i++) { const [x, y] = auHasard(10); occ(R() < 0.5 ? 'jeune' : 'dealer', x, y, R() * 6); }
      m('matelas', x0 + 6, y1 - 14, 12, 8);
      break;
    }
    case 'appart': {
      m('lit', x0 + 4, y0 + 4, 12, 16); m('canape', x0 + W - 22, y1 - 12, 16, 7); m('tele', x0 + W - 20, y1 - 22, 10, 3);
      m('table', x0 + W / 2, y0 + Hh / 2, 10, 8); m('cuisine', x1 - 6, y0 + 4, 4, Math.min(24, Hh - 8));
      if (R() < 0.5) occ('habitant', x0 + W - 14, y1 - 9, -Math.PI / 2, { assis: 1 });
      if (R() < 0.4) m('cartons', x0 + 6, y1 - 10, 8, 6);
      break;
    }
    case 'bureau': {
      for (let yy = y0 + 8; yy < y1 - 10; yy += 16) for (let xx = x0 + 8; xx < x1 - 12; xx += 18) { m('bureau', xx, yy, 12, 6); if (R() < 0.25) occ('employe', xx + 6, yy + 9, -Math.PI / 2); }
      m('plante', x0 + 4, y1 - 8, 5, 5, { rond: 1 });
      break;
    }
    case 'entrepot': {
      for (let i = 0; i < Math.floor(W * Hh / 700); i++) { const [x, y] = auHasard(8); m(R() < 0.6 ? 'caisse' : 'palette', x, y, 8 + R() * 4, 8 + R() * 4); }
      if (R() < 0.5) occ('gardien', x0 + W / 2, y0 + Hh / 2, 0);
      break;
    }
    // les lieux de l'histoire
    case 'garage': {
      m('etabli', x0 + 4, y0 + 4, 30, 6); m('ecrans', x0 + 50, y0 + 3, 34, 4); m('canape', x1 - 40, y0 + 6, 20, 8); m('tele', x1 - 35, y0 + 22, 10, 3); m('billard', x0 + 172, y0 + 106, 28, 15);
      m('armes', x0 + 4, y1 - 14, 6, 10); m('pneus', x1 - 12, y1 - 12, 8, 8, { rond: 1 }); m('baril', x0 + 40, y1 - 10, 6, 6, { rond: 1, feu: 0 });
      break;
    }
    case 'halles': {
      for (let yy = y0 + 10; yy < y1 - 10; yy += 22) for (let xx = x0 + 10; xx < x1 - 20; xx += 30) m('etal', xx, yy, 20, 8);
      occ('client', x0 + W / 2, y0 + Hh / 2, 0);
      break;
    }
    case 'gare': {
      for (let xx = x0 + 20; xx < x1 - 20; xx += 40) { m('colonne', xx, y0 + Hh / 2, 6, 6, { rond: 1 }); m('banc', xx + 10, y0 + Hh / 2 - 3, 16, 5); }
      m('panneau', x0 + W / 2 - 30, y0 + 4, 60, 6); m('borne', x1 - 20, y0 + 10, 6, 6);
      occ('voyageur', x0 + 40, y0 + Hh / 2 + 10, 0); occ('voyageur', x0 + W - 60, y0 + Hh / 2 - 8, 2); occ('clodo', x0 + 30, y1 - 8, 0, { allonge: 1 });
      break;
    }
    case 'squat': {
      for (let i = 0; i < 4; i++) { const [x, y] = auHasard(10); m('matelas', x, y, 12, 8); }
      m('baril', x0 + W / 2, y0 + Hh / 2, 6, 6, { rond: 1, feu: 1 });
      for (let i = 0; i < 3; i++) { const [x, y] = auHasard(12); occ('crack', x, y, R() * 6); }
      break;
    }
    case 'ivanka': {
      m('lit', x0 + 4, y0 + 4, 14, 18); m('canape', x1 - 22, y1 - 12, 18, 7); m('tele', x1 - 18, y1 - 20, 10, 3); m('cuisine', x1 - 6, y0 + 4, 4, 22); m('plante', x0 + 6, y1 - 8, 6, 6, { rond: 1 }); m('table', x0 + W / 2, y0 + Hh / 2, 10, 8);
      break;
    }
    case 'tour': {
      m('comptoir', x0 + W / 2 - 25, y0 + 10, 50, 6); for (let xx = x0 + 20; xx < x1 - 10; xx += 40) for (const yy of [y0 + 40, y1 - 30]) m('colonne', xx, yy, 8, 8, { rond: 1 });
      m('statue', x0 + W / 2, y0 + Hh / 2, 12, 12, { rond: 1 });
      break;
    }
    case 'siege': {
      m('grandeTable', x0 + W / 2 - 20, y0 + Hh / 2 + 10, 40, 12); for (let k = 0; k < 6; k++) m('chaise', x0 + W / 2 - 18 + k * 7, y0 + Hh / 2 + 6, 3, 3);
      m('ecrans', x0 + 10, y0 + 4, W - 20, 4);
      break;
    }
    case 'casse': {
      for (let i = 0; i < 6; i++) { const [x, y] = auHasard(14); m('epave', x, y, 24, 12, { ang: R() * 3 }); }
      m('presse', x0 + 6, y0 + 6, 20, 16);
      occ('dede', x0 + 30, y0 + 20, 0);
      break;
    }
  }
}
function meuble(h, sorte, x, y, w, hh, o = {}) {
  const pr = h.propA ? null : null;
  void pr;
  const p = { type: 'meuble', sorte, x, y, w, h: hh, ...o };
  h.ajouter(p);
  // collisions : des cercles le long du meuble
  const plein = !['chaise', 'boites', 'escalier', 'bouteilles', 'ecrans', 'panneau', 'tele', 'matelas', 'cartons', 'loto'].includes(sorte);
  if (plein) {
    const r = Math.max(2, Math.min(w, hh) / 2);
    const n = Math.max(1, Math.round(Math.max(w, hh) / (r * 1.6)));
    for (let i = 0; i < n; i++) {
      const u = n === 1 ? 0.5 : i / (n - 1);
      const cx = o.rond ? x : x + (w > hh ? w * u : w / 2), cy = o.rond ? y : y + (w > hh ? hh / 2 : hh * u);
      h.ajouter({ type: 'bloc', x: cx, y: cy, r: r * 0.9, solide: 1 });
    }
  }
  return p;
}

/* ---------- Dessin des meubles ---------- */
export function dessinerMeuble(bx, ex, p, t) {
  const { x, y, w, h } = p;
  const rect = (c, xx = x, yy = y, ww = w, hh = h) => { bx.fillStyle = c; bx.fillRect(Math.round(xx), Math.round(yy), Math.round(ww), Math.round(hh)); };
  const rond = (c, r = w / 2, xx = x, yy = y) => { bx.fillStyle = c; bx.beginPath(); bx.arc(xx, yy, r, 0, 7); bx.fill(); };
  const lum = (c, xx, yy, ww = 1, hh = 1) => { ex.fillStyle = c; ex.fillRect(Math.round(xx), Math.round(yy), ww, hh); };
  switch (p.sorte) {
    case 'nappe': rect('#d6d2c8'); rect('#b8b5ae', x, y + h - 1, w, 1); lum('rgba(255,210,150,.95)', x + w / 2, y + h / 2); break;
    case 'piste': rect('#121214'); for (let i = 0; i < w; i += 6) for (let j2 = 0; j2 < h; j2 += 6) if (((i + j2) / 6 + Math.floor(t * 2)) % 3 === 0) lum('rgba(61,255,107,.22)', x + i, y + j2, 5, 5); break;
    case 'platines': rect('#1a1a1c'); lum('rgba(61,255,107,.9)', x + 1, y + 2 + (Math.floor(t * 4) % 3) * 4, w - 2, 1); break;
    case 'portant': rect('#2b2d31', x + 1, y, 1, h); for (let i = 1; i < h - 1; i += 3) rect(['#5c5e63', '#3a3c40', '#74767b', '#45474c', '#1f3a28'][i % 5], x - 1, y + i, w + 2, 2); break;
    case 'miroir': rect('#9aa4a8'); lum('rgba(235,240,245,.35)', x, y, 1, h); break;
    case 'billard': rect('#3a2a1e'); rect('#1f4a30', x + 2, y + 2, w - 4, h - 4); rond('#ebe8e1', 1, x + w * 0.3, y + h / 2); rond('#0d0e10', 1, x + w * 0.7, y + h / 2); break;
    case 'pont': rect('#3a3b3e'); rect('#d8b13a', x, y, w, 1); rect('#d8b13a', x, y + h - 1, w, 1); break;
    case 'comptoir': case 'guichet': rect('#2a2522'); rect('#4a413a', x, y, w, 2); if (p.sorte === 'guichet') rect('rgba(160,180,190,.25)', x, y + 2, w, 1); break;
    case 'bouteilles': rect('#1a1716'); for (let i = 1; i < Math.max(w, h) - 1; i += 2) lum(i % 6 === 1 ? 'rgba(61,255,107,.8)' : i % 4 === 1 ? 'rgba(235,220,190,.7)' : 'rgba(150,140,120,.6)', w > h ? x + i : x + 1, w > h ? y + 1 : y + i); break;
    case 'table': if (p.rond) { rond('#3a3430', w / 2); rond('#4d4640', w / 2 - 2); } else { rect('#3a3430'); rect('#4d4640', x + 1, y + 1, w - 2, h - 2); } if (p.rond) lum('rgba(255,236,200,.5)', x, y); break;
    case 'grandeTable': rect('#1c1a18'); rect('#2e2a26', x + 1, y + 1, w - 2, h - 2); break;
    case 'chaise': rect('#26231f', x - 1.5, y - 1.5, 3, 3); break;
    case 'arcade': rect('#111'); lum(Math.floor(t * 3) % 2 ? 'rgba(61,255,107,.9)' : 'rgba(235,232,225,.8)', x + 1, y + 1, w - 2, 3); break;
    case 'juke': rect('#2b1f1a'); lum('rgba(255,210,150,.8)', x + 1, y + 1, w - 2, 2); break;
    case 'broche': rond('#5a3b26', 3); lum('rgba(255,200,140,.9)', x - 1, y - 1, 2, 2); break;
    case 'frigo': case 'frigos': rect('#55585e'); lum('rgba(230,240,240,.6)', x + 1, y + 1, Math.max(1, w - 2), 1); break;
    case 'etagere': case 'rayon': rect('#2c2a28'); for (let i = 1; i < Math.max(w, h); i += 3) lum(['rgba(235,232,225,.35)', 'rgba(61,255,107,.4)', 'rgba(180,170,150,.4)'][i % 3], w > h ? x + i : x + (i % 2) + 1, w > h ? y + 1 : y + i); break;
    case 'caisse': rect('#3d3530'); rect('#504741', x + 1, y + 1, w - 2, 1); lum('rgba(61,255,107,.6)', x + w - 3, y + 1, 2, 1); break;
    case 'loto': rect('#111'); lum('rgba(61,255,107,.85)', x + 1, y + 1, w - 2, h - 2); break;
    case 'machine': rect('#9a9890'); rond(p.tourne ? '#2b3a3a' : '#3a3d42', 3, x + w / 2, y + h / 2); if (p.tourne) lum('rgba(170,200,210,.5)', x + w / 2 - 1 + Math.cos(t * 9) * 1.5, y + h / 2 + Math.sin(t * 9) * 1.5); break;
    case 'banc': rect('#3d3833'); rect('#4f4842', x, y, w, 1); break;
    case 'canape': rect('#2d2b32'); rect('#3e3b45', x + 1, y + 1, w - 2, h - 3); break;
    case 'lit': rect('#c9c4b8'); rect('#9a958a', x, y, w, 4); rect('#5c5850', x + 1, y + 6, w - 2, h - 7); break;
    case 'tele': rect('#08090a'); lum(`rgba(${150 + Math.sin(t * 7) * 40 | 0},${170 + Math.sin(t * 5) * 30 | 0},210,.75)`, x, y, w, 1); break;
    case 'cuisine': rect('#5a5a5c'); rect('#3a3a3c', x, y + h / 3, w, 3); break;
    case 'cartons': rect('#6b5b45'); rect('#7d6a50', x + 1, y + 1, w - 2, 2); break;
    case 'plante': rond('#3a2f26', w / 2); rond('#1f3a28', w / 2 - 1); rond('#2c4a34', w / 4, x - 1, y - 1); break;
    case 'bureau': rect('#3a3632'); lum('rgba(61,255,107,.7)', x + w / 2 - 2, y + 1, 4, 1); break;
    case 'palette': rect('#5a4a36'); for (let i = 1; i < w; i += 3) rect('#46392a', x + i, y, 1, h); break;
    case 'boites': for (let i = 0; i < w; i += 4) { rect('#5c5e63', x + i, y, 3, h); rect('#2b2d31', x + i, y + 1, 3, 1); } break;
    case 'escalier': for (let i = 0; i < h; i += 3) rect(i % 6 ? '#4a4a4c' : '#3a3a3c', x, y + i, w, 2); break;
    case 'ascenseur': rect('#2e3035'); rect('#4f5258', x + w / 2 - 0.5, y, 1, h); lum('rgba(235,232,225,.6)', x + w - 2, y + 1); break;
    case 'matelas': rect('#7a7466'); rect('#5c564b', x + 2, y + 2, 3, 2); rect('#5c564b', x + w - 5, y + h - 4, 2, 2); break;
    case 'etabli': rect('#4a3e32'); rect('#5e5044', x, y, w, 1); for (let i = 2; i < w; i += 5) rect('#8a8b90', x + i, y + 2, 2, 1); break;
    case 'ecrans': rect('#0b0c0e'); for (let i = 1; i < w - 1; i += 6) lum(Math.sin(t * 2 + i) > -0.3 ? 'rgba(61,255,107,.85)' : 'rgba(61,255,107,.3)', x + i, y + 1, 4, 2); break;
    case 'armes': rect('#26272b'); for (let i = 1; i < h; i += 3) rect('#74767b', x + 1, y + i, w - 2, 1); break;
    case 'pneus': rond('#141416', w / 2); rond('#2b2b2e', w / 4); break;
    case 'baril': rond('#3d3a36', w / 2); if (p.feu) { lum(Math.sin(t * 13) > 0 ? '#fff1d0' : '#d9c79a', x - 1, y - 1, 2, 2); lum('rgba(61,255,107,.6)', x + (Math.sin(t * 9) > 0 ? 1 : -1), y); } break;
    case 'etal': rect('#4a4038'); for (let i = 1; i < w - 1; i += 3) lum(['rgba(235,232,225,.4)', 'rgba(61,255,107,.4)', 'rgba(170,160,140,.45)'][i % 3], x + i, y + 2, 2, 2); break;
    case 'colonne': rond('#6a6b70', w / 2); rond('#55565b', w / 2 - 1); break;
    case 'panneau': rect('#060607'); lum('rgba(235,232,225,.85)', x + 2, y + 2, w - 4, 1); lum(Math.floor(t * 2) % 2 ? 'rgba(61,255,107,.9)' : 'rgba(61,255,107,.5)', x + 2, y + 4, w / 3, 1); break;
    case 'borne': rect('#3a3c41'); lum('rgba(61,255,107,.8)', x + 1, y + 1, w - 2, 2); break;
    case 'statue': rond('#4a4844', w / 2); rond('#6b6862', w / 3); break;
    case 'coffre': rect('#5c5e63'); rond('#2b2d31', 2.5, x + w / 2, y + h / 2); break;
    case 'dab': rect('#2b2d31'); lum('rgba(61,255,107,.8)', x + 1, y + 1, w - 2, 2); break;
    case 'presse': rect('#45474c'); rect('#2b2d31', x + 2, y + 2, w - 4, h - 4); break;
    case 'epave': bx.save(); bx.translate(x, y); bx.rotate(p.ang || 0); bx.fillStyle = '#1b1a19'; bx.fillRect(-w / 2, -h / 2, w, h); bx.fillStyle = '#2b2622'; bx.fillRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4); bx.fillStyle = '#0d0c0b'; bx.fillRect(-w / 4, -h / 2 + 2, 3, h - 4); bx.restore(); break;
  }
}

/* ---------- La rue : ce qui traîne, ce qui dort, ce qui attend ---------- */
export function dessinerRue(bx, ex, p, t) {
  const { x, y } = p;
  switch (p.type) {
    case 'tente': {
      bx.save(); bx.translate(x, y); bx.rotate(p.ang || 0);
      bx.fillStyle = 'rgba(0,0,0,.4)'; bx.fillRect(-7, -4, 15, 10);
      bx.fillStyle = p.couleur || '#4a4d52'; bx.fillRect(-7, -5, 14, 10);
      bx.fillStyle = 'rgba(0,0,0,.25)'; bx.fillRect(0, -5, 7, 10);
      bx.fillStyle = 'rgba(235,232,225,.35)'; bx.fillRect(-7, -1, 14, 1);
      bx.restore();
      if (p.lampe) { ex.fillStyle = 'rgba(255,230,170,.7)'; ex.fillRect(Math.round(x - 2), Math.round(y - 1), 1, 1); }
      break;
    }
    case 'sacs': for (const [dx, dy, r] of p.forme) { bx.fillStyle = '#0d0e10'; bx.beginPath(); bx.arc(x + dx, y + dy, r, 0, 7); bx.fill(); bx.fillStyle = 'rgba(160,165,170,.25)'; bx.fillRect(Math.round(x + dx - 1), Math.round(y + dy - r + 1), 1, 1); } break;
    case 'encombrant': if (p.quoi === 'matelas') { bx.fillStyle = '#7a7466'; bx.fillRect(x - 6, y - 4, 12, 8); bx.fillStyle = '#5c564b'; bx.fillRect(x - 3, y - 2, 3, 2); } else if (p.quoi === 'frigo') { bx.fillStyle = '#9a9890'; bx.fillRect(x - 3, y - 4, 7, 9); bx.fillStyle = '#5c5e63'; bx.fillRect(x - 3, y - 1, 7, 1); } else { bx.fillStyle = '#45474c'; bx.fillRect(x - 4, y - 3, 8, 6); bx.strokeStyle = '#74767b'; bx.strokeRect(x - 4, y - 3, 8, 6); } break;
    case 'caddie': bx.strokeStyle = '#8a8b90'; bx.lineWidth = 1; bx.strokeRect(x - 4, y - 3, 8, 6); bx.fillStyle = '#5c5850'; bx.fillRect(x - 3, y - 2, 4, 3); break;
    case 'epaveRue': bx.save(); bx.translate(x, y); bx.rotate(p.ang || 0); bx.fillStyle = 'rgba(0,0,0,.4)'; bx.fillRect(-12, -5, 26, 13); bx.fillStyle = '#1d1b19'; bx.fillRect(-13, -6, 26, 12); bx.fillStyle = '#2c2723'; bx.fillRect(-11, -4, 22, 8); bx.fillStyle = '#0a0908'; bx.fillRect(2, -5, 4, 10); bx.restore(); break;
    case 'abribus': {
      bx.fillStyle = 'rgba(120,130,135,.18)'; bx.fillRect(x - 10, y - 4, 20, 8);
      bx.fillStyle = '#5c5e63'; bx.fillRect(x - 10, y - 4, 20, 1); bx.fillRect(x - 10, y - 4, 1, 8); bx.fillRect(x + 9, y - 4, 1, 8);
      ex.fillStyle = 'rgba(235,232,225,.6)'; ex.fillRect(Math.round(x + 4), Math.round(y - 3), 4, 6);
      break;
    }
    case 'brasero': bx.fillStyle = '#2e2b28'; bx.beginPath(); bx.arc(x, y, 3, 0, 7); bx.fill(); ex.fillStyle = Math.sin(t * 11 + x) > 0 ? '#fff1d0' : '#d9c79a'; ex.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2); break;
    case 'entree': {
      // l'entrée d'un bâtiment ouvert : un seuil éclairé et son enseigne
      const [ax, ay] = p.axe;
      if (p.eteinte) {
        // rideau de fer dans l'embrasure : des lames grises en travers de la porte, un cadenas
        const cx = Math.round(x - ax * 13), cy = Math.round(y - ay * 13), lg = 30, ep = 6;
        const w = ay ? lg : ep, h = ay ? ep : lg;
        bx.fillStyle = '#2e2f32'; bx.fillRect(cx - w / 2, cy - h / 2, w, h);
        bx.fillStyle = '#5c5e63';
        if (ay) for (let k = 0; k < ep; k += 2) bx.fillRect(cx - w / 2, cy - h / 2 + k, w, 1);
        else for (let k = 0; k < ep; k += 2) bx.fillRect(cx - w / 2 + k, cy - h / 2, 1, h);
        bx.fillStyle = '#b8b5ae'; bx.fillRect(cx + (ay ? 0 : ax * 2), cy + (ay ? ay * 2 : 0), 2, 2);
        break;
      }
      ex.fillStyle = 'rgba(255,236,200,.55)';
      ex.fillRect(Math.round(x - (ay ? 6 : 1)), Math.round(y - (ax ? 6 : 1)), ay ? 12 : 2, ax ? 12 : 2);
      if (p.portique) {
        // deux bornes qui lisent les poignets : vertes, rouges quand elles refusent
        const rouge = p.portiqueRouge && p.portiqueRouge > t;
        for (const s of [-1, 1]) {
          const bx0 = Math.round(x + (ay ? s * 9 : ax * 3)), by0 = Math.round(y + (ax ? s * 9 : ay * 3));
          bx.fillStyle = '#2b2d31'; bx.fillRect(bx0 - 1, by0 - 1, 3, 3);
          ex.fillStyle = rouge ? 'rgba(220,40,40,.95)' : 'rgba(61,255,107,.85)'; ex.fillRect(bx0, by0, 1, 1);
        }
      }
      bx.fillStyle = 'rgba(255,236,200,.08)'; bx.fillRect(Math.round(x - 7), Math.round(y - 7), 14, 14);
      break;
    }
    case 'vapeur': break;
  }
}
