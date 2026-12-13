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
import { majCote, facteurAmende, palier as palierCote } from './cote.js';
import { majLieux, brancher as brancherLieux } from './lieux.js';
import { majCourse, annulerCourse } from './courses.js';
import { majProgression } from './progression.js';
import { majCommuniques, brancher as brancherCommuniques } from './communiques.js';
import { majCommentaires, brancher as brancherCommentaires } from './commentaires.js';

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
  // la vie de la ville : chaque système est isolé, une erreur dans l'un (une scène de rue, un commerce) ne doit
  // ni figer le jeu ni empêcher les autres de tourner ; elle est notée une fois dans la console
  const isoler = (nom, f) => { try { f(); } catch (err) { if (!isoler.vus.has(nom)) { isoler.vus.add(nom); console.error('BOBI : système « ' + nom + ' » en erreur', err); } } };
  isoler.vus = new Set();
  systemes.vie = (dt) => {
    const mis = !!histoire.R.mission;
    isoler('vie', () => majVie(dt));
    if (JEU.etat !== 'jeu') return;
    isoler('evenements', () => majEvenements(dt, mis));
    isoler('quartier', () => majQuartier(dt, mis));
    isoler('cote', () => majCote(dt, mis));
    M.enMission = !!mis;
    isoler('lieux', () => majLieux(dt, mis));
    isoler('courses', () => majCourse(dt));
    isoler('progression', () => majProgression(dt, mis));
    isoler('communiques', () => majCommuniques(dt, mis));
    isoler('commentaires', () => majCommentaires(dt, mis));
  };
  brancherVie({ parler: histoire.dire });
  brancherEvenements({ parler: histoire.dire });
  // un mini-jeu (billard, arcade) recouvre l'écran : la ville s'arrête derrière
  brancherLieux({ parler: histoire.dire, differer: histoire.differer, ecranMini: (oui) => { if (oui) { JEU.ecran = 'mini'; M.pause = true; E.relacher(); } else if (JEU.ecran === 'mini') { JEU.ecran = null; M.pause = false; E.relacher(); } } });
  brancherQuartier({ parler: histoire.dire, compagnons: () => histoire.R.compagnons || {}, enScene: () => histoire.enDialogue(), differer: histoire.differer });
  // les communiqués des institutions : jamais sur un écran, un menu ou une scène
  brancherCommuniques({ libre: () => !JEU.ecran && !histoire.enDialogue() && !histoire.R.mission });
  // les compagnons commentent ce que fait Mercure : jamais en scène, jamais sur le bavardage de voiture
  brancherCommentaires({ R: () => histoire.R, enScene: () => histoire.enDialogue(), bavardDans: () => histoire.bavardDans(), ecran: () => JEU.ecran });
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
  if (id === 'pause') {
    // pendant une mission, une porte de secours : reprendre au dernier point de contrôle, ou laisser tomber
    const mi = histoire.enMission();
    const secours = mi ? [
      [mi.point ? 'Reprendre au dernier point de contrôle' : 'Recommencer la mission', () => { fermerEcrans(); histoire.secours('point'); }],
      ['Abandonner « ' + mi.titre + ' »', () => { fermerEcrans(); histoire.secours('abandon'); }]
    ] : [];
    menu('menuPause', [
      ['Reprendre', () => fermerEcrans()],
      ['Carte', () => ouvrirEcran('carte')],
      ['Commandes', () => ouvrirEcran('commandes')],
      ...secours,
      ['Son : ' + (audio.etat.coupe ? 'coupé' : 'actif'), () => { audio.basculerSon(); ouvrirEcran('pause'); }],
      ['Sauvegarder et quitter', retourTitre]
    ]);
  }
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
    const motTampon = n === 15 ? 'Tous. Quelqu\'un, quelque part, vient de perdre un pari.'
      : n === 1 ? 'Un tampon vert, à hauteur d\'enfant : « Article 15 ». Il y en a d\'autres, là où personne ne regarde.'
        : n === 14 ? 'Plus qu\'un. Le dernier est toujours le mieux caché.'
          : ['Il y en a d\'autres. Cherche là où personne ne regarde.', 'Encore un. Quelqu\'un les a posés un par un, il y a longtemps.', 'Un de plus. Le Conseil les fait effacer. Pas assez vite.'][Math.floor(H() * 3)];
    notifier('Tampon Article 15 : ' + n + ' / 15', motTampon, { vert: true });
    bus.emit('tampon', { n });
    sauverPartie();
    return;
  }
  if (o.type === 'caisse') {
    ETAT.caisses.push(o.cle);
    const [quoi, arme] = o.contenu.split(':');
    if (quoi === 'munitions') { for (const k in ETAT.armes) if (ARMES[k].chargeur) ETAT.armes[k].reserve += ARMES[k].chargeur * 2; notifier('Munitions', H() < 0.5 ? 'De quoi tenir une réunion de plus.' : 'Une boîte de cartouches sous une bâche. Quelqu\'un comptait revenir.'); }
    if (quoi === 'soin') { j.pv = j.pvMax; notifier('Trousse de soins', H() < 0.5 ? 'Pansements, alcool, et un ticket de caisse de la pharmacie de garde.' : 'Une trousse de secours. Sur le couvercle, au feutre : « remboursé à 0 % ».'); }
    if (quoi === 'blindage') { j.blindage = 100; notifier('Gilet pare-balles', H() < 0.5 ? 'Il a appartenu à quelqu\'un. Il n\'en a plus besoin.' : 'Un gilet du CAC 40. L\'étiquette dit « propriété de la Compagnie ». Plus maintenant.'); }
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
      : (MORT_COTE[palierCote().cle] || MORT.libre)[Math.floor(H() * (MORT_COTE[palierCote().cle] || MORT.libre).length)];
    $('ecranMort').hidden = false;
    differer(2.6, () => {
      if (M.joueur !== j) return;
      $('ecranMort').hidden = true;
      histoire.revenir();
    });
  });
});
// hors mission, la Clinique du Rebond lit le poignet avant de toucher le corps
const MORT_COTE = {
  solde: ['La Clinique du Rebond a scanné ton poignet et refermé la porte du camion. Soldé : pas de prise en charge. Tu t\'es relevé tout seul, un peu plus tôt, un peu plus loin.', 'L\'ambulance a ralenti, lu ta cote, et accéléré. Tu t\'es réveillé tout seul sur le trottoir, un peu plus tôt dans la nuit.'],
  ordinaire: ['Clinique du Rebond, liste d\'attente : six heures. Tu ne les as pas attendues. Tu te relèves un peu plus tôt, un peu plus loin.'],
  solvable: ['La Clinique du Rebond t\'a pris en charge en neuf minutes. Chambre seule, télé, excuses du chirurgien. Tu repars d\'un peu plus tôt, recousu.'],
  premium: ['Trois ambulances se sont disputé ton corps. La gagnante t\'a recousu dans une chambre avec vue sur la Loire. Tu repars d\'un peu plus tôt. On t\'a offert un peignoir.']
};
const MORT = {
  mission: [
    'On rembobine. Armes, argent, munitions : tout est comme avant. Toi aussi, à peu près.',
    'Le Marché ne croit pas aux fantômes. Il a tort. Retour au dernier point.',
    'Mort, mais pas encore rentable pour eux. On reprend où ça a dérapé.',
    'Décès constaté, dossier suspendu. Reprise au dernier point de contrôle, sans frais de dossier.',
    'Départ non anticipé refusé. Retour au dernier point, avec tes affaires.'
  ],
  libre: [
    'Tu te réveilles un peu plus tôt dans la nuit. Personne n\'a rien vu. Personne ne regarde jamais.',
    'Retour en arrière. Ton portefeuille n\'a rien remarqué. Ton dos, si.',
    'Le Registre t\'avait noté décédé. Erreur de saisie, corrigée. Tu repars d\'un peu plus tôt.',
    'La Clinique du Rebond a refusé ta prise en charge, faute de cote. Tu t\'es relevé tout seul, un peu plus tôt, un peu plus loin.',
    'Un trou noir, puis le bruit de la pluie. Tu es debout, un peu plus tôt dans la nuit, là où c\'était calme.'
  ]
};
bus.on('arrete', () => {
  const j = M.joueur;
  if (j.mort || j.tombe) return;
  j.tombe = true;
  ctrl.actif = false;
  audio.son('arrete');
  const enMission = histoire.gelerMission();
  const amende = enMission ? 0 : Math.round(Math.max(200, Math.round(ETAT.argent * 0.15)) * facteurAmende());
  $('mTitre').textContent = 'Saisi';
  const saisie = enMission ? [
    'Garde à vue, quarante minutes. L\'avocat de l\'Architecte a trouvé un vice de forme. On reprend au dernier point.',
    'Garde à vue. Le procès-verbal a été rédigé sur le mauvais formulaire. Libéré pour vice de forme : reprise au dernier point.',
    'Contrôle de solvabilité, une heure dans une berline noire. Le logiciel a planté avant la fin. Reprise au dernier point.'
  ] : amende === 0 ? [
    'Garde à vue de onze minutes. Le commissaire a lu ta cote, s\'est levé et t\'a raccompagné à la porte. Classement sans suite, avec ses excuses.',
    'Le juge a regardé ta cote, puis ta montre. « Un malentendu. » Tu ressors par la grande porte du palais de justice. Personne ne te fouille.'
  ] : [
    'Mise en examen pour trouble à l\'ordre financier. Amende : ' + amende + ' €. Le juge a rigolé. Tes armes, on te les rend : elles sont déclarées au nom d\'une société écran.',
    'Comparution immédiate au tribunal de commerce. Amende : ' + amende + ' €, prélevée à la source. Le greffier t\'a remercié pour ta contribution. Tu ressors par le palais de justice.',
    'Procédure simplifiée : ' + amende + ' € d\'amende, pas d\'audience, pas de juge. Le Marché a tranché. Tu ressors du palais de justice, libre et plus léger.'
  ];
  $('mTexte').textContent = saisie[Math.floor(H() * saisie.length)];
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
  const un = (l) => l[Math.floor(H() * l.length)];
  if (ETAT.dette > 0) { const i = Math.ceil(ETAT.dette * 0.04); ETAT.dette += i; notifier('Relevé de nuit', un(['Intérêts de la nuit : ' + i + ' €. Votre dette vous remercie de votre fidélité.', 'Intérêts de la nuit : ' + i + ' €. Votre dette s\'élève désormais à ' + ETAT.dette + ' €. Elle grandit bien.', 'Recalcul de 4 h 15 : ' + i + ' € d\'intérêts. Nous restons à vos côtés, quoi qu\'il vous en coûte.']), { de: 'Banque du Sablier' }); }
  if (ETAT.loyer > 0 && ETAT.jour % 3 === 0) { payer(ETAT.loyer); notifier('Loyer', un([ETAT.loyer + ' € prélevés. Le propriétaire ne répond pas au téléphone, mais il prélève.', ETAT.loyer + ' € prélevés pour trois nuits. Le chauffage n\'est pas compris. La pluie sur le balcon non plus.', 'Loyer prélevé : ' + ETAT.loyer + ' €. Votre ponctualité a été notée.']), { de: 'Prébendes Patrimoine' }); }
  // il ne pleut plus que si la fin l'a arrêtée
  const pluie = !ETAT.fin || ETAT.fin === 'rachat' || ETAT.fin === 'krach';
  annoncer('La nuit recommence', (pluie ? un(['Il est 22 h. Il pleut toujours.', 'Il est 22 h. Il pleut, évidemment.', 'Il est 22 h. La pluie a repris, à l\'heure.']) : 'Il est 22 h. Il ne pleut plus.') + ' Nuit ' + ETAT.jour + '.');
  sauverPartie();
});

// les répliques de Mercure, de temps en temps
bus.on('renverse', ({ v, p }) => { if (v.conducteur === M.joueur && p.faction === 'civil' && H() < 0.25) bulle(M.joueur, MERCURE.ecrase[Math.floor(H() * MERCURE.ecrase.length)]); });
bus.on('menaceMonte', ({ niveau }) => { if (niveau >= 3 && H() < 0.5) bulle(M.joueur, MERCURE.menace[Math.floor(H() * MERCURE.menace.length)]); });
bus.on('filature', () => notifier('Sous surveillance', [
  'Une berline noire te suit depuis trois rues. Pas de gyrophare. Elle n\'en a pas besoin.',
  'Une berline de la Conformité roule dans ton sillage, à distance réglementaire. Change de rue, change de tenue, ou passe à la Laverie.',
  'Phares dans le rétro, toujours les mêmes. La Conformité ne te poursuit pas. Elle t\'accompagne.'
][Math.floor(H() * 3)]));
// « C'est bon. Respire. » : seulement quand il y avait vraiment quelqu'un à semer (pas au chargement de la partie)
let poursuiviAvant = false;
bus.on('menaceMonte', () => { poursuiviAvant = true; });
bus.on('menaceZero', () => { if (poursuiviAvant && JEU.etat === 'jeu' && H() < 0.6) bulle(M.joueur, MERCURE.perdu[Math.floor(H() * MERCURE.perdu.length)]); poursuiviAvant = false; });

/* ---------- Pour les essais ---------- */
if (/[?&](dev|essai|debug)\b/.test(location.search)) {
  window.BOBI = { get ETAT() { return ETAT; }, M, E, MENACE, JEU, etape, maj, lancer, histoire, audio, souris, ecran, ajouterVehicule, ajouterPerso, entrer, sortir, donnerArme, creerJoueur, lieux, ctrl };
  // le contrôle qualité : calque F9, tests d'accessibilité et de structure (BOBI.qa)
  import('./qa.js').then((q) => { window.BOBI.qa = q.qa; }).catch((e) => console.error('BOBI : qa.js', e));
}

demarrer();
