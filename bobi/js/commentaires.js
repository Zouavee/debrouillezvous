/* Les compagnons commentent ce que Mercure fait vraiment : sa conduite, son argent, sa violence, ses habitudes,
   les poursuites, les combats, les échecs, l'attente, les bars. Ivanka, l'Architecte, l'allié du chapitre IV
   (le Liquidateur ou le Courtier), l'Architecte quand on rentre au Garage 15, et Mercure lui-même quand il est seul.
   Les règles :
   - jamais pendant une scène, un dialogue, un écran ; jamais un mort, un inconscient, un absent, quelqu'un de trop loin ;
   - au moins 12 secondes de jeu entre deux commentaires, un silence après toute réplique, et rien juste avant le
     bavardage de voiture de l'histoire ;
   - le plus grave passe d'abord (un passant tué avant un excès de vitesse), le reste attend un peu, puis s'oublie ;
   - chacun ne parle que de ce qu'il a vu, s'en souvient (ETAT.commentaires), et ne sait que ce que l'histoire lui
     a appris (ETAT.choix, ETAT.missions, ETAT.relations) ; la troisième fois n'est pas la première ;
   - le temps est celui du jeu (dt), jamais celui du navigateur.
   Les paroles passent par bulle(), donc par le canal de l'aparté (sous-titre). */
import { M, bus, bulle } from './monde.js';
import { ETAT } from './etat.js';
import { MENACE } from './menace.js';
import { routes, TS, T, tuile, nomRue } from './carte.js';
import { vitesse } from './vehicules.js';
import { H } from './util.js';

// branché par main : l'histoire, les scènes, le bavardage de voiture, les écrans (pas d'import circulaire)
const crochets = {
  R: () => ({ compagnons: {} }),
  enScene: () => false,
  bavardDans: () => 99,
  ecran: () => null,
  dialogueVisible: () => { const d = typeof document !== 'undefined' ? document.getElementById('dialogue') : null; return !!d && !d.hidden; }
};
export function brancher(o) { Object.assign(crochets, o); }

const ECART = 12;          // secondes de jeu entre deux commentaires
const SILENCE = 4;         // après n'importe quelle réplique (aparté, appel, bavardage), on laisse respirer
const AVANT_BAVARD = 6;    // on ne parle pas dans les secondes qui précèdent le bavardage de voiture
const PORTEE = 220;        // plus loin, un compagnon n'entend pas Mercure et ne le voit pas faire
const TEMOIN = 300;        // la distance à laquelle on voit ce qui arrive dans la rue
const ATTENTE = 40;        // secondes immobile avant qu'on le remarque
// les missions où l'on ne commente rien : on y pleure, on y avoue, on y enterre
const SOLENNELLES = new Set(['odile', 'canape', 'quinze', 'chambre15', 'trahison', 'liquidateur', 'personne', 'retournement', 'rdv1', 'rdv3']);

/* ---------- Petits outils ---------- */
const C = () => ETAT.choix || {};
const fait = (id) => (ETAT.missions || []).includes(id);
const rel = (qui) => (ETAT.relations || {})[qui] || 0;
const heureNuit = () => (M.heure < 12 ? M.heure + 24 : M.heure);
const Mj = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const UNITES = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
const DIZAINES = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt'];
function moinsDeCent(n) {
  if (n < 20) return UNITES[n];
  const d = Math.floor(n / 10), u = n % 10;
  if (d === 7 || d === 9) return DIZAINES[d] + (d === 7 && u === 1 ? ' et ' : '-') + UNITES[10 + u];
  if (u === 0) return DIZAINES[d] + (d === 8 ? 's' : '');
  if (u === 1 && d !== 8) return DIZAINES[d] + ' et un';
  return DIZAINES[d] + '-' + UNITES[u];
}
function moinsDeMille(n) {
  const c = Math.floor(n / 100), r = n % 100;
  let s = c === 0 ? '' : c === 1 ? 'cent' : UNITES[c] + ' cent' + (r === 0 ? 's' : '');
  if (r) s += (s ? ' ' : '') + moinsDeCent(r);
  return s || 'zéro';
}
// les chiffres se disent en lettres, comme dans le reste du jeu
export function enLettres(n) {
  n = Math.round(n);
  if (n < 0) return 'moins ' + enLettres(-n);
  if (n < 1000) return moinsDeMille(n);
  if (n < 1e6) { const m = Math.floor(n / 1000), r = n % 1000; return (m === 1 ? 'mille' : moinsDeMille(m).replace(/s$/, '') + ' mille') + (r ? ' ' + moinsDeMille(r) : ''); }
  return n.toLocaleString('fr-FR');
}
const L = enLettres;
const ORD = ['', '', 'deuxième', 'troisième', 'quatrième', 'cinquième', 'sixième', 'septième', 'huitième', 'neuvième', 'dixième'];
const ordF = (n) => (n <= 1 ? 'première' : ORD[n] || 'énième');
const ordM = (n) => (n <= 1 ? 'premier' : ORD[n] || 'énième');
const VOITURES = {
  comete: 'la Comète', pigeon: 'la Pigeon', notable: 'la Notable', depot: 'le break', taf: 'le fourgon', taxi: 'le taxi', goldenboy: 'la Golden Boy',
  croissance: 'le gros SUV', benne: 'la benne à ordures', corbillard: 'le corbillard', steppe: 'la Steppe', conformite: 'la berline de la Conformité',
  audit: 'le fourgon de l\'Audit', opa: 'l\'OPA', blinde: 'le fourgon blindé', velo: 'le vélo', limousine: 'la limousine'
};
const V = (m) => VOITURES[m] || 'la voiture';
const ARMES_DITES = { dissuasif: 'un Glock', liquidite: 'un Uzi', pompe: 'un fusil à pompe', opa: 'un lance-roquettes', brouilleur: 'le Brouilleur' };
const Arme = (k) => ARMES_DITES[k] || 'une arme';
// « tout à l'heure », « la nuit dernière »... à partir de la nuit et de l'heure où c'est arrivé
function quand(s) {
  const dj = ETAT.jour - s.j;
  if (dj <= 0) return heureNuit() - s.h < 1.5 ? 'tout à l\'heure' : 'plus tôt cette nuit';
  return dj === 1 ? 'la nuit dernière' : 'l\'autre nuit';
}
// un nom de rue qu'on peut dire dans une phrase (pas « Garage 15 » ni « Les Halles »)
const rueDicible = (n) => (n && /^(rue|place|avenue|boulevard|quai|pont|allée|impasse|cité)\b/.test(n) ? n : '');
const rueS = (s) => rueDicible(s && s.d && s.d.rue);

/* ---------- Les situations : priorité, durée de validité, recharge, probabilité ----------
   temoin : 'voiture' (seuls les passagers le vivent), 'lieu' (ceux qui étaient près de l'endroit), 'pres' (près de Mercure)
   mission : on peut en parler pendant une mission ; mercure : la chance que Mercure grommelle, s'il est seul */
const SIT = {
  feu: { prio: 100, ttl: 4, recharge: 30, proba: 1, temoin: 'voiture', rayon: 150, mission: 1, mercure: 0.8 },
  tirAmi: { prio: 95, ttl: 6, recharge: 12, proba: 1, temoin: 'pres', mission: 1, mercure: 0 },
  passant: { prio: 90, ttl: 25, recharge: 0, proba: 1, temoin: 'lieu', mission: 1, mercure: 0.5 },
  retourMort: { prio: 85, ttl: 30, recharge: 0, proba: 0.9, temoin: 'pres', mission: 1, mercure: 0.7 },
  reprise: { prio: 80, ttl: 30, recharge: 0, proba: 0.8, temoin: 'pres', mission: 1, mercure: 0.6 },
  abandon: { prio: 75, ttl: 25, recharge: 0, proba: 0.7, temoin: 'pres', mission: 0, mercure: 0.6 },
  explosee: { prio: 72, ttl: 15, recharge: 40, proba: 0.9, temoin: 'lieu', mission: 1, mercure: 0.6 },
  renverse: { prio: 70, ttl: 12, recharge: 20, proba: 0.8, temoin: 'lieu', mission: 1, mercure: 0 },
  saisi: { prio: 65, ttl: 25, recharge: 0, proba: 0.8, temoin: 'pres', mission: 0, mercure: 0.8 },
  blesse: { prio: 60, ttl: 10, recharge: 120, proba: 0.8, temoin: 'pres', mission: 1, mercure: 0.4 },
  barrage: { prio: 58, ttl: 8, recharge: 90, proba: 0.8, temoin: 'pres', mission: 1, mercure: 0 },
  menace: { prio: 55, ttl: 8, recharge: 25, proba: 0.75, temoin: 'pres', mission: 1, mercure: 0 },
  achatVoiture: { prio: 52, ttl: 25, recharge: 60, proba: 0.9, temoin: 'pres', mission: 0, mercure: 0.5 },
  agent: { prio: 50, ttl: 12, recharge: 40, proba: 0.6, temoin: 'lieu', mission: 1, mercure: 0.25 },
  seme: { prio: 50, ttl: 15, recharge: 60, proba: 0.8, temoin: 'pres', mission: 1, mercure: 0 },
  carjacking: { prio: 48, ttl: 10, recharge: 40, proba: 0.8, temoin: 'lieu', mission: 1, mercure: 0 },
  rachat: { prio: 47, ttl: 25, recharge: 60, proba: 0.9, temoin: 'pres', mission: 0, mercure: 0.5 },
  achatArme: { prio: 46, ttl: 25, recharge: 60, proba: 0.8, temoin: 'pres', mission: 0, mercure: 0.4 },
  essence: { prio: 45, ttl: 15, recharge: 120, proba: 1, temoin: 'voiture', mission: 1, mercure: 0.7 },
  course: { prio: 45, ttl: 15, recharge: 0, proba: 0.9, temoin: 'voiture', mission: 0, mercure: 0.6 },
  grosseDepense: { prio: 44, ttl: 25, recharge: 90, proba: 0.8, temoin: 'pres', mission: 0, mercure: 0.3 },
  combatFini: { prio: 42, ttl: 8, recharge: 90, proba: 0.6, temoin: 'pres', mission: 1, mercure: 0.3 },
  contresens: { prio: 40, ttl: 6, recharge: 75, proba: 0.8, temoin: 'voiture', mission: 1, mercure: 0.3 },
  pignon: { prio: 38, ttl: 25, recharge: 90, proba: 0.8, temoin: 'pres', mission: 0, mercure: 0.4 },
  tenue: { prio: 37, ttl: 25, recharge: 90, proba: 0.8, temoin: 'pres', mission: 0, mercure: 0.4 },
  choc: { prio: 36, ttl: 5, recharge: 30, proba: 0.6, temoin: 'voiture', mission: 1, mercure: 0.35 },
  miseCourse: { prio: 35, ttl: 8, recharge: 60, proba: 0.8, temoin: 'voiture', mission: 0, mercure: 0.5 },
  trottoir: { prio: 34, ttl: 5, recharge: 75, proba: 0.7, temoin: 'voiture', mission: 1, mercure: 0 },
  munitions: { prio: 33, ttl: 20, recharge: 120, proba: 0.6, temoin: 'pres', mission: 0, mercure: 0.3 },
  gilet: { prio: 33, ttl: 20, recharge: 120, proba: 0.7, temoin: 'pres', mission: 0, mercure: 0.3 },
  verres: { prio: 32, ttl: 30, recharge: 120, proba: 0.9, temoin: 'pres', mission: 0, mercure: 0.5 },
  jeu: { prio: 31, ttl: 20, recharge: 120, proba: 0.7, temoin: 'pres', mission: 0, mercure: 0.4 },
  voiture: { prio: 30, ttl: 10, recharge: 60, proba: 0.55, temoin: 'lieu', mission: 1, mercure: 0.3 },
  tirs: { prio: 30, ttl: 6, recharge: 60, proba: 0.7, temoin: 'lieu', mission: 0, mercure: 0.3 },
  abimee: { prio: 30, ttl: 10, recharge: 120, proba: 0.7, temoin: 'voiture', mission: 1, mercure: 0.4 },
  don: { prio: 29, ttl: 20, recharge: 120, proba: 0.7, temoin: 'pres', mission: 0, mercure: 0.3 },
  vitesse: { prio: 28, ttl: 5, recharge: 80, proba: 0.6, temoin: 'voiture', mission: 1, mercure: 0.2 },
  aumone: { prio: 26, ttl: 10, recharge: 60, proba: 0.7, temoin: 'pres', mission: 0, mercure: 0.3 },
  bar: { prio: 24, ttl: 12, recharge: 180, proba: 0.8, temoin: 'pres', mission: 0, mercure: 0.4 },
  garage: { prio: 22, ttl: 12, recharge: 240, proba: 0.85, temoin: 'pres', mission: 0, mercure: 0.4 },
  pluie: { prio: 18, ttl: 20, recharge: 300, proba: 0.8, temoin: 'pres', mission: 0, mercure: 0.5 },
  attente: { prio: 12, ttl: 6, recharge: 180, proba: 1, temoin: 'pres', mission: 1, mercure: 0.6 }
};

/* ======================================================================
   Les répliques. Une entrée : un texte, ou { t, n (vu au moins n fois), max (au plus), si (état du jeu),
   rappel (un souvenir de ce type, vu par celui qui parle) }. t peut être une fonction du contexte c :
   c.n (combien de fois celui qui parle l'a vu), c.nuit (cette nuit), c.ev (ce qui vient d'arriver), c.s (le souvenir).
   Une fonction qui renvoie null écarte la réplique.
   ====================================================================== */
const est = (k, v) => (c) => c.ev[k] === v;
const LIGNES = {
  feu: {
    ivanka: ['Ça brûle ! Sors, sors, sors !', 'Le capot, Mercure ! Dehors, putain !', 'Ça sent le cramé. C\'est nous, ça. Descends !',
      { n: 2, t: 'Encore ? Sors de là avant que je te sorte moi-même !' },
      { rappel: 'cramee', t: (c) => 'Comme ' + V(c.s.d.modele) + ', ' + quand(c.s) + ' ! Sors !' }],
    architecte: ['Le moteur est en feu. Je propose qu\'on ne soit plus dedans dans quatre secondes.', 'Gamin. Dehors. Tout de suite.', 'Ça brûle sous le capot. Ce n\'est pas une image. Descends.',
      { n: 2, t: (c) => 'C\'est la ' + ordF(c.n) + ' voiture que je vois prendre feu avec toi. Je tiens une statistique, maintenant.' }],
    liquidateur: ['Le véhicule est perdu. Sortez.', 'Incendie. Évacuez. Le constat, on le fera après.'],
    courtier: ['Associé, ça crame ! Je suis pas assuré, moi ! Je suis même pas inscrit !', 'Dehors ! On solde la position, là, tout de suite !'],
    mercure: ['Ça crame. Ça crame !', 'Non, non, non. Pas maintenant.', 'Faut que je sorte. Maintenant.']
  },
  tirAmi: {
    ivanka: [{ si: est('type', 'balle'), t: 'Tu m\'as tiré dessus ! Tu m\'as tiré dessus, connard !' }, { si: est('type', 'balle'), t: 'Hé ! C\'est moi ! Regarde où tu vises !' },
      { si: est('type', 'ecrase'), t: 'Tu m\'as roulé dessus ! Tu m\'as roulé dessus, Mercure !' }, { si: est('type', 'coup'), t: 'Tu me frappes ? Recommence, pour voir.' },
      { si: est('type', 'explosion'), t: 'J\'entends plus rien. Merci. Vraiment, merci.' },
      { n: 2, t: (c) => Mj(L(c.n)) + ' fois. Je vais finir par croire que c\'est pas un accident.' }],
    architecte: [{ si: est('type', 'balle'), t: 'Je suis de ton côté. C\'est le côté sur lequel on ne tire pas.' }, { si: est('type', 'balle'), t: 'Gamin. C\'était moi. Tu viens de me tirer dessus.' },
      { si: est('type', 'ecrase'), t: 'Ma hanche a survécu à vingt ans de banque. Elle ne survivra pas à ta conduite.' }, { si: est('type', 'coup'), t: 'Tu viens de frapper un homme de cinquante-cinq ans. Moi. Je le note.' },
      { si: est('type', 'explosion'), t: 'J\'ai les oreilles qui sifflent. Je suppose que c\'était voulu. J\'espère que non.' },
      { n: 2, t: 'Encore. Je vais finir par croire que c\'est un avis.' }],
    liquidateur: ['Vous m\'avez touché. Je l\'inscris au passif.', 'Erreur de cible. Corrigez.', { n: 2, max: 2, t: 'Deuxième fois. Je ne compte pas une troisième.' }, { n: 3, t: 'Encore. Je ne compte plus.' }],
    courtier: ['Associé ! Je suis dans ton camp ! Enfin, dans le camp qui paie, mais là c\'est toi !', 'Tu me tires dessus ? Moi ? On renégocie, là. Tout de suite.']
  },
  passant: {
    ivanka: [{ max: 1, t: 'T\'as vu ce que t\'as fait ? T\'as vu ?' }, { max: 1, t: 'Putain, Mercure. C\'était quelqu\'un.' },
      { max: 1, si: (c) => c.ev.voiture, t: 'Arrête la voiture. Non. Roule. Je veux pas voir.' }, { max: 2, t: 'Quelqu\'un attend cette personne, ce soir. Tu y penses, à ça ?' },
      { n: 2, t: (c) => 'Ça fait ' + L(c.n) + '. Devant moi. Je les oublie pas, moi.' }, { n: 2, t: 'Tu comptes, toi ? Parce que moi, je compte.' },
      { n: 3, t: 'Je te parle même plus. Ça sert à rien de te parler.' }, { n: 3, t: 'Baba Rada dit qu\'on devient ce qu\'on fait sans y penser. Penses-y, putain.' },
      { si: est('type', 'clodo'), t: 'Y avait quelqu\'un qui dormait là. Qui dormait, Mercure.' }, { si: est('type', 'tapin'), t: 'Elle bossait. La nuit, sous la pluie, comme moi.' },
      { si: est('type', 'livreur'), t: 'C\'était un livreur. Quatre euros la course. Et toi...' }, { si: () => rel('ivanka') >= 60, t: 'Regarde-moi. Non, regarde-moi. Pourquoi t\'as fait ça ?' },
      { n: 2, rappel: 'passant', t: (c) => (rueS(c.s) ? 'Encore. Comme ' + rueS(c.s) + ', ' + quand(c.s) + '. Tu dors comment, toi ?' : null) }],
    architecte: [{ max: 1, t: 'Quelqu\'un qui rentrait chez soi, probablement. Probablement.' }, { max: 1, t: 'Arrête. Respire. Et ne refais jamais ça devant moi.' },
      { max: 2, t: 'Demain, la radio en parlera. Pour une fois, elle aura raison.' },
      { n: 2, t: (c) => Mj(L(c.n)) + '. J\'ai compté. Il faut bien que quelqu\'un compte.' },
      { n: 2, t: 'Hélène disait qu\'on juge un système à ce qu\'il fait de ceux qui passent. Elle disait aussi... Laisse.' },
      { n: 3, t: 'Je ne vais pas faire semblant de ne pas avoir vu. Je n\'ai jamais su faire ça.' },
      { n: 3, si: () => ETAT.conscience.civils >= 3, t: () => 'Ton téléphone affiche ' + L(ETAT.conscience.civils) + ' passants. Tu le regardes, parfois, ton téléphone ?' },
      { n: 2, rappel: 'passant', t: (c) => (rueS(c.s) ? 'Comme ' + rueS(c.s) + ', ' + quand(c.s) + '. Je pourrais en faire une carte.' : null) }],
    liquidateur: ['Ce n\'était sur aucune liste.', 'Je ne travaille pas comme ça. Vous non plus, d\'habitude.', { n: 2, t: 'Encore un hors liste. Vous n\'avez pas de méthode. Vous avez des réflexes.' },
      'Je tiens un carnet, pour les miens. Pour les vôtres, il en faudrait un autre.'],
    courtier: ['Ça, associé, c\'est un départ non anticipé. Et personne ne paie pour celui-là.', 'On tue pas gratuitement. C\'est mauvais pour les prix. Et pour le reste.',
      { n: 2, t: 'Tu travailles à perte, là. Et je parle pas d\'argent.' }],
    mercure: ['Merde. Merde.', 'Qu\'est-ce que j\'ai fait ?', 'C\'est ouvert la nuit, l\'hôpital ? Non. C\'est vrai. Plus rien est ouvert.', { n: 3, t: 'J\'arrête de compter. Non. Je compte.' }]
  },
  retourMort: {
    ivanka: ['T\'étais mort. Enfin, presque. Me refais pas ça.', 'J\'ai cru que t\'y restais. J\'ai eu le temps de t\'insulter dans deux langues.', 'Lève-toi. Doucement. Voilà.',
      { n: 3, t: (c) => 'C\'est la ' + ordF(c.n) + ' fois que je te ramasse. Je vais finir par facturer.' }],
    architecte: ['Tu es tombé, tu t\'es relevé. J\'aurais préféré qu\'on s\'arrête à la deuxième étape.', 'Gamin. Ne me fais plus ça.', 'Tu as eu de la chance. Ce n\'est pas une stratégie.',
      { n: 3, t: (c) => Mj(L(c.n)) + ' fois. Le Marché a un mot pour les actifs qui rechutent. Je ne vais pas le dire.' }],
    liquidateur: ['Vous êtes revenu. Je rectifie l\'écriture.', 'Je vous avais compté dans les pertes. J\'annule.'],
    courtier: ['Associé ! Ressuscité ! Je savais que t\'étais un actif résilient.', 'Me refais plus ça. J\'avais déjà commencé à calculer ce que tu me devais.'],
    mercure: ['J\'ai mal partout. C\'est bon signe ?', 'Ok. On recommence. Doucement, cette fois.', 'Où est-ce que j\'en étais ?', { n: 3, t: 'Encore. Je vais finir par prendre l\'habitude.' }]
  },
  reprise: {
    ivanka: ['On a raté. Ça arrive. Pas deux fois.', 'Baba Rada dit qu\'on rate toujours la première fournée. Elle dit ça de tout.', 'Allez. On y retourne. Mais réfléchis, cette fois.'],
    architecte: ['Échec. On reprend au dernier point. Cette fois, on réfléchit avant d\'appuyer.', 'Une erreur, ça se corrige. Deux, ça devient une méthode.',
      { n: 2, t: 'Encore raté. Même endroit, même erreur. À la banque, on appelait ça une tendance.' }],
    liquidateur: ['Opération non soldée. On recommence.', 'Ça arrive. Recommencez proprement.'],
    courtier: ['Bon. On va dire que c\'était un tour de chauffe.', 'Personne a rien vu. On refait.'],
    mercure: ['Bon. Encore.', 'On la refait. Proprement.', 'Ça, c\'était raté.']
  },
  abandon: {
    ivanka: ['On laisse tomber ? D\'accord. Je dirai rien.', 'Ça reviendra. Les problèmes, ça revient toujours.'],
    architecte: ['Abandonner n\'est pas une faute. C\'est un report. Les reports ont des intérêts.'],
    mercure: ['Laisse tomber. Pour ce soir.', 'Pas ce soir.']
  },
  explosee: {
    ivanka: [(c) => 'Adieu ' + V(c.ev.modele) + '. Paix à sa carrosserie.', 'Dédé va pleurer. Il en aurait tiré des pièces.', 'Bon. On marche, maintenant.',
      { rappel: 'cramee', t: (c) => 'Encore une. Après ' + V(c.s.d.modele) + ', ' + quand(c.s) + '.' }],
    architecte: [(c) => Mj(V(c.ev.modele)) + ' vient de devenir une ligne dans un rapport d\'assurance.', 'Une épave de plus. Je ne sais pas si tu es pressé ou désespéré.',
      { si: (c) => c.ev.modele === 'comete' && !c.mission, t: 'La Comète. Je vais encore devoir en ressortir une du fond du garage.' }],
    liquidateur: ['Véhicule détruit. Passez-le en pertes.', 'Perte totale. On continue à pied.'],
    courtier: ['Ça, c\'était un actif. Maintenant c\'est un passif. Et il fume.'],
    mercure: ['Elle était bien, celle-là.', 'Bon. À pied.', { rappel: 'cramee', t: (c) => 'Encore une. Comme ' + V(c.s.d.modele) + '.' }]
  },
  renverse: {
    ivanka: ['Hé ! Y avait quelqu\'un, là !', 'Tu as touché quelqu\'un ! Regarde derrière. Regarde !', 'Freine ! Freine, bordel, y a des gens !',
      { n: 3, t: 'Tu le fais exprès ? Dis-moi juste si tu le fais exprès.' }],
    architecte: ['Tu viens de renverser quelqu\'un. Je le précise, au cas où tu n\'aurais pas regardé.', 'À cette vitesse, ce n\'est plus de la malchance. C\'est de la physique.',
      { n: 3, t: (c) => Mj(L(c.n)) + ' piétons. Je commence à croire que tu les vises.' }],
    liquidateur: ['Piéton touché. Les témoins vont parler.', 'Ralentissez. Les plaintes s\'accumulent.'],
    courtier: ['Oh là ! Associé, les piétons, ça porte plainte. Même ici. Surtout ici.']
  },
  saisi: {
    mercure: [(c) => (c.ev.amende ? Mj(L(c.ev.amende)) + ' euros d\'amende. Et un juge qui se marre.' : null), 'Saisi, relâché. Ils ont même pas gardé les flingues.',
      'Trouble à l\'ordre financier. Je savais même pas que ça existait.']
  },
  blesse: {
    ivanka: ['Tu saignes. Arrête de faire le dur, on va à la pharmacie.', 'T\'as vu ta tête ? Non, vaut mieux pas. Faut te soigner.',
      { si: () => rel('ivanka') >= 50, t: 'Montre. Non, montre-moi. Putain, Mercure.' }, { n: 3, t: 'Encore en morceaux. Je vais finir par avoir une trousse à ton nom.' }],
    architecte: ['Gamin. Tu perds du sang. La pharmacie de garde est ouverte, elle.', 'Les urgences ont fermé. Il te reste une pharmacie, un kebab ou un lit. Dans cet ordre.',
      { n: 3, t: 'Tu as la tête de quelqu\'un qui devrait s\'asseoir. Je dis ça avec affection. Presque.' }],
    liquidateur: ['Vous perdez trop de sang pour tenir longtemps. Soignez-vous.', 'Blessure. Pas mortelle. Pas encore.'],
    courtier: ['T\'es tout rouge, associé. Tu sais combien ça coûte, un pressing, quand on a pas de compte ?'],
    mercure: ['Ça pique.', 'Faut que je me pose. Deux minutes.', 'Il est où, le kebab le plus proche ?']
  },
  barrage: {
    ivanka: ['Barrage ! Ils ont bouché la rue. Trouve un trou.', 'Des voitures en travers. Demi-tour, ou fais quelque chose !'],
    architecte: ['Barrage devant. Ils ferment les grands axes. Jamais les ruelles.', 'Un barrage. Ils ont du personnel, ce soir.'],
    liquidateur: ['Barrage. Procédure standard. Ils attendent que vous paniquiez.'],
    courtier: ['Un barrage ! Pour toi tout seul ! Tu prends de la valeur, associé.']
  },
  menace: {
    ivanka: [{ si: est('niveau', 1), t: 'La berline noire, derrière. Elle nous colle depuis tout à l\'heure.' }, { si: est('niveau', 1), t: 'On est suivis. Fais comme si de rien. Non, pas comme ça.' },
      { si: est('niveau', 2), t: 'Ils sont plusieurs, maintenant. J\'ai pas envie de finir au poste, Mercure.' },
      { si: est('niveau', 3), t: 'Ils sortent les gros SUV. Ça va tirer. Baisse la tête.' }, { si: (c) => c.ev.niveau === 3 && c.ev.raison !== 'mission', t: 'T\'as fait quoi, encore, pour qu\'ils sortent tout ça ?' },
      { si: (c) => c.ev.niveau >= 4 && c.drones > 0, t: 'Des drones. Y a des drones, Mercure !' }, { si: (c) => c.ev.niveau >= 4, t: 'C\'est plus une poursuite, c\'est une guerre. Trouve un trou, vite.' },
      { rappel: 'poursuite', si: (c) => c.ev.niveau >= 3, t: (c) => 'Comme ' + quand(c.s) + '. Ça recommence.' }],
    architecte: [{ si: est('niveau', 1), t: 'Une berline de la Conformité, derrière nous. Elle ne fait rien. C\'est ce qui m\'inquiète.' },
      { si: (c) => c.ev.niveau === 2 && c.voitures >= 2, t: (c) => Mj(L(c.voitures)) + ' voitures de la Conformité. Ils ont ouvert un audit.' },
      { si: est('niveau', 2), t: 'Audit hostile. Ils vont essayer de t\'arrêter avant de te tirer dessus. C\'est leur côté humain.' },
      { si: est('niveau', 3), t: 'Niveau trois. À partir de là, ils tirent avant de remplir le formulaire.' },
      { si: (c) => c.ev.niveau >= 4, t: 'Gamin. On ne s\'en sort pas en restant visibles. Un parking, un refuge. Vite.' },
      { si: (c) => c.ev.niveau >= 4 && c.drones > 0, t: (c) => Mj(L(c.drones)) + (c.drones > 1 ? ' drones' : ' drone') + '. Ils ont sorti le matériel de démonstration.' }],
    liquidateur: [{ si: est('niveau', 1), t: 'Voiture de surveillance. Niveau un. Ils prennent des notes.' }, { si: est('niveau', 2), t: 'Niveau deux. Ils ont le droit d\'interpeller. Ne vous laissez pas toucher.' },
      { si: est('niveau', 3), t: 'Ils ont débloqué les armes. Ne restez pas à découvert.' }, { si: (c) => c.ev.niveau >= 4, t: 'À ce niveau, la procédure ne prévoit pas de survivant. Moi non plus, d\'habitude.' }],
    courtier: [{ si: (c) => c.ev.niveau <= 2, t: 'On a un suiveur. Je le connais pas. C\'est mauvais signe, je connais tout le monde.' },
      { si: (c) => c.ev.niveau >= 3, t: 'Associé, à ce prix-là, même moi je te revendrais.' }, { si: (c) => c.ev.niveau >= 4, t: 'Ils mettent des moyens. Je suis presque fier de toi.' }]
  },
  achatVoiture: {
    ivanka: [(c) => 'Tu t\'es acheté ' + V(c.ev.modele) + ' ? Avec quel argent ? Non. Me dis pas.',
      { si: (c) => c.ev.prix >= 20000, t: (c) => Mj(L(c.ev.prix)) + ' euros pour une bagnole. Moi je dépanne des gens qui dorment dans la leur.' }],
    architecte: [{ si: (c) => fait('odile') && !fait('quinze') && c.ev.prix >= 5000, t: (c) => Mj(L(c.ev.prix)) + ' euros. Pour mémoire, ta mère en coûte douze mille.' },
      'Le Mauvais Coin. Des voitures sans questions. J\'en aurais eu une ou deux, moi, de questions.',
      { si: (c) => (C().aveuArchi === 'dit' || C().aveuChambre === 'dit') && c.ev.prix >= 15000, t: 'Soixante mille, la signature. Tu en mets une bonne partie dans des voitures. Je ne dis rien. J\'additionne.' }],
    liquidateur: ['Elle va se voir. Les voitures neuves se voient.'],
    courtier: ['Associé ! Enfin tu consommes ! La ville a besoin de gens comme toi.', 'Tu dépenses comme quelqu\'un qui a déjà vendu quelque chose de gros. Je dis ça. Je sais ça.'],
    mercure: ['Elle est à moi. Ça fait bizarre.', (c) => Mj(L(c.ev.prix)) + '. Bon. C\'est fait.']
  },
  agent: {
    ivanka: ['Cet agent-là avait peut-être des gosses. Je dis ça, je dis rien.', 'Moi je tire pas pour tuer. Je te couvre, c\'est tout. Ça, c\'est toi.',
      'Ils vont en envoyer deux autres. Ils en envoient toujours deux autres.',
      { n: 3, t: (c) => Mj(L(c.n)) + ' agents. Tu sais qu\'ils ont des mères, ces cons ? Ça m\'emmerde de le savoir.' }],
    architecte: ['Un agent de moins. Ils en recrutent trois par semaine, sur annonce.',
      { si: () => !fait('conseil'), t: 'Il touchait mille six cents euros par mois pour ça. Je connais la grille.' },
      { si: () => fait('conseil'), t: 'J\'ai été payé par ces gens pendant un an. Je connais leurs grilles. Celui-là était tout en bas.' },
      { n: 3, si: (c) => c.nuit >= 3, t: (c) => Mj(L(c.nuit)) + ' ce soir. Le service Conformité va t\'ouvrir un dossier. Un de plus.' }],
    liquidateur: ['Je le connaissais de vue. Il se garait sur ma place.', 'Agent de niveau un. Contrat précaire. Il ne savait pas pourquoi il était là.', 'Ils le remplaceront par un drone. Comme moi.'],
    courtier: ['Un fonctionnaire de moins. Le Conseil va appeler ça une économie.', 'Ça, c\'est de la restructuration. Brutale, mais lisible.'],
    mercure: ['Fallait pas venir.', 'Ils m\'ont pas laissé le choix.', 'C\'est eux ou moi. C\'est toujours eux ou moi.']
  },
  seme: {
    ivanka: ['On les a semés. Respire. Moi aussi, je respire.', 'Lâchés. Tu conduis comme un pied, mais vite.',
      { n: 3, t: (c) => 'C\'est la ' + ordF(c.n) + ' fois que tu les sèmes devant moi. Un jour, ils vont apprendre.' },
      { si: (c) => c.ev.niveau >= 3, t: 'J\'ai cru qu\'on y restait. Me refais jamais ça. Enfin, si. Mais préviens.' }],
    architecte: ['Plus personne derrière. On peut recommencer à respecter le code de la route. C\'est une suggestion.',
      { si: (c) => c.ev.duree >= 2, t: (c) => 'Poursuite terminée. ' + Mj(L(c.ev.duree)) + ' minutes. J\'ai regardé l\'horloge.' },
      'On les a perdus. Pour l\'instant. Le Marché ne perd rien, il range.'],
    liquidateur: ['Contact rompu. Ils vont faire un rapport. Personne ne le lira.', 'Vous les avez perdus. Eux ont perdu leur prime de la semaine.'],
    courtier: ['Semés ! Je retire tout ce que j\'ai dit sur ta conduite. Enfin, presque tout.']
  },
  carjacking: {
    ivanka: ['Tu viens d\'arracher quelqu\'un de sa voiture. Quelqu\'un qui allait bosser, peut-être.', 'Super. On sort les gens de leur siège, maintenant.',
      { si: () => fait('depanneuse'), t: 'Moi je cache les voitures des gens pour qu\'on les leur prenne pas. Et toi...' },
      { n: 3, t: 'Ça devient une habitude. T\'as même plus l\'air gêné.' }],
    architecte: ['Vol avec violence, sur la voie publique, devant moi. J\'ai cinquante-cinq ans, gamin.', 'Cette personne a sûrement un crédit sur la voiture. Elle va continuer à le payer. À pied.'],
    liquidateur: ['Vol de véhicule. Ça ne figurera pas sur votre liste. Sur la sienne, si.'],
    courtier: ['Belle acquisition. Hostile, mais belle.']
  },
  rachat: {
    ivanka: ['Dix points chez Jeanine ? Ils s\'envolent à 4 h 15, tu le sais ?', { si: (c) => c.ev.n >= 2, t: 'Encore un rachat au détail. Elle t\'adore, Jeanine. Elle t\'adore beaucoup trop.' },
      { si: (c) => c.ev.n >= 3, t: 'Arrête de donner ton argent au tabac. Donne-le à quelqu\'un. N\'importe qui.' }],
    architecte: ['Quarante euros pour dix points recalculés à 4 h 15. J\'ai écrit des choses idiotes dans ma vie. Pas celle-là.',
      { si: (c) => c.ev.n >= 3, t: (c) => 'Ça fait ' + L(c.ev.n * 40) + ' euros chez Jeanine. Au total, tu as racheté zéro point. Je peux te montrer le calcul.' }],
    mercure: ['Dix points. Pour quelques heures. C\'est déjà ça.', 'Je sais. Je sais.']
  },
  achatArme: {
    ivanka: ['Encore un flingue. Tu fais une collection ?', 'Je veux pas savoir ce que t\'as acheté au Comptable. Je veux pas savoir.',
      { si: est('arme', 'opa'), t: 'Un lance-roquettes. Pour aller où ? Pour aller où, Mercure ?' }],
    architecte: [(c) => 'Tu as acheté ' + Arme(c.ev.arme) + '. Le Comptable t\'a sûrement fait un prix. Il fait un prix à tout le monde, c\'est comme ça qu\'il gagne.',
      { si: est('arme', 'opa'), t: 'Un lance-roquettes. J\'aimerais être sûr qu\'on a la même définition de « discret ».' }],
    liquidateur: [(c) => Mj(Arme(c.ev.arme)) + '. Entretenez-le. Une arme sale, c\'est un témoin de plus.'],
    courtier: ['L\'armurerie du Comptable ! Il te vole, tu sais. Moi aussi, mais avec le sourire.'],
    mercure: [(c) => Mj(Arme(c.ev.arme)) + '. Ça peut servir.', 'Je l\'aime pas. Je le garde.']
  },
  essence: {
    ivanka: [{ si: est('vide', true), t: 'T\'es à sec. Tu fais jamais le plein, toi ? Je bosse à la fourrière, je sais comment ça finit.' },
      { si: est('vide', true), t: 'On avance à la vitesse d\'un caddie. Station Liquidité. Maintenant.' }, { si: est('vide', false), t: 'Ta jauge. Regarde ta jauge. Voilà.' }],
    architecte: [{ si: est('vide', true), t: 'Panne sèche. La station Liquidité est sur la carte. Je ne pousserai pas, j\'ai une hanche.' },
      { si: (c) => !c.ev.vide && c.ev.pct > 0, t: (c) => 'Il te reste ' + L(c.ev.pct) + ' pour cent d\'essence. Je préfère le savoir que le découvrir.' }],
    liquidateur: [{ si: est('vide', true), t: 'Réservoir vide. Mauvaise gestion des stocks.' }],
    courtier: [{ si: est('vide', true), t: 'À sec. Comme moi, depuis qu\'ils ont gelé mon coffre.' }],
    mercure: [{ si: est('vide', true), t: 'Sérieux ? Maintenant ?' }, { si: est('vide', true), t: 'Elle avance plus. Super.' }, { si: est('vide', false), t: 'Faut que je fasse le plein.' }]
  },
  course: {
    ivanka: [{ si: est('place', 1), t: 'Premier ! T\'es con, mais t\'es premier.' }, { si: (c) => !c.ev.abandon && c.ev.place > 1, t: 'Perdu. Tant mieux. Je veux pas que tu prennes goût.' },
      { si: est('abandon', true), t: 'Laisse tomber. La course, hein. Pas moi.' }],
    architecte: [{ si: est('place', 1), t: (c) => 'Premier. ' + (c.ev.gain > 0 ? Mj(L(c.ev.gain)) + ' euros. ' : '') + 'Pour avoir risqué ta vie et la mienne, le taux horaire est intéressant.' },
      { si: (c) => !c.ev.abandon && c.ev.place > 1, t: 'Tu as perdu. Je suis vivant. Je compte ça comme une victoire.' }],
    mercure: [{ si: est('place', 1), t: 'Premier. Tranquille.' }, { si: (c) => !c.ev.abandon && c.ev.place > 1, t: 'Ils trichent. Ils trichent tous.' },
      { si: (c) => c.ev.mise > 0 && (c.ev.abandon || c.ev.place > 1), t: (c) => Mj(L(c.ev.mise)) + ' balles. Envolées.' }]
  },
  grosseDepense: {
    ivanka: ['T\'as claqué combien, là ? Avec ça, Baba se chauffe jusqu\'en juin.'],
    architecte: [(c) => Mj(L(c.ev.prix)) + ' euros d\'un coup. Je ne demande pas. Je remarque.'],
    mercure: ['Ça part vite. Trop vite.']
  },
  combatFini: {
    ivanka: ['C\'est fini ? Dis-moi que c\'est fini.', 'Mes mains tremblent. Pas les tiennes. C\'est ça qui me fait peur.'],
    architecte: ['C\'est terminé. Je rallume ma cigarette, et on fait comme si c\'était normal.', 'Le silence. J\'aime bien quand ça s\'arrête. Ça ne dure jamais.'],
    liquidateur: ['Position nettoyée. On ne reste pas.', 'Fini. On part avant les renforts.'],
    courtier: ['C\'est fini ? J\'étais derrière la voiture. Stratégiquement.'],
    mercure: ['C\'est bon. C\'est bon.', 'Il me reste combien de balles ?']
  },
  contresens: {
    ivanka: ['Contresens ! T\'es à contresens, là !', 'Les phares, en face, c\'est pas de la déco !', { n: 3, t: 'Encore à contresens. Tu fais ça pour m\'entendre crier ?' }],
    architecte: [(c) => 'Tu roules à contresens' + (c.ev.rue ? ', ' + c.ev.rue : '') + '. Je le signale pour l\'historique.',
      'Les voitures d\'en face ont toutes un point commun : elles sont dans le bon sens.', 'Gamin. Les phares. En face.'],
    liquidateur: ['Vous êtes à contresens. Rectifiez.'],
    courtier: ['Associé, la circulation va dans l\'autre sens. Je dis pas que t\'as tort. Je dis qu\'ils sont plus nombreux.'],
    mercure: ['Sens interdit. Pour qui ?', 'Ils ont qu\'à se pousser.']
  },
  pignon: {
    ivanka: [{ si: est('quoi', 'neon'), t: 'Un néon sous la caisse. On va se faire repérer depuis Joué.' }, { si: est('quoi', 'peinture'), t: 'Elle est mieux comme ça. Les drones s\'en foutent, mais elle est mieux.' }],
    architecte: [{ si: est('quoi', 'neon'), t: 'Cent cinquante euros pour être visible la nuit. Les gens normaux paient pour l\'inverse.' },
      { si: est('quoi', 'peinture'), t: 'Nouvelle couleur, même plaque. Tu as compris la moitié du problème.' }],
    courtier: [{ si: est('quoi', 'neon'), t: 'Du néon ! Associé, toi, t\'as compris le marketing.' }],
    mercure: [{ si: est('quoi', 'neon'), t: 'Ça brille. C\'est con, mais ça brille.' }, { si: est('quoi', 'peinture'), t: 'Elle a une autre tête. Moi pas.' }]
  },
  tenue: {
    ivanka: [{ si: est('cle', 'costume'), t: 'Un costume ? Tu ressembles à un huissier. Enlève ça.' }, { si: est('cle', 'survet'), t: 'Le survêt de Rabelais. T\'as quinze ans, d\'un coup.' },
      { si: est('cle', 'imper'), t: 'L\'imper gris. Tu vas faire peur aux commerçants.' }, { si: est('cle', 'bleu'), t: 'Le bleu. Ça te va mieux que le reste.' }],
    architecte: [{ si: est('cle', 'costume'), t: 'Le costume te va. C\'est bien ce qui m\'inquiète.' }, { si: est('cle', 'survet'), t: 'Le survêtement. Tu avais le même à l\'atelier, à dix-sept ans.' },
      'Une nouvelle tête. Les caméras ne regardent pas les têtes, mais c\'est gentil d\'essayer.'],
    mercure: ['Ça me va ? Ça me va.', { si: est('cle', 'costume'), t: 'On dirait un banquier. Je me déteste un peu.' }]
  },
  choc: {
    ivanka: [{ si: est('contre', 'mur'), t: 'Le mur ! Putain, le mur !' }, 'Ma tête a touché le plafond. Merci.',
      { si: est('contre', 'voiture'), t: 'T\'as vu la bagnole ? Non. Évidemment que t\'as pas vu.' }, { si: est('contre', 'garee'), t: 'Elle était garée, Mercure. Elle bougeait pas, elle.' },
      { si: est('contre', 'cac'), t: 'Tu viens de rentrer dans une voiture de la Conformité. Bravo. Vraiment.' }, { si: est('contre', 'velo'), t: 'Le vélo ! Fais gaffe aux vélos, bordel !' },
      { si: (c) => c.nuit >= 3, t: (c) => 'Ça fait ' + L(c.nuit) + ' fois que tu tapes quelque chose, ce soir.' }],
    architecte: [{ si: est('contre', 'mur'), t: 'C\'était un mur. Ils ne bougent pas, c\'est leur principale qualité.' }, 'Mon dos te remercie.',
      { si: est('contre', 'voiture'), t: 'On fait un constat amiable ? Non ? Bon.' }, { si: est('contre', 'garee'), t: 'Une voiture garée. La seule chose de la rue qui ne pouvait pas t\'éviter.' },
      { si: est('contre', 'cac'), t: 'Tu as percuté la Conformité. Il y aura un rapport. Ils adorent les rapports.' },
      { si: (c) => c.nuit >= 3, t: (c) => Mj(ordM(c.nuit)) + ' choc ce soir. Je ne te demande plus si tu vas bien. Je le demande à la voiture.' },
      { rappel: 'cramee', t: (c) => 'Continue comme ça, et elle finira comme ' + V(c.s.d.modele) + '.' }],
    liquidateur: ['Choc. Dégâts sur la carrosserie. Et sur moi.', 'Vous conduisez comme quelqu\'un qui n\'a rien à perdre. Moi, j\'ai encore quelque chose.'],
    courtier: ['Ma nuque ! J\'ai une nuque, moi, associé !', 'Tu sais combien ça coûte, une carrosserie ? Moi oui. Je touche une commission dessus.'],
    mercure: [{ si: est('contre', 'mur'), t: 'Il était pas là, ce mur.' }, { si: (c) => c.ev.contre !== 'mur', t: 'Elle sortait d\'où, celle-là ?' }, 'Aïe.', 'Bon. Ça passait.']
  },
  miseCourse: {
    ivanka: ['Tu paries sur toi ? C\'est de la confiance ou de la connerie ?'],
    architecte: ['Tu mises sur ta propre conduite. Moi, je ne parierais pas un centime dessus.'],
    mercure: [(c) => Mj(L(c.ev.mise)) + ' sur moi. Facile.']
  },
  trottoir: {
    ivanka: ['Le trottoir ! On est sur le trottoir !', 'Descends du trottoir. Les gens marchent dessus, c\'est fait pour ça.'],
    architecte: ['Nous sommes sur le trottoir. Je le précise, tu ne sembles pas l\'avoir remarqué.', 'Le trottoir est réservé aux piétons. C\'est une vieille règle, mais elle a fait ses preuves.'],
    liquidateur: ['Trottoir. Vous allez toucher quelqu\'un.'],
    courtier: ['On est sur le trottoir, associé. Je dis ça pour l\'assurance.']
  },
  munitions: {
    ivanka: ['Des balles. Tu achètes des balles comme on achète du pain.'],
    architecte: [(c) => Mj(L(c.ev.prix)) + ' euros de munitions. C\'est un loyer, aux Prébendes. Je dis ça.'],
    mercure: ['Des balles. Au cas où.']
  },
  gilet: {
    ivanka: ['Un gilet. Ça, je dis rien. C\'est bien.'],
    architecte: ['Le gilet. Enfin une dépense que je comprends.'],
    mercure: ['Il est trop grand. Ça ira.']
  },
  verres: {
    ivanka: [{ si: (c) => c.ev.nb === 2, t: 'Deux. On s\'arrête là, ou je commande aussi.' },
      { si: (c) => c.ev.nb >= 3, t: (c) => Mj(L(c.ev.nb)) + ' verres. Tu conduis pas, après. Je te le dis maintenant.' },
      { si: (c) => c.ev.nb >= 4, t: (c) => 'Baba Rada dit qu\'au troisième verre, on dit la vérité. T\'en es à ' + L(c.ev.nb) + ' et tu dis toujours rien.' }],
    architecte: [{ si: (c) => c.ev.nb >= 2, t: (c) => 'Ça fait ' + L(c.ev.montant) + ' euros de comptoir, ce soir. Je ne juge pas. Je compte.' },
      { si: (c) => c.ev.nb >= 3, t: 'Un verre d\'eau entre deux. Hélène faisait ça. Elle disait que... Bref.' }],
    mercure: [{ si: (c) => c.ev.nb >= 2, t: 'Un dernier.' }, { si: (c) => c.ev.nb >= 3, t: 'Je devrais rentrer. Je vais pas rentrer.' }]
  },
  jeu: {
    ivanka: [{ si: est('quoi', 'ticket'), t: 'Un ticket à gratter. T\'as quel âge ?' }, { si: (c) => c.ev.quoi === 'billard' && c.ev.ou === 'salleJeux', t: 'Tu mises sur une table penchée. Tout le monde sait qu\'elle est penchée.' }],
    architecte: [{ si: est('quoi', 'ticket'), t: 'Une chance sur mille de gagner cinq cents euros. C\'est écrit au dos. J\'ai lu le dos.' },
      { si: est('quoi', 'billard'), t: 'Tu paries de l\'argent sur ton coup de queue. Je t\'ai déjà vu jouer. Je garde le mien.' }],
    mercure: [{ si: est('quoi', 'ticket'), t: 'Allez. Pour une fois.' }, { si: est('quoi', 'billard'), t: 'Je vais le plumer.' }, { si: est('quoi', 'arcade'), t: 'Une partie. Une seule.' }]
  },
  voiture: {
    ivanka: [{ si: est('cac', true), t: 'Une voiture de la Conformité ? T\'es complètement malade.' }, { si: est('modele', 'corbillard'), t: 'Un corbillard. Tu sais qu\'on va se faire remarquer, là ?' },
      { si: est('modele', 'benne'), t: 'Une benne à ordures. La classe. Baba Rada serait fière.' },
      { si: est('modele', 'goldenboy'), t: 'Une Golden Boy. J\'en ai dépanné une, une fois. Le proprio m\'a tendu un billet de cinq comme on nourrit un chien.' },
      { si: est('modele', 'taxi'), t: 'Un taxi. Tu prends des clients, aussi ?' }, { si: est('alarme', true), t: 'L\'alarme ! Démarre, démarre !' },
      (c) => 'C\'est à qui, ' + V(c.ev.modele) + ' ? Non, laisse. Je veux pas savoir.',
      { n: 4, t: 'Moi je cache les voitures des gens. Toi tu les prends. On fait une drôle d\'équipe.' },
      { rappel: 'vol', t: (c) => (c.s.d.modele !== c.ev.modele ? 'T\'en changes comme de chaussettes. Avant, c\'était ' + V(c.s.d.modele) + '.' : null) }],
    architecte: [{ si: est('cac', true), t: 'Une voiture de la Conformité. Tu as de l\'humour. Eux, beaucoup moins.' }, { si: est('modele', 'corbillard'), t: 'Un corbillard. Au moins, si ça tourne mal, on aura gagné du temps.' },
      { si: est('modele', 'goldenboy'), t: 'Une Golden Boy. Quarante-huit mille euros. Son propriétaire va appeler son assureur, et son assureur va rire.' },
      { si: est('alarme', true), t: 'Et l\'alarme. Évidemment, l\'alarme.' }, (c) => Mj(V(c.ev.modele)) + '. Pas à toi, mais ça roule.',
      { rappel: 'cramee', t: (c) => 'Essaie de ne pas la faire brûler. Comme ' + V(c.s.d.modele) + ', ' + quand(c.s) + '.' }],
    liquidateur: ['Véhicule non déclaré. Je ne note rien.', { si: est('cac', true), t: 'C\'était la voiture d\'un collègue. Ancien collègue.' }],
    courtier: ['Jolie. Dédé t\'en donnerait un bon prix. Je plaisante. Un peu.', { si: est('modele', 'goldenboy'), t: 'Une Golden Boy ! Associé, enfin des goûts de riche.' }],
    mercure: ['Elle fera l\'affaire.', 'Les clés sont dessus. Merci.', { si: est('alarme', true), t: 'Ta gueule. Ta gueule !' }, { si: est('modele', 'corbillard'), t: 'Personne arrête un corbillard.' }]
  },
  tirs: {
    ivanka: ['Tu tires sur quoi, là ? Sur la pluie ?', 'Arrête ! Y a des fenêtres. Y a des gens derrière les fenêtres !',
      { si: () => C().ivanka1 === 'menace', t: 'Range ça. Tu m\'as déjà braquée une fois, à la fourrière. J\'y pense chaque fois que tu le sors.' },
      { n: 3, t: 'Encore ? T\'as des balles à perdre, toi.' }],
    architecte: ['Il n\'y a personne. Tu tires sur un quartier qui dort.', 'Chaque balle tirée ici, quelqu\'un l\'entend et ferme ses volets. Arrête.',
      { n: 2, t: 'Tu tires sur le décor. Le décor ne riposte pas, mais il appelle la Conformité.' }],
    liquidateur: ['Tir sans cible. Vous vous signalez pour rien.', 'Gardez vos munitions. Vous en aurez besoin pour quelqu\'un.'],
    courtier: ['Associé, on gaspille. Une balle, ça coûte. Je connais le fournisseur.', 'Tu tires en l\'air ? Moi je fais ça avec l\'argent des autres. C\'est plus discret.'],
    mercure: ['Ça défoule.', 'Juste pour voir.']
  },
  abimee: {
    ivanka: ['Elle fume. Ta voiture fume, Mercure. Elle va crever.', 'Le moteur fait un bruit de vieux chien. Fais-la réparer.',
      { rappel: 'cramee', t: (c) => 'Tu vas la cramer comme ' + V(c.s.d.modele) + ', ' + quand(c.s) + ' ?' }],
    architecte: [{ si: est('mienne', true), t: 'Ça fume sous le capot. L\'établi du garage existe. Je le rappelle.' }, { si: () => fait('depanneuse'), t: 'Pignon répare sans facture. Je dis ça, je ne dis rien.' },
      'Ce bruit, c\'est le joint de culasse. Je l\'entends d\'ici, et je n\'ai pas l\'oreille fine.',
      { rappel: 'cramee', t: (c) => 'Elle va finir comme ' + V(c.s.d.modele) + '. J\'ai déjà vu ce film, ' + quand(c.s) + '.' }],
    liquidateur: ['Le véhicule arrive en fin de vie. Changez-en.'],
    courtier: ['Ta caisse fume plus que moi. Et je fume beaucoup.'],
    mercure: ['Tiens bon. Tiens bon, ma belle.', 'Elle va lâcher.']
  },
  don: {
    ivanka: ['Cinquante euros pour la file. Je l\'ai vu. Je le dirai à personne.'],
    architecte: ['Fatou va l\'écrire dans son cahier. C\'est le seul registre honnête de la ville.'],
    mercure: ['C\'est rien. Ça reste ici.']
  },
  vitesse: {
    ivanka: ['Ralentis. Je veux arriver entière.', 'Tu vas où, comme ça ? À ton propre enterrement ?',
      'Baba Rada dit que la route est longue pour ceux qui courent. J\'ai jamais compris. Ralentis quand même.',
      { si: () => rel('ivanka') < 15, t: 'Roule comme tu veux. De toute façon, tu fais comme tu veux.' }, { n: 3, t: 'Je te dis plus de ralentir. Je ferme les yeux, c\'est tout.' }],
    architecte: [(c) => Mj(L(c.ev.kmh)) + ' à l\'heure' + (c.ev.rue ? ', ' + c.ev.rue : '') + '. La limite est à cinquante. Je le dis, c\'est tout.',
      'Si tu dois me tuer, fais-le proprement. Pas contre un abribus.', 'J\'ai une hanche en titane. Elle n\'a pas été conçue pour ce genre de virage.'],
    liquidateur: ['Vous roulez trop vite pour réagir. Je le note.', 'Lison a peur en voiture. Je comprends mieux, ce soir.'],
    courtier: ['Associé, doucement ! J\'ai un rendez-vous demain, je tiens à y aller !', 'Moi je suis pour la croissance. Pas celle du compteur.'],
    mercure: ['Ça passe. Ça passe.', 'Personne devant.']
  },
  aumone: {
    // Ivanka réagit déjà dans histoire.js : ici, les autres
    architecte: ['Cinq euros. Pour manger ou pour boire. Ça ne nous regarde pas.',
      { n: 3, si: () => ETAT.conscience.aumones >= 3, t: () => Mj(L(ETAT.conscience.aumones)) + ' fois que tu donnes. Je ne le dirai à personne, ça te gênerait.' }],
    liquidateur: ['Je donne aussi. Une fois par an. À des gens qui ne peuvent plus le prendre.'],
    courtier: ['Tu donnes sans contrepartie ? Associé, faut qu\'on parle de ta stratégie.', 'Moi, la Duchesse, je la paie le double. Personne le sait. Toi non plus, d\'ailleurs.'],
    mercure: ['Tiens.', 'C\'est rien. Vraiment rien.']
  },
  bar: {
    ivanka: ['Un verre. Un seul. Après on repart.', { si: est('sorte', 'boite'), t: 'Le Krach. J\'ai dépanné la voiture du videur, une fois. Il me laisse passer depuis.' },
      { si: est('nomme', 'metro'), t: 'Le Dernier Métro. Le barman me fait la gueule. J\'ai enlevé sa Twingo, l\'an dernier, devant la pharmacie.' },
      { si: (c) => c.visites >= 3, t: 'T\'as tes habitudes, ici. C\'est bien. C\'est un peu triste, mais c\'est bien.' }],
    architecte: ['Je prends un café. Ici, il est mauvais, mais il est honnête.', { si: est('sorte', 'boite'), t: 'Je suis trop vieux pour cet endroit. Les basses me rentrent dans la hanche.' },
      'Assieds-toi dos au mur. Je sais. Tu le fais déjà.'],
    liquidateur: ['Je ne bois pas en service. Je suis toujours en service.'],
    courtier: ['Ah, un endroit où on paie en liquide. Je me sens chez moi.'],
    mercure: ['Un verre. Et je rentre.', { si: (c) => c.ev.nomme === 'metro' && c.visites >= 3, t: 'Il me reconnaît, maintenant. Ça fait bizarre.' }, { si: est('sorte', 'boite'), t: 'Personne regarde personne. Parfait.' }]
  },
  garage: {
    ivanka: ['Ton garage sent l\'huile et la clope froide. J\'aime bien.', { si: est('archi', true), t: 'Bonsoir, Monsieur l\'Architecte. Oui, c\'est encore moi.' },
      { si: () => fait('depanneuse'), t: 'On reste pas longtemps. J\'ai des voitures à cacher, moi.' }],
    // l'Architecte au garage : il voit ce que Mercure ramène, pas ce qu'il a fait
    architecteQg: ['Te voilà. La cafetière est chaude. Enfin, tiède.', 'Ferme la porte. La pluie rentre, et le reste aussi.',
      { si: (c) => c.ev.h >= 28.1 && c.ev.h < 28.6, t: 'Quatre heures et quart. Quelque part, le Marché recalcule ta cote. Assieds-toi.' },
      { si: (c) => c.ev.pv < 40, t: 'Tu saignes. Assieds-toi, et ne touche à rien.' },
      { si: (c) => c.ev.menace > 0, t: 'Tu ramènes la Conformité chez moi ? Le garage est un refuge, pas une enseigne.' },
      { si: (c) => !!c.ev.voitureDevant, t: (c) => 'C\'est à qui, ' + V(c.ev.voitureDevant) + ' devant la porte ? Non. Ne réponds pas.' },
      { si: (c) => c.ev.aPied && c.ev.cramees.length > 0, t: 'Tu rentres à pied. Je ne demande pas où est la voiture. Je l\'imagine assez bien.' },
      { si: (c) => c.ev.duree >= 120 && c.ev.passants + c.ev.agents >= 2, t: 'Tu as la tête de quelqu\'un qui a fait quelque chose. Je ne demande pas.' },
      { n: 5, t: 'Tu rentres, tu repars. Je commence à reconnaître le bruit de tes pas dans la cour.' }],
    mercure: ['Chez moi. Enfin, chez lui.', 'Personne. Tant mieux.', { si: (c) => c.ev.pv < 40, t: 'Faut que je m\'allonge. Deux minutes.' }]
  },
  pluie: {
    ivanka: ['Il pleut plus. T\'as vu ? Il pleut plus.', 'Baba Rada dit que quand la pluie s\'arrête, c\'est qu\'elle prépare un mauvais coup.',
      { si: () => !!C().cielCouvert || fait('retournement'), t: 'Ils ont coupé la pluie. Quelqu\'un, quelque part, a décidé qu\'on pouvait sortir ce soir.' }],
    architecte: ['La pluie s\'arrête. Profite. Ça ne dure jamais.', { si: () => fait('canape') && C().aveuArchi === 'dit', t: 'Sec. Comme le soir du canapé. Tu m\'avais dit la vérité, ce soir-là. Je n\'en ai toujours rien fait.' },
      { si: () => fait('canape') && C().aveuArchi === 'ment', t: 'Sec. Comme le soir du canapé. Tu m\'avais parlé d\'un label. Je n\'y ai jamais cru.' },
      { si: () => fait('canape') && C().aveuArchi === 'tait', t: 'Sec. Comme le soir du canapé. Tu n\'avais rien dit, ce soir-là. Tu peux continuer, remarque.' },
      { si: () => !!C().cielCouvert, t: 'Ils ont rappelé les drones. Cette nuit ne les inquiète pas. Moi, si.' }],
    liquidateur: ['Plus de pluie. Les drones voient mieux. Restez à couvert.'],
    courtier: ['Tiens, il fait sec. Quelqu\'un a dû payer.'],
    mercure: ['Il pleut plus.', 'Ah. Le ciel.', 'Ça fait bizarre, sans.']
  },
  attente: {
    ivanka: ['On attend quoi ? Que ta cote remonte toute seule ?', 'Si on reste plantés là, je rentre à pied.', 'Tu réfléchis ou tu dors ? Ça se voit pas, chez toi.',
      'Baba Rada dit qu\'un homme qui bouge pas, c\'est un sage ou un con. Je te laisse choisir.',
      { si: () => C().ivanka1 === 'cafe', t: 'À la fourrière, t\'avais offert un café. Là, t\'offres rien. Même pas une direction.' },
      { si: () => C().aveuIvanka === 'ment', t: 'Tu sais à quoi je pense, quand t\'attends comme ça ? À Lille. Du recouvrement, tu m\'as dit.' },
      { si: (c) => C().aveuIvanka === 'dit' && c.ev.voiture, t: 'Tu tapotes le volant. Trois coups, toujours trois. Tu t\'en rends même plus compte.' },
      { n: 2, t: 'Encore planté. Tu fais souvent ça, regarder le vide ?' }],
    architecte: ['Nous attendons. Je ne sais pas quoi, mais nous le faisons bien.',
      { si: (c) => c.ev.voiture && M.meteo.pluie > 0.2, t: (c) => 'Ça fait ' + L(c.minutes) + ' minutes qu\'on n\'a pas bougé. J\'ai compté les gouttes sur le pare-brise. J\'ai arrêté à trois cents.' },
      'Je rallume ma cigarette. Tu me diras quand on repart.',
      'À la banque, on payait des gens pour attendre comme ça. On appelait ça de la réflexion stratégique.'],
    liquidateur: ['J\'ai l\'habitude d\'attendre. C\'est quatre-vingts pour cent du métier.', 'Vous attendez un signal ? Il ne viendra pas.'],
    courtier: ['Associé, le temps, c\'est de l\'argent. Là, on perd les deux.', 'On attend quoi ? Moi j\'attends jamais. Je me fais attendre.'],
    mercure: ['Débrouillez-vous pour survivre... Non. C\'est pas ça, la suite.', 'Bon. Et maintenant ?', 'Je fais quoi, là ?', { n: 3, t: 'Faut que je bouge. Je bouge pas.' }]
  }
};

/* ======================================================================
   La mémoire : ce que chacun a vu (persistant, dans la sauvegarde), les souvenirs qu'on peut rappeler
   ====================================================================== */
function memoire() {
  let m = ETAT.commentaires;
  if (!m || m.v !== 1) m = ETAT.commentaires = { v: 1, vus: {}, dits: {}, nuit: { j: ETAT.jour }, souv: [], rec: [], id: 0 };
  if (m.nuit.j !== ETAT.jour) m.nuit = { j: ETAT.jour };
  return m;
}
function compter(m, qui, sit) { (m.vus[qui] ||= {})[sit] = (m.vus[qui][sit] || 0) + 1; }
// un souvenir : ce qui s'est passé, quand, devant qui
function noter(type, temoins, d) {
  const m = memoire();
  const s = { id: ++m.id, type, j: ETAT.jour, h: heureNuit(), t: temoins, d, civ: ETAT.conscience.civils };
  m.souv.push(s);
  // on garde les derniers de chaque sorte (les passants plus longtemps : on les compte)
  const garde = (k) => (k === 'passant' ? 40 : 5);
  const par = {};
  for (let i = m.souv.length - 1; i >= 0; i--) { const x = m.souv[i]; par[x.type] = (par[x.type] || 0) + 1; if (par[x.type] > garde(x.type)) m.souv.splice(i, 1); }
  return s.id;
}
// un souvenir défait par l'histoire (reprise d'une étape de mission : les morts n'ont pas eu lieu) ne se rappelle pas
function valide(s) {
  if (s.j > ETAT.jour) return false;
  if (s.type === 'passant' && ETAT.conscience.civils < s.civ) return false;
  return true;
}
function rappel(type, qui, sidCourant) {
  const m = memoire(), hn = heureNuit();
  for (let i = m.souv.length - 1; i >= 0; i--) {
    const s = m.souv[i];
    if (s.type !== type || s.id === sidCourant || !valide(s)) continue;
    if (qui !== 'mercure' && !s.t.includes(qui)) continue;
    if ((s.r && s.r[qui] || 0) >= 2) continue;
    // « comme la dernière fois » : pas pour ce qui vient d'arriver
    if (s.j === ETAT.jour && hn - s.h < 1) continue;
    return s;
  }
  return null;
}
// combien de passants celui-là a vu mourir, d'après les souvenirs encore valides
function passantsVus(qui) {
  if (qui === 'mercure') return Math.max(1, ETAT.conscience.civils);
  return Math.max(1, memoire().souv.filter((s) => s.type === 'passant' && s.t.includes(qui) && valide(s)).length);
}
const empreinte = (t) => { let h = 0; for (let i = 0; i < t.length; i++) h = (Math.imul(h, 31) + t.charCodeAt(i)) | 0; return h; };

/* ======================================================================
   L'état du module (pas sauvegardé : ce qui se passe maintenant)
   ====================================================================== */
const nouvelleSortie = () => ({ debut: S.t, vols: [], cramees: [], passants: 0, agents: 0, poursuite: 0, morts: 0 });
const S = {
  t: 0, tDernier: -99, tParole: -99, parle: {}, derniers: {}, historique: [], file: [], entrants: [], depenses: [], ignorer: false,
  joueur: null, etat: null, mort: null, saisi: null, echec: null, photoAvant: null, voitureJoueur: null, dedans: undefined, meteo: null, arretPluie: null,
  ancre: null, tenus: {}, poursuite: null, combat: { n: 0, t: -99 }, bar: { j: -1, nb: 0, montant: 0 }, sortie: null,
  vole: new WeakSet(), feux: new WeakSet(), abimees: new WeakSet(), renverses: new WeakSet(), tChoc: -99, tTirs: -99, tTirAmi: {},
  sec: false, reserve: false, blesse: false, trace: null
};
S.sortie = nouvelleSortie();

/* ---------- Qui est là ---------- */
function cleDe(p) { return p && ['ivanka', 'architecte', 'liquidateur', 'courtier'].includes(p.type) ? p.type : null; }
function compagnons() {
  const R = crochets.R() || {};
  return Object.values(R.compagnons || {}).filter((p) => p && !p.mort && !p.aTerre && cleDe(p) && M.persos.includes(p));
}
const posDe = (p) => p.vehicule || p;
function present(p, j) {
  if (!p || p.mort || p.aTerre || !M.persos.includes(p)) return false;
  if (p === j) return true;
  if (p.vehicule && p.vehicule === j.vehicule) return true;
  const e = posDe(p), f = posDe(j);
  return Math.hypot(e.x - f.x, e.y - f.y) <= PORTEE;
}
function archiAuGarage(j) {
  const a = (crochets.R() || {}).archiQg;
  return a && !a.mort && M.persos.includes(a) && Math.hypot(a.x - j.x, a.y - j.y) < 260 ? a : null;
}
function temoinsDe(sit, x, y, o) {
  const j = M.joueur, jv = j.vehicule, mode = SIT[sit].temoin, l = [];
  for (const p of compagnons()) {
    const e = posDe(p), dansVoiture = !!jv && p.vehicule === jv;
    let ok;
    if (mode === 'voiture') ok = dansVoiture || (SIT[sit].rayon && Math.hypot(e.x - x, e.y - y) < SIT[sit].rayon);
    else if (mode === 'lieu') ok = dansVoiture || Math.hypot(e.x - x, e.y - y) <= TEMOIN;
    else ok = present(p, j);
    if (ok) l.push({ cle: cleDe(p), p, table: cleDe(p) });
  }
  if (sit === 'garage' && !l.some((w) => w.cle === 'architecte')) { const a = archiAuGarage(j); if (a) l.push({ cle: 'architecte', p: a, table: 'architecteQg' }); }
  return l;
}

/* ---------- Ce qui arrive : on compte, on se souvient, on met en file ---------- */
function signaler(sit, d = {}, o = {}) {
  const def = SIT[sit], j = M.joueur;
  if (!def || !j) return null;
  const m = memoire();
  const e = posDe(j);
  const x = o.x != null ? o.x : e.x, y = o.y != null ? o.y : e.y;
  const temoins = o.temoins || temoinsDe(sit, x, y, o);
  for (const w of temoins) compter(m, w.cle, sit);
  compter(m, 'mercure', sit);
  m.nuit[sit] = (m.nuit[sit] || 0) + 1;
  const sid = o.souvenir ? noter(o.souvenir, temoins.map((w) => w.cle), o.dSouvenir || d) : null;
  if (S.t - (S.derniers[sit] != null ? S.derniers[sit] : -1e9) < def.recharge) return null;
  if (!o.force && H() > def.proba) return null;
  const apres = S.t + (o.apres || 0);
  const ev = { sit, d, x, y, t: S.t, apres, fin: apres + def.ttl, temoins, deja: o.deja || [], qui: o.qui || null, sid, valide: o.valide || null };
  // le plus récent d'une même sorte remplace l'ancien
  S.file = S.file.filter((x2) => x2.sit !== sit);
  S.file.push(ev);
  if (S.file.length > 10) { S.file.sort((a, b) => SIT[b.sit].prio - SIT[a.sit].prio || b.t - a.t); S.file.length = 10; }
  return ev;
}

/* ---------- Choisir une réplique ---------- */
function contexte(ev, qui) {
  const m = memoire();
  const c = { ev: ev.d, sit: ev.sit, qui, sid: ev.sid, n: ((m.vus[qui] || {})[ev.sit]) || 1, nuit: m.nuit[ev.sit] || 1, dits: ((m.dits[qui] || {})[ev.sit]) || 0, enVoiture: !!(M.joueur && M.joueur.vehicule), mission: !!(crochets.R() || {}).mission };
  if (ev.sit === 'passant') c.n = passantsVus(qui);
  if (ev.sit === 'agent') { const a = Math.max(1, ETAT.conscience.agents || 0); c.n = Math.min(c.n, a); c.nuit = Math.min(c.nuit, a); }
  if (ev.sit === 'menace') {
    const j = M.joueur, e = posDe(j);
    c.voitures = M.vehicules.filter((v) => v.mod.cac && !v.detruit && !v.retraite && v.conducteur && Math.hypot(v.x - e.x, v.y - e.y) < 600).length;
    c.drones = M.persos.filter((p) => p.drone && !p.mort && Math.hypot(p.x - e.x, p.y - e.y) < 500).length;
  }
  if (ev.sit === 'attente') c.minutes = S.ancre ? Math.round(S.t - S.ancre.t) : ATTENTE;
  if (ev.sit === 'bar') c.visites = (((ETAT.habitues || {})[ev.d.id]) || {}).n || 1;
  return c;
}
export function choisirLigne(sit, table, c, o = {}) {
  const l = (LIGNES[sit] || {})[table];
  if (!l) return null;
  const m = memoire();
  const cand = [];
  for (const brut of l) {
    const e = typeof brut === 'string' || typeof brut === 'function' ? { t: brut } : brut;
    if (o.suite && !(e.n >= 2)) continue;
    if (e.n && c.n < e.n) continue;
    if (e.max && c.n > e.max) continue;
    let ok = true;
    try { if (e.si && !e.si(c)) ok = false; } catch (x) { ok = false; }
    if (!ok) continue;
    let s = null;
    if (e.rappel) { s = rappel(e.rappel, c.qui, c.sid); if (!s) continue; }
    let texte = null;
    try { texte = typeof e.t === 'function' ? e.t({ ...c, s }) : e.t; } catch (x) { texte = null; }
    if (!texte) continue;
    cand.push({ texte, souvenir: s, poids: 1 + (e.n ? Math.min(e.n, 4) : 0) + (e.si ? 1.5 : 0) + (s ? 2 : 0) });
  }
  if (!cand.length) return null;
  // ce qui n'a pas été dit récemment ; sinon, ce qui n'a pas été dit tout récemment ; sinon, rien
  const rec = m.rec, recent = new Set(rec), tresRecent = new Set(rec.slice(-20));
  let pool = cand.filter((x) => !recent.has(empreinte(x.texte)));
  if (!pool.length) pool = cand.filter((x) => !tresRecent.has(empreinte(x.texte)));
  if (!pool.length) return null;
  let total = 0; for (const x of pool) total += x.poids;
  let r = H() * total;
  for (const x of pool) { r -= x.poids; if (r <= 0) return x; }
  return pool[pool.length - 1];
}

/* ---------- Parler ---------- */
// un passager garde la position où il est monté : le temps de la réplique, on le pose dans la voiture
function dire(p, texte) {
  const v = p !== M.joueur ? p.vehicule : null, sx = p.x, sy = p.y;
  if (v) { p.x = v.x; p.y = v.y; }
  try { bulle(p, texte); } finally { if (v) { p.x = sx; p.y = sy; } }
  return crochets.dialogueVisible();
}
function retenir(ev, qui, ligne) {
  S.tDernier = S.t; S.parle[qui] = S.t; S.derniers[ev.sit] = S.t;
  S.historique.push(S.t); if (S.historique.length > 6) S.historique.shift();
  const m = memoire();
  (m.dits[qui] ||= {})[ev.sit] = (m.dits[qui][ev.sit] || 0) + 1;
  m.rec.push(empreinte(ligne.texte)); if (m.rec.length > 60) m.rec.shift();
  if (ligne.souvenir) { const s = ligne.souvenir; s.r ||= {}; s.r[qui] = (s.r[qui] || 0) + 1; }
  if (S.trace) S.trace.push({ t: S.t, sit: ev.sit, qui, texte: ligne.texte });
}
function essayer(ev, j) {
  const def = SIT[ev.sit];
  const cands = ev.temoins.filter((w) => (!ev.qui || w.cle === ev.qui) && present(w.p, j));
  cands.sort((a, b) => (S.parle[a.cle] != null ? S.parle[a.cle] : -1e9) - (S.parle[b.cle] != null ? S.parle[b.cle] : -1e9));
  for (const w of cands) {
    const c = contexte(ev, w.cle);
    // l'histoire a déjà fait réagir ce compagnon, à chaud : il ne revient dessus que s'il y a de quoi compter
    const suite = ev.deja.includes(w.cle);
    if (suite && c.n < 2) continue;
    const ligne = choisirLigne(ev.sit, w.table, c, { suite });
    if (!ligne) continue;
    if (dire(w.p, ligne.texte)) { retenir(ev, w.cle, ligne); return true; }
    return false; // le canal a refusé (quelqu'un vient de parler) : on réessaiera
  }
  // personne à côté : Mercure, parfois, pour lui-même
  if (compagnons().some((p) => present(p, j)) || !(def.mercure > 0)) return false;
  if (S.t - (S.parle.mercure != null ? S.parle.mercure : -1e9) < 30) return false;
  if (ev.tirageMercure === undefined) ev.tirageMercure = H() < def.mercure;
  if (!ev.tirageMercure) return false;
  const c = contexte(ev, 'mercure');
  const ligne = choisirLigne(ev.sit, 'mercure', c);
  if (ligne && dire(j, ligne.texte)) { retenir(ev, 'mercure', ligne); return true; }
  return false;
}
function peutParler(j) {
  if (S.t < 15) return false; // on arrive : on laisse le temps de s'installer
  if (M.pause || crochets.ecran() || M.scene || crochets.enScene() || M.cinematique || M.discretion) return false;
  if (j.mort || j.tombe || j.invisible) return false;
  if (crochets.dialogueVisible()) return false;
  if (S.t - S.tParole < SILENCE || S.t - S.tDernier < ECART) return false;
  // le bavardage de voiture arrive : on lui laisse la place
  if (j.vehicule && MENACE.niveau === 0 && crochets.bavardDans() < AVANT_BAVARD) return false;
  const R = crochets.R() || {};
  if (R.echec || (R.mission && SOLENNELLES.has(R.mission.def && R.mission.def.id))) return false;
  return true;
}
function parlerSiPossible(j, enMission) {
  S.file = S.file.filter((e) => e.fin > S.t && (!e.valide || e.valide()));
  if (!S.file.length || !peutParler(j)) return;
  // trois commentaires en une minute et demie : on souffle, sauf pour l'essentiel
  const h = S.historique, fatigue = h.length >= 3 && S.t - h[h.length - 3] < 90 && S.t - S.tDernier < 30;
  const permis = (e) => !enMission || SIT[e.sit].mission;
  // plus grave en route (il attend son délai de quelques secondes) : le moins grave patiente
  const plafond = S.file.filter((e) => e.apres > S.t && e.apres - S.t < 8 && permis(e)).reduce((m, e) => Math.max(m, SIT[e.sit].prio), 0);
  const prets = S.file.filter((e) => e.apres <= S.t && permis(e) && SIT[e.sit].prio >= plafond && (!fatigue || SIT[e.sit].prio >= 85))
    .sort((a, b) => SIT[b.sit].prio - SIT[a.sit].prio || b.t - a.t);
  for (const ev of prets) {
    if (!essayer(ev, j)) continue;
    // ce qui est arrivé en même temps et compte moins s'efface : on ne revient pas en arrière
    S.file = S.file.filter((e) => e !== ev && !(SIT[e.sit].prio < SIT[ev.sit].prio && e.t <= ev.t));
    return;
  }
}

/* ======================================================================
   Ce qu'on écoute
   ====================================================================== */
const pousser = (f) => { if (S.entrants.length < 60) S.entrants.push(f); };
// une erreur ici ne doit jamais remonter dans tuer(), blesser() ou payer() : le jeu passe avant les commentaires
let erreurVue = false;
const ecouter = (nom, f) => bus.on(nom, (d) => { try { f(d || {}); } catch (x) { if (!erreurVue) { erreurVue = true; console.warn('BOBI : commentaires (' + nom + ')', x); } } });
const PERSONNAGES = new Set(['ivanka', 'architecte', 'courtier', 'comptable', 'fantome', 'president', 'liquidateur', 'sacha', 'odile']);
const parJoueur = (q) => { const j = M.joueur; return !!j && (q === j || (q && q.vehicule && q.vehicule.conducteur === j)); };
const hostile = (p) => !p.mort && !p.retraite && (p.faction === 'cac40' || p.faction === 'ennemi');

ecouter('mort', ({ victime, tueur }) => {
  if (!victime) return;
  if (victime === M.joueur) { S.mort = { t: S.t }; return; }
  if (!parJoueur(tueur)) return;
  const x = victime.x, y = victime.y, type = victime.type, faction = victime.faction;
  if (faction === 'civil') {
    // un passant : pas une cible de contrat, pas quelqu'un de l'histoire (Ivanka à la fourrière, le Courtier à sa table)
    if (victime.mission || victime.cible || victime.compagnon || victime.routine || PERSONNAGES.has(type) || (victime.garde && !victime.evenement)) return;
    // histoire.js fait déjà réagir Ivanka et l'Architecte à moins de 300 de la victime (positions brutes)
    const deja = [];
    for (const p of compagnons()) if ((p.type === 'ivanka' || p.type === 'architecte') && Math.hypot(p.x - x, p.y - y) <= 300) deja.push(p.type);
    const enVoiture = !!(M.joueur && M.joueur.vehicule);
    pousser(() => { S.sortie.passants++; signaler('passant', { type, rue: nomRue(x, y), voiture: enVoiture }, { x, y, deja, souvenir: 'passant', apres: deja.length ? 5 : 0.6 }); });
    return;
  }
  if (faction === 'cac40' || faction === 'ennemi') { S.combat.n++; S.combat.t = S.t; }
  if (faction === 'cac40') pousser(() => { S.sortie.agents++; signaler('agent', {}, { x, y, apres: 0.8 }); });
});
ecouter('blesse', ({ cible, source, type }) => {
  const j = M.joueur;
  if (!j || source !== j || !cible || cible.mort || !cible.compagnon) return;
  const p = compagnons().find((q) => q === cible);
  if (!p) return;
  const cle = cleDe(p);
  if (S.t - (S.tTirAmi[cle] || -99) < 5) return;
  S.tTirAmi[cle] = S.t;
  pousser(() => signaler('tirAmi', { type }, { qui: cle, temoins: [{ cle, p, table: cle }], force: true }));
});
ecouter('renverse', ({ p, v }) => {
  const j = M.joueur;
  if (!j || !p || !v || v.conducteur !== j || p.faction !== 'civil' || p.mission || S.renverses.has(p)) return;
  S.renverses.add(p);
  const x = p.x, y = p.y;
  pousser(() => { if (!p.mort) signaler('renverse', { rue: nomRue(x, y) }, { x, y }); });
});
ecouter('choc', ({ v, force }) => {
  const j = M.joueur;
  if (!j || v !== j.vehicule || v.conducteur !== j || force < 110 || S.t - S.tChoc < 1.5) return;
  S.tChoc = S.t;
  pousser(() => signaler('choc', { contre: 'mur', force }));
});
ecouter('chocVoiture', ({ a, b }) => {
  const j = M.joueur, jv = j && j.vehicule;
  if (!jv || jv.conducteur !== j || (a !== jv && b !== jv) || S.t - S.tChoc < 1.5) return;
  const autre = a === jv ? b : a, force = jv.chocs || 0;
  if (force < 90) return;
  S.tChoc = S.t;
  const contre = autre.mod.cac ? 'cac' : autre.mod.velo ? 'velo' : !autre.conducteur ? 'garee' : 'voiture';
  pousser(() => signaler('choc', { contre, force }));
});
ecouter('carjacking', ({ v }) => {
  if (!v) return;
  S.vole.add(v);
  pousser(() => { S.sortie.vols.push(v.type); signaler('carjacking', { modele: v.type }, { x: v.x, y: v.y, souvenir: 'vol' }); });
});
ecouter('entre', ({ p, v }) => {
  if (!v || p !== M.joueur) return;
  pousser(() => {
    const j = M.joueur, R = crochets.R() || {};
    if (v.conducteur !== j || v.mienne || S.vole.has(v)) return;
    S.vole.add(v);
    if (R.mission && (R.mission.entites || []).includes(v)) return;
    S.sortie.vols.push(v.type);
    signaler('voiture', { modele: v.type, alarme: (v.alarmeSonne || 0) > 0, cac: !!v.mod.cac }, { x: v.x, y: v.y, souvenir: 'vol', apres: 0.5 });
  });
});
ecouter('tir', ({ tireur }) => {
  const j = M.joueur;
  if (!j || tireur !== j || S.t - S.tTirs < 10) return;
  pousser(() => {
    const R = crochets.R() || {};
    if (R.mission || S.t - S.tTirs < 10) return;
    const e = posDe(j);
    if (M.persos.some((p) => hostile(p) && Math.hypot(posDe(p).x - e.x, posDe(p).y - e.y) < 350)) return;
    S.tTirs = S.t;
    signaler('tirs', {});
  });
});
ecouter('menaceMonte', ({ niveau, raison }) => {
  pousser(() => {
    const j = M.joueur;
    if (!j || j.tombe) return;
    if (!S.poursuite) S.poursuite = { t: S.t, max: 0, j, dits: new Set() };
    S.poursuite.max = Math.max(S.poursuite.max, niveau);
    if (S.poursuite.dits.has(niveau)) return; // un niveau, une remarque par poursuite
    S.poursuite.dits.add(niveau);
    signaler('menace', { niveau, raison }, { apres: 1.5 });
  });
});
ecouter('menaceZero', () => {
  pousser(() => {
    const p = S.poursuite, j = M.joueur;
    S.poursuite = null;
    if (!p || !j || p.j !== j || j.tombe || S.mort || p.max < 1) return;
    S.sortie.poursuite = Math.max(S.sortie.poursuite, p.max);
    signaler('seme', { niveau: p.max, duree: Math.round(S.t - p.t) }, { souvenir: p.max >= 3 ? 'poursuite' : null, dSouvenir: { niveau: p.max } });
  });
});
ecouter('barrage', () => pousser(() => { if (MENACE.niveau >= 3) signaler('barrage', {}); }));
ecouter('vehiculeDetruit', ({ v }) => {
  if (!v || v !== S.voitureJoueur) return;
  pousser(() => {
    const j = M.joueur;
    if (!j || j.tombe || S.mort || Math.hypot(v.x - j.x, v.y - j.y) > 400) return;
    S.sortie.cramees.push(v.type);
    signaler('explosee', { modele: v.type }, { x: v.x, y: v.y, souvenir: 'cramee', apres: 1 });
  });
});
ecouter('aumone', () => pousser(() => signaler('aumone', {}, { apres: 1.5 })));
ecouter('depense', ({ n }) => {
  if (!(n > 0)) return;
  if (S.saisi && !S.saisi.amende) { S.saisi.amende = n; return; }
  // partout, on paie d'abord et on reçoit ensuite : la photo prise au premier paiement est l'état d'avant l'achat
  if (!S.depenses.length) S.photoAvant = photo(M.joueur);
  S.depenses.push({ n, dedans: M.dedans || null });
});
ecouter('nuitRecommence', () => { S.ignorer = true; });
ecouter('dormir', () => { S.ignorer = true; });
ecouter('arrete', () => { S.saisi = { t: S.t, amende: 0 }; });
ecouter('courseDepart', ({ mise }) => { if (mise > 0) pousser(() => signaler('miseCourse', { mise })); });
ecouter('courseFin', (r) => {
  if (!r || ['mort', 'saisi', 'mission', 'annulee'].includes(r.raison)) return;
  pousser(() => signaler('course', { place: r.place, gain: r.gain || 0, abandon: !!r.abandon, mise: r.mise || 0 }, { apres: 1.5 }));
});
ecouter('missionLancee', () => { S.ancre = null; });

/* ======================================================================
   Ce qu'on observe à chaque pas
   ====================================================================== */
// tenu longtemps : vrai une fois quand la condition dure assez, puis il faut qu'elle cesse pour recommencer
function tenu(cle, cond, seuil, dt) {
  const k = S.tenus[cle] || (S.tenus[cle] = { t: 0, fait: false });
  if (!cond) { k.t = 0; k.fait = false; return false; }
  k.t += dt;
  if (!k.fait && k.t >= seuil) { k.fait = true; return true; }
  return false;
}
// à contresens : sur une rue à circulation, du mauvais côté de l'axe (on roule à droite)
function contresens(v) {
  const sp = vitesse(v);
  if (sp < 95) return null;
  const tx = v.x / TS, ty = v.y / TS;
  for (const r of routes) {
    if (!r.t || r.larg < 4) continue;
    const c = r.c0 + r.larg / 2;
    if (r.axe === 'h') {
      if (tx < r.a0 || tx > r.a1 + 1 || Math.abs(ty - c) > r.larg / 2) continue;
      if (Math.abs(v.vx) < sp * 0.85) continue;
      return Math.sign(v.vx) * (ty - c) < -0.6 ? r : null;
    }
    if (ty < r.a0 || ty > r.a1 + 1 || Math.abs(tx - c) > r.larg / 2) continue;
    if (Math.abs(v.vy) < sp * 0.85) continue;
    return Math.sign(v.vy) * (tx - c) > 0.6 ? r : null;
  }
  return null;
}
const dansLa = (v) => () => !!M.joueur && M.joueur.vehicule === v;
const PLUVIEUX = new Set(['bruine', 'pluie', 'averse', 'orage']), SECS = new Set(['sec', 'nuageux']);
function photo(j) {
  const armes = ETAT.armes || {};
  let reserves = 0; for (const k in armes) reserves += (armes[k] && armes[k].reserve) || 0;
  return {
    armes: Object.keys(armes), reserves, vehicules: (ETAT.vehicules || []).slice(), blindage: j ? j.blindage || 0 : 0, garderobe: (ETAT.garderobe || []).length,
    peintures: JSON.stringify(ETAT.peintures || {}), neons: JSON.stringify(ETAT.neons || {}), rachats: ETAT.rachatsDetail || 0, aumones: (ETAT.conscience || {}).aumones || 0
  };
}
// les dépenses : on les classe d'après ce qui a changé depuis le premier paiement (achats au téléphone compris)
function classerDepenses(j, enMission) {
  if (!S.depenses.length) return;
  const l = S.depenses; S.depenses = [];
  if (S.ignorer || enMission || !S.photoAvant) return;
  const avant = S.photoAvant, apres = photo(j);
  S.photoAvant = null;
  const total = l.reduce((a, x) => a + x.n, 0);
  const b = l[l.length - 1].dedans, sorte = b && b.sorte;
  const nv = apres.vehicules.filter((k) => !avant.vehicules.includes(k));
  const na = apres.armes.filter((k) => !avant.armes.includes(k));
  if (nv.length) return signaler('achatVoiture', { modele: nv[nv.length - 1], prix: total });
  if (na.length) return signaler('achatArme', { arme: na[na.length - 1], prix: total });
  if (apres.blindage > avant.blindage && total >= 500) return signaler('gilet', { prix: total });
  if (apres.reserves > avant.reserves) return signaler('munitions', { prix: total });
  if (apres.garderobe > avant.garderobe) return signaler('tenue', { cle: ETAT.tenue });
  if (apres.neons !== avant.neons) return signaler('pignon', { quoi: 'neon' });
  if (apres.peintures !== avant.peintures) return signaler('pignon', { quoi: 'peinture' });
  if (apres.rachats > avant.rachats) return signaler('rachat', { n: apres.rachats });
  if (apres.aumones > avant.aumones && total >= 50 && total < 200) return signaler('don', { prix: total });
  if (sorte === 'bar' || sorte === 'boite') {
    if (sorte === 'bar' && b.nomme === 'metro' && total === 10) return signaler('jeu', { quoi: 'billard', ou: 'bar' });
    if (sorte === 'boite' && total === 15) return null; // l'entrée du Krach
    if (S.bar.j !== ETAT.jour) S.bar = { j: ETAT.jour, nb: 0, montant: 0 };
    S.bar.nb += l.length; S.bar.montant += total;
    if (S.bar.nb >= 2) return signaler('verres', { nb: S.bar.nb, montant: S.bar.montant });
    return null;
  }
  if (sorte === 'tabac' && total === 2) return signaler('jeu', { quoi: 'ticket' });
  if (sorte === 'salleJeux') return signaler('jeu', { quoi: total <= 1 ? 'arcade' : 'billard', ou: 'salleJeux' });
  if (total >= 1000) return signaler('grosseDepense', { prix: total });
  return null;
}
function suivreJoueur(j) {
  if (S.etat !== ETAT) { S.etat = ETAT; S.file = []; S.sortie = nouvelleSortie(); S.bar = { j: -1, nb: 0, montant: 0 }; S.poursuite = null; }
  if (S.joueur === j) return;
  const ancien = S.joueur;
  S.joueur = j;
  // ce qui attendait appartient à l'avant : on repart propre
  S.file = []; S.entrants = []; S.depenses = []; S.photoAvant = null; S.ancre = null; S.poursuite = null; S.combat = { n: 0, t: -99 };
  if (ancien && S.mort) { S.sortie.morts++; signaler('retourMort', {}, { apres: 2.5 }); }
  else if (ancien && S.saisi) signaler('saisi', { amende: S.saisi.amende || 0 }, { apres: 2 });
  S.mort = null; S.saisi = null;
}
function observer(j, dt, enMission) {
  const R = crochets.R() || {};
  const v = j.vehicule && j.vehicule.conducteur === j ? j.vehicule : null;
  if (v) S.voitureJoueur = v;
  // la conduite
  const kmh = v ? Math.round(vitesse(v) * 0.42) : 0;
  const surRoute = v && tuile(Math.floor(v.x / TS), Math.floor(v.y / TS)) === T.ROUTE;
  if (tenu('vitesse', !!v && !M.courseActive && surRoute && kmh >= 88, 2.5, dt)) signaler('vitesse', { kmh, rue: rueDicible(nomRue(v.x, v.y)) }, { valide: dansLa(v) });
  const sens = v && !M.courseActive ? contresens(v) : null;
  if (tenu('contresens', !!sens, 2.5, dt)) signaler('contresens', { rue: rueDicible(sens.nom) }, { valide: dansLa(v) });
  const surTrottoir = v && !v.mod.velo && vitesse(v) > 80 && tuile(Math.floor(v.x / TS), Math.floor(v.y / TS)) === T.TROTTOIR;
  if (tenu('trottoir', !!surTrottoir && !M.courseActive, 1.2, dt)) signaler('trottoir', {}, { valide: dansLa(v) });
  // la voiture qui brûle, qui fume, qui n'a plus d'essence
  // le feu : on le dit à celui qui est encore dedans (« Sors ! » n'a pas de sens une fois dehors)
  if (v && v.feu > 0 && !v.detruit && !S.feux.has(v)) { S.feux.add(v); signaler('feu', { modele: v.type }, { x: v.x, y: v.y, valide: () => M.joueur.vehicule === v && !v.detruit }); }
  if (v && !v.mod.velo && v.pv < v.pvMax * 0.3 && !(v.feu > 0) && !S.abimees.has(v)) { S.abimees.add(v); signaler('abimee', { modele: v.type, mienne: !!v.mienne }, { valide: dansLa(v) }); }
  if (v && v.mienne && M.jaugeEssence != null) {
    const e = M.jaugeEssence;
    if (e <= 0) { if (!S.sec) { S.sec = true; signaler('essence', { vide: true, pct: 0 }, { valide: dansLa(v) }); } } else if (e > 0.05) S.sec = false;
    if (e > 0 && e < 0.12) { if (!S.reserve) { S.reserve = true; signaler('essence', { vide: false, pct: Math.max(1, Math.round(e * 100)) }, { valide: dansLa(v) }); } } else if (e > 0.2) S.reserve = false;
  }
  // Mercure en sang
  if (j.pv < j.pvMax * 0.3 && !j.tombe) { if (!S.blesse) { S.blesse = true; signaler('blesse', {}, { valide: () => M.joueur.pv < M.joueur.pvMax * 0.5 }); } } else if (j.pv > j.pvMax * 0.55) S.blesse = false;
  // la fin d'un combat : au moins deux adversaires tombés, et plus personne autour
  if (S.combat.n >= 2 && S.t - S.combat.t > 3.5) {
    const e = posDe(j);
    if (!M.persos.some((p) => hostile(p) && Math.hypot(posDe(p).x - e.x, posDe(p).y - e.y) < 380)) { signaler('combatFini', { n: S.combat.n }); S.combat = { n: 0, t: -99 }; }
  }
  if (S.t - S.combat.t > 45) S.combat.n = 0;
  // une mission ratée, puis reprise ou laissée tomber (la mort a ses propres mots)
  if (R.echec && !S.echec) S.echec = { id: R.mission && R.mission.def && R.mission.def.id, mort: !!(S.mort || j.tombe) };
  if (!R.echec && S.echec) {
    const e = S.echec; S.echec = null;
    if (!e.mort) { if (R.mission) signaler('reprise', { id: e.id }, { apres: 2 }); else if (e.id && !fait(e.id)) signaler('abandon', { id: e.id }, { apres: 1.5 }); }
  }
  // entrer quelque part : un bar, une boîte, le Garage 15
  const b = M.dedans || null;
  if (b !== S.dedans) {
    const premier = S.dedans === undefined;
    S.dedans = b;
    if (!premier && b && !enMission) {
      if ((b.sorte === 'bar' || b.sorte === 'boite') && !b.ferme && !M.sortieIvanka) signaler('bar', { id: b.id, nom: b.nom, sorte: b.sorte, nomme: b.nomme || null }, { apres: 1.2 });
      if (b.nom === 'Garage 15') {
        const s = S.sortie, dv = M.derniereVoiture;
        signaler('garage', {
          vols: s.vols.slice(), cramees: s.cramees.slice(), passants: s.passants, agents: s.agents, poursuite: s.poursuite, morts: s.morts, duree: Math.round(S.t - s.debut),
          aPied: !j.vehicule, voitureDevant: dv && !dv.mienne && !dv.detruit && Math.hypot(dv.x - j.x, dv.y - j.y) < 220 ? dv.type : null,
          pv: Math.round(j.pv / j.pvMax * 100), menace: MENACE.niveau, h: heureNuit(), archi: !!archiAuGarage(j)
        }, { apres: 1 });
        S.sortie = nouvelleSortie();
      }
    }
  }
  // la pluie qui s'arrête (pas celle qu'une mission a choisie)
  const et = M.meteo && M.meteo.etat;
  if (S.meteo && PLUVIEUX.has(S.meteo) && SECS.has(et) && !M.meteoForcee && !M.aube) S.arretPluie = S.t;
  if (PLUVIEUX.has(et)) S.arretPluie = null;
  if (S.arretPluie != null && M.meteo.pluie < 0.12) { S.arretPluie = null; if (!enMission) signaler('pluie', {}); }
  S.meteo = et;
  // l'attente : immobile dehors, sans rien à faire de pressé
  const e = posDe(j);
  // en mission, seulement pendant un trajet sans minuteur : on traîne, et quelqu'un le remarque
  const etape = enMission && R.mission && R.mission.etape, trajet = !!etape && ['aller', 'voiture', 'livrer'].includes(etape.type) && M.minuteur == null;
  if (!S.ancre || Math.hypot(e.x - S.ancre.x, e.y - S.ancre.y) > 8 || M.scene || crochets.enScene() || M.dedans || MENACE.niveau > 0 || (enMission && !trajet) || M.courseActive) S.ancre = { x: e.x, y: e.y, t: S.t, fait: false };
  else if (!S.ancre.fait && S.t - S.ancre.t >= ATTENTE) { S.ancre.fait = true; const a = S.ancre; signaler('attente', { voiture: !!j.vehicule }, { valide: () => S.ancre === a }); }
}

/* ======================================================================
   Le pas (branché dans systemes.vie, comme les autres)
   ====================================================================== */
export function majCommentaires(dt, enMission) {
  const j = M.joueur;
  if (!j || j.invisible) return;
  S.t += dt;
  // la parole des autres (aparté, appel, scène, bavardage) : on laisse un silence derrière
  if (crochets.dialogueVisible() || M.scene || crochets.enScene()) S.tParole = S.t;
  suivreJoueur(j);
  const l = S.entrants; S.entrants = [];
  for (const f of l) { try { f(); } catch (x) { console.warn('BOBI : commentaire', x); } }
  classerDepenses(j, enMission);
  S.ignorer = false;
  observer(j, dt, enMission);
  parlerSiPossible(j, enMission);
}

// pour les essais (scratchpad) : l'intérieur, sans rien changer au jeu
export const _essai = { S, SIT, LIGNES, memoire, signaler, choisirLigne, contexte, rappel, noter, enLettres, quand, crochets };
