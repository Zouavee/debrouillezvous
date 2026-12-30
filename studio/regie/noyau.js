/* Les traitements qui tournent dans le fil audio : ils ne sautent pas, même quand la page est occupée
   ou que l'onglet est en arrière-plan. */

/* La baisse automatique de la musique. Entrée 0 : la musique. Entrée 1 : les voix (l'ordre de baisser).
   Dès qu'une voix dépasse le seuil, la musique descend vite ; elle remonte doucement une fois le silence revenu. */
class Baisse extends AudioWorkletProcessor {
  constructor() {
    super();
    this.actif = true; this.fond = Math.pow(10, -14 / 20); this.seuil = Math.pow(10, -40 / 20);
    this.gain = 1; this.niveau = 0; this.tenue = 0; this.compte = 0;
    this.port.onmessage = (e) => {
      if ('actif' in e.data) this.actif = e.data.actif;
      if ('fond' in e.data) this.fond = Math.pow(10, e.data.fond / 20);
    };
  }
  process(entrees, sorties) {
    const m = entrees[0], v = entrees[1], s = sorties[0], n = s[0].length;
    let e = 0;
    if (v && v.length) { const c = v[0]; for (let i = 0; i < n; i++) e += c[i] * c[i]; e = Math.sqrt(e / n); }
    this.niveau = Math.max(e, this.niveau * 0.9);
    if (this.niveau > this.seuil) this.tenue = 0.55 * sampleRate; else this.tenue = Math.max(0, this.tenue - n);
    const but = this.actif && this.tenue > 0 ? this.fond : 1;
    const k = 1 - Math.exp(-1 / (sampleRate * (but < this.gain ? 0.035 : 0.42)));
    let g = this.gain;
    for (let i = 0; i < n; i++) {
      g += (but - g) * k;
      for (let c = 0; c < s.length; c++) { const x = m && m.length ? m[Math.min(c, m.length - 1)][i] : 0; s[c][i] = x * g; }
    }
    this.gain = g;
    if ((this.compte += n) > sampleRate / 20) { this.compte = 0; this.port.postMessage(g); }
    return true;
  }
}

/* La voix masquée : deux têtes de lecture relisent la voix plus lentement et se relaient en fondu,
   ce qui descend la hauteur sans changer le débit. Un léger battement finit de brouiller le timbre. */
class Masque extends AudioWorkletProcessor {
  constructor() {
    super();
    this.t = new Float32Array(8192); this.e = 0; this.p = 0; this.b = 0;
  }
  process(entrees, sorties) {
    const x = entrees[0][0], s = sorties[0], n = s[0].length, T = this.t, M = T.length - 1, F = 2100, R = 0.74;
    for (let i = 0; i < n; i++) {
      T[this.e & M] = x ? x[i] : 0;
      let y = 0;
      for (let k = 0; k < 2; k++) {
        const ph = (this.p + k * 0.5) % 1, d = 40 + ph * F, pos = this.e - d, a = Math.floor(pos), f = pos - a;
        const w = Math.sin(Math.PI * ph);
        y += (T[a & M] * (1 - f) + T[(a + 1) & M] * f) * w * w;
      }
      this.p = (this.p + (1 - R) / F) % 1;
      this.b = (this.b + 47 / sampleRate) % 1;
      y *= 0.86 + 0.14 * Math.sin(this.b * 6.2832);
      for (let c = 0; c < s.length; c++) s[c][i] = y;
      this.e++;
    }
    return true;
  }
}

/* La bande : tout ce qui sort de la console part à l'encodeur, sans passer par la page. */
class Bande extends AudioWorkletProcessor {
  constructor() {
    super();
    this.N = 2048; this.i = 0; this.l = new Float32Array(this.N); this.r = new Float32Array(this.N); this.sortie = null;
    this.port.onmessage = (e) => { if (e.data.port) this.sortie = e.data.port; };
  }
  process(entrees) {
    const e = entrees[0], n = 128;
    const g = e && e[0], d = e && (e[1] || e[0]);
    if (g) { this.l.set(g, this.i); this.r.set(d, this.i); } else { this.l.fill(0, this.i, this.i + n); this.r.fill(0, this.i, this.i + n); }
    this.i += n;
    if (this.i >= this.N) {
      if (this.sortie) this.sortie.postMessage({ l: this.l, r: this.r }, [this.l.buffer, this.r.buffer]);
      this.l = new Float32Array(this.N); this.r = new Float32Array(this.N); this.i = 0;
    }
    return true;
  }
}

registerProcessor('dbv-baisse', Baisse);
registerProcessor('dbv-masque', Masque);
registerProcessor('dbv-bande', Bande);
