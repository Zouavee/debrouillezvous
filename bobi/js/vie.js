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
import { optionsLieu, TEXTES_ROLES, PAROLES_ROLES, NOMS_ROLES } from './lieux.js';

let dire = () => {}; // parler(), branché par main (évite une dépendance circulaire avec l'histoire)
export function brancher(o) { dire = o.parler; }

const COMMERCANTS = new Set(['barman', 'cuisto', 'buraliste', 'epicier', 'pharmacien', 'veilleur', 'guichetier', 'dede', 'serveur', 'barmaid', 'videur', 'fripier', 'gerant', 'mecano']);
const PAROLES = {
  barman: ['Qu\'est-ce que je te sers ? À part une cirrhose.', 'Le patron a augmenté la pinte. Il dit que c\'est la Cote. La Cote dit que c\'est la pluie.', 'Ici on ne parle pas politique. On boit politique.'],
  cuisto: ['Kebab complet, sauce blanche, cœur brisé. Huit euros.', 'Depuis que la Cote a racheté la viande, je sais plus ce que je coupe.', 'Tu veux des frites ? J\'ai que ça de réconfortant.'],
  buraliste: ['Les jeux à gratter, c\'est l\'impôt des pauvres. Deux euros.', 'Tabac, presse, rêves. Les rêves sont en rupture.', 'Un homme a gagné dix mille euros ici, en 2009. Il est revenu tout perdre en 2010.'],
  epicier: ['Ouvert jusqu\'à quand ? Jusqu\'à ce que je meure.', 'Trois euros la boisson. Le prix de la nuit.', 'Les flics achètent ici aussi. Les voleurs aussi. Les mêmes, parfois.'],
  pharmacien: ['Pharmacie de garde. La garde, c\'est moi.', 'Je soigne ce que je peux. Le reste, je le facture.'],
  veilleur: ['Une chambre ? Soixante euros, salle de bains sur le palier, cafards inclus.', 'Ici personne ne pose de questions. Moi, je les note.'],
  guichetier: ['Bonsoir, votre banque ne dort jamais. Votre conseiller non plus. Il est malheureux.', 'Pour toute réclamation, merci de mourir.'],
  dede: ['Dédé. La casse. Tu m\'amènes une caisse, je te donne des sous, je pose pas de questions.', 'Si elle est volée, elle vaut moins. Si elle est très volée, elle vaut plus. C\'est le marché.']
};
export const LIGNES = {
  dealer: ['Tu cherches quoi ? J\'ai de tout sauf de l\'espoir.', 'Circule, tu fais peur aux clients.', 'Le Marché, il nous a appris un truc : tout se vend. On a juste commencé plus tôt.', 'Les mecs de la Cote viennent ici le vendredi. Après ils font des discours sur la jeunesse.'],
  jeune: ['On tient le hall parce que dehors il pleut et dedans y a rien.', 'T\'es Mercure ? Mon cousin t\'a vu à la télé. Ou c\'était un mec qui te ressemble mal.', 'Ici l\'ascenseur marche un jour sur trois. Le jour où il marche, personne y croit.'],
  file: ['On attend depuis deux heures. Le colis, c\'est trois pâtes et une conserve.', 'J\'ai un boulot, moi. J\'attends quand même.', 'Ils ont fermé la distribution du mardi. Rationalisation.', 'Mes gosses croient que c\'est un supermarché. Je leur dis que c\'est un jeu.', 'Si tu doubles, je te tue. Doucement, mais je te tue.'],
  fumeur: ['Il pleut pas, c\'est déjà ça.', 'Dedans ils parlent de toi.', 'Une clope ? Non. C\'est la dernière. C\'est toujours la dernière.'],
  client: ['J\'attends quelqu\'un. Depuis 2019.', 'On se connaît ?', 'Tu bois quoi ? Rien ? T\'as raison.'],
  habitant: ['Sortez de chez moi !', 'J\'ai rien, j\'ai rien, prenez la télé !', 'C\'est le propriétaire qui vous envoie ?'],
  vigile: ['Pas de bêtises, monsieur.', 'Je suis payé au SMIC pour mourir pour une banque. Ne me donnez pas l\'occasion.']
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
const NOMMES = [
  { cle: 'prophete', t: [119, 29], look: () => ({ ...lookCivil('crack'), chapeau: 'capuche', corps: '#3a3833' }), texte: 'parler au Prophète',
    parler: (p) => {
      if (ETAT.conscience.aumones >= 3) {
        const reste = props.filter((x) => x.type === 'tampon' && !ETAT.tampons.includes(x.n));
        if (!reste.length) { dire([['prophete', 'Tu les as tous trouvés. Maintenant, cherche ce que personne n\'a caché.']], { sansBandes: true }); return; }
        if (M.prophetieNuit === ETAT.jour) { dire([['prophete', 'Une vision par nuit. Après, je vois que la pluie.']], { sansBandes: true }); return; }
        M.prophetieNuit = ETAT.jour;
        const t = reste[Math.floor(H() * reste.length)];
        M.gps = { x: t.x, y: t.y };
        dire([['prophete', 'T\'as donné. Trois fois. Personne donne trois fois.'], ['prophete', 'Écoute. Il y a un quinze, là où je te montre. Je l\'ai vu dans une flaque. Les flaques mentent pas, c\'est les seules.'], ['?', 'Un repère est posé sur ta carte.']], { sansBandes: true });
      } else dire([['prophete', 'La ville est une machine qui mange des gens et qui chie des loyers.'], ['prophete', 'Donne, et je te dirai ce que les caméras voient pas. Trois fois. Trois, c\'est le chiffre des gens sincères.']], { sansBandes: true });
    } },
  { cle: 'duchesse', t: [223, 88], look: () => ({ ...lookCivil('tapin'), corps: '#0d0e10', cheveux: '#5c5850', coupe: 'chignon' }), texte: 'parler à la Duchesse',
    parler: () => dire([['duchesse', ['Les flics de la Cote suivent de loin, au début. Si une berline noire reste dans ton rétro trois rues de suite, c\'est pas une coïncidence, c\'est un abonnement.', 'Les parkings souterrains, c\'est là que la ville se cache. Toi aussi, tu devrais.', 'Un homme qui donne une pièce à un crackhead, ça me dit plus de choses que son CV.', 'Ici tout le monde vend quelque chose. Les plus dangereux sont ceux qui disent qu\'ils ne vendent rien.', 'La Laverie Offshore efface tout. Sauf ce que tu as fait. Ça, tu le gardes.'][Math.floor(H() * 5)]]], { sansBandes: true }) }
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
  const acheter = (prix0, fait) => () => { const prix = Math.round(prix0 * (1 - remise)); if (ETAT.argent < prix) { bulle(p, 'Reviens avec des sous. Ou un flingue, mais je préfère les sous.'); return; } if (prix > 0) payer(prix); fait(); };
  const soin = (n) => () => { j.pv = Math.min(j.pvMax, j.pv + n); };
  const options = [];
  if (role === 'cuisto') options.push({ t: 'Un kebab complet (8 €, +30 de vie)', effet: acheter(8, soin(30)) }, { t: 'Des frites (3 €, +10)', effet: acheter(3, soin(10)) });
  if (role === 'epicier') options.push({ t: 'Une boisson et un paquet de chips (4 €, +12)', effet: acheter(4, soin(12)) }, { t: 'Des pansements (12 €, +25)', effet: acheter(12, soin(25)) });
  if (role === 'pharmacien') options.push({ t: 'Soins complets (45 €)', effet: acheter(45, () => { j.pv = j.pvMax; }) });
  if (role === 'barman') options.push({ t: 'Un verre (6 €, une rumeur)', effet: acheter(6, () => { soin(5)(); setTimeout(() => bulle(p, RUMEURS[Math.floor(H() * RUMEURS.length)], 7), 200); }) });
  // Jeanine vend aussi des rachats de cote au détail : légal, inutile, et ça se vend
  if (role === 'buraliste' && b.nomme === 'jeanine') options.push({ t: 'Un rachat de cote au détail (40 €)', effet: acheter(40, () => { ETAT.rachatsDetail = (ETAT.rachatsDetail || 0) + 1; notifier('Tabac de la Place', ETAT.rachatsDetail >= 3 ? 'Plus dix points. Tu les as déjà achetés deux fois. Ils repartent toujours à 4 h 15. Jeanine ne te regarde plus dans les yeux.' : 'Plus dix points sur ta cote. Ils seront recalculés à 4 h 15. Mais tu les as eus.', { duree: 6000 }); }) });
  if (role === 'buraliste') options.push({ t: 'Un ticket à gratter (2 €)', effet: acheter(2, () => { const r = H(); const gain = r < 0.001 ? 500 : r < 0.03 ? 20 : r < 0.15 ? 4 : 0; if (gain) { gagner(gain); notifier('Gagné', gain + ' €. Le buraliste te regarde comme un traître.'); } else bulle(p, 'Perdu. Comme d\'habitude. Comme tout le monde.'); }) });
  if (role === 'veilleur') options.push({ t: 'Une chambre pour la nuit (60 €, sauvegarde)', effet: acheter(60, () => { j.pv = j.pvMax; bus.emit('dormir'); notifier('Hôtel', 'Matelas qui sent la cigarette. Partie sauvegardée.'); }) });
  if (role === 'guichetier') options.push({ t: 'Retirer de l\'argent (frais : 4 €)', effet: acheter(4, () => bulle(p, 'Votre solde est consultable. Il est insuffisant.')) });
  if (role === 'dede') {
    const v = M.vehicules.filter((x) => !x.mienne && !x.detruit && !x.mod.cac && x.conducteur !== j && Math.hypot(x.x - p.x, x.y - p.y) < 160).sort((a, c) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(c.x - p.x, c.y - p.y))[0];
    if (v) {
      const prix = Math.max(60, Math.round((v.mod.prix || 3000) * 0.12 * (v.pv / v.pvMax)));
      options.push({ t: 'Lui vendre la ' + v.mod.nom + ' (' + prix + ' €)', effet: () => { if (v.conducteur) sortir(v.conducteur); M.vehicules = M.vehicules.filter((x) => x !== v); gagner(prix); notifier('Casse à Dédé', prix + ' €. La ' + v.mod.nom + ' n\'a jamais existé.'); } });
    } else options.push({ t: 'Je n\'ai rien à vendre.', effet: () => bulle(p, 'Gare une caisse dans la casse, et reviens me voir.') });
  }
  const autres = optionsLieu(role, b, p, { acheter, soin });
  if (autres) options.push(...autres);
  options.push({ t: 'Rien.', effet: () => {} });
  if (dire) dire([{ qui: 'mercure', question: nom + ' : ' + phrase, options }], { sansBandes: true });
}
const RUMEURS = [
  'Paraît que le Président a un sosie. Paraît que c\'est le sosie qui travaille.',
  'Y a un tampon « 15 » caché sur le toit du parking de la gare. Enfin, dans le parking. Enfin, quelque part.',
  'La Laverie Offshore lave les voitures, l\'argent, et les consciences. Le dimanche, elle fait les trois.',
  'Une fille de la fourrière a mis une dépanneuse dans la Loire, une nuit. Elle dit que c\'était un accident. La dépanneuse dit rien.',
  'Le Liquidateur a un chat. Il s\'appelle Dividende. Il est gros.',
  'Les drones de la Cote, ils ont peur de la pluie. Enfin, de l\'eau. Enfin, de rien, c\'est des drones.',
  'Dédé, à la casse, il rachète tout. Même des voitures de flics. Surtout des voitures de flics.'
];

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
