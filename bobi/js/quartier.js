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
import { sorteDebloquee } from './deblocages.js';
import { refuse as portiqueRefuse, texteRefus, SEUILS } from './cote.js';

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
  // les portiques de cote, de chaque côté des portes qui en ont un
  for (const b of commerces) if (SEUILS[b.sorte]) for (const e of b.entrees) if (e.type === 'entree') e.portique = SEUILS[b.sorte];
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
  'Fermé pour dépréciation. Merci pour votre fidélité. Elle n\'a pas été prise en compte dans le calcul.',
  'Local disponible. Loyer indexé sur la cote du quartier. Renseignements : Prébendes Patrimoine.',
  'Liquidation avant fermeture. Les étagères sont à vendre. Le comptoir aussi. Faites une offre.',
  'On a fermé. On a essayé. Merci à ceux qui mettaient cinq étoiles. Les autres, on vous connaît.',
  'Avis de dépréciation n° 4471-B. Établissement radié des commerces actifs. Toute réclamation est irrecevable.',
  'Fermé. Les clés sont chez Maître Brémond, huissier, rue Nationale. Il ouvre à 9 h. Nous, on ne rouvre plus.'
];
function affiche(b) {
  if (b.nomme === 'byzance') return 'Le Byzance. Fermé pour dépréciation. Cote du gérant : 288. Seuil : 300. Note moyenne de nos livreurs : 3,9. Vingt-huit ans. Merci à tous. Pas à tous. La broche reste en vitrine. Momo.';
  return AFFICHES[b.id % AFFICHES.length];
}

const DERNIER_VERRE = [
  'On ferme. Je te mets le dernier, et après, dehors.',
  'C\'est l\'heure. Mes horaires sont dans ma cote, maintenant. Si je ferme tard, je perds des points.',
  'Dernier verre. C\'est pas que je t\'aime bien. C\'est que je veux rentrer.',
  'On baisse le rideau. Finis ton verre, je compte les chaises.',
  'Allez. Y a bien un lit quelque part qui t\'attend. Ou un canapé. Ou une voiture.',
  'Je ferme. Si t\'as nulle part où aller, l\'hôtel de la gare fait des chambres à soixante euros. Moi, je vais me coucher.'
];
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
    if (patron) bulle(patron, s ? choisir(['C\'est fini. Pas pour ce soir : pour de bon. Prends ce que tu veux, ça part à la benne.', 'Ils ont recalculé. C\'est le dernier verre que je sers ici. Je te l\'offre, il est à personne, maintenant.', 'Le courrier est arrivé ce matin. Fermeture. Prends une bouteille, prends-en deux, tout part à la benne.']) : choisir(DERNIER_VERRE), 4.5);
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
    notifier(b.nom || 'Fermé', b.solde ? 'Rideau de fer, cadenas, une affiche scotchée. Ça ne rouvrira pas.' : b.pasEncore ? 'Fermé. Un mot sur la porte : « Réouverture prochaine. » Personne ne t\'en a encore parlé.' : 'Rideau baissé. Ouvre à ' + ecrireHeure(o ? o[0] : 22) + '.');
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
  if (b.nomme === 'metro' && h.n === 3) crochets.differer(0.9, () => { const p = patron(); if (p) bulle(p, choisir(['Toi. Troisième fois. Ici, à la troisième, on a un prénom. Mercure ? Je le note nulle part, t\'inquiète.', 'Troisième fois. À la troisième, je demande le prénom. Mercure. D\'accord. Je l\'écris nulle part, je le retiens.']), 6); });
  else if (h.n === 4) crochets.differer(0.9, () => { const p = patron(); if (p) bulle(p, choisir(['Te revoilà.', 'Encore toi.', 'Ah. Toi.', 'Toujours la même tête de nuit.']), 4); });
  else if (h.n === 8) crochets.differer(0.9, () => { const p = patron(); if (p) bulle(p, choisir(['Ta place est libre. Je l\'ai gardée. Personne la voulait.', 'Huit fois. À ce rythme-là, je vais devoir te faire la conversation.']), 5); });
}
// ce que dit la personne au comptoir avant de servir : null si rien de particulier
export function accueil(b, p) {
  const j = M.joueur, h = (ETAT.habitues || {})[b.id], n = h ? h.n : 0;
  if (MENACE.niveau >= 2) return { refus: true, phrase: choisir(['Pas ce soir. T\'as la moitié du CAC 40 au cul. Ressors par où t\'es venu.', 'Je te sers rien. Ils vont débarquer, et c\'est mon rideau qu\'ils vont casser.', 'Sors. Sors, je te dis. J\'ai des enfants et un bail.', 'Non. Non non non. Pas ici. Va-t\'en, s\'il te plaît.', 'Je t\'ai jamais vu. Tu m\'as jamais vu. La porte est derrière toi.']) };
  if (b.dernierVerre) return { phrase: 'On ferme, je t\'ai dit. Le dernier est pour moi, c\'est tout.', offert: true };
  if (j.pv < j.pvMax * 0.35) return { phrase: choisir(['Tu saignes sur mon carrelage. Assieds-toi deux minutes. L\'eau, je te la fais pas payer.', 'T\'as une tête de constat amiable. Bois ça. C\'est de l\'eau, c\'est gratuit, c\'est bien la seule chose.', 'Mets-toi dans le coin, là. Si quelqu\'un demande, t\'es tombé dans l\'escalier.', 'Bois. Doucement. Et saigne pas sur le comptoir, je viens de le faire.']), soin: 8 };
  if (MENACE.niveau === 1) return { phrase: choisir(['Fais vite. Y a une berline noire qui tourne dans la rue depuis tout à l\'heure.', 'Je te sers, mais tu bois vite. Ils sont deux dehors, dans une voiture qui roule pas.']) };
  if (b.nomme === 'metro' && n >= 3) return { phrase: choisir(['Mercure. Comme d\'habitude ?', 'Ta place au bout du comptoir. Personne la veut, elle est près des toilettes.', 'T\'as la tête d\'un type qui a fait quelque chose. Je veux pas savoir. Je sers.', ...(fait('trahison') ? ['Ils se taisent tous quand t\'entres, t\'as remarqué ? Moi non. Comme d\'habitude ?'] : [])]), remise: 0.15 };
  if (n >= 5) return { phrase: choisir(['Comme d\'habitude ?', 'Toi, je te connais. Pas ton nom. Ta tête de nuit.', 'Te revoilà. La maison fait un prix aux habitués.']), remise: 0.1 };
  // à partir du chapitre IV, la salle réagit quand il entre : elle se tait, ou elle lève son verre
  if (fait('trahison') && b.sorte === 'bar' && H() < 0.5) {
    const sang = (ETAT.conscience.civils || 0) >= 5, dons = (ETAT.conscience.aumones || 0) >= 3;
    if (sang && dons) return { phrase: 'Les gens savent pas quoi penser de toi. Y en a qui se taisent, y en a qui lèvent leur verre. Moi je sers les deux.' };
    if (sang) return { phrase: choisir(['Tu vois ? Ils se sont tous tus quand t\'es entré. Moi je te sers. Mais je te regarde pas.', 'La moitié de la salle est sortie fumer quand t\'as poussé la porte. Il pleut. Ils fument quand même. Qu\'est-ce que tu prends ?']) };
    if (dons) return { phrase: choisir(['Le monsieur du fond veut t\'offrir un verre. T\'as donné à son frère, sous le pont, il paraît. Il a pas de quoi. Il t\'offre l\'intention.', 'Y a des gens ici qui disent que t\'es un type bien. Je les crois pas, mais ça fait plaisir à entendre. Qu\'est-ce que je te sers ?']) };
  }
  return null;
}
// les commerçants qui ont un nom, et ce qu'ils disent
export const PATRONS = {
  metro: { nom: 'Le barman', get lignes() {
    const l = [
      'Qu\'est-ce que je te sers ?',
      'Ici on parle pas de cote. Y a un pot sur le comptoir pour ceux qui en parlent. Un euro. Le pot est plein.',
      'Y a jamais eu de métro à Tours. Le premier patron trouvait que ça faisait Paris. J\'ai gardé le nom, ça coûtait moins cher que l\'enseigne.',
      'La pinte a pris un euro. Le fournisseur dit que c\'est la pluie. La pluie dit rien.',
      'La table du fond, c\'est le billard. Elle penche vers la porte. Les habitués visent la porte.',
      'Je ferme à cinq heures et demie, je rouvre à six heures du soir. Entre les deux, je dors. Je crois.',
      'Le vouvray est bon ce mois-ci. Il est bon tous les mois. Je dis ça pour faire la conversation.',
      'Les étudiants de Plumereau arrivent après minuit, quand ils ont plus un rond ailleurs. Je leur sers de l\'eau. Ils chantent quand même.'
    ];
    if (fait('tooBig')) l.push('Momo venait prendre son café ici à six heures, avant d\'ouvrir. Il vient plus. Je lui garde sa tasse. Je sais pas pourquoi.');
    if (fait('contreMarche') && !fait('blackMonday')) l.push('Deux de la Conformité sont passés. Ils m\'ont montré une photo. J\'ai dit que je voyais mal de loin. Je vois très bien de loin.');
    if (fait('blackMonday')) l.push('Le Marché est en panne, paraît. Les gens rient pour rien, ce soir. J\'avais oublié ce bruit-là.');
    return l;
  } },
  byzance: { nom: 'Momo', get lignes() {
    const l = [
      'Le Byzance, depuis 1998. La broche tourne depuis 1998. Moi aussi je tourne. Moins vite.',
      'Ma cote dépend des notes de mes livreurs. Et les clients notent mes livreurs selon la pluie. Il pleut. Tu vois le problème.',
      'Je te mets des frites en plus. Pas pour toi. Si tu mets cinq étoiles, je tiens une semaine de plus.',
      'Un livreur m\'a mis deux étoiles parce que la sauce avait coulé dans son sac. Il pleuvait. La sauce aussi, elle a le droit de couler.',
      'Mon fils fait une école de commerce à Nantes. Il m\'a fait un tableur. Dans le tableur, je ferme en mars.',
      'Sauce blanche, harissa, ou les deux ? Les deux, c\'est le dernier luxe de la rue.',
      'Je me souviens de toi. Tu venais le vendredi avec ta mère, une barquette de frites pour deux. Tu piquais les miennes par-dessus le comptoir.',
      'L\'affiche, là : « Note moyenne : 4,1 ». Je la regarde plus que la photo de mes enfants. Ils m\'en veulent pas. Ils la regardent aussi.'
    ];
    if (fait('depanneuse')) l.push('La Conformité est passée cet après-midi. Ils ont mesuré la broche. Je sais pas pourquoi ils mesurent la broche. Personne sait.');
    return l;
  } },
  jeanine: { nom: 'Jeanine', get lignes() {
    const l = [
      'Un ticket ? Ou un rachat de cote au détail ? Dix points, quarante euros. C\'est légal. C\'est ça le pire.',
      'Bonsoir mon grand. Et avec ceci ?',
      'J\'ai vendu un gagnant en 2009. Quarante mille euros. Il est revenu tout perdre ici en 2010. Il me dit toujours bonjour, il est gentil.',
      'Les rachats au détail, ça repart à 4 h 15, ça sert à rien. Les gens en achètent quand même. Moi aussi, le dimanche. Et avec ceci ?',
      'Tabac, presse, loto, colis, et maintenant la cote. Bientôt ils vont me demander de faire les enterrements.',
      'Mon mari dit que je vends de l\'espoir au détail. Il me dit ça avec sa bière. C\'est moi qui la paie, la bière.',
      'Bernard, au fond, il gratte depuis six heures du soir. Il a gagné quatre euros. Il les a regrattés. Et avec ceci ?',
      'Les étudiants prennent des feuilles et un ticket. Le ticket pour la chance, les feuilles pour quand ils ont perdu.'
    ];
    if (fait('depanneuse')) l.push('Tours Performance m\'a envoyé des affiches : « Rachetez votre cote chez votre buraliste. » J\'en ai collé une. Au-dessus des préservatifs.');
    if ((ETAT.rachatsDetail || 0) >= 3) l.push('Encore toi. Je devrais pas te vendre ça. Je te le vends quand même. C\'est mon métier, de vendre ce que je devrais pas.');
    if (fait('blackMonday')) l.push('Depuis cette nuit, plus personne achète de rachats. J\'ai trois cartons de stock. Je vais les donner aux gamins pour faire des avions.');
    return l;
  } },
  terminus: { nom: 'Le barman du Terminus', get lignes() {
    const l = [
      'Le dernier TER arrive à 23 h 15, avec trois heures de retard. Tous les soirs, trois heures. On devrait changer l\'horaire, ce serait plus honnête.',
      'Les gens qui viennent ici attendent un train, ou attendent que ça passe. Ils boivent la même chose.',
      'Le TGV pour Paris part de Saint-Pierre-des-Corps. Tout ce qui compte part de Saint-Pierre. Ici, on a la navette.',
      'On ferme à trois heures. Après, des gens dorment sur le parvis avec leurs valises. Les valises, c\'est pour faire croire qu\'ils partent.',
      'Un café ? Il est réchauffé. Après minuit, tous les cafés sont réchauffés. Moi, au moins, je le dis.',
      'J\'ai vu partir des gens pour toujours. La plupart reviennent. Ils ont tous la même tête en descendant du train. La tienne, à peu près.'
    ];
    if (fait('horsbilan') && ETAT.choix.traitre !== 'courtier') l.push('Le monsieur en costume, au fond, il paie toujours en liquide. Il te regarde depuis que t\'es entré. Moi je regarde rien, c\'est mon métier.');
    if (ETAT.choix.traitre === 'courtier') l.push('Le monsieur du fond vient plus. Il me devait trois cafés. Il les paiera pas, je crois. Je les ai rayés.');
    return l;
  } }
};

/* ---------- La rue regarde Mercure ---------- */
const BLESSE = [
  'Monsieur, vous saignez.',
  'Faut appeler quelqu\'un ? Non ? D\'accord, je vous ai pas vu.',
  'La pharmacie de garde, c\'est par là, elle fait pas crédit, mais elle recoud.',
  'Oh mon Dieu, asseyez-vous, non, pas sur moi.',
  'T\'as du sang sur la capuche, c\'est le tien ?',
  'Faut pas rester comme ça, hein, faut pas rester comme ça.',
  'Appuie dessus, appuie fort, c\'est ce qu\'ils disent dans les films.',
  'Je vous donnerais bien mon écharpe, mais c\'est ma femme qui l\'a tricotée.',
  'Tu vas pas mourir devant chez moi, hein, j\'ai lavé le palier hier.',
  'Y a plus d\'urgences, mon grand, ils les ont fermées. Faut tenir jusqu\'au matin.'
];
// suivi de loin, puis traqué ; quand la radio a donné son nom, la rue le reconnaît
const REGARDS = {
  get suivi() {
    const l = [
      'Y a une berline noire qui te suit depuis la place, tu sais ?',
      'Passe pas par là, ils sont deux au coin.',
      'Je dirai rien, j\'ai rien vu, je suis myope depuis 2021.',
      'Mets ta capuche, non, enlève-la, je sais pas, fais quelque chose.',
      'Ils ont ta photo sur leur tablette, je l\'ai vue, t\'es mal pris dessus.',
      'Les drones tournent au-dessus des Halles, je dis ça pour rien.',
      'C\'est toi qu\'ils cherchent ? Moi je cherche personne, hein.',
      'Change de rue, change de tête, change de quelque chose.'
    ];
    if (fait('contreMarche') && !fait('blackMonday')) l.push('C\'est lui, l\'actif Mercure, celui de la radio.', 'Il paraît que tu vaux une fortune, toi, fais gaffe qu\'on te vende pas.');
    return l;
  },
  get traque() {
    const l = [
      'Il est armé, il est armé !',
      'Rentre, rentre, rentre !',
      'Laissez-moi passer, j\'ai des enfants !',
      'Ils vont tirer, couchez-vous !',
      'Pas par ici, va-t\'en d\'ici !',
      'Mon Dieu, mais ils sont combien ?',
      'Ferme la porte, Josiane, ferme la porte !'
    ];
    if (fait('contreMarche') && !fait('blackMonday')) l.push('C\'est celui de la radio, l\'actif !', 'Y a une prime sur lui, une prime !');
    return l;
  }
};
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
      bulle(l[0], choisir(MENACE.niveau >= 2 ? REGARDS.traque : REGARDS.suivi));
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
    parler: (p) => crochets.parler([['Momo', choisir([
      'J\'ai laissé la broche dans la vitrine. Elle tourne plus. Je viens la regarder le soir. Je sais pas pourquoi. Si. Je sais.',
      'Vingt-huit ans. Ils ont mis trois nuits à me déprécier. Le recalcul de 4 h 15, tu connais.',
      'Je fais des kebabs chez moi, pour les gens de l\'escalier. Sans note. Personne me note. Et c\'est meilleur, je te jure, c\'est meilleur.',
      'Tu viens pour le kebab ? Y a plus de kebab. Y a moi. C\'est moins bien, mais c\'est gratuit.',
      'Mon fils m\'a appelé de Nantes. Il dit que le tableur avait raison. Il avait l\'air content que le tableur ait raison. Je lui en veux pas. Un peu.',
      'Les livreurs passent encore devant. Ils regardent le rideau. Ils sont aussi perdus que moi. Eux, au moins, ils ont un vélo.',
      'La Conformité a posé un scellé sur la porte. Il est mieux fait que mon enseigne. Ils ont des moyens, eux.',
      'Paraît qu\'une franchise de la Tour va ouvrir à la place. Ils ont déjà cinq étoiles. Ils ont même pas ouvert.',
      ...(fait('blackMonday') ? ['Le Marché est tombé cette nuit ? Alors je rouvre. Non. Je sais pas. Et s\'il revient ?'] : [])
    ])]], { sansBandes: true })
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
  const c = ETAT.choix, l = [];
  if (quai) l.push(
    '4 h 15. Les riches dorment, les pauvres dorment pas encore. Cinq minutes, la ville est à nous.',
    'Baba Rada dit que la Loire emporte les dettes. Elle emporte surtout des vélos. J\'en ai compté trois cette semaine.',
    'Je viens ici pour rien. C\'est la seule chose gratuite de la nuit, le rien.',
    'Regarde pas ton téléphone. C\'est l\'heure du recalcul. Moi je regarde la Loire. Elle a pas de cote, elle.');
  else if (chezElle) {
    l.push(
      'Baba Rada dort. Parle bas, elle entend tout, même ce qu\'on pense.',
      'J\'ai fini. Je sens l\'huile de vidange et le café froid. Si c\'est pour un câlin, lave-toi les mains d\'abord. Moi aussi.',
      'Les tomates ont pris la pluie. Elles poussent quand même. Têtes de mule, comme la vieille.',
      'La voisine du dessous a tapé au plafond parce que je chantais. Je chantais pas. Je jurais en bulgare. Ça s\'entend pareil.');
    if (c.vivreIvanka) l.push('T\'as tes clés ? Tu les as jamais. Je laisse la porte ouverte, du coup. Si on se fait cambrioler, c\'est ta faute.');
    if (fait('quinze') && c.odile === 'cachee') l.push('Ta mère et Baba se sont engueulées sur la façon de couper les poivrons. Elles ont fini par rire. En deux langues. Je suis allée me coucher.');
  } else if (fait('liquidateur')) l.push(
    'Je cache trois voitures cette nuit. Une famille dort dans la deuxième. Fais pas cette tête.',
    'Mon chef m\'a demandé si je te connaissais. J\'ai dit que je connais personne. Il m\'a crue. Il croit tout ce qui l\'arrange.',
    'Ils ont mis des drones sur le parking. Ils comptent les voitures. Moi aussi. Je suis plus rapide.');
  else {
    l.push(
      'Je bosse. Tu vois pas ? Si, tu vois. Alors dis vite.',
      'Une Clio, une Twingo, un camping-car avec un vieux monsieur dedans. Ce soir, ils dorment chez Dédé.',
      'T\'es venu me voir ou t\'es venu voir la fourrière ? Les deux, ça se fait pas.',
      'Mon chef compte les voitures tous les soirs. Il compte mal. Je l\'aide à compter mal.');
    if (c.ivanka1 === 'menace') l.push('Toi. Tu viens chercher quoi, cette fois ? Ta voiture va bien. Moi aussi, merci de pas demander.');
  }
  if (c.aveuIvanka === 'dit') l.push('Ce que tu m\'as dit dans la voiture, j\'y pense en enlevant des voitures. Ça va plus vite. J\'ai la rage, ça aide.');
  else if (c.aveuIvanka === 'ment') l.push('Ça va. Je t\'en veux pas. Je te crois plus, c\'est tout. C\'est pas pareil.');
  const ligne = choisir(l);
  const options = [];
  // les réponses passent par la suite du dialogue : une bulle lancée pendant le choix serait avalée
  if (nuitBalade !== ETAT.jour && !balade && !crochets.compagnons().ivanka) options.push({ t: chezElle ? 'Rester un peu sur le palier.' : quai ? 'Marcher le long de la Loire avec elle.' : 'L\'attendre et la raccompagner un bout.', effet: () => commencerBalade(p), suite: [['ivanka', choisir(chezElle ? ['Cinq minutes. Après, la vieille se réveille et elle te fait manger.', 'Assieds-toi sur la marche. Celle-là grince pas.', 'Si Baba ouvre la porte, tu dis que t\'es le plombier. Elle te croira pas. Elle aime bien qu\'on essaie.'] : ['Dix minutes. Après je retourne bosser.', 'Allez. Mais tu marches à ma vitesse.', 'Un tour. Un seul. Et tu parles pas de la cote.'])]] });
  let paye = false;
  if (quai && nuitCafe !== ETAT.jour) options.push({ t: 'Lui offrir un café du distributeur (2 €).', effet: () => { paye = ETAT.argent >= 2; if (!paye) return; payer(2); nuitCafe = ETAT.jour; relation('ivanka', 2); }, suite: () => [['ivanka', paye ? choisir(['Il est dégueulasse. Merci.', 'Sucré. Comment tu sais que je le prends sucré ? Me dis pas. Je veux pas savoir.', 'Le distributeur du quai fait le pire café de Tours. C\'est pour ça que je viens.']) : 'T\'as même pas deux euros ? Tiens. C\'est moi qui paie. Tu me le rendras jamais, je te connais.']] });
  options.push({ t: 'Rien. Je passais.', suite: [['ivanka', choisir(['Passe, alors. Mais passe souvent.', 'Menteur.', 'Bien sûr. Comme par hasard.', 'Personne passe par ici. Mais d\'accord.'])]] });
  crochets.parler([{ qui: 'ivanka', question: ligne, options }], { sansBandes: true });
  void r;
}
const PALIER = [
  'Baba Rada dit que les hommes qui restent sur le palier sont ceux qui osent pas entrer. Elle dit ça de tous les hommes.',
  'Tu entends ? C\'est la pluie sur les tomates. Ça me calme. Le reste, rien me calme.',
  'Un jour je t\'emmène à Plovdiv. Ou tu m\'emmènes. Ou personne emmène personne et on reste là. C\'est bien aussi, là.',
  'Elle ronfle. Tu l\'entends ? Quatre-vingt-trois ans, et elle ronfle comme une dépanneuse.',
  'Assieds-toi plus près. La marche est froide. C\'est pour ça. C\'est que pour ça.',
  'Le voisin d\'en face nous regarde par l\'œilleton. Fais-lui coucou. Non, fais pas coucou, il va appeler quelqu\'un.'
];
const BALADE = [
  'Quand j\'étais petite, je croyais que la Loire allait jusqu\'à la mer Noire. Baba Rada me l\'avait dit. Elle ment très bien.',
  'Tu marches comme un flic. Détends tes épaules. Voilà. Maintenant tu marches comme un voleur. C\'est mieux.',
  'Je rêve d\'une ville où on a pas besoin de cacher sa voiture pour dormir dedans. C\'est pas un grand rêve. C\'est pour ça qu\'il m\'énerve.',
  'Si tu me dis que tu m\'aimes, je pars. Si tu me le dis pas, je reste. Te trompe pas.',
  'Plovdiv, c\'est la plus vieille ville d\'Europe. Ils ont tout vu. Le Marché, là-bas, ils le mettraient dans un musée, à côté des Romains.',
  'Tu parles jamais de ta mère. Moi je parle tout le temps de ma grand-mère. On est quittes, si on fait la moyenne.',
  'Baba dit qu\'il faut jamais faire confiance à un homme qui a des chaussures propres. Montre les tiennes. Bon. Ça va.',
  'Le boulanger de la rue Colbert me garde ses invendus. Je les donne aux gens des voitures. Il le sait. Il en met plus.',
  'Arrête de regarder derrière toi. Si quelqu\'un nous suit, je le verrai avant toi. Je fais ça toute la nuit, avec les voitures.',
  'Le pont Wilson s\'est cassé en deux en 1978. Baba dit que c\'est parce que personne l\'aimait. Elle dit ça des ponts et des hommes.',
  'Raconte un truc. N\'importe quoi. Pas la pluie, pas la cote. Un truc de quand t\'étais petit.',
  'La nuit j\'aime bien les vitrines éteintes. On voit son reflet. Le jour, on voit les prix.'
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
  else if (fait('trahison')) o = { ...enTuile(117, 29), nom: 'sous le pont Wilson', lieu: 'quai', mot: 'Le quai, sous le pont Wilson. Viens. J\'ai un truc à te dire, et je le dis pas au téléphone.' };
  else if (metro && !metro.ferme) o = { ...dedansDe(metro, -6, 6), nom: 'au Dernier Métro', lieu: 'metro', mot: 'Le Dernier Métro, dans vingt minutes. Si t\'es en retard, je bois ta bière.' };
  else o = { ...enTuile(117, 29), nom: 'sous le pont Wilson', lieu: 'quai', mot: 'Tout est fermé. Le quai, alors. Le quai ferme jamais.' };
  nuitSortie = ETAT.jour;
  M.sortieIvanka = { ...o, jusque: M.t + 300 };
  M.gps = { x: o.x, y: o.y };
  // si elle était déjà là, à l'autre bout, elle y va : loin des yeux, elle y est déjà
  const p = routinier.ivanka;
  if (p && Math.hypot(p.x - M.joueur.x, p.y - M.joueur.y) > 460) { p.x = o.x; p.y = o.y; p.ia = { mode: 'immobile', base: { x: o.x, y: o.y } }; }
  return o.mot;
}
const SOIREES = {
  debut: (p, s) => {
    const l = [
      ['?', s && s.lieu === 'quai' ? 'Le quai, sous le pont Wilson. Tout le reste est fermé. Ivanka a apporté deux canettes tièdes et s\'assoit sur le muret comme sur un tabouret de bar.' : 'Le Dernier Métro, une table près de la vitre. Ivanka commande deux bières sans demander. Dehors, la pluie raye la vitrine.'],
      ['ivanka', 'Baba Rada dit qu\'on connaît quelqu\'un quand on l\'a vu manger et perdre. Je t\'ai jamais vu manger. Perdre, je sais pas encore.']
    ];
    if (ETAT.choix.ivanka1 === 'menace') l.push(['ivanka', 'La fourrière, je l\'ai pas oubliée. Je suis là quand même. Me demande pas pourquoi, je me le demande assez.']);
    l.push(
      ['ivanka', 'Pourquoi t\'es revenu à Tours ? Me dis pas « pour ma mère ». Tout le monde revient pour sa mère. C\'est l\'excuse des hommes qui ont fait quelque chose.'],
      { qui: 'mercure', question: 'Pourquoi t\'es revenu ?', options: [
        { t: 'Pour ma mère. C\'est vrai, même si c\'est une excuse.', effet: () => relation('ivanka', 2), suite: [['ivanka', 'D\'accord. Je note les deux. La vérité et l\'excuse.']] },
        { t: 'Pour réparer un truc que j\'ai cassé.', effet: () => relation('ivanka', 4), suite: [['ivanka', 'Ça, c\'est une vraie réponse. Elle me fait un peu peur, mais c\'est une vraie.']] },
        { t: 'Je sais pas.', effet: () => relation('ivanka', 3), suite: [['ivanka', 'Menteur. Mais un menteur qui baisse les yeux. C\'est déjà ça. Bois.']] }
      ] });
    return l;
  },
  clio: (p, s) => {
    const c = ETAT.choix, auBar = s && s.lieu !== 'quai';
    const l = [['?', auBar ? 'Le Dernier Métro, presque vide. Ivanka garde son blouson de la fourrière. Elle tourne sa bière sans la boire.' : 'Le quai, sous le pont Wilson. Ivanka a apporté deux gobelets et une couverture qui sent le gasoil.']];
    // le 15 est passé : elle sait ce qui est arrivé à Odile
    if (c.odile === 'cachee') l.push(['ivanka', 'Ta mère dort chez nous. Elle a repris tous les pantalons de Baba en une soirée, sans demander. Baba Rada est jalouse. Elle le dira jamais.']);
    else if (c.odile === 'rachetee') l.push(['ivanka', 'Ta mère est rachetée, j\'ai su. Douze mille. Je te demande pas d\'où. Je te le demanderai. Pas ce soir.']);
    else if (c.odile === 'combat') l.push(['ivanka', 'On m\'a raconté le 15. Les coups de feu en bas de la tour, devant ta mère. Je suis venue quand même. Je sais pas encore pourquoi.']);
    else if (c.odile === 'foyer') l.push(['ivanka', 'Ta mère est au foyer. J\'y suis passée. Elle m\'a demandé si tu mangeais. J\'ai menti. J\'ai dit oui.']);
    l.push(
      ['ivanka', 'Ce soir j\'ai caché une Clio. Une femme dort dedans avec ses deux gamins. Lundi, sa cote repasse au-dessus de 300, ou la Clio part à la casse pour de vrai.'],
      ['ivanka', 'Je te dis ça parce que t\'as de l\'argent. Je déteste te le dire. Mais je te le dis.'],
      { qui: 'mercure', question: 'La femme de la Clio.', options: [
        ...(ETAT.argent >= 200 ? [{ t: 'Donner 200 € pour elle.', effet: () => { payer(200); relation('ivanka', 5); ETAT.conscience.aumones++; }, suite: [['ivanka', 'Je lui dirai que c\'est un client de la fourrière qui a eu des remords. Elle croira jamais qu\'un inconnu paie. Moi non plus, d\'ailleurs.']] }] : []),
        { t: 'Tu prends trop de risques pour des inconnus.', effet: () => relation('ivanka', -1), suite: [['ivanka', 'Les inconnus, c\'est des gens dont tu connais pas encore la cote. Toi aussi, t\'étais un inconnu. Tu l\'es encore un peu.']] },
        { t: auBar ? 'Rien. Boire avec elle.' : 'Rien. Écouter la Loire.', effet: () => relation('ivanka', 2), suite: [['ivanka', auBar ? 'T\'as raison. Bois. Moi je parle trop quand je suis fatiguée.' : 'T\'as raison. Elle, au moins, elle demande rien.']] }
      ] });
    return l;
  },
  krach: () => {
    const c = ETAT.choix, sait = c.aveuIvanka === 'dit';
    const l = [['?', 'Le Krach. Les basses font trembler les verres. Ivanka crie pour se faire entendre, puis elle arrête de crier et se penche.']];
    if (sait) l.push(['ivanka', 'Ce que tu m\'as dit dans la voiture, j\'y pense tout le temps. Ce soir, j\'ai pas envie d\'y penser. Ce soir, tu danses mal et je me moque de toi.']);
    else if (c.aveuIvanka === 'ment' || c.aveuIvanka === 'tait') l.push(['ivanka', 'Dans la voiture, t\'as rien dit. Ou t\'as menti, c\'est pareil. Je suis venue quand même. Je sais pas ce que ça dit de moi.'], ['ivanka', 'Danse. Au moins, quand tu danses, tu mens pas. Tu danses mal, mais tu mens pas.']);
    else if (fait('contreMarche')) l.push(['ivanka', 'À la radio, ils t\'appellent « ancien président de l\'association ». Ils disent pas ce que t\'as fait. Ils ont pas besoin, on dirait.'], ['ivanka', 'Je te demande rien. Si un jour tu veux me le dire, je serai là. Si tu veux pas, je serai là aussi. C\'est ça, le problème avec moi.']);
    else l.push(['ivanka', 'T\'as une tête d\'enterrement depuis trois jours. Je demande pas. Je danse. Toi aussi, tu vas danser.'], ['ivanka', 'Un jour tu me diras ce que tu portes sur le dos. Pas ce soir. Ce soir, c\'est trop fort pour mentir, alors tais-toi.']);
    l.push({ qui: 'mercure', question: sait ? 'Elle sait. Elle est venue quand même.' : 'La musique est trop forte pour mentir.', options: [
      { t: sait ? 'Merci d\'être là.' : 'Je te le dirai. Pas ici.', effet: () => relation('ivanka', 3), suite: [['ivanka', sait ? 'Me remercie pas. Je suis là pour la musique. Un peu pour toi. Surtout pour la musique.' : 'Pas ici. D\'accord. Mais pas jamais.']] },
      { t: 'Il y a des choses qu\'on ne dit pas en dansant.', effet: () => relation('ivanka', 1), suite: [['ivanka', 'On dit rien en dansant. C\'est pour ça que les gens dansent.']] },
      { t: 'Danser.', effet: () => relation('ivanka', 4), suite: [['ivanka', 'Tu danses comme un type qui a un secret. Tout le monde danse comme ça, ce soir. T\'es dans la moyenne. Pour une fois.']] }
    ] });
    return l;
  },
  plovdiv: () => {
    const c = ETAT.choix;
    const l = [['?', 'Le quai. La pluie s\'est calmée sans s\'arrêter. Ivanka a les mains dans les manches et regarde le pont comme si elle comptait les arches.']];
    if (c.sacha === 'tue') l.push(['ivanka', 'Sacha. Je le connaissais pas. Je sais juste qu\'il avait une mère. Je pense à elle tout le temps. Pas à lui. À elle.']);
    else if (c.sacha === 'parti') l.push(['ivanka', 'Ton ami Sacha est parti avec sa mère, il paraît. Des gens qui partent, ça existe. Je savais pas que c\'était possible, ici.']);
    l.push(
      ['ivanka', 'Baba Rada a un cousin à Plovdiv. Une chambre, une cour, un figuier. Elle dit qu\'on pourrait partir toutes les deux. Elle dit « toutes les deux » en te regardant.'],
      { qui: 'mercure', question: 'Plovdiv.', options: [
        { t: 'Pars, si c\'est ce que tu veux.', effet: () => relation('ivanka', 2), suite: [['ivanka', 'C\'est pas ce que je veux. C\'est ce qui serait raisonnable. Je suis pas raisonnable, t\'as remarqué.']] },
        { t: 'Reste. Encore un peu.', effet: () => relation('ivanka', 3), suite: [['ivanka', 'Encore un peu. C\'est ce que tout le monde dit, à Tours. Encore un peu de pluie, encore un peu de cote. Bon. Encore un peu.']] },
        { t: 'Je sais pas ce que je vaux, Ivanka.', effet: () => relation('ivanka', 4), suite: [['ivanka', 'Personne sait. C\'est pour ça qu\'ils ont inventé la cote. Moi je préfère pas savoir. Je préfère te regarder.']] }
      ] });
    return l;
  }
};
function soiree(p) {
  const s = M.sortieIvanka;
  M.sortieIvanka = null; M.gps = null;
  const cle = fait('trahison') ? 'plovdiv' : s.lieu === 'krach' ? 'krach' : fait('quinze') ? 'clio' : 'debut';
  const lignes = SOIREES[cle](p, s);
  // au bar, c'est lui qui paie la tournée s'il peut
  if (s.lieu !== 'quai') { if (ETAT.argent >= 12) payer(12); else lignes.splice(1, 0, ['ivanka', 'C\'est moi qui invite. Note-le quelque part, j\'aime bien qu\'on me doive.']); }
  crochets.parler(lignes, { sansBandes: true });
  crochets.differer(1, () => { const h = heureNuit() + 0.75; M.heure = Math.min(29.9, h) >= 24 ? Math.min(29.9, h) - 24 : h; });
}

/* ---------- Le Courtier, à sa table ---------- */
function parlerCourtier() {
  const c = ETAT.choix, l = [];
  if (fait('trahison')) {
    l.push(
      'Associé. On boit au départ non anticipé de quelqu\'un ? Il y en a toujours un dans la semaine.',
      ...(fait('ennemi') ? [] : ['Le Conseil me paie pour te surveiller. Toi, tu me paies rien, et je te surveille quand même. Par affection. Ou par habitude, je confonds.']),
      'Le Marché me voit pas, ou il me voit mal. Je sais plus lequel des deux me fait le plus peur. Le soir, surtout. Le matin, ça passe.');
    if (fait('ennemi')) {
      if (c.allie === 'courtier' && c.pacte === 'parole') l.push('Tu as tenu parole. Je ne m\'en remets pas. Je suis allé voir un médecin, il m\'a dit que c\'était de l\'émotion. Il me l\'a facturée.');
      else if (c.acte === 'achete') l.push('Tu m\'as racheté ta propre signature. Meilleure affaire de ma carrière. De la tienne aussi, peut-être. On verra à la clôture.');
      else if (c.acte === 'refuse') l.push('Le papier dort dans mon coffre. Tu sais lequel. Je le regarde le soir, comme une photo de famille.');
    }
  } else if (fait('tooBig')) {
    l.push(
      'Ta signature tremble toujours ? Pardon. Déformation professionnelle.',
      'La Duchesse m\'a demandé de tes nouvelles. Je lui ai dit que tu allais bien. Elle a ri. Elle a raison, en général.',
      'Je paie toujours en liquide. Le liquide n\'a pas de mémoire. Moi si, mais je la loue.',
      'Les gens comme moi survivent à tout parce qu\'on appartient à personne. Toi, tu appartiens à trop de monde. C\'est un problème de diversification.');
    if (fait('contreMarche')) l.push('Il y a une OPA sur ta tête, associé. Tu vaux de l\'argent, maintenant. Félicitations. Et ne t\'assois jamais dos à la porte. Ah, mais tu t\'assois jamais dos à la porte. On t\'a bien appris.');
  } else {
    l.push(
      'On a déjà fait affaire, toi et moi. Ça te revient ? Non ? Ça viendra.',
      'Assieds-toi. Je t\'offre rien, mais assieds-toi. S\'asseoir, c\'est encore gratuit. Je me renseigne.',
      'Tu veux du travail ? J\'ai toujours du travail. Le travail, c\'est ce que les gens comme moi ont en trop, et les gens comme toi en pas assez.',
      'Associé ! Tu bois quoi ? Je demande pour savoir. Je paie pas.',
      'Je vis en liquide. Pas de compte, pas de carte, pas de cote. Pour le Marché, je suis une erreur d\'arrondi. C\'est très confortable. La plupart du temps.',
      'J\'aime bien le Terminus. Les gens attendent des trains qui viennent pas. Ça les rend accommodants.');
    if (c.sablier === 'paye') l.push('Le banquier. Tu l\'as laissé partir contre vingt mille. Moi j\'aurais demandé trente. Tu négocies comme un poète, associé.');
    else if (c.sablier === 'tue') l.push('Le banquier, proprement. Mon client est ravi. Il ne te remerciera pas, il n\'existe pas, mais il est ravi.');
  }
  if (fait('blackMonday')) l.push('Le Marché a perdu quarante pour cent cette nuit. Moi, rien. Tout ce que j\'ai est en liquide, dans la doublure. Pour une fois, je suis le seul riche de Tours.');
  crochets.parler([['courtier', choisir(l)]], { sansBandes: true });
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
      const s = solde(b), pasEncore = !sorteDebloquee(b.sorte), f = s || pasEncore || !ouvertA(b, h);
      b.pasEncore = pasEncore;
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
  // un portique lit la cote à l'entrée : en dessous du seuil, on ressort (jamais pendant une mission)
  else if (b && !enMission && !b.dernierVerre && commerces.includes(b)) { const s = portiqueRefuse(b, j); if (s) refouler(b, j, s); }
}
let tPortique = 0;
function refouler(b, j, s) {
  const e = (b.entrees || []).find((p) => p.type === 'entree');
  if (!e) return;
  const c = j.vehicule || j;
  c.x = e.x + e.axe[0] * 10; c.y = e.y + e.axe[1] * 10;
  if (c.vx !== undefined) { c.vx = 0; c.vy = 0; }
  e.portiqueRouge = M.t + 1.5;
  if (M.t - tPortique > 4) { tPortique = M.t; notifier(b.nom || 'Portique', texteRefus(b, s), { duree: 7000 }); }
}
bus.on('nuitRecommence', () => { for (const b of commerces) b.dernierVerre = 0; });
// une mission commence : les habitudes s'effacent devant l'histoire (elle crée ses propres personnages)
bus.on('missionLancee', () => { if (balade) { balade.p.compagnon = false; balade = null; } retirerRoutines(); });
