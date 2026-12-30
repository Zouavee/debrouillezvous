/* La régie : ce qu'on voit et ce qu'on touche. Le son est dans moteur.js, les dessins dans instruments.js. */
import { Moteur, TIMBRES, dbTirette } from './moteur.js';
import { analyser } from './analyse.js';
import { FABRIQUES, fabriquer } from './sons.js';
import { Bobines, Aiguilles, Onde } from './instruments.js';
import { api, envoyer, carre, identifiant } from './envoi.js';

const $ = (s, c = document) => c.querySelector(s), $$ = (s, c = document) => [...c.querySelectorAll(s)];
const el = (tag, classe, texte) => { const n = document.createElement(tag); if (classe) n.className = classe; if (texte != null) n.textContent = texte; return n; };
const deux = (n) => String(Math.floor(n)).padStart(2, '0');
const mmss = (s) => { s = Math.max(0, Math.floor(s)); return s >= 3600 ? `${Math.floor(s / 3600)}:${deux(s % 3600 / 60)}:${deux(s % 60)}` : `${Math.floor(s / 60)}:${deux(s % 60)}`; };
const mo = (o) => (o / 1048576).toFixed(o > 1e7 ? 0 : 1).replace('.', ',') + ' Mo';
const borne = (v, a, b) => Math.max(a, Math.min(b, v));
const uid = () => Math.random().toString(36).slice(2, 10);
const fHeure = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
const fCourt = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const fJourBrut = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' });
const fJour = { format: (d) => fJourBrut.format(d).replace(/ 1 /, ' 1er ') };

const m = new Moteur();
let cle = '', allumee = false, liste = [], reglages = {};
try { cle = sessionStorage.getItem('dbv-studio') || ''; } catch {}
window.REGIE = { moteur: m, get liste() { return liste; } };

/* ---------- Le seuil ---------- */
const seuilEtat = (t, erreur) => { $('#seuilEtat').textContent = t || ''; $('#seuilEtat').classList.toggle('erreur', !!erreur); };
async function entrer(valeur) {
  cle = valeur;
  await api(cle, 'entrer', { method: 'POST' });
  try { sessionStorage.setItem('dbv-studio', cle); } catch {}
  $('#porte').hidden = true; $('#contact').hidden = false;
  seuilEtat('');
}
$('#porte').addEventListener('submit', async (e) => {
  e.preventDefault();
  seuilEtat('vérification ...');
  try { await entrer($('#cle').value); } catch (err) { cle = ''; seuilEtat(err.message, true); }
});
(async () => {
  if (cle) {
    try { await entrer(cle); return; } catch (err) { if (err.status !== 401 && err.status !== 503) { seuilEtat(err.message + ' La console marche quand même, mais rien ne partira sur la radio.', true); $('#contact').hidden = false; return; } cle = ''; }
  }
  $('#porte').hidden = false;
  $('#cle').focus();
})();

$('#allumer').addEventListener('click', async function () {
  if (allumee) return;
  allumee = true;
  this.classList.add('mis');
  seuilEtat('mise sous tension ...');
  try {
    await m.demarrer();
    await restaurer();
    $('#seuil').hidden = true; $('#console').hidden = false; $('#volets').hidden = false;
    monter();
    document.title = 'La régie | DBV Radio';
  } catch (err) { allumee = false; this.classList.remove('mis'); seuilEtat(err.message || 'La console n\'a pas démarré. Recharge la page.', true); }
});

/* ---------- Le journal, en bas de l'écran ---------- */
let journalFin = 0;
function dire(texte, classe = '', duree = 6000) {
  const j = $('#journal');
  j.textContent = texte; j.className = classe; j.title = texte;
  journalFin = performance.now() + duree;
}
const PANNES = {
  lecture: (d) => `« ${d.titre} » ne se lit pas, je passe à la suite.`,
  geste: () => 'Le navigateur attend un appui : relance la lecture.',
  stockage: () => 'Plus de place sur cet appareil. La bande continue en mémoire : jette de vieilles prises, elle se rangera.',
  'encodeur-absent': () => 'Le magnéto ne démarre pas, rien n\'est enregistré. Vérifie ta connexion et appuie encore sur Rec.',
  encodeur: () => 'Le magnéto a un problème. Arrête, recharge la page, et vérifie tes prises.',
  'micro-parti': (d) => `Le micro ${d.n} a été débranché.`,
  micro: (d) => ({
    NotAllowedError: 'Micro bloqué pour ce site. Touche l\'icône à gauche de l\'adresse, puis autorise le micro.',
    NotFoundError: 'Aucun micro trouvé sur cet appareil.', NotReadableError: 'Le micro est déjà pris par une autre application.',
    NotSupportedError: 'Ce navigateur ne donne pas accès au micro.'
  }[d.nom] || `Le micro ${d.n} ne s'ouvre pas.`)
};
m.addEventListener('erreur', (e) => dire((PANNES[e.detail.quoi] || (() => 'Un souci : ' + e.detail.quoi))(e.detail), 'alerte', 12000));
m.addEventListener('contexte', (e) => { if (allumee && e.detail !== 'running' && e.detail !== 'closed') dire('Le son est suspendu par l\'appareil. Touche la console pour le relancer.', 'alerte', 20000); });
document.addEventListener('pointerdown', () => { if (m.ctx && m.ctx.state !== 'running') m.ctx.resume().catch(() => {}); }, true);

/* ---------- Les commandes physiques ---------- */
function tirette(tranche) {
  const voie = tranche.dataset.voie, noms = { mic1: 'Micro 1', mic2: 'Micro 2', musique: 'Musique', cartouches: 'Jingles', sortie: 'Sortie' };
  const c = el('div', 'course'), gr = el('div', 'graduation'), niv = el('div', 'niveau'), f = el('div', 'fader');
  [[1, '+6'], [0.75, '0'], [0.6, '10'], [0.45, '20'], [0.3, '30'], [0, 'coupé']].forEach(([p, t]) => { const s = el('span', '', t); s.style.top = (1 - p) * 100 + '%'; gr.append(s); });
  niv.append(el('i'));
  f.tabIndex = 0;
  Object.entries({ role: 'slider', 'aria-orientation': 'vertical', 'aria-label': noms[voie], 'aria-valuemin': 0, 'aria-valuemax': 100 }).forEach(([k, v]) => f.setAttribute(k, v));
  c.append(el('div', 'rail'), gr, niv, f);
  tranche.append(c, el('p', 'nom', noms[voie]));
  const poser = (p) => {
    p = borne(p, 0, 1);
    if (Math.abs(p - 0.75) < 0.014) p = 0.75; // un cran au zéro
    f.style.setProperty('--p', p);
    const d = dbTirette(p);
    f.setAttribute('aria-valuenow', Math.round(p * 100)); f.setAttribute('aria-valuetext', isFinite(d) ? Math.round(d) + ' décibels' : 'coupé');
    m.tirette(voie, p); garder();
  };
  let prise = null;
  f.addEventListener('pointerdown', (e) => { e.preventDefault(); f.focus({ preventScroll: true }); f.setPointerCapture(e.pointerId); prise = { y: e.clientY, p: m.tirettes[voie], h: c.clientHeight - f.offsetHeight }; });
  f.addEventListener('pointermove', (e) => { if (prise) poser(prise.p + (prise.y - e.clientY) / prise.h * (e.shiftKey ? 0.25 : 1)); });
  ['pointerup', 'pointercancel'].forEach((ev) => f.addEventListener(ev, () => { prise = null; }));
  f.addEventListener('dblclick', () => poser(0.75));
  c.addEventListener('wheel', (e) => { e.preventDefault(); poser(m.tirettes[voie] - Math.sign(e.deltaY) * 0.015); }, { passive: false });
  f.addEventListener('keydown', (e) => {
    const p = m.tirettes[voie], d = { ArrowUp: p + 0.02, ArrowRight: p + 0.02, ArrowDown: p - 0.02, ArrowLeft: p - 0.02, PageUp: p + 0.1, PageDown: p - 0.1, Home: 0, End: 1 }[e.key];
    if (d != null) { e.preventDefault(); e.stopPropagation(); poser(d); }
  });
  poser(m.tirettes[voie]);
  return { niv };
}
// un bouton rotatif : on le tourne en glissant vers le haut ou le bas, un simple appui passe au cran suivant
function rotatif(b, o) {
  let i = o.i, prise = null, bouge = false;
  b.setAttribute('role', 'slider'); b.setAttribute('aria-valuemin', 0); b.setAttribute('aria-valuemax', o.crans.length - 1);
  const poser = (n, dedans) => {
    i = borne(n, 0, o.crans.length - 1);
    b.style.setProperty('--angle', -135 + 270 * i / (o.crans.length - 1) + 'deg');
    $('span', b).textContent = o.texte(o.crans[i]);
    b.setAttribute('aria-valuenow', i); b.setAttribute('aria-valuetext', o.texte(o.crans[i]));
    if (!dedans) { o.change(o.crans[i], i); garder(); }
  };
  b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); prise = { y: e.clientY, i }; bouge = false; });
  b.addEventListener('pointermove', (e) => { if (!prise) return; const d = Math.round((prise.y - e.clientY) / (o.crans.length > 8 ? 7 : 15)); if (d) bouge = true; if (prise.i + d !== i) poser(prise.i + d); });
  ['pointerup', 'pointercancel'].forEach((ev) => b.addEventListener(ev, () => { prise = null; }));
  b.addEventListener('click', () => { if (!bouge) poser(i >= o.crans.length - 1 ? 0 : i + 1); bouge = false; });
  b.addEventListener('wheel', (e) => { e.preventDefault(); poser(i - Math.sign(e.deltaY)); }, { passive: false });
  b.addEventListener('keydown', (e) => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); poser(i + d); } });
  poser(i, true);
  return poser;
}
function presser(b, oui) { if (b.getAttribute('aria-pressed') !== String(oui)) b.setAttribute('aria-pressed', String(oui)); }

/* ---------- Ce qui est gardé d'une fois sur l'autre ---------- */
let gardeT = 0;
function garder() {
  if (!allumee) return;
  clearTimeout(gardeT);
  gardeT = setTimeout(() => {
    STOCK.ecrire('divers', 'regie', {
      titre: $('#titre').value, tirettes: m.tirettes, fondu: m.fondu, fond: m.baisse.fond, baisse: m.baisse.actif, ecoute: m.ecoute,
      timbres: m.micros.map((x) => x.timbre), appareils: m.micros.map((x) => x.appareil), casque: m.casque,
      liste: liste.map(({ uid: u, type, titre, artiste, duree, source, ref }) => ({ uid: u, type, titre, artiste, duree, source, ref }))
    }).catch(() => {});
  }, 400);
}
async function restaurer() {
  let r = null;
  try { r = await STOCK.lire('divers', 'regie'); } catch { dire('Navigation privée : rien ne sera gardé sur cet appareil.', 'alerte', 12000); }
  reglages = r || {};
  Object.assign(m.tirettes, reglages.tirettes || {});
  m.tirettes.mic1 = m.tirettes.mic1 || 0.75; m.tirettes.mic2 = m.tirettes.mic2 || 0.75; m.tirettes.sortie = m.tirettes.sortie || 0.75;
  if (reglages.fondu != null) m.fondu = reglages.fondu;
  m.reglerBaisse({ fond: reglages.fond || -14, actif: reglages.baisse !== false });
  m.reglerEcoute(reglages.ecoute != null ? reglages.ecoute : 0.8);
  for (const x of m.micros) { x.appareil = (reglages.appareils || [])[x.n - 1] || ''; await m.reglerMicro(x.n, { timbre: (reglages.timbres || [])[x.n - 1] || 0 }); }
  if (reglages.casque) await m.reglerCasque(true);
  $('#titre').value = reglages.titre || '';
  liste = (reglages.liste || []).map(habiller);
}

/* ---------- Les éléments du conducteur ----------
   source : radio (un son du catalogue), fichier (gardé sur l'appareil), fabrique (une cartouche), jingle (un des jingles du site), micro */
const wavs = new Map();
function habiller(it) {
  it.uid = it.uid || uid();
  it.passe = false;
  it.adresse = async () => {
    if (it.source === 'radio') return '/api/radio/son/' + it.ref;
    if (it.source === 'jingle') return '/' + it.ref;
    if (it.source === 'fichier') return STOCK.lire('fichiers', it.ref);
    if (it.source === 'fabrique') { if (!wavs.has(it.ref)) wavs.set(it.ref, wav(await fabriquer(it.ref, m.ctx.sampleRate))); return wavs.get(it.ref); }
    return null;
  };
  return it;
}
function wav(b) {
  const n = b.length, o = new DataView(new ArrayBuffer(44 + n * 4)), mot = (p, s) => { for (let i = 0; i < s.length; i++) o.setUint8(p + i, s.charCodeAt(i)); };
  mot(0, 'RIFF'); o.setUint32(4, 36 + n * 4, true); mot(8, 'WAVEfmt '); o.setUint32(16, 16, true); o.setUint16(20, 1, true); o.setUint16(22, 2, true);
  o.setUint32(24, b.sampleRate, true); o.setUint32(28, b.sampleRate * 4, true); o.setUint16(32, 4, true); o.setUint16(34, 16, true); mot(36, 'data'); o.setUint32(40, n * 4, true);
  const g = b.getChannelData(0), d = b.getChannelData(1);
  for (let i = 0; i < n; i++) { o.setInt16(44 + i * 4, borne(g[i], -1, 1) * 32767, true); o.setInt16(46 + i * 4, borne(d[i], -1, 1) * 32767, true); }
  return new Blob([o], { type: 'audio/wav' });
}
function changerListe(nouvelle) { liste = nouvelle; m.poserListe(liste); dessinerListe(); garder(); etudier(); }
function ajouter(o, silencieux) {
  const it = habiller(o);
  changerListe(liste.concat([it]));
  if (!silencieux) dire(`« ${it.titre} » est dans le conducteur.`, '', 3000);
  const corps = $('#condCorps');
  corps.scrollTop = corps.scrollHeight;
  return it;
}
function retirer(it) {
  if (m.platine.item === it && m.lecture) { if (liste[liste.indexOf(it) + 1]) m.suivant(); else m.basculer(); }
  changerListe(liste.filter((x) => x !== it));
  if (it.source === 'fichier') setTimeout(() => { if (!liste.some((x) => x.ref === it.ref)) STOCK.effacer('fichiers', it.ref).catch(() => {}); }, 15000);
}
function dureeFichier(f) {
  return new Promise((ok) => {
    const a = new Audio(), u = URL.createObjectURL(f), fin = (d) => { URL.revokeObjectURL(u); a.removeAttribute('src'); ok(isFinite(d) ? d : 0); };
    a.preload = 'metadata'; a.onloadedmetadata = () => fin(a.duration); a.onerror = () => fin(0); setTimeout(() => fin(0), 8000); a.src = u;
  });
}
function nomPropre(n) { const t = n.replace(/\.[^.]+$/, '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim(), p = t.split(' - '); return p.length === 2 ? { titre: p[1].trim(), artiste: p[0].trim() } : { titre: t, artiste: '' }; }
async function ajouterFichiers(fichiers, type = 'son') {
  let refuses = 0;
  for (const f of fichiers) {
    if (!/^audio\//.test(f.type) && !/\.(mp3|m4a|wav|aac|ogg|opus|flac|aiff?)$/i.test(f.name)) { refuses++; continue; }
    const duree = await dureeFichier(f);
    if (!duree) { refuses++; continue; }
    const ref = uid() + uid();
    try { await STOCK.ecrire('fichiers', ref, f); } catch { dire('Plus de place sur cet appareil pour ce fichier.', 'alerte', 9000); return; }
    ajouter({ type, source: 'fichier', ref, duree, ...nomPropre(f.name) });
  }
  if (refuses) dire(refuses > 1 ? refuses + ' fichiers ne se lisent pas ici.' : 'Ce fichier ne se lit pas ici.', 'alerte', 8000);
}

// chaque son est étudié une fois, l'un après l'autre, et le résultat est gardé
let etude = false;
async function etudier() {
  if (etude || !allumee) return;
  etude = true;
  for (;;) {
    const courant = m.platine && m.platine.item;
    const it = [courant, ...liste.slice(Math.max(0, m.rang)), ...liste].find((x) => x && x.type === 'son' && !x.a && !x.muet);
    if (!it) break;
    const k = it.source + ':' + it.ref;
    try {
      let a = await STOCK.lire('analyses', k).catch(() => null);
      if (!a) {
        if (it.duree > 1500) throw new Error('trop long'); // un mix d'une demi-heure : pas la peine d'occuper la mémoire
        a = await analyser(await it.adresse());
        STOCK.ecrire('analyses', k, a).catch(() => {});
      }
      liste.forEach((x) => { if (x.source === it.source && x.ref === it.ref) { x.a = a; if (!x.duree) x.duree = a.duree; } });
      it.a = a;
      m.analyser(it);
      if (it === (m.platine && m.platine.item)) majEcran();
      majHeures();
    } catch { it.muet = true; }
    await new Promise((r) => setTimeout(r, 60));
  }
  etude = false;
}

/* ---------- Le conducteur ---------- */
let arme = null;
function dessinerListe() {
  const ol = $('#liste');
  if (ol.classList.contains('en-rangement')) return;
  ol.textContent = '';
  liste.forEach((it, i) => {
    const li = el('li', it.type), p = el('button', 'poignee'), q = el(it.type === 'micro' ? 'div' : 'button', 'quoi'), g = el('span', 'gestes');
    li.dataset.uid = it.uid;
    p.type = 'button'; p.append(el('i')); p.setAttribute('aria-label', `Déplacer « ${it.titre} » : flèches haut et bas`);
    if (it.type === 'micro') {
      const b = el('b', '', it.titre), s = el('small', '', 'la musique s\'arrête et t\'attend');
      b.contentEditable = 'plaintext-only' in document.documentElement.style ? 'plaintext-only' : 'true'; b.spellcheck = false; b.title = 'Écris ce que tu veux dire ici';
      b.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); b.blur(); } });
      b.addEventListener('blur', () => { it.titre = b.textContent.trim().slice(0, 80) || 'Micro ouvert'; b.textContent = it.titre; garder(); });
      q.append(b, s);
    } else {
      q.type = 'button';
      const infos = [it.type === 'vocal' ? 'vocal' : it.type === 'jingle' ? 'jingle' : it.artiste].filter(Boolean).join(', ');
      q.append(el('b', '', it.titre), el('small', '', infos || 'ton fichier'));
      q.title = 'Lancer maintenant';
      q.addEventListener('click', () => choisir(it));
      const ec = el('button'), signe = el('span', 'signe lire');
      ec.type = 'button'; ec.append(signe); ec.setAttribute('aria-pressed', 'false');
      ec.title = it.type === 'vocal' ? 'Lancer par-dessus la musique, qui baisse toute seule' : 'Écouter dans ton casque, sans que ça passe à l\'antenne';
      ec.setAttribute('aria-label', ec.title);
      ec.addEventListener('click', () => (it.type === 'vocal' ? m.vocal(it) : m.avant(it)));
      ec.className = 'essai';
      g.append(ec);
    }
    const x = el('button');
    x.type = 'button'; x.append(el('span', 'croix')); x.title = 'Enlever du conducteur'; x.setAttribute('aria-label', `Enlever « ${it.titre} »`);
    x.addEventListener('click', () => retirer(it));
    g.append(x);
    li.append(p, el('span', 'heure'), q, el('span', 'dure', it.type === 'micro' ? '' : mmss(it.duree)), g);
    ol.append(li);
  });
  $('#condVide').hidden = liste.length > 0;
  majListe();
}
function choisir(it) {
  const i = liste.indexOf(it), enjeu = (m.prise && !m.prise.pause) || m.direct;
  // à l'antenne ou en enregistrant, un appui de travers ne doit pas casser l'émission
  if (enjeu && m.lecture && arme !== it) { arme = it; dire(`Encore un appui pour passer tout de suite à « ${it.titre} ».`, 'alerte', 2600); setTimeout(() => { if (arme === it) arme = null; }, 2600); return; }
  arme = null;
  m.lancer(i);
}
function majListe() {
  $$('#liste > li').forEach((li, i) => {
    const it = liste[i];
    if (!it) return;
    li.classList.toggle('la', i === m.rang);
    li.classList.toggle('passe', !!it.passe);
    const e = $('.essai', li);
    if (e) presser(e, (m.lecteurAvant.item === it && !m.lecteurAvant.audio.paused) || (m.lecteurVocal.item === it && !m.lecteurVocal.audio.paused));
    if (i !== m.rang) li.style.removeProperty('--f');
  });
  presser($('#lire'), m.lecture);
  $('#suivant').disabled = !liste[m.rang + 1];
  majHeures();
}
// l'heure de passage prévue de chaque élément, et la fin de l'émission
function majHeures() {
  const lis = $$('#liste > li');
  let t = Date.now() + (m.enCours && m.platine.item === m.enCours ? m.reste() * 1000 : 0), total = 0, micros = 0;
  liste.forEach((it, i) => {
    const h = lis[i] && $('.heure', lis[i]), d = it.type === 'micro' ? 0 : Math.max(0, (it.a ? it.a.fin - it.a.debut : it.duree) - (liste[i + 1] && liste[i + 1].type === 'son' && it.type === 'son' ? m.fondu : 0));
    total += d;
    if (it.type === 'micro') micros++;
    if (h) h.textContent = i > m.rang ? fCourt.format(t) : '';
    if (i > m.rang) t += d * 1000;
  });
  $('#condBilan').textContent = !liste.length ? '' : m.rang >= liste.length ? `${mmss(total)} de sons, tout est passé.` : `${mmss(total)} de sons${micros ? ' et ta voix' : ''}, fin vers ${fCourt.format(t)}.`;
}
m.addEventListener('conducteur', () => { majListe(); majEcran(); etudier(); });
m.addEventListener('avant', majListe);
m.addEventListener('vocal', majListe);
m.addEventListener('a-toi', (e) => dire('À toi : ' + e.detail.titre + '. Relance quand tu as fini.', 'bon', 15000));
m.addEventListener('fini', () => dire('Fin du conducteur.', '', 8000));

/* ---------- L'écran ---------- */
function majEcran() {
  const it = (m.lecture || (m.platine.item && m.enCours !== null && m.enCours.type !== 'micro')) ? m.platine.item : null, c = m.enCours, s = liste[m.rang + 1];
  $('#ecTitre').textContent = it ? it.titre : c && c.type === 'micro' ? 'À toi' : 'Rien dans la platine';
  $('#ecSous').textContent = it ? it.artiste || (it.type === 'vocal' ? 'vocal' : it.type === 'jingle' ? 'jingle' : 'ton fichier') : c && c.type === 'micro' ? c.titre : liste.length ? 'Lance la lecture quand tu es prêt.' : 'Remplis le conducteur, puis lance.';
  $('#ecSuite').textContent = s ? 'ensuite : ' + s.titre : it ? 'ensuite : rien' : '';
  $('#ecInfos').textContent = it ? [it.a && it.a.bpm ? it.a.bpm.toFixed(1).replace('.', ',') + ' bpm' : '', it.a ? (Math.round(20 * Math.log10(it.a.gain)) ? 'niveau ' + (it.a.gain > 1 ? '+' : '') + Math.round(20 * Math.log10(it.a.gain)) + ' dB' : '') : it.type === 'son' && !it.muet ? 'écoute en cours' : ''].filter(Boolean).join(', ') : '';
}

/* ---------- Cartouches ---------- */
const casiers = [], tampons = new Map();
let changement = false, casierOuvert = -1;
async function garnir(i, c) {
  casiers[i] = c;
  const b = $$('#cartouches > button')[i];
  $('b', b).textContent = c.nom; $('small', b).textContent = c.mot || '';
  try {
    let t;
    if (c.type === 'fabrique') t = await fabriquer(c.ref, m.ctx.sampleRate);
    else t = await m.ctx.decodeAudioData(await (c.type === 'fichier' ? c.blob.arrayBuffer() : (await fetch('/' + c.ref)).arrayBuffer()));
    if (casiers[i] === c) tampons.set(i, t);
  } catch { tampons.delete(i); $('small', b).textContent = 'illisible'; }
}
function lancerCartouche(i) {
  const t = tampons.get(i), c = casiers[i];
  if (!t) return;
  if (!c.tenu && m.couperCartouche(i)) return; // un second appui la coupe
  m.jouerCartouche(i, t, c.tenu);
}
function lacherCartouche(i) { if (casiers[i] && casiers[i].tenu) m.couperCartouche(i, 0.02); }
function monterCartouches() {
  const boite = $('#cartouches');
  for (let i = 0; i < 8; i++) {
    const b = el('button', 'cartouche'), d = el('span');
    b.type = 'button'; d.append(el('b'), el('small')); b.append(el('span', 'num', i + 1), d);
    b.addEventListener('pointerdown', (e) => { if (e.button) return; if (changement) return; b.setPointerCapture(e.pointerId); lancerCartouche(i); });
    ['pointerup', 'pointercancel'].forEach((ev) => b.addEventListener(ev, () => lacherCartouche(i)));
    b.addEventListener('click', (e) => { if (changement) ouvrirCartouche(i); else if (e.detail === 0) { lancerCartouche(i); setTimeout(() => lacherCartouche(i), 400); } });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    boite.append(b);
  }
  FABRIQUES.forEach(async (f, i) => { const s = await STOCK.lire('cartouches', i).catch(() => null); garnir(i, s || { type: 'fabrique', ref: f.cle, nom: f.nom, mot: f.mot, tenu: f.tenu }); });
}
m.addEventListener('cartouche', (e) => { const b = $$('#cartouches > button')[e.detail]; if (b) b.classList.toggle('joue', m.cartouches.has(e.detail)); });
$('#changer').addEventListener('click', () => modeChanger(!changement));
function modeChanger(oui) { changement = oui; presser($('#changer'), oui); $('#changer').textContent = oui ? 'laquelle ? (annuler)' : 'changer une cartouche'; $('#cartouches').classList.toggle('a-changer', oui); }
let jingles = null;
async function lireJingles() {
  if (!jingles) jingles = await fetch('/radio/programme.json').then((r) => r.json()).then((d) => (d.jingles || []).map((j, i) => ({ ref: j.fichier, titre: 'Jingle DBV ' + (i + 1), duree: j.duree }))).catch(() => []);
  return jingles;
}
async function ouvrirCartouche(i) {
  casierOuvert = i;
  modeChanger(false);
  $('#dCartoucheT').textContent = 'Cartouche ' + (i + 1);
  $('#cartNom').value = casiers[i].nom;
  const ul = $('#cartRayon');
  ul.textContent = '';
  const poser = (c) => { garnir(i, c); STOCK.ecrire('cartouches', i, c).catch(() => {}); $('#cartNom').value = c.nom; dire(`Cartouche ${i + 1} : ${c.nom}.`, '', 3000); $('#dCartouche').close(); };
  const ligne = (nom, mot, c) => { const li = el('li'), d = el('div'), b = el('button', '', 'mettre'); b.type = 'button'; d.append(el('b', '', nom), el('small', '', mot)); b.addEventListener('click', () => poser(c)); li.append(d, el('span'), b); ul.append(li); };
  FABRIQUES.forEach((f) => ligne(f.nom, f.mot, { type: 'fabrique', ref: f.cle, nom: f.nom, mot: f.mot, tenu: f.tenu }));
  ouvrir('#dCartouche');
  (await lireJingles()).forEach((j) => ligne(j.titre, 'jingle de la radio, ' + mmss(j.duree), { type: 'jingle', ref: j.ref, nom: j.titre.replace('Jingle ', ''), mot: 'jingle de la radio' }));
}
$('#cartNom').addEventListener('change', () => { const c = { ...casiers[casierOuvert], nom: $('#cartNom').value.trim() || casiers[casierOuvert].nom }; garnir(casierOuvert, c); STOCK.ecrire('cartouches', casierOuvert, c).catch(() => {}); });
$('#cartFichier').addEventListener('change', async function () {
  const f = this.files[0], i = casierOuvert;
  this.value = '';
  if (!f) return;
  if (f.size > 25 * 1048576) { dire('Trop lourd pour une cartouche : 25 Mo au plus.', 'alerte'); return; }
  const c = { type: 'fichier', blob: f, nom: nomPropre(f.name).titre.slice(0, 16), mot: 'ton son' };
  await garnir(i, c);
  if (tampons.has(i)) { STOCK.ecrire('cartouches', i, c).catch(() => {}); $('#dCartouche').close(); dire(`Cartouche ${i + 1} : ${c.nom}.`, '', 3000); } else dire('Ce fichier ne se lit pas ici.', 'alerte');
});

/* ---------- Micros ---------- */
const appuis = {};
function appuiMicro(n) { const x = m.micros[n - 1]; appuis[n] = { t: performance.now(), ouvre: !x.ouvert }; m.ouvrirMicro(n, !x.ouvert); }
function relacheMicro(n) { const a = appuis[n]; appuis[n] = null; if (a && a.ouvre && performance.now() - a.t > 380) m.ouvrirMicro(n, false); }
$$('[data-micro]').forEach((b) => {
  const n = +b.dataset.micro;
  b.addEventListener('pointerdown', (e) => { if (e.button) return; b.setPointerCapture(e.pointerId); appuiMicro(n); });
  ['pointerup', 'pointercancel'].forEach((ev) => b.addEventListener(ev, () => relacheMicro(n)));
  b.addEventListener('click', (e) => { if (e.detail === 0) m.ouvrirMicro(n, !m.micros[n - 1].ouvert); });
  b.addEventListener('contextmenu', (e) => e.preventDefault());
});
m.addEventListener('demande', () => dire('Le navigateur demande l\'autorisation du micro : accepte dans la fenêtre qui s\'est ouverte.', 'alerte', 15000));
let conseil = false;
m.addEventListener('micro', (e) => {
  const x = e.detail;
  $$(`[data-micro="${x.n}"]`).forEach((b) => presser(b, x.ouvert));
  $('[data-volet="tranches"]').classList.toggle('vif', m.micros.some((y) => y.ouvert));
  if (x.ouvert && !m.casque && !conseil) { conseil = true; dire('Micro ouvert. Au casque, le son est bien meilleur : règle-le dans « Micros et casque ».', '', 9000); }
});
async function remplirAppareils() {
  const l = await m.appareils(), nommes = l.some((d) => d.label);
  $$('[data-appareil]').forEach((s) => {
    const n = +s.dataset.appareil;
    s.textContent = '';
    s.append(new Option('celui du système', ''));
    l.forEach((d, i) => s.append(new Option(d.label || 'micro ' + (i + 1), d.deviceId)));
    s.value = m.micros[n - 1].appareil;
    if (s.selectedIndex < 0) s.value = '';
  });
  $('#aideMicros').textContent = nommes || !l.length ? (l.length > 1 ? 'Pour deux voix, choisis deux appareils différents.' : 'Un seul micro ici. Pour un invité, branche un deuxième micro, ou enregistre son vocal.') : 'Ouvre un micro une fois : les noms des appareils apparaîtront ici.';
}
$$('[data-appareil]').forEach((s) => s.addEventListener('change', () => { m.reglerMicro(+s.dataset.appareil, { appareil: s.value }); garder(); }));
m.addEventListener('appareils', () => { if ($('#dReglages').open) remplirAppareils(); });
$$('[name="casque"]').forEach((r) => r.addEventListener('change', async () => { await m.reglerCasque(r.value === 'oui'); $('#retour').checked = false; $('#caseRetour').hidden = !m.casque; garder(); }));
$('#retour').addEventListener('change', function () { m.reglerRetour(this.checked); });
$('#reglages').addEventListener('click', () => { $(`[name="casque"][value="${m.casque ? 'oui' : 'non'}"]`).checked = true; $('#caseRetour').hidden = !m.casque; ouvrir('#dReglages'); remplirAppareils(); });

/* ---------- Tiroirs ---------- */
function ouvrir(sel) { const d = $(sel); if (!d.open) d.showModal(); }
$$('dialog').forEach((d) => { d.addEventListener('click', (e) => { if (e.target === d || (e.target.closest && e.target.closest('[data-fermer]'))) d.close(); }); });

// les sons déjà sur la radio
let rayon = null;
async function ouvrirRadio() {
  ouvrir('#dRadio');
  $('#chercher').value = '';
  if (!rayon) {
    $('#rayon').textContent = '';
    try {
      const d = await fetch('/api/radio/sons', { cache: 'no-store' }).then((r) => { if (!r.ok) throw new Error(); return r.json(); });
      rayon = d.sons.slice().reverse().map((s) => ({ type: 'son', source: 'radio', ref: s.id, titre: s.titre, artiste: s.artiste, duree: s.duree }))
        .concat(FABRIQUES.filter((f) => !f.tenu).map((f) => ({ type: 'jingle', source: 'fabrique', ref: f.cle, titre: f.nom, artiste: 'cartouche', duree: { generique: 8.2, sirene: 3.6, impact: 3.6, rembobine: 1.7, parasites: 2.8, tampon: 1.1, coupure: 2.2 }[f.cle] })))
        .concat((await lireJingles()).map((j) => ({ type: 'jingle', source: 'jingle', ref: j.ref, titre: j.titre, artiste: 'jingle de la radio', duree: j.duree })));
    } catch { rayon = null; $('#rayon').append(el('li', '', 'La radio ne répond pas. Vérifie le réseau.')); return; }
  }
  montrerRayon();
}
function montrerRayon() {
  const ul = $('#rayon'), q = $('#chercher').value.trim().toLowerCase();
  ul.textContent = '';
  const l = rayon.filter((s) => !q || (s.titre + ' ' + s.artiste).toLowerCase().includes(q));
  l.forEach((s) => {
    const li = el('li'), d = el('div'), e = el('button', '', 'écouter'), b = el('button', '', 'ajouter');
    e.type = b.type = 'button';
    d.append(el('b', '', s.titre), el('small', '', [s.artiste, mmss(s.duree)].filter(Boolean).join(', ')));
    const essai = habiller({ ...s });
    e.addEventListener('click', async () => { await m.avant(essai); $$('#rayon button[aria-pressed]').forEach((x) => presser(x, false)); presser(e, m.lecteurAvant.item === essai && !m.lecteurAvant.audio.paused); });
    b.addEventListener('click', () => { ajouter({ ...s, uid: '' }); b.classList.add('mis'); b.textContent = 'ajouté'; setTimeout(() => { b.textContent = 'encore'; }, 1200); });
    li.append(d, e, b); ul.append(li);
  });
  if (!l.length) ul.append(el('li', '', q ? 'Rien à ce nom.' : 'La radio est vide.'));
}
$('#chercher').addEventListener('input', () => { if (rayon) montrerRayon(); });
$('#dRadio').addEventListener('close', () => { if (m.lecteurAvant.item && !m.lecteurAvant.audio.paused) m.lecteurAvant.audio.pause(); });
$$('[data-ajout]').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.ajout === 'radio') ouvrirRadio();
  else if (b.dataset.ajout === 'vocal') { $('#vocalTemps').textContent = '0:00'; ouvrir('#dVocal'); }
  else {
    ajouter({ type: 'micro', source: 'micro', titre: 'Micro ouvert', duree: 0 }, true);
    const n = $('#liste > li:last-child b'); // on écrit tout de suite de quoi on va parler
    n.focus(); getSelection().selectAllChildren(n);
  }
}));
$('#fichiers').addEventListener('change', function () { ajouterFichiers([...this.files]); this.value = ''; });
$('#vocalFichier').addEventListener('change', async function () { const f = [...this.files]; this.value = ''; await ajouterFichiers(f, 'vocal'); $('#dVocal').close(); });

// un vocal enregistré sur place
let vocal = null, traces = [];
async function finirVocal(garderLe) {
  const v = vocal;
  if (!v) return;
  vocal = null;
  presser($('#vocalRec'), false); $('#vocalRec span').textContent = 'Parler';
  const { blob, duree } = await v.finir();
  if (!garderLe || duree < 0.7) return;
  const ref = uid() + uid();
  try { await STOCK.ecrire('fichiers', ref, blob); } catch { dire('Plus de place sur cet appareil pour ce vocal.', 'alerte'); return; }
  ajouter({ type: 'vocal', source: 'fichier', ref, duree, titre: 'Vocal de ' + fCourt.format(Date.now()).replace(':', ' h '), artiste: '' });
  $('#dVocal').close();
}
$('#vocalRec').addEventListener('click', async () => {
  if (vocal) { finirVocal(true); return; }
  try { vocal = await m.commencerVocal(); traces = []; presser($('#vocalRec'), true); $('#vocalRec span').textContent = 'Garder'; }
  catch (e) { $('#dVocal').close(); dire(PANNES.micro({ n: 1, nom: e.name }), 'alerte', 12000); }
});
$('#dVocal').addEventListener('close', () => finirVocal(false));

/* ---------- La bande : enregistrer, garder, envoyer ---------- */
const LIMITE = 196 * 1048576; // la radio prend 200 Mo : un peu avant, on change de bobine sans s'arrêter
let changerBobine = false;
function titrePrise() { return $('#titre').value.trim() || 'Émission du ' + fJour.format(Date.now()); }
function rec() {
  if (m.prise) { if (!m.prise.fin) { m.finirPrise(titrePrise()); dire('La bande se range ...', '', 20000); } return; }
  m.enregistrer(titrePrise());
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  dire('La bande démarre ...', '', 12000);
}
m.addEventListener('prise-lancee', () => dire('Ça tourne.', 'alerte', 3000));
$('#rec').addEventListener('click', rec);
setInterval(() => { if (m.prise && !m.prise.fin && m.prise.taille > LIMITE) { changerBobine = true; m.finirPrise(titrePrise()); } }, 2000);
$('#recPause').addEventListener('click', () => m.pausePrise());
m.addEventListener('prise', () => {
  presser($('#rec'), !!m.prise); $('#recPause').disabled = !m.prise; presser($('#recPause'), !!(m.prise && m.prise.pause));
  majLampe();
});
m.addEventListener('prise-finie', (e) => {
  const p = e.detail;
  if (changerBobine) { changerBobine = false; m.enregistrer(titrePrise() + ', suite'); dire('Bobine pleine : la suite s\'enregistre sur une nouvelle.', 'bon', 10000); return; }
  if (p.duree < 2) { STOCK.effacerPrise(p.id); dire('Prise trop courte, je ne la garde pas.', ''); return; }
  dire(`Prise rangée : ${mmss(p.duree)}, ${mo(p.taille)}.`, 'bon', 9000);
  if (!m.direct) ouvrirEnvoi(p);
});
m.addEventListener('prise-secours', (e) => {
  const { meta: p, blob } = e.detail;
  enregistrerSous(blob, p.titre);
  dire(`Plus de place pour ranger la prise : la voilà en fichier, ${mmss(p.duree)}, ${mo(blob.size)}. Regarde tes téléchargements.`, 'alerte', 60000);
});
function majLampe() {
  const l = $('#lampe'), a = m.direct && m.direct.etat !== 'ouverture', p = m.prise && !m.prise.pause;
  l.className = 'lampe' + (a ? ' allumee' : p ? ' prise' : '');
  $('span', l).textContent = a ? 'À l\'antenne' : p ? 'On tourne' : 'Antenne';
  l.setAttribute('aria-label', a ? 'À l\'antenne, en direct' : p ? 'Enregistrement en cours' : 'Hors antenne');
  $('.magneto').classList.toggle('tourne', !!p);
  document.title = (a ? '(direct) ' : p ? '(rec) ' : '') + 'La régie | DBV Radio';
}
async function fichierPrise(p) { return new Blob(await STOCK.morceaux(p.id), { type: 'audio/mpeg' }); }
const telecharger = async (p) => enregistrerSous(await fichierPrise(p), p.titre);
function enregistrerSous(fichier, titre) {
  const a = el('a'), u = URL.createObjectURL(fichier);
  a.href = u; a.download = identifiant(titre).replace(/-[a-z0-9]{8}$/, '') + '.mp3';
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
}
async function ouvrirPrises() {
  ouvrir('#dPrises');
  const ul = $('#prises'), l = (await STOCK.tout('prises').catch(() => [])).filter((p) => p.finie).sort((a, b) => (a.debut < b.debut ? 1 : -1));
  ul.textContent = '';
  if (!l.length) ul.append(el('li', '', 'Aucune prise pour l\'instant. Appuie sur Rec.'));
  l.forEach((p) => {
    const li = el('li'), d = el('div'), g = el('span', 'actes'), geste = (t, f, c) => { const b = el('button', c, t); b.type = 'button'; b.addEventListener('click', () => f(b)); g.append(b); };
    d.append(el('b', '', p.titre), el('small', '', `${fJour.format(new Date(p.debut))} à ${fCourt.format(new Date(p.debut))}, ${mmss(p.duree)}, ${mo(p.taille)}${p.envoyee ? ', déjà sur la radio' : ''}`));
    geste(p.envoyee ? 'renvoyer sur la radio' : 'écouter et envoyer sur la radio', () => { $('#dPrises').close(); ouvrirEnvoi(p); }, 'fort');
    geste('télécharger le MP3', async (b) => { b.disabled = true; await telecharger(p); b.disabled = false; });
    geste('jeter', async () => { if (!confirm(`Jeter « ${p.titre} » (${mmss(p.duree)}) ?\n${p.envoyee ? 'Elle reste sur la radio.' : 'Elle n\'est pas sur la radio : elle sera perdue.'}`)) return; await STOCK.effacerPrise(p.id); ouvrirPrises(); }, 'jeter');
    li.append(d, g); ul.append(li);
  });
  const q = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate().catch(() => null) : null;
  if (q && q.quota) $('#prisesAide').textContent = `Elles sont rangées sur cet appareil, il reste de la place pour ${Math.max(0, Math.floor((q.quota - q.usage) / (192000 / 8) / 3600))} heures. Envoie sur la radio celles que tu gardes.`;
}
$('#bandes').addEventListener('click', ouvrirPrises); $('#bandesTel').addEventListener('click', ouvrirPrises);
// l'onglet a planté pendant une prise : ce qui était sur la bande est intact
async function recuperer() {
  // une régie déjà ouverte dans un autre onglet tourne peut-être : on ne touche pas à sa bande
  if (navigator.locks) {
    const seule = await new Promise((ok) => navigator.locks.request('dbv-regie', { ifAvailable: true }, (v) => { ok(!!v); return v ? new Promise(() => {}) : null; }).catch(() => ok(true)));
    if (!seule) { dire('La régie est déjà ouverte dans un autre onglet. Garde-en une seule.', 'alerte', 15000); return; }
  }
  const l = (await STOCK.tout('prises').catch(() => [])).filter((p) => !p.finie && !(m.prise && m.prise.id === p.id));
  for (const p of l) { if (p.duree < 3) { await STOCK.effacerPrise(p.id); continue; } p.finie = true; p.titre += ' (récupérée)'; await STOCK.ecrire('prises', p.id, p); dire(`Une prise interrompue a été sauvée : ${mmss(p.duree)}. Elle est dans tes prises.`, 'bon', 20000); }
}

/* ---------- Envoyer une prise sur la radio ---------- */
let envoi = null, envoiUrl = '', cover = null;
// l'heure de Paris, quel que soit le fuseau de l'appareil
function murParis(ms) { const o = {}; new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).forEach((p) => { o[p.type] = p.value; }); return Date.UTC(+o.year, +o.month - 1, +o.day, +o.hour, +o.minute, +o.second); }
function parisVersMs(j, h) { const [a, b, c] = j.split('-').map(Number), [x, y] = h.split(':').map(Number), v = Date.UTC(a, b - 1, c, x, y); if (!isFinite(v)) return NaN; const t = v - (murParis(v) - v); return t + (v - murParis(t)); }
async function ouvrirEnvoi(p) {
  envoi = { p, enCours: false };
  const f = await fichierPrise(p);
  envoi.f = f;
  if (envoiUrl) URL.revokeObjectURL(envoiUrl);
  $('#ecouter').src = envoiUrl = URL.createObjectURL(f);
  $('#eTitre').value = p.titre; $('#eDesc').value = '';
  cover = null; $('#eCoverLib').classList.remove('plein'); $('#eCoverLib').firstChild.textContent = 'ajouter une cover';
  $('[name="quand"][value="archives"]').checked = true; $('#envoiDate').hidden = true;
  const court = f.size <= 48 * 1048576;
  $('#quandSon input').disabled = !court; $('#quandSon span').lastChild.textContent = court ? 'elle tourne avec les sons, jour et nuit' : 'trop longue pour la rotation : 48 Mo au plus, environ 35 minutes';
  const d = new Date(murParis(Date.now()) + 3600000);
  $('#eJour').value = d.toISOString().slice(0, 10); $('#eHeure').value = deux(d.getUTCHours()) + ':00';
  $('#eJauge').hidden = true; $('#eEnvoyer').disabled = false; envoiDire('');
  ouvrir('#dEnvoi');
}
function envoiDire(t, c = '') { const n = $('#eEtat'); n.textContent = t; n.className = 'aide ' + c; }
$$('[name="quand"]').forEach((r) => r.addEventListener('change', () => { $('#envoiDate').hidden = r.value !== 'date'; }));
$('#eCover').addEventListener('change', async function () {
  const f = this.files[0]; this.value = '';
  if (!f) return;
  try { cover = await carre(f); $('#eCoverLib').classList.add('plein'); $('#eCoverLib').firstChild.textContent = 'cover prête'; } catch { envoiDire('Image illisible, essaie un JPG.', 'erreur'); }
});
$('#dEnvoi').addEventListener('close', () => { $('#ecouter').pause(); });
$('#dEnvoi').addEventListener('cancel', (e) => { if (envoi && envoi.enCours) e.preventDefault(); });
$('#envoi').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (envoi.enCours) return;
  const quand = $('[name="quand"]:checked').value, titre = $('#eTitre').value.trim(), { p, f } = envoi;
  if (!cle) { envoiDire('Il manque le mot de passe du studio : recharge la page.', 'erreur'); return; }
  if (!titre) { envoiDire('Il manque le titre.', 'erreur'); $('#eTitre').focus(); return; }
  let debut;
  if (quand === 'archives') debut = Date.parse(p.debut);
  if (quand === 'date') { debut = parisVersMs($('#eJour').value, $('#eHeure').value); if (!isFinite(debut)) { envoiDire('Choisis le jour et l\'heure.', 'erreur'); return; } if (debut < Date.now()) { envoiDire('Cette date est passée. Choisis « Tout de suite », ou une date à venir.', 'erreur'); return; } }
  envoi.enCours = true; $('#eEnvoyer').disabled = true; $('#eJauge').hidden = false;
  try {
    await envoyer(cle, { fichier: f, genre: quand === 'son' ? 'son' : 'emission', archive: quand === 'archives', debut: debut ? new Date(debut).toISOString() : undefined, titre, artiste: $('#eArtiste').value.trim(), description: $('#eDesc').value.trim(), duree: p.duree, cover },
      (t, part) => { envoiDire(t); $('#eJauge i').style.transform = `scaleX(${part.toFixed(3)})`; });
    p.envoyee = true; p.titre = titre;
    await STOCK.ecrire('prises', p.id, p).catch(() => {});
    rayon = null;
    envoiDire(quand === 'archives' ? `« ${titre} » est dans les archives de DBV Radio.` : quand === 'son' ? `« ${titre} » entre en rotation.` : `« ${titre} » passera le ${fJour.format(debut)} à ${fCourt.format(debut)}.`, 'ok');
    dire(`« ${titre} » est sur DBV Radio.`, 'bon', 12000);
  } catch (err) { envoiDire(err.message + '\nLa prise est toujours sur ton appareil, tu peux recommencer.', 'erreur'); $('#eEnvoyer').disabled = false; }
  envoi.enCours = false;
});

/* ---------- Le direct ---------- */
let capotT = 0;
function lever(oui) {
  clearTimeout(capotT);
  $('#garde').classList.toggle('leve', oui); $('#direct').tabIndex = oui ? 0 : -1;
  $('#capot').setAttribute('aria-label', oui ? 'Rabattre le capot' : 'Lever le capot du direct');
  if (oui) capotT = setTimeout(() => { if (!$('#dDirect').open) lever(false); }, 6000);
}
$('#capot').addEventListener('click', () => lever(!$('#garde').classList.contains('leve')));
$('#direct').addEventListener('click', async () => {
  if (m.direct) { m.rendreAntenne(); lever(false); return; }
  if (!cle) { dire('Il manque le mot de passe du studio : recharge la page.', 'alerte'); return; }
  $('#dTitre').value = titrePrise(); $('#dAlerte').textContent = '';
  ouvrir('#dDirect');
  try {
    const d = await fetch('/api/radio/sons', { cache: 'no-store' }).then((r) => r.json()), t = Date.now();
    const e = (d.emissions || []).find((x) => { const a = Date.parse(x.debut); return a + x.duree * 1000 > t && a < t + 3 * 3600000; });
    if (e) $('#dAlerte').textContent = `Attention : « ${e.titre} » est programmée ${Date.parse(e.debut) < t ? 'en ce moment' : 'à ' + fCourt.format(new Date(e.debut))}. Tant que tu es en direct, c'est toi qu'on entend.`;
  } catch {}
});
$('#dDirect').addEventListener('close', () => { if (!m.direct) lever(false); });
$('#fDirect').addEventListener('submit', (e) => {
  e.preventDefault();
  if ($('#dRec').checked && !m.prise) m.enregistrer(titrePrise());
  m.passerAntenne({ cle, titre: $('#dTitre').value.trim(), artiste: $('#dArtiste').value.trim(), description: '' });
  $('#dDirect').close();
});
let etatVu = '';
m.addEventListener('direct', () => {
  const d = m.direct, on = !!d, change = (d ? d.etat : '') !== etatVu; // l'évènement revient à chaque tranche partie
  etatVu = d ? d.etat : '';
  presser($('#direct'), on && d.etat !== 'fermeture');
  $('[data-volet="antenne"]').classList.toggle('vif', on);
  if (change && (!on || d.etat === 'antenne')) lever(false);
  majLampe(); majAntenne();
});
function majAntenne() {
  const d = m.direct, p = $('#antEtat');
  if (!d) { p.textContent = 'Lève le capot pour passer en direct sur DBV Radio.'; return; }
  p.textContent = '';
  if (d.etat === 'ouverture') p.append(el('b', '', 'On y va'), 'ouverture de l\'antenne ...');
  else if (d.etat === 'fermeture') p.append(el('b', '', 'Fin du direct'), 'les derniers mots partent ...');
  else p.append(el('b', '', mmss((Date.now() - d.debut) / 1000)), d.enPanne ? `Le réseau ne suit pas : ${d.attente} tranche${d.attente > 1 ? 's' : ''} en attente, elles partiront dès que ça revient.` : d.envoyees < 3 ? 'le son arrive chez les auditeurs ...' : 'On t\'entend sur le site. Pour rendre l\'antenne, lève le capot et bascule.');
}
m.addEventListener('direct-refuse', (e) => {
  if (e.detail.occupe && confirm(e.detail.message + '\nPrendre l\'antenne à sa place ?')) { m.passerAntenne({ cle, titre: $('#dTitre').value.trim(), artiste: $('#dArtiste').value.trim(), description: '', forcer: true }); return; }
  dire('Pas de direct : ' + e.detail.message, 'alerte', 15000);
});
m.addEventListener('direct-perdu', (e) => dire('Direct coupé : ' + e.detail.message, 'alerte', 30000));
m.addEventListener('direct-fini', () => dire('Antenne rendue. La radio reprend sa programmation.' + (m.prise ? ' La bande tourne encore.' : ''), 'bon', 12000));

/* ---------- Clavier ---------- */
const SAISIE = 'input:not([type="radio"]):not([type="checkbox"]), textarea, select, [contenteditable]';
document.addEventListener('keydown', (e) => {
  if (!allumee || $('#console').hidden || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]') || (e.target.closest && e.target.closest(SAISIE))) return;
  const chiffre = /^(?:Digit|Numpad)([1-8])$/.exec(e.code);
  if (e.repeat) { if (chiffre || e.code === 'Space') e.preventDefault(); return; }
  if (chiffre) { e.preventDefault(); lancerCartouche(+chiffre[1] - 1); return; }
  const k = e.key.toLowerCase();
  if (e.code === 'Space') { if (e.target.matches && e.target.matches('button:focus-visible')) return; e.preventDefault(); m.basculer(); }
  else if (k === 's') m.suivant();
  else if (k === 'm') appuiMicro(1);
  else if (k === 'n') appuiMicro(2);
  else if (k === 'r') rec();
  else if (k === 'escape') { if (changement) modeChanger(false); m.couperToutes(); }
  else if (k === '?') ouvrir('#dClavier');
});
document.addEventListener('keyup', (e) => {
  const chiffre = /^(?:Digit|Numpad)([1-8])$/.exec(e.code), k = e.key.toLowerCase();
  if (chiffre) lacherCartouche(+chiffre[1] - 1);
  if (k === 'm') relacheMicro(1);
  if (k === 'n') relacheMicro(2);
});
window.addEventListener('beforeunload', (e) => { if (m.prise || m.direct || (envoi && envoi.enCours)) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- Déposer des fichiers sur la console ---------- */
let survol = 0;
window.addEventListener('dragenter', (e) => { if (allumee && e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { survol++; $('#lacher').hidden = false; } });
window.addEventListener('dragleave', () => { if (survol && --survol === 0) $('#lacher').hidden = true; });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => { e.preventDefault(); survol = 0; $('#lacher').hidden = true; if (allumee && e.dataTransfer.files.length) ajouterFichiers([...e.dataTransfer.files]); });

/* ---------- Monter la console ---------- */
function monter() {
  const voies = Object.fromEntries($$('.tranche').map((t) => [t.dataset.voie, tirette(t)]));
  [1, 2].forEach((n) => rotatif($(`[data-timbre="${n}"]`), { crans: TIMBRES, i: m.micros[n - 1].timbre, texte: (t) => t, change: (_, i) => m.reglerMicro(n, { timbre: i }) }));
  const proche = (l, v) => l.reduce((a, x, i) => (Math.abs(x - v) < Math.abs(l[a] - v) ? i : a), 0);
  const fonds = [-6, -10, -14, -20, -30], fondus = [0, 1, 2, 3, 4, 6, 8, 10, 12], ecoutes = Array.from({ length: 21 }, (_, i) => i / 20);
  rotatif($('#fond'), { crans: fonds, i: proche(fonds, m.baisse.fond), texte: (v) => v + ' dB', change: (v) => m.reglerBaisse({ fond: v }) });
  rotatif($('#fondu'), { crans: fondus, i: proche(fondus, m.fondu), texte: (v) => (v ? 'fondu ' + v + ' s' : 'sans fondu'), change: (v) => { m.fondu = v; majHeures(); } });
  rotatif($('#ecoute'), { crans: ecoutes, i: proche(ecoutes, m.ecoute), texte: (v) => 'écoute ' + Math.round(v * 100), change: (v) => m.reglerEcoute(v) });
  presser($('#baisse'), m.baisse.actif);
  $('#baisse').addEventListener('click', () => { m.reglerBaisse({ actif: !m.baisse.actif }); presser($('#baisse'), m.baisse.actif); garder(); });
  $('#couper').addEventListener('click', () => m.couperToutes());
  $('#lire').addEventListener('click', () => { if (!liste.length) { dire('Le conducteur est vide : ajoute un son.', 'alerte'); return; } m.basculer(); });
  $('#suivant').addEventListener('click', () => m.suivant());
  $('#titre').addEventListener('input', garder);
  $('#titre').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
  $$('[data-volet]', $('#volets')).forEach((b) => b.addEventListener('click', () => { $('#console').dataset.volet = b.dataset.volet; $$('#volets button').forEach((x) => presser(x, x === b)); }));
  $('#console').dataset.volet = 'conducteur';
  window.GLISSER($('#liste'), { poignee: '.poignee', fini: (lis) => { changerListe(lis.map((li) => liste.find((x) => x.uid === li.dataset.uid))); } });
  monterCartouches();
  m.poserListe(liste);
  dessinerListe(); majEcran(); etudier(); recuperer();
  if (!m.encodeurMort) dire('Console prête.', 'bon', 5000);

  // l'onde : on attrape le morceau et on le fait glisser ; en bas, un appui y va directement
  const grande = $('#onde'), petite = $('#ensemble'), onde = new Onde(grande, petite), bobines = new Bobines($('#bobines')), aiguilles = new Aiguilles($('#vu'));
  let tire = null;
  grande.addEventListener('pointerdown', (e) => { if (!m.platine.item) return; grande.setPointerCapture(e.pointerId); tire = { x: e.clientX, p: m.position() }; });
  grande.addEventListener('pointermove', (e) => { if (tire) { tire.a = Math.max(0, tire.p - (e.clientX - tire.x) / grande.clientWidth * 15); } });
  grande.addEventListener('pointerup', () => { if (tire && tire.a != null) m.chercher(tire.a); tire = null; });
  grande.addEventListener('pointercancel', () => { tire = null; });
  grande.addEventListener('keydown', (e) => { const d = { ArrowLeft: -5, ArrowRight: 5 }[e.key]; if (d) { e.preventDefault(); m.chercher(m.position() + d); } });
  const aller = (e) => { const it = m.platine.item; if (it) { const b = petite.getBoundingClientRect(); m.chercher(borne((e.clientX - b.left) / b.width, 0, 1) * ((it.a && it.a.duree) || it.duree)); } };
  petite.addEventListener('pointerdown', (e) => { petite.setPointerCapture(e.pointerId); aller(e); });
  petite.addEventListener('pointermove', (e) => { if (e.buttons) aller(e); });

  const tenus = {}, vocalToile = $('#vocalOnde'), vg = vocalToile.getContext('2d');
  let avant = performance.now(), secondes = -1, dernierDessin = 0;
  function image(t) {
    requestAnimationFrame(image);
    const dt = Math.min(0.1, (t - avant) / 1000);
    if (t - dernierDessin < 15) return;
    dernierDessin = t; avant = t;
    const pl = m.platine, it = pl.item, pos = tire && tire.a != null ? tire.a : m.position(), reste = m.reste();
    // niveaux
    const g = m.niveau('gauche'), d = m.niveau('droite');
    aiguilles.dessiner(dt, [g, d], m.ctx.state === 'running');
    for (const v in voies) {
      const n = v === 'sortie' ? (g.crete > d.crete ? g : d) : m.niveau(v), c = n.crete > 1e-4 ? borne((20 * Math.log10(n.crete) + 48) / 48, 0, 1) : 0;
      tenus[v] = Math.max(c, (tenus[v] || 0) - dt * 1.1);
      voies[v].niv.style.setProperty('--n', tenus[v].toFixed(3));
    }
    // magnéto
    bobines.dessiner(dt, m.prise ? m.prise.duree : 0, !!m.prise && !m.prise.pause && !m.prise.fin);
    // écran
    const suit = liste[m.rang + 1], fin = it ? pl.audio.currentTime + reste : 0;
    onde.dessiner(m, it, pos, it && it.a && suit && m.enCours === it ? [fin - (suit.type === 'son' && it.type === 'son' ? m.fondu : 1), fin] : null);
    const li = $('#liste > li.la');
    if (li && it && m.enCours === it) li.style.setProperty('--f', borne(pos / (it.duree || 1), 0, 1).toFixed(4));
    m.cartouches.forEach((c, k) => { const b = $('#cartouches').children[k]; b.style.setProperty('--f', c.boucle ? 1 : borne(1 - (m.ctx.currentTime - c.debut) / c.duree, 0, 1).toFixed(3)); });
    $$('.cartouche:not(.joue)').forEach((b) => b.style.removeProperty('--f'));
    // chiffres, seulement quand ils changent
    const r = $('#ecReste'), rt = it ? mmss(Math.ceil(reste)) : '0:00';
    if (r.textContent !== rt) { r.textContent = rt; r.classList.toggle('court', !!it && m.lecture && reste < 15); if (it) { grande.setAttribute('aria-valuemax', Math.round(it.duree)); grande.setAttribute('aria-valuenow', Math.round(pos)); grande.setAttribute('aria-valuetext', mmss(pos)); } }
    const ct = m.prise ? m.prise.duree : 0, ctt = `${Math.floor(ct / 3600)}:${deux(ct % 3600 / 60)}:${deux(ct % 60)}`;
    if ($('#compteur').textContent !== ctt) $('#compteur').textContent = ctt;
    if (vocal) {
      $('#vocalTemps').textContent = mmss(vocal.duree());
      if (!traces.t || t - traces.t > 60) { traces.t = t; const an = m.micros[0]; if (!an.oeil) { an.oeil = m.ctx.createAnalyser(); an.oeil.fftSize = 1024; an.prete.connect(an.oeil); } an.oeil.getFloatTimeDomainData(m.tampon); traces.push(m.tampon.reduce((a, x) => Math.max(a, Math.abs(x)), 0)); if (traces.length > 140) traces.shift(); vg.clearRect(0, 0, 560, 96); vg.fillStyle = '#3dff6b'; traces.forEach((x, i) => { const h = Math.max(2, Math.min(92, x * 130)); vg.fillRect(i * 4, 48 - h / 2, 2, h); }); }
    }
    const s = Math.floor(Date.now() / 1000);
    if (s !== secondes) {
      secondes = s;
      const [h, mi, se] = fHeure.format(Date.now()).split(':');
      $('#horloge').firstChild.textContent = h + ':' + mi; $('#horloge small').textContent = se;
      if (s % 10 === 0) majHeures();
      if (m.direct) majAntenne();
      if (performance.now() > journalFin && $('#journal').textContent) { $('#journal').textContent = ''; $('#journal').className = ''; }
    }
  }
  requestAnimationFrame(image);
}
