/* Ce qui fait vivre la ville : les gens dans les bâtiments ouverts, les commerçants (on achète avec E),
   la file de la banque alimentaire, les fumeurs devant les bars, les pigeons, les rats, la vapeur. */
import { M, bus, ajouterPerso, bulle, autour, estVehicule, sortir } from './monde.js';
import { batiments, props, TS, T, tuile, OX, OY } from './carte.js';
import { lookCivil, LOOKS } from './persos.js';
import { ETAT, payer, gagner } from './etat.js';
import { notifier } from './hud.js';
import { H } from './util.js';
import { MENACE } from './menace.js';
import { accueil, PATRONS } from './quartier.js';
import { facteurPrix, cote } from './cote.js';
import { optionsLieu, TEXTES_ROLES, PAROLES_ROLES, NOMS_ROLES } from './lieux.js';

let dire = () => {}; // parler(), branché par main (évite une dépendance circulaire avec l'histoire)
export function brancher(o) { dire = o.parler; }

const COMMERCANTS = new Set(['barman', 'cuisto', 'buraliste', 'epicier', 'pharmacien', 'veilleur', 'guichetier', 'dede', 'serveur', 'barmaid', 'videur', 'fripier', 'gerant', 'mecano']);
// ce que l'histoire a déjà fait, et le temps qu'il fait : les répliques s'en souviennent
const accompli = (id) => ETAT.missions.includes(id);
const CH = () => ETAT.choix || {};
const pleutDehors = () => ['bruine', 'pluie', 'averse', 'orage'].includes(M.meteo && M.meteo.etat);
// une liste de base et des morceaux qui s'ajoutent selon l'état ; jamais de hasard dedans (on la relit pour piocher)
const plus = (base, ...extras) => { const l = base.slice(); for (const [si, t] of extras) if (si) l.push(...t); return l; };
const PAROLES = {
  get barman() {
    return plus([
      "Qu'est-ce que je te sers ? Et me dis pas « un truc fort », tout le monde dit ça.",
      "Les cacahuètes sont gratuites. Elles sont salées pour que tu reprennes à boire. Je te le dis, comme ça t'es prévenu.",
      "On me demande de noter mes clients, maintenant. Sur une tablette. Je mets cinq à tout le monde. Même à ceux qui vomissent.",
      "T'es pas d'ici. Si, t'es d'ici, mais t'étais parti. Ça se voit, ces choses-là.",
      "Il pleut, alors j'ai du monde. Il pleut tout le temps, alors j'ai du monde tout le temps. Je me plains quand même.",
      "Vouvray, chinon, bière, ou l'eau du robinet. L'eau, elle est gratuite, mais je te regarde de travers.",
      "Mon fils voulait reprendre le bar. Je lui ai montré les comptes. Il fait du droit à Poitiers, maintenant.",
      "La télé, c'est Radio Dividende avec des images. Je coupe le son. Les clients préfèrent deviner.",
      "Bonsoir. On ferme à trois heures. Enfin, on ferme quand le dernier s'endort sur le comptoir."
    ],
    [accompli('depanneuse'), ["Le gars du fond, il est soldé depuis lundi. Je le sers quand même. Il paie en pièces. Les pièces, ça a pas de cote."]],
    [accompli('tooBig'), ["Momo a fermé le Byzance. Les gens viennent ici en parler, ils mangent mes cacahuètes et ils repartent tristes. C'est pas mon métier, la tristesse."]],
    [accompli('trahison'), ["Trois contrôles dans la rue ce soir. Alors tu bois vite, et si on te demande, t'as bu de l'eau."]],
    [accompli('blackMonday'), ["Le terminal de paiement affiche n'importe quoi depuis cette nuit. Alors ce soir, je fais crédit. Première fois en vingt ans. J'ai les mains qui tremblent."]]);
  },
  get cuisto() {
    return plus([
      "Kebab complet, sauce blanche ? Samouraï ? Les deux ? T'as raison, on vit qu'une fois.",
      "La viande vient de Vendée. Enfin, c'est ce qui est écrit sur le carton.",
      "Frites maison. La maison, c'est un sac de dix kilos, mais c'est ma maison.",
      "Vingt ans que je fais des kebabs. J'en mange jamais. Chez moi, c'est des pâtes, comme tout le monde.",
      "Ma note est à 4,2. Si elle descend à 4, le proprio augmente le loyer. Alors je mets des frites en plus à tout le monde.",
      "Les livreurs attendent dehors sous la pluie. Je leur donne un café. Ça compte pas dans la note, mais ça compte.",
      "Oignons ? Je demande, y a des gens qui ont des rendez-vous. Toi, t'as pas une tête de rendez-vous.",
      "Dernière commande à trois heures. Après je nettoie la broche. La broche, c'est un sport de combat."
    ],
    [accompli('tooBig'), ["Le Byzance a fermé, alors tout le monde vient chez moi. Je devrais être content. Je suis pas content. Momo, c'était mon concurrent. C'était mon ami, aussi."]]);
  },
  get buraliste() {
    return plus([
      "Bonsoir. Un ticket ? Le Rente à Vie est à cinq euros, le Petit Crédit à deux. Le Petit Crédit, c'est pour les gens raisonnables.",
      "Paquet de vingt, onze cinquante. Le prix de la santé, qu'ils disent. Ma santé coûte vachement plus cher que ça.",
      "Les jeux à gratter, je les vends à ceux qui ont rien. Les riches ont la Bourse. C'est le même grattage, en plus long.",
      "Des timbres ? J'en ai plus. Plus personne écrit. Sauf l'huissier, et lui il a ses timbres.",
      "J'ouvre à sept heures, je ferme à deux. Je dors au-dessus. J'entends les tickets se gratter dans mes rêves.",
      "Un briquet ? Le vert ou le noir ? Le vert, c'est la couleur de la Tour. Je le vends moins bien."
    ],
    [accompli('depanneuse'), ["Le Bureau de réhabilitation m'a proposé de vendre leurs carnets de rachat. J'ai dit non. Pour l'instant. Ils repassent mardi."]]);
  },
  get epicier() {
    return plus([
      "Ouvert jusqu'à six heures. Je dors trois heures, je rouvre. Ma femme dit que je suis marié au frigo à boissons.",
      "Trois euros la canette. Oui, je sais. La nuit, tout coûte plus cher, même moi.",
      "Les flics achètent ici, les voleurs aussi. Souvent à la même heure. Ils prennent les mêmes chips.",
      "J'ai plus de lait. J'ai jamais de lait. Les gens veulent du lait à deux heures du matin, je sais pas ce qu'ils en font.",
      "Je suis à 410. Si je descends à 300, le bail saute. Alors je fais pas crédit. Même à toi. Surtout à toi, t'as une tête à crédit.",
      "Les rillettes, c'est ma belle-sœur qui les fait. Les gens de l'hygiène disent rien. Ils en achètent.",
      "Le gamin qui vole des bonbons, je le laisse faire. Il me rappelle quelqu'un.",
      "Tu payes en liquide ? Merci. Le liquide, ils le voient moins."
    ],
    [accompli('trahison'), ["Ils ont mis un drone au-dessus de la porte. Il compte les clients. Je lui ai collé une pancarte « souriez ». Il sourit pas."]]);
  },
  get pharmacien() {
    return plus([
      "Pharmacie de garde. La garde, c'est moi, et j'ai pas dormi depuis jeudi.",
      "Montrez. Non, me racontez pas comment c'est arrivé. Je préfère pas savoir, ça m'évite d'avoir un avis.",
      "Ils ont fermé les urgences, alors les urgences, c'est moi. J'ai un diplôme et une boîte de compresses.",
      "Je soigne ce que je peux. Le reste, je l'envoie à la Clinique du Rebond, qui l'envoie vers la sortie.",
      "Pas d'ordonnance ? Tant pis. Ici on soigne d'abord. Les questions, je les pose jamais, j'ai pas le temps.",
      "Asseyez-vous sur le tabouret. Il est pas confortable, c'est voulu, sinon les gens restent."
    ],
    [accompli('depanneuse') && (ETAT.relations.ivanka || 0) > 20, ["Vous connaissez la fille de la fourrière ? Ivanka ? Elle m'amène des gens, la nuit, couchés à l'arrière des voitures. Je pose pas de questions. Je recouds."]]);
  },
  veilleur: [
    "Une chambre ? Soixante euros, salle de bains sur le palier, chauffage quand il veut.",
    "Ici personne demande ton nom. Je note la plaque de la voiture. Les plaques mentent moins.",
    "J'ai des représentants, des maris qui dorment pas chez eux, et des familles que l'huissier a déplacées. Les familles sont les plus calmes.",
    "Le petit-déjeuner, c'est de six à sept. Il est pas compris. Il est pas bon non plus.",
    "La 12 est libre. La 14 aussi, mais le monsieur est encore dedans. Il paie plus depuis mardi. J'ose pas frapper.",
    "Quinze ans que je fais les nuits. Le jour, je sais plus à quoi ça ressemble. Pareil, je crois, avec plus de bruit."
  ],
  get guichetier() {
    return plus([
      "Bonsoir. Votre banque est ouverte vingt-quatre heures sur vingt-quatre pour mieux vous accompagner. C'est écrit sur ma chemise.",
      "Pour une réclamation, téléchargez l'application. L'application vous invitera à revenir au guichet.",
      "Je n'ai pas accès à votre cote. Enfin, si. Mais je n'ai pas le droit de vous dire que j'y ai accès.",
      "Votre conseiller est en rendez-vous. Il est toujours en rendez-vous. Entre nous, je l'ai jamais vu.",
      "Les frais de retrait de nuit, c'est quatre euros. Pour la sécurité. La sécurité, c'est le monsieur à la porte. Il gagne moins que les frais.",
      "Je suis intérimaire. On m'a dit de sourire. Voilà. Je souris."
    ],
    [accompli('blackMonday'), ["Les écrans affichent n'importe quoi depuis cette nuit. On nous a dit de répondre « incident technique ». Je dis « incident technique ». Je comprends rien non plus."]]);
  },
  get dede() {
    return plus([
      "Dédé. Tu m'amènes une bête, je te donne des sous. Je pose pas de questions, j'ai pas le temps d'écouter les réponses.",
      "Volée ? Je veux pas savoir. Une voiture, c'est un chien perdu. Elle a un collier, je l'enlève.",
      "Les grosses berlines, je prends pas. Elles ont des puces partout. Elles appellent leur maître.",
      "La pluie, ça fait rouiller. C'est bon pour moi. Le reste, je m'en fous.",
      "Gare-la entre les deux carcasses, moteur coupé. Elle a besoin de se calmer.",
      "Je donne le prix de la ferraille, plus un peu pour le cuir. Le cuir, je l'aime bien.",
      "Si elle est volée, elle vaut moins. Si elle est très volée, elle vaut plus. Me demande pas pourquoi, c'est comme ça depuis toujours."
    ],
    [accompli('depanneuse'), ["J'ai trois Clio au fond qui sont pas à moi. Si quelqu'un te demande, j'ai rien au fond. J'ai jamais rien eu au fond."]]);
  }
};
export const LIGNES = {
  get dealer() {
    return plus([
      "Tu cherches quoi ? Non, dis rien. T'as pas une tête de client.",
      "Circule, tu fais peur à la clientèle.",
      "Le Marché a rien inventé, nous on notait déjà les clients, on le disait juste pas.",
      "Les costards de la Tour viennent le vendredi, ils paient par virement instantané, ça me fait rire.",
      "Bouge, y a un drone qui tourne, je veux pas qu'il te prenne pour mon associé.",
      "J'ai un BTS commerce, frère, je l'applique.",
      "Le guetteur est malade, alors je guette et je vends, je fais deux postes, comme tout le monde.",
      "Ma mère croit que je bosse chez Indice, à la fibre, faut pas lui dire."
    ],
    [!accompli('quinze'), ["T'es le fils d'Odile, du troisième ? Elle a toujours sa machine à coudre qui fait du bruit la nuit ?"]],
    [accompli('depanneuse'), ["Depuis que les soldés ont plus de compte, je fais crédit, frère, je suis devenu une banque."]]);
  },
  get jeune() {
    return plus([
      "On tient le hall parce que dehors il pleut et dedans y a rien.",
      "T'es le Mercure qui rappait au local ? Mon grand frère dit que t'as pris la grosse tête.",
      "L'ascenseur marche pas depuis 2019, il a une cote, l'ascenseur, elle est à zéro.",
      "On attend rien, on attend, c'est tout.",
      "Le drone passe à 22 h 10 tous les soirs, tu peux régler ta montre dessus.",
      "Moi je vais faire des tutos pour remonter sa cote, ça marche trop, ce genre de trucs.",
      "Ma mère dit de pas te parler, alors je te parle pas, je parle au mur.",
      "La Conformité voulait nos prénoms pour un « programme jeunesse », on a donné des noms de footballeurs.",
      "T'as une clope, t'as un ami, pas de clope, pas d'ami.",
      "Ils ont repeint la tour 2 en vert, la couleur de la Tour Indice, ça donne envie de vomir."
    ],
    [accompli('odile') && !accompli('trahison') && !CH().sacha, ["Sacha est passé avec une voiture neuve, une grise, il nous a même pas regardés."]],
    [accompli('contreMarche') && !accompli('blackMonday'), ["C'est toi, l'actif Mercure ? Wesh, t'es coté en Bourse, toi !"]]);
  },
  get file() {
    return plus([
      "Deux heures que j'attends, pour des pâtes et une conserve, et je reviens quand même.",
      "J'ai un boulot, moi, aide-soignante, je fais la queue après ma garde.",
      "Ils ont supprimé la distribution du jeudi, « rationalisation des flux », c'est écrit sur la porte.",
      "Mes gosses croient que c'est un supermarché où on paie pas, je leur laisse croire.",
      "Si tu doubles, je te tue, doucement, mais je te tue.",
      "Fatou, c'est la seule qui me demande comment je vais, je lui mens, mais elle demande.",
      "Avant, j'étais de l'autre côté de la table, j'étais bénévole, voilà.",
      "Je suis à 305, je suis pas censée être là, et pourtant je suis là.",
      "Garde-moi ma place, je vais pas aux toilettes, je vais pleurer, mais garde-la.",
      "Y a des fruits le mardi, on est quel jour ? Je sais même plus quel jour on est."
    ],
    [accompli('tooBig'), ["La file a doublé en une semaine, y a des costumes, maintenant, ils se mettent au bout, polis."]],
    [accompli('tooBig') && CH().sablier === 'paye', ["Le monsieur en costume, devant, c'est le banquier de la télé, il dit merci à tout le monde."]]);
  },
  get fumeur() {
    return plus([
      "Une clope ? Non, c'est ma dernière, c'est toujours ma dernière.",
      "Je sors fumer pour pas parler à mon beau-frère, je fume beaucoup.",
      "Le patron dit que fumer, ça baisse la cote, alors je fume dehors, comme ça elle me voit pas.",
      "Vingt minutes que je fume la même, il fait trop froid pour rentrer et trop froid pour rester.",
      "T'as du feu ? Le mien a pris l'eau, tout prend l'eau, ici.",
      "Je reprends le sport lundi, ça fait trois ans que c'est lundi.",
      "Tous les soirs je regarde la Tour Indice en fumant, je sais pas pourquoi, elle me regarde pas."
    ],
    [pleutDehors(), ["Fumer sous la pluie, c'est un métier, faut tenir la clope comme un bébé."]],
    [!pleutDehors(), ["Il pleut pas, c'est déjà ça, je vais en fumer deux."]],
    [accompli('contreMarche') && !accompli('blackMonday'), ["Dedans, ils parlent de l'actif Mercure, moi je dis rien, je fume."]]);
  },
  get client() {
    return plus([
      "J'attends quelqu'un. Depuis 2019.",
      "On se connaît ?",
      "Tu bois quoi ? Rien ? T'as raison, c'est cher pour ce que c'est.",
      "Mon cousin dit qu'il fait beau à Joué, il ment tout le temps, mais là il insiste.",
      "J'ai commandé un vouvray, ils m'ont servi un truc qui pique, je dis rien, je suis bien élevé.",
      "Je suis à 488, et toi ? Te vexe pas, c'est pour savoir si on peut boire ensemble.",
      "Ma femme croit que je suis au badminton.",
      "Ils ont mis Radio Dividende, ça parle que de la météo, il pleut, on sait, merci.",
      "Le serveur a une tête à démissionner ce soir, je laisse un pourboire, au cas où.",
      "Je regarde les gens, c'est gratuit, regarder les gens, pour l'instant.",
      "Tu crois qu'on peut être heureux à 340 ? Moi je crois, enfin, je sais pas."
    ],
    [accompli('trahison') && (ETAT.conscience.civils || 0) >= 5, ["Je dis rien, je bois, je te regarde pas, ça te va ?"]],
    [accompli('trahison') && (ETAT.conscience.aumones || 0) >= 3, ["C'est toi qui donnes aux gens sous le pont ? Je t'offrirais un verre, si j'avais de quoi."]]);
  },
  habitant: [
    "Sortez de chez moi !",
    "Prenez la télé, prenez la télé et partez !",
    "C'est le propriétaire qui vous envoie ?",
    "On a payé, le reçu est sur le frigo, regardez !",
    "C'est pour la visite ? On part jeudi, c'est pas encore libre !",
    "Chéri, il y a un monsieur dans le salon !",
    "J'ai rien, j'ai que des dettes, vous voulez des dettes ?",
    "Fermez au moins la porte, le chauffage !"
  ],
  vigile: [
    "Pas de bêtises, monsieur.",
    "Payé au SMIC pour protéger l'argent des autres, me donnez pas l'occasion de voir si j'y tiens.",
    "Entrez, sortez, faites ce que vous voulez, mais lentement.",
    "La caméra au-dessus de moi, elle me surveille, moi, vous, elle s'en fout.",
    "Mon contrat finit vendredi, si vous voulez braquer, attendez samedi.",
    "Neuf ans de boulot, jamais braqué, jamais augmenté non plus.",
    "Les mains hors des poches, c'est pas contre vous, c'est la consigne qui est contre vous."
  ]
};

/* ---------- Peupler les bâtiments quand on s'approche ---------- */
let tVie = 0;
export function majVie(dt) {
  faune(dt);
  tVie -= dt;
  if (tVie > 0) return;
  tVie = 0.5;
  const j = M.joueur;
  if (!j) return;
  const e = j.vehicule || j;
  nommes(e);
  for (const b of batiments) {
    if (!b.occupants || !b.occupants.length) continue;
    const cx = (b.x + b.w / 2) * TS, cy = (b.y + b.h / 2) * TS;
    const d = Math.hypot(cx - e.x, cy - e.y);
    if (!b.peuple && d < 380 && !b.ferme) peupler(b);
    else if (b.peuple && d > 640) { b.peuple = false; M.persos = M.persos.filter((p) => p.batiment !== b || p.mort); }
  }
  // aux terrasses de Plumereau, des gens attablés malgré le temps
  for (const p of props) {
    if (p.type !== 'terrasse') continue;
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    if (!p.peuple && d < 400) {
      p.peuple = true;
      const n = 1 + Math.floor(H() * 3);
      for (let i = 0; i < n; i++) {
        const a = i * 2.1 + H(), q = ajouterPerso({ x: p.x + Math.cos(a) * 7, y: p.y + Math.sin(a) * 7, faction: 'civil', type: 'fetard', look: lookCivil('fetard'), pv: 40, pvMax: 40, ang: a + Math.PI, terrasse: p });
        q.look.parapluie = null; q.look.cigarette = H() < 0.4 ? 1 : 0;
        q.ia = { mode: 'immobile', base: { x: q.x, y: q.y } };
        q.parler = (x) => bulle(x, LIGNES.client[Math.floor(H() * LIGNES.client.length)]); q.parlerTexte = 'parler';
      }
    } else if (p.peuple && d > 640) { p.peuple = false; M.persos = M.persos.filter((q) => q.terrasse !== p || q.mort); }
  }
  for (const p of props) {
    if (p.type !== 'file') continue;
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    if (!p.peuple && d < 460) {
      p.peuple = true;
      for (let i = 0; i < p.n; i++) {
        const type = H() < 0.2 ? 'clodo' : 'passant';
        const q = ajouterPerso({ x: p.x + i * p.ecart, y: p.y + (H() - 0.5) * 3, faction: 'civil', type: 'file', look: lookCivil(type === 'clodo' ? 'clodo' : 'passant'), pv: 40, pvMax: 40, ang: Math.PI, argent: 2, fileDe: p });
        q.ia = { mode: 'immobile', base: { x: q.x, y: q.y } };
        q.parler = (x) => bulle(x, LIGNES.file[Math.floor(H() * LIGNES.file.length)]); q.parlerTexte = 'parler';
      }
    } else if (p.peuple && d > 640) { p.peuple = false; M.persos = M.persos.filter((q) => q.fileDe !== p || q.mort); }
  }
}
function peupler(b) {
  b.peuple = true;
  for (const o of b.occupants) {
    let { x, y } = o;
    if (o.role === 'fumeur' || o.role === 'videur') {
      // devant la porte, sous l'enseigne
      const porte = b.portes[0];
      if (!porte) continue;
      x = (porte[0] + 0.5) * TS + (porte[1] === b.y ? 0 : porte[0] === b.x ? -18 : porte[0] === b.x + b.w - 1 ? 18 : 0);
      y = (porte[1] + 0.5) * TS + (porte[1] === b.y ? -18 : porte[1] === b.y + b.h - 1 ? 18 : 0);
      x += 10;
    }
    if (x == null) continue;
    const role = o.role;
    const commercant = COMMERCANTS.has(role);
    const type = commercant ? 'commercant' : role === 'crack' ? 'crack' : role === 'dealer' ? 'dealer' : role === 'clodo' ? 'clodo' : role === 'vigile' ? 'vigile' : 'passant';
    const look = role === 'dede' ? { ...LOOKS.comptable, corps: '#4a4842', tablier: '#2b2d31' } : lookCivil(role === 'dealer' || role === 'jeune' ? 'jeune' : type === 'commercant' ? 'commercant' : role === 'vigile' ? 'costard' : role === 'client' && H() < 0.4 ? 'fetard' : type);
    if (role === 'fumeur') look.cigarette = 1;
    if (role === 'videur') Object.assign(look, { corps: '#0d0e10', bras: '#0d0e10', bas: '#0d0e10', tablier: null, oreillette: 1, taille: 1.15 });
    if (role === 'danseur') { look.parapluie = null; look.manteau = 0; }
    const p = ajouterPerso({ x, y, faction: 'civil', type, role, look, pv: role === 'vigile' ? 90 : 45, pvMax: role === 'vigile' ? 90 : 45, ang: o.ang || 0, batiment: b, arme: role === 'vigile' ? 'dissuasif' : null, argent: commercant ? 80 + Math.floor(H() * 200) : Math.floor(H() * 40) });
    if (p.arme) p.armes[p.arme] = { chargeur: 12, reserve: 99 };
    if (o.allonge) p.allonge = true;
    p.ia = type === 'crack' ? { mode: 'flane', t: 0, dir: H() * 6.3, pause: 0 } : { mode: o.allonge ? 'allonge' : 'immobile', base: { x, y } };
    if (commercant && b.nomme && PATRONS[b.nomme]) p.nom = PATRONS[b.nomme].nom;
    if (commercant) { p.parler = (q) => commerce(q, b); p.parlerTexte = TEXTES_ROLES[role] || { barman: 'commander', cuisto: 'commander', buraliste: 'acheter', epicier: 'acheter', pharmacien: 'se faire soigner', veilleur: 'prendre une chambre', guichetier: 'parler', dede: 'vendre une voiture' }[role] || 'parler'; }
    else if (LIGNES[role] || LIGNES[type]) { p.parler = (q) => bulle(q, (LIGNES[role] || LIGNES[type])[Math.floor(H() * (LIGNES[role] || LIGNES[type]).length)]); p.parlerTexte = 'parler'; }
  }
}

/* ---------- Les gens de la rue qui ont un nom ---------- */
const piocher = (l) => l[Math.floor(H() * l.length)];
// le Prophète : ancien professeur d'économie, à zéro, il lit la Bourse et il vouvoie tout le monde
const DEMANDES_PROPHETE = [
  "Donnez. À moi ou à n'importe qui, ça m'est égal, je le saurai. Trois fois. Après, je vous dirai ce que les caméras ne regardent pas.",
  "Une pièce, un soir. Puis une autre, un autre soir. Puis une troisième. Je suis un vieux prof, je crois à la répétition.",
  "Trois fois. Pas pour l'argent. Je veux voir si vous revenez. Personne ne revient."
];
function parolesProphete() {
  const meteo = M.meteo && M.meteo.etat;
  const l = [
    "Prébendes Patrimoine a pris 1,8 % à la clôture. Demain soir, averse sur la rive sud, à partir de 23 h. Notez-le. Vous verrez.",
    "J'ai enseigné l'économie vingt-deux ans, à la fac des Tanneurs. J'expliquais que le marché est efficient. Il l'est. Il m'a trouvé en six semaines.",
    "Mes anciens étudiants travaillent à la Tour. Ils me donnent deux euros en détournant les yeux. Je leur avais mis de bonnes notes. J'aurais dû être plus sévère.",
    "Je suis à zéro depuis le trois mars. Ils m'ont envoyé le courrier à mon ancienne adresse. Une lettre recommandée pour un mort. Ils sont très organisés."
  ];
  if (meteo === 'sec' || meteo === 'nuageux') l.push("Ce soir, sec. Les volumes étaient plats à la clôture : personne à saisir, personne à garder chez soi. Profitez-en. Ça ne tient jamais deux nuits.");
  else l.push("Il pleut. Évidemment. La Banque du Sablier a ouvert en hausse et c'est la veille d'un jour de paie. Trente-sept observations. Aucune exception.");
  if (accompli('depanneuse')) l.push("Jeudi, expulsions. Je le lis dans les volumes de Prébendes Patrimoine, trois jours avant les huissiers. Jeudi, il pleuvra aussi. Les deux vont toujours ensemble.");
  if (accompli('assemblee')) l.push("Ciel Couvert. Ils ont fini par lui donner un nom. Moi, j'appelais ça « la corrélation ». C'était moins joli. C'était plus exact.");
  if (accompli('blackMonday')) return [[["prophete", "Les cours n'ont plus aucun sens depuis cette nuit. Je ne sais pas s'il pleuvra demain. Pour la première fois en trois ans, je ne sais pas."], ["prophete", "Gardez vos pièces. Ce soir, je n'ai rien à vous vendre. C'est très agréable."]]];
  return l.map((t) => [["prophete", t], ["prophete", piocher(DEMANDES_PROPHETE)]]);
}
// la Duchesse : lucide, cash, tendre avec les filles, impitoyable avec les clients ; elle tient une liste
function parolesDuchesse() {
  const c = CH(), l = [
    "Si une berline noire reste dans ton rétro trois rues de suite, c'est pas une coïncidence, c'est un abonnement. Tu changes de rue. Et de tête, si t'en as une autre.",
    "Un homme qui donne une pièce à quelqu'un qui dort dehors, ça m'en dit plus que son relevé de banque. J'en ai lu, des relevés. Sur des tables de nuit.",
    "Ici tout le monde vend quelque chose. Les plus dangereux, c'est ceux qui disent qu'ils vendent rien. Eux, ils vendent les autres.",
    "Mes filles rentrent toutes avant cinq heures. Celle qui rentre pas, je vais la chercher. J'ai jamais perdu une fille. Des clients, j'en ai perdu, ça oui.",
    "J'ai une liste. Tous ceux qui me doivent quelque chose, avec la date et le montant. Elle tient dans mon sac à main. Le Marché, il lui faut une tour entière.",
    "Le Marché m'a mise à 190. Pour lui je gagne rien, je possède rien, je sers à rien. Il a jamais vu mes carnets.",
    "La Laverie Offshore efface tout. Les taches, les plaques, l'argent. Pas ce que t'as fait. Ça, tu le gardes.",
    "Rue de la Fuye, il y a trente ans, c'était la rue des filles. Maintenant c'est les filles et les livreurs. On s'entend bien. Même métier : tout le monde nous note.",
    "Le fils d'Odile. Tu te tiens comme ta mère : comme si on allait te demander de partir.",
    "Tu me regardes dans les yeux. Les clients regardent ailleurs, les flics regardent mon sac. Toi, je sais pas encore où te ranger."
  ];
  if (accompli('horsbilan')) l.push("Lucien, ton Courtier, il m'a toujours payée le double. Je sais pas ce qu'il achetait avec la moitié en trop. Je lui ai jamais demandé. Ça l'aurait gêné.");
  if (accompli('quinze')) {
    if (c.odile === 'cachee') l.push("Ta mère est chez la grand-mère bulgare. Je sais. Je sais tout, et je le dis à personne. C'est pour ça que je sais tout.");
    else if (c.odile === 'rachetee') l.push(c.sablier === 'tue' ? "Ta mère a racheté sa cote juste après qu'on a retrouvé un banquier mort. Toute la rue sait compter jusqu'à deux. Moi aussi. Je dis rien. Elle non plus, je parie." : "Ta mère a racheté sa cote. Douze mille. La rue se demande d'où ils sortent. Moi je demande jamais d'où vient l'argent. Je regarde qui le porte.");
    else if (c.odile === 'combat') l.push("Le 15, t'as tiré sur les agents de l'huissier, devant ta mère. Les filles disent que t'as du cœur. Moi je dis que t'as un flingue. C'est pas pareil, et ça se voit de loin.");
    else if (c.odile === 'foyer') l.push("Ta mère est au foyer. Je lui ai fait porter un châle. Lui dis pas que c'est moi. Elle le rendrait. Elle a de l'orgueil, ta mère. C'est de famille.");
  }
  if (accompli('trahison')) {
    if (c.duchesse === 'paye') l.push("Tes cinq cents euros, les filles ont mangé chaud toute la semaine, et Nina a payé son loyer avec le reste. T'es pas sur ma liste, toi. Ça arrive à presque personne.");
    else if (c.duchesse === 'dette') l.push("T'es toujours sur ma liste, mon grand. Juste en dessous d'un adjoint au maire. Je relance toujours. Demande-lui.");
    if (c.sacha === 'tue') l.push("Le mardi, Sacha venait parler. Juste parler. Le mardi est vide, maintenant. Je le laisse vide.");
    else if (c.sacha === 'parti') l.push("Sacha m'a envoyé une carte postale. De la mer, du soleil, et au dos : « merci pour les mardis ». Les mardis, il payait pour parler. Je vais le garder, ce mot-là.");
    else if (c.sacha === 'epargne') l.push("Sacha revient le mardi. Il parle plus de toi. Il parle de sa mère et de la pluie. C'est mieux comme ça, pour tout le monde.");
  }
  if (accompli('blackMonday')) l.push("Cette nuit, ma cote a perdu quarante pour cent. J'étais à 190, je suis à 114. Je me suis jamais sentie aussi légère.");
  return l;
}
const NOMMES = [
  { cle: 'prophete', t: [119, 29], look: () => ({ ...lookCivil('crack'), chapeau: 'capuche', corps: '#3a3833' }), texte: 'parler au Prophète',
    parler: (p) => {
      if (ETAT.conscience.aumones >= 3) {
        const reste = props.filter((x) => x.type === 'tampon' && !ETAT.tampons.includes(x.n));
        if (!reste.length) { dire([['prophete', piocher(["Vous les avez tous. Quinze sur quinze. Je n'ai jamais mis quinze à personne. Au-dessus de douze, par principe, je ne notais pas.", "Il n'y en a plus. Vous avez tout trouvé. Maintenant, cherchez ce que personne n'a caché. C'est plus difficile, c'est en pleine vue."])]], { sansBandes: true }); return; }
        if (M.prophetieNuit === ETAT.jour) { dire([['prophete', piocher(["Un par nuit. Revenez demain. La Bourse ouvre à neuf heures, moi aussi.", "Une vision par nuit. Après, je ne vois plus que la pluie, et la pluie, je la vois déjà."])]], { sansBandes: true }); return; }
        M.prophetieNuit = ETAT.jour;
        const t = reste[Math.floor(H() * reste.length)];
        M.gps = { x: t.x, y: t.y };
        dire([['prophete', piocher(["Vous avez donné. Trois fois. Ça se sait, sous le pont. Personne ne donne trois fois.", "Vous continuez de donner. C'est irrationnel. J'ai enseigné le contraire pendant vingt-deux ans."])], ['prophete', piocher(["Il y a un « 15 » peint, là où je vous montre. Je l'ai vu en ramassant des canettes. Je vois tout ce que personne ne regarde. Je n'ai que ça à faire.", "Un « 15 », sur un mur, là. Un vieux tampon de l'asso de Rabelais. Les murs gardent tout. Ils sont comme moi, on ne les repeint plus."])], ['?', 'Un repère est posé sur ta carte.']], { sansBandes: true });
      } else dire(piocher(parolesProphete()), { sansBandes: true });
    } },
  { cle: 'duchesse', t: [223, 88], look: () => ({ ...lookCivil('tapin'), corps: '#0d0e10', cheveux: '#5c5850', coupe: 'chignon' }), texte: 'parler à la Duchesse',
    parler: () => dire([['duchesse', piocher(parolesDuchesse())]], { sansBandes: true }) }
];
function nommes(e) {
  for (const n of NOMMES) {
    const x = (n.t[0] + OX + 0.5) * TS, y = (n.t[1] + OY + 0.5) * TS;
    const d = Math.hypot(x - e.x, y - e.y);
    const p = M.persos.find((q) => q.nomme === n.cle);
    if (!p && d < 420) {
      const q = ajouterPerso({ x, y, faction: 'civil', type: n.cle === 'prophete' ? 'crack' : 'tapin', look: n.look(), pv: 60, pvMax: 60, nomme: n.cle, nom: n.cle === 'prophete' ? 'Le Prophète' : 'La Duchesse', ang: Math.PI / 2 });
      q.ia = { mode: 'immobile', base: { x, y } };
      q.parler = n.parler; q.parlerTexte = n.texte;
    }
  }
}

/* ---------- Le commerce de nuit ---------- */
function commerce(p, b) {
  const role = p.role;
  const j = M.joueur;
  const propres = b.nomme && PATRONS[b.nomme] ? PATRONS[b.nomme].lignes : PAROLES[role] || PAROLES_ROLES[role];
  const a = accueil(b, p);
  const phrase = a && a.phrase ? a.phrase : propres ? propres[Math.floor(H() * propres.length)] : 'Oui ?';
  const nom = p.nom || NOMS_ROLES[role] || 'Au comptoir';
  // poursuivi : on ne te sert pas ; blessé : l'eau est offerte ; habitué : la maison fait un prix
  if (a && a.refus) { if (dire) dire([{ qui: 'mercure', question: nom + ' : ' + phrase, options: [{ t: 'Je m\'en vais.', effet: () => {} }] }], { sansBandes: true }); return; }
  if (a && a.soin) j.pv = Math.min(j.pvMax, j.pv + a.soin);
  const remise = a && a.offert ? 1 : a && a.remise || 0;
  const kCote = facteurPrix(b);
  const acheter = (prix0, fait) => () => { const prix = Math.round(prix0 * (1 - remise) * kCote); if (ETAT.argent < prix) { bulle(p, piocher(['Reviens avec des sous. Ou un flingue, mais je préfère les sous.', 'Il te manque des sous. Ici on fait pas crédit, on fait la gueule.', 'T\'as pas assez. Ça arrive. Ça arrive à tout le monde, ici.'])); return; } if (prix > 0) payer(prix); fait(); };
  const soin = (n) => () => { j.pv = Math.min(j.pvMax, j.pv + n); };
  const options = [];
  if (role === 'cuisto') options.push({ t: 'Un kebab complet (8 €, +30 de vie)', effet: acheter(8, soin(30)) }, { t: 'Des frites (3 €, +10)', effet: acheter(3, soin(10)) });
  if (role === 'epicier') options.push({ t: 'Une boisson et un paquet de chips (4 €, +12)', effet: acheter(4, soin(12)) }, { t: 'Des pansements (12 €, +25)', effet: acheter(12, soin(25)) });
  if (role === 'pharmacien') options.push({ t: 'Soins complets (45 €)', effet: acheter(45, () => { j.pv = j.pvMax; }) });
  if (role === 'barman') options.push({ t: 'Un verre (6 €, une rumeur)', effet: acheter(6, () => { soin(5)(); setTimeout(() => bulle(p, piocher(rumeurs()), 7), 200); }) });
  // Jeanine vend aussi des rachats de cote au détail : légal, inutile, et ça se vend
  if (role === 'buraliste' && b.nomme === 'jeanine') options.push({ t: 'Un rachat de cote au détail (40 €)', effet: acheter(40, () => { ETAT.rachatsDetail = (ETAT.rachatsDetail || 0) + 1; notifier('Tabac de la Place', ETAT.rachatsDetail >= 3 ? 'Plus dix points. La moitié repartira au recalcul de 4 h 15, c\'est écrit en petit au dos. Jeanine te rend la monnaie sans te regarder.' : 'Plus dix points sur ta cote. Jeanine tamponne un reçu. Ils seront recalculés à 4 h 15. Mais tu les as eus.', { duree: 6000 }); }) });
  if (role === 'buraliste') options.push({ t: 'Un ticket à gratter (2 €)', effet: acheter(2, () => { const r = H(); const gain = r < 0.001 ? 500 : r < 0.03 ? 20 : r < 0.15 ? 4 : 0; if (gain) { gagner(gain); notifier('Gagné', gain + ' €. ' + piocher(['Derrière le comptoir, on te regarde comme un traître.', 'Un habitué au fond soupire. Il gratte depuis six heures du soir.', 'On te paie en pièces de deux euros, une par une, lentement.'])); } else bulle(p, piocher(['Perdu. Comme d\'habitude.', 'Perdu. T\'en reprends un ? Tout le monde en reprend un.', 'Rien. Le prochain, c\'est le bon. Je dis ça à tout le monde.'])); }) });
  if (role === 'veilleur') options.push({ t: 'Une chambre pour la nuit (60 €, sauvegarde)', effet: acheter(60, () => { j.pv = j.pvMax; bus.emit('dormir'); notifier('Hôtel', piocher(['Un matelas qui sent la cigarette, un radiateur qui claque. Tu dors quand même. Partie sauvegardée.', 'Dans la chambre d\'à côté, quelqu\'un pleure doucement, puis s\'endort. Toi aussi. Partie sauvegardée.'])); }) });
  if (role === 'guichetier') options.push({ t: 'Retirer de l\'argent (frais : 4 €)', effet: acheter(4, () => bulle(p, piocher(['Votre solde est consultable. Il est insuffisant.', 'Opération effectuée. Merci de votre fidélité, elle est enregistrée.']))) });
  if (role === 'dede') {
    const v = M.vehicules.filter((x) => !x.mienne && !x.detruit && !x.mod.cac && x.conducteur !== j && Math.hypot(x.x - p.x, x.y - p.y) < 160).sort((a, c) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(c.x - p.x, c.y - p.y))[0];
    if (v) {
      const prix = Math.max(60, Math.round((v.mod.prix || 3000) * 0.12 * (v.pv / v.pvMax)));
      options.push({ t: 'Lui vendre la ' + v.mod.nom + ' (' + prix + ' €)', effet: () => { if (v.conducteur) sortir(v.conducteur); M.vehicules = M.vehicules.filter((x) => x !== v); gagner(prix); notifier('Casse à Dédé', prix + ' €. ' + piocher(['La ' + v.mod.nom + ' n\'a jamais existé.', 'Dédé tape sur le capot comme sur le flanc d\'un cheval. « Elle va être bien, ici. »', 'Dédé compte les billets deux fois, sans te regarder, et retourne à sa soudure.'])); } });
    } else options.push({ t: 'Je n\'ai rien à vendre.', effet: () => bulle(p, piocher(['Gare une caisse dans la casse, et reviens me voir.', 'Tu m\'amènes rien ? Alors tu me fais perdre mon temps. Gare une bête ici, après on parle.'])) });
  }
  const autres = optionsLieu(role, b, p, { acheter, soin });
  if (autres) options.push(...autres);
  options.push({ t: 'Rien.', effet: () => {} });
  // la cote se lit sur le ticket : les prix affichés sont ceux que Mercure paiera vraiment
  let suffixe = '';
  if (kCote !== 1) {
    for (const o of options) if (o.t) o.t = o.t.replace(/\((\d+) €/, (m, n) => '(' + Math.round(+n * (1 - remise) * kCote) + ' €');
    suffixe = kCote > 1 ? ' (Ta cote est à ' + cote() + ' : majoration de risque de ' + Math.round((kCote - 1) * 100) + ' %.)' : ' (Ta cote est à ' + cote() + ' : remise de ' + Math.round((1 - kCote) * 100) + ' %.)';
  }
  if (dire) dire([{ qui: 'mercure', question: nom + ' : ' + phrase + suffixe, options }], { sansBandes: true });
}
// ce qu'on entend au comptoir quand on paie un verre : la ville raconte ce qu'elle croit savoir
function rumeurs() {
  const c = CH(), l = [
    "Paraît que le Président a fermé les urgences en pleurant. Il pleurait pour de vrai, ma belle-sœur y était.",
    "Le Prophète du pont Wilson dit qu'il pleut quand le Sablier monte en Bourse. Il se trompe jamais. Ça fout la trouille.",
    "Y a des « 15 » peints un peu partout en ville, des vieux tampons de l'asso de Rabelais. Les gamins font la chasse.",
    "La Laverie Offshore lave les voitures et l'argent. Le dimanche, elle fait les deux dans le même programme.",
    "Dédé, à la casse, il rachète tout. Même des voitures de flics. Il dit qu'elles roulent pareil.",
    "À Joué, il fait beau. Je dis ça, j'en sais rien, c'est ma belle-sœur. Elle dit aussi que la Lune est creuse.",
    "Les drones de la Tour, les vieux croient que c'est des oiseaux. Les oiseaux, eux, ils s'y trompent pas.",
    "Le recalcul de 4 h 15, c'est l'heure où les serveurs coûtent le moins cher. On se fait juger au tarif de nuit.",
    "La Duchesse, rue de la Fuye, elle a une liste de tous ceux qui lui doivent quelque chose. Y a un adjoint au maire dessus. Deux fois.",
    "Y a une cabine sur le quai qui sonne la nuit. Personne décroche. Ma mère dit que c'est les morts. Ma mère dit beaucoup de choses.",
    "Une fille de la fourrière fait disparaître des voitures la nuit. Personne sait où elles vont. Moi je sais. Je dis rien."
  ];
  if (!accompli('tooBig')) l.push("Le Byzance, en bas de la rue Nationale, la cote du patron dépend des notes de ses livreurs. Quand il pleut, ils notent mal. Fais le calcul.");
  if (accompli('horsbilan') && c.traitre !== 'courtier' && !(accompli('ennemi') && c.allie === 'courtier')) l.push("Le monsieur qui boit au Terminus, il a pas de compte en banque. Pas de compte, pas de cote. Pour le Marché, il existe pas. Il paie tout en liquide.");
  if (accompli('quinze')) l.push("Le 15, ils ont vidé une cage d'escalier entière à Rabelais. L'huissier a fait une photo pour son rapport. Il souriait sur la photo.");
  if (accompli('assemblee')) l.push("Ciel Couvert, ça s'appelle. Voté au Conseil. Quatre millions la pluie, paraît. Mon cousin dit que c'est des conneries. Mon cousin vote pour eux.");
  if (accompli('tooBig')) l.push("Momo fait des kebabs chez lui pour les gens de l'escalier, sans note. Si la Conformité l'apprend, il est fini. Administrativement.");
  if (accompli('deuxCerveaux')) l.push("Le feu à l'Entrepôt Bertin, la version officielle, c'est un court-circuit. Le court-circuit avait une cagoule.");
  if (accompli('contreMarche') && !accompli('blackMonday')) l.push("Y a une prime sur un gars de Rabelais. « L'actif Mercure », ils disent. T'as pas une tête à t'appeler Mercure, toi. Si ?");
  if (accompli('liquidateur')) l.push("Le grand type de la Conformité, celui qui notait tout dans un carnet, ils l'ont remplacé par trois drones et une application.");
  if (accompli('quinze') && c.sablier === 'paye') l.push("Le patron de la Banque du Sablier, paraît qu'il fait la queue à la banque alimentaire. Son propre Marché l'a déprécié. Il dit merci à tout le monde.");
  if (accompli('blackMonday')) l.push("La cote moyenne a perdu quarante pour cent cette nuit. Ma voisine a pleuré, puis elle a ri, puis elle a fait des crêpes.");
  return l;
}

/* ---------- Pigeons, rats, vapeur ---------- */
M.faune = [];
let tFaune = 0;
function faune(dt) {
  const j = M.joueur;
  if (!j) return;
  const e = j.vehicule || j;
  tFaune -= dt;
  if (tFaune <= 0) {
    tFaune = 1.2;
    M.faune = M.faune.filter((a) => Math.hypot(a.x - e.x, a.y - e.y) < 520 && !a.parti);
    // des pigeons sur les places et les quais, des rats près des sacs-poubelle
    if (M.faune.filter((a) => a.type === 'pigeon').length < 14) {
      for (let essai = 0; essai < 8; essai++) {
        const x = e.x + (H() - 0.5) * 600, y = e.y + (H() - 0.5) * 420;
        const t = tuile(Math.floor(x / TS), Math.floor(y / TS));
        if ((t === T.PAVES || t === T.QUAI) && Math.hypot(x - e.x, y - e.y) > 140) { for (let k = 0; k < 5; k++) M.faune.push({ type: 'pigeon', x: x + (H() - 0.5) * 24, y: y + (H() - 0.5) * 18, vx: 0, vy: 0, ang: H() * 6.3, etat: 'sol', t: H() * 3 }); break; }
      }
    }
    if (M.faune.filter((a) => a.type === 'rat').length < 4) {
      const sacs = props.filter((p) => (p.type === 'sacs' || p.type === 'caddie') && Math.abs(p.x - e.x) < 300 && Math.abs(p.y - e.y) < 220);
      if (sacs.length) { const s = sacs[Math.floor(H() * sacs.length)]; M.faune.push({ type: 'rat', x: s.x, y: s.y, vx: 0, vy: 0, ang: H() * 6.3, etat: 'sol', t: 0, base: s }); }
    }
    // la vapeur des bouches d'égout
    for (let k = 0; k < 2; k++) {
      const x = e.x + (H() - 0.5) * 500, y = e.y + (H() - 0.5) * 340;
      if (tuile(Math.floor(x / TS), Math.floor(y / TS)) === T.ROUTE && (Math.floor(x / TS) * 7 + Math.floor(y / TS) * 13) % 11 === 0)
        for (let i = 0; i < 4; i++) M.particules.push({ type: 'fumee', x: x + (H() - 0.5) * 4, y, vx: (H() - 0.5) * 6, vy: -4 - H() * 6, vie: 2.5, max: 2.5, taille: 2 });
    }
  }
  for (const a of M.faune) {
    a.t += dt;
    const d = Math.hypot(a.x - e.x, a.y - e.y);
    const peur = d < (j.vehicule ? 70 : 34) || M.tirRecent > M.t - 1.2 && d < 260;
    if (a.type === 'pigeon') {
      if (a.etat === 'sol') {
        if (peur) { a.etat = 'vol'; const an = Math.atan2(a.y - e.y, a.x - e.x) + (H() - 0.5); a.vx = Math.cos(an) * 120; a.vy = Math.sin(an) * 120 - 30; a.vie = 2; }
        else if (H() < dt * 0.8) { a.ang += (H() - 0.5) * 2; a.x += Math.cos(a.ang) * 2; a.y += Math.sin(a.ang) * 2; }
      } else { a.x += a.vx * dt; a.y += a.vy * dt; a.vie -= dt; if (a.vie <= 0) a.parti = true; }
    } else {
      if (peur || a.etat === 'fuite') { a.etat = 'fuite'; const an = Math.atan2(a.y - e.y, a.x - e.x); a.x += Math.cos(an) * 70 * dt; a.y += Math.sin(an) * 70 * dt; a.ang = an; if (d > 200) a.parti = true; }
      else if (H() < dt * 1.5) { a.ang = H() * 6.3; a.cible = { x: a.base.x + (H() - 0.5) * 30, y: a.base.y + (H() - 0.5) * 20 }; }
      if (a.cible && a.etat !== 'fuite') { const dx = a.cible.x - a.x, dy = a.cible.y - a.y, l = Math.hypot(dx, dy); if (l > 1) { a.x += dx / l * 40 * dt; a.y += dy / l * 40 * dt; a.ang = Math.atan2(dy, dx); } }
    }
  }
}
bus.on('tir', () => { M.tirRecent = M.t; });
// un vigile de banque qu'on agresse sort son arme
bus.on('blesse', ({ cible, source }) => { if (cible.type === 'vigile' && source === M.joueur && !cible.mort) { cible.faction = 'ennemi'; cible.ia = { mode: 'combat', t: 0 }; } if (cible.batiment && cible.type === 'commercant' && !cible.mort) { cible.ia = { mode: 'fuit', t: 8, danger: { x: M.joueur.x, y: M.joueur.y } }; } });

export function dessinerFaune(bx, ex) {
  for (const a of M.faune) {
    if (a.type === 'pigeon') {
      bx.save(); bx.translate(Math.round(a.x), Math.round(a.y)); bx.rotate(a.ang);
      if (a.etat === 'vol') { const b = Math.sin(a.t * 30) * 2.5; bx.fillStyle = '#5c5e63'; bx.fillRect(-1, -2 - b, 2, 2 + b); bx.fillRect(-1, 0, 2, 2 + b); }
      bx.fillStyle = '#74767b'; bx.fillRect(-2, -1, 4, 2); bx.fillStyle = '#9a9890'; bx.fillRect(1, -1, 1, 1);
      bx.restore();
    } else {
      bx.save(); bx.translate(Math.round(a.x), Math.round(a.y)); bx.rotate(a.ang);
      bx.fillStyle = '#2b2622'; bx.fillRect(-2, -1, 4, 2); bx.fillStyle = '#3a332d'; bx.fillRect(-4, 0, 2, 1);
      bx.restore();
    }
  }
}
