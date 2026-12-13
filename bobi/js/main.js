/* BOBI : démarrage, écran titre, boucle de jeu, pause, carte, mort, arrestation, objets ramassés. */
import { initRendu, preparer, dessiner, ecran } from './rendu.js';
import { initEntree, E, souris, nomTouche, disposition } from './entree.js';
import { M, bus, maj, systemes, ajouterPerso, ajouterVehicule, entrer, sortir, bulle, lieux } from './monde.js';
import { LOOKS } from './persos.js';
import { props, TS } from './carte.js';
import { majJoueur, ctrl } from './joueur.js';
import { majPieton, majConduite, dire } from './ia.js';
import { majMenace, effacerMenace, MENACE } from './menace.js';
import { dessinerSol, dessinerEntites, dessinerHauts } from './decor.js';
import { initHud, majHud, notifier, annoncer, dessinerGrandeCarte, cliquerCarte, majGps } from './hud.js';
import { ETAT, charger, sauver, existe, nouvellePartie, payer, gagner } from './etat.js';
import { ARMES } from './armes.js';
import { MERCURE } from './textes.js';
import { H } from './util.js';
import * as audio from './audio.js';
import * as histoire from './histoire.js';
import { majVie, brancher as brancherVie } from './vie.js';
import { majEvenements, brancher as brancherEvenements } from './evenements.js';
import { majQuartier, brancher as brancherQuartier } from './quartier.js';
import { majLieux, brancher as brancherLieux } from './lieux.js';
import { majCourse, annulerCourse } from './courses.js';

const $ = (s) => document.getElementById(s);
const toile = $('ecran');
const couches = { sol: dessinerSol, entites: dessinerEntites, hauts: dessinerHauts };
export const JEU = { etat: 'titre', ecran: null };

/* ---------- Démarrage ---------- */
function demarrer() {
  if (matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches) { $('mobile').hidden = false; }
  initRendu(toile);
  preparer();
  initEntree(toile);
  initHud();
  systemes.joueur = majJoueur;
  systemes.ia = majPieton;
  systemes.conduite = majConduite;
  systemes.menace = majMenace;
  systemes.missions = (dt) => histoire.maj(dt);
  systemes.vie = (dt) => { majVie(dt); if (JEU.etat === 'jeu') { majEvenements(dt, !!histoire.R.mission); majQuartier(dt, !!histoire.R.mission); majLieux(dt, !!histoire.R.mission); majCourse(dt); } };
  brancherVie({ parler: histoire.dire });
  brancherEvenements({ parler: histoire.dire });
  // un mini-jeu (billard, arcade) recouvre l'écran : la ville s'arrête derrière
  brancherLieux({ parler: histoire.dire, differer: histoire.differer, ecranMini: (oui) => { if (oui) { JEU.ecran = 'mini'; M.pause = true; E.relacher(); } else if (JEU.ecran === 'mini') { JEU.ecran = null; M.pause = false; E.relacher(); } } });
  brancherQuartier({ parler: histoire.dire, compagnons: () => histoire.R.compagnons || {}, enScene: () => histoire.enDialogue(), differer: histoire.differer });
  histoire.init({ JEU, ouvrirEcran, fermerEcrans, retourTitre });
  // le joueur existe dès l'écran titre : la ville tourne derrière le titre
  creerJoueur(lieux.jeanJaures.x, lieux.jeanJaures.y + 40);
  M.joueur.invisible = true;
  ctrl.actif = false;
  M.camera.x = lieux.plumereau.x; M.camera.y = lieux.plumereau.y;
  ecranTitre();
  requestAnimationFrame(boucle);
}

export function creerJoueur(x, y) {
  if (M.joueur) M.persos = M.persos.filter((p) => p !== M.joueur);
  const j = ajouterPerso({ x, y, faction: 'joueur', type: 'mercure', look: LOOKS.mercure, pv: ETAT.pv || 100, pvMax: 100, nom: 'Mercure', vitesse: 60, arme: ETAT.arme || 'poing', garde: true });
  j.armes = ETAT.armes;
  j.blindage = ETAT.blindage || 0;
  M.joueur = j;
  return j;
}

// les objets cachés de la carte deviennent des choses à ramasser (sauf ceux déjà pris)
export function poserObjets() {
  M.objets = M.objets.filter((o) => o.type !== 'tampon' && o.type !== 'caisse');
  for (const p of props) {
    if (p.type === 'tampon' && !ETAT.tampons.includes(p.n)) M.objets.push({ type: 'tampon', n: p.n, x: p.x, y: p.y });
    if (p.type === 'caisse' && !ETAT.caisses.includes(p.x + ',' + p.y)) M.objets.push({ type: 'caisse', contenu: p.contenu, cle: p.x + ',' + p.y, x: p.x, y: p.y });
  }
}

/* ---------- Écran titre ---------- */
function menu(conteneur, items) {
  const n = $(conteneur);
  n.textContent = '';
  for (const [texte, action, inactif] of items) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = texte; b.disabled = !!inactif;
    b.addEventListener('click', () => { audio.son('menu'); action(); });
    n.appendChild(b);
  }
  const premier = n.querySelector('button:not([disabled])');
  if (premier) premier.classList.add('sel');
}
function ecranTitre() {
  JEU.etat = 'titre';
  fermerEcrans();
  $('hud').hidden = true;
  $('titre').hidden = false;
  menu('menuTitre', [
    ['Continuer', continuer, !existe()],
    ['Nouvelle partie', () => { if (existe() && !confirm('Une partie est sauvegardée. Tout recommencer ?')) return; nouvellePartie(); lancer(true); }],
    ['Commandes', () => ouvrirEcran('commandes')],
    ['Retour au site', () => { location.href = '/'; }]
  ]);
  $('clavierTitre').textContent = (disposition === 'azerty' ? 'clavier AZERTY' : 'clavier QWERTY') + ' détecté. ' + nomTouche('deplacer') + ' pour bouger, la souris pour viser.';
  M.meteoForcee = 'averse';
}
function continuer() { charger(); lancer(false); }
function lancer(neuve) {
  audio.init();
  $('titre').hidden = true;
  $('hud').hidden = false;
  JEU.etat = 'jeu';
  M.meteoForcee = null;
  M.persos = M.persos.filter((p) => p !== M.joueur && p.faction !== 'cac40');
  M.vehicules = [];
  M.objets = [];
  M.camera.vise = null;
  effacerMenace();
  M.heure = ETAT.heure || 23.25;
  poserObjets();
  if (neuve) histoire.nouvellePartie();
  else histoire.reprendre();
  M.joueur.invisible = false;
  ctrl.actif = true;
}
function retourTitre() {
  // une course en cours : la mise est rendue, on ne perd pas d'argent en quittant
  annulerCourse({ rembourser: true });
  sauverPartie();
  location.reload();
}
export function sauverPartie() {
  const j = M.joueur;
  if (!j || JEU.etat === 'titre') return;
  ETAT.heure = M.heure;
  ETAT.pv = Math.max(30, j.pv);
  ETAT.blindage = j.blindage || 0;
  ETAT.arme = j.arme;
  // pendant une mission, on garde la photo d'avant la mission : recharger ne fait ni perdre ni payer deux fois
  sauver(histoire.etatDeSauvegarde() || undefined);
}

/* ---------- Écrans par-dessus le jeu ---------- */
function ouvrirEcran(id) {
  fermerEcrans(true);
  JEU.ecran = id;
  $(id).hidden = false;
  M.pause = true;
  E.relacher();
  if (id === 'commandes') remplirCommandes();
  if (id === 'carte') dessinerGrandeCarte($('grandeCarte'));
  if (id === 'pause') menu('menuPause', [
    ['Reprendre', () => fermerEcrans()],
    ['Carte', () => ouvrirEcran('carte')],
    ['Commandes', () => ouvrirEcran('commandes')],
    ['Son : ' + (audio.etat.coupe ? 'coupé' : 'actif'), () => { audio.basculerSon(); ouvrirEcran('pause'); }],
    ['Sauvegarder et quitter', retourTitre]
  ]);
}
function fermerEcrans(garderPause) {
  for (const id of ['pause', 'commandes', 'carte', 'telephone']) $(id).hidden = true;
  JEU.ecran = null;
  if (!garderPause) { M.pause = false; E.relacher(); }
}
function remplirCommandes() {
  const az = disposition === 'azerty';
  const l = [
    [nomTouche('deplacer') + ' ou flèches', 'marcher, conduire'], ['souris', 'viser'], ['clic', 'tirer, frapper'], ['Maj', 'courir'], ['Espace', 'frein à main'],
    ['F', 'monter, descendre, voler une voiture'], ['E', 'parler, lire, agir'], ['R', 'recharger (à pied), changer de radio (en voiture)'],
    ['molette, X, 1 à 6', 'changer d\'arme'], ['H', 'klaxon'], ['C', 'dire au compagnon d\'attendre ou de suivre'], ['T', 'téléphone : missions, messages, achats'],
    ['Tab', 'carte (clic : poser un point de route, clic droit : l\'effacer)'], ['Espace, Entrée', 'passer une réplique ; pendant un appel, Entrée seulement'], ['Échap, P', 'pause']
  ];
  const dl = $('touches');
  dl.textContent = '';
  for (const [k, v] of l) { const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = v; dl.append(dt, dd); }
  void az;
  document.querySelector('#commandes [data-retour]').onclick = () => (JEU.etat === 'titre' ? (fermerEcrans(), ecranTitre()) : ouvrirEcran('pause'));
}
// clavier dans les menus : flèches, Entrée
function naviguerMenu() {
  const visibles = [...document.querySelectorAll('.menu, .choix, .tel-ecran')].filter((n) => n.offsetParent !== null);
  const n = visibles[visibles.length - 1];
  if (!n) return;
  const bs = [...n.querySelectorAll('button:not([disabled])')];
  if (!bs.length) return;
  let i = bs.findIndex((b) => b.classList.contains('sel'));
  const lu = (...c) => { const ok = c.some((k) => E.touche(k)); if (ok) E.consommer(...c); return ok; };
  if (lu('ArrowDown', 'KeyS')) i = (i + 1) % bs.length;
  else if (lu('ArrowUp', 'KeyW')) i = (i - 1 + bs.length) % bs.length;
  else if (lu('Enter', 'Space')) { (bs[i] || bs[0]).click(); return; }
  else return;
  bs.forEach((b) => b.classList.remove('sel'));
  (bs[i] || bs[0]).classList.add('sel');
  audio.son('menuBouge');
}

/* ---------- La boucle ---------- */
let dernier = performance.now(), acc = 0;
export function boucle(t) {
  requestAnimationFrame(boucle);
  const dt = Math.min(0.1, (t - dernier) / 1000);
  dernier = t;
  etape(dt);
}
// ce qui doit arriver dans un moment (en temps de jeu réel, pas en temps du navigateur : un onglet caché ne fausse rien)
const differes = [];
export function differer(sec, f) { differes.push({ t: sec, f }); }
function majDifferes(dt) {
  for (let i = 0; i < differes.length; i++) { const d = differes[i]; d.t -= dt; if (d.t <= 0) { differes.splice(i--, 1); d.f(); } }
}
export function etape(dt) {
  if (!M.pause) majDifferes(dt);
  // touches hors simulation
  if (JEU.etat === 'jeu') {
    if (E.vient('pause') && !histoire.enDialogue() && JEU.ecran !== 'finMission' && JEU.ecran !== 'generique') { if (JEU.ecran) fermerEcrans(); else ouvrirEcran('pause'); }
    if (E.vient('carte') && !histoire.enDialogue()) { if (JEU.ecran === 'carte') fermerEcrans(); else if (!JEU.ecran) ouvrirEcran('carte'); }
    if (E.vient('telephone') && !histoire.enDialogue() && !(M.joueur && M.joueur.tombe) && (!JEU.ecran || JEU.ecran === 'telephone')) histoire.telephone(JEU.ecran !== 'telephone');
  }
  if (JEU.ecran || JEU.etat === 'titre' || histoire.enDialogue()) naviguerMenu();
  if (JEU.etat === 'titre') survolTitre(dt);
  if (!M.pause) {
    acc += dt * (M.ralenti || 1);
    const pas = 1 / 60;
    let n = 0;
    while (acc >= pas && n < 4) { maj(pas); E.fin(); acc -= pas; n++; }
    if (n === 4) acc = 0;
  } else E.fin();
  dessiner(M, couches);
  if (JEU.etat !== 'titre') { majHud(dt); majGps(dt); }
  audio.maj(dt);
}
// l'écran titre : la caméra dérive au-dessus de Tours, sous l'averse
let cheminTitre = 0;
const VUES = ['plumereau', 'jeanJaures', 'gare', 'esplanade', 'cathedrale', 'halles'];
function survolTitre(dt) {
  cheminTitre += dt;
  const i = Math.floor(cheminTitre / 14) % VUES.length, l = lieux[VUES[i]];
  M.camera.vise = { x: l.x + Math.sin(cheminTitre * 0.2) * 60, y: l.y + Math.cos(cheminTitre * 0.17) * 40 };
  M.joueur.x = M.camera.x; M.joueur.y = M.camera.y;
}

$('grandeCarte').addEventListener('click', (e) => cliquerCarte($('grandeCarte'), e, false));
$('grandeCarte').addEventListener('contextmenu', (e) => { e.preventDefault(); cliquerCarte($('grandeCarte'), e, true); });

/* ---------- Ce qu'on ramasse ---------- */
bus.on('ramasse', (o) => {
  const j = M.joueur;
  audio.son('ramasse');
  if (o.type === 'argent') { gagner(o.valeur); notifier('+' + o.valeur + ' €', '', { duree: 1800 }); return; }
  if (o.type === 'arme') { donnerArme(o.arme, o.mun || 6); return; }
  if (o.type === 'tampon') {
    ETAT.tampons.push(o.n);
    const n = ETAT.tampons.length;
    notifier('Tampon Article 15 : ' + n + ' / 15', n === 15 ? 'Tous. Quelqu\'un, quelque part, vient de perdre un pari.' : 'Il y en a d\'autres. Cherche là où personne ne regarde.', { vert: true });
    bus.emit('tampon', { n });
    sauverPartie();
    return;
  }
  if (o.type === 'caisse') {
    ETAT.caisses.push(o.cle);
    const [quoi, arme] = o.contenu.split(':');
    if (quoi === 'munitions') { for (const k in ETAT.armes) if (ARMES[k].chargeur) ETAT.armes[k].reserve += ARMES[k].chargeur * 2; notifier('Munitions', 'De quoi tenir une réunion de plus.'); }
    if (quoi === 'soin') { j.pv = j.pvMax; notifier('Trousse de soins', 'Pansements, alcool, et un ticket de caisse de la pharmacie de garde.'); }
    if (quoi === 'blindage') { j.blindage = 100; notifier('Gilet pare-balles', 'Il a appartenu à quelqu\'un. Il n\'en a plus besoin.'); }
    if (quoi === 'arme') donnerArme(arme, ARMES[arme].chargeur * 3);
    sauverPartie();
    return;
  }
  bus.emit('objetMission', o);
});
export function donnerArme(arme, mun) {
  const a = ARMES[arme];
  const deja = ETAT.armes[arme];
  if (!deja) { ETAT.armes[arme] = { chargeur: Math.min(a.chargeur || 0, mun), reserve: Math.max(0, mun - (a.chargeur || 0)) }; notifier(a.nom, 'Nouvelle arme. ' + (arme === 'opa' ? 'Une seule roquette. Fais-la compter.' : 'Clic pour tirer, R pour recharger.')); M.joueur.arme = arme; }
  else { deja.reserve += mun; notifier(a.nom, '+' + mun + ' munitions', { duree: 1800 }); }
}

/* ---------- Mourir, se faire saisir ---------- */
bus.on('mort', ({ victime }) => {
  const j = M.joueur;
  if (victime !== j || j.tombe) return;
  j.tombe = true;
  ctrl.actif = false;
  M.ralenti = 0.35;
  audio.son('mort');
  ETAT.conscience.morts++;
  const enMission = histoire.gelerMission();
  differer(1.2, () => {
    if (M.joueur !== j || JEU.etat !== 'jeu') return;
    $('mTitre').textContent = 'Liquidé';
    $('mTexte').textContent = enMission
      ? MORT.mission[Math.floor(H() * MORT.mission.length)]
      : MORT.libre[Math.floor(H() * MORT.libre.length)];
    $('ecranMort').hidden = false;
    differer(2.6, () => {
      if (M.joueur !== j) return;
      $('ecranMort').hidden = true;
      histoire.revenir();
    });
  });
});
const MORT = {
  mission: [
    'On rembobine. Armes, argent, munitions : tout est comme avant. Toi aussi, à peu près.',
    'Le Marché ne croit pas aux fantômes. Il a tort. Retour au dernier point.',
    'Mort, mais pas encore rentable pour eux. On reprend où ça a dérapé.'
  ],
  libre: [
    'Tu te réveilles un peu plus tôt dans la nuit. Personne n\'a rien vu. Personne ne regarde jamais.',
    'La ville t\'a recraché. Elle ne digère pas les pauvres, elle les rumine.',
    'Retour en arrière. Ton portefeuille n\'a rien remarqué. Ton dos, si.'
  ]
};
bus.on('arrete', () => {
  const j = M.joueur;
  if (j.mort || j.tombe) return;
  j.tombe = true;
  ctrl.actif = false;
  audio.son('arrete');
  const enMission = histoire.gelerMission();
  const amende = enMission ? 0 : Math.max(200, Math.round(ETAT.argent * 0.15));
  $('mTitre').textContent = 'Saisi';
  $('mTexte').textContent = enMission
    ? 'Garde à vue, quarante minutes. L\'avocat de l\'Architecte a trouvé un vice de forme. On reprend au dernier point.'
    : 'Mise en examen pour trouble à l\'ordre financier. Amende : ' + amende + ' €. Le juge a rigolé. Tes armes, on te les rend : elles sont déclarées au nom d\'une société écran.';
  $('ecranMort').hidden = false;
  differer(3.2, () => {
    if (M.joueur !== j) return;
    $('ecranMort').hidden = true;
    if (enMission) { histoire.revenir(); return; }
    payer(amende);
    ETAT.conscience.arrestations++;
    renaitre(lieux.palais.x, lieux.palais.y);
  });
});
function renaitre(x, y) {
  const ancien = M.joueur;
  if (ancien.vehicule) sortir(ancien);
  M.persos = M.persos.filter((p) => p !== ancien && (p.mission || (p.faction !== 'cac40' && !p.mort)));
  M.vehicules = M.vehicules.filter((v) => v.garde || !v.mod.cac);
  effacerMenace();
  ETAT.pv = Math.max(60, ancien.pv);
  creerJoueur(x, y);
  M.camera.x = x; M.camera.y = y;
  M.ralenti = 1;
  ctrl.actif = true;
  sauverPartie();
}

// la nuit recommence : un jour de plus, le loyer, les intérêts de la dette
bus.on('nuitRecommence', () => {
  ETAT.jour++;
  if (ETAT.dette > 0) { const i = Math.ceil(ETAT.dette * 0.04); ETAT.dette += i; notifier('Banque du Sablier', 'Intérêts de la nuit : ' + i + ' €. Votre dette vous remercie de votre fidélité.', { de: 'Banque du Sablier' }); }
  if (ETAT.loyer > 0 && ETAT.jour % 3 === 0) { payer(ETAT.loyer); notifier('Loyer', ETAT.loyer + ' € prélevés. Le propriétaire ne répond pas au téléphone, mais il prélève.'); }
  annoncer('La nuit recommence', 'Il est 22 h. Il pleut toujours. Nuit ' + ETAT.jour + '.');
  sauverPartie();
});

// les répliques de Mercure, de temps en temps
bus.on('renverse', ({ v, p }) => { if (v.conducteur === M.joueur && p.faction === 'civil' && H() < 0.25) bulle(M.joueur, MERCURE.ecrase[Math.floor(H() * MERCURE.ecrase.length)]); });
bus.on('menaceMonte', ({ niveau }) => { if (niveau >= 3 && H() < 0.5) bulle(M.joueur, MERCURE.menace[Math.floor(H() * MERCURE.menace.length)]); });
bus.on('filature', () => notifier('Sous surveillance', 'Une berline noire te suit depuis trois rues. Pas de gyrophare. Elle n\'en a pas besoin.'));
bus.on('menaceZero', () => { if (JEU.etat === 'jeu' && H() < 0.6) bulle(M.joueur, MERCURE.perdu[Math.floor(H() * MERCURE.perdu.length)]); });

/* ---------- Pour les essais ---------- */
if (/[?&](dev|essai)\b/.test(location.search)) {
  window.BOBI = { get ETAT() { return ETAT; }, M, E, MENACE, JEU, etape, maj, lancer, histoire, audio, souris, ecran, ajouterVehicule, ajouterPerso, entrer, sortir, donnerArme, creerJoueur, lieux, ctrl };
}

demarrer();
