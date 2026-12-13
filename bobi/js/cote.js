/* La cote de Mercure. Le Marché note tout le monde de 0 à 1 000, Mercure aussi, et ça se voit.
   Trois morceaux, détaillés dans le téléphone (page « Ta cote ») :
   - la solvabilité : ce qu'il a sur son compte, moins ce qu'il doit ;
   - la conduite : ce qu'il a fait et que quelqu'un a vu (ETAT.coteBase) ;
   - l'apparence : sa tenue, sa voiture.
   Les paliers ouvrent ou ferment la ville : portiques des commerces, prix, couvre-feu des soldés,
   indulgence du CAC 40. Plus on vaut, plus on peut se permettre.
   Rien de tout ça ne bloque une mission : l'histoire passe toujours, les portiques s'effacent devant elle. */
import { M, bus, ajouterPerso, bulle } from './monde.js';
import { ETAT, payer } from './etat.js';
import { notifier } from './hud.js';
import { ecran, versEcran } from './rendu.js';
import { TS, OX, OY, batimentEn } from './carte.js';
import { MODELES } from './vehicules.js';
import { MENACE, reglerIndulgence } from './menace.js';
import { H } from './util.js';

export const PALIERS = [
  { min: 0, cle: 'solde', nom: 'Soldé', prix: 1.25, menace: 1.3, amende: 1.5,
    effets: ['prix majorés de 25 % dans les commerces cotés', 'portiques fermés : restaurants, salle de jeux, banque, Le Krach, hôtel', 'couvre-feu des profils dépréciés : contrôles par drone, amendes prélevées sur ton compte', 'le CAC 40 présume ta culpabilité : la menace monte plus vite', 'la Clinique du Rebond ne te prend pas en charge', 'les passants changent de trottoir'] },
  { min: 300, cle: 'ordinaire', nom: 'Ordinaire', prix: 1, menace: 1, amende: 1,
    effets: ['prix normaux', 'restaurants et salle de jeux ouverts', 'plus de couvre-feu', 'clinique : liste d\'attente'] },
  { min: 500, cle: 'fiable', nom: 'Fiable', prix: 1, menace: 0.8, amende: 0.7,
    effets: ['Le Krach et la banque ouverts', 'le CAC 40 te laisse le bénéfice du doute : la menace monte moins vite', 'amendes réduites'] },
  { min: 700, cle: 'solvable', nom: 'Solvable', prix: 0.9, menace: 0.6, amende: 0.4,
    effets: ['10 % de remise partout', 'l\'hôtel ouvert', 'la clinique te soigne', 'les passants te saluent', 'ce que tu casses devient un « incident »'] },
  { min: 850, cle: 'premium', nom: 'Premium', prix: 0.75, menace: 0.35, amende: 0,
    effets: ['25 % de remise partout', 'les arrestations finissent en excuses', 'le CAC 40 ferme les yeux sur presque tout'] }
];
// les portiques : la cote minimale pour entrer
export const SEUILS = { salleJeux: 300, resto: 300, banque: 500, boite: 500, hotel: 700 };
// on y paie en pièces : personne ne lit ta cote au comptoir
const LIQUIDE = new Set(['bar', 'tabac', 'friperie', 'garageAuto']);
const BASE_DEPART = 230;

let pret = false;
function preparer() {
  pret = true;
  // une partie commencée avant la cote : on part de là où l'histoire en est
  if (typeof ETAT.coteBase !== 'number') ETAT.coteBase = BASE_DEPART + Math.min(120, 6 * (ETAT.missions || []).length);
  ETAT.coteJournal ||= [];
  vus.aumones = ETAT.conscience.aumones || 0;
  vus.rachats = ETAT.rachatsDetail || 0;
  vus.morts = ETAT.conscience.morts || 0;
  vus.arrestations = ETAT.conscience.arrestations || 0;
  vus.missions = (ETAT.missions || []).length;
  dernierPalier = palier().cle;
  reglerIndulgence(() => (horsMission ? palier().menace : 1));
}
const vus = {};
let horsMission = true;

/* ---------- Le calcul ---------- */
export function solvabilite() {
  const a = Math.max(0, ETAT.argent || 0), d = ETAT.dette || 0;
  return Math.round(Math.min(400, 66 * Math.log2(1 + a / 500)) - Math.min(220, d / 30));
}
export function apparence() {
  const l = [];
  const t = ETAT.tenue || 'capuche';
  if (t === 'costume') l.push(['Costume', 45]);
  else if (t === 'imper') l.push(['Imperméable', 20]);
  else if (t === 'bleu') l.push(['Bleu de travail : profil ouvrier', -10]);
  else if (t === 'survet') l.push(['Survêtement : profil de cité', -25]);
  const v = M.joueur && M.joueur.vehicule;
  if (v) {
    const prix = (MODELES[v.modele] || v.mod || {}).prix || 0;
    if (!v.mienne) l.push(['Véhicule non immatriculé à ton nom', -10]);
    else if (prix >= 30000) l.push(['Véhicule haut de gamme', 40]);
    else if (prix >= 8000) l.push(['Véhicule correct', 15]);
  }
  return { l, n: l.reduce((s, x) => s + x[1], 0) };
}
export function conduite() { return Math.round(ETAT.coteBase ?? BASE_DEPART); }
export function cote() { return Math.max(0, Math.min(1000, conduite() + solvabilite() + apparence().n)); }
export function palier(c = cote()) { let p = PALIERS[0]; for (const q of PALIERS) if (c >= q.min) p = q; return p; }
export function facteurPrix(b) { return b && LIQUIDE.has(b.sorte) ? 1 : palier().prix; }
export function facteurAmende() { return palier().amende; }

// un mouvement de cote : la conduite bouge, le HUD l'affiche, le relevé de 4 h 15 le garde
export function bouger(n, motif, o = {}) {
  if (!pret) preparer();
  if (!n) return;
  ETAT.coteBase = Math.max(0, Math.min(600, conduite() + n));
  ETAT.coteJournal.push([Math.round(n), motif]);
  if (ETAT.coteJournal.length > 40) ETAT.coteJournal.shift();
  mouvement = { n: Math.round(n), motif, t: 4.5 };
  if (o.annonce) notifier('Cote ' + (n > 0 ? '+' : '') + Math.round(n), motif + '. Ta cote : ' + cote() + '.', { duree: 6000 });
}
// n'importe quel module peut faire bouger la cote sans l'importer : bus.emit('cote', { n, motif })
bus.on('cote', (c) => bouger(c.n, c.motif, c));

/* ---------- Ce que le Marché voit (hors mission) ---------- */
bus.on('mort', ({ victime, tueur, type }) => {
  if (!horsMission || !victime || victime === M.joueur || tueur !== M.joueur || victime.mission) return;
  if (victime.faction === 'cac40') bouger(-12, 'Atteinte à un agent de conformité');
  else if (victime.faction === 'civil') {
    const c = coteDe(victime);
    // le Marché pleure moins certains morts que d'autres : c'est écrit dans le barème. Un accident pèse moins
    // qu'une balle, mais il pèse
    const accident = type === 'ecrase';
    if (c < 300) bouger(accident ? -2 : -3, accident ? 'Accident avec un actif déprécié' : 'Dommage sur un actif déprécié');
    else bouger(accident ? -5 : -10, (accident ? 'Accident de la circulation avec victime (' : 'Atteinte à la valeur d\'autrui (') + c + ')');
  }
});
bus.on('carjacking', () => { if (horsMission) bouger(-5, 'Appropriation de véhicule'); });

/* ---------- Chaque mort a un nom ----------
   Quand Mercure tue quelqu'un qui n'était pas sa cible, le Registre clôture un compte, et le dit. Les premières
   fois une par une ; quand ça s'enchaîne, un seul message qui fait le compte. Les cibles des contrats et des
   missions ont déjà leur histoire. */
const PRENOMS = ['Karim', 'Julien', 'Sandrine', 'Moussa', 'Kevin', 'Nadia', 'Thierry', 'Sofiane', 'Laura', 'Patrick', 'Yanis', 'Céline', 'Mehdi', 'Bruno', 'Aïcha', 'Damien', 'Fabrice', 'Inès', 'Grégory', 'Samir'];
const INITIALES = 'BCDFGHLMNPRST';
const METIERS = {
  civil: ['livreur', 'aide-soignante', 'étudiant', 'caissière', 'chauffeur VTC', 'retraité', 'vigile de nuit', 'serveuse', 'plombier', 'intérimaire'],
  cac40: ['agent de conformité', 'auditeur de terrain', 'chauffeur de la Conformité', 'agent de recouvrement'],
  ennemi: ['agent de sécurité privée', 'garde du corps', 'intérimaire en sécurité', 'ancien militaire, agent de sécurité']
};
const DETAILS = ['Deux enfants.', 'Il finissait à 6 h.', 'Elle avait repris le travail lundi.', 'Un crédit sur vingt-cinq ans.', 'Sa mère l\'attendait pour le petit-déjeuner.', 'Il voulait passer chef d\'équipe.', 'Trois mois de CDD restants.', 'Un chien, chez sa sœur.', 'Il avait voté contre le Marché.', 'Elle envoyait de l\'argent au pays.'];
let tNecro = -99, enAttente = 0;
const pioche = (l) => l[Math.floor(H() * l.length)];
bus.on('mort', ({ victime, tueur }) => {
  if (!victime || tueur !== M.joueur || victime === M.joueur || victime.drone || victime.cible || victime.boss || victime.type === 'liquidateur') return;
  const metier = METIERS[victime.faction] || METIERS.civil;
  ETAT.morts = (ETAT.morts || 0) + 1;
  if (M.t - tNecro < 7) { enAttente++; return; }
  tNecro = M.t;
  const nom = pioche(PRENOMS) + ' ' + pioche(INITIALES.split('')) + '., ' + (22 + Math.floor(H() * 38)) + ' ans, ' + pioche(metier) + '. ' + pioche(DETAILS);
  const plus = enAttente ? ' Et ' + enAttente + (enAttente > 1 ? ' autres comptes clôturés depuis.' : ' autre compte clôturé depuis.') : '';
  enAttente = 0;
  notifier('Compte clôturé', nom + plus, { duree: 6500, de: 'Registre de solvabilité citoyenne' });
});
bus.on('menaceMonte', ({ raison }) => { if (horsMission && raison !== 'mission') bouger(-4, 'Signalement de comportement'); });

/* ---------- Le relevé de 4 h 15 ---------- */
let hPrec = null;
function releve() {
  const journal = ETAT.coteJournal || [];
  const negatifs = journal.filter((x) => x[0] < 0).length;
  const avant = cote();
  const l = [];
  l.push([-3, 'Domicile déclaré : Garage 15, zone non cotée']);
  if (!negatifs) l.push([+7, 'Nuit sans incident']);
  const rachats = journal.filter((x) => /au détail/.test(x[1])).reduce((s, x) => s + x[0], 0);
  if (rachats > 0) l.push([-Math.round(rachats / 2), 'Points de rachat au détail : dépréciation réglementaire']);
  for (const [n, m] of l) ETAT.coteBase = Math.max(0, Math.min(600, conduite() + n));
  const apres = cote();
  const motifs = [...journal, ...l].sort((a, b) => Math.abs(b[0]) - Math.abs(a[0])).slice(0, 3).map(([n, m]) => (n > 0 ? '+' : '') + n + ' ' + m.charAt(0).toLowerCase() + m.slice(1));
  notifier('Recalcul de 4 h 15', 'Ta cote : ' + avant + ', puis ' + apres + ' (' + palier(apres).nom.toLowerCase() + '). Principaux motifs : ' + motifs.join(' ; ') + '.', { duree: 11000, de: 'Registre de solvabilité citoyenne' });
  ETAT.coteJournal = [];
}

/* ---------- Le couvre-feu des soldés : un drone vient lire ta cote ---------- */
let tControle = 90, controle = null;
function couvreFeu(dt, j) {
  const e = j.vehicule || j;
  if (controle) {
    const c = controle, d = c.drone;
    c.t += dt;
    // abattu, ou retiré par une reprise de mission : le contrôle s'arrête là, sans amende fantôme
    if (!d || d.mort || !M.persos.includes(d)) { controle = null; return; }
    if (c.etape === 0) {
      d.planer.x = e.x; d.planer.y = e.y - 26;
      if (Math.hypot(d.x - e.x, d.y - (e.y - 26)) < 14 || c.t > 9) { c.etape = 1; c.t = 0; d.scan = e; }
    } else if (c.etape === 1) {
      d.planer.x = e.x; d.planer.y = e.y - 26; d.scan = e;
      if (c.t > 2.4) {
        c.etape = 2; c.t = 0; d.scan = null;
        if (palier().cle === 'solde') {
          const amende = 25;
          payer(amende);
          bouger(-3, 'Infraction au couvre-feu des profils dépréciés');
          ETAT.controles = (ETAT.controles || 0) + 1;
          notifier('Contrôle de cote', (j.vehicule ? 'Lecture de plaque par drone. ' : 'Lecture du poignet par drone. ') + 'Profil déprécié (' + cote() + ') sur la voie publique pendant le couvre-feu. Amende : ' + amende + ' €, prélevée' + (ETAT.dette > 0 ? ', à crédit, avec intérêts' : '') + '. Au-dessus de 300, on te laisse tranquille.', { duree: 8500, de: 'Service Conformité' });
        } else notifier('Contrôle de cote', 'Profil conforme (' + cote() + '). Bonne nuit.', { duree: 3500, de: 'Service Conformité' });
        d.planer.x = e.x + 260; d.planer.y = e.y - 220;
      }
    } else if (c.t > 4) { M.persos = M.persos.filter((x) => x !== d); controle = null; }
    return;
  }
  if (palier().cle !== 'solde' || MENACE.niveau > 0 || M.dedans || j.tombe) return;
  tControle -= dt;
  if (tControle > 0) return;
  tControle = 150 + H() * 110;
  const a = H() * 6.283;
  const d = ajouterPerso({ x: e.x + Math.cos(a) * 200, y: e.y + Math.sin(a) * 200, faction: 'cac40', type: 'drone', drone: true, pv: 30, pvMax: 30, arme: null, r: 6 });
  d.evenement = true; d.garde = true; d.controle = true;
  d.ia = { mode: 'drone' };
  d.planer = { x: e.x, y: e.y - 26, regarde: e };
  controle = { drone: d, etape: 0, t: 0 };
  if (!ETAT.couvreFeuExplique) { ETAT.couvreFeuExplique = true; notifier('Couvre-feu', 'Un drone de la Conformité descend vers toi. Sous 300, la nuit t\'est interdite : chaque contrôle coûte une amende. Remonte ta cote, ou reste à l\'intérieur.', { duree: 8000 }); }
}

/* ---------- La cote des autres : on la lit au-dessus des têtes ---------- */
const QUARTIERS = [['Vieux Tours', 70, 50, 520], ['Saint-Symphorien', 128, -22, 450], ['Prébendes', 68, 162, 640], ['La Cote', 190, 172, 760], ['cité Rabelais', 200, 226, 230], ['Tours-Ouest', -28, 100, 380]];
const FIXES = { ivanka: 287, architecte: null, odile: 212 };
export function coteDe(p) {
  if (p.cote !== undefined) return p.cote;
  if (p.type in FIXES) return (p.cote = FIXES[p.type]);
  if (p.type === 'crack' || p.type === 'tapin' || p.type === 'mendiant') return (p.cote = 20 + Math.floor(H() * 120));
  const tx = p.x / TS - OX, ty = p.y / TS - OY;
  let m = QUARTIERS[0], md = 1e9;
  for (const q of QUARTIERS) { const d = Math.hypot(q[1] - tx, q[2] - ty); if (d < md) { md = d; m = q; } }
  const g = (H() + H() + H() - 1.5) * 170;
  return (p.cote = Math.max(40, Math.min(990, Math.round(m[3] + g))));
}
const etiquettes = [];
let conteneur = null;
function majEtiquettes(j) {
  if (!conteneur) { conteneur = document.getElementById('bulles'); if (!conteneur) return; }
  const l = [];
  if (!j.vehicule && !M.pause) {
    for (const p of M.persos) {
      if (p.mort || p.drone || p.vehicule || p === M.joueur || p.faction === 'ennemi') continue;
      const d = Math.hypot(p.x - j.x, p.y - j.y);
      if (d < 78) l.push([d, p]);
    }
    l.sort((a, b) => a[0] - b[0]);
  }
  for (let i = 0; i < 7; i++) {
    let el = etiquettes[i];
    const it = l[i];
    if (!it) { if (el) el.hidden = true; continue; }
    if (!el) { el = document.createElement('span'); el.className = 'etiquette'; conteneur.appendChild(el); etiquettes[i] = el; }
    const p = it[1];
    let texte, classe;
    if (p.faction === 'cac40') { texte = 'conformité'; classe = 'etiquette agent'; }
    else if (p.type === 'architecte') { texte = 'non renseigné'; classe = 'etiquette vide'; }
    else {
      const c = coteDe(p);
      texte = c < 50 ? 'décédé adm.' : c < 300 ? 'soldé ' + c : String(c);
      classe = 'etiquette' + (c < 300 ? ' solde' : c >= 700 ? ' haut' : '');
    }
    if (el.textContent !== texte) el.textContent = texte;
    if (el.className !== classe) el.className = classe;
    const [sx, sy] = versEcran(p.x, p.y);
    el.style.left = (sx * ecran.echelle) + 'px';
    el.style.top = ((sy + 9) * ecran.echelle) + 'px';
    el.style.opacity = String(Math.max(0, Math.min(1, (78 - it[0]) / 22)));
    el.hidden = false;
  }
}

/* ---------- La rue réagit à ta cote ---------- */
let tRue = 0;
const SOLDE_PASSANTS = ['Change de trottoir. Il est soldé.', 'Le regarde pas. Ça s\'attrape, il paraît.', 'Garde ton sac contre toi.', 'Pas de pièce, désolé. Ça fait baisser.', 'On marche pas à côté de lui, Kevin.', 'Il sent la dépréciation.'];
const HAUT_PASSANTS = ['Bonsoir, monsieur.', 'Après vous, je vous en prie.', 'Belle soirée, monsieur.', 'Monsieur.'];
function rue(dt, j) {
  tRue -= dt;
  if (tRue > 0 || j.vehicule) return;
  tRue = 0.35;
  const pal = palier().cle;
  if (pal !== 'solde' && pal !== 'solvable' && pal !== 'premium') return;
  for (const p of M.persos) {
    if (p.faction !== 'civil' || p.mort || p.vehicule || p.nomme || p.mission || !p.ia || p.ia.mode !== 'flane') continue;
    const d = Math.hypot(p.x - j.x, p.y - j.y);
    if (d > 34) continue;
    if (pal === 'solde' && coteDe(p) >= 300) {
      // il change de trottoir : il se détourne et presse le pas
      p.ia.dir = Math.atan2(p.y - j.y, p.x - j.x) + (H() - 0.5) * 0.6;
      p.ia.pause = 0; p.ia.t = 2.5;
      if (!p.tRemarque && H() < 0.18) { p.tRemarque = true; bulle(p, SOLDE_PASSANTS[Math.floor(H() * SOLDE_PASSANTS.length)], 2.6); }
    } else if (pal !== 'solde' && !p.tRemarque && H() < 0.12) { p.tRemarque = true; bulle(p, HAUT_PASSANTS[Math.floor(H() * HAUT_PASSANTS.length)], 2.2); }
  }
}

/* ---------- Le HUD : sous le solde ---------- */
let mouvement = null, dernierTexte = '', dernierPalier = null, el = null, elMvt = null;
function hud(dt) {
  if (!el) { el = document.getElementById('hCote'); elMvt = document.getElementById('hCoteMvt'); if (!el) return; }
  const c = cote(), p = palier(c);
  const texte = c + '|' + p.cle;
  if (texte !== dernierTexte) {
    dernierTexte = texte;
    el.innerHTML = '<span class="lib">cote</span> <b></b> <i></i>';
    el.querySelector('b').textContent = c;
    const i = el.querySelector('i'); i.textContent = p.nom.toLowerCase(); i.className = 'palier ' + p.cle;
  }
  if (mouvement) {
    mouvement.t -= dt;
    const t = (mouvement.n > 0 ? '+' : '') + mouvement.n + ' ' + mouvement.motif.toLowerCase();
    if (elMvt.textContent !== t) { elMvt.textContent = t; elMvt.className = 'mvt' + (mouvement.n > 0 ? ' plus' : ''); }
    elMvt.hidden = false;
    if (mouvement.t <= 0) { mouvement = null; elMvt.hidden = true; }
  }
  // changement de palier : on dit ce qui s'ouvre, ou ce qui se ferme. Avec de l'inertie : autour d'un seuil, un
  // kebab ou une pièce ramassée feraient sinon alterner « tu retombes » et « tu passes » toutes les dix secondes
  if (dernierPalier && p.cle !== dernierPalier) {
    tPalier += dt;
    if (tPalier >= 5 && M.t - tAnnonce > 60) {
      const monte = PALIERS.findIndex((q) => q.cle === p.cle) > PALIERS.findIndex((q) => q.cle === dernierPalier);
      notifier((monte ? 'Tu passes ' : 'Tu retombes ') + p.nom.toLowerCase(), (monte ? 'La ville s\'ouvre un peu : ' : 'La ville se ferme : ') + p.effets.slice(0, 3).join(', ') + '. Détail dans le téléphone, « Ta cote ».', { duree: 9000, vert: monte, de: 'Registre de solvabilité citoyenne' });
      tAnnonce = M.t; dernierPalier = p.cle; tPalier = 0;
    } else if (tPalier >= 5) { dernierPalier = p.cle; tPalier = 0; }
  } else { tPalier = 0; if (!dernierPalier) dernierPalier = p.cle; }
}
let tPalier = 0, tAnnonce = -999;

/* ---------- Chaque image ---------- */
export function majCote(dt, enMission) {
  if (!pret) preparer();
  horsMission = !enMission;
  const j = M.joueur;
  if (!j) return;
  // les compteurs que d'autres modules tiennent : on lit ce qui a bougé
  const a = ETAT.conscience.aumones || 0, r = ETAT.rachatsDetail || 0, mo = ETAT.conscience.morts || 0, ar = ETAT.conscience.arrestations || 0;
  if (a > vus.aumones) bouger(-4 * (a - vus.aumones), 'Soutien à un profil déprécié');
  if (r > vus.rachats) bouger(10 * (r - vus.rachats), 'Rachat de cote au détail');
  if (mo > vus.morts && horsMission) bouger(-8, 'Incident de santé non couvert');
  if (ar > vus.arrestations) bouger(-25, 'Condamnation au tribunal de commerce', { annonce: true });
  vus.aumones = a; vus.rachats = r; vus.morts = mo; vus.arrestations = ar;
  // le krach de Black Monday : toutes les cotes perdent 40 %, la sienne aussi
  const nm = (ETAT.missions || []).length;
  if (nm > vus.missions) {
    vus.missions = nm;
    if (ETAT.missions.includes('blackMonday') && !ETAT.coteKrach) { ETAT.coteKrach = true; const c = cote(); bouger(-Math.round(c * 0.4), 'Krach du Marché : toutes les cotes perdent 40 %', { annonce: true }); }
  }
  // 4 h 15 : le recalcul
  const h = M.heure;
  if (hPrec !== null && hPrec < 4.25 && h >= 4.25 && h < 5) releve();
  hPrec = h;
  if (!enMission) { couvreFeu(dt, j); rue(dt, j); }
  else if (controle) { if (controle.drone) M.persos = M.persos.filter((x) => x !== controle.drone); controle = null; }
  majEtiquettes(j);
  hud(dt);
  premiereFois();
}

// la première fois, au sortir de la gare : on explique la règle du jeu de la ville
let tPremiere = 0;
function premiereFois() {
  if (ETAT.coteExpliquee) return;
  // un moment calme : huit secondes sans réplique, sans titre au centre de l'écran, sans scène
  const dlg = document.getElementById('dialogue'), centre = document.getElementById('hCentre');
  if ((dlg && !dlg.hidden) || (centre && !centre.hidden) || M.scene || M.pause) { tPremiere = 0; return; }
  tPremiere += M.dt || 1 / 60;
  if (tPremiere < 8) return;
  ETAT.coteExpliquee = true;
  const c = cote(), p = palier(c);
  notifier('Portique de la gare', 'Retour enregistré. Cote provisoire : ' + c + '. Statut : ' + p.nom.toLowerCase() + '. Sous 300, on est un soldé : portes fermées, prix majorés, couvre-feu. Plus ta cote monte, plus la ville s\'ouvre, et plus tu peux te permettre. Elle s\'affiche sous ton solde ; le détail est dans le téléphone (T), « Ta cote ».', { duree: 16000, de: 'Registre de solvabilité citoyenne' });
}

/* ---------- Les portiques des commerces (appelé par quartier.js) ---------- */
// un repère de l'histoire dedans, une mission, Ivanka à côté : le portique s'ouvre toujours
export function refuse(b, j) {
  const s = SEUILS[b.sorte];
  if (!s || cote() >= s) return 0;
  const dedans = (x, y) => batimentEn(x, y) === b;
  if ((M.reperes || []).some((r) => dedans(r.x, r.y)) || (M.marqueurs || []).some((r) => dedans(r.x, r.y))) return 0;
  const ivanka = M.persos.find((q) => q.type === 'ivanka' && !q.mort && Math.hypot(q.x - j.x, q.y - j.y) < 70);
  if (ivanka) {
    if (!b.ivankaPasse) { b.ivankaPasse = true; bulle(ivanka, 'Bouge pas. Cote de service, Fourrière Indice. Ça ouvre les portiques. Ça sert qu\'à ça.', 4); }
    return 0;
  }
  return s;
}
export function texteRefus(b, s) {
  const c = cote();
  return 'Le portique lit ton poignet et reste rouge. Accès réservé aux cotes de ' + s + ' et plus. Ta cote : ' + c + ' (il te manque ' + (s - c) + ' points). ' + (c < 300 ? 'Les soldés ont le Terminus, le Dernier Métro et la file du Resto Dernière Chance.' : 'Reviens avec un meilleur solde, ou un meilleur costume.');
}

/* ---------- La page du téléphone ---------- */
export function pageCote({ titre, bouton, msg, para, retour }) {
  const c = cote(), p = palier(c), ap = apparence();
  titre('Ta cote : ' + c);
  const eff = p.effets.join(', ');
  msg('Palier', p.nom + '. ' + eff.charAt(0).toUpperCase() + eff.slice(1) + '.');
  para('Solvabilité ' + signe(solvabilite()) + ' (solde ' + (ETAT.argent || 0).toLocaleString('fr-FR') + ' €' + (ETAT.dette ? ', dette ' + ETAT.dette.toLocaleString('fr-FR') + ' €' : '') + '). Conduite ' + conduite() + '. Apparence ' + signe(ap.n) + (ap.l.length ? ' (' + ap.l.map((x) => x[0].toLowerCase() + ' ' + signe(x[1])).join(', ') + ')' : '') + '.');
  const suivant = PALIERS.find((q) => q.min > c);
  if (suivant) para('Prochain palier : ' + suivant.nom.toLowerCase() + ' à ' + suivant.min + ' (encore ' + (suivant.min - c) + '). Il ouvre : ' + suivant.effets.slice(0, 2).join(', ') + '.');
  para('Ce qui fait monter : garder de l\'argent sur ton compte, une nuit sans incident, un costume, une belle voiture à ton nom, un rachat au détail chez Jeanine, un signalement. Ce qui fait baisser : les témoins, les morts, la dette, les dons aux soldés, le survêtement.');
  const j = ETAT.coteJournal || [];
  if (j.length) para('Depuis le dernier recalcul : ' + j.slice(-4).reverse().map(([n, m]) => signe(n) + ' ' + m.charAt(0).toLowerCase() + m.slice(1)).join(' ; ') + '.');
  // la tentation du système : dénoncer fait monter
  const deja = ETAT.signalementNuit === ETAT.jour;
  bouton('Signaler un voisin', deja ? 'déjà fait cette nuit' : '+15 points, une fois par nuit', () => {
    ETAT.signalementNuit = ETAT.jour;
    ETAT.conscience.signalements = (ETAT.conscience.signalements || 0) + 1;
    bouger(15, 'Signalement citoyen');
    const qui = ['Mme K., tour 4', 'M. D., tour 2', 'la famille T., tour 4', 'M. B., au-dessus du Byzance', 'une femme seule, tour 3'][Math.floor(H() * 5)];
    notifier('Signalement enregistré', 'Merci pour votre vigilance. Après recalcul, ' + qui + ' passe sous 300. Le dossier part chez l\'huissier demain matin. Vous ne serez pas cité.', { duree: 9000, de: 'Registre de solvabilité citoyenne' });
    retour();
  }, deja);
}
const signe = (n) => (n >= 0 ? '+' : '') + n;
