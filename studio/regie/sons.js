/* Les huit cartouches d'origine, fabriquées ici par synthèse : aucun fichier, aucun droit à demander.
   Chacune est calculée une fois, à la mise en route, puis jouée comme un son enregistré. */
const TAU = Math.PI * 2;
function bruitBlanc(ctx, s) {
  const b = ctx.createBuffer(1, Math.ceil(s * ctx.sampleRate), ctx.sampleRate), d = b.getChannelData(0);
  let g = 1234567;
  for (let i = 0; i < d.length; i++) { g = (g * 16807) % 2147483647; d[i] = g / 1073741823.5 - 1; }
  return b;
}
// une salle : du bruit qui s'éteint, différent à gauche et à droite
function salle(ctx, s, sombre = 3000) {
  const n = Math.ceil(s * ctx.sampleRate), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c), k = 1 - Math.exp(-TAU * sombre / ctx.sampleRate);
    let y = 0;
    for (let i = 0; i < n; i++) { y += ((Math.random() * 2 - 1) - y) * k; d[i] = y * Math.pow(1 - i / n, 2.6); }
  }
  const v = ctx.createConvolver();
  v.buffer = b;
  return v;
}
function atelier(ctx) {
  const G = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const sortie = G(0.8);
  sortie.connect(ctx.destination);
  const bruit = bruitBlanc(ctx, 3);
  const o = {
    ctx, G, sortie,
    filtre(type, f, q = 0.7) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; },
    // enveloppe : montée, puis chute exponentielle
    env(g, t, att, chute, haut) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(haut, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + att + chute); },
    osc(type, f, t, d, vers) { const x = ctx.createOscillator(); x.type = type; x.frequency.value = f; x.connect(vers); x.start(t); x.stop(t + d); return x; },
    souffle(t, d, vers, vitesse = 1) { const s = ctx.createBufferSource(); s.buffer = bruit; s.loop = true; s.playbackRate.value = vitesse; s.connect(vers); s.start(t, (t * 7.3) % 2); s.stop(t + d); return s; },
    grosseCaisse(t, haut, vers) { const g = G(0), x = o.osc('sine', 150, t, 0.7, g); x.frequency.setValueAtTime(165, t); x.frequency.exponentialRampToValueAtTime(43, t + 0.09); g.gain.setValueAtTime(haut, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.62); g.connect(vers); },
    claque(t, haut, vers) { const f = o.filtre('bandpass', 1900, 0.9), g = G(0); [0, 0.012, 0.024].forEach((d) => { g.gain.setValueAtTime(haut, t + d); g.gain.exponentialRampToValueAtTime(haut * 0.2, t + d + 0.01); }); g.gain.setValueAtTime(haut * 0.8, t + 0.034); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24); o.souffle(t, 0.3, f); f.connect(g).connect(vers); }
  };
  return o;
}

const RECETTES = {
  // un coup tout de suite (on l'entend dès qu'on appuie), une montée, deux mesures sèches à 90, coup final
  generique: [8.2, (a) => {
    const { ctx, G } = a, rev = salle(ctx, 2.4, 2600), env = G(0.32);
    rev.connect(env).connect(a.sortie);
    const mf = a.filtre('bandpass', 300, 1.4), mg = G(0);
    mf.frequency.exponentialRampToValueAtTime(5200, 1.45);
    mg.gain.setValueAtTime(0.03, 0); mg.gain.exponentialRampToValueAtTime(0.42, 1.42);
    a.grosseCaisse(0.004, 1, a.sortie); a.grosseCaisse(0.004, 0.6, rev); a.claque(0.004, 0.5, rev); mg.gain.linearRampToValueAtTime(0, 1.47);
    a.souffle(0, 1.5, mf); mf.connect(mg); mg.connect(a.sortie); mg.connect(rev);
    const T = 60 / 90, t0 = 1.5, mix = G(1);
    mix.connect(a.sortie);
    const fr = a.filtre('lowpass', 900, 2), ng = G(0);
    fr.frequency.setValueAtTime(420, t0); fr.frequency.linearRampToValueAtTime(1500, t0 + T * 8);
    ng.gain.setValueAtTime(0, t0); ng.gain.linearRampToValueAtTime(0.13, t0 + 0.02); ng.gain.setValueAtTime(0.13, t0 + T * 7.9); ng.gain.linearRampToValueAtTime(0, t0 + T * 8);
    [55, 65.41, 82.41, 110.4].forEach((f) => { a.osc('sawtooth', f, t0, T * 8, fr); a.osc('sawtooth', f * 1.006, t0, T * 8, fr); });
    fr.connect(ng); ng.connect(mix); ng.connect(rev);
    [0, 0.75, 2, 2.5, 4, 4.75, 5.5, 6, 6.5].forEach((b) => a.grosseCaisse(t0 + b * T, 0.95, mix));
    [1, 3, 5, 7].forEach((b) => { a.claque(t0 + b * T, 0.55, mix); a.claque(t0 + b * T, 0.2, rev); });
    for (let i = 0; i < 16; i++) { const h = a.filtre('highpass', 7800), g = G(0), t = t0 + i * T / 2; a.env(g, t, 0.001, i % 4 === 3 ? 0.13 : 0.04, i % 2 ? 0.1 : 0.17); a.souffle(t, 0.2, h); h.connect(g).connect(mix); }
    const f = t0 + 8 * T;
    a.grosseCaisse(f, 1.1, mix); a.grosseCaisse(f, 0.7, rev); a.claque(f, 0.7, rev);
  }],
  // la sirène des sound systems, avec son écho qui tourne
  sirene: [3.6, (a) => {
    const { ctx, G } = a, g = G(0), dly = ctx.createDelay(1), ret = G(0.52), f = a.filtre('lowpass', 2100);
    dly.delayTime.value = 0.19;
    const x = a.osc('square', 660, 0, 1.7, g), lfo = ctx.createOscillator(), lg = G(260);
    lfo.type = 'triangle'; lfo.frequency.setValueAtTime(5.2, 0); lfo.frequency.linearRampToValueAtTime(11, 1.6);
    lfo.connect(lg).connect(x.frequency); lfo.start(); lfo.stop(1.7);
    x.frequency.setValueAtTime(620, 0); x.frequency.linearRampToValueAtTime(980, 1.6);
    g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(0.26, 0.01); g.gain.setValueAtTime(0.26, 1.62); g.gain.linearRampToValueAtTime(0, 1.68);
    g.connect(f); f.connect(a.sortie); f.connect(dly); dly.connect(ret).connect(dly); ret.connect(a.sortie);
  }],
  impact: [3.6, (a) => {
    const { G } = a, rev = salle(a.ctx, 3.2, 1500), e = G(0.9), g = G(0), x = a.osc('sine', 95, 0, 2.4, g);
    x.frequency.exponentialRampToValueAtTime(29, 1.1);
    g.gain.setValueAtTime(1, 0); g.gain.exponentialRampToValueAtTime(0.0001, 2.2);
    g.connect(a.sortie);
    const f = a.filtre('lowpass', 5200), b = G(0);
    f.frequency.exponentialRampToValueAtTime(180, 0.5);
    b.gain.setValueAtTime(0.9, 0); b.gain.exponentialRampToValueAtTime(0.0001, 0.55);
    a.souffle(0, 0.6, f); f.connect(b); b.connect(a.sortie); b.connect(rev); g.connect(rev); rev.connect(e).connect(a.sortie);
  }],
  // la bande qu'on ramène en arrière : « remets-la »
  rembobine: [1.7, (a) => {
    const { G, ctx } = a, g = G(0), f = a.filtre('bandpass', 900, 1.1);
    const x = a.osc('sawtooth', 180, 0, 1.35, f), y = a.osc('square', 271, 0, 1.35, f);
    [x, y].forEach((o, i) => { const k = i ? 1.5 : 1; o.frequency.setValueAtTime(150 * k, 0); o.frequency.exponentialRampToValueAtTime(2600 * k, 0.62); o.frequency.exponentialRampToValueAtTime(900 * k, 1.05); o.frequency.exponentialRampToValueAtTime(60 * k, 1.3); });
    f.frequency.exponentialRampToValueAtTime(3400, 0.62); f.frequency.exponentialRampToValueAtTime(300, 1.3);
    const trem = G(0.6), l = ctx.createOscillator(), lg = G(0.4);
    l.type = 'square'; l.frequency.setValueAtTime(14, 0); l.frequency.linearRampToValueAtTime(46, 0.7); l.frequency.linearRampToValueAtTime(9, 1.3);
    l.connect(lg).connect(trem.gain); l.start(); l.stop(1.35);
    g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(0.3, 0.05); g.gain.setValueAtTime(0.3, 1.2); g.gain.linearRampToValueAtTime(0, 1.33);
    a.souffle(0, 1.35, f); f.connect(trem).connect(g).connect(a.sortie);
    const c = G(0); a.env(c, 1.34, 0.001, 0.09, 0.9); a.osc('triangle', 120, 1.34, 0.12, c); c.connect(a.sortie);
  }],
  bip: [1, (a) => { const g = a.G(0.34); a.osc('sine', 1000, 0, 1, g); g.connect(a.sortie); }],
  // on tourne le bouton d'un vieux poste : souffle, sifflements, une station qui passe
  parasites: [2.8, (a) => {
    const { G } = a, f = a.filtre('bandpass', 1500, 0.8), g = G(0);
    [0, 0.35, 0.7, 1.1, 1.5, 1.9, 2.3].forEach((t, i) => f.frequency.linearRampToValueAtTime([900, 2600, 700, 3300, 1300, 2300, 600][i], t + 0.01));
    g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(0.5, 0.04);
    [0.42, 0.9, 1.32, 1.75, 2.2].forEach((t, i) => { g.gain.setValueAtTime(i % 2 ? 0.55 : 0.12, t); });
    g.gain.setValueAtTime(0.5, 2.5); g.gain.linearRampToValueAtTime(0, 2.75);
    a.souffle(0, 2.8, f); f.connect(g).connect(a.sortie);
    [[0.2, 2400, 380, 0.5], [0.95, 500, 1900, 0.4], [1.6, 3000, 240, 0.7]].forEach(([t, de, vers, d]) => { const w = G(0), x = a.osc('sine', de, t, d, w); x.frequency.setValueAtTime(de, t); x.frequency.exponentialRampToValueAtTime(vers, t + d); w.gain.setValueAtTime(0, t); w.gain.linearRampToValueAtTime(0.16, t + 0.05); w.gain.linearRampToValueAtTime(0, t + d); w.connect(a.sortie); });
    const st = a.filtre('bandpass', 1100, 3), sg = G(0); // la station : trois notes à travers un téléphone
    [0, 0.1, 0.2, 0.3].forEach((d, i) => { const w = G(0); a.env(w, 1.32 + d, 0.005, 0.1, 0.5); a.osc('square', [440, 554, 659, 880][i], 1.32 + d, 0.12, w); w.connect(st); });
    sg.gain.value = 0.6; st.connect(sg).connect(a.sortie);
  }],
  // un tampon encreur sur un dossier, deux fois
  tampon: [1.1, (a) => {
    const rev = salle(a.ctx, 0.5, 4200), e = a.G(0.35);
    rev.connect(e).connect(a.sortie);
    [[0, 1], [0.42, 0.72]].forEach(([t, v]) => {
      const g = a.G(0), x = a.osc('sine', 130, t, 0.2, g);
      x.frequency.setValueAtTime(150, t); x.frequency.exponentialRampToValueAtTime(58, t + 0.08);
      a.env(g, t, 0.001, 0.17, v); g.connect(a.sortie); g.connect(rev);
      const f = a.filtre('bandpass', 2600, 0.7), b = a.G(0);
      a.env(b, t, 0.001, 0.035, v * 0.8); a.souffle(t, 0.06, f); f.connect(b); b.connect(a.sortie); b.connect(rev);
      const h = a.filtre('highpass', 3600), p = a.G(0);
      a.env(p, t + 0.13, 0.02, 0.09, v * 0.1); a.souffle(t + 0.13, 0.14, h); h.connect(p).connect(a.sortie);
    });
  }],
  // le courant qui tombe
  coupure: [2.2, (a) => {
    const f = a.filtre('lowpass', 4200, 4), g = a.G(0);
    [1, 1.5, 2.01].forEach((k) => { const x = a.osc('sawtooth', 220 * k, 0, 1.75, f); x.frequency.setValueAtTime(220 * k, 0.08); x.frequency.exponentialRampToValueAtTime(17 * k, 1.7); });
    f.frequency.setValueAtTime(4200, 0.08); f.frequency.exponentialRampToValueAtTime(70, 1.7);
    g.gain.setValueAtTime(0.3, 0); g.gain.setValueAtTime(0.3, 1.1); g.gain.linearRampToValueAtTime(0, 1.75);
    f.connect(g).connect(a.sortie);
    const c = a.G(0), h = a.filtre('highpass', 1200);
    a.env(c, 1.78, 0.001, 0.05, 0.7); a.souffle(1.78, 0.08, h); h.connect(c).connect(a.sortie);
  }]
};

export const FABRIQUES = [
  { cle: 'generique', nom: 'Générique', mot: 'pour ouvrir l\'émission' },
  { cle: 'sirene', nom: 'Sirène', mot: 'sound system' },
  { cle: 'impact', nom: 'Impact', mot: 'grosse annonce' },
  { cle: 'rembobine', nom: 'Rembobine', mot: 'remets-la' },
  { cle: 'bip', nom: 'Censuré', mot: 'tant que tu appuies', tenu: true },
  { cle: 'parasites', nom: 'Parasites', mot: 'signal intercepté' },
  { cle: 'tampon', nom: 'Classifié', mot: 'coup de tampon' },
  { cle: 'coupure', nom: 'Coupure', mot: 'pour fermer l\'antenne' }
];

// calcule une cartouche, puis règle son niveau
export async function fabriquer(cle, sr) {
  const [duree, jouer] = RECETTES[cle];
  const C = window.OfflineAudioContext || window.webkitOfflineAudioContext, ctx = new C(2, Math.ceil(duree * sr), sr);
  jouer(atelier(ctx));
  const b = await ctx.startRendering();
  let c = 0;
  for (let v = 0; v < 2; v++) for (const x of b.getChannelData(v)) c = Math.max(c, Math.abs(x));
  // même force à l'oreille que les morceaux : le passage le plus fort ne dépasse pas -13 dB efficaces
  const g = b.getChannelData(0), n = Math.floor(sr * 0.4);
  let fort = 0;
  for (let i = 0; i + n <= g.length; i += n >> 2) { let q = 0; for (let j = i; j < i + n; j++) q += g[j] * g[j]; fort = Math.max(fort, Math.sqrt(q / n)); }
  const k = c ? Math.min(0.72 / c, fort ? 0.224 / fort : 9) : 1;
  for (let v = 0; v < 2; v++) { const d = b.getChannelData(v); for (let i = 0; i < d.length; i++) d[i] *= k; }
  return b;
}
