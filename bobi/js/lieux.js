/* Ce qu'on fait de son argent entre deux missions : manger assis, entrer au Krach, changer de tenue,
   repeindre sa voiture, faire le plein, regarder les infos chez soi, allumer la radio. Chaque dépense
   change quelque chose : la vie, l'heure, le regard des gens, la voiture, ce que Mercure sait de la ville. */
import { M, bus, bulle, ajouterPerso as ajouterPersoMonde } from './monde.js';
import { batiments, props, TS, T, lieux, tuile, OX, OY } from './carte.js';
import { ETAT, payer, relation } from './etat.js';
import { notifier, ajouterAdresse } from './hud.js';
import { MENACE, effacerMenace } from './menace.js';
import { LOOKS, lookCivil } from './persos.js';
import { spriteVoiture } from './vehicules.js';
import { radioMaison } from './audio.js';
import { heureNuit } from './quartier.js';
import { H } from './util.js';
import { jouerBillard } from './billard.js';
import { jouerArcade } from './arcade.js';
import { COURSES, lancerCourse, courseEnCours } from './courses.js';
import { debloque } from './deblocages.js';
import { refuse as portiqueRefuse, cote as coteJoueur } from './cote.js';

const crochets = { parler: () => {}, differer: null, ecranMini: () => {} };
export function brancher(o) { Object.assign(crochets, o); }
const choisir = (l) => l[Math.floor(H() * l.length)];
const fait = (id) => ETAT.missions.includes(id);
const C = () => ETAT.choix;
// le temps passe vite quand on s'assoit : l'horloge avance, sans dépasser l'aube
export function passer(heures) {
  const h = heureNuit();
  const cible = Math.min(29.9, h + heures);
  M.heure = cible >= 24 ? cible - 24 : cible;
}

/* ---------- Les tenues ---------- */
export const TENUES = {
  capuche: { nom: 'Le sweat noir', prix: 0, texte: 'celui de tous les jours', look: {} },
  imper: { nom: 'L\'imper gris', prix: 120, texte: 'les gens baissent la voix quand tu passes', look: { corps: '#5c5e63', bras: '#55575c', manteau: 1, couleurManteau: '#5c5e63', chapeau: null, col: '#d6d2c8' } },
  survet: { nom: 'Le survêtement de Rabelais', prix: 45, texte: 'comme à quinze ans, derrière la tour 4', look: { corps: '#1f3a28', bras: '#1c3524', bas: '#1f3a28', survet: '#ebe8e1', chapeau: 'casquette', couleurChapeau: '#0f1012', visiere: '#3dff6b' } },
  costume: { nom: 'Le costume d\'occasion', prix: 260, texte: 'il a appartenu à un cadre qui n\'en a plus besoin', look: { corps: '#1f2024', bras: '#1f2024', bas: '#17181b', col: '#ebe8e1', cravate: '#3dff6b', chapeau: null, chaussures: '#0d0e10' } },
  bleu: { nom: 'Le bleu de travail', prix: 30, texte: 'personne ne regarde un homme qui travaille', look: { corps: '#2a3a52', bras: '#26354b', bas: '#243247', chapeau: 'bonnet', couleurChapeau: '#1f2024' } }
};
function appliquerTenue(j) {
  const cle = ETAT.tenue && TENUES[ETAT.tenue] ? ETAT.tenue : 'capuche';
  j.look = { ...LOOKS.mercure, ...TENUES[cle].look };
  j.tenue = cle;
}
function changerTenue(cle) {
  ETAT.tenue = cle;
  if (!M.joueur) return '';
  appliquerTenue(M.joueur);
  // la Cote cherche un sweat noir : à la première trace, une autre tenue suffit à la perdre
  if (MENACE.niveau === 1 && !MENACE.vu && !MENACE.min) { effacerMenace(); return 'Ils cherchent un sweat noir. Tu n\'en portes plus.'; }
  return '';
}

/* ---------- Ce qu'on achète au comptoir des nouveaux commerces ---------- */
// appelé par vie.js : renvoie des options à ajouter au menu du commerçant
export function optionsLieu(role, b, p, { acheter, soin }) {
  const o = [];
  const j = M.joueur;
  const ivanka = M.persos.find((q) => q.type === 'ivanka' && !q.mort && Math.hypot(q.x - j.x, q.y - j.y) < 90);
  if (role === 'serveur') {
    o.push({ t: 'Le plat du jour, assis (14 €, +40, une demi-heure passe)', effet: acheter(14, () => { soin(40)(); passer(0.5); notifier(b.nom || 'Restaurant', choisir(['Le plat du jour, c\'est le même qu\'hier. Le serveur dit que c\'est meilleur réchauffé. Il a raison, en plus.', 'Un bœuf bourguignon qui a connu des jours meilleurs. Toi aussi. Vous vous comprenez.', 'Tu manges assis, dos au mur, face à la porte. Comme toujours. Mais tu manges.', 'Une andouillette, des frites, un verre de chinon offert parce que la bouteille était ouverte. Dehors, la pluie. Dedans, une demi-heure sans rien.', 'À la table d\'à côté, un couple se dispute en chuchotant sur un crédit. Tu finis ton assiette en écoutant. Ils finissent par rire.']), { duree: 5000 }); }) });
    o.push({ t: 'Un café (2 €)', effet: acheter(2, () => soin(4)()) });
    if (ivanka) o.push({ t: 'Inviter Ivanka à table (30 €)', effet: acheter(30, () => { soin(30)(); passer(0.75); diner(); }) });
  }
  if (role === 'barmaid') {
    o.push({ t: 'Un verre (9 €)', effet: acheter(9, () => soin(5)()) });
    o.push({ t: 'Danser jusqu\'à ce que ça passe (une heure passe)', effet: () => { passer(1); j.pv = Math.min(j.pvMax, j.pv + 10); notifier('Le Krach', choisir(['Une heure de basse dans la poitrine. Personne ne te regarde. C\'est le meilleur endroit de Tours pour disparaître.', 'Tu danses mal. Tout le monde danse mal. Personne ne note.', 'Sous les stroboscopes, les cotes ne s\'affichent pas. Les gens ont l\'air de gens.', 'Un type en costume pleure sur la piste en dansant. Personne ne lui demande rien. Il a l\'air d\'aller mieux, après.', 'Une fille te crie dans l\'oreille qu\'elle a été virée ce matin. Elle a l\'air ravie. Vous dansez jusqu\'à ce que la chanson change.']), { duree: 6000 }); } });
  }
  if (role === 'videur') {
    // le portique a déjà répondu : le videur ne vend pas une entrée que la machine refuse
    const seuil = portiqueRefuse(b, j);
    if (seuil) { o.push({ t: 'Partir. Le portique veut ' + seuil + ', tu as ' + coteJoueur() + '.', effet: () => {} }); return o; }
    if (M.boiteNuit === ETAT.jour) o.push({ t: 'Entrer', effet: () => {} });
    else {
      const gratuit = ETAT.tenue === 'costume' || ETAT.relations.ivanka >= 60 && ivanka;
      o.push({ t: gratuit ? 'Entrer (il te fait signe)' : 'Payer l\'entrée (15 €)', effet: gratuit ? () => { M.boiteNuit = ETAT.jour; } : acheter(15, () => { M.boiteNuit = ETAT.jour; }) });
    }
  }
  if (role === 'fripier') {
    ETAT.garderobe ||= ['capuche'];
    for (const [cle, t] of Object.entries(TENUES)) {
      if (cle === (ETAT.tenue || 'capuche')) continue;
      const a = ETAT.garderobe.includes(cle);
      o.push({ t: (a ? 'Remettre ' : 'Acheter ') + t.nom.charAt(0).toLowerCase() + t.nom.slice(1) + (a ? '' : ' (' + t.prix + ' €, ' + t.texte + ')'), effet: a ? () => { const m = changerTenue(cle); notifier('Cabine d\'essayage', m || choisir(['Le miroir de la cabine est piqué. Tu te reconnais à moitié. C\'est déjà ça.', 'La fripière te regarde sortir de la cabine et hoche la tête, sans rien dire. C\'est un compliment, chez elle.'])); } : acheter(t.prix, () => { ETAT.garderobe.push(cle); const m = changerTenue(cle); notifier(b.nom || 'Friperie', m || t.nom + '. ' + choisir(['Dans la poche, un ticket de tram de 2022 et un bouton de rechange. Quelqu\'un a vécu dedans.', 'L\'étiquette dit « taille unique ». La fripière dit que ça te va. Elle dit ça à tout le monde, mais là elle a l\'air de le penser.', 'Ça sent la naphtaline et la lessive de quelqu\'un d\'autre. Dans une semaine, ça sentira toi.', 'La fripière arrache l\'étiquette avec les dents. « Comme ça, t\'as l\'air de l\'avoir payé plein pot. »'])); }) });
    }
  }
  if (role === 'gerant') {
    o.push({ t: 'Une partie de Braque Internet (1 €)', effet: acheter(1, () => arcade()) });
    o.push({ t: 'Un billard contre Dany, l\'habitué (mise : 20 €)', effet: () => billard('Dany', 0.55, 20) });
  }
  // au Dernier Métro, la table du fond ; le barman joue quand c'est calme
  if (role === 'barman' && b.nomme === 'metro') o.push({ t: 'Un billard contre le barman (mise : 10 €)', effet: () => billard('Le barman du Dernier Métro', 0.4, 10) });
  if (role === 'mecano') o.push(...garage(b, p));
  return o.length ? o : null;
}
export const NOMS_ROLES = { serveur: 'Le serveur', barmaid: 'La barmaid', videur: 'Le videur', fripier: 'La fripière', gerant: 'Le gérant', mecano: 'Pignon, le mécano' };
export const TEXTES_ROLES = { serveur: 'commander', barmaid: 'commander', videur: 'parler au videur', fripier: 'essayer', gerant: 'jouer', mecano: 'parler au mécano' };
// ce qu'ils disent en levant la tête ; les listes se relisent à chaque fois, avec ce que l'histoire a déjà fait
export const PAROLES_ROLES = {
  get serveur() {
    const l = [
      'Une table ? On a que ça, des tables. Les clients, beaucoup moins.',
      'Le chef est parti en mars. Je fais le chef. Je fais la plonge. Je fais la caisse. Ma cote, elle, elle fait rien.',
      'Asseyez-vous où vous voulez. Pas près de la fenêtre, y a un drone qui regarde les assiettes.',
      'Le plat du jour, c\'est le bourguignon. C\'était déjà le bourguignon hier. Il est meilleur aujourd\'hui, je vous jure.',
      'On a eu une note d\'hygiène de quatre sur cinq. Le cinquième point, c\'est la souris. Elle a un nom, mais je vous le dis pas.',
      'Je finis à deux heures. Après, je prends mon vélo jusqu\'à Saint-Pierre. Sous la pluie. Prenez un dessert, ça me fera plaisir.'
    ];
    if (fait('trahison')) l.push('Les gens mangent vite, en ce moment. Ils regardent la porte. Vous aussi, vous regardez la porte. Ça fait drôle, une salle qui regarde la porte.');
    return l;
  },
  get barmaid() {
    const l = [
      'Qu\'est-ce que tu bois ? Ici on boit fort et on parle pas. Enfin, on crie.',
      'Le DJ passe la même playlist depuis 2019. Personne a remarqué. Moi si. Toutes les nuits.',
      'Les cadres de la Tour viennent le jeudi. Ils dansent comme ils licencient : en regardant ailleurs.',
      'Tu me notes pas, je te note pas. C\'est la seule règle du bar.',
      'J\'ai un master de droit. Je sers des vodkas. Le droit, ça sert à savoir pourquoi on te vire.',
      'Les toilettes sont au fond à gauche. Celles de droite, c\'est pour pleurer. Les gens se trompent tout le temps.'
    ];
    if (fait('tooBig')) l.push('Depuis que la rue Nationale ferme boutique par boutique, on a jamais eu autant de monde. Les gens dansent fort quand ça va mal.');
    return l;
  },
  get videur() {
    const l = [
      'Pas de baskets. Je rigole. Ici, y a que des baskets.',
      'Ce soir c\'est complet. Sauf pour toi. Sauf si tu paies.',
      'On m\'a dit de regarder les cotes à l\'entrée. Je regarde pas. J\'ai des yeux, ça suffit.',
      'Je fais videur la nuit et je garde des enfants le dimanche. Les enfants, c\'est plus dur. Ils négocient mieux.',
      'Tu as l\'air d\'un mec qui va me poser un problème. Pose-le pas ce soir, j\'ai mal au dos.'
    ];
    if (fait('depanneuse')) l.push('La fille de la fourrière, Ivanka. Elle m\'a sorti ma bagnole des griffes d\'un huissier. Je l\'oublierai pas.');
    return l;
  },
  get fripier() {
    const l = [
      'Tout est à prix libre. Sauf ce qui a un prix.',
      'Ça vient de gens qui ont dû vider leur appart en une journée. Ça leur irait encore. C\'est ça le pire, ça leur irait encore.',
      'Change de tenue. Ça change pas la vie, mais dans la rue, ça change la tête que les gens te font.',
      'Le costume, là, un cadre de la Tour me l\'a vendu le jour de son licenciement. Il a demandé que je le vende pas à un pauvre. Je vais le vendre à un pauvre.',
      'Essaie, essaie. La cabine ferme pas, mais personne regarde. Enfin, moi je regarde, mais je dis rien.'
    ];
    if (fait('trahison')) l.push('Si t\'as besoin de changer de tête rapidement, la cabine est libre. Je t\'ai pas vu entrer. Je te verrai pas sortir.');
    return l;
  },
  get gerant() {
    const l = [
      'Un euro la partie. Le record de la borne, c\'est un gamin des Fontaines. Il venait tous les soirs. Il vient plus. Personne sait pourquoi.',
      'Les gens jouent pour oublier. La borne, elle, elle oublie rien, elle garde les records.',
      'Le billard du fond penche. Dany le sait. Dany gagne. Maintenant tu le sais aussi.',
      'La borne s\'appelle Braque Internet. C\'est l\'asso de Rabelais qui l\'avait bricolée, avant. Je l\'ai rachetée trente euros. Elle a jamais été aussi rentable.',
      'Interdit de taper sur les machines. Sauf la troisième. La troisième, il faut taper dessus, sinon elle rend pas la monnaie.'
    ];
    if (fait('tooBig')) l.push('Ils vont augmenter mon loyer parce que la rue va mieux, il paraît. La rue va mieux parce que tout le monde ferme. Je comprends pas le calcul. Eux non plus, je crois.');
    return l;
  },
  get mecano() {
    const l = [
      'Pignon, comme le garage. Je répare tout, sauf l\'économie.',
      'Ta caisse fait un bruit. Toi aussi. On commence par laquelle ?',
      'Je fais pas de facture. Les factures, ça laisse des traces, et les traces, ça se paie.',
      'Ta courroie siffle. Elle va lâcher. Pas ce soir. Un soir où t\'en auras besoin, c\'est comme ça qu\'elles font.',
      'Mon père avait ce garage avant moi. Il réparait des 4L. Moi je répare des voitures qui ont des puces, et les puces, elles me dénoncent.',
      'Gare-toi sur la fosse. Doucement. La dernière fois, un client a mis sa roue dedans. Il était à 900. Ça l\'a pas aidé.'
    ];
    if (fait('trahison')) l.push('Des types de la Conformité sont passés demander qui je répare. J\'ai dit que je répare des voitures, pas des gens. Ils ont noté. Ils notent tout.');
    return l;
  }
};

/* ---------- Le Garage Pignon ---------- */
const PEINTURES = [['Noir mat', '#0f1012'], ['Gris béton', '#5c5e63'], ['Blanc d\'huissier', '#d6d2c8'], ['Vert de la Cote', '#1c7a36'], ['Bleu de nuit', '#1d2a44']];
const NEONS = [['Néon vert', '#3dff6b'], ['Néon blanc', '#ebe8e1'], ['Sans néon', null]];
function maVoiturePres(p) { return M.vehicules.find((v) => v.mienne && !v.detruit && Math.hypot(v.x - p.x, v.y - p.y) < 200) || null; }
function garage(b, p) {
  const v = maVoiturePres(p);
  if (!v) return [{ t: 'Je reviens avec ma voiture.', effet: () => notifier('Garage Pignon', 'Gare ta voiture devant le garage et reviens me voir. Les promesses, je les répare pas.') }];
  const o = [];
  const nom = v.mod.nom;
  const prixRep = Math.round((v.pvMax - v.pv) * 3);
  if (prixRep > 0) o.push({ t: 'Réparer : ' + nom + ' (' + prixRep + ' €)', effet: () => { if (ETAT.argent < prixRep) { notifier('Garage Pignon', 'Pas de crédit. Mon père faisait crédit. Il est mort en 2009 avec quarante mille euros d\'ardoises dans un tiroir.'); return; } payer(prixRep); v.pv = v.pvMax; v.feu = 0; notifier('Garage Pignon', choisir(['Elle tourne rond. Toi, je peux rien faire.', 'Pignon tapote le capot. « Elle t\'aime pas, mais elle te lâchera pas. C\'est mieux que la plupart des gens. »', 'Deux impacts de balle rebouchés au mastic. Pignon ne demande rien. Il compte les trous à voix basse, c\'est tout.'])); } });
  for (const [n, c] of PEINTURES) if (c !== v.couleur) o.push({ t: 'Peinture ' + n + ' (220 €)', effet: () => { if (ETAT.argent < 220) { notifier('Garage Pignon', 'La peinture, c\'est 220. La rouille, elle, elle est gratuite, et elle bosse toute seule.'); return; } payer(220); v.couleur = c; v.sprite = spriteVoiture(v.mod, c, v.id * 13 + 3); ETAT.peintures ||= {}; ETAT.peintures[v.type || v.mod.cle || nom] = c; notifier('Garage Pignon', n + '. ' + choisir(['Elle a une autre tête. Les drones regardent les plaques, pas les couleurs. Pour l\'instant.', 'Pignon recule de trois pas pour regarder. « Ça lui va. Elle a l\'air de quelqu\'un d\'autre. Toi aussi, d\'ailleurs. »'])); } });
  for (const [n, c] of NEONS) if (c !== (v.neon || null)) o.push({ t: n + ' sous la caisse (' + (c ? 150 : 0) + ' €)', effet: () => { if (c && ETAT.argent < 150) { notifier('Garage Pignon', 'Le néon, c\'est 150. La lumière coûte cher, dans cette ville. Le noir, c\'est gratuit.'); return; } if (c) payer(150); v.neon = c; ETAT.neons ||= {}; ETAT.neons[v.type || nom] = c; notifier('Garage Pignon', c ? 'Ça brille. Ça se voit de loin. Les drones aussi, ils voient de loin. Je dis ça, je dis rien.' : 'Plus de néon. Plus discret. Un peu plus triste, mais t\'es pas là pour être gai.'); } });
  const plein = 1 - essence(v);
  if (plein > 0.05) o.push({ t: 'Le plein (' + Math.ceil(plein * 70) + ' €)', effet: () => faireLePlein(v, 'Garage Pignon') });
  return o.slice(0, 9);
}

/* ---------- L'essence de sa propre voiture ---------- */
// un réservoir plein, c'est environ sept traversées de la ville ; vide, la voiture se traîne
const PLEIN_PX = 38000;
const cleVoiture = (v) => v.type || v.mod.nom;
function essence(v) { ETAT.essence ||= {}; const k = cleVoiture(v); if (ETAT.essence[k] == null) ETAT.essence[k] = 0.8; return ETAT.essence[k]; }
function faireLePlein(v, ou) {
  const manque = 1 - essence(v), prix = Math.ceil(manque * 70);
  if (prix <= 0) { notifier(ou, 'Le réservoir est déjà plein. La pompe te le dit deux fois, avec un bip, au cas où.'); return; }
  if (ETAT.argent < prix) { notifier(ou, 'Il te manque ' + (prix - ETAT.argent) + ' €. La pompe ne fait pas crédit. Elle affiche « Merci de votre visite » quand même.'); return; }
  payer(prix); ETAT.essence[cleVoiture(v)] = 1; v.bride = 1;
  notifier(ou, 'Le plein : ' + prix + ' €. ' + choisir(['Le litre a pris dix centimes depuis hier. Sur l\'écran de la pompe, une pub pour la Clinique du Rebond.', 'Le ticket de caisse te souhaite une excellente nuit et te rappelle que ta fidélité est notée.', 'L\'écran de la pompe affiche la météo de demain, offerte par Indice : pluie.']));
}
let derniere = null, avert = 0;
function majEssence(j) {
  const v = j.vehicule && j.vehicule.conducteur === j && j.vehicule.mienne ? j.vehicule : null;
  if (!v) { derniere = null; return; }
  if (derniere && derniere.v === v) {
    const d = Math.hypot(v.x - derniere.x, v.y - derniere.y);
    if (d < 80) { const k = cleVoiture(v); ETAT.essence[k] = Math.max(0, essence(v) - d / PLEIN_PX); }
  }
  derniere = { v, x: v.x, y: v.y };
  const e = essence(v);
  v.bride = e <= 0 ? 0.35 : 1;
  M.jaugeEssence = e;
  if (e < 0.12 && M.t - avert > 40) { avert = M.t; notifier('Réserve', e <= 0 ? 'Panne sèche. La voiture avance au pas, par habitude. La station Liquidité est sur la carte.' : 'Le voyant de réserve s\'allume. La station Liquidité est sur la carte.', { duree: 5000 }); }
}
// une voiture qui sort du garage retrouve sa peinture et son néon
bus.on('voitureSortie', (v) => { if (!v) return; const k = cleVoiture(v); if (ETAT.peintures && ETAT.peintures[k]) { v.couleur = ETAT.peintures[k]; v.sprite = spriteVoiture(v.mod, v.couleur, v.id * 13 + 3); } if (ETAT.neons && ETAT.neons[k]) v.neon = ETAT.neons[k]; });

/* ---------- La station Liquidité ---------- */
let station = null;
function preparerStation() {
  // un trottoir large au bord d'une grande rue, à une quinzaine de cases de Jean-Jaurès : deux pompes, un auvent
  const jj = lieux.jeanJaures;
  if (!jj) return;
  const cx = Math.floor(jj.x / TS), cy = Math.floor(jj.y / TS);
  const libre = (x, y) => tuile(x, y) === T.TROTTOIR;
  let meilleur = null, md = 1e9;
  for (let y = cy - 40; y <= cy + 40; y++) for (let x = cx - 40; x <= cx + 40; x++) {
    const d = Math.hypot(x - cx, y - cy);
    if (d < 14 || d >= md) continue;
    // deux cases de trottoir côte à côte, la chaussée d'un côté, un mur ou un trottoir de l'autre
    for (const [ax, ay, rx, ry] of [[1, 0, 0, 1], [1, 0, 0, -1], [0, 1, 1, 0], [0, 1, -1, 0]]) {
      if (!libre(x, y) || !libre(x + ax, y + ay) || !libre(x - ax, y - ay) || !libre(x + 2 * ax, y + 2 * ay)) continue;
      if (tuile(x + rx, y + ry) !== T.ROUTE || tuile(x + ax + rx, y + ay + ry) !== T.ROUTE) continue;
      if (tuile(x - rx, y - ry) === T.PORTE || tuile(x + ax - rx, y + ay - ry) === T.PORTE) continue;
      md = d; meilleur = { x, y, ax, ay, rx, ry };
    }
  }
  if (!meilleur) return;
  const { x, y, ax, ay, rx, ry } = meilleur;
  const px = (x + 0.5) * TS, py = (y + 0.5) * TS;
  props.push({ type: 'pompe', x: px - rx * 3, y: py - ry * 3 });
  props.push({ type: 'pompe', x: px + ax * TS - rx * 3, y: py + ay * TS - ry * 3 });
  props.push({ type: 'enseigne', texte: 'LIQUIDITE', vert: true, axe: ay ? 'v' : 'h', cote: ay ? -rx || 1 : -ry || 1, x: px + ax * TS / 2 - rx * 9, y: py + ay * TS / 2 - ry * 9 });
  station = { x: px + ax * TS / 2 + rx * 10, y: py + ay * TS / 2 + ry * 10 };
  M.zonesAction ||= [];
  M.zonesAction.push({ x: px + ax * TS / 2, y: py + ay * TS / 2, r: 30, texte: 'faire le plein', action: 'plein' });
  ajouterAdresse({ x: station.x, y: station.y, cat: 'station', nom: 'Station Liquidité', cle: 'station-liquidite' });
}
export function positionStation() { return station; }

/* ---------- Chez soi : la télé, la radio ---------- */
function preparerMaison() {
  M.zonesAction ||= [];
  for (const nom of ['Garage 15', 'Chez Ivanka']) {
    const b = batiments.find((x) => x.nom === nom);
    const t = b && props.find((p) => p.type === 'meuble' && p.sorte === 'tele' && p.x >= b.x * TS && p.x <= (b.x + b.w) * TS && p.y >= b.y * TS && p.y <= (b.y + b.h) * TS);
    if (t) M.zonesAction.push({ x: t.x + t.w / 2, y: t.y + 8, r: 16, texte: 'la télé, la radio', action: 'salon', maison: b });
  }
}
// les infos de Tours Performance TV : ce que la ville raconte de ce que Mercure a fait.
// Deux sujets : la une (la conséquence la plus récente), puis une brève tirée au hasard (ce que Mercure
// fait dans la rue, un sujet plus ancien, ou la vie de la ville au chapitre en cours). Chaque sujet a ses variantes.
function infos() {
  const c = C(), cs = ETAT.conscience, faits = [], rue = [];
  const si = (cond, ...t) => { if (cond) faits.push(choisir(t)); };
  const vu = (cond, ...t) => { if (cond) rue.push(choisir(t)); };
  si(true,
    'Tours Performance annonce une hausse de 0,4 % de la cote moyenne. Le maire salue « une ville qui se note mieux ».',
    'Bilan de la nuit : 212 recalculs, aucune réclamation recevable, 97 % de satisfaction. Les 3 % restants ont été recalculés.',
    'Les feux de la rue Nationale restent verts plus longtemps pour les conducteurs solvables. Tours Performance parle de « fluidité méritée ».');
  si(fait('odile'),
    'Cité Rabelais : l\'ascenseur de la tour 4 sera réparé « quand la cote de l\'immeuble le justifiera ». Il est en panne depuis 2019.',
    'Cité Rabelais : Indice procède à des coupures d\'électricité préventives dans les logements sous le seuil. Les bougies restent en vente libre.');
  si(fait('dividende'),
    'Vol aux Halles : une liste d\'« optimisations de l\'occupation » aurait disparu. Le Conseil dément l\'existence de la liste, et de sa disparition.',
    'Les Halles : un document de travail du Conseil aurait été dérobé. Le Conseil précise que ce document n\'existe pas, et qu\'une plainte a été déposée.');
  si(fait('canape'), 'Nuit sèche sur Tours. Les services météo d\'Indice parlent d\'une anomalie. La pluie reprendra à l\'heure prévue.');
  si(fait('depanneuse'),
    'La Fourrière Privée Indice signale des « véhicules évaporés ». La direction évoque un phénomène météorologique.',
    'Fourrière Privée Indice : des véhicules saisis ont quitté le dépôt sans bon de sortie. La direction évoque la météo et renforce la surveillance du parking.');
  si(fait('mainInvisible'), 'Les dernières cabines publiques de Tours seront démontées. Elles servent à moins de 0,2 % des habitants solvables. Les autres utilisateurs ne sont pas comptés.');
  si(c.sablier === 'tue',
    'Le président de la Banque du Sablier retrouvé mort. Sa cote a été maintenue à titre posthume.',
    'La Banque du Sablier annonce le départ non anticipé de son président, M. Montaigu-Sablier. Les échéances de ses clients restent inchangées.');
  si(fait('liquidation') && c.sablier !== 'tue',
    'Le président de la Banque du Sablier introuvable. Des témoins l\'auraient vu à la gare, avec une valise et un sourire.',
    'M. Montaigu-Sablier quitte la direction de la Banque du Sablier pour raisons personnelles. La banque lui souhaite le meilleur, dans la limite de sa cote.');
  si(fait('assemblee'),
    'Assemblée générale du Conseil : le programme Ciel Couvert est reconduit « pour raisons climatiques ». Météo de la semaine : pluie.',
    'Ciel Couvert reconduit pour un an. Le Conseil assure que la pluie n\'a « aucun lien avec l\'agenda social de la ville ».');
  si(fait('assemblee') && c.cielCouvert, 'Le secrétariat du Conseil signale la disparition d\'un dossier gris « sans importance ». Une récompense importante est offerte.');
  si(c.odile === 'rachetee',
    'Une habitante de la cité Rabelais rachète sa cote in extremis. Tours Performance y voit « la preuve que le système marche ».',
    'Une habitante de la tour 4 rachète sa cote le matin même de son expulsion. Son dossier est réactivé et fera l\'objet d\'un suivi attentif.');
  si(c.odile === 'combat',
    'Expulsion mouvementée cité Rabelais : un huissier légèrement blessé, un serrurier en arrêt maladie.',
    'Tour 4 : l\'optimisation d\'un logement a été perturbée par un homme armé. La procédure reprendra dès que le serrurier ira mieux.');
  si(c.odile === 'cachee',
    'Une locataire de la tour 4 introuvable le jour de son expulsion. L\'appartement a été remis en location dans l\'heure.',
    'Une locataire de la tour 4 ne s\'est pas présentée à son expulsion. Le Conseil rappelle que l\'absence ne suspend pas la procédure. Elle la simplifie.');
  si(c.odile === 'foyer', 'Le foyer Article 12 accueille de nouveaux résidents. Chambres partagées, repas à 18 h, extinction à 21 h, documentaires animaliers le jeudi.');
  si(fait('tooBig'),
    'Fermetures en série rue Nationale. Le Byzance, kebab historique, baisse le rideau. « Une sélection naturelle », selon un adjoint.',
    'Siège du Conseil : des micros découverts dans la salle des délibérations. Le Conseil rappelle qu\'il n\'a rien à cacher, et demande qui l\'écoutait.');
  si(fait('deuxCerveaux'),
    'Incendie dans un entrepôt du quai : un homme hospitalisé à la Clinique du Rebond. Sa chambre est facturée à l\'heure.',
    'Incendie à l\'Entrepôt Bertin : aucune donnée perdue. Les sauvegardes ont été évacuées en priorité, conformément au plan.');
  si(fait('contreMarche'),
    'Une offre publique a été lancée, puis retirée, sur « l\'actif Mercure », ancien président de l\'association DBV. Les analystes jugent le titre difficile à saisir.',
    'Radio Dividende consacre sa matinale à l\'actif Mercure, ancien président de l\'association DBV. Les auditeurs sont invités à noter l\'émission.');
  si(c.president === 'ecoute', 'Le Président Daubrac : « J\'ai rencontré un jeune homme qui croit encore aux humains. Je l\'envie un peu. »');
  si(c.president === 'refus',
    'Le Président Daubrac reste « serein » après l\'intrusion au Siège. Son garde du corps, lui, a démissionné.',
    'Après l\'intrusion au Siège, le Président Daubrac indique que le Bureau 15 de la Conformité reste à pourvoir. Il n\'a pas précisé pour qui.');
  si(fait('chambre15'),
    'Clinique du Rebond : un patient de la chambre 15 est sorti contre avis médical. Sa perfusion a été retrouvée sur le lit, débranchée, payée.',
    'Clinique du Rebond : la facture d\'un patient sorti contre avis médical reste due. Elle comprend la perfusion, débranchée mais consommée.');
  si(c.sacha === 'tue', 'Un chauffeur de la présidence retrouvé mort cité Rabelais. Sa mère n\'a pas répondu aux journalistes. Ni à personne.');
  si(c.sacha === 'parti', 'Un chauffeur de la présidence a démissionné. Il serait parti vers le sud avec sa mère. Leurs plantes vertes sont restées sur le palier.');
  si(c.sacha === 'epargne', 'Un chauffeur de la présidence a rendu les clés de sa voiture de fonction. Il roule désormais en occasion. Le Conseil respecte ce choix.');
  si(c.liquidateur === 'tue',
    'Marc Vautrin, cadre du service Conformité, retrouvé mort. Le Conseil annonce son remplacement par trois drones et une application.',
    'Service Conformité : M. Vautrin, chargé des positions, est remplacé par trois drones et une application. Gain de productivité estimé : 340 %.');
  si(c.liquidateur === 'dialyse', 'Une enfant soignée à la Clinique du Rebond voit sa dialyse payée par un donateur anonyme. Le donateur a payé en liquide.');
  si(c.liquidateur === 'epargne',
    'Le service Conformité perd un agent « parti sans préavis ». Ses drones, eux, sont restés.',
    'Service Conformité : M. Vautrin ne fait plus partie des effectifs. Sa mutuelle non plus. Le service lui souhaite bonne chance dans ses projets.');
  si(c.mortarchitecte, 'Quai de la Loire : le corps d\'un ancien ingénieur, connu dans le quartier sous le nom de « l\'Architecte », a été repêché. Son identité n\'a pas pu être établie : il n\'apparaît dans aucun registre. Le Conseil n\'a pas souhaité commenter.');
  si(c.mortivanka, 'Les Prébendes : une dépanneuse de la Fourrière Indice garée en double file depuis deux jours. Sa conductrice, Ivanka Petrova, trente et un ans, est morte. Sa grand-mère n\'a pas souhaité parler.');
  si(c.odileInternee, 'Centre Article 12 : une résidente de soixante-deux ans admise pour « fragilité administrative ». Les familles peuvent écrire à l\'adresse dédiée.');
  si(fait('ennemi'), 'Le convoi du Président attaqué avenue de Grammont. Le Conseil dément la perte d\'une clé : « Le Marché n\'a pas de clé. Il est ouvert à tous. »');
  si(fait('blackMonday'),
    'La cote moyenne de Tours a perdu 40 % en une nuit. Le Conseil recommande de « ne pas paniquer, sauf en dessous de 300 ».',
    'Panne du Marché : les distributeurs délivrent des billets au hasard. La Banque du Sablier demande de rapporter les sommes perçues par erreur.');
  si(fait('retournement'), 'La Tour Indice est fermée au public jusqu\'à nouvel ordre pour un exercice de sécurité. Les habitants sont priés de rester chez eux. Il pleuvra.');
  si(ETAT.fin === 'article15' || ETAT.fin === 'aube',
    'Tours vit sans cote depuis plusieurs nuits. Aucune hausse de la délinquance n\'a été constatée. Le Conseil enquête sur cette anomalie.',
    'Il ne pleut plus sur Tours. Le Conseil rappelle que la météo relève de sa compétence, et qu\'il n\'a rien autorisé.');
  si(ETAT.fin === 'krachSang', 'Le Marché est éteint, il ne pleut plus, et les rues restent vides. Les habitants restent chez eux sans qu\'on le leur demande.');
  si(ETAT.fin === 'krach', 'Plus de distributeurs, plus de feux, plus de dialyses programmées. Le Conseil invite au calme et rappelle qu\'il n\'a plus d\'instructions.');
  si(ETAT.fin === 'rachat', 'Le nouveau Président de Tours Performance a présenté ses premiers indicateurs. Livraisons en hausse, rassemblements en baisse. Il n\'a pas souri.');
  si(ETAT.fin === 'registre', 'Le Registre est public. Les cotes du Conseil aussi. Le Conseil a démissionné, puis demandé un recalcul.');
  // ce que Mercure fait dans la rue, et les suites lointaines
  vu(cs.civils >= 1 && cs.civils < 5, 'Faits divers : un passant tué cette nuit dans le centre. Sa cote a été retirée du calcul de la moyenne, qui progresse légèrement.');
  vu(cs.civils >= 5,
    'Série noire : ' + cs.civils + ' passants tués depuis le début du mois. Tours Performance propose une assurance-vie indexée sur la cote.',
    'Corrigée de ' + cs.civils + ' départs non anticipés sur la voie publique, la cote moyenne progresse de 0,2 %. Le Conseil ne commente pas.');
  vu(cs.civils >= 15, 'Le Conseil constate une hausse des départs non anticipés dans le centre et ouvre une cellule d\'écoute. Le mardi, de 9 h à 11 h.');
  vu(cs.agents >= 3, 'Le service Conformité déplore ' + cs.agents + ' agents hors service ce mois-ci. Le budget drones est relevé de 12 %.');
  vu(cs.aumones >= 3,
    'Sous le pont Wilson, des sans-abri racontent qu\'un homme en noir leur donne de l\'argent. La police enquête : « ce comportement n\'est pas rationnel ».',
    'Un homme distribue de l\'argent sans contrepartie dans le centre. La Banque du Sablier met en garde contre ce « produit financier non régulé ».');
  vu(ETAT.benevolat > 0, 'Banque alimentaire : des bénévoles de plus cette semaine. Tours Performance salue un engagement qui ne coûte rien à la ville.');
  vu(ETAT.dette > 0, 'Endettement des ménages : nouveau record à Tours. La Banque du Sablier remercie ses clients pour leur confiance, facturée 4 % la nuit.');
  vu(cs.arrestations >= 1, 'Tribunal de commerce : un prévenu condamné pour trouble à l\'ordre financier. Ses armes lui ont été rendues : elles appartiennent à une société.');
  vu(ETAT.tampons.length >= 5, 'Des tampons verts « Article 15 » apparaissent sur les murs du centre. Le Conseil rappelle que l\'article 15 ne figure dans aucun règlement.');
  vu(c.sablier === 'paye' && fait('tooBig'), 'Passé sous le seuil de 300, M. Montaigu-Sablier, ancien banquier, a été vu à la banque alimentaire. Le Conseil salue un système sans exception.');
  vu(c.sablier === 'tue' && fait('assemblee'), 'La nouvelle direction de la Banque du Sablier ferme la ligne de crédit de la cité Rabelais, jugée « segment sous-performant ».');
  // la ville, au chapitre en cours
  const ch = fait('blackMonday') ? 5 : fait('trahison') ? 4 : fait('tooBig') ? 3 : fait('canape') ? 2 : 1;
  const ville = {
    1: ['La météo, offerte par Indice : pluie ce soir, pluie cette nuit, pluie demain. À Joué-lès-Tours, ciel dégagé. Bonne soirée.',
      'Le tram ne desservira plus les arrêts dont la cote moyenne est inférieure à 400. La marche à pied est recommandée, et remboursée selon la cote.',
      'Concours des rillettes : la Confrérie maintient l\'épreuve malgré la pluie. Le jury notera les rillettes, puis les producteurs.',
      'Vouvray : les vignerons s\'inquiètent de la pluie. Le Conseil leur propose une assurance récolte, indexée sur la pluie.'],
    2: ['Nouvelle campagne du Bureau de réhabilitation : « Rachetez votre cote ». Les affiches sont posées en priorité sur les portes des personnes concernées.',
      'Place Jean-Jaurès, un rassemblement non déclaré a réuni trois personnes et un chien sous la pluie. Deux personnes, selon la préfecture. Le chien a été identifié.',
      'Sous le pont Wilson, un ancien professeur d\'économie annonce les nuits de pluie, et ne se trompe jamais. Tours Performance rappelle que la météo n\'est pas une opinion.'],
    3: ['La file de la banque alimentaire a doublé depuis septembre. Tours Performance salue « un tissu associatif très dynamique ».',
      'Commerçants soldés : le Conseil propose une reconversion dans la livraison. « Ils connaissent déjà le quartier », souligne un adjoint.'],
    4: ['Contrôles renforcés dans le centre. Les drones de la Conformité sont désormais visibles à l\'œil nu. Le Conseil salue « un progrès en matière de transparence ».',
      'Le Conseil remercie les habitants restés chez eux ces dernières nuits. Les autres ont été remerciés individuellement.'],
    5: ['Le Marché connaît des perturbations. Le Conseil invite chacun à continuer de se comporter comme s\'il était noté. Il le sera, rétroactivement.',
      'Des parapluies ouverts sous un ciel sec, place Plumereau. Le Conseil enquête sur ce rassemblement non déclaré de parapluies.']
  }[ch];
  const une = faits.pop();
  // après la fin, la ville d'avant n'existe plus : on ne garde que les derniers sujets
  const fond = ETAT.fin ? faits.slice(-3) : [...faits, ...ville];
  const breve = rue.length && H() < 0.55 && (!ETAT.fin || ETAT.fin === 'rachat') ? choisir(rue) : choisir(fond.length ? fond : ville);
  return [une, breve];
}
const PUBS = [
  'Publicité. Rachetez votre cote au détail chez votre buraliste. Dix points, quarante euros. Tours Performance : la ville qui vous note.',
  'Publicité. Clinique du Rebond. Votre santé, à la hauteur de votre cote.',
  'Publicité. Banque du Sablier. Le temps, c\'est de l\'argent. Le vôtre, surtout.',
  'Publicité. Prébendes Patrimoine. Devenez propriétaire de la ville où vous êtes locataire.',
  'Publicité. Hors-Bilan Assurances. Votre contrat continue même quand vous ne pouvez plus le payer. Il continue sans vous.',
  'Publicité. Laverie Offshore. Lavage, séchage, domiciliation aux îles Caïmans. Ouvert toute la nuit, fermé aux questions.',
  'Publicité. Indice, énergie et données. Nous savons ce que vous consommez avant vous. Laissez-nous vous aider à consommer mieux.',
  'Publicité. Groupe Dividendo. Nous créons de la valeur. Vous créez le reste.',
  'Publicité. Livraison Express. Votre repas en vingt minutes, votre livreur noté en une seconde. Pensez à le noter : il en a besoin pour rester livreur.',
  'Publicité. Bureau de réhabilitation, rue Nationale. Passé sous le seuil ? Remontez. Paiement en trois fois, réservé aux cotes supérieures à 300.',
  'Publicité. Foyer Article 12. Vous n\'avez plus de logement ? Nous avons une solution d\'hébergement, à durée indéterminée.',
  'Message de Tours Performance. Signalez un voisin en difficulté : sa cote sera recalculée. La vôtre aussi, à la hausse.',
  'Message du Conseil. Il pleut. Restez chez vous, commandez local, regardez TV Tours.'
];
function salon(z) {
  const j = M.joueur;
  const radioOn = !!M.radioMaison;
  crochets.parler([{ qui: 'mercure', question: z.maison.nom === 'Chez Ivanka' ? 'La télé de Baba Rada, avec un napperon dessus. Le poste de radio sur le frigo, scotché pour que l\'antenne tienne.' : 'Le vieux poste du garage, le seul que l\'Architecte n\'a jamais ouvert. La télé, posée sur un carton.', options: [
    { t: 'Regarder les infos (une demi-heure passe)', effet: () => { passer(0.5); j.pv = Math.min(j.pvMax, j.pv + 12); }, suite: () => { const l = infos(); const deux = l.slice(-2); return [...deux.map((t) => ['TV Tours', t]), ['TV Tours', choisir(PUBS)]]; } },
    { t: radioOn ? 'Éteindre la radio' : 'Allumer la radio', effet: () => radioMaison(!radioOn) },
    { t: 'Rien.', effet: () => {} }
  ] }], { sansBandes: true });
}

/* ---------- Dîner avec Ivanka ---------- */
function diner() {
  const c = C(), fin = fait('trahison'), milieu = fait('quinze'), tables = [];
  if (fin) {
    tables.push([['ivanka', 'On mange comme si c\'était le dernier repas. Baba Rada dit qu\'il faut toujours manger comme ça. Elle a quatre-vingt-trois ans, ça lui réussit.'], ['mercure', 'Et si c\'est vraiment le dernier ?'], ['ivanka', 'Alors je prends un dessert. Et c\'est toi qui paies.']]);
    tables.push([['?', 'Elle mange vite, sans parler, comme entre deux voitures à la fourrière. Puis elle pose sa fourchette.'], ['ivanka', 'La manif, c\'est bientôt. Si ça tourne mal, tu me cherches pas. Tu vas chercher Baba.'], ['mercure', 'Et si ça tourne bien ?'], ['ivanka', 'Alors tu me cherches.']]);
  } else if (milieu) {
    tables.push([['ivanka', 'Tu sais ce qui me fait peur ? Pas les huissiers. Pas les drones. Le jour où je trouverai ça normal.'], ['mercure', 'Tu trouveras jamais ça normal.'], ['ivanka', 'T\'en sais rien. Toi, tu trouves bien normal de tirer sur des gens.']]);
    tables.push([['ivanka', 'Le serveur m\'a reconnue. Je lui ai sorti sa Twingo d\'un parking d\'huissier l\'hiver dernier. Il va nous faire un prix. Ou nous empoisonner. Il a une tête à hésiter.'], ['mercure', 'Il a l\'air content.'], ['ivanka', 'Il a l\'air de quelqu\'un qui doit un service. De loin, c\'est la même tête.']]);
  } else {
    tables.push([['ivanka', 'Nappe en papier, bougie électrique, vin en carafe. C\'est le plus beau restaurant de Tours. C\'est le seul encore ouvert à cette heure-là.'], ['mercure', 'Tu viens souvent ?'], ['ivanka', 'Jamais. Je viens avec toi. C\'est pas pareil.']]);
    tables.push([['ivanka', 'Je prends le plat du jour. Je prends toujours le plat du jour, comme ça je choisis rien. Je choisis assez, la nuit.'], ['mercure', 'Choisir quoi ?'], ['ivanka', 'Quelle voiture je sauve et laquelle je laisse à l\'huissier. Mange, ça refroidit.']]);
  }
  if (c.aveuIvanka === 'dit') tables.push([['ivanka', 'Depuis la voiture, je te regarde manger autrement. Comme quelqu\'un qui a vendu quelque chose et qui mange quand même. Moi aussi je mange quand même. C\'est ça qui m\'énerve.']]);
  if (c.vivreIvanka && !fin) tables.push([['ivanka', 'On aurait pu manger à la maison. Baba va être vexée. Tu lui diras que c\'était mon idée. Elle te croira pas.'], ['mercure', 'C\'était ton idée.'], ['ivanka', 'Justement. Elle croira jamais ça.']]);
  if ((ETAT.conscience.civils || 0) > 3) tables.push([['?', 'À la table d\'à côté, un homme te reconnaît et demande l\'addition. Ivanka coupe sa viande sans lever les yeux.'], ['ivanka', 'Tu vois ? Les gens partent quand t\'arrives. Moi je reste. Je sais pas encore si c\'est du courage ou de la connerie.']]);
  const l = choisir(tables);
  relation('ivanka', 4);
  crochets.differer ? crochets.differer(0.3, () => crochets.parler(l, { sansBandes: true })) : crochets.parler(l, { sansBandes: true });
}

/* ---------- Les mini-jeux : le monde se met en pause derrière ---------- */
function ouvrir(f) { crochets.differer ? crochets.differer(0.25, f) : f(); }
export function billard(adversaire, niveau, mise) {
  if (mise > ETAT.argent) { notifier('Billard', 'Il te faut ' + mise + ' € sur le rebord de la table. Ici on joue l\'argent qu\'on a.'); return; }
  ouvrir(() => {
    if (mise) payer(mise);
    crochets.ecranMini(true);
    jouerBillard({ adversaire, niveau, mise, fin: (r) => {
      crochets.ecranMini(false);
      if (r && r.gagne) { if (mise) ETAT.argent += mise * 2; ETAT.record.billard = (ETAT.record.billard || 0) + 1; notifier('Billard', mise ? 'Tu ramasses ' + mise * 2 + ' € sur le rebord. ' + adversaire + ' fait semblant de rien et remet de la craie.' : 'Gagné. ' + adversaire + ' te serre la main sans te regarder.'); }
      else notifier('Billard', r && r.abandon ? 'Tu poses la queue. La mise reste sur la table. Personne ne dit rien, ce qui est pire.' : 'Perdu. ' + adversaire + ' empoche la mise et la range dans son portefeuille, billet par billet.');
    } });
  });
}
export function arcade() {
  ouvrir(() => {
    crochets.ecranMini(true);
    const meilleur = ETAT.record.arcade || 0;
    jouerArcade({ meilleur, fin: (r) => {
      crochets.ecranMini(false);
      const s = r && r.score || 0;
      if (s > meilleur) { ETAT.record.arcade = s; notifier('Braque Internet', 'Nouveau record : ' + s + '. La borne l\'affiche en vert et joue trois notes. Le gérant lève la tête, puis la baisse.'); }
    } });
  });
}

/* ---------- Le Starter : les courses clandestines, la nuit, après minuit ---------- */
const starters = [];
let tStarter = 0, starterVu = null;
function majStarters(j, enMission) {
  tStarter -= M.dt || 0.016;
  const h = heureNuit();
  const ouvert = !enMission && debloque('courses') && h >= 24 && h < 29 && !courseEnCours();
  const e = j.vehicule || j;
  for (let i = 0; i < COURSES.length; i++) {
    const c = COURSES[i];
    if (!c.valide && !c.nonVerifie) continue;
    let p = starters[i];
    if (p && (p.mort || !M.persos.includes(p))) p = starters[i] = null;
    const pos = { x: c.depart.x + 22, y: c.depart.y - 18 };
    const d = Math.hypot(pos.x - e.x, pos.y - e.y);
    if (!ouvert) { if (p && d > 300) { M.persos = M.persos.filter((q) => q !== p); starters[i] = null; } continue; }
    if (!p && d < 420) {
      p = starters[i] = ajouterPersoStarter(pos);
      p.course = c;
    }
    if (!p) continue;
    // on vient à lui en voiture et on s'arrête : il se penche à la vitre
    const v = j.vehicule && j.vehicule.conducteur === j ? j.vehicule : null;
    const lent = v && Math.hypot(v.vx, v.vy) < 25;
    if (v && lent && Math.hypot(p.x - v.x, p.y - v.y) < 46 && starterVu !== p && !M.scene) { starterVu = p; proposerCourse(c, p); }
    if (starterVu === p && Math.hypot(p.x - e.x, p.y - e.y) > 90) starterVu = null;
  }
}
function ajouterPersoStarter(pos) {
  const p = M.persos.find((q) => q.starter && Math.hypot(q.x - pos.x, q.y - pos.y) < 4);
  if (p) return p;
  const q = ajouterPersoMonde({ x: pos.x, y: pos.y, faction: 'civil', type: 'jeune', look: { ...lookCivil('jeune'), survet: '#3dff6b', parapluie: null }, nom: 'Le Starter', pv: 60, pvMax: 60 });
  q.starter = true; q.ia = { mode: 'immobile', base: { x: pos.x, y: pos.y } };
  q.parler = (x) => bulle(x, choisir(['Viens en voiture, je parle pas aux piétons.', 'Arrête-toi à côté de moi, moteur tournant, c\'est comme ça qu\'on se dit bonjour.', 'Une course sans voiture, c\'est un footing, frère.', 'Je prends les paris, pas les autographes, reviens avec un volant.', 'Si t\'es de la Conformité, t\'as une drôle de tenue de travail.']));
  q.parlerTexte = 'parler au Starter';
  return q;
}
function proposerCourse(c, p) {
  const opt = (mise) => ({ t: mise ? 'Miser ' + mise + ' €' : 'Courir sans miser', effet: () => { if (mise > ETAT.argent) { notifier('Le Starter', 'On mise ce qu\'on a.'); return; } ouvrir(() => lancerCourse(c.id, { mise, fin: finCourse })); } });
  const options = [opt(0), opt(100)];
  if (ETAT.argent >= 500) options.push(opt(500));
  options.push({ t: 'Pas ce soir.', effet: () => {} });
  const rec = ETAT.record['course-' + c.id];
  crochets.parler([{ qui: 'Le Starter', question: c.nom + ' : ' + c.texte.split('. ').slice(0, 2).join('. ') + '. Prime au premier : ' + c.prime + ' €.' + (rec ? ' Ton meilleur temps : ' + Math.round(rec) + ' s.' : ''), options }], { sansBandes: true });
  void p;
}
function finCourse(r) {
  if (!r) return;
  if (r.abandon) { notifier('Course', r.raison === 'mission' ? 'Course abandonnée : on t\'attend ailleurs.' : 'Abandon. Le Starter garde la mise. Il garde toujours la mise, c\'est le seul article du règlement.'); return; }
  const place = ['', 'Premier', 'Deuxième', 'Troisième', 'Dernier'][r.place] || 'Arrivé';
  notifier('Course', place + '. ' + (r.gain > 0 ? '+' + r.gain + ' €.' : r.gain < 0 ? r.gain + ' €.' : 'Rien gagné, rien perdu.') + (r.record ? ' Nouveau meilleur temps.' : ''), { vert: r.place === 1, duree: 6000 });
}
bus.on('courseDepart', () => { M.courseActive = true; });
bus.on('courseFin', () => { M.courseActive = false; });

/* ---------- Le Resto Dernière Chance : la distribution alimentaire de la cité Rabelais ----------
   Une table pliante au bout de la file, une bénévole, des colis. On peut faire la queue, donner, ou aider. */
let distrib = null, benevole = null;
const nuits = { colis: -1, aide: -1 };
function preparerDistribution() {
  const fx = (190 + OX) * TS, fy = (223 + OY) * TS;
  distrib = { x: fx - 16, y: fy, bx: fx - 28, by: fy };
  props.push({ type: 'distrib', x: distrib.x, y: distrib.y });
  ajouterAdresse({ x: fx + 30, y: fy, cat: 'resto', nom: 'Resto Dernière Chance, distribution alimentaire', cle: 'resto-derniere-chance', deblocage: 'distribution' });
}
function majDistribution(j, enMission) {
  // Fatou n'est là qu'une fois que Mercure a remis les pieds à la cité (mission « odile »)
  if (!distrib || !debloque('distribution')) return;
  const e = j.vehicule || j, d = Math.hypot(distrib.bx - e.x, distrib.by - e.y);
  if (benevole && (benevole.mort || !M.persos.includes(benevole))) benevole = null;
  if (!benevole && d < 420) {
    benevole = ajouterPersoMonde({ x: distrib.bx, y: distrib.by, faction: 'civil', type: 'passant', look: { ...lookCivil('passant'), corps: '#1c7a36', bras: '#1c7a36', parapluie: null, coupe: 'chignon', cheveux: '#17181b' }, nom: 'Fatou', pv: 50, pvMax: 50, ang: 0 });
    benevole.ia = { mode: 'immobile', base: { x: distrib.bx, y: distrib.by } };
    benevole.parler = () => parlerDistribution(); benevole.parlerTexte = 'parler à Fatou, la bénévole';
  }
  void enMission;
}
function parlerDistribution() {
  const j = M.joueur, riche = ETAT.argent >= 2000;
  const options = [];
  if (nuits.colis !== ETAT.jour) options.push({ t: 'Faire la queue pour un colis (une heure passe).', effet: () => { nuits.colis = ETAT.jour; passer(1); j.pv = Math.min(j.pvMax, j.pv + 25); }, suite: [['?', choisir(['Une heure de file sous la pluie. Personne ne double. Un sac en papier : des pâtes, deux conserves, une pomme, un yaourt qui périme demain.', 'Une heure de file. Devant toi, une femme en tenue d\'aide-soignante s\'endort debout. Derrière, un gamin compte les gens à voix basse. Un sac : du riz, du lait, une boîte de sardines.'])], ['Fatou', riche ? 'T\'as une montre à trois cents euros et tu fais la queue. Je te juge pas. Si, un peu. Mais ici on demande pas la cote. C\'est la seule adresse de Tours où on la demande pas.' : choisir(['Ici on demande pas la cote. C\'est la seule adresse de Tours où on la demande pas. Reviens quand tu veux.', 'Tiens. Prends deux yaourts, ils périment demain, demain c\'est la poubelle. Et me remercie pas, ça me met en retard.'])]] });
  if (ETAT.argent >= 50) options.push({ t: 'Donner 50 € à l\'association.', effet: () => { payer(50); ETAT.conscience.aumones++; if (M.persos.some((p) => p.type === 'ivanka' && p.compagnon && !p.mort)) relation('ivanka', 2); }, suite: [['Fatou', choisir(['Cinquante euros, c\'est vingt colis. Je l\'écris dans le cahier. Le vrai cahier, à la main. Pas le leur.', 'Merci. Je te demande pas d\'où il vient. Ici l\'argent, on lui demande rien, on le transforme en pâtes.', 'Je mets « anonyme » dans le cahier. Tout le monde est anonyme, dans le cahier. C\'est le seul endroit de Tours où on a pas de numéro.'])]] });
  if (nuits.aide !== ETAT.jour) options.push({ t: 'Aider à distribuer (une heure passe).', effet: () => { nuits.aide = ETAT.jour; bus.emit('cote', { n: -6, motif: 'Aide alimentaire non conventionnée' }); passer(1); ETAT.conscience.aumones++; ETAT.benevolat = (ETAT.benevolat || 0) + 1; if (M.persos.some((p) => p.type === 'ivanka' && p.compagnon && !p.mort)) relation('ivanka', 3); }, suite: () => (ETAT.benevolat || 0) <= 1
    ? [['?', 'Une heure à tendre des sacs. Des mains froides, des mercis qu\'on ne finit pas.'], ['Fatou', 'Attends. T\'es le petit Mercure ? Celui de l\'atelier rap, au local ?'], ['Fatou', 'Ta mère venait ici, l\'hiver dernier. Le mardi. Elle voulait pas qu\'on te le dise. Alors je te l\'ai pas dit.']]
    : [['?', choisir(['Une heure à tendre des sacs. Une gamine te demande si t\'es payé. Tu dis non. Elle ne te croit pas.', 'Une heure à tendre des sacs. Un monsieur en costume te dit merci trois fois, sans te regarder. Il a honte. Toi aussi, un peu, sans savoir de quoi.'])], ['Fatou', choisir(['Reviens mardi. Le mardi, il y a des fruits.', 'Tu tiens le rythme. T\'as fait ça avant, hein ? Non ? Alors t\'es doué pour donner. C\'est plus rare que l\'inverse.', 'Mon dos me dit merci. Moi aussi. Mais surtout mon dos.'])]] });
  options.push({ t: 'Rien.', suite: [['Fatou', choisir(['Si tu changes d\'avis, la file est toujours là. Elle part jamais, la file.', 'D\'accord. Mange quelque chose quand même. T\'as une tête de quelqu\'un qui oublie.'])]] });
  const accueilFatou = ['Resto Dernière Chance. Ici on donne à manger, on pose pas de questions, et on ferme quand il y a plus rien. Il y a jamais plus rien.', 'Bonsoir, mon fils. Entre sous la bâche, il pleut moins dessous. Pas beaucoup moins, mais moins.'];
  if (fait('tooBig')) accueilFatou.push('La file a doublé depuis que la rue Nationale ferme. J\'ai plus assez de sacs. J\'ai encore des mains. Tu veux quoi ?');
  if (fait('quinze') && C().odile === 'foyer') accueilFatou.push('Ta mère est au foyer Article 12, je sais. Je lui porte un colis le jeudi. Elle me demande si tu manges. Tu manges ?');
  crochets.parler([{ qui: 'Fatou', question: choisir(accueilFatou), options }], { sansBandes: true });
}

/* ---------- Le pas ---------- */
let pret = false;
const danseurs = [];
export function majLieux(dt, enMission) {
  if (!pret) { pret = true; preparerStation(); preparerMaison(); preparerDistribution(); }
  const j = M.joueur;
  if (!j || j.invisible) return;
  if (j.tenue !== (ETAT.tenue && TENUES[ETAT.tenue] ? ETAT.tenue : 'capuche')) appliquerTenue(j);
  majEssence(j);
  majStarters(j, enMission);
  majDistribution(j, enMission);
  const pp = ETAT.choix.parapluie && j.arme === 'poing' && !j.vehicule ? '#d6d2c8' : null;
  if ((j.look.parapluie || null) !== pp) j.look = { ...j.look, parapluie: pp };
  // la radio du salon s'éteint quand on sort de la pièce
  if (M.radioMaison && (!M.dedans || !['Garage 15', 'Chez Ivanka'].includes(M.dedans.nom))) radioMaison(false);
  // le Krach : on n'entre pas sans passer par le videur
  const b = M.dedans;
  if (b && b.sorte === 'boite' && M.boiteNuit !== ETAT.jour && !enMission && !j.vehicule) {
    const e = props.find((p) => p.type === 'entree' && p.b === b.id);
    if (e) {
      j.x = e.x + e.axe[0] * 12; j.y = e.y + e.axe[1] * 12;
      const v = M.persos.find((q) => q.role === 'videur' && q.batiment === b && !q.mort);
      if (v && (!v.tDit || M.t - v.tDit > 4) && portiqueRefuse(b, j)) { v.tDit = M.t; bulle(v, choisir(['Le portique a dit non, frère. C\'est pas moi qui décide, c\'est ton poignet.', 'Cinq cents minimum. Moi je suis à 410, je rentre par la porte de service.', 'Désolé. Même moi, il me refuse, le dimanche.']), 3); }
      else if (v && (!v.tDit || M.t - v.tDit > 4)) { v.tDit = M.t; bulle(v, choisir(['Hé, on paie, ici, ou on a un costume.', 'Doucement, tu passes par moi d\'abord.', 'Personne entre sans me parler, frère, personne.', 'Recule, recule, on va discuter, toi et moi.']), 3); }
    }
  }
  // les danseurs du Krach bougent sur place
  for (const p of M.persos) if (p.role === 'danseur' && !p.mort && p.ia && p.ia.mode === 'immobile') { const s = Math.sin(M.t * 3.1 + p.id); p.ang = (p.angBase ??= p.ang) + s * 0.7; p.bouge = Math.abs(s) > 0.5; }
  void danseurs; void dt;
}
bus.on('agir', (c) => {
  if (c.type !== 'zone') return;
  const z = c.zone;
  if (z.action === 'plein') {
    const v = M.joueur.vehicule || M.vehicules.find((x) => x.mienne && Math.hypot(x.x - z.x, x.y - z.y) < 60);
    if (!v || !v.mienne) { notifier('Station Liquidité', 'Les pompes lisent la plaque avant de servir. Elles ne servent que ta voiture à toi, celle du garage. Les volées roulent jusqu\'à ce qu\'elles s\'arrêtent.'); return; }
    faireLePlein(v, 'Station Liquidité');
  }
  if (z.action === 'salon') salon(z);
});
