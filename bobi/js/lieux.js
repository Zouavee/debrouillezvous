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
  imper: { nom: 'L\'imper gris', prix: 120, texte: 'on te prend pour un inspecteur des impôts', look: { corps: '#5c5e63', bras: '#55575c', manteau: 1, couleurManteau: '#5c5e63', chapeau: null, col: '#d6d2c8' } },
  survet: { nom: 'Le survêtement de Rabelais', prix: 45, texte: 'comme à quinze ans', look: { corps: '#1f3a28', bras: '#1c3524', bas: '#1f3a28', survet: '#ebe8e1', chapeau: 'casquette', couleurChapeau: '#0f1012', visiere: '#3dff6b' } },
  costume: { nom: 'Le costume d\'occasion', prix: 260, texte: 'il a appartenu à un cadre soldé', look: { corps: '#1f2024', bras: '#1f2024', bas: '#17181b', col: '#ebe8e1', cravate: '#3dff6b', chapeau: null, chaussures: '#0d0e10' } },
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
    o.push({ t: 'Le plat du jour, assis (14 €, +40, une demi-heure passe)', effet: acheter(14, () => { soin(40)(); passer(0.5); notifier(b.nom || 'Restaurant', choisir(['Le plat du jour, c\'est le même qu\'hier. Le jour change pas.', 'Un bœuf bourguignon qui a connu des jours meilleurs. Toi aussi.', 'Tu manges assis, sans regarder la porte. Ça ne t\'était pas arrivé depuis longtemps.']), { duree: 5000 }); }) });
    o.push({ t: 'Un café (2 €)', effet: acheter(2, () => soin(4)()) });
    if (ivanka) o.push({ t: 'Inviter Ivanka à table (30 €)', effet: acheter(30, () => { soin(30)(); passer(0.75); diner(); }) });
  }
  if (role === 'barmaid') {
    o.push({ t: 'Un verre (9 €)', effet: acheter(9, () => soin(5)()) });
    o.push({ t: 'Danser jusqu\'à ce que ça passe (une heure passe)', effet: () => { passer(1); j.pv = Math.min(j.pvMax, j.pv + 10); notifier('Le Krach', choisir(['Une heure de basse dans la poitrine. Personne ne te regarde. C\'est le meilleur endroit de Tours pour disparaître.', 'Tu danses mal. Tout le monde danse mal. C\'est pour ça que ça marche.', 'Sous les stroboscopes, les cotes ne s\'affichent pas. Les gens ont l\'air de gens.']), { duree: 6000 }); } });
  }
  if (role === 'videur') {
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
      o.push({ t: (a ? 'Remettre ' : 'Acheter ') + t.nom.charAt(0).toLowerCase() + t.nom.slice(1) + (a ? '' : ' (' + t.prix + ' €, ' + t.texte + ')'), effet: a ? () => { const m = changerTenue(cle); notifier('Cabine d\'essayage', m || 'Le miroir te regarde comme un inconnu.'); } : acheter(t.prix, () => { ETAT.garderobe.push(cle); const m = changerTenue(cle); notifier(b.nom || 'Friperie', m || t.nom + '. ' + choisir(['Il a appartenu à quelqu\'un. Maintenant il t\'appartient. C\'est ça, une friperie.', 'L\'étiquette dit « taille unique ». Comme les gens, ici.', 'Il sent la naphtaline et une autre vie.'])); }) });
    }
  }
  if (role === 'gerant') {
    o.push({ t: 'Une partie de Braque Internet (1 €)', effet: acheter(1, () => arcade()) });
    o.push({ t: 'Un billard contre Kévin, l\'habitué (mise : 20 €)', effet: () => billard('Kévin', 0.55, 20) });
  }
  // au Dernier Métro, la table du fond ; le barman joue quand c'est calme
  if (role === 'barman' && b.nomme === 'metro') o.push({ t: 'Un billard contre le barman (mise : 10 €)', effet: () => billard('Le barman du Dernier Métro', 0.4, 10) });
  if (role === 'mecano') o.push(...garage(b, p));
  return o.length ? o : null;
}
export const NOMS_ROLES = { serveur: 'Le serveur', barmaid: 'La barmaid', videur: 'Le videur', fripier: 'La fripière', gerant: 'Le gérant', mecano: 'Pignon, le mécano' };
export const TEXTES_ROLES = { serveur: 'commander', barmaid: 'commander', videur: 'parler au videur', fripier: 'essayer', gerant: 'jouer', mecano: 'parler au mécano' };
export const PAROLES_ROLES = {
  serveur: ['Une table ? On a que ça, des tables. Les clients, beaucoup moins.', 'Le chef est parti. Je fais le chef. Je fais tout. Ma cote fait rien.', 'Asseyez-vous où vous voulez. Pas près de la fenêtre, il y a un drone qui regarde les assiettes.'],
  barmaid: ['Qu\'est-ce que tu bois ? Ici on boit fort et on parle pas.', 'Le DJ joue la même chose depuis 2019. Personne a remarqué.', 'Les cadres de la Tour viennent le jeudi. Ils dansent comme ils licencient.'],
  videur: ['Pas de baskets. Je rigole. Ici, y a que des baskets.', 'Ce soir c\'est complet. Sauf pour toi. Sauf si tu paies.', 'Je regarde les cotes à l\'entrée, c\'est la consigne. Je regarde pas, en vrai. J\'ai des yeux.'],
  fripier: ['Tout est à prix libre. Sauf ce qui a un prix.', 'Ces vêtements viennent de gens soldés. Ils leur iraient encore.', 'Change de tenue, change de vie. Enfin, de tenue.'],
  gerant: ['Un euro la partie. Le jackpot existe, je l\'ai vu une fois.', 'Ici les gens jouent pour oublier. La machine, elle, se souvient de tout.', 'Le billard du fond est penché. Les habitués le savent. Toi, maintenant aussi.'],
  mecano: ['Pignon, comme le garage. Je répare tout, sauf l\'économie.', 'Ta caisse fait un bruit. Toi aussi. On commence par laquelle ?', 'Je fais pas de facture. Les factures, ça laisse des traces.']
};

/* ---------- Le Garage Pignon ---------- */
const PEINTURES = [['Noir mat', '#0f1012'], ['Gris béton', '#5c5e63'], ['Blanc d\'huissier', '#d6d2c8'], ['Vert de la Cote', '#1c7a36'], ['Bleu de nuit', '#1d2a44']];
const NEONS = [['Néon vert', '#3dff6b'], ['Néon blanc', '#ebe8e1'], ['Sans néon', null]];
function maVoiturePres(p) { return M.vehicules.find((v) => v.mienne && !v.detruit && Math.hypot(v.x - p.x, v.y - p.y) < 200) || null; }
function garage(b, p) {
  const v = maVoiturePres(p);
  if (!v) return [{ t: 'Je reviens avec ma voiture.', effet: () => notifier('Garage Pignon', 'Gare ta voiture devant le garage, et reviens me voir. Je répare pas les promesses.') }];
  const o = [];
  const nom = v.mod.nom;
  const prixRep = Math.round((v.pvMax - v.pv) * 3);
  if (prixRep > 0) o.push({ t: 'Réparer : ' + nom + ' (' + prixRep + ' €)', effet: () => { if (ETAT.argent < prixRep) { notifier('Garage Pignon', 'Pas de crédit. Le crédit, c\'est ce qui a tué ce quartier.'); return; } payer(prixRep); v.pv = v.pvMax; v.feu = 0; notifier('Garage Pignon', 'Elle tourne rond. Toi, je peux rien faire.'); } });
  for (const [n, c] of PEINTURES) if (c !== v.couleur) o.push({ t: 'Peinture ' + n + ' (220 €)', effet: () => { if (ETAT.argent < 220) { notifier('Garage Pignon', 'La peinture, c\'est 220. La rouille, c\'est gratuit.'); return; } payer(220); v.couleur = c; v.sprite = spriteVoiture(v.mod, c, v.id * 13 + 3); ETAT.peintures ||= {}; ETAT.peintures[v.type || v.mod.cle || nom] = c; notifier('Garage Pignon', n + '. Elle a une autre tête. Les drones regardent les plaques, pas les couleurs. Enfin, pas encore.'); } });
  for (const [n, c] of NEONS) if (c !== (v.neon || null)) o.push({ t: n + ' sous la caisse (' + (c ? 150 : 0) + ' €)', effet: () => { if (c && ETAT.argent < 150) { notifier('Garage Pignon', 'Le néon, c\'est 150. La lumière coûte cher, ici.'); return; } if (c) payer(150); v.neon = c; ETAT.neons ||= {}; ETAT.neons[v.type || nom] = c; notifier('Garage Pignon', c ? 'Ça brille. Ça se voit de loin. Tu le sais, ça ?' : 'Plus de néon. Plus discret. Plus triste.'); } });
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
  if (prix <= 0) { notifier(ou, 'Le réservoir est plein. Comme les poches du Conseil.'); return; }
  if (ETAT.argent < prix) { notifier(ou, 'Il te manque ' + (prix - ETAT.argent) + ' €. La pompe ne fait pas crédit.'); return; }
  payer(prix); ETAT.essence[cleVoiture(v)] = 1; v.bride = 1;
  notifier(ou, 'Le plein : ' + prix + ' €. Le litre a pris dix centimes depuis hier. La Cote dit que c\'est la pluie.');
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
  if (e < 0.12 && M.t - avert > 40) { avert = M.t; notifier('Réserve', e <= 0 ? 'Panne sèche. La voiture avance au pas, à la force de l\'habitude. La station Liquidité est sur la carte.' : 'Le voyant de réserve s\'allume. La station Liquidité est sur la carte.', { duree: 5000 }); }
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
// les infos de Tours Performance TV : ce que la ville raconte de ce que Mercure a fait
function infos() {
  const c = C(), l = [];
  const si = (cond, t) => { if (cond) l.push(t); };
  si(true, 'Tours Performance annonce une hausse de 0,4 % de la cote moyenne. Le maire salue « une ville qui se note mieux ».');
  si(fait('odile'), 'Cité Rabelais : l\'ascenseur de la tour 4 sera réparé « quand la cote de l\'immeuble le justifiera ».');
  si(fait('dividende'), 'Vol aux Halles : une liste de « positions à solder » aurait disparu. Le Conseil dément l\'existence de la liste, et de sa disparition.');
  si(fait('depanneuse'), 'La Fourrière Privée Indice signale des « véhicules évaporés ». La direction évoque un phénomène météorologique.');
  si(c.sablier === 'tue', 'Le directeur de la Banque du Sablier retrouvé mort. Sa cote a été maintenue à titre posthume.');
  si(fait('liquidation') && c.sablier !== 'tue', 'Le directeur de la Banque du Sablier introuvable. Des témoins l\'auraient vu à la gare, avec une valise et un sourire.');
  si(fait('assemblee'), 'Assemblée générale du Conseil : le programme Ciel Couvert est reconduit « pour raisons climatiques ». Météo de la semaine : pluie.');
  si(c.odile === 'rachetee', 'Une habitante de la cité Rabelais rachète sa cote in extremis. Tours Performance y voit « la preuve que le système marche ».');
  si(c.odile === 'combat', 'Expulsion mouvementée cité Rabelais : un huissier légèrement blessé, un serrurier en arrêt maladie.');
  si(c.odile === 'cachee', 'Une locataire de la tour 4 introuvable le jour de son expulsion. L\'appartement a été réattribué dans l\'heure.');
  si(fait('tooBig'), 'Fermetures en série rue Nationale. Le Byzance, kebab historique, baisse le rideau. « Une sélection naturelle », selon un adjoint.');
  si(fait('deuxCerveaux'), 'Incendie dans un entrepôt du quai : un homme hospitalisé à la Clinique du Rebond. Sa chambre est facturée à l\'heure.');
  si(c.president === 'ecoute', 'Le Président Daubrac : « J\'ai rencontré un jeune homme qui croit encore aux humains. Je l\'envie un peu. »');
  si(c.president === 'refus', 'Le Président Daubrac reste « serein » après l\'intrusion au Siège. Son garde du corps, lui, a démissionné.');
  si(fait('chambre15'), 'Clinique du Rebond : un patient de la chambre 15 est sorti contre avis médical. Sa perfusion a été retrouvée sur le lit, débranchée, payée.');
  si(c.sacha === 'tue', 'Un chauffeur de la présidence retrouvé mort cité Rabelais. Sa mère n\'a pas répondu aux journalistes. Ni à personne.');
  si(c.sacha === 'parti', 'Un chauffeur de la présidence a démissionné. Il serait parti vers le sud, avec sa mère et des plantes vertes.');
  si(c.liquidateur === 'tue', 'Marc Vautrin, cadre du service Conformité, retrouvé mort. Le Conseil annonce son remplacement par trois drones et une application.');
  si(c.liquidateur === 'dialyse', 'Une enfant soignée à la Clinique du Rebond voit sa dialyse payée par un donateur anonyme. Le donateur a payé en liquide.');
  si(c.liquidateur === 'epargne', 'Le service Conformité perd un agent « parti sans préavis ». Ses drones, eux, sont restés.');
  si(fait('blackMonday'), 'La cote moyenne de Tours a perdu 40 % en une nuit. Le Conseil recommande de « ne pas paniquer, sauf en dessous de 300 ».');
  si(ETAT.conscience.civils >= 10, 'Série noire : ' + ETAT.conscience.civils + ' passants tués depuis le début du mois. Tours Performance propose une assurance-vie indexée sur la cote.');
  si(ETAT.conscience.aumones >= 3, 'Sous le pont Wilson, des sans-abri racontent qu\'un homme en noir leur donne de l\'argent. La police enquête : « ce comportement n\'est pas rationnel ».');
  return l;
}
const PUBS = ['Publicité. Rachetez votre cote au détail chez votre buraliste. Dix points, quarante euros. Tours Performance : la ville qui vous note.', 'Publicité. Clinique du Rebond : votre santé, à la hauteur de votre cote.', 'Publicité. Banque du Sablier. Le temps, c\'est de l\'argent. Le vôtre, surtout.'];
function salon(z) {
  const j = M.joueur;
  const radioOn = !!M.radioMaison;
  crochets.parler([{ qui: 'mercure', question: z.maison.nom === 'Chez Ivanka' ? 'La télé de Baba Rada, le poste de radio sur le frigo.' : 'Le vieux poste du garage, la radio de l\'Architecte.', options: [
    { t: 'Regarder les infos (une demi-heure passe)', effet: () => { passer(0.5); j.pv = Math.min(j.pvMax, j.pv + 12); }, suite: () => { const l = infos(); const deux = l.slice(-2); return [...deux.map((t) => ['TV Tours', t]), ['TV Tours', choisir(PUBS)]]; } },
    { t: radioOn ? 'Éteindre la radio' : 'Allumer la radio', effet: () => radioMaison(!radioOn) },
    { t: 'Rien.', effet: () => {} }
  ] }], { sansBandes: true });
}

/* ---------- Dîner avec Ivanka ---------- */
function diner() {
  const fin = fait('trahison'), milieu = fait('quinze');
  const l = fin
    ? [['ivanka', 'On mange comme si c\'était le dernier repas. Baba Rada dit qu\'il faut toujours manger comme ça. Elle a quatre-vingt-trois ans, elle doit avoir raison.'], ['mercure', 'Et si c\'est vraiment le dernier ?'], ['ivanka', 'Alors je prends un dessert.']]
    : milieu
      ? [['ivanka', 'Tu sais ce qui me fait peur ? Pas les huissiers. Pas les drones. Le jour où je trouverai ça normal.'], ['mercure', 'Tu le trouveras jamais normal.'], ['ivanka', 'T\'en sais rien. Toi, tu trouves bien normal de tirer sur des gens.']]
      : [['ivanka', 'Nappe en papier, bougie électrique, vin en carafe. C\'est le plus beau restaurant de Tours. C\'est le seul qui reste ouvert.'], ['mercure', 'Tu viens souvent ?'], ['ivanka', 'Jamais. Je viens avec toi. C\'est pas pareil.']];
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
      if (r && r.gagne) { if (mise) ETAT.argent += mise * 2; ETAT.record.billard = (ETAT.record.billard || 0) + 1; notifier('Billard', mise ? 'Tu ramasses ' + mise * 2 + ' € sur le rebord. ' + adversaire + ' fait semblant de rien.' : 'Gagné. ' + adversaire + ' te serre la main sans te regarder.'); }
      else notifier('Billard', r && r.abandon ? 'Tu poses la queue. La mise reste sur la table.' : 'Perdu. ' + adversaire + ' empoche la mise avec la noire.');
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
      if (s > meilleur) { ETAT.record.arcade = s; notifier('Braque Internet', 'Nouveau record : ' + s + '. La machine l\'affiche en vert. C\'est la seule cote qui monte ce soir.'); }
    } });
  });
}

/* ---------- Le Starter : les courses clandestines, la nuit, après minuit ---------- */
const starters = [];
let tStarter = 0, starterVu = null;
function majStarters(j, enMission) {
  tStarter -= M.dt || 0.016;
  const h = heureNuit();
  const ouvert = !enMission && fait('depanneuse') && h >= 24 && h < 29 && !courseEnCours();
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
  q.parler = (x) => bulle(x, choisir(['Viens en voiture. Je parle pas aux piétons, ils courent trop lentement.', 'Arrête-toi à côté de moi, moteur tournant. C\'est comme ça qu\'on se dit bonjour.', 'Les courses, c\'est après minuit. Avant, c\'est pour les gens qui ont une cote.']));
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
  if (r.abandon) { notifier('Course', r.raison === 'mission' ? 'Course abandonnée : on t\'attend ailleurs.' : 'Abandon. Le Starter garde la mise. Il la garde toujours.'); return; }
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
  ajouterAdresse({ x: fx + 30, y: fy, cat: 'resto', nom: 'Resto Dernière Chance, distribution alimentaire', cle: 'resto-derniere-chance' });
}
function majDistribution(j, enMission) {
  if (!distrib) return;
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
  if (nuits.colis !== ETAT.jour) options.push({ t: 'Faire la queue pour un colis (une heure passe).', effet: () => { nuits.colis = ETAT.jour; passer(1); j.pv = Math.min(j.pvMax, j.pv + 25); }, suite: [['?', 'Une heure de file sous la pluie. Personne ne double. Un sac en papier : des pâtes, deux conserves, une pomme, un yaourt qui périme demain.'], ['Fatou', riche ? 'T\'as une montre à trois cents euros et tu fais la queue. Je te juge pas. Si, un peu. Mais ici on demande pas la cote. C\'est la seule adresse de Tours où on la demande pas.' : 'Ici on demande pas la cote. C\'est la seule adresse de Tours où on la demande pas. Reviens quand tu veux.']] });
  if (ETAT.argent >= 50) options.push({ t: 'Donner 50 € à l\'association.', effet: () => { payer(50); ETAT.conscience.aumones++; if (M.persos.some((p) => p.type === 'ivanka' && p.compagnon && !p.mort)) relation('ivanka', 2); }, suite: [['Fatou', choisir(['Cinquante euros, c\'est vingt colis. Je l\'écris dans le cahier. Le vrai cahier, pas le leur.', 'Merci. Je te demande pas d\'où il vient. L\'argent, ici, il a pas d\'odeur. Il a juste faim.'])]] });
  if (nuits.aide !== ETAT.jour) options.push({ t: 'Aider à distribuer (une heure passe).', effet: () => { nuits.aide = ETAT.jour; passer(1); ETAT.conscience.aumones++; ETAT.benevolat = (ETAT.benevolat || 0) + 1; if (M.persos.some((p) => p.type === 'ivanka' && p.compagnon && !p.mort)) relation('ivanka', 3); }, suite: () => (ETAT.benevolat || 0) <= 1
    ? [['?', 'Une heure à tendre des sacs. Des mains froides, des mercis qu\'on ne finit pas.'], ['Fatou', 'Attends. T\'es le petit Mercure ? Celui de l\'atelier rap, au local ?'], ['Fatou', 'Ta mère venait ici, l\'hiver dernier. Le mardi. Elle voulait pas qu\'on te le dise. Alors je te l\'ai pas dit.']]
    : [['?', 'Une heure à tendre des sacs. Une gamine te demande si t\'es payé. Tu dis non. Elle ne te croit pas.'], ['Fatou', choisir(['Reviens mardi. Le mardi, il y a des fruits.', 'Tu tiens le rythme. T\'as fait ça avant, hein ? Non ? Alors t\'es doué pour donner. C\'est plus rare que l\'inverse.'])]] });
  options.push({ t: 'Rien.', suite: [['Fatou', 'Si tu changes d\'avis, la file est toujours là. Elle part jamais, la file.']] });
  crochets.parler([{ qui: 'Fatou', question: 'Resto Dernière Chance. Ici on donne à manger, on pose pas de questions, et on ferme quand il y a plus rien. Il y a jamais plus rien.', options }], { sansBandes: true });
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
      if (v && (!v.tDit || M.t - v.tDit > 4)) { v.tDit = M.t; bulle(v, choisir(['Hé. On paie, ici. Ou on a un costume.', 'Doucement. Tu passes par moi d\'abord.', 'Personne entre sans me parler. Même pas la pluie.']), 3); }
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
    if (!v || !v.mienne) { notifier('Station Liquidité', 'Les pompes ne servent que les voitures déclarées. La tienne, celle du garage. Les volées, on les remplit à la débrouille.'); return; }
    faireLePlein(v, 'Station Liquidité');
  }
  if (z.action === 'salon') salon(z);
});
