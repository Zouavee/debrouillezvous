/* Tours entre deux missions. Les commerces ouvrent et ferment avec les heures, et certains ne rouvrent
   plus quand la cote du quartier baisse ; les habitués reconnaissent Mercure ; Ivanka, le Courtier et
   Momo ont leurs heures et leurs endroits ; les gens regardent autrement un homme qui saigne ou qu'on
   cherche ; et la dernière voiture qu'on a laissée reste là où on l'a laissée. */
import { M, bus, bulle, ajouterPerso } from './monde.js';
import { batiments, props, TS, lieux, OX, OY } from './carte.js';
import { LOOKS, lookCivil } from './persos.js';
import { ETAT, payer, relation } from './etat.js';
import { notifier } from './hud.js';
import { MENACE } from './menace.js';
import { H } from './util.js';

// branchés par main : parler() et l'état des compagnons viennent de l'histoire (pas d'import circulaire)
const crochets = { parler: () => {}, compagnons: () => ({}), enScene: () => false, differer: (t, f) => setTimeout(f, t * 1000) };
export function brancher(o) { Object.assign(crochets, o); }

const choisir = (l) => l[Math.floor(H() * l.length)];
const fait = (id) => ETAT.missions.includes(id);
// l'heure « de la nuit » : 22 h vaut 22, 2 h du matin vaut 26, 5 h 59 vaut 29,98
export const heureNuit = () => (M.heure < 12 ? M.heure + 24 : M.heure);
const ecrireHeure = (h) => { h = ((h % 24) + 24) % 24; const m = Math.round((h % 1) * 60); return Math.floor(h) + ' h' + (m ? ' ' + String(m).padStart(2, '0') : ''); };

/* ---------- Les heures d'ouverture ---------- */
// en heures de la nuit ; une sorte absente d'ici reste ouverte toute la nuit (épicerie, pharmacie, hôtel...)
export const HORAIRES = { bar: [18, 27], kebab: [11, 29], tabac: [7, 26], resto: [19, 25.5], boite: [23.5, 29.5], friperie: [10, 27], salleJeux: [14, 28] };
// les petits commerces, ceux que la dépréciation ferme pour de bon
const PETITS = new Set(['bar', 'kebab', 'tabac', 'epicerie', 'laverie', 'resto', 'friperie']);
const PUBLICS = new Set([...PETITS, 'pharmacie', 'hotel', 'banque', 'boite', 'salleJeux', 'garageAuto']);
export function horaires(b) { return b.horaires || HORAIRES[b.sorte] || null; }
export function ouvertA(b, h = heureNuit()) { const o = horaires(b); return !o || (h >= o[0] && h < o[1]); }

const commerces = [];
export const NOMMES = {};
let pret = false;
function preparer() {
  pret = true;
  for (const b of batiments) if (b.sorte && PUBLICS.has(b.sorte) && b.interieur && !b.secret) commerces.push(b);
  const centre = (b) => ({ x: (b.x + b.w / 2) * TS, y: (b.y + b.h / 2) * TS });
  const plusProche = (sorte, l, sauf) => {
    let m = null, md = 1e9;
    for (const b of commerces) if (b.sorte === sorte && b !== sauf) { const c = centre(b), d = Math.hypot(c.x - l.x, c.y - l.y); if (d < md) { md = d; m = b; } }
    return m;
  };
  // les adresses que la bible connaît par leur nom
  const metro = lieux.plumereau && plusProche('bar', lieux.plumereau);
  if (metro) { metro.nom = 'Le Dernier Métro'; metro.nomme = 'metro'; metro.horaires = [18, 29.5]; NOMMES.metro = metro; }
  const byz = lieux.jeanJaures && plusProche('kebab', lieux.jeanJaures);
  if (byz) { byz.nom = 'Le Byzance'; byz.nomme = 'byzance'; NOMMES.byzance = byz; }
  const tab = lieux.plumereau && plusProche('tabac', lieux.plumereau);
  if (tab) { tab.nom = 'Tabac de la Place'; tab.nomme = 'jeanine'; NOMMES.jeanine = tab; }
  const term = lieux.gare && plusProche('bar', lieux.gare, metro);
  if (term) { term.nom = 'Le Terminus'; term.nomme = 'terminus'; NOMMES.terminus = term; }
  for (const b of commerces) b.entrees = props.filter((p) => (p.type === 'entree' || p.type === 'enseigne') && p.b === b.id);
}
export function commercesOuverts() { if (!pret) preparer(); return commerces; }

/* ---------- La dépréciation des petits commerces ---------- */
// plus l'histoire avance, plus le quartier perd des rideaux ; toujours les mêmes, dans le même ordre
const seuil = () => (fait('blackMonday') ? 24 : fait('trahison') ? 18 : fait('tooBig') ? 12 : fait('depanneuse') ? 6 : 0);
const empreinte = (n) => (Math.imul(n + 7, 2654435761) >>> 0) % 100;
function solde(b) {
  if (b.nomme === 'byzance') return fait('tooBig');
  if (b.nomme || !PETITS.has(b.sorte)) return false;
  return empreinte(b.id) < seuil();
}
const AFFICHES = [
  'Fermeture définitive. Cote du gérant insuffisante. Le bail est repris par un acteur plus performant.',
  'Liquidation totale. Tout doit disparaître. Tout a déjà disparu.',
  'Fermé pour dépréciation. Merci pour votre fidélité. Elle n\'a pas été prise en compte dans le calcul.',
  'Local disponible. Loyer indexé sur la cote du quartier. Renseignements : Tours Performance.'
];
function affiche(b) {
  if (b.nomme === 'byzance') return 'Le Byzance. Fermé. Cote du gérant : 288. Seuil de viabilité du quartier : 300. Merci à nos fidèles clients depuis 1998. On a gardé la broche. Momo.';
  return AFFICHES[b.id % AFFICHES.length];
}

const DERNIER_VERRE = ['On ferme. Je t\'offre le dernier, et après dehors.', 'C\'est l\'heure. La Cote contrôle nos horaires, maintenant. Elle contrôle tout.', 'Dernier verre. Pas parce que je t\'aime bien. Parce que je veux rentrer.', 'On baisse le rideau. Finis ton verre, je compte les chaises.'];
function changer(b, ferme, s) {
  const fermeture = ferme && !b.ferme;
  b.ferme = ferme; b.solde = s;
  for (const p of b.entrees || []) { p.eteinte = ferme; p.solde = s; }
  if (s && !b.affiche) {
    const e = (b.entrees || []).find((p) => p.type === 'entree');
    if (e) { b.affiche = { type: 'affiche', x: e.x + e.axe[1] * 9, y: e.y + e.axe[0] * 9, mur: [-e.axe[0], -e.axe[1]], texte: affiche(b), dynamique: true }; props.push(b.affiche); }
  }
  if (!fermeture) return;
  if (M.dedans === b) {
    // Mercure est au comptoir : on lui laisse le temps de finir
    const patron = M.persos.find((q) => q.batiment === b && q.type === 'commercant' && !q.mort);
    if (patron) bulle(patron, s ? 'C\'est fini. Pas pour ce soir : pour de bon. Prends ce que tu veux, ça part à la benne.' : choisir(DERNIER_VERRE), 4.5);
    b.dernierVerre = M.t + 9;
  } else depeupler(b);
}
function depeupler(b) { b.peuple = false; M.persos = M.persos.filter((p) => p.batiment !== b || p.mort); }
let tRefus = 0;
function dehors(b, j) {
  const e = (b.entrees || []).find((p) => p.type === 'entree');
  if (!e) return;
  const [ax, ay] = e.axe;
  const c = j.vehicule || j;
  c.x = e.x + ax * 10; c.y = e.y + ay * 10;
  if (c.vx !== undefined) { c.vx = 0; c.vy = 0; }
  if (M.t - tRefus > 3) {
    tRefus = M.t;
    const o = horaires(b);
    notifier(b.nom || 'Fermé', b.solde ? 'Rideau de fer, cadenas, une affiche scotchée. Ça ne rouvrira pas.' : 'Rideau baissé. Ouvre à ' + ecrireHeure(o ? o[0] : 22) + '.');
  }
}

/* ---------- Les habitués ---------- */
let dernierDedans = null;
function habitudes() {
  const b = M.dedans;
  if (b === dernierDedans) return;
  dernierDedans = b;
  if (!b || b.ferme || !commerces.includes(b)) return;
  ETAT.habitues ||= {};
  const h = ETAT.habitues[b.id] || (ETAT.habitues[b.id] = { n: 0, cle: -99 });
  // une visite compte si la dernière date d'au moins deux heures de jeu
  const cle = ETAT.jour * 100 + Math.floor(heureNuit());
  if (cle - h.cle < 2) return;
  h.n++; h.cle = cle;
  const patron = () => M.persos.find((q) => q.batiment === b && q.type === 'commercant' && !q.mort);
  // le barman du Dernier Métro n'a pas de nom ; à la troisième fois, Mercure en a un
  if (b.nomme === 'metro' && h.n === 3) crochets.differer(0.9, () => { const p = patron(); if (p) bulle(p, 'Toi. Troisième fois. Ici, à la troisième, on a un prénom. Mercure ? Je le note nulle part, t\'inquiète.', 6); });
  else if (h.n === 4) crochets.differer(0.9, () => { const p = patron(); if (p) bulle(p, choisir(['Te revoilà.', 'Encore toi. La maison s\'habitue.', 'Toujours la même tête de nuit.']), 4); });
  else if (h.n === 8) crochets.differer(0.9, () => { const p = patron(); if (p) bulle(p, 'Ta place est libre. Je l\'ai gardée. Personne la voulait.', 5); });
}
// ce que dit la personne au comptoir avant de servir : null si rien de particulier
export function accueil(b, p) {
  const j = M.joueur, h = (ETAT.habitues || {})[b.id], n = h ? h.n : 0;
  if (MENACE.niveau >= 2) return { refus: true, phrase: choisir(['Pas ce soir. T\'as la moitié de la Cote derrière toi. Ressors par où t\'es venu.', 'Je te sers rien. Ils vont débarquer, et c\'est mon rideau qu\'ils vont casser.', 'Sors. Sors, je te dis. J\'ai des enfants et un bail.']) };
  if (b.dernierVerre) return { phrase: 'On ferme, je t\'ai dit. Le dernier est pour moi, c\'est tout.', offert: true };
  if (j.pv < j.pvMax * 0.35) return { phrase: choisir(['Tu saignes sur mon carrelage. Assieds-toi deux minutes, l\'eau je te la fais pas payer.', 'T\'as une tête de constat amiable. Bois ça. C\'est de l\'eau, c\'est gratuit, c\'est tout ce qui l\'est encore.']), soin: 8 };
  if (MENACE.niveau === 1) return { phrase: 'Fais vite. Y a une berline noire qui tourne dans la rue depuis tout à l\'heure.' };
  if (b.nomme === 'metro' && n >= 3) return { phrase: choisir(['Mercure. Comme d\'habitude ?', 'Ta place au bout du comptoir. Personne la veut, elle est près des toilettes.', 'T\'as la tête d\'un type qui a fait quelque chose. Je veux pas savoir. Je sers.']), remise: 0.15 };
  if (n >= 5) return { phrase: choisir(['Comme d\'habitude ?', 'Toi, je te connais. Pas ton nom. Ta tête de nuit.', 'Te revoilà. La maison fait un prix aux fantômes.']), remise: 0.1 };
  return null;
}
// les commerçants qui ont un nom, et ce qu'ils disent
export const PATRONS = {
  metro: { nom: 'Le barman', lignes: ['Ici on ne parle pas politique. On boit politique.', 'Le dernier métro de Tours, il est parti en 1949. Moi je suis resté.', 'La pinte a pris un euro. La Cote dit que c\'est la pluie. La pluie dit rien.'] },
  byzance: { nom: 'Momo', lignes: ['Le Byzance, depuis 1998. La broche tourne depuis 1998. Elle aussi, elle est fatiguée.', 'Ma cote dépend des notes de mes livreurs. Mes livreurs me notent selon la pluie. Il pleut toujours.', 'Je te mets des frites en plus. Pas pour toi. Pour la statistique.'] },
  jeanine: { nom: 'Jeanine', lignes: ['Un ticket ? Ou un rachat de cote au détail ? Dix points, quarante euros. C\'est légal. C\'est ça le pire.', 'J\'ai vendu un gagnant en 2009. Depuis, je vends de l\'espoir au poids.', 'Les rachats au détail, ça sert à rien. Les gens en achètent quand même. Moi aussi, j\'en achète.'] },
  terminus: { nom: 'Le barman du Terminus', lignes: ['Le monsieur en costume au fond paie toujours en liquide. Il te regarde depuis que t\'es entré.', 'Les derniers trains partent sans personne. Les gens restent. C\'est le contraire d\'avant.', 'Je sers les voyageurs. Ici, personne ne voyage. Tout le monde attend.'] }
};

/* ---------- La rue regarde Mercure ---------- */
const BLESSE = ['Monsieur, vous saignez.', 'Faut appeler quelqu\'un ? Non ? D\'accord. Je vous ai pas vu.', 'La pharmacie de garde, c\'est par là. Elle fait pas crédit, mais elle soigne.', 'Mon Dieu. Asseyez-vous. Non, pas sur moi.', 'Vous avez du sang sur la capuche. C\'est le vôtre ?'];
const SUIVI = ['C\'est lui. Celui de l\'alerte.', 'Les drones te cherchent, tu sais ?', 'Passe pas par là, ils sont deux au coin.', 'Je dirai rien. J\'ai rien vu. Je suis aveugle depuis 2021.'];
const TRAQUE = ['Il est armé. Il est armé !', 'Rentre, rentre, rentre.', 'C\'est celui de la télé. Celui de la télé !', 'Laissez-moi passer, j\'ai des enfants !'];
let tBlesse = 0, tRecherche = 0;
function reactions(j) {
  if (j.vehicule || M.scene || crochets.enScene()) return;
  const autour = (r) => M.persos.filter((p) => p.faction === 'civil' && !p.mort && !p.vehicule && !p.mission && !p.nomme && !p.routine && !p.evenement && p.type !== 'commercant' && !p.allonge && Math.hypot(p.x - j.x, p.y - j.y) < r);
  if (j.pv < j.pvMax * 0.3 && M.t - tBlesse > 14) {
    const l = autour(48);
    if (l.length) { tBlesse = M.t; bulle(l[0], choisir(BLESSE)); }
  }
  if (MENACE.niveau >= 1 && M.t - tRecherche > 11) {
    const l = autour(64);
    if (l.length) {
      tRecherche = M.t;
      bulle(l[0], choisir(MENACE.niveau >= 2 ? TRAQUE : SUIVI));
      if (MENACE.niveau >= 3) for (const p of l) if (p.ia && p.ia.mode !== 'fuit') p.ia = { mode: 'fuit', t: 3, danger: { x: j.x, y: j.y } };
    }
  }
}

/* ---------- Les heures des gens qui comptent ---------- */
// où ils sont, selon l'heure : la fourrière jusqu'à 4 h, le quai à 4 h 15, chez elle ensuite
const enTuile = (tx, ty) => ({ x: (tx + OX + 0.5) * TS, y: (ty + OY + 0.5) * TS });
function dedansDe(b, dx = 0, dy = 0) { return b ? { x: (b.x + b.w / 2) * TS + dx, y: (b.y + b.h / 2) * TS + dy } : null; }
function devant(b, d = 16) {
  const e = b && (b.entrees || []).find((p) => p.type === 'entree');
  return e ? { x: e.x + e.axe[0] * d + 12, y: e.y + e.axe[1] * d } : null;
}
const ROUTINES = {
  ivanka: {
    present: () => fait('depanneuse') && ETAT.relations.ivanka > 0 && !ETAT.choix.mortivanka && !ETAT.choix.ivankaPartie && !crochets.compagnons().ivanka && !(M.ivankaScene && !M.ivankaScene.mort && M.persos.includes(M.ivankaScene)),
    ou: (h) => (sortieActive() ? { x: M.sortieIvanka.x, y: M.sortieIvanka.y, quoi: 'elle t\'attend : ' + M.sortieIvanka.nom } : h < 27.75 && lieux.parkingGare ? { x: lieux.parkingGare.x - 24, y: lieux.parkingGare.y + 6, quoi: 'à la fourrière' } : h < 28.6 ? { ...enTuile(117, 29), quoi: 'sur le quai, sous le pont Wilson' } : lieux.appartIvanka ? { x: lieux.appartIvanka.x, y: lieux.appartIvanka.y, quoi: 'chez elle, aux Prébendes' } : null),
    creer: (o) => ajouterPerso({ x: o.x, y: o.y, faction: 'civil', type: 'ivanka', look: LOOKS.ivanka, pv: 180, pvMax: 180, nom: 'Ivanka', vitesse: 52 }),
    parler: (p) => parlerIvanka(p)
  },
  courtier: {
    present: () => fait('horsbilan') && ETAT.choix.traitre !== 'courtier' && !!NOMMES.terminus && !NOMMES.terminus.ferme,
    ou: (h) => (h < 27 ? { ...dedansDe(NOMMES.terminus, 10, 0), quoi: 'au Terminus, près de la gare' } : null),
    creer: (o) => ajouterPerso({ x: o.x, y: o.y, faction: 'civil', type: 'courtier', look: LOOKS.courtier, pv: 90, pvMax: 90, nom: 'Le Courtier' }),
    parler: () => parlerCourtier()
  },
  momo: {
    present: () => fait('tooBig') && !!NOMMES.byzance,
    ou: (h) => (h < 28 ? { ...devant(NOMMES.byzance), quoi: 'devant son kebab fermé' } : null),
    creer: (o) => { const p = ajouterPerso({ x: o.x, y: o.y, faction: 'civil', type: 'passant', look: { ...lookCivil('commercant'), tablier: '#d6d2c8' }, pv: 45, pvMax: 45, nom: 'Momo' }); return p; },
    parler: (p) => crochets.parler([['Momo', choisir(['J\'ai gardé la broche. Je sais pas pourquoi. Elle tourne dans ma cave.', 'Vingt-six ans. Ils ont mis trois jours à me solder. Le recalcul de 4 h 15, tu connais.', 'Je fais des kebabs chez moi, pour les gens de l\'escalier. Sans cote. Sans note. Personne me note, et c\'est bon quand même.', 'Tu viens pour le kebab ? Y a plus de kebab. Y a moi. C\'est moins bien, mais c\'est gratuit.'])]], { sansBandes: true })
  }
};
const routinier = {};
function routines(j, enMission) {
  const h = heureNuit(), e = j.vehicule || j;
  const carte = [];
  for (const [cle, r] of Object.entries(ROUTINES)) {
    let p = routinier[cle];
    if (p && (p.mort || !M.persos.includes(p))) { p = null; delete routinier[cle]; }
    const o = !enMission && r.present() ? r.ou(h) : null;
    if (!o || !Number.isFinite(o.x)) { if (p) { M.persos = M.persos.filter((q) => q !== p); delete routinier[cle]; } continue; }
    if (cle !== 'momo') carte.push({ x: o.x, y: o.y, type: cle, nom: (cle === 'ivanka' ? 'Ivanka, ' : 'Le Courtier, ') + o.quoi });
    // en pleine balade, l'heure peut tourner : elle reste avec lui jusqu'au bout
    if (p && balade && balade.p === p) continue;
    const d = Math.hypot(o.x - e.x, o.y - e.y);
    if (!p && d < 420) {
      p = r.creer(o);
      p.routine = cle; p.ia = { mode: 'immobile', base: { x: o.x, y: o.y } };
      p.parler = r.parler; p.parlerTexte = cle === 'ivanka' ? 'parler à Ivanka' : cle === 'courtier' ? 'parler au Courtier' : 'parler à Momo';
      routinier[cle] = p;
    } else if (p && Math.hypot(p.ia.base ? p.ia.base.x - o.x : 0, p.ia.base ? p.ia.base.y - o.y : 0) > 30) {
      // l'heure a tourné : il change d'endroit ; loin des yeux, il y est déjà
      if (Math.hypot(p.x - e.x, p.y - e.y) > 460) { p.x = o.x; p.y = o.y; p.ia = { mode: 'immobile', base: { x: o.x, y: o.y } }; }
      else if (p.ia.mode !== 'aller') p.ia = { mode: 'aller', cible: { x: o.x, y: o.y }, base: { x: o.x, y: o.y } };
    } else if (p && p.ia.mode === 'aller' && Math.hypot(p.x - o.x, p.y - o.y) < 14) p.ia = { mode: 'immobile', base: { x: o.x, y: o.y } };
    if (p && d > 700) { M.persos = M.persos.filter((q) => q !== p); delete routinier[cle]; }
  }
  M.pnjCarte = carte;
}
export function retirerRoutines() { for (const k of Object.keys(routinier)) { const p = routinier[k]; M.persos = M.persos.filter((q) => q !== p); delete routinier[k]; } }

/* ---------- Ivanka, hors des missions ---------- */
let nuitBalade = -1, nuitCafe = -1, balade = null;
function parlerIvanka(p) {
  if (sortieActive() && Math.hypot(p.x - M.sortieIvanka.x, p.y - M.sortieIvanka.y) < 60) { soiree(p); return; }
  const h = heureNuit(), r = ETAT.relations.ivanka, quai = h >= 27.75 && h < 28.6, chezElle = h >= 28.6;
  const ligne = quai
    ? choisir(['4 h 15. Les riches dorment, les pauvres dorment pas encore. Cinq minutes, la ville est à nous.', 'Baba Rada dit que la Loire emporte les dettes. Elle emporte surtout les vélos.', 'Je viens ici pour rien. C\'est la seule chose gratuite de la nuit.'])
    : chezElle ? choisir(['Baba Rada dort. Parle bas, elle entend tout, même ce qu\'on pense.', 'J\'ai fini. Je sens l\'huile de vidange et le café froid. Si c\'est pour un câlin, va te laver les mains.', 'Les tomates ont pris la pluie. Elles poussent quand même. Tête de mule, comme la vieille.'])
    : fait('liquidateur') ? choisir(['Je cache trois voitures cette nuit. Une famille dort dans la deuxième. Fais pas cette tête.', 'Mon chef m\'a demandé si je te connaissais. J\'ai dit que je connais personne. Il m\'a crue. Il croit tout ce qui l\'arrange.', 'Ils ont mis des drones sur le parking. Ils comptent les voitures. Moi aussi. Je suis plus rapide.'])
    : choisir(['Je bosse. Tu vois pas ? Si, tu vois. Alors dis vite.', 'Une Clio, une Twingo, un camping-car avec un vieux dedans. Ce soir, ils dorment chez Dédé.', 'T\'es venu me voir ou t\'es venu voir la fourrière ? Les deux, ça se fait pas.']);
  const options = [];
  // les réponses passent par la suite du dialogue : une bulle lancée pendant le choix serait avalée
  if (nuitBalade !== ETAT.jour && !balade && !crochets.compagnons().ivanka) options.push({ t: chezElle ? 'Rester un peu sur le palier.' : quai ? 'Marcher le long de la Loire avec elle.' : 'L\'attendre et la raccompagner un bout.', effet: () => commencerBalade(p), suite: [['ivanka', choisir(chezElle ? ['Cinq minutes. Après, la vieille se réveille et elle te fait manger.', 'Assieds-toi sur la marche. Celle-là grince pas.'] : ['Dix minutes. Après je retourne bosser.', 'Allez. Mais tu marches à ma vitesse.', 'Un tour. Un seul.'])]] });
  let paye = false;
  if (quai && nuitCafe !== ETAT.jour) options.push({ t: 'Lui offrir un café du distributeur (2 €).', effet: () => { paye = ETAT.argent >= 2; if (!paye) return; payer(2); nuitCafe = ETAT.jour; relation('ivanka', 2); }, suite: () => [['ivanka', paye ? choisir(['Il est dégueulasse. Merci.', 'Sucré. Comment tu sais que je le prends sucré ?', 'Le meilleur café de Tours, c\'est celui qu\'on t\'offre.']) : 'T\'as même pas deux euros ? Tiens. C\'est moi qui paie. Tu me le rendras jamais.']] });
  options.push({ t: 'Rien. Je passais.', suite: [['ivanka', choisir(['Passe, alors. Mais passe souvent.', 'Menteur.', 'Bien sûr. Comme par hasard.'])]] });
  crochets.parler([{ qui: 'ivanka', question: ligne, options }], { sansBandes: true });
  void r;
}
const PALIER = ['Baba Rada dit que les hommes qui restent sur le palier sont ceux qui n\'osent pas entrer. Elle dit ça de tous les hommes.', 'Tu entends ? C\'est la pluie sur les tomates. Ça me calme. Le reste, rien me calme.', 'Un jour je t\'emmène à Plovdiv. Ou tu m\'emmènes. Ou personne n\'emmène personne et on reste là. C\'est bien aussi, là.'];
const BALADE = [
  'Quand j\'étais petite, je croyais que la Loire allait jusqu\'à la mer Noire. Baba Rada me l\'avait dit. Elle ment très bien.',
  'Tu marches comme un flic. Détends tes épaules. Voilà. Maintenant tu marches comme un voleur. C\'est mieux.',
  'Je rêve d\'une ville où on n\'a pas besoin de cacher sa voiture pour dormir dedans. C\'est pas un grand rêve. C\'est pour ça qu\'il est dur.',
  'Tu sais ce qui me manque ? Le bruit d\'une ville qui dort. Ici, elle fait semblant.',
  'Si tu me dis que tu m\'aimes, je pars. Si tu me le dis pas, je reste. Te trompe pas.',
  'Plovdiv, c\'est la plus vieille ville d\'Europe. Ils ont tout vu. Le Marché, là-bas, ils en riraient.',
  'Tu parles jamais de ta mère. Moi je parle tout le temps de ma grand-mère. On est quittes, si on fait la moyenne.'
];
function commencerBalade(p) {
  nuitBalade = ETAT.jour;
  const palier = heureNuit() >= 28.6;
  balade = { p, palier, fin: M.t + (palier ? 45 : 75), prochaine: M.t + 6, i: Math.floor(H() * BALADE.length), dits: 0, base: { x: p.x, y: p.y } };
  if (!palier) { p.ia = { mode: 'compagnon' }; p.compagnon = true; }
}
function majBalade() {
  if (!balade) return;
  const p = balade.p, j = M.joueur;
  const finie = p.mort || !M.persos.includes(p) || M.t > balade.fin || MENACE.niveau > 0 || j.vehicule || Math.hypot(p.x - j.x, p.y - j.y) > (balade.palier ? 90 : 260);
  if (finie) {
    if (!p.mort && M.persos.includes(p)) {
      if (balade.dits >= 2) { relation('ivanka', 3); bulle(p, choisir(['Bon. J\'y retourne. C\'était bien. Le dis à personne.', 'Merci. Pour rien. Pour la marche.', 'Rentre bien. Et rentre tout court.']), 4); }
      p.compagnon = false; p.ia = { mode: 'aller', cible: balade.base, base: balade.base };
    }
    balade = null;
    return;
  }
  if (M.t > balade.prochaine && !M.scene) {
    balade.prochaine = M.t + 14 + H() * 6;
    const l = balade.palier ? PALIER : BALADE;
    bulle(p, l[balade.i % l.length], 6);
    balade.i++; balade.dits++;
  }
}

/* ---------- Sortir avec Ivanka ---------- */
// on l'appelle, elle donne un endroit ; on y va, elle y est ; une scène se joue, selon où en est l'histoire
const sortieActive = () => !!(M.sortieIvanka && M.t < M.sortieIvanka.jusque);
let nuitSortie = -1;
export function sortiePossible() {
  return ROUTINES.ivanka.present() && ETAT.relations.ivanka >= 35 && nuitSortie !== ETAT.jour && !sortieActive() && heureNuit() < 28.4;
}
export function proposerSortie() {
  if (!pret) preparer();
  const h = heureNuit(), metro = NOMMES.metro, krach = commerces.find((b) => b.sorte === 'boite' && !b.ferme);
  let o;
  if (fait('tooBig') && !fait('trahison') && krach && h >= 23.5) o = { ...dedansDe(krach, 0, 8), nom: 'au Krach', lieu: 'krach', mot: 'Au Krach. Mets autre chose que ton sweat, ou paie le videur. Moi je passe, il me doit une voiture.' };
  else if (!fait('trahison') && fait('quinze') && !fait('tooBig')) o = { ...enTuile(117, 29), nom: 'sous le pont Wilson', lieu: 'quai', mot: 'Sous le pont Wilson. J\'apporte le café. Toi, apporte rien, c\'est mieux.' };
  else if (fait('trahison')) o = { ...enTuile(117, 29), nom: 'sous le pont Wilson', lieu: 'quai', mot: 'Le quai. Viens. J\'ai besoin de te dire un truc, et j\'ai besoin que la Loire l\'entende aussi.' };
  else if (metro && !metro.ferme) o = { ...dedansDe(metro, -6, 6), nom: 'au Dernier Métro', lieu: 'metro', mot: 'Le Dernier Métro, dans vingt minutes. Si t\'es en retard, je bois ta bière.' };
  else o = { ...enTuile(117, 29), nom: 'sous le pont Wilson', lieu: 'quai', mot: 'Tout est fermé. Le quai, alors. Il ferme jamais, le quai.' };
  nuitSortie = ETAT.jour;
  M.sortieIvanka = { ...o, jusque: M.t + 300 };
  M.gps = { x: o.x, y: o.y };
  // si elle était déjà là, à l'autre bout, elle y va : loin des yeux, elle y est déjà
  const p = routinier.ivanka;
  if (p && Math.hypot(p.x - M.joueur.x, p.y - M.joueur.y) > 460) { p.x = o.x; p.y = o.y; p.ia = { mode: 'immobile', base: { x: o.x, y: o.y } }; }
  return o.mot;
}
const SOIREES = {
  debut: (p) => [
    ['?', 'Le Dernier Métro, une table près de la vitre. Ivanka commande deux bières sans demander. Dehors, la pluie fait des barreaux sur la vitrine.'],
    ['ivanka', 'Baba Rada dit qu\'on ne connaît quelqu\'un qu\'après l\'avoir vu manger et perdre. Je t\'ai vu manger.'],
    ['ivanka', 'Pourquoi t\'es revenu à Tours ? Me dis pas « pour ma mère ». Tout le monde revient pour sa mère. C\'est l\'excuse des hommes qui ont fait quelque chose.'],
    { qui: 'mercure', question: 'Pourquoi t\'es revenu ?', options: [
      { t: 'Pour ma mère. C\'est vrai, même si c\'est une excuse.', effet: () => relation('ivanka', 2), suite: [['ivanka', 'D\'accord. Je retiens les deux.']] },
      { t: 'Pour réparer quelque chose que j\'ai cassé.', effet: () => relation('ivanka', 4), suite: [['ivanka', 'Ça, c\'est une vraie réponse. Elle me fait peur, mais c\'est une vraie.']] },
      { t: 'Je sais pas.', effet: () => relation('ivanka', 3), suite: [['ivanka', 'Menteur. Mais un menteur qui baisse les yeux. C\'est déjà ça.']] }
    ] }
  ],
  clio: (p) => [
    ['?', 'Le quai, sous le pont Wilson. Ivanka a apporté deux gobelets et une couverture qui sent le gasoil.'],
    ['ivanka', 'Ce soir j\'ai caché une Clio. Une femme dort dedans avec ses deux gamins. Lundi, sa cote repasse au-dessus de 300, ou la Clio part à la casse pour de vrai.'],
    ['ivanka', 'Je te dis ça parce que t\'as de l\'argent. Je déteste te le dire. Mais je te le dis.'],
    { qui: 'mercure', question: 'La femme de la Clio.', options: [
      ...(ETAT.argent >= 200 ? [{ t: 'Donner 200 € pour elle.', effet: () => { payer(200); relation('ivanka', 5); ETAT.conscience.aumones++; }, suite: [['ivanka', 'Je lui dirai que c\'est un client de la fourrière. Elle croira jamais qu\'un inconnu paie. Moi non plus, d\'ailleurs.']] }] : []),
      { t: 'Tu prends trop de risques pour des inconnus.', effet: () => relation('ivanka', -1), suite: [['ivanka', 'Les inconnus, c\'est des gens dont on connaît pas encore la cote. Toi aussi t\'étais un inconnu.']] },
      { t: 'Rien. Écouter la Loire.', effet: () => relation('ivanka', 2), suite: [['ivanka', 'T\'as raison. Elle, au moins, elle demande rien.']] }
    ] }
  ],
  krach: (p) => [
    ['?', 'Le Krach. Les basses font trembler les verres. Ivanka crie pour se faire entendre, puis elle arrête de crier et se penche.'],
    ['ivanka', 'À la radio ils disent que l\'ancien président de l\'asso a signé quelque chose, il y a trois ans. Ils disent pas ton nom. Ils ont pas besoin.'],
    ['ivanka', 'Je te demande rien. Si un jour tu veux me le dire, je serai là. Si tu veux pas, je serai là aussi. C\'est ça, le problème avec moi.'],
    { qui: 'mercure', question: 'La musique est trop forte pour mentir.', options: [
      { t: 'Je te le dirai. Pas ici.', effet: () => relation('ivanka', 3), suite: [['ivanka', 'Pas ici. D\'accord. Mais pas jamais.']] },
      { t: 'Il y a des choses qu\'on ne dit pas en dansant.', effet: () => relation('ivanka', 1), suite: [['ivanka', 'On dit rien en dansant. C\'est pour ça que les gens dansent.']] },
      { t: 'Danser.', effet: () => relation('ivanka', 4), suite: [['ivanka', 'Tu danses comme un type qui a un secret. Tout le monde danse comme ça, ce soir.']] }
    ] }
  ],
  plovdiv: (p) => [
    ['?', 'Le quai. La pluie s\'est calmée sans s\'arrêter. Ivanka a les mains dans les manches et regarde le pont comme si elle comptait les arches.'],
    ['ivanka', 'Baba Rada a un cousin à Plovdiv. Une chambre, une cour, un figuier. Elle dit qu\'on pourrait partir toutes les deux. Elle dit « toutes les deux » en te regardant.'],
    { qui: 'mercure', question: 'Plovdiv.', options: [
      { t: 'Pars, si c\'est ce que tu veux.', effet: () => relation('ivanka', 2), suite: [['ivanka', 'C\'est pas ce que je veux. C\'est ce qui serait raisonnable. Je suis pas raisonnable, t\'as remarqué.']] },
      { t: 'Reste. Encore un peu.', effet: () => relation('ivanka', 3), suite: [['ivanka', 'Encore un peu. C\'est ce que tout le monde dit, à Tours. Encore un peu de pluie, encore un peu de cote.']] },
      { t: 'Je sais pas ce que je vaux, Ivanka.', effet: () => relation('ivanka', 4), suite: [['ivanka', 'Personne sait. C\'est pour ça qu\'ils ont inventé la cote. Moi je préfère pas savoir. Je préfère te regarder.']] }
    ] }
  ]
};
function soiree(p) {
  const s = M.sortieIvanka;
  M.sortieIvanka = null; M.gps = null;
  const cle = fait('trahison') ? 'plovdiv' : s.lieu === 'krach' ? 'krach' : fait('quinze') ? 'clio' : 'debut';
  const lignes = SOIREES[cle](p);
  // au bar, c'est lui qui paie la tournée s'il peut
  if (s.lieu !== 'quai') { if (ETAT.argent >= 12) payer(12); else lignes.splice(1, 0, ['ivanka', 'C\'est moi qui invite. Note-le quelque part, j\'aime bien qu\'on me doive.']); }
  crochets.parler(lignes, { sansBandes: true });
  crochets.differer(1, () => { const h = heureNuit() + 0.75; M.heure = Math.min(29.9, h) >= 24 ? Math.min(29.9, h) - 24 : h; });
}

/* ---------- Le Courtier, à sa table ---------- */
function parlerCourtier() {
  const lignes = fait('trahison') ? ['Associé. On boit au départ non anticipé de quelqu\'un ? Il y en a toujours un.', 'Le Conseil me paie pour te surveiller, et toi tu me paies pour que je le surveille. J\'appelle ça une position couverte.', 'Je n\'ai pas de compte, donc pas de cote. Pour le Marché, je n\'existe pas. Le soir, ça me fait un peu peur.']
    : fait('tooBig') ? ['Ta signature tremble toujours ? Pardon. Déformation professionnelle.', 'La Duchesse m\'a demandé de tes nouvelles. Je lui ai dit que tu allais bien. Elle a ri. Elle a raison.', 'Je paie toujours en liquide. Le liquide n\'a pas de mémoire. C\'est pour ça que je l\'aime.']
      : ['On a déjà fait affaire, toi et moi. Tu te souviens pas ? Moi si.', 'Assieds-toi. Je t\'offre rien, mais assieds-toi.', 'Tu veux du travail ? J\'ai toujours du travail. Le travail, c\'est ce que les gens comme moi ont en trop.'];
  crochets.parler([['courtier', choisir(lignes)]], { sansBandes: true });
}

/* ---------- La dernière voiture, la musique des bars ---------- */
let courante = null;
function voitureDuJoueur(j) {
  const v = j.vehicule && j.vehicule.conducteur === j ? j.vehicule : null;
  if (v) { courante = v; return; }
  if (!courante) return;
  // il vient d'en descendre : elle reste là où il l'a laissée
  const ancienne = M.derniereVoiture;
  if (ancienne && ancienne !== courante && !ancienne.mienne && !ancienne.gardeMission) ancienne.garde = false;
  if (!courante.mienne && courante.garde && courante !== ancienne) courante.gardeMission = true;
  courante.garde = true;
  M.derniereVoiture = courante;
  courante = null;
}
function sonDesBars(j) {
  const e = j.vehicule || j;
  let meilleur = null, md = 220;
  for (const b of commerces) {
    if (b.ferme || (b.sorte !== 'bar' && b.sorte !== 'boite' && b.sorte !== 'salleJeux')) continue;
    if (M.dedans === b) { meilleur = b; md = 0; break; }
    const c = dedansDe(b), d = Math.hypot(c.x - e.x, c.y - e.y) - Math.max(b.w, b.h) * TS / 2;
    if (d < md) { md = d; meilleur = b; }
  }
  M.sonBar = meilleur ? { vol: M.dedans === meilleur ? 1 : Math.max(0, 1 - md / 220) * 0.7, dedans: M.dedans === meilleur, boite: meilleur.sorte === 'boite' } : null;
}

/* ---------- Le pas du quartier ---------- */
let tQ = 0;
export function majQuartier(dt, enMission) {
  if (!pret) preparer();
  const j = M.joueur;
  if (!j || j.invisible) return;
  voitureDuJoueur(j);
  majBalade();
  tQ -= dt;
  if (tQ <= 0) {
    tQ = 0.5;
    const h = heureNuit();
    // la nuit se vide vers 3 h, et se remplit un peu au petit matin
    M.densiteHeure = h < 25 ? 1.1 : h < 27 ? 0.9 : h < 29 ? 0.6 : 0.75;
    if (!enMission) for (const b of commerces) {
      const s = solde(b), f = s || !ouvertA(b, h);
      if (s !== !!b.solde || f !== !!b.ferme) changer(b, f, s);
    }
    for (const b of commerces) if (b.dernierVerre && (M.dedans !== b || M.t > b.dernierVerre)) { if (M.dedans === b) dehors(b, j); b.dernierVerre = 0; depeupler(b); }
    sonDesBars(j);
    habitudes();
    reactions(j);
    routines(j, enMission);
  }
  // une porte fermée ne s'ouvre pas : on ressort
  const b = M.dedans;
  if (b && b.ferme && !enMission && !b.dernierVerre && commerces.includes(b)) dehors(b, j);
}
bus.on('nuitRecommence', () => { for (const b of commerces) b.dernierVerre = 0; });
// une mission commence : les habitudes s'effacent devant l'histoire (elle crée ses propres personnages)
bus.on('missionLancee', () => { if (balade) { balade.p.compagnon = false; balade = null; } retirerRoutines(); });
