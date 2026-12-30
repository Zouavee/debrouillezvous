/* Le moteur de la régie : tout ce qui produit, mélange et enregistre le son. Aucune image ici.

   micro 1 ─ filtre ─ timbre ─ compresseur ─ tirette ─┐
   micro 2 ─ ...                                      ├─ voix ─┬───────────────┐
   vocaux ────────────────────────────────────────────┘        │ (commande)    │
   platine A ┐                                                 ▼               ├─ sortie ─ limiteur ─ bande (prise, direct)
   platine B ┴─ fondus ─ tirette musique ────────── baisse automatique ────────┤
   cartouches ─ tirette ───────────────────────────────────────────────────────┘
   L'écoute (casque ou enceintes) est un mélange à part : les micros n'y sont que si on le demande, sinon ça siffle. */
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const db = (x) => Math.pow(10, x / 20);

// la course d'une tirette : 0 dB aux trois quarts, +6 en haut, silence en bas
export function gainTirette(p) {
  if (p <= 0.005) return 0;
  if (p >= 0.75) return db((p - 0.75) / 0.25 * 6);
  if (p >= 0.15) return db((p - 0.75) / 0.6 * 40);
  return db(-40) * (p / 0.15);
}
export function dbTirette(p) { const g = gainTirette(p); return g ? 20 * Math.log10(g) : -Infinity; }

const SILENCE = 'data:audio/wav;base64,UklGRkQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';
export const TIMBRES = ['naturelle', 'téléphone', 'masquée', 'écho'];

export class Moteur extends EventTarget {
  constructor() {
    super();
    this.ctx = null;
    this.tirettes = { mic1: 0.75, mic2: 0.75, musique: 0.75, cartouches: 0.75, sortie: 0.75 };
    this.ecoute = 0.8; this.casque = false; this.baisse = { actif: true, fond: -14 };
    this.micros = [1, 2].map((n) => ({ n, ouvert: false, appareil: '', timbre: 0, flux: null, pret: false }));
    this.platines = []; this.active = 0; this.fondu = 4;
    this.liste = []; this.rang = -1; this.lecture = false; this.enchaine = false;
    this.cartouches = new Map(); this.reduction = 1;
    this.prise = null; this.direct = null;
  }
  emettre(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }

  /* ---------- Mise en route (sur un geste, sinon le navigateur refuse le son) ---------- */
  async demarrer() {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C || !window.AudioWorkletNode) throw new Error('Ce navigateur est trop ancien pour la régie. Mets-le à jour, ou prends Chrome ou Safari.');
    const ctx = this.ctx = new C({ latencyHint: 'interactive' });
    if (ctx.state !== 'running') await Promise.race([ctx.resume(), attendre(1500)]);
    await ctx.audioWorklet.addModule('noyau.js');
    const G = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    const n = this.n = {
      musique: G(gainTirette(this.tirettes.musique)), cartouches: G(gainTirette(this.tirettes.cartouches)), voix: G(),
      baisse: new AudioWorkletNode(ctx, 'dbv-baisse', { numberOfInputs: 2, numberOfOutputs: 1, outputChannelCount: [2] }),
      sortie: G(gainTirette(this.tirettes.sortie)), limiteur: ctx.createDynamicsCompressor(), marge: G(0.86),
      bande: new AudioWorkletNode(ctx, 'dbv-bande', { numberOfInputs: 1, numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit' }),
      retour: G(0), ecouteMix: G(), ecouteBaisse: G(), ecoute: G(this.ecoute), avant: G()
    };
    Object.entries({ threshold: -2.5, knee: 0, ratio: 20, attack: 0.002, release: 0.12 }).forEach(([k, v]) => { n.limiteur[k].value = v; });
    n.musique.connect(n.baisse, 0, 0);
    n.voix.connect(n.baisse, 0, 1);
    [n.baisse, n.cartouches, n.voix].forEach((x) => x.connect(n.sortie));
    n.sortie.connect(n.limiteur).connect(n.marge).connect(n.bande);
    [n.baisse, n.cartouches].forEach((x) => x.connect(n.ecouteMix));
    n.retour.connect(n.ecouteMix);
    n.ecouteMix.connect(n.ecouteBaisse).connect(n.ecoute);
    n.avant.connect(n.ecoute);
    n.ecoute.connect(ctx.destination);
    n.baisse.port.onmessage = (e) => { this.reduction = e.data; };
    this.reglerBaisse(this.baisse);

    // les aiguilles : gauche et droite de la sortie, plus une mesure par tranche
    const mesure = (source) => { const a = ctx.createAnalyser(); a.fftSize = 1024; a.smoothingTimeConstant = 0; source.connect(a); return a; };
    const sep = ctx.createChannelSplitter(2);
    n.marge.connect(sep);
    const g = ctx.createAnalyser(), d = ctx.createAnalyser();
    g.fftSize = d.fftSize = 1024;
    sep.connect(g, 0); sep.connect(d, 1);
    this.mesures = { gauche: g, droite: d, musique: mesure(n.baisse), cartouches: mesure(n.cartouches) };
    this.tampon = new Float32Array(1024);

    this.micros.forEach((m) => this.monterMicro(m, mesure));
    for (let i = 0; i < 2; i++) this.platines.push(this.monterPlatine());
    // la pré-écoute et les vocaux lancés par-dessus la musique ont chacun leur lecteur
    this.lecteurAvant = this.monterLecteur(n.avant);
    this.lecteurVocal = this.monterLecteur(n.voix);
    this.lecteurVocal.connecte.connect(n.ecouteMix);
    ['ended', 'pause', 'play'].forEach((ev) => {
      this.lecteurAvant.audio.addEventListener(ev, () => this.emettre('avant'));
      this.lecteurVocal.audio.addEventListener(ev, () => this.emettre('vocal'));
    });

    this.monterEncodeur();

    // iPhone : un appel ou une autre application coupe le son, on repart dès que possible
    ctx.addEventListener('statechange', () => { this.emettre('contexte', ctx.state); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && ctx.state !== 'running') ctx.resume().catch(() => {}); this.veiller(); });
    if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener('devicechange', () => this.emettre('appareils'));
    this.horloge = setInterval(() => this.surveiller(), 100);
    this.emettre('pret');
  }
  monterLecteur(vers) {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.setAttribute('playsinline', '');
    audio.src = SILENCE;
    // déverrouille ce lecteur pendant le geste : plus tard, il démarrera sans qu'on touche l'écran
    const p = audio.play(); if (p) p.then(() => audio.pause()).catch(() => {});
    const source = this.ctx.createMediaElementSource(audio), connecte = this.ctx.createGain();
    source.connect(connecte).connect(vers);
    return { audio, connecte };
  }
  monterPlatine() {
    const fondu = this.ctx.createGain();
    fondu.gain.value = 0;
    fondu.connect(this.n.musique);
    const l = this.monterLecteur(fondu);
    const pl = { audio: l.audio, egal: l.connecte, fondu, item: null, url: '' };
    pl.audio.addEventListener('ended', () => { if (pl === this.platines[this.active] && pl.item && this.lecture) this.finPlatine(); });
    pl.audio.addEventListener('timeupdate', () => this.surveiller());
    pl.audio.addEventListener('error', () => {
      if (!pl.item || !pl.audio.getAttribute('src')) return;
      this.emettre('erreur', { quoi: 'lecture', titre: pl.item.titre });
      if (pl === this.platines[this.active] && this.lecture) this.finPlatine();
    });
    return pl;
  }

  /* ---------- Micros ---------- */
  monterMicro(m, mesure) {
    const ctx = this.ctx, G = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    const F = (type, f, q) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q) b.Q.value = q; return b; };
    const entree = F('highpass', 85), choix = TIMBRES.map((_, i) => G(i === m.timbre ? 1 : 0)), somme = G(), comp = ctx.createDynamicsCompressor();
    Object.entries({ threshold: -26, knee: 10, ratio: 3.2, attack: 0.004, release: 0.14 }).forEach(([k, v]) => { comp[k].value = v; });
    choix.forEach((g) => entree.connect(g));
    // naturelle
    choix[0].connect(somme);
    // téléphone : la bande étroite d'une ligne, un peu saturée
    const sat = ctx.createWaveShaper(), courbe = new Float32Array(1025);
    for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; courbe[i] = Math.tanh(x * 3.2) * 0.62; }
    sat.curve = courbe;
    choix[1].connect(F('highpass', 480, 0.9)).connect(F('peaking', 1700, 1)).connect(sat).connect(F('lowpass', 3100, 0.9)).connect(somme);
    // masquée
    const masque = new AudioWorkletNode(ctx, 'dbv-masque', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 1, channelCountMode: 'explicit' });
    choix[2].connect(masque).connect(F('lowpass', 5200)).connect(somme);
    // écho
    const dly = ctx.createDelay(1), retour = G(0.36), doux = F('lowpass', 2500), mouille = G(0.4);
    dly.delayTime.value = 0.29;
    choix[3].connect(somme);
    choix[3].connect(dly).connect(doux).connect(retour).connect(dly);
    doux.connect(mouille).connect(somme);
    const porte = G(0), tirette = G(gainTirette(this.tirettes['mic' + m.n]));
    const prete = G(0.8); // la voix traitée, avant la porte : c'est elle qu'on enregistre pour un vocal
    somme.connect(comp).connect(prete).connect(porte).connect(tirette);
    // la tirette part vers la voix (antenne) et vers le retour casque
    tirette.connect(this.n.voix);
    tirette.connect(this.n.retour);
    Object.assign(m, { entree, choix, prete, porte, tirette, source: null });
    this.mesures['mic' + m.n] = mesure(tirette);
  }
  contraintes(m) {
    // au casque : la voix brute. Sur enceintes : le navigateur retire la musique qui revient dans le micro
    const nettoyer = !this.casque;
    return { audio: { deviceId: m.appareil ? { exact: m.appareil } : undefined, echoCancellation: nettoyer, noiseSuppression: nettoyer, autoGainControl: nettoyer, channelCount: { ideal: 1 } } };
  }
  async brancher(m) {
    if (m.flux && m.flux.getAudioTracks().some((t) => t.readyState === 'live')) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw Object.assign(new Error('micro'), { name: 'NotSupportedError' });
    let flux;
    try { flux = await navigator.mediaDevices.getUserMedia(this.contraintes(m)); }
    catch (e) {
      // le micro choisi n'est plus branché : on reprend celui du système
      if ((e.name === 'OverconstrainedError' || e.name === 'NotFoundError') && m.appareil) { m.appareil = ''; flux = await navigator.mediaDevices.getUserMedia(this.contraintes(m)); }
      else throw e;
    }
    if (m.source) m.source.disconnect();
    m.flux = flux;
    m.source = this.ctx.createMediaStreamSource(flux);
    m.source.connect(m.entree);
    flux.getAudioTracks().forEach((t) => t.addEventListener('ended', () => {
      if (m.flux !== flux) return;
      this.debrancher(m);
      this.emettre('erreur', { quoi: 'micro-parti', n: m.n });
      this.emettre('micro', m);
    }));
  }
  debrancher(m) {
    if (m.porte) this.rampe(m.porte.gain, 0, 0.02);
    if (m.source) { m.source.disconnect(); m.source = null; }
    if (m.flux) { const f = m.flux; m.flux = null; f.getTracks().forEach((t) => t.stop()); }
    m.ouvert = false;
  }
  async ouvrirMicro(n, oui) {
    const m = this.micros[n - 1];
    m.voulu = oui;
    if (oui) {
      const demande = setTimeout(() => this.emettre('demande', n), 700); // le navigateur attend sûrement une réponse
      try { await this.brancher(m).finally(() => clearTimeout(demande)); } catch (e) { m.voulu = false; this.emettre('erreur', { quoi: 'micro', n, nom: e.name }); this.emettre('micro', m); return false; }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      if (!m.voulu) return false; // relâché pendant que le navigateur demandait l'autorisation
    }
    m.ouvert = oui;
    this.rampe(m.porte.gain, oui ? 1 : 0, oui ? 0.02 : 0.05);
    m.ferme = performance.now();
    this.emettre('micro', m);
    return true;
  }
  async reglerMicro(n, o) {
    const m = this.micros[n - 1];
    if ('timbre' in o) { m.timbre = o.timbre; m.choix.forEach((g, i) => this.rampe(g.gain, i === o.timbre ? 1 : 0, 0.03)); }
    if ('appareil' in o && o.appareil !== m.appareil) { m.appareil = o.appareil; await this.rebrancher(m); }
    this.emettre('micro', m);
  }
  async rebrancher(m) { const etait = m.ouvert; this.debrancher(m); if (etait) await this.ouvrirMicro(m.n, true); }
  async reglerCasque(oui) {
    this.casque = oui;
    this.n.retour.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
    for (const m of this.micros) if (m.flux) await this.rebrancher(m);
    this.emettre('casque');
  }
  reglerRetour(oui) { this.rampe(this.n.retour.gain, oui && this.casque ? 1 : 0, 0.03); }
  async appareils() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return [];
    return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput' && d.deviceId !== 'communications' && d.deviceId !== 'default');
  }

  /* ---------- Réglages ---------- */
  rampe(param, but, duree) {
    const t = this.ctx.currentTime;
    if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(t); else { const v = param.value; param.cancelScheduledValues(t); param.setValueAtTime(v, t); }
    param.linearRampToValueAtTime(but, t + duree);
  }
  tirette(nom, p) {
    this.tirettes[nom] = p;
    if (!this.ctx) return;
    const cible = nom === 'mic1' ? this.micros[0].tirette : nom === 'mic2' ? this.micros[1].tirette : this.n[nom];
    cible.gain.setTargetAtTime(gainTirette(p), this.ctx.currentTime, 0.012);
  }
  reglerEcoute(v) { this.ecoute = v; if (this.ctx) this.n.ecoute.gain.setTargetAtTime(v * v * 1.2, this.ctx.currentTime, 0.02); }
  reglerBaisse(o) { Object.assign(this.baisse, o); if (this.n) this.n.baisse.port.postMessage({ actif: this.baisse.actif, fond: this.baisse.fond }); }
  niveau(nom) { // efficace et crête, sur les vingt dernières millisecondes
    const a = this.mesures && this.mesures[nom];
    if (!a) return { rms: 0, crete: 0 };
    a.getFloatTimeDomainData(this.tampon);
    let s = 0, c = 0;
    for (let i = 0; i < 1024; i++) { const v = this.tampon[i], w = v < 0 ? -v : v; s += v * v; if (w > c) c = w; }
    return { rms: Math.sqrt(s / 1024), crete: c };
  }

  /* ---------- Le conducteur et les deux platines ----------
     liste : { uid, type: son | vocal | jingle | micro, titre, artiste, duree, adresse() , a: analyse }
     Une pause micro arrête la musique et attend qu'on relance. */
  get platine() { return this.platines[this.active]; }
  get enCours() { return this.liste[this.rang] || null; }
  position() { const p = this.platine; return p && p.item ? p.audio.currentTime : 0; }
  debutUtile(it) { return it && it.a && it.type === 'son' ? it.a.debut : 0; }
  finUtile(it, audio) {
    const d = audio && isFinite(audio.duration) && audio.duration > 1 ? audio.duration : it.duree;
    return it.a && it.type === 'son' && it.a.fin > 5 ? Math.min(it.a.fin, d) : d;
  }
  reste() { const it = this.platine && this.platine.item; return it ? Math.max(0, this.finUtile(it, this.platine.audio) - this.platine.audio.currentTime) : 0; }
  async charger(pl, it) {
    if (pl.item === it) return;
    pl.audio.pause();
    if (pl.url) { URL.revokeObjectURL(pl.url); pl.url = ''; }
    pl.item = it;
    const a = await it.adresse();
    if (pl.item !== it) return;
    if (!a) throw new Error('fichier absent');
    if (a instanceof Blob) { pl.url = URL.createObjectURL(a); pl.audio.src = pl.url; } else pl.audio.src = a;
    pl.audio.load();
    pl.egal.gain.value = it.a && it.type === 'son' ? it.a.gain : 1;
    const d = this.debutUtile(it);
    if (d > 0.05) await new Promise((ok) => {
      const fin = () => { try { pl.audio.currentTime = d; } catch {} ok(); };
      if (pl.audio.readyState >= 1) fin(); else { pl.audio.addEventListener('loadedmetadata', fin, { once: true }); setTimeout(ok, 6000); }
    });
  }
  vider(pl) {
    pl.item = null;
    pl.audio.pause();
    pl.audio.removeAttribute('src');
    pl.audio.load();
    if (pl.url) { URL.revokeObjectURL(pl.url); pl.url = ''; }
  }
  // le prochain titre attend déjà dans l'autre platine
  preparer() {
    const s = this.liste[this.rang + 1], autre = this.platines[1 - this.active];
    if (this.enchaine || !s || s.type === 'micro') return;
    if (autre.item !== s) this.charger(autre, s).catch(() => {});
  }
  async lancer(rang, fondu) {
    const it = this.liste[rang];
    if (!it || !this.ctx) return;
    const jeton = this.jeton = {};
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    const avant = this.platine, joue = this.lecture && avant.item && !avant.audio.paused;
    if (fondu == null) fondu = joue ? 0.6 : 0.03;
    if (it.type === 'micro') {
      this.rang = rang; this.enchaine = true;
      this.couperPlatine(avant, joue ? Math.max(fondu, 1.2) : 0.03);
      this.lecture = false; this.enchaine = false;
      this.emettre('conducteur');
      this.emettre('a-toi', it);
      this.preparer();
      return;
    }
    this.enchaine = true;
    const place = () => { const i = this.liste.indexOf(it); return i >= 0 ? i : Math.min(rang, this.liste.length) - 1; }; // la liste a pu bouger pendant le chargement
    // on ne coupe jamais la platine qui joue : le titre part toujours sur l'autre
    const cible = joue || avant.item ? this.platines[1 - this.active] : avant;
    try {
      cible.fondu.gain.cancelScheduledValues(0);
      cible.fondu.gain.value = 0;
      if (cible.item === it) { cible.audio.pause(); cible.audio.currentTime = this.debutUtile(it); } else await this.charger(cible, it);
      if (jeton !== this.jeton) return;
      await cible.audio.play();
      if (jeton !== this.jeton) return;
    } catch (e) {
      if (jeton !== this.jeton) return;
      this.enchaine = false;
      this.emettre('erreur', { quoi: e.name === 'NotAllowedError' ? 'geste' : 'lecture', titre: it.titre });
      this.rang = place(); this.lecture = false;
      this.emettre('conducteur');
      return;
    }
    const t = this.ctx.currentTime, N = 32, monte = new Float32Array(N);
    // fondu à puissance constante : pas de creux au milieu
    for (let i = 0; i < N; i++) monte[i] = Math.sin((i / (N - 1)) * Math.PI / 2);
    const d = Math.max(0.03, it.type === 'son' ? fondu : Math.min(fondu, 0.25));
    cible.fondu.gain.cancelScheduledValues(t);
    cible.fondu.gain.setValueCurveAtTime(monte, t, d);
    if (cible !== avant) { this.couperPlatine(avant, Math.max(fondu, 0.03)); this.active = 1 - this.active; }
    this.rang = place(); this.lecture = true;
    it.passe = true;
    setTimeout(() => { if (jeton === this.jeton) { this.enchaine = false; this.preparer(); } }, fondu * 1000 + 250);
    this.emettre('conducteur');
  }
  couperPlatine(pl, duree) {
    if (!pl.item) return;
    const t = this.ctx.currentTime, it = pl.item, N = 32, v = pl.fondu.gain.value, baisse = new Float32Array(N);
    for (let i = 0; i < N; i++) baisse[i] = v * Math.cos((i / (N - 1)) * Math.PI / 2);
    pl.fondu.gain.cancelScheduledValues(t);
    try { pl.fondu.gain.setValueCurveAtTime(baisse, t, duree); } catch { pl.fondu.gain.value = 0; }
    setTimeout(() => { if (pl.item === it && pl.fondu.gain.value < 0.02) this.vider(pl); }, duree * 1000 + 120);
  }
  surveiller() {
    const pl = this.platine;
    // un micro fermé depuis vingt secondes est rendu au téléphone : le voyant s'éteint, le haut-parleur revient
    this.micros.forEach((m) => { if (m.flux && !m.ouvert && performance.now() - m.ferme > 20000) { this.debrancher(m); this.emettre('micro', m); } });
    if (!pl || !pl.item || !this.lecture || this.enchaine || pl.audio.paused) return;
    const suivant = this.liste[this.rang + 1], reste = this.reste();
    if (!suivant || !isFinite(reste)) return;
    const f = suivant.type === 'son' && pl.item.type === 'son' ? this.fondu : suivant.type === 'micro' ? 1.2 : 0.25;
    if (reste <= Math.min(f, pl.audio.currentTime / 2) + 0.05) this.lancer(this.rang + 1, Math.max(0.05, Math.min(f, reste)));
  }
  finPlatine() {
    if (this.enchaine) return;
    if (this.liste[this.rang + 1]) this.lancer(this.rang + 1, 0.03);
    else { this.vider(this.platine); this.lecture = false; this.rang = this.liste.length; this.emettre('conducteur'); this.emettre('fini'); }
  }
  async basculer() { // lecture / pause
    const pl = this.platine, it = this.enCours;
    if (this.lecture) {
      this.lecture = false; this.jeton = {}; this.enchaine = false;
      this.rampe(pl.fondu.gain, 0, 0.08);
      this.platines.forEach((p) => { if (p !== pl) p.audio.pause(); });
      setTimeout(() => { if (!this.lecture) pl.audio.pause(); }, 110);
    } else if (it && it.type !== 'micro' && pl.item === it) {
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      try { await pl.audio.play(); } catch { this.emettre('erreur', { quoi: 'geste' }); return; }
      this.rampe(pl.fondu.gain, 1, 0.08);
      this.lecture = true;
    } else {
      const r = it && it.type === 'micro' ? this.rang + 1 : this.rang < 0 || this.rang >= this.liste.length ? 0 : this.rang;
      if (this.liste[r]) await this.lancer(r);
      return;
    }
    this.emettre('conducteur');
  }
  suivant() { if (this.liste[this.rang + 1]) this.lancer(this.rang + 1, Math.min(this.fondu, 1.5)); }
  chercher(s) { const pl = this.platine; if (pl && pl.item) { try { pl.audio.currentTime = Math.max(0, Math.min(s, (pl.audio.duration || s) - 0.2)); } catch {} } }
  // la liste a changé (ajout, retrait, nouvel ordre) : ce qui passe continue de passer
  poserListe(liste) {
    const it = this.enCours;
    this.liste = liste;
    if (it) { const i = liste.indexOf(it); if (i >= 0) this.rang = i; else this.rang = Math.min(this.rang, liste.length) - 1; }
    else this.rang = this.rang >= 0 ? Math.min(this.rang, liste.length) : -1;
    const autre = this.platines[1 - this.active];
    if (autre && autre.item && !this.enchaine && autre.item !== liste[this.rang + 1] && autre.audio.paused) this.vider(autre);
    if (this.ctx) this.preparer();
  }
  // un titre vient d'être analysé : son niveau s'ajuste tout de suite s'il est déjà chargé
  analyser(it) { this.platines.forEach((p) => { if (p.item === it && it.a) p.egal.gain.setTargetAtTime(it.type === 'son' ? it.a.gain : 1, this.ctx.currentTime, 0.4); }); }

  async jouerPar(lecteur, it) {
    const l = lecteur;
    if (l.item === it && !l.audio.paused) { l.audio.pause(); l.item = null; return false; }
    if (l.url) URL.revokeObjectURL(l.url);
    const a = await it.adresse();
    l.item = it;
    l.url = a instanceof Blob ? URL.createObjectURL(a) : '';
    l.audio.src = l.url || a;
    if (it.a && it.type === 'son') { l.connecte.gain.value = it.a.gain; l.audio.currentTime = 0; }
    await l.audio.play();
    return true;
  }
  // un vocal par-dessus la musique, qui baisse toute seule
  async vocal(it) { try { await this.jouerPar(this.lecteurVocal, it); } catch { this.emettre('erreur', { quoi: 'lecture', titre: it.titre }); } this.emettre('vocal'); }
  // écouter un titre sans que ça parte à l'antenne
  async avant(it) {
    let oui = false;
    try { oui = await this.jouerPar(this.lecteurAvant, it); } catch { this.emettre('erreur', { quoi: 'lecture', titre: it.titre }); }
    this.n.ecouteBaisse.gain.setTargetAtTime(oui ? 0.12 : 1, this.ctx.currentTime, 0.06);
    if (oui) this.lecteurAvant.audio.onpause = this.lecteurAvant.audio.onended = () => this.n.ecouteBaisse.gain.setTargetAtTime(1, this.ctx.currentTime, 0.1);
    this.emettre('avant');
  }

  /* ---------- Cartouches ---------- */
  jouerCartouche(k, tampon, boucle) {
    this.couperCartouche(k, 0.02);
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = tampon; s.loop = !!boucle;
    s.connect(g).connect(this.n.cartouches);
    const c = { s, g, debut: this.ctx.currentTime, duree: tampon.duration, boucle };
    this.cartouches.set(k, c);
    s.onended = () => { if (this.cartouches.get(k) === c) { this.cartouches.delete(k); this.emettre('cartouche', k); } };
    s.start();
    this.emettre('cartouche', k);
  }
  couperCartouche(k, duree = 0.06) {
    const c = this.cartouches.get(k);
    if (!c) return false;
    this.cartouches.delete(k);
    this.rampe(c.g.gain, 0, duree);
    c.s.stop(this.ctx.currentTime + duree + 0.02);
    this.emettre('cartouche', k);
    return true;
  }
  couperToutes() { [...this.cartouches.keys()].forEach((k) => this.couperCartouche(k, 0.15)); }

  /* ---------- Prise et direct ---------- */
  // l'encodeur peut manquer son départ (réseau tombé au chargement) : on le remonte au prochain appui
  monterEncodeur() {
    if (this.encodeur) this.encodeur.terminate();
    const w = this.encodeur = new Worker('encodeur.js'), canal = new MessageChannel();
    this.encodeurPret = this.encodeurMort = false;
    w.onmessage = (e) => { if (e.data.t === 'pret') this.encodeurPret = true; else this.retourEncodeur(e.data); };
    w.onerror = () => {
      if (this.encodeur !== w) return;
      if (!this.encodeurPret) { this.encodeurMort = true; this.lacher(); }
      this.emettre('erreur', { quoi: this.encodeurPret ? 'encodeur' : 'encodeur-absent' });
    };
    this.n.bande.port.postMessage({ port: canal.port1 }, [canal.port1]);
    w.postMessage({ t: 'port', port: canal.port2, sr: this.ctx.sampleRate }, [canal.port2]);
  }
  lacher() {
    if (this.prise) { this.prise = null; this.emettre('prise'); }
    if (this.direct) { this.direct = null; this.emettre('direct'); }
    this.veiller();
  }
  enregistrer(titre) {
    if (this.prise) return;
    if (this.encodeurMort) this.monterEncodeur();
    const p = this.prise = { id: 'prise-' + Date.now().toString(36), duree: 0, taille: 0, pause: false };
    // la bande doit avancer : si rien n'arrive trois secondes après le départ, on le dit tout de suite
    clearInterval(this.garde);
    let tours = 0;
    this.garde = setInterval(() => {
      if (this.prise !== p || p.duree || p.pause || p.fin) { clearInterval(this.garde); return; }
      if (this.ctx.state !== 'running' || (!p.lancee && ++tours < 4)) return; // connexion lente : l'encodeur a douze secondes pour arriver
      clearInterval(this.garde);
      const enDirect = !!this.direct;
      this.prise = null; this.emettre('prise');
      if (!enDirect) this.encodeurMort = true;
      this.emettre('erreur', { quoi: 'encodeur-absent' }); this.veiller();
    }, 3000);
    this.encodeur.postMessage({ t: 'prise-debut', id: this.prise.id, titre });
    this.emettre('prise'); this.veiller();
  }
  pausePrise() { if (!this.prise) return; this.prise.pause = !this.prise.pause; this.encodeur.postMessage({ t: 'prise-pause', oui: this.prise.pause }); this.emettre('prise'); }
  finirPrise(titre) { if (!this.prise || this.prise.fin) return; this.prise.fin = true; this.encodeur.postMessage({ t: 'prise-fin', titre }); this.emettre('prise'); }
  passerAntenne(o) {
    if (this.direct) return;
    if (this.encodeurMort) this.monterEncodeur();
    this.direct = { etat: 'ouverture', debut: 0, envoyees: 0, attente: 0, enPanne: false };
    this.encodeur.postMessage({ t: 'direct-debut', ...o });
    this.emettre('direct'); this.veiller();
  }
  rendreAntenne() { if (!this.direct || this.direct.etat === 'fermeture') return; this.direct.etat = 'fermeture'; this.encodeur.postMessage({ t: 'direct-fin' }); this.emettre('direct'); }
  retourEncodeur(m) {
    if (m.t === 'prise' && this.prise && this.prise.id === m.id) { this.prise.duree = m.duree; this.prise.taille = m.taille; }
    else if (m.t === 'prise-lancee' && this.prise && this.prise.id === m.id) { this.prise.lancee = true; this.emettre('prise-lancee'); }
    else if (m.t === 'prise-finie') { this.prise = null; this.emettre('prise'); this.emettre('prise-finie', m.meta); this.veiller(); }
    else if (m.t === 'prise-secours') { this.prise = null; this.emettre('prise'); this.emettre('prise-secours', m); this.veiller(); }
    else if (m.t === 'direct-ouvert') { Object.assign(this.direct, { etat: 'antenne', debut: Date.now(), session: m.session }); this.emettre('direct'); }
    else if (m.t === 'direct' && this.direct) { Object.assign(this.direct, { envoyees: m.envoyees, attente: m.attente, enPanne: m.enPanne }); this.emettre('direct'); }
    else if (m.t === 'direct-refuse') { this.direct = null; this.emettre('direct'); this.emettre('direct-refuse', m); this.veiller(); }
    else if (m.t === 'direct-perdu') { this.direct = null; this.emettre('direct'); this.emettre('direct-perdu', m); this.veiller(); }
    else if (m.t === 'direct-fini') { this.direct = null; this.emettre('direct'); this.emettre('direct-fini'); this.veiller(); }
    else if (m.t === 'erreur') {
      if (m.quoi === 'prise-debut') { this.prise = null; this.emettre('prise'); }
      if (m.quoi === 'direct-debut') { this.direct = null; this.emettre('direct'); }
      this.emettre('erreur', { quoi: m.quoi === 'stockage' ? 'stockage' : 'encodeur', detail: m.detail });
    }
  }
  /* ---------- Un vocal, enregistré au micro 1 sans passer à l'antenne ---------- */
  async commencerVocal() {
    const m = this.micros[0];
    m.ferme = performance.now() + 3600000; // on garde le micro le temps du vocal
    await this.brancher(m);
    const sortie = this.ctx.createMediaStreamDestination(), types = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
    m.prete.connect(sortie);
    const type = types.find((t) => MediaRecorder.isTypeSupported(t)), r = new MediaRecorder(sortie.stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 160000 }), morceaux = [];
    r.ondataavailable = (e) => { if (e.data.size) morceaux.push(e.data); };
    const t0 = performance.now();
    r.start(1000);
    return {
      duree: () => (performance.now() - t0) / 1000,
      finir: () => new Promise((ok) => {
        const duree = (performance.now() - t0) / 1000;
        r.onstop = () => { m.prete.disconnect(sortie); m.ferme = performance.now(); this.emettre('micro', m); ok({ blob: new Blob(morceaux, { type: r.mimeType }), duree }); };
        r.stop();
      })
    };
  }
  // l'écran reste allumé tant qu'on enregistre ou qu'on est à l'antenne
  async veiller() {
    const faut = !!(this.prise || this.direct) && !document.hidden;
    if (faut && !this.veille && navigator.wakeLock) {
      try { this.veille = await navigator.wakeLock.request('screen'); this.veille.addEventListener('release', () => { this.veille = null; }); } catch { this.veille = null; }
    } else if (!faut && this.veille) { this.veille.release().catch(() => {}); this.veille = null; }
  }
}
