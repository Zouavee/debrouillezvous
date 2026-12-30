/* Regarder un morceau avant qu'il passe : sa forme, son tempo, son niveau, et où il commence et finit vraiment.
   Le fichier est décodé à 8 kHz : largement assez pour ça, et vingt fois moins de mémoire qu'en pleine qualité. */
export const PAS = 100; // cent mesures par seconde

async function decoder(tampon) {
  const C = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  for (const sr of [8000, 22050, 44100]) {
    let ctx;
    try { ctx = new C(1, 1, sr); } catch { continue; } // vieux Safari : pas en dessous de 22 kHz
    return await ctx.decodeAudioData(tampon.slice(0));
  }
  throw new Error('décodage');
}

export async function analyser(source) {
  const tampon = source instanceof Blob ? await source.arrayBuffer() : await (await fetch(source)).arrayBuffer();
  const audio = await decoder(tampon), sr = audio.sampleRate, voies = [];
  for (let c = 0; c < Math.min(2, audio.numberOfChannels); c++) voies.push(audio.getChannelData(c));
  const n = Math.floor(audio.length / sr * PAS), saut = sr / PAS;
  const crete = new Uint8Array(n), basses = new Uint8Array(n), energie = new Float32Array(n), grave = new Float32Array(n);
  const k = 1 - Math.exp(-2 * Math.PI * 160 / sr);
  let bas = 0;
  for (let i = 0; i < n; i++) {
    let c = 0, e = 0, g = 0;
    const a = Math.floor(i * saut), b = Math.floor((i + 1) * saut);
    for (let j = a; j < b; j++) {
      let x = voies[0][j];
      if (voies[1]) x = (x + voies[1][j]) / 2;
      bas += (x - bas) * k;
      const y = x < 0 ? -x : x;
      if (y > c) c = y;
      e += x * x; g += bas * bas;
    }
    energie[i] = e / (b - a); grave[i] = g / (b - a);
    crete[i] = Math.min(255, c * 255);
    basses[i] = Math.min(255, Math.sqrt(grave[i]) * 1.8 * 255);
    if (i % 6000 === 5999) await new Promise((r) => setTimeout(r)); // la page respire
  }

  // niveau : moyenne des quatre dixièmes de seconde qui comptent, sans les silences ni les passages calmes
  const blocs = [];
  for (let i = 0; i + 40 <= n; i += 20) { let s = 0; for (let j = i; j < i + 40; j++) s += energie[j]; blocs.push(s / 40); }
  const forts = blocs.filter((x) => x > 1e-7), moyenne = forts.reduce((a, x) => a + x, 0) / (forts.length || 1);
  const utiles = forts.filter((x) => x > moyenne / 10), puissance = utiles.reduce((a, x) => a + x, 0) / (utiles.length || 1);
  const niveau = 10 * Math.log10(puissance || 1e-9), max = crete.reduce((a, x) => (x > a ? x : a), 0) / 255;
  // tout le monde à -15 dB, sans jamais pousser une crête au-delà du plafond
  let correction = Math.max(-9, Math.min(7, -15 - niveau));
  if (correction > 0 && max > 0) correction = Math.min(correction, Math.max(0, -1 - 20 * Math.log10(max)) + 3);

  let debut = 0, fin = n - 1;
  while (debut < n && crete[debut] < 4) debut++;
  while (fin > debut && crete[fin] < 5) fin--;
  if (debut >= n) { debut = 0; fin = n - 1; }
  return { duree: audio.duration, crete, basses, niveau, gain: Math.pow(10, correction / 20), debut: Math.max(0, debut / PAS - 0.05), fin: Math.min(audio.duration, fin / PAS + 0.15), bpm: tempo(energie, grave) };
}

// le tempo : à quel intervalle les attaques se ressemblent le plus, sur les deux minutes du milieu
export function tempo(energie, grave) {
  const n0 = energie.length, L = Math.min(n0, 120 * PAS), d = Math.floor((n0 - L) / 2);
  if (L < 12 * PAS) return 0;
  const o = new Float32Array(L);
  let pe = 0, pg = 0, moy = 0;
  for (let i = 0; i < L; i++) {
    const e = Math.log(1e-6 + energie[d + i]), g = Math.log(1e-6 + grave[d + i]);
    o[i] = i ? Math.max(0, e - pe) + 1.6 * Math.max(0, g - pg) : 0;
    pe = e; pg = g; moy += o[i];
  }
  moy /= L;
  for (let i = 0; i < L; i++) o[i] -= moy;
  const ac = (lag) => { let s = 0; for (let i = lag; i < L; i++) s += o[i] * o[i - lag]; return s / (L - lag); };
  const zero = ac(0);
  if (!(zero > 1e-6)) return 0;
  const A = Math.floor(60 * PAS / 180), B = Math.ceil(60 * PAS / 62), v = new Float32Array(2 * B + 3);
  for (let l = A - 1; l <= 2 * B + 2; l++) v[l] = ac(l) / zero;
  let meilleur = 0, ou = 0;
  for (let l = A; l <= B; l++) {
    const bpm = 60 * PAS / l, pref = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 105) / 0.75, 2));
    const s = (v[l] + 0.6 * Math.max(v[2 * l - 1], v[2 * l], v[2 * l + 1])) * pref;
    if (s > meilleur) { meilleur = s; ou = l; }
  }
  if (!ou || meilleur < 0.08) return 0;
  // plus de précision : on cherche le même battement huit temps plus loin
  let fin = 0, best = -1;
  for (let q = -0.5; q <= 0.5; q += 0.05) {
    let s = 0;
    for (let m = 1; m <= 8; m++) { const l = Math.round((ou + q) * m); if (l < L / 2) s += ac(l); }
    if (s > best) { best = s; fin = ou + q; }
  }
  return Math.round(600 * PAS / fin) / 10;
}
