/* Le son de BOBI, fabriqué dans le navigateur (rien n'est emprunté) :
   moteur, pneus, tirs, explosions, pluie, sirènes, et une musique électronique sombre
   qui s'épaissit avec l'indice de menace. L'autoradio passe DBV Radio (les sons du site)
   et Radio Dividende (les pubs et les infos de la Cote). */
import { M, bus } from './monde.js';
import { MENACE } from './menace.js';
import { vitesse, avancee } from './vehicules.js';
import { H } from './util.js';

export const etat = { coupe: false, pret: false };
let ac, maitre, sfx, musique, ambiance, radioBus, bruitBuf, barBus, barFiltre;
const lent = { pluie: null, moteur: null, glisse: null, sirene: null, vent: null };

export function init() {
  if (etat.pret) { if (ac.state === 'suspended') ac.resume(); return; }
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return;
  ac = new C();
  maitre = ac.createGain(); maitre.gain.value = etat.coupe ? 0 : 0.8;
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4;
  maitre.connect(comp); comp.connect(ac.destination);
  sfx = gain(0.9, maitre); musique = gain(0.42, maitre); ambiance = gain(0.5, maitre); radioBus = gain(0.75, maitre);
  // la musique des bars : à travers les murs, il ne reste que la basse
  barFiltre = ac.createBiquadFilter(); barFiltre.type = 'lowpass'; barFiltre.frequency.value = 380; barFiltre.Q.value = 0.7;
  barBus = ac.createGain(); barBus.gain.value = 0; barBus.connect(barFiltre); barFiltre.connect(ambiance);
  bruitBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = bruitBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // pluie : bruit filtré en continu
  lent.pluie = boucleBruit(ambiance, 'bandpass', 1700, 0.5, 0);
  lent.vent = boucleBruit(ambiance, 'lowpass', 300, 1, 0);
  lent.glisse = boucleBruit(sfx, 'bandpass', 1400, 4, 0);
  // moteur : deux dents de scie désaccordées, filtrées
  const o1 = ac.createOscillator(), o2 = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
  o1.type = 'sawtooth'; o2.type = 'square'; o2.detune.value = 9; f.type = 'lowpass'; f.frequency.value = 600; g.gain.value = 0;
  o1.connect(f); o2.connect(f); f.connect(g); g.connect(sfx); o1.start(); o2.start();
  lent.moteur = { o1, o2, f, g };
  // sirène : deux tons qui alternent
  const so = ac.createOscillator(), sg = ac.createGain(), sf = ac.createBiquadFilter();
  so.type = 'triangle'; sf.type = 'bandpass'; sf.frequency.value = 900; sf.Q.value = 1.5; sg.gain.value = 0;
  so.connect(sf); sf.connect(sg); sg.connect(sfx); so.start();
  lent.sirene = { so, sg };
  etat.pret = true;
  demarrerMusique();
}
function gain(v, vers) { const g = ac.createGain(); g.gain.value = v; g.connect(vers); return g; }
function boucleBruit(vers, type, freq, q, v) {
  const s = ac.createBufferSource(); s.buffer = bruitBuf; s.loop = true;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ac.createGain(); g.gain.value = v;
  s.connect(f); f.connect(g); g.connect(vers); s.start();
  return { s, f, g };
}
export function basculerSon() {
  etat.coupe = !etat.coupe;
  if (maitre) maitre.gain.setTargetAtTime(etat.coupe ? 0 : 0.8, ac.currentTime, 0.05);
  try { localStorage.setItem('bobi-son', etat.coupe ? '0' : '1'); } catch (e) {}
}
try { etat.coupe = localStorage.getItem('bobi-son') === '0'; } catch (e) {}

/* ---------- Sons ponctuels ---------- */
function bruit(t, duree, freq, q, vol, type = 'bandpass', vers = sfx, pente = 0) {
  const s = ac.createBufferSource(); s.buffer = bruitBuf;
  s.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (pente) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * pente), t + duree);
  const g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + duree);
  s.connect(f); f.connect(g); g.connect(vers); s.start(t, Math.random()); s.stop(t + duree + 0.05);
}
function bip(t, freq, duree, vol, type = 'square', vers = sfx, glisse) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (glisse) o.frequency.exponentialRampToValueAtTime(glisse, t + duree);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + duree);
  o.connect(g); g.connect(vers); o.start(t); o.stop(t + duree + 0.02);
}
// une détonation en trois couches : le claquement (aigu, très court), le coup dans la poitrine (une basse qui
// tombe), et la traîne qui revient des façades, avec un écho de rue un peu après
function detonation(t, k, o) {
  const v = (0.92 + Math.random() * 0.16) * k;
  bruit(t, o.claque || 0.05, o.aigu || 3200, 0.7, (o.force || 1) * 1.15 * v, 'highpass');
  bip(t, o.basse || 140, o.corps || 0.14, (o.force || 1) * 0.95 * v, 'sine', sfx, o.chute || 42);
  bruit(t, o.traine || 0.35, o.grave || 1100, 0.6, (o.force || 1) * 0.75 * v, 'lowpass', sfx, 0.25);
  if (o.echo !== false) bruit(t + (o.retard || 0.11), (o.traine || 0.35) * 1.3, 700, 0.5, (o.force || 1) * 0.28 * v, 'lowpass', sfx, 0.3);
}
// le volume selon la distance au joueur
function proximite(x, y, portee = 500) {
  if (x == null || !M.joueur) return 1;
  const j = M.joueur.vehicule || M.joueur;
  return Math.max(0, 1 - Math.hypot(x - j.x, y - j.y) / portee);
}
export function son(nom, o = {}) {
  if (!etat.pret || etat.coupe) return;
  const t = ac.currentTime, k = o.x != null ? proximite(o.x, o.y, o.portee) : 1;
  if (k <= 0.01) return;
  switch (nom) {
    case 'dissuasif': detonation(t, k, { force: 1.05, aigu: 3000, basse: 150, corps: 0.13, traine: 0.38, grave: 1200 }); break;
    case 'liquidite': detonation(t, k, { force: 0.8, claque: 0.035, aigu: 3600, basse: 190, corps: 0.07, traine: 0.16, grave: 1500, retard: 0.08 }); break;
    case 'pompe': detonation(t, k, { force: 1.45, claque: 0.07, aigu: 2400, basse: 105, corps: 0.26, chute: 32, traine: 0.7, grave: 900, retard: 0.14 }); bruit(t + 0.42, 0.08, 3000, 3, 0.3 * k); bruit(t + 0.55, 0.06, 2500, 3, 0.3 * k); break;
    case 'opa': detonation(t, k, { force: 1.1, claque: 0.08, aigu: 1800, basse: 90, corps: 0.3, chute: 30, traine: 0.9, grave: 800, retard: 0.16 }); bruit(t, 0.9, 900, 0.5, 0.6 * k, 'lowpass', sfx, 0.4); break;
    case 'brouilleur': bip(t, 80, 0.8, 0.4 * k, 'sine', sfx, 1800); bip(t, 1200, 0.6, 0.15 * k, 'square', sfx, 60); break;
    case 'explosion': bruit(t, 0.08, 2600, 0.7, 1.3 * k, 'highpass'); bruit(t, 2.0, 650, 0.5, 1.9 * k, 'lowpass', sfx, 0.08); bip(t, 62, 1.2, 1.3 * k, 'sine', sfx, 22); bruit(t + 0.18, 2.2, 400, 0.5, 0.6 * k, 'lowpass', sfx, 0.2); break;
    case 'impact': bruit(t, 0.05, 3500, 2, 0.25 * k); break;
    case 'impactChair': bruit(t, 0.08, 500, 1, 0.4 * k, 'lowpass'); break;
    case 'cliquetis': bip(t, 1800, 0.03, 0.2, 'square'); break;
    case 'recharge': bruit(t, 0.05, 2500, 4, 0.3); bruit(t + 0.35, 0.06, 1800, 4, 0.35); bip(t + 0.4, 600, 0.03, 0.1); break;
    case 'coup': bruit(t, 0.12, 400, 1, 0.6 * k, 'lowpass', sfx, 0.5); break;
    case 'choc': { const f = Math.min(1, (o.force || 100) / 300); bruit(t, 0.35 + f * 0.3, 700, 0.6, (0.4 + f) * k, 'lowpass', sfx, 0.3); bruit(t + 0.02, 0.25, 4000, 1, 0.35 * f * k); break; }
    case 'klaxon': { const g = ac.createGain(); g.gain.value = 0.18 * k; g.connect(sfx); for (const fr of [392, 466]) { const os = ac.createOscillator(); os.type = 'square'; os.frequency.value = fr; os.connect(g); os.start(t); os.stop(t + (o.duree || 0.35)); } break; }
    case 'ramasse': bip(t, 880, 0.07, 0.15, 'square'); bip(t + 0.07, 1320, 0.1, 0.15, 'square'); break;
    case 'tampon': [523, 659, 784, 1046].forEach((f, i) => bip(t + i * 0.08, f, 0.18, 0.13, 'square')); break;
    case 'menu': bip(t, 660, 0.05, 0.12, 'square'); break;
    case 'menuBouge': bip(t, 440, 0.03, 0.07, 'square'); break;
    case 'notif': bip(t, 988, 0.06, 0.1, 'sine'); bip(t + 0.09, 1318, 0.08, 0.1, 'sine'); break;
    case 'mort': bip(t, 220, 1.6, 0.35, 'sawtooth', sfx, 40); bruit(t, 1.2, 300, 1, 0.5, 'lowpass'); break;
    case 'arrete': [880, 660, 880, 660].forEach((f, i) => bip(t + i * 0.25, f, 0.22, 0.18, 'triangle')); break;
    case 'alarme': for (let i = 0; i < 10; i++) bip(t + i * 0.3, i % 2 ? 900 : 1200, 0.28, 0.12 * k, 'square'); break;
    case 'tonnerre': bruit(t, 3.5, 180, 0.6, 1.0, 'lowpass', ambiance, 0.4); bruit(t + 0.1, 2.5, 90, 0.5, 0.9, 'lowpass', ambiance); break;
    case 'menace': bip(t, 110, 0.6, 0.35, 'sawtooth', sfx, 55); bip(t + 0.15, 164, 0.5, 0.25, 'sawtooth', sfx, 82); break;
    case 'mission': [392, 523, 659, 784].forEach((f, i) => bip(t + i * 0.12, f, 0.35, 0.12, 'triangle')); break;
    case 'echec': [392, 370, 349, 262].forEach((f, i) => bip(t + i * 0.18, f, 0.4, 0.13, 'triangle')); break;
    case 'porte': bruit(t, 0.25, 300, 1, 0.4, 'lowpass'); bruit(t + 0.18, 0.05, 1800, 3, 0.12); break;
    case 'portiere': bruit(t, 0.1, 800, 1.4, 0.38, 'lowpass'); bip(t, 120, 0.07, 0.18, 'square', sfx, 70); bruit(t + 0.06, 0.03, 3200, 4, 0.14); break;
    case 'pas': { const mouille = o.mouille || 0; bruit(t, 0.045, 900 + mouille * 900, 1.6, (o.vol || 0.05), 'bandpass'); if (mouille > 0.2) bruit(t + 0.01, 0.07, 3000, 1.1, (o.vol || 0.05) * mouille * 0.8, 'bandpass'); break; }
    case 'blesseJoueur': bruit(t, 0.14, 260, 1, 0.55, 'lowpass', sfx, 0.4); bip(t, 95, 0.12, 0.22, 'sine', sfx, 48); break;
    case 'toucheCible': bip(t, 2300, 0.022, 0.05, 'square'); break;
    case 'telephone': for (let i = 0; i < 2; i++) { bip(t + i * 0.5, 1400, 0.2, 0.08, 'sine'); bip(t + i * 0.5 + 0.02, 1700, 0.18, 0.06, 'sine'); } break;
    case 'texte': bip(t, 2200 + Math.random() * 400, 0.015, 0.025, 'square'); break;
  }
}

/* ---------- Ce qui dure : moteur, pneus, pluie, sirènes ---------- */
let sireneProche = 0;
export function maj(dt) {
  if (!etat.pret) return;
  const t = ac.currentTime, j = M.joueur;
  const m = M.meteo;
  // dedans, la pluie n'est plus qu'un bruit sur la vitrine
  const abri = M.dedans ? 0.18 : 1;
  lent.pluie.g.gain.setTargetAtTime((0.015 + m.pluie * 0.09) * abri, t, 0.35);
  lent.pluie.f.frequency.setTargetAtTime(M.dedans ? 700 : 1700, t, 0.35);
  lent.vent.g.gain.setTargetAtTime((0.015 + Math.abs(m.vent) * 0.07) * (M.dedans ? 0.3 : 1), t, 0.8);
  const sb = M.sonBar;
  barBus.gain.setTargetAtTime(sb ? sb.vol * (sb.boite ? 0.5 : 0.32) : 0, t, 0.4);
  barFiltre.frequency.setTargetAtTime(sb && sb.dedans ? 3800 : 380, t, 0.25);
  const v = j && j.vehicule && j.vehicule.conducteur === j ? j.vehicule : null;
  const mo = lent.moteur;
  if (v && !v.detruit) {
    const s = Math.abs(avancee(v)), r = s / v.mod.vmax;
    const rapport = Math.min(4, Math.floor(r * 4.2));
    const regime = (r * 4.2 - rapport) * 0.8 + 0.3;
    const f = 38 + regime * 70 + rapport * 6 + (v.cmd.gaz > 0 ? 8 : 0);
    mo.o1.frequency.setTargetAtTime(f, t, 0.05); mo.o2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
    mo.f.frequency.setTargetAtTime(300 + regime * 900 + (v.cmd.gaz > 0 ? 400 : 0), t, 0.08);
    mo.g.gain.setTargetAtTime(0.07 + (v.cmd.gaz ? 0.05 : 0), t, 0.1);
    lent.glisse.g.gain.setTargetAtTime(v.glisse > 55 ? Math.min(0.35, (v.glisse - 55) / 300) : 0, t, 0.05);
  } else { mo.g.gain.setTargetAtTime(0, t, 0.2); lent.glisse.g.gain.setTargetAtTime(0, t, 0.05); }
  // la sirène la plus proche des forces du CAC 40
  let proche = 0;
  for (const u of M.vehicules) if (u.gyro && u.alerte && !u.detruit) proche = Math.max(proche, proximite(u.x, u.y, 520));
  sireneProche += (proche - sireneProche) * Math.min(1, dt * 3);
  lent.sirene.sg.gain.setTargetAtTime(sireneProche * 0.06, t, 0.1);
  lent.sirene.so.frequency.setTargetAtTime(Math.floor(M.t * 2.4) % 2 ? 740 : 988, t, 0.02);
  // les pas de Mercure, mouillés quand il pleut, étouffés à l'intérieur ; la porte quand on entre
  if (j && !j.vehicule && !j.mort) {
    const vit = Math.hypot(j.vx || 0, j.vy || 0);
    if (vit > 10) {
      pasDist += vit * dt;
      if (pasDist > (vit > 70 ? 26 : 21)) { pasDist = 0; son('pas', { vol: M.dedans ? 0.03 : vit > 70 ? 0.07 : 0.05, mouille: M.dedans ? 0 : m.pluie }); }
    }
  }
  if (M.dedans !== dedansAvant) { if (j && !j.vehicule) son('porte'); dedansAvant = M.dedans; }
  majMusique();
  majRadio();
}
let pasDist = 0, dedansAvant = null;

/* ---------- Les sons branchés sur les événements du monde ---------- */
bus.on('tir', ({ tireur, x, y, arme }) => son(arme, { x, y, portee: 700 }));
bus.on('impact', ({ x, y, cible, mur }) => son(mur || (cible && cible.mod) ? 'impact' : 'impactChair', { x, y, portee: 300 }));
bus.on('explosion', ({ x, y }) => son('explosion', { x, y, portee: 900 }));
bus.on('choc', ({ v, force }) => { if (M.joueur && (v.conducteur === M.joueur)) son('choc', { force }); else son('choc', { force, x: v.x, y: v.y, portee: 400 }); });
bus.on('chocVoiture', () => son('choc', { force: 180 }));
bus.on('klaxon', ({ v }) => son('klaxon', { x: v.x, y: v.y, portee: 400 }));
bus.on('coupDePoing', () => son('coup'));
bus.on('recharge', () => son('recharge'));
bus.on('cliquetis', () => son('cliquetis'));
bus.on('alarme', ({ v }) => son('alarme', { x: v.x, y: v.y }));
bus.on('eclair', () => setTimeout(() => son('tonnerre'), 400 + Math.random() * 1500));
bus.on('menaceMonte', () => son('menace'));
bus.on('impulsion', (i) => { if (i.r < 10) son('brouilleur'); });
// la portière, le coup qu'on prend, le petit déclic quand on touche
bus.on('entre', () => son('portiere'));
bus.on('sort', () => son('portiere'));
let tBlesse = 0;
bus.on('blesse', ({ cible, source }) => {
  if (!M.joueur) return;
  if (cible === M.joueur && source !== M.joueur && M.t - tBlesse > 0.12) { tBlesse = M.t; son('blesseJoueur'); }
  else if (source === M.joueur && !cible.mod && cible !== M.joueur) son('toucheCible');
});

/* ---------- La musique : une boucle qui monte avec la menace ---------- */
const GAMME = [0, 1, 3, 5, 7, 8, 10]; // phrygien : la nuit, la pluie, l'angoisse
const BASE = 55; // la
let prochain = 0, pas = 0, tempo = 92, couches = { pad: 0, basse: 0, hat: 0, kick: 0, arp: 0, stab: 0 }, cibles = { ...couches };
function note(deg, oct = 0) { const n = GAMME[((deg % 7) + 7) % 7] + 12 * (Math.floor(deg / 7) + oct); return BASE * Math.pow(2, n / 12); }
function demarrerMusique() {
  prochain = ac.currentTime + 0.1;
  setInterval(planifier, 25);
}
function majMusique() {
  const n = M.forceMusique != null ? M.forceMusique : MENACE.niveau;
  const enVoiture = M.joueur && M.joueur.vehicule && radio.station !== 'silence';
  cibles = {
    pad: 0.55, basse: n >= 1 ? 0.6 : 0.25, hat: n >= 2 ? 0.45 : 0, kick: n >= 3 ? 0.75 : 0, arp: n >= 4 ? 0.35 : n >= 1 ? 0.12 : 0, stab: n >= 5 ? 0.45 : 0
  };
  // en voiture, la radio prend le dessus tant que ça ne chauffe pas trop
  const sourdine = (enVoiture || M.radioMaison) && n < 3 ? 0.08 : M.sonBar && M.sonBar.dedans && n < 2 ? 0.25 : 1;
  musique.gain.setTargetAtTime(0.42 * sourdine * (M.musiqueCoupee ? 0 : 1), ac.currentTime, 0.6);
  tempo = 88 + n * 9;
}
function planifier() {
  if (!etat.pret) return;
  for (const k in couches) couches[k] += (cibles[k] - couches[k]) * 0.05;
  const croche = 60 / tempo / 2;
  while (prochain < ac.currentTime + 0.12) {
    jouerPas(pas, prochain, croche);
    pas++; prochain += croche;
  }
  // le bar ou la boîte la plus proche a sa propre horloge
  const sb = M.sonBar;
  if (!sb || sb.vol < 0.02) { prochainBar = ac.currentTime + 0.05; return; }
  const cb = 60 / (sb.boite ? 124 : 104) / 2;
  while (prochainBar < ac.currentTime + 0.12) { pasDeBar(pasBar, prochainBar, cb, sb.boite); pasBar++; prochainBar += cb; }
}
let prochainBar = 0, pasBar = 0;
const SUITE_BAR = [0, 3, 4, 3];
function pasDeBar(p, t, croche, boite) {
  const dans = p % 8, accord = SUITE_BAR[Math.floor(p / 16) % SUITE_BAR.length];
  if (boite ? dans % 2 === 0 : dans === 0 || dans === 4) bip(t, 120, 0.25, 0.9, 'sine', barBus, 42);
  if (dans % 2 === 1) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; o.frequency.value = note(accord, boite ? -1 : 0); g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + croche * 0.9); o.connect(g); g.connect(barBus); o.start(t); o.stop(t + croche); }
  if (!boite && dans === 0 && p % 16 === 0) for (const d of [0, 2, 4]) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = note(accord + d, 2); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05, t + 0.05); g.gain.linearRampToValueAtTime(0, t + croche * 14); o.connect(g); g.connect(barBus); o.start(t); o.stop(t + croche * 15); }
  if (boite && dans % 4 === 2) bruit(t, 0.05, 7000, 1, 0.25, 'highpass', barBus);
}
const SUITE = [0, 0, 5, 5, 3, 3, 1, 1];
function jouerPas(p, t, croche) {
  const mesure = Math.floor(p / 16), dans = p % 16;
  const accord = SUITE[mesure % SUITE.length];
  if (dans === 0 && couches.pad > 0.02) for (const d of [0, 2, 4]) pad(t, note(accord + d, 1), croche * 16, couches.pad * 0.05);
  if (couches.basse > 0.02 && (dans % 4 === 0 || (couches.kick > 0.3 && dans % 4 === 3))) basse(t, note(accord, 0), croche * 1.6, couches.basse * 0.22);
  if (couches.kick > 0.02 && (dans % 4 === 0 || dans === 10)) kick(t, couches.kick * 0.9);
  if (couches.hat > 0.02 && dans % 2 === 1) bruit(t, 0.04, 8000, 1, couches.hat * 0.12, 'highpass', musique);
  if (couches.hat > 0.2 && (dans === 4 || dans === 12)) bruit(t, 0.18, 1800, 0.8, couches.hat * 0.25, 'bandpass', musique);
  if (couches.arp > 0.02) { const d = [0, 2, 4, 7, 4, 2, 0, -3][dans % 8]; bip(t, note(accord + d, 2), croche * 0.8, couches.arp * 0.05, 'square', musique); }
  if (couches.stab > 0.02 && (dans === 0 || dans === 6 || dans === 11)) for (const d of [0, 1, 4]) bip(t, note(accord + d, 1), croche * 0.9, couches.stab * 0.06, 'sawtooth', musique);
}
function pad(t, f, d, v) {
  for (const det of [-7, 7]) {
    const o = ac.createOscillator(), g = ac.createGain(), fl = ac.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
    fl.type = 'lowpass'; fl.frequency.value = 700;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + d * 0.3); g.gain.linearRampToValueAtTime(0, t + d);
    o.connect(fl); fl.connect(g); g.connect(musique); o.start(t); o.stop(t + d + 0.05);
  }
}
function basse(t, f, d, v) {
  const o = ac.createOscillator(), g = ac.createGain(), fl = ac.createBiquadFilter();
  o.type = 'sawtooth'; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.setValueAtTime(400, t); fl.frequency.exponentialRampToValueAtTime(90, t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
  o.connect(fl); fl.connect(g); g.connect(musique); o.start(t); o.stop(t + d + 0.02);
}
function kick(t, v) { bip(t, 150, 0.32, v, 'sine', musique, 40); }

/* ---------- L'autoradio ---------- */
export const radio = { station: 'dbv', el: null, source: null, filtre: null };
// DBV Radio, dans la voiture : la musique de la radio du site (le Freestyle CAC40 et les sons ajoutés au studio),
// rien d'autre. Ni jingle ni voix de synthèse entre les morceaux : on écoute la musique.
const FREESTYLE = { src: '/assets/audio/freestyle-cac40.mp3', nom: 'Freestyle CAC40, Mercure B101' };
let catalogue = [FREESTYLE];
fetch('/api/radio/sons', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((d) => {
  const sons = d && Array.isArray(d.sons) ? d.sons.filter((x) => x && x.fichier && x.duree > 0 && x.genre !== 'emission') : [];
  if (sons.length) catalogue = [FREESTYLE, ...sons.map((x) => ({ src: x.fichier, nom: (x.titre || 'Sans titre') + (x.artiste ? ', ' + x.artiste : '') }))];
}).catch(() => {});
const STATIONS = {
  dbv: { nom: 'DBV Radio', liste: () => catalogue },
  silence: { nom: 'Radio Silence', liste: () => [] }
};
const ORDRE_RADIO = ['dbv', 'silence'];
bus.on('radioSuivante', () => { const i = ORDRE_RADIO.indexOf(radio.station); radio.station = ORDRE_RADIO[(i + 1) % ORDRE_RADIO.length]; radio.change = true; });
bus.on('entre', () => { radio.change = true; });
bus.on('sort', () => { if (radio.el) radio.el.pause(); M.radioNom = ''; });
let file = [];
function majRadio() {
  const j = M.joueur;
  const dedans = j && (j.vehicule || M.radioMaison) && !M.radioCoupee;
  if (!dedans) { if (radio.el && !radio.el.paused) radio.el.pause(); return; }
  if (!radio.el) {
    radio.el = new Audio(); radio.el.preload = 'none';
    radio.source = ac.createMediaElementSource(radio.el);
    radio.filtre = ac.createBiquadFilter(); radio.filtre.type = 'peaking'; radio.filtre.frequency.value = 1500; radio.filtre.gain.value = 4;
    const bas = ac.createBiquadFilter(); bas.type = 'highpass'; bas.frequency.value = 120;
    radio.source.connect(bas); bas.connect(radio.filtre); radio.filtre.connect(radioBus);
    radio.el.addEventListener('ended', () => { radio.erreurs = 0; suivant(); });
    // un fichier manquant : on passe au suivant, mais on ne tourne pas en rond
    radio.el.addEventListener('error', () => { radio.erreurs = (radio.erreurs || 0) + 1; if (radio.erreurs > 4) { radio.el.removeAttribute('src'); M.radioNom = STATIONS[radio.station].nom + ' (hors d\'antenne)'; return; } setTimeout(suivant, 400); });
  }
  if (radio.change) {
    radio.change = false;
    const st = STATIONS[radio.station];
    M.radioNom = st.nom;
    if (radio.station === 'silence') { radio.el.pause(); return; }
    file = melanger(st.liste());
    radio.erreurs = 0;
    suivant(true);
  }
}
function suivant(direct) {
  if (!file.length) file = melanger(STATIONS[radio.station].liste());
  const m = file.shift();
  if (!m) return;
  radio.el.src = m.src;
  M.radioNom = STATIONS[radio.station].nom + ' : ' + m.nom;
  radio.el.currentTime = 0;
  // on tombe en cours de morceau, comme une vraie radio
  if (direct === true) radio.el.addEventListener('loadedmetadata', function f() { radio.el.removeEventListener('loadedmetadata', f); if (radio.el.duration > 30) radio.el.currentTime = Math.random() * radio.el.duration * 0.6; }, { once: true });
  radio.el.play().catch(() => {});
}
function melanger(l) { const a = l.slice(); for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(H() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; } return a; }
export function couperRadio(oui) { M.radioCoupee = oui; }
// la radio du logement : on l'allume, elle joue tant qu'on reste dans la pièce
export function radioMaison(oui) { M.radioMaison = !!oui; if (oui) { radio.change = true; if (radio.station === 'silence') radio.station = 'dbv'; } else if (radio.el && !(M.joueur && M.joueur.vehicule)) { radio.el.pause(); M.radioNom = ''; } }
