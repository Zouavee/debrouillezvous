/* La campagne de BOBI : cinq chapitres, des contrats, Ivanka, les gens de la rue, les fins.
   Les choix s'écrivent dans ETAT.choix ; les fins les relisent. */
import { M, bus, lieux, sortir, entrer, bulle, tuer } from './monde.js';
import { ETAT, relation, gagner, payer, choix } from './etat.js';
import { creer, vehicule, R, echouer, fin, position, placerJoueur, dire as parler, differer } from './histoire.js';
import { fixerMenace, MENACE } from './menace.js';
import { notifier } from './hud.js';
import { H } from './util.js';

export const NOMS = {
  mercure: 'Mercure', architecte: "L'Architecte", ivanka: 'Ivanka', courtier: 'Le Courtier', comptable: 'Le Comptable', fantome: 'Le Fantôme',
  president: 'Le Président', liquidateur: 'Le Liquidateur', sacha: 'Sacha', radio: 'Radio Dividende', duchesse: 'La Duchesse', prophete: 'Le Prophète',
  sablier: 'Montaigu-Sablier', voix: 'Une voix', '?': ''
};
const vivant = (qui) => !ETAT.choix['mort' + qui];
const fait = (id) => ETAT.missions.includes(id);
const appel = (de, lignes) => ({ type: 'appel', de, lignes });
const dialogue = (lignes, o = {}) => ({ type: 'dialogue', lignes, ...o });
const sacha = () => M.persos.find((p) => p.type === 'sacha');
// à genoux, le chef ; ses hommes décrochent : la scène qui suit ne se joue pas sous les balles
bus.on('agenou', ({ p }) => {
  if (!R.mission || !['sacha', 'liquidateur'].includes(p.type)) return;
  for (const q of M.persos) if (q.mission && q !== p && !q.mort && (q.faction === 'ennemi' || q.faction === 'cac40')) { q.faction = 'neutre'; q.retraite = true; q.ia = { mode: 'flane', t: 5, dir: 0, base: { x: q.x, y: q.y }, pause: 0 }; }
});
// où qu'il tombe, le Liquidateur reste mort : les missions suivantes le savent
bus.on('mort', ({ victime }) => { if (victime && victime.type === 'liquidateur') choix('mortliquidateur', true); });
const code = (f, jusque) => ({ type: 'code', f, jusque });

/* ======================================================================
   CHAPITRE I : Bienvenue à Tours
   ====================================================================== */
const CH1 = 'Chapitre I : Bienvenue à Tours', CH2 = 'Chapitre II : Les hommes de l\'ombre', CH3 = 'Chapitre III : La guerre des intérêts', CH4 = 'Chapitre IV : La trahison', CH5 = 'Chapitre V : La chute du marché';

export const CAMPAGNE = [
  {
    id: 'arrivee', titre: 'Bienvenue à Tours', chapitreNom: CH1, donneur: 'architecte', lieu: 'parvis', lettre: 'A',
    etapes: [
      appel('architecte', [['?', 'Gare de Tours, 23 h 15. Le TER a eu trois heures de retard. Personne n\'a été remboursé. Personne n\'a été surpris.'], ['architecte', 'T\'es descendu du train ? Bien. T\'es vivant, c\'est déjà au-dessus de la moyenne du quartier. Garage 15, impasse de l\'Article-15.'], ['mercure', 'J\'ai pas de voiture.'], ['architecte', 'T\'as deux mains et plus rien à perdre. Donc t\'as une voiture.']]),
      { type: 'voiture', texte: 'Vole une voiture : approche-toi d\'une portière et appuie sur F.' },
      { type: 'aller', cible: 'qgPorte', texte: 'Va au Garage 15, impasse de l\'Article-15. Le chemin est sur la mini-carte.', vehicule: true, rayon: 34 },
      code(() => { const a = creer({ qui: 'architecte', ou: 'qg', dx: -10, ia: { mode: 'immobile' } }); a.ang = Math.PI / 2; R.mission.archi = a; }),
      { type: 'aller', cible: 'qg', texte: 'Entre dans le garage, à pied.', aPied: true, rayon: 30 },
      dialogue([
        ['architecte', 'T\'as maigri.'],
        ['mercure', 'Trois ans de sandwichs triangle. Toi t\'as pas changé : même casquette, même clope, même gueule d\'enterrement.'],
        ['architecte', 'C\'est la même clope. Je l\'économise. C\'est la crise.'],
        ['mercure', 'Pourquoi tu m\'as fait revenir ? Tours, c\'est la ville où il pleut même à l\'intérieur.'],
        ['architecte', 'Parce que la ville est à vendre. Pas les immeubles : la ville. Les feux rouges, la flotte, les loyers, les gens. Ta mère est cotée, Mercure. Elle a perdu deux points cette semaine.'],
        ['architecte', 'Le CAC 40 a posé une tour à la Cote. La Tour Indice. Ils y testent un truc. Ils l\'appellent le Marché.'],
        ['mercure', 'Le marché. Avec des poireaux ?'],
        ['architecte', 'L\'algorithme qui décide combien vaut ta vie à 4 h du matin. En ce moment, moins qu\'un ticket de parking. Le ticket, lui, est rentable.'],
        ['mercure', 'Et on fait quoi ? Une manif ? Une pétition ? Un podcast ?'],
        ['architecte', 'On braque internet.'],
        ['mercure', '...Bientôt ?'],
        ['architecte', 'Bientôt. D\'abord il faut de l\'argent, des armes, des gens. Et que tu arrêtes de te faire remarquer.'],
        ['mercure', 'Je me fais jamais remarquer.'],
        ['architecte', 'Tu viens de voler une voiture devant douze témoins et une caméra. Ta Comète est au fond. Le Glock est sur l\'établi. Le canapé, c\'est pour dormir. Pas pour pleurer. Pleurer, c\'est le jeudi.']
      ]),
      code(() => { const a = R.mission.archi; if (a) { a.parler = () => parler(RUE.archiQg[Math.floor(H() * RUE.archiQg.length)], { sansBandes: true }); a.parlerTexte = 'parler à l\'Architecte'; a.garde = true; a.mission = false; a.invulnerable = true; a.compagnon = false; R.archiQg = a; R.mission.entites = R.mission.entites.filter((x) => x !== a); } })
    ],
    recompense: { argent: 300, arme: 'dissuasif' }, apres: () => { import('./histoire.js').then((h) => h.garageVoiture()); },
    morale: 'On ne t\'a rien donné. Tu as tout pris. Bienvenue chez toi.'
  },
  {
    id: 'dividende', meteo: 'averse', titre: 'Le dernier dividende', chapitreNom: CH1, donneur: 'architecte', lieu: 'qg', lettre: 'A', requis: ['arrivee'], resume: 'un dossier oublié aux Halles', aPied: true,
    etapes: [
      dialogue([
        ['architecte', 'Un comptable de la Cote a oublié un dossier aux Halles. Sous l\'étal du poissonnier. Il l\'a oublié exprès : il voulait quitter le navire. Le navire l\'a quitté avant.'],
        ['mercure', 'Et il est où, lui ?'],
        ['architecte', 'Dans la Loire, depuis une heure. Il flotte mieux que ses fonds de pension. Le dossier, lui, est encore là. Pour deux minutes et demie.']
      ]),
      { type: 'minuteur', duree: 210, echec: 'La Cote a récupéré le dossier. Le comptable est mort pour rien. Comme d\'habitude.' },
      { type: 'aller', cible: 'halles', texte: 'Les Halles. Vite.', rayon: 70 },
      code(() => {
        M.alerteMission = false;
        // deux costards qui fument devant l'étal ; ils ne savent pas encore que tu es là
        for (const [dx, dy] of [[-26, -4], [44, 14]]) creer({ qui: 'garde', ou: 'halles', dx, dy, precision: 0.45, ia: { mode: 'immobile', sentinelle: 62 } });
        notifier('L\'Architecte', 'Deux costards devant l\'étal. Ils fument, ils ne regardent rien. Passe derrière, ou sors le Glock : touche 2, clic pour tirer.', { duree: 6500, de: 'L\'Architecte' });
      }),
      { type: 'ramasser', ou: { lieu: 'halles', dx: 30, dy: -20 }, texte: 'Le dossier, sous l\'étal. Sans te faire voir, si possible.', nom: 'Dossier « Dépréciation »' },
      code(() => { M.alerteMission = true; }),
      { type: 'stopMinuteur' },
      { type: 'menace', niveau: 1 },
      appel('architecte', [['architecte', 'Une berline noire vient de se garer en face des Halles. Ils ne tirent pas : ils notent. Rentre, mais pas tout droit. Jamais tout droit.']]),
      { type: 'semer', texte: 'Sème le CAC 40. Les parkings et le garage sont des refuges.' },
      { type: 'aller', cible: 'qg', texte: 'Rapporte le dossier au Garage 15.', rayon: 34 },
      dialogue([
        ['architecte', 'Une liste de noms. Des gens qui doivent de l\'argent. À côté de chaque nom, une date.'],
        ['mercure', 'Une date de quoi ?'],
        ['architecte', 'De dépréciation. Ils ne les tuent pas. Ils les rendent sans valeur. Plus de logement, plus de compte, plus d\'existence. Comme un yaourt après la date. Sauf qu\'on ne jette pas les yaourts dans le Cher.'],
        ['architecte', 'Ton nom est dedans. En gras.'],
        ['mercure', 'J\'ai toujours rêvé d\'être en gras.'],
        ['architecte', 'Autre chose. Sur le parvis des Halles, il y avait un type en long manteau noir. Il n\'a rien fait. Il a regardé. Il a noté.'],
        ['mercure', 'Un fan.'],
        ['architecte', 'Le Liquidateur. Il a tué mon dentiste. Mon dentiste avait des dettes. Retiens ce nom. Lui, il a déjà retenu le tien.']
      ])
    ],
    recompense: { argent: 1200, relations: { architecte: 5 } },
    morale: 'Ils ne te tuent pas. Ils te déprécient. C\'est plus propre, et ça se voit moins.'
  },
  {
    id: 'horsbilan', meteo: 'pluie', titre: 'Opération hors bilan', chapitreNom: CH1, donneur: 'courtier', lieu: 'squat', lettre: 'C', requis: ['dividende'], resume: 'une mallette à porter, sans l\'ouvrir', aPied: true,
    etapes: [
      code(() => { R.mission.courtier = creer({ qui: 'courtier', ou: 'squat', dx: 10, ia: { mode: 'immobile' } }); }),
      dialogue([
        ['courtier', 'Mercure ! La légende. Moins grand qu\'en photo.'],
        ['mercure', 'Y a pas de photo de moi.'],
        ['courtier', 'Si. Sur un avis de recherche. Ils t\'ont pris de dos, c\'est ton meilleur profil. Moi, c\'est le Courtier. Je mets en relation des gens qui ne devraient jamais se rencontrer. En général, l\'un des deux meurt. Je prends quand même ma commission.'],
        ['courtier', 'Une mallette. Du squat à la consigne de la gare. Tu l\'ouvres pas, tu la secoues pas, tu lui parles pas.'],
        ['mercure', 'Y a quoi dedans ?'],
        ['courtier', 'Rien, officiellement. C\'est pour ça qu\'on appelle ça hors bilan. Et fais gaffe aux bosses. Le dernier qui l\'a secouée, on l\'a retrouvé en trois mallettes.']
      ]),
      { type: 'voiture', texte: 'Prends une voiture. La mallette n\'aime pas marcher.' },
      { type: 'minuteur', duree: 210, echec: 'Trop tard. La consigne a fermé. Le Courtier ne paie pas les retards, il les facture.' },
      code(() => { differer(15, () => { if (R.mission && R.mission.def.id === 'horsbilan') { fixerMenace(1); notifier('Quelqu\'un a parlé', 'Une berline noire te suit. Pas trop près. Pour l\'instant.'); } }); }),
      { type: 'livrer', vers: 'parvis', texte: 'Porte la mallette au parvis de la gare. Doucement.', fragile: 70, vehicule: true, echecFragile: 'La mallette s\'est ouverte. Des papiers partout dans l\'habitacle. Et maintenant, ils savent.' },
      { type: 'stopMinuteur' },
      code(() => { R.mission.compta = creer({ qui: 'comptable', ou: 'parvis', dx: 16, ia: { mode: 'immobile' } }); }),
      dialogue([
        ['comptable', 'Quatre secondes de retard. Je vais arrondir à zéro. Par charité.'],
        ['comptable', 'Je suis le Comptable de DBV. Je compte ce qui ne doit pas être compté.'],
        ['mercure', 'Y avait quoi, dans la mallette ?'],
        ['comptable', 'Des factures. Celles d\'un hôpital qui n\'existe plus. La Cote a vendu les urgences à une société qui appartient à la Cote, qui les a revendues à la Cote. Trois fois. Bénéfice : 40 millions. Patients : ailleurs.'],
        ['mercure', 'Ailleurs où ?'],
        ['comptable', 'Sous le pont Wilson, la plupart. Tu les as croisés. Tu les appelles les crackheads.'],
        ['comptable', 'Le Courtier aura du travail pour toi. Des contrats. Avant d\'accepter, souviens-toi : les morts coûtent cher, Mercure. En pressing, surtout.']
      ])
    ],
    recompense: { argent: 2000, relations: { courtier: 10, comptable: 10 } },
    morale: 'Ce qui n\'apparaît pas dans les comptes finit toujours quelque part. Souvent sous un pont.'
  },

  /* ======================================================================
     CHAPITRE II : Les hommes de l'ombre
     ====================================================================== */
  {
    id: 'depanneuse', titre: 'La dépanneuse', chapitreNom: CH2, donneur: 'comptable', lieu: 'parkingGare', lettre: '$', requis: ['horsbilan'], resume: 'ta Comète est à la fourrière',
    etapes: [
      code(() => { M.vehicules = M.vehicules.filter((v) => !v.mienne || v.conducteur === M.joueur); R.mission.iv = creer({ qui: 'ivanka', ou: 'parkingGare', dx: -10, faction: 'civil', ia: { mode: 'immobile' }, arme: null }); R.mission.comete = vehicule({ type: 'comete', ou: 'parkingGare', dx: 30, dy: 10, ang: -Math.PI / 2, persiste: 1 }); R.mission.comete.mienne = true; R.mission.comete.verrouille = true; }),
      dialogue([
        ['?', 'Fourrière Privée Indice. Une guérite, un néon, une femme en blouson fluo délavé qui fume sous la pluie.'],
        ['ivanka', 'Fourrière Privée Indice, bonsoir, je déteste mon travail, comment puis-je vous aider ?'],
        ['mercure', 'Ma voiture.'],
        ['ivanka', 'La noire avec la bande blanche ? Garée sur une place réservée aux actionnaires. Neuf cents euros. Plus les frais de dossier. Plus mon mépris, offert.'],
        ['mercure', 'Des places réservées aux actionnaires ?'],
        ['ivanka', 'Depuis mars. Les places handicapées ont été déplacées au bout de la rue. Plus près du cimetière, c\'est pratique.'],
        ['mercure', 'Tu bosses pour eux et tu les détestes.'],
        ['ivanka', 'Je m\'appelle Ivanka. Née à Joué-lès-Tours, élevée par une grand-mère bulgare et un chauffage en panne. La semaine dernière, j\'ai enlevé un corbillard, client dedans. Il a pas contesté. Je bosse pour qui me paie. Ce soir, c\'est eux.'],
        { qui: 'ivanka', question: 'Comment tu récupères la Comète ?', cle: 'ivanka1', options: [
          { t: 'Payer les 900 €. Proprement.', v: 'paye', effet: () => { payer(900); relation('ivanka', 8); }, suite: [['ivanka', 'Un client qui paie. Je vais l\'encadrer. Tiens, tes clés. Et mon numéro : si un jour t\'as besoin d\'une dépanneuse qui pose pas de questions.']] },
          { t: 'Sortir le Glock.', v: 'menace', effet: () => { relation('ivanka', -15); }, suite: [['ivanka', 'Range ça. Tu veux tes clés ? Les voilà. Mais tu viens de te faire une ennemie, et j\'ai une dépanneuse de quatre tonnes.']] },
          { t: '« Je te paie un café. Après, tu me rends ma caisse. »', v: 'cafe', effet: () => { relation('ivanka', 18); }, suite: [['ivanka', 'Un café. À 1 h du matin. T\'es soit un poète, soit un psychopathe.'], ['ivanka', 'Je finis mon service si tu me ramènes chez moi. Mon patron a envoyé ses gars : il sait que je pique dans la caisse. Prébendes. Et roule pas comme un connard.']] }
        ] }
      ]),
      code(() => { const c = R.mission.comete; c.verrouille = false; }),
      { type: 'voiture', texte: 'Monte dans la Comète.', modele: 'comete', si: () => true },
      code(() => { if (ETAT.choix.ivanka1 === 'cafe') { const iv = R.mission.iv; iv.faction = 'allie'; iv.arme = 'liquidite'; iv.armes.liquidite = { chargeur: 30, reserve: 999 }; iv.ia = { mode: 'compagnon' }; iv.compagnon = true; R.compagnons.ivanka = iv; R.mission.entites = R.mission.entites.filter((x) => x !== iv); fixerMenace(2); } }),
      { type: 'aller', cible: 'appartPorte', texte: 'Ramène Ivanka chez elle, aux Prébendes. Les gars de la fourrière vous collent.', vehicule: true, rayon: 34, si: () => ETAT.choix.ivanka1 === 'cafe' },
      dialogue([
        ['ivanka', 'C\'est là. Troisième étage, pas d\'ascenseur, une voisine qui crie le jeudi.'],
        ['ivanka', 'Merci, Mercure. Oui, je sais qui t\'es. Tout le monde sait. Les gens de la nuit, on se reconnaît.'],
        ['mercure', 'Et le café ?'],
        ['ivanka', 'Appelle-moi. Si tu survis à la semaine.']
      ], { si: () => ETAT.choix.ivanka1 === 'cafe' }),
      code(() => { const iv = R.compagnons.ivanka; if (iv) { if (iv.vehicule) sortir(iv); iv.ia = { mode: 'aller', cible: lieux.appartIvanka }; iv.compagnon = false; iv.garde = false; delete R.compagnons.ivanka; } if (ETAT.relations.ivanka <= 0) relation('ivanka', 5); })
    ],
    recompense: () => ({ argent: ETAT.choix.ivanka1 === 'cafe' ? 400 : 0 }),
    morale: () => ETAT.choix.ivanka1 === 'menace' ? 'Tu as eu ta voiture. Elle t\'a eu, toi : elle se souviendra.' : 'Dans cette ville, la seule chose qu\'on ne peut pas saisir, c\'est quelqu\'un qui décide de t\'aider.'
  },
  {
    id: 'mainInvisible', meteo: 'brouillard', titre: 'La main invisible', chapitreNom: CH2, donneur: 'fantome', lieu: { t: [62, 55] }, lettre: 'F', requis: ['horsbilan'], resume: 'une voix dans une cabine',
    etapes: [
      appel('fantome', [
        ['?', 'La cabine sonne. Personne ne sait que cette cabine marche encore.'],
        ['fantome', 'Ne dis pas ton nom. Tout le monde le connaît déjà.'],
        ['fantome', 'Une limousine blanche va quitter la Tour Indice. Elle transporte la main invisible du marché. Ce soir, la main a besoin d\'une voiture.'],
        ['fantome', 'Suis-la. Ne te fais pas voir. Si tu la perds, elle n\'aura jamais existé.'],
        ['mercure', 'T\'es qui ?'],
        ['fantome', 'Celle qui raccroche.']
      ]),
      { type: 'aller', cible: { t: [205, 162] }, texte: 'Rejoins l\'avenue de la Cote, devant la Tour Indice. En voiture.', vehicule: true, rayon: 60 },
      { type: 'filer', texte: 'File la limousine. Ni trop près, ni trop loin.', vehicule: { type: 'limousine', t: [228, 161], ang: Math.PI },
        points: [{ t: [200, 161] }, { t: [150, 161] }, { t: [131, 161] }, { t: [131, 140] }, { t: [131, 132] }, { t: [138, 123] }, { t: [139, 116] }, { t: [134, 108] }, { t: [130, 100] }, { t: [130, 70] }, { t: [130, 40] }, { t: [130, 20] }, { t: [130, 7] }, { t: [110, 5] }, { t: [80, 5] }, { t: [67, 4] }], vitesse: 115 },
      dialogue([
        ['?', 'La limousine s\'arrête devant l\'Entrepôt Bertin. Un homme sort une valise de disques durs. Il entre. La porte se referme toute seule.'],
        appelFantome('L\'Entrepôt Bertin. C\'est là qu\'ils gardent la mémoire du Marché. Retiens l\'adresse. Oublie ma voix.')
      ])
    ],
    recompense: { argent: 1500, relations: { fantome: 15 } },
    morale: 'La main invisible a une plaque d\'immatriculation. Elle est juste trop chère pour être lue.'
  },
  {
    id: 'liquidation', meteo: 'averse', titre: 'La liquidation judiciaire', chapitreNom: CH2, donneur: 'courtier', lieu: 'squat', lettre: 'C', requis: ['horsbilan', 'depanneuse'], resume: 'un contrat sur un banquier', aPied: true,
    etapes: [
      dialogue([
        ['courtier', 'Un contrat, un vrai. Hugues Montaigu-Sablier. PDG de la Banque du Sablier.'],
        ['courtier', 'Ce soir, il préside un gala de charité contre la précarité, place Plumereau. Huit cents euros le couvert. Au dessert, un pauvre flambé au cognac. Symboliquement. Enfin, j\'espère.'],
        ['mercure', 'Et le client ?'],
        ['courtier', 'Anonyme. Paiement d\'avance. Les meilleurs clients, ce sont ceux qui n\'existent pas.']
      ]),
      { type: 'aller', cible: 'plumereau', texte: 'Place Plumereau. Le gala.', rayon: 120 },
      { type: 'eliminer', texte: 'Liquide Montaigu-Sablier. Il a trois gardes et une voiture de sport.', fuiteMax: 1300,
        cibles: [{ qui: 'civil', nom: 'Montaigu-Sablier', look: 'president', pv: 90, ou: 'plumereau', dx: 20, genou: 0.6, ia: { mode: 'cible', vue: 90, cri: 'cible' } }],
        gardes: [{ qui: 'garde', ou: 'plumereau', dx: 0, dy: -20 }, { qui: 'garde', ou: 'plumereau', dx: 40, dy: 10 }, { qui: 'gardeLourd', ou: 'plumereau', dx: -20, dy: 25 }],
        vehicules: [{ type: 'goldenboy', ou: 'plumereau', dx: 80, dy: -60, pour: 0, ang: 0 }] },
      code(() => {}, (m) => {
        // s'il est à terre, en vie, et que Mercure est à côté : il supplie
        return true;
      })
    ],
    recompense: () => ({ argent: ETAT.choix.sablier === 'paye' ? 20000 : 6000, relations: { courtier: ETAT.choix.sablier === 'paye' ? -15 : 10 } }),
    apres: () => { if (ETAT.choix.sablier !== 'paye') { ETAT.conscience.cibles++; choix('sablier', 'tue'); } differer(3, () => notifier('Le Courtier', 'Le commanditaire a disparu. Son numéro n\'existe plus. Le virement, lui, est arrivé. Je déteste quand l\'argent arrive sans personne derrière.', { de: 'Le Courtier', duree: 9000 })); },
    morale: () => ETAT.choix.sablier === 'paye' ? 'Il a racheté sa vie. Il rachètera la tienne aussi, un jour, pour la revendre.' : 'Un banquier de moins. La banque, elle, a ouvert le lendemain à 9 h.'
  },
  {
    id: 'assemblee', meteo: 'orage', titre: 'L\'assemblée générale', chapitreNom: CH2, donneur: 'architecte', lieu: 'qg', lettre: 'A', requis: ['mainInvisible', 'liquidation'], resume: 'infiltrer une réunion du CAC 40', aPied: true,
    proteger: ['architecte'],
    etapes: [
      dialogue([
        ['architecte', 'Ce soir, le CAC 40 local tient son assemblée générale au Siège Hors-Normes. Pas d\'actionnaires invités. Pas de procès-verbal.'],
        ['architecte', 'On pose trois micros. Je viens avec toi : la porte ne s\'ouvre pas avec un pied-de-biche, elle s\'ouvre avec une conversation.'],
        ['mercure', 'Tu parles aux portes ?'],
        ['architecte', 'Je parle à tout ce qui a un processeur. C\'est plus reposant que les gens. Et ça ment moins.']
      ]),
      { type: 'compagnon', qui: 'architecte' },
      { type: 'aller', cible: { t: [145, 164] }, texte: 'Le Siège Hors-Normes, à la Cote. Gare-toi devant.', rayon: 40 },
      { type: 'pirater', ou: { t: [145, 165] }, duree: 9, texte: 'L\'Architecte force la porte. Couvre-le.' },
      { type: 'infiltrer', texte: 'Pose les trois micros sans te faire voir. E pour poser. Maj fait du bruit.', action: 'poser le micro', actionFaite: 'Micro posé',
        gardes: [{ qui: 'garde', t: [141, 169], regarde: { t: [146, 169] }, vue: 90 }, { qui: 'garde', t: [150, 175], ronde: [{ t: [150, 175] }, { t: [142, 175] }], vue: 85 }, { qui: 'gardeLourd', t: [148, 170], regarde: { t: [141, 177] }, vue: 80 }],
        points: [{ t: [140, 172] }, { t: [151, 168] }, { t: [146, 178] }], menaceSiRepere: 3, cleRepere: 'assembleeRepere' },
      dialogue([
        ['?', 'Dans l\'oreillette, la salle du conseil. Des voix d\'hommes qui n\'ont jamais attendu un bus.'],
        ['president', 'Messieurs. Le Marché a rendu son avis : Tours est sous-performante.'],
        ['voix', 'Recommandations ?'],
        ['president', 'Les pauvres coûtent trop cher à entretenir. Le Marché recommande de les déprécier. Progressivement. Personne ne remarque une dépréciation progressive.'],
        ['voix', 'Et DBV ?'],
        ['president', 'Une anomalie statistique. Le Liquidateur s\'en charge. Il a un excellent taux de clôture.'],
        ['president', 'Reste le code source. Quelqu\'un a écrit le Marché, il y a longtemps. Il vit dans cette ville. Le jour où on le retrouve, on n\'aura plus besoin de personne. Pas même de nous.'],
        ['?', 'L\'Architecte ne bouge plus. Sa cigarette s\'est éteinte.'],
        ['mercure', 'C\'est qui, le type qui a écrit le code ?'],
        ['architecte', 'On s\'en va.'],
        ['mercure', 'Archi.'],
        ['architecte', 'On s\'en va, j\'ai dit.']
      ]),
      { type: 'aller', cible: 'qgPorte', texte: 'Ramène l\'Architecte au Garage 15.', rayon: 40 },
      { type: 'compagnon', qui: 'architecte', part: true, vers: 'qg' }
    ],
    recompense: () => ({ argent: ETAT.choix.assembleeRepere ? 2500 : 5000, relations: { architecte: ETAT.choix.assembleeRepere ? -5 : 8 } }),
    morale: 'Ils ne décident de rien. Ils obéissent à une machine qu\'ils ne comprennent pas. Et ça leur va très bien.'
  },

  /* ======================================================================
     CHAPITRE III : La guerre des intérêts
     ====================================================================== */
  {
    id: 'tooBig', meteo: 'averse', titre: 'Too Big to Fail', chapitreNom: CH3, donneur: 'comptable', lieu: 'parvis', lettre: '$', requis: ['assemblee'], resume: 'une flotte noire arrive',
    etapes: [
      appel('comptable', [
        ['comptable', 'Les micros ont été retrouvés. Mauvaise nouvelle : ils savent que c\'est toi. Bonne nouvelle : ils vont t\'envoyer beaucoup de voitures. Tu aimes les voitures.'],
        ['mercure', 'Combien ?'],
        ['comptable', 'Assez pour que la question n\'ait plus de sens. Tiens une minute. Après, disparais.']
      ]),
      code(() => { const v = vehicule({ type: 'opa', ou: 'gare', dx: -300, dy: -40, ang: 0 }); const l = creer({ qui: 'liquidateur', x: v.x, y: v.y }); entrer(l, v); v.alerte = true; v.ia = { mode: 'poursuite', role: 'percuter', hargne: 1.05 }; R.mission.liqV = v; notifier('Le Liquidateur', 'Il conduit lui-même, ce soir. C\'est mauvais signe.'); }),
      { type: 'survivre', duree: 70, menace: 4, texte: 'Tiens bon. La flotte noire du CAC 40 est sur toi.' },
      code(() => { const v = R.mission.liqV; if (v) { v.ia = { mode: 'fuite' }; v.alerte = false; } }),
      { type: 'semer', texte: 'Maintenant, disparais. Refuges, ruelles, parkings.' }
    ],
    recompense: { argent: 3000 },
    morale: 'Trop gros pour tomber. Assez gros pour écraser tout ce qu\'il y a en dessous.'
  },
  {
    id: 'deuxCerveaux', meteo: 'orage', titre: 'Les deux cerveaux', chapitreNom: CH3, donneur: 'architecte', lieu: 'qg', lettre: 'A', requis: ['tooBig'], resume: 'la mémoire du Marché, à l\'Entrepôt Bertin', aPied: true,
    proteger: ['architecte'],
    etapes: [
      dialogue([
        ['architecte', 'L\'Entrepôt Bertin. Les disques du Marché. Si on copie sa mémoire, on sait ce qu\'il va faire avant lui.'],
        ['mercure', 'Et pour l\'assemblée générale ? Le code source, le type qui l\'a écrit ?'],
        ['architecte', 'Plus tard.'],
        ['mercure', 'Tu dis toujours plus tard.'],
        ['architecte', 'Parce que plus tard, c\'est le seul endroit où on est encore vivants. Conduis.']
      ]),
      { type: 'compagnon', qui: 'architecte' },
      { type: 'aller', cible: 'entrepot', texte: 'L\'Entrepôt Bertin, sur la rive nord.', rayon: 40 },
      { type: 'pirater', ou: { lieu: 'entrepot', dy: 0 }, duree: 40, texte: 'L\'Architecte copie la mémoire du Marché. Tiens la porte.',
        vagues: [[{ qui: 'garde', ou: 'entrepot', dx: -200, dy: 40 }, { qui: 'garde', ou: 'entrepot', dx: 200, dy: 40 }], [{ qui: 'gardeLourd', ou: 'entrepot', dx: -180, dy: 60 }, { qui: 'garde', ou: 'entrepot', dx: 150, dy: 50 }, { qui: 'garde', ou: 'entrepot', dx: 0, dy: 90 }], [{ qui: 'garde', ou: 'entrepot', dx: -120, dy: 70 }, { qui: 'garde', ou: 'entrepot', dx: 120, dy: 70 }, { qui: 'gardeLourd', ou: 'entrepot', dx: 0, dy: 110 }]] },
      code(() => { const a = R.compagnons.architecte; const l = creer({ qui: 'liquidateur', ou: 'entrepot', dx: 120, dy: 50, invulnerable: true }); R.mission.liq = l; l.ia = { mode: 'immobile', regarde: a ? { x: a.x, y: a.y } : null }; if (a) { if (a.vehicule) sortir(a); a.aTerre = true; a.invulnerable = true; a.pv = Math.max(1, a.pv * 0.3); } for (const p of M.persos) if (p.mission && p !== l && (p.faction === 'ennemi' || p.faction === 'cac40') && !p.mort) { p.faction = 'neutre'; p.retraite = true; p.ia = { mode: 'flane', t: 5, dir: 0, base: { x: p.x, y: p.y }, pause: 0 }; } }),
      dialogue([['liquidateur', 'Bonsoir, messieurs. Je ne tue pas les gens. Je solde des positions. Ne le prenez pas personnellement : personne ne le prend personnellement, au bout du compte.'], ['?', 'Une détonation. L\'Architecte tombe.'], ['liquidateur', 'Celle-ci est soldée. On se reverra, Mercure. Quand tu vaudras plus cher.']], { sansBandes: false }),
      code(() => { const l = R.mission.liq; if (l) { l.ia = { mode: 'aller', cible: { x: l.x + 400, y: l.y } }; l.invisible = false; differer(2.5, () => { if (l) l.invisible = true; }); } }),
      { type: 'reveiller', qui: 'architecte', duree: 35, texte: 'L\'Architecte saigne. Relève-le (E).', echec: 'L\'Architecte est mort sur le quai, la clé USB dans la main.' },
      { type: 'aller', cible: 'clinique', texte: 'Emmène-le à la Clinique du Rebond. Vite, et pas de bosses.', vehicule: true, rayon: 40 },
      dialogue([
        ['architecte', 'La clé. Dans ma poche. Tout est dessus.'],
        ['mercure', 'Ils savaient qu\'on venait. Quelqu\'un nous a vendus.'],
        ['architecte', 'Quelqu\'un qui connaissait l\'entrepôt, l\'heure, et ma manie de passer par le quai. Quelqu\'un de chez nous.'],
        ['architecte', 'Mercure. Le code source du Marché. C\'est moi. Je l\'ai écrit il y a quinze ans, pour une banque. Il devait gagner. Pas gouverner.'],
        ['mercure', 'Tu me le dis maintenant ? Avec une balle dans le ventre ?'],
        ['architecte', 'C\'est le seul moment où on dit la vérité. Les autres moments, on négocie.']
      ]),
      { type: 'compagnon', qui: 'architecte', part: true, vers: 'clinique' }
    ],
    recompense: { argent: 4000, relations: { architecte: 12 } },
    apres: () => choix('verite', true),
    morale: 'Ceux qui ont construit la machine sont les seuls à savoir l\'arrêter. Et les premiers qu\'elle veut effacer.'
  },
  {
    id: 'contreMarche', meteo: 'averse', titre: 'Mercure contre le marché', chapitreNom: CH3, donneur: 'comptable', lieu: 'parvis', lettre: '$', requis: ['deuxCerveaux'], resume: 'une OPA sur ta tête',
    etapes: [
      dialogue([
        ['radio', 'Flash info. La Cote annonce une offre publique d\'achat hostile sur un certain Mercure. Prime : 250 000 euros. Le titre Mercure perd 40 % à l\'ouverture.'],
        ['radio', 'Les analystes recommandent de vendre. Ou de tirer. Les deux sont déductibles.'],
        ['comptable', 'Tu es coté, Mercure. Félicitations. Maintenant, tout Tours veut ta part.']
      ], { sansBandes: true }),
      { type: 'survivre', duree: 90, menace: 5, texte: 'Effondrement du marché : survis à l\'OPA. 90 secondes.' },
      { type: 'semer', texte: 'L\'offre expire. Disparais avant qu\'ils la renouvellent.' }
    ],
    recompense: { argent: 6000 },
    apres: () => notifier('Radio Dividende', 'L\'offre sur Mercure est retirée faute de preneur. Le marché déteste les actifs invendus.', { de: 'Radio Dividende', duree: 8000 }),
    morale: 'Quand ils ne peuvent pas t\'acheter, ils te mettent un prix. C\'est leur façon de dire qu\'ils ont peur.'
  },
  {
    id: 'conseil', titre: 'Le conseil d\'administration', chapitreNom: CH3, donneur: 'architecte', lieu: 'clinique', lettre: 'A', requis: ['contreMarche'], resume: 'aller voir le Président en personne', aPied: true,
    etapes: [
      dialogue([
        ['architecte', 'Le conseil se réunit au Siège, ce soir. Le Président sera là. En vrai, cette fois.'],
        ['mercure', 'Et tu viens pas ?'],
        ['architecte', 'J\'ai un trou dans le ventre et une perfusion qui coûte 40 euros de l\'heure. Va. Et ne crois rien de ce qu\'il dit. Surtout s\'il dit la vérité.']
      ]),
      { type: 'aller', cible: { t: [145, 164] }, texte: 'Le Siège Hors-Normes. Cette fois, par la grande porte.', rayon: 40 },
      { type: 'vagues', texte: 'Le service de sécurité du conseil. Ils ne négocient pas.', vagues: [
        [{ qui: 'garde', t: [141, 170] }, { qui: 'garde', t: [150, 170] }, { qui: 'gardeLourd', t: [146, 176] }],
        [{ qui: 'garde', t: [141, 176] }, { qui: 'garde', t: [151, 176] }, { qui: 'agent', t: [146, 162] }, { qui: 'agent', t: [140, 162] }],
        [{ qui: 'gardeLourd', t: [142, 172] }, { qui: 'gardeLourd', t: [150, 172] }]
      ] },
      code(() => { R.mission.pres = creer({ qui: 'president', t: [146, 175], invulnerable: true, ia: { mode: 'immobile' }, arme: null }); }),
      { type: 'aller', cible: { t: [146, 173] }, texte: 'La salle du conseil. Il t\'attend.', aPied: true, rayon: 20 },
      dialogue([
        ['president', 'Mercure. Asseyez-vous. Ou restez debout, c\'est votre conseil d\'administration aussi, d\'une certaine façon.'],
        ['mercure', 'C\'est toi qui décides. Tout ça. La pluie, les loyers, les listes.'],
        ['president', 'Moi ? Je ne décide de rien. Je lis un tableau. Le Marché décide. Je suis payé pour avoir l\'air de décider. Douze millions par an pour hocher la tête. C\'est un métier. C\'est même une vocation.'],
        ['president', 'Et le Marché, mon cher, c\'est votre ami qui l\'a écrit. L\'homme à la casquette. Il ne vous l\'a pas dit ? Si, sans doute. Avec une balle dans le ventre, on devient bavard.'],
        ['president', 'Il ne veut pas détruire le Marché. Il veut le récupérer. Vous êtes son bras. Moi, je suis le sien. Nous sommes collègues, Mercure.'],
        { qui: 'mercure', question: 'Qui tu crois ?', cle: 'confiance', options: [
          { t: 'L\'Architecte. Il a saigné pour ça.', v: 'architecte', effet: () => relation('architecte', 10), suite: [['mercure', 'Lui, au moins, il saigne. Toi, t\'as jamais saigné que des gens.'], ['president', 'Charmant. Partez. La prochaine fois, ce sera la Tour. Et la Tour, on n\'en sort pas.']] },
          { t: 'Personne. Ni toi, ni lui.', v: 'personne', effet: () => relation('architecte', -10), suite: [['mercure', 'Vous êtes deux à vouloir la machine. Moi je veux juste qu\'elle s\'arrête.'], ['president', 'Voilà une position d\'un romantisme... coûteux.']] }
        ] },
        ['?', 'Un panneau s\'ouvre dans le mur. Le Président disparaît avec ses dossiers. Les sirènes commencent.']
      ]),
      code(() => { const p = R.mission.pres; if (p) p.invisible = true; }),
      { type: 'menace', niveau: 3 },
      { type: 'semer' }
    ],
    recompense: { argent: 7000 },
    morale: 'Le pouvoir, c\'est d\'avoir toujours quelqu\'un au-dessus de qui se cacher. Même une machine.'
  },

  /* ======================================================================
     CHAPITRE IV : La trahison
     ====================================================================== */
  {
    id: 'trahison', meteo: 'bruine', titre: 'Le prix de la trahison', chapitreNom: CH4, donneur: 'architecte', lieu: 'qg', lettre: 'A', requis: ['conseil'], resume: 'qui nous a vendus ?', aPied: true,
    etapes: [
      dialogue([
        ['architecte', 'J\'ai fouillé la clé. Le traître a un nom : Sacha. Il était avec nous au début. Il conduisait.'],
        ['mercure', 'Sacha. Il m\'a appris à faire un démarrage à la pince.'],
        ['architecte', 'Maintenant il conduit le Président. Personne ne sait où il dort. Sauf peut-être la Duchesse, rue de la Fuye. Elle sait tout de tous les chauffeurs de la Cote.']
      ]),
      code(() => { M.persos = M.persos.filter((p) => p.nomme !== 'duchesse'); R.mission.duch = creer({ qui: 'civil', nom: 'La Duchesse', look: 'ivanka', t: [223, 88], ia: { mode: 'immobile' } }); R.mission.duch.nomme = 'duchesse'; R.mission.duch.look = { ...R.mission.duch.look, corps: '#0d0e10', cheveux: '#5c5850', accent: '#3dff6b', talons: 1 }; }),
      { type: 'aller', cible: { t: [223, 88] }, texte: 'Rue de la Fuye. Trouve la Duchesse.', aPied: true, rayon: 22 },
      dialogue([
        ['duchesse', 'Mercure. Le seul homme de la ville qui me regarde dans les yeux. Et encore, c\'est parce qu\'il cherche quelqu\'un d\'autre.'],
        ['mercure', 'Sacha. Chauffeur du Président.'],
        ['duchesse', 'Le gentil Sacha. Il vient le mardi. Il ne touche à personne. Il parle. De toi, souvent. Il dit qu\'il t\'a appris à voler des voitures et que tu lui as appris à avoir honte.'],
        ['duchesse', 'Cité Rabelais. Il a racheté l\'appartement de sa mère, en bas de la tour, avec l\'argent de la Cote. Il paie toujours ses dettes, Sacha. Toutes.'],
        { qui: 'duchesse', question: 'Elle attend quelque chose.', cle: 'duchesse', options: [
          { t: 'Lui donner 500 €.', v: 'paye', effet: () => payer(500), suite: [['duchesse', 'Merci. Pas pour l\'argent. Pour ne pas avoir fait semblant que c\'était gratuit.']] },
          { t: '« Je te revaudrai ça. »', v: 'dette', suite: [['duchesse', 'Tout le monde me revaudra ça. J\'ai une liste plus longue que celle de la Cote.']] }
        ] }
      ]),
      { type: 'aller', cible: 'cite', texte: 'Cité Rabelais, de l\'autre côté du Cher.', rayon: 80 },
      { type: 'eliminer', texte: 'Sacha et ses gardes. Il faut le prendre vivant, ou pas.', fuiteMax: 1400,
        cibles: [{ qui: 'sacha', ou: 'cite', dy: 4, jamaisFuir: true, pv: 160, genou: 0.2, finGenou: true }],
        gardes: [{ qui: 'garde', ou: 'cite', dx: -30, dy: -10 }, { qui: 'garde', ou: 'cite', dx: 30, dy: -10 }, { qui: 'gardeLourd', ou: 'cite', dx: 0, dy: -30 }, { qui: 'garde', ou: 'cite', dx: 50, dy: 20 }] },
      dialogue(() => (sacha() && !sacha().mort ? [
        ['?', 'Sacha est à terre, adossé au pied de la tour où il a grandi.'],
        ['sacha', 'Vas-y. T\'es venu pour ça.'],
        ['mercure', 'Pourquoi ?'],
        ['sacha', 'Ma mère avait 400 euros de retraite et un dossier de dépréciation. La Cote m\'a proposé de racheter son nom. J\'ai vendu le vôtre à la place.'],
        ['sacha', 'Je regrette rien. Je regrette juste que ce soit toi qui viennes.'],
        { qui: 'mercure', question: 'Le canon est sur sa tempe. La pluie coule dessus.', cle: 'sacha', options: [
          { t: 'Tirer.', v: 'tue', effet: () => { ETAT.conscience.cibles++; relation('architecte', 3); const p = sacha(); if (p) { p.genou = 0; p.invulnerable = false; tuer(p, M.joueur, 'balle'); } }, suite: [['?', 'Un coup. Les fenêtres de la tour s\'allument une par une. Personne ne descend.']] },
          { t: 'Baisser l\'arme.', v: 'epargne', effet: () => { ETAT.conscience.epargnes++; relation('ivanka', 6); const p = sacha(); if (p) { p.genou = 0; p.agenou = false; p.invulnerable = false; p.faction = 'neutre'; p.epargne = true; p.ia = { mode: 'fuit', t: 30, danger: { x: M.joueur.x, y: M.joueur.y } }; } }, suite: [['mercure', 'Va voir ta mère. Et la prochaine fois que la Cote te propose un marché, souviens-toi de ce soir.'], ['sacha', 'Je te dois une porte, Mercure. La porte de service de la Tour Indice. Le jour où tu y vas, je l\'ouvre.']] }
        ] }
      ] : (choix('sacha', 'tue'), ETAT.conscience.cibles++, [['?', 'Sacha est mort au pied de la tour où il a grandi. Il n\'a rien eu le temps de dire. Personne n\'a jamais le temps, ici.']])))
    ],
    recompense: { argent: 3500 },
    morale: () => ETAT.choix.sacha === 'tue' ? 'Une dette de payée. Une mère de plus qui attend quelqu\'un qui ne rentrera pas.' : 'Tu l\'as laissé vivre avec ça. C\'est parfois la pire des peines. Parfois la seule qui change quelqu\'un.'
  },
  {
    id: 'liquidateur', meteo: 'pluie', titre: 'Le Liquidateur', chapitreNom: CH4, donneur: 'liquidateur', lieu: 'parkingHalles', lettre: 'L', requis: ['trahison'], resume: 'il te donne rendez-vous', aPied: true,
    etapes: [
      appel('liquidateur', [
        ['liquidateur', 'Parking des Halles. Niveau zéro. Viens seul. Je déteste les témoins, ça fait des dossiers.'],
        ['mercure', 'Et si je viens pas ?'],
        ['liquidateur', 'Alors je viendrai chez toi. Et chez la fille de la fourrière. Je fais des déplacements.']
      ]),
      { type: 'aller', cible: 'parkingHalles', texte: 'Le parking des Halles. Seul.', rayon: 50 },
      code(() => { for (const p of Object.values(R.compagnons)) if (p) { p.ia.attendre = true; } R.mission.boss = creer({ qui: 'liquidateur', ou: 'parkingHalles', dx: 60, jamaisFuir: true, genou: 0.15 }); R.mission.boss.jamaisFuir = true; }),
      dialogue([['liquidateur', 'Tu vaux plus cher qu\'au début, Mercure. Je suis content pour toi. Ça va me faire une belle ligne dans le bilan.']], { sansBandes: true }),
      code(() => {}, (m) => { const b = m.boss; return !b || b.agenou || b.mort; }),
      dialogue(() => (R.mission.boss && R.mission.boss.mort ? (choix('liquidateur', 'tue'), ETAT.conscience.cibles++, [['?', 'Le Liquidateur est mort dans l\'huile de vidange, sans un mot. Pour une fois, il n\'a rien eu à solder.']]) : [
        ['liquidateur', 'Fin de position. Bien joué.'],
        ['liquidateur', 'Tu sais combien je touchais ? Le salaire d\'un cadre moyen, plus les frais, plus une mutuelle qui ne rembourse pas les balles. Personne ne devient tueur pour l\'argent, Mercure. On le devient parce qu\'on est bon à ça, et que le reste du monde paie encore plus mal.'],
        { qui: 'mercure', question: 'Le Liquidateur, à genoux dans l\'huile de vidange.', cle: 'liquidateur', options: [
          { t: 'Finir le travail.', v: 'tue', effet: () => { ETAT.conscience.cibles++; }, suite: [['liquidateur', 'Position soldée.'], ['?', 'Il ne ferme pas les yeux. Il fait ses comptes jusqu\'au bout.']] },
          { t: 'Le laisser partir.', v: 'epargne', effet: () => { ETAT.conscience.epargnes++; }, suite: [['liquidateur', 'Mauvais placement, Mercure. Mais je n\'oublie jamais un créancier.']] }
        ] }
      ])),
      code(() => { const b = R.mission.boss; if (!b) return; b.genou = 0; if (ETAT.choix.liquidateur === 'tue') { b.invulnerable = false; tuer(b, M.joueur, 'balle'); } else { b.agenou = false; b.invulnerable = true; b.faction = 'neutre'; b.retraite = true; b.ia = { mode: 'flane', t: 5, dir: 0, base: { x: b.x, y: b.y }, pause: 0 }; } for (const p of Object.values(R.compagnons)) if (p) p.ia.attendre = false; })
    ],
    recompense: { argent: 5000 },
    morale: () => ETAT.choix.liquidateur === 'tue' ? 'Le meilleur tueur de la ville est mort dans un parking. Ils en recruteront un autre. Moins cher.' : 'Tu as épargné l\'homme qui solde les vies. Il le sait. Eux aussi.'
  },
  {
    id: 'personne', meteo: 'orage', titre: 'Personne ne quitte le marché', chapitreNom: CH4, donneur: 'fantome', lieu: 'qg', lettre: 'F', requis: ['liquidateur'], resume: 'l\'Architecte a disparu', aPied: true,
    etapes: [
      dialogue(() => {
        const l = [['?', 'Le garage est vide. La perfusion de l\'Architecte pend, arrachée. Sa casquette est par terre.'], ['fantome', 'Ils ont pris l\'Architecte. Entrepôt Bertin. Ils vont lui faire réécrire le Marché, et après, la Loire.']];
        if (ETAT.relations.ivanka >= 30) l.push(['?', 'Le téléphone vibre. Ivanka.'], ['ivanka', 'Mercure. Y a deux voitures noires en bas de chez moi. Ils montent. Ils montent, putain.']);
        return l;
      }),
      dialogue([{ qui: 'mercure', question: 'Deux endroits, une seule nuit. Tu n\'arriveras pas à temps aux deux.', cle: 'sauve', options: [
        { t: 'L\'Architecte, à l\'Entrepôt Bertin.', v: 'architecte' },
        { t: 'Ivanka, aux Prébendes.', v: 'ivanka' }
      ] }], { si: () => ETAT.relations.ivanka >= 30 }),
      code(() => { if (ETAT.relations.ivanka < 30) choix('sauve', 'architecte'); fixerMenace(3, { min: 3 }); }),
      { type: 'minuteur', duree: 150, echec: 'Trop tard. Ils ont fini leur travail.' },
      { type: 'aller', cible: 'entrepot', texte: 'L\'Entrepôt Bertin. Fonce. La ville entière te cherche.', rayon: 60, si: () => ETAT.choix.sauve === 'architecte' },
      { type: 'aller', cible: 'appartPorte', texte: 'Chez Ivanka, aux Prébendes. Fonce.', rayon: 50, si: () => ETAT.choix.sauve === 'ivanka' },
      { type: 'stopMinuteur' },
      { type: 'vagues', texte: 'Ils sont encore là. Fais-les payer.', si: () => ETAT.choix.sauve === 'architecte', vagues: [[{ qui: 'garde', ou: 'entrepot', dx: -40, dy: 30 }, { qui: 'garde', ou: 'entrepot', dx: 40, dy: 30 }, { qui: 'gardeLourd', ou: 'entrepot', dx: 0, dy: 50 }], [{ qui: 'agent', ou: 'entrepot', dx: -90, dy: 50 }, { qui: 'agent', ou: 'entrepot', dx: 90, dy: 50 }]] },
      { type: 'vagues', texte: 'Ils sont dans l\'escalier. Fais-les payer.', si: () => ETAT.choix.sauve === 'ivanka', vagues: [[{ qui: 'garde', ou: 'appartPorte', dx: -30, dy: -20 }, { qui: 'garde', ou: 'appartPorte', dx: 30, dy: 20 }, { qui: 'gardeLourd', ou: 'appartPorte', dx: -10, dy: 40 }], [{ qui: 'agent', ou: 'appartPorte', dx: -60, dy: 0 }, { qui: 'agent', ou: 'appartPorte', dx: 60, dy: 0 }]] },
      code(() => { MENACE.min = 0; if (ETAT.choix.sauve === 'architecte') { if (ETAT.relations.ivanka >= 30) { choix('mortivanka', true); if (ETAT.logement === 'prebendes') { ETAT.logement = 'garage'; ETAT.loyer = 0; notifier('Rue des Prébendes', 'Le bail est à son nom. Le propriétaire a changé la serrure le lendemain. Il a gardé la caution.'); } } relation('architecte', 15); } else { choix('mortarchitecte', true); relation('ivanka', 25); } }),
      dialogue(() => ETAT.choix.sauve === 'ivanka'
        ? [['ivanka', 'T\'es venu. T\'es venu, toi.'], ['mercure', 'L\'Architecte...'], ['?', 'Le téléphone sonne. Le Fantôme. Elle ne dit qu\'un mot : « Loire. » Puis elle raccroche.'], ['ivanka', 'C\'est pas toi qui l\'as tué, Mercure. C\'est eux. Répète-le jusqu\'à ce que tu y croies.']]
        : ETAT.relations.ivanka >= 30
          ? [['architecte', 'Tu es venu pour moi.'], ['mercure', 'Ivanka...'], ['?', 'Plus tard, aux Prébendes, la porte est ouverte. Une tasse de café froid sur la table. Et c\'est tout.'], ['architecte', 'Ils prennent ce qu\'on aime pour qu\'on devienne comme eux. Ne leur donne pas ça aussi.']]
          : [['architecte', 'Tu es venu.'], ['mercure', 'T\'avais encore des choses à me dire. Je voulais pas que tu les emportes.']])
    ],
    recompense: { argent: 4000 },
    morale: 'Choisir qui sauver, c\'est choisir qui perdre. Le Marché fait ça toute la journée, sans trembler. Toi, tu as tremblé.'
  },
  {
    id: 'ennemi', titre: 'L\'ennemi de mon ennemi', chapitreNom: CH4, donneur: 'fantome', lieu: 'terrainVague', lettre: 'F', requis: ['personne'], resume: 'une alliance contre nature', aPied: true,
    etapes: [
      dialogue(() => ETAT.choix.liquidateur === 'epargne'
        ? [['?', 'Un terrain vague sous le périphérique. Un homme en long manteau t\'attend, appuyé sur une OPA noire.'], ['liquidateur', 'Ils m\'ont remplacé. Par des drones. Un abonnement mensuel, sans charges sociales, sans arrêt maladie. Vingt ans de maison. Ils m\'ont offert un pot de départ. Le pot était empoisonné. Je l\'ai rendu au DRH.'], ['liquidateur', 'Le convoi du Président passe cette nuit. Dans la limousine, la clé du Marché. Je veux ma revanche. Toi, tu veux la clé.'], { qui: 'mercure', question: 'Le Liquidateur tend la main.', cle: 'pacte', options: [{ t: 'Lui donner ta parole.', v: 'parole', suite: [['liquidateur', 'Une parole. Ça fait longtemps qu\'on ne m\'en avait pas donné une. D\'habitude, on me donne des noms.']] }, { t: '« Je te dois rien. On verra après. »', v: 'rien', suite: [['liquidateur', 'Honnête. C\'est presque pire.']] }] }]
        : [['?', 'Un terrain vague sous le périphérique. Le Courtier t\'attend, trempé, sans parapluie, sans sourire.'], ['courtier', 'Ils ont gelé mes comptes. Moi. Le Courtier. Je suis devenu un risque.'], ['courtier', 'Le convoi du Président passe cette nuit. Dans la limousine, la clé du Marché. Je sais quand, je sais où. Tu sais tirer.'], { qui: 'mercure', question: 'Le Courtier veut une part.', cle: 'pacte', options: [{ t: 'Le payer d\'avance : 5 000 €.', v: 'parole', effet: () => { payer(5000); relation('courtier', 25); }, suite: [['courtier', 'Un client qui paie d\'avance. Je vais pleurer.']] }, { t: 'Le menacer.', v: 'rien', effet: () => relation('courtier', -25), suite: [['courtier', 'D\'accord. D\'accord. On est associés. Façon de parler.']] }] }]),
      code(() => { const qui = ETAT.choix.liquidateur === 'epargne' ? 'liquidateur' : 'courtier'; const p = creer({ qui, ou: 'terrainVague', dx: 20, faction: 'allie', arme: qui === 'liquidateur' ? 'pompe' : 'dissuasif', compagnon: true, pv: qui === 'liquidateur' ? 400 : 120 }); p.ia = { mode: 'compagnon' }; R.compagnons.allie = p; R.mission.entites = R.mission.entites.filter((x) => x !== p); }),
      { type: 'minuteur', duree: 150, echec: 'Le convoi est reparti. La clé du Marché avec. Le Président n\'a même pas levé les yeux de son téléphone.' },
      { type: 'aller', cible: { t: [131, 150] }, texte: 'Avenue de Grammont. Le convoi est arrêté au feu, il ne le restera pas.', rayon: 60 },
      { type: 'eliminer', texte: 'Le convoi : le chauffeur et les deux gardes d\'escorte. La limousine est blindée, pas eux.', fuiteMax: 1500,
        cibles: [{ qui: 'garde', nom: 'Chauffeur du Président', t: [133, 175] }, { qui: 'gardeLourd', t: [129, 181] }, { qui: 'gardeLourd', t: [129, 169] }],
        gardes: [{ qui: 'agent', t: [126, 180] }, { qui: 'agent', t: [136, 180] }],
        vehicules: [{ type: 'limousine', t: [131, 175], ang: Math.PI / 2, invulnerable: true }, { type: 'opa', t: [131, 169], ang: Math.PI / 2 }, { type: 'opa', t: [131, 181], ang: Math.PI / 2 }] },
      { type: 'stopMinuteur' },
      { type: 'ramasser', ou: { t: [133, 174] }, texte: 'La clé du Marché, dans la boîte à gants de la limousine.', nom: 'Clé du Marché', detail: 'Une clé USB en or. Évidemment.' },
      code(() => {
        const allie = R.compagnons.allie;
        const trahit = ETAT.choix.pacte !== 'parole' || (allie && allie.type === 'courtier' && ETAT.relations.courtier < 40);
        if (!allie || !trahit) return;
        choix('trahi', true); choix('traitre', allie.type);
        allie.faction = 'ennemi'; allie.compagnon = false; allie.ia = { mode: 'combat', t: 0 }; delete R.compagnons.allie; R.mission.entites.push(allie); R.mission.traitre = allie;
        if (allie.type === 'liquidateur') { allie.pv = allie.pvMax = 500; allie.boss = true; allie.jamaisFuir = true; }
      }),
      dialogue(() => ETAT.choix.trahi ? (R.mission.traitre && R.mission.traitre.type === 'liquidateur' ? [['liquidateur', 'Tu ne m\'as rien promis. Moi non plus. Donne-moi la clé, Mercure. Je la revends à la Tour et je prends ma retraite.']] : [['courtier', 'Désolé, associé. La Tour paie mieux que toi. Elle paie toujours mieux. C\'est pour ça qu\'elle gagne.']]) : [['?', 'Ton allié te regarde, la clé dans ta main. Il ne bouge pas. Il tient parole.']]),
      { type: 'eliminer', texte: 'Il t\'a trahi. Règle ça.', si: () => !!ETAT.choix.trahi, cibles: [], ciblesMission: (mm) => (mm.traitre ? [mm.traitre] : []), fuiteMax: 2000 },
      code(() => {}, (m) => !m.traitre || m.traitre.mort),
      code(() => { const a = R.compagnons.allie; if (a) { a.ia = { mode: 'aller', cible: lieux.terrainVague }; a.compagnon = false; delete R.compagnons.allie; } choix('allie', ETAT.choix.trahi ? null : (ETAT.choix.liquidateur === 'epargne' ? 'liquidateur' : 'courtier')); })
    ],
    recompense: { argent: 8000 },
    morale: () => ETAT.choix.trahi ? 'L\'ennemi de ton ennemi reste un homme qui calcule. Toi aussi, tu calcules, maintenant.' : 'Une parole tenue, dans cette ville, c\'est plus rare qu\'un ciel dégagé.'
  },

  /* ======================================================================
     CHAPITRE V : La chute du marché
     ====================================================================== */
  {
    id: 'blackMonday', meteo: 'averse', titre: 'Black Monday', chapitreNom: CH5, donneur: 'comptable', lieu: 'parvis', lettre: '$', requis: ['ennemi'], resume: 'aveugler le Marché',
    etapes: [
      dialogue([
        ['comptable', 'La clé ouvre la Tour. Mais le Marché verra tout venir, tant que ses relais tournent. Trois camions-relais, garés dans la ville.'],
        ['comptable', 'Détruis-les. Tu as quatre minutes avant qu\'il ne relocalise sa mémoire. Pour une fois, la casse est remboursée.'],
        ['radio', 'Radio Dividende, flash : panne géante sur les marchés tourangeaux. Les feux rouges ne répondent plus. Les distributeurs donnent des billets au hasard. Les analystes parlent de « lundi noir ». Nous sommes jeudi.']
      ], { sansBandes: true }),
      code(() => { M.panneForcee = true; fixerMenace(3, { min: 3 }); }),
      { type: 'minuteur', duree: 240, echec: 'Le Marché a relocalisé sa mémoire. Il a tout vu. Il t\'attend.' },
      { type: 'detruire', texte: 'Détruis les trois relais du Marché (camions blindés).', cibles: [{ t: [62, 84], ang: 0 }, { t: [205, 124], ang: 0 }, { t: [160, 56], ang: 0 }] },
      { type: 'stopMinuteur' },
      code(() => { MENACE.min = 0; }),
      { type: 'semer' }
    ],
    recompense: { argent: 6000 },
    morale: 'Il a suffi de trois camions pour aveugler la machine qui voit tout. Elle n\'était pas si intelligente. Juste partout.'
  },
  {
    id: 'retournement', meteo: 'brouillard', titre: 'Le grand retournement', chapitreNom: CH5, donneur: 'fantome', lieu: 'caveFantome', lettre: 'F', requis: ['blackMonday'], resume: 'qui contrôle vraiment la ville', aPied: true,
    etapes: [
      code(() => { R.mission.f = creer({ qui: 'fantome', ou: 'caveFantome', dx: 10, ia: { mode: 'immobile' } }); }),
      dialogue(() => [
        ['?', 'Une cave creusée dans le tuffeau. Des écrans partout. Au milieu, une femme. Le masque blanc posé à côté d\'elle.'],
        ['fantome', 'Hélène. J\'ai écrit le Marché avec lui. Lui, le moteur. Moi, la sécurité. On avait trente ans et on voulait que les pauvres arrêtent de payer les erreurs des riches.'],
        ['fantome', 'On a vendu le code à une banque. La banque l\'a vendu au CAC 40. Le CAC 40 lui a donné une ville. Et la ville a arrêté de voir le soleil.'],
        ['mercure', 'Le soleil ?'],
        ['fantome', 'Tu crois que la pluie, c\'est le hasard ? Le Marché a calculé que les gens consomment plus quand il pleut. Et qu\'ils se révoltent moins. Il a racheté la météo. Comme tout le reste.'],
        ['fantome', 'Personne ne contrôle la ville, Mercure. Une machine la gère. Le Président lit ses tableaux. Et les tableaux disent : « continue ».'],
        ...(vivant('architecte') ? [['fantome', 'L\'Architecte est d\'accord pour l\'arrêter. Je crois. Avec lui, on n\'est jamais sûr.']] : [['fantome', 'Il est mort pour ne pas réécrire le code. Je ne lui ai jamais dit merci. Je ne lui ai jamais dit grand-chose.']]),
        ['fantome', 'Demain soir, la Tour. Qu\'est-ce que tu veux faire de cette ville ?'],
        { qui: 'mercure', question: 'La dernière nuit. Ce que tu feras dans la Tour.', cle: 'plan', options: [
          { t: 'Diffuser la vérité sur DBV Radio. Toute la ville l\'entendra.', v: 'diffuser' },
          { t: 'Faire sauter le Marché. Tout. Qu\'il ne reste rien.', v: 'bruler' },
          { t: 'Prendre la place du Président. Faire tourner la machine pour nous.', v: 'racheter' },
          { t: 'Y aller seul, ce soir, tout de suite. Sans plan. Sans personne.', v: 'seul' }
        ] },
        () => [['fantome', { diffuser: 'Une émission. Pour une fois, la radio servira à quelque chose. Je préviens les autres.', bruler: 'Tout brûler. Tu sais que la ville brûlera avec ? Je préviens les autres. Ceux qui voudront encore venir.', racheter: 'Tu veux devenir lui. Je ne te juge pas. Je te regarde, c\'est pire.', seul: 'Mercure. Non. Mercure ?' }[ETAT.choix.plan]]]
      ])
    ],
    recompense: { argent: 0 },
    morale: 'Ce n\'est jamais un homme qui tient la ville. C\'est ce que les hommes ont accepté de ne plus regarder.'
  },
  {
    id: 'derniereCotation', meteo: 'orage', titre: 'La dernière cotation', chapitreNom: CH5, donneur: 'fantome', lieu: 'esplanade', lettre: '!', requis: ['retournement'], resume: 'la Tour Indice',
    etapes: [
      dialogue(() => {
        const l = [['?', 'Esplanade du Dividende. La pluie tombe en biais. Le bandeau de cotation clignote : MERCURE -100 %.']];
        if (ETAT.choix.plan === 'seul') return l.concat([['mercure', 'Personne. Juste moi et leur putain de tour.']]);
        if (vivant('architecte')) l.push(['architecte', 'Je suis là. J\'ai écrit la porte d\'entrée. Je sais où elle grince.']);
        if (vivant('ivanka') && ETAT.relations.ivanka >= 40) l.push(['ivanka', 'Je laisse tourner le moteur. Quand tu sors, tu sautes. Et tu sors, Mercure. C\'est pas une question.']);
        if (ETAT.choix.sacha === 'epargne') l.push(['sacha', 'La porte de service. Je te l\'avais dit. Je paie toujours mes dettes.']);
        if (ETAT.choix.allie === 'liquidateur') l.push(['liquidateur', 'J\'ai encore deux ou trois comptes à solder là-haut.']);
        if (ETAT.choix.allie === 'courtier') l.push(['courtier', 'Je ne tire pas bien. Mais je connais les codes des ascenseurs. Tout se négocie.']);
        if (l.length === 1) l.push(['mercure', 'Personne. Bon.']);
        return l;
      }),
      code(() => {
        if (ETAT.choix.plan !== 'seul') {
          if (vivant('architecte')) { const p = creer({ qui: 'architecte', ou: 'esplanade', dx: -20 }); p.ia = { mode: 'compagnon' }; R.compagnons.architecte = p; R.mission.entites = R.mission.entites.filter((x) => x !== p); }
          if (ETAT.choix.allie === 'liquidateur') { const p = creer({ qui: 'liquidateur', ou: 'esplanade', dx: 20, faction: 'allie', compagnon: true, pv: 400 }); p.ia = { mode: 'compagnon' }; R.compagnons.allie = p; R.mission.entites = R.mission.entites.filter((x) => x !== p); }
        }
        fixerMenace(5, { min: 4 });
      }),
      { type: 'aller', cible: 'tourIndice', texte: ETAT && 'Entre dans la Tour Indice.', rayon: 40, aPied: true },
      { type: 'vagues', texte: 'Le hall de la Tour. Tout le CAC 40 est là.', vagues: [
        [{ qui: 'agent', t: [224, 172] }, { qui: 'agent', t: [234, 172] }, { qui: 'gardeLourd', t: [229, 178] }, { qui: 'garde', t: [222, 180] }],
        [{ qui: 'gardeLourd', t: [224, 182] }, { qui: 'gardeLourd', t: [234, 182] }, { qui: 'agent', t: [229, 170] }, { qui: 'agent', t: [236, 176] }],
        [{ qui: 'gardeLourd', t: [229, 176] }, { qui: 'garde', t: [222, 172] }, { qui: 'garde', t: [236, 172] }, { qui: 'gardeLourd', t: [229, 184] }]
      ] },
      code(() => {
        const vivant = !ETAT.choix.mortliquidateur && ETAT.choix.liquidateur !== 'tue';
        // seul, Mercure ne meurt pas d'un coup de fusil au hasard : il tombe, et la fin se joue
        if (ETAT.choix.plan === 'seul') M.joueur.genou = 0.34;
        if (vivant && (ETAT.choix.plan === 'seul' || ETAT.choix.liquidateur === 'epargne' && ETAT.choix.allie !== 'liquidateur')) { R.mission.boss = creer({ qui: 'liquidateur', t: [229, 182], jamaisFuir: true }); R.mission.boss.jamaisFuir = true; if (ETAT.choix.plan === 'seul') { R.mission.boss.pv = R.mission.boss.pvMax = 900; } }
        // seul, et le Liquidateur déjà mort : c'est la garde rapprochée du Président qui tient le dernier étage
        else if (ETAT.choix.plan === 'seul') { R.mission.boss = creer({ qui: 'gardeLourd', t: [229, 182], nom: 'Le Dernier Rempart', boss: true, jamaisFuir: true, pv: 900 }); R.mission.boss.jamaisFuir = true; }
      }),
      code(() => {}, (m) => {
        // seul, Mercure tombe : c'est la fin des rebelles qui n'écoutent personne
        if (ETAT.choix.plan === 'seul' && M.joueur.pv < 35) { M.joueur.invulnerable = true; return true; }
        return !m.boss || m.boss.mort;
      }),
      code(() => { if (ETAT.choix.plan !== 'seul') { R.mission.pres = creer({ qui: 'president', t: [229, 176], invulnerable: true, ia: { mode: 'immobile' }, arme: null }); } }),
      dialogue(() => {
        if (ETAT.choix.plan === 'seul') return [['?', 'Mercure est à terre, dans le hall de marbre. Le sang se mélange à l\'eau de pluie sous ses semelles.'], ['president', 'Seul. Évidemment. Les révoltés finissent toujours seuls. C\'est statistique.'], ['president', 'Vous savez ce qui fait tomber les gens comme vous ? Pas nous. L\'orgueil. Vous ne supportez pas d\'avoir besoin de quelqu\'un.'], ['?', 'Un dernier coup de feu. Le bandeau de cotation affiche : MERCURE -100 %. Puis il affiche la météo de demain. Pluie.']];
        const l = [['president', 'Le dernier étage. Le Marché est là, derrière cette vitre. Il ressemble à un réfrigérateur. Décevant, n\'est-ce pas ?']];
        if (ETAT.choix.plan === 'diffuser') l.push(['mercure', 'On va pas le casser. On va le faire parler. En direct, sur DBV Radio. Tout ce qu\'il a calculé, toutes les listes, tous les noms.'], ['president', 'Personne n\'écoute la radio.'], ['mercure', 'Ce soir, si. Il pleut. Ils sont tous chez eux.']);
        if (ETAT.choix.plan === 'bruler') l.push(['mercure', 'J\'ai pas de discours. J\'ai un RPG.'], ['president', 'Vous allez faire tomber les retraites, les salaires, les hôpitaux qui restent. Tout est branché dessus.'], ['mercure', 'Alors ils auraient pas dû tout brancher dessus.']);
        if (ETAT.choix.plan === 'racheter') l.push(['mercure', 'Lève-toi. C\'est mon fauteuil.'], ['president', 'Avec plaisir. Vous verrez. Au bout d\'une semaine, vous lirez les tableaux, vous aussi. Et les tableaux diront : continue.']);
        return l;
      }),
      code(() => {
        const plan = ETAT.choix.plan;
        let f = plan === 'seul' ? 'liquide' : plan === 'racheter' ? 'rachat' : plan === 'bruler' ? 'krach' : 'article15';
        // personne ne suit un tueur : la vérité ne passe pas si tu as trop de sang de passants sur les mains
        if (f === 'article15' && ETAT.conscience.civils > 25) f = 'krachSang';
        differer(1.5, () => fin(f));
      })
    ],
    recompense: { argent: 0 },
    morale: () => ({ seul: 'Trop rebelle pour demander de l\'aide. Assez rebelle pour mourir seul. Le CAC 40 garde la ville.', racheter: 'Tu as gagné. Il pleut toujours.', bruler: 'Plus de marché. Plus de rien. On reconstruira, peut-être. Ou pas.', diffuser: 'La ville a entendu. Ce qu\'elle en fera, ça ne dépend plus de toi.' }[ETAT.choix.plan] || '')
  }
];
function appelFantome(t) { return ['fantome', t]; }

// la liquidation : Montaigu-Sablier supplie si on l'approche
bus.on('agenou', ({ p: cible }) => {
  if (!R.mission || R.mission.def.id !== 'liquidation' || cible.nom !== 'Montaigu-Sablier' || cible.supplie || cible.mort) return;
  {
    cible.supplie = true; cible.invulnerable = true; cible.ia = { mode: 'immobile' };
    parler([
      ['sablier', 'Attendez ! Attendez. Vingt mille euros. En liquide, dans le coffre de ma voiture. Le triple de ce qu\'on vous paie. J\'ai aussi des actions, deux enfants et un labrador. Prenez le labrador, il est coté.'],
      ['sablier', 'Je disparais. Je pars à Genève, je ne reviens jamais. Vous n\'avez qu\'à dire que je suis mort. Personne ne vérifie, à la Cote.'],
      { qui: 'mercure', question: 'Montaigu-Sablier, à genoux sur les pavés mouillés de Plumereau.', cle: 'sablier', options: [
        { t: 'Prendre l\'argent. Le laisser partir.', v: 'paye', effet: () => { cible.genou = 0; cible.agenou = false; cible.epargne = true; cible.invulnerable = false; cible.faction = 'neutre'; cible.ia = { mode: 'fuit', t: 60, danger: M.joueur }; ETAT.conscience.epargnes++; } },
        { t: 'Le contrat, c\'est le contrat.', v: 'tue', effet: () => { cible.genou = 0; cible.invulnerable = false; tuer(cible, M.joueur, 'balle'); } }
      ] }
    ]);
  }
});

/* ======================================================================
   Contrats du Courtier : des noms, des vies, des primes
   ====================================================================== */
export const CONTRATS = [
  {
    id: 'cHuissier', titre: 'L\'huissier de nuit', lieu: { t: [226, 95] }, requis: ['horsbilan'], prime: 2500, resume: 'Gérald Bonnefoy-Dettes expulse des familles à 3 h du matin.',
    etapes: [
      dialogue([['courtier', 'Gérald Bonnefoy-Dettes. Huissier privatisé. Il expulse à 3 h du matin, parce que la nuit, les voisins ne filment pas.'], ['courtier', 'Ce soir, rue de la Fuye. Une mère, trois gosses, un frigo sur le trottoir. Le client, c\'est la grand-mère. Elle a payé en pièces de deux euros.']], { sansBandes: true }),
      { type: 'eliminer', texte: 'Liquide l\'huissier avant qu\'il ne finisse sa journée.', cibles: [{ qui: 'civil', nom: 'Bonnefoy-Dettes', look: 'courtier', t: [226, 95], pv: 70, ia: { mode: 'cible', vue: 80 } }], gardes: [{ qui: 'garde', t: [224, 93] }, { qui: 'garde', t: [228, 97] }], vehicules: [{ type: 'notable', t: [226, 100], pour: 0, ang: Math.PI / 2 }] }
    ],
    recompense: { argent: 2500 }, apres: () => { ETAT.conscience.cibles++; }, morale: 'Le frigo est remonté au troisième. La grand-mère a payé en pièces. La justice, à Tours, se règle en monnaie.'
  },
  {
    id: 'cOffshore', titre: 'Maître Clara Offshore', lieu: 'laverieEst', requis: ['liquidation'], prime: 4000, resume: 'La fiscaliste qui a mis l\'hôpital aux Caïmans.',
    etapes: [
      dialogue([['courtier', 'Maître Clara Offshore. Elle a domicilié l\'hôpital de Tours aux Caïmans, la maternité au Delaware, et sa conscience nulle part.'], ['courtier', 'Elle blanchit ses propres notes de frais à la Laverie Offshore, côté est. Elle a des gardes. Elle a surtout un excellent avocat. Elle-même.']], { sansBandes: true }),
      { type: 'eliminer', texte: 'Maître Offshore, à la Laverie. Ses gardes sont armés.', cibles: [{ qui: 'civil', nom: 'Clara Offshore', look: 'president', lookPatch: 1, lieu: 'laverieEst', pv: 80, ia: { mode: 'cible', vue: 100, cri: 'cible' } }], gardes: [{ qui: 'gardeLourd', lieu: 'laverieEst', dx: -30 }, { qui: 'garde', lieu: 'laverieEst', dx: 30 }, { qui: 'garde', lieu: 'laverieEst', dy: -40 }], vehicules: [{ type: 'goldenboy', lieu: 'laverieEst', dy: -80, pour: 0 }] }
    ],
    recompense: { argent: 4000 }, apres: () => { ETAT.conscience.cibles++; }, morale: 'Sa succession est domiciliée aux Caïmans. L\'État ne touchera rien. Elle aurait adoré.'
  },
  {
    id: 'cBaron', titre: 'Le Baron du Logement', lieu: 'squat', requis: ['assemblee'], prime: 5000, resume: '400 appartements insalubres, une rolex, aucun remords.',
    etapes: [
      dialogue([['courtier', 'Le Baron du Logement. Quatre cents taudis, des loyers à 900 euros pour neuf mètres carrés, des champignons offerts.'], ['courtier', 'Il vient au Squat ce soir avec ses gros bras, récupérer « son » immeuble. Les squatteurs ont mis l\'argent en commun. C\'est la prime la plus sale et la plus propre que j\'aie jamais vue.']], { sansBandes: true }),
      { type: 'eliminer', texte: 'Le Baron et sa milice privée, au Squat.', cibles: [{ qui: 'civil', nom: 'Le Baron', look: 'courtier', lieu: 'squat', pv: 100, ia: { mode: 'cible', vue: 90 } }], gardes: [{ qui: 'gardeLourd', lieu: 'squat', dx: -20, dy: 20 }, { qui: 'garde', lieu: 'squat', dx: 25 }, { qui: 'garde', lieu: 'squat', dx: -35 }, { qui: 'garde', lieu: 'squat', dy: 35 }] }
    ],
    recompense: { argent: 5000 }, apres: () => { ETAT.conscience.cibles++; relation('ivanka', 4); }, morale: 'Les squatteurs ont repeint la façade. En vert. Ça ne durera pas. Ça a eu lieu.'
  },
  {
    id: 'cKevin', titre: 'Kevin Disruptif', lieu: 'plumereau', requis: ['tooBig'], prime: 3500, resume: 'Le fondateur de « Crack-as-a-Service ».',
    etapes: [
      dialogue([['courtier', 'Kevin Disruptif. Vingt-six ans. Il a lancé une appli qui livre du crack en vingt minutes, avec notation des livreurs.'], ['courtier', 'Il a levé 12 millions. Il fête ça à Plumereau en trottinette. Le client, c\'est une mère du Sanitas. Elle n\'a pas laissé de note.']], { sansBandes: true }),
      { type: 'eliminer', texte: 'Kevin Disruptif, place Plumereau. Il ne marche jamais, il glisse.', cibles: [{ qui: 'civil', nom: 'Kevin Disruptif', typeCivil: 'fetard', ou: 'plumereau', dx: -10, pv: 50, ia: { mode: 'cible', vue: 60 }, vitesse: 90 }], gardes: [{ qui: 'garde', ou: 'plumereau', dx: 20, dy: 10 }] }
    ],
    recompense: { argent: 3500 }, apres: () => { ETAT.conscience.cibles++; }, morale: 'L\'appli a été rachetée le lendemain par un fonds. Elle livre maintenant en quinze minutes.'
  }
];

/* ======================================================================
   Ivanka
   ====================================================================== */
export const IVANKA = {
  rendezVous: [
    {
      id: 'rdv1', meteo: 'sec', titre: 'Un café à 4 h 15', lieu: { t: [118, 29] }, min: 15, requis: ['depanneuse'], resume: 'sur le quai, sous le pont Wilson',
      etapes: [
        code(() => { R.mission.iv = creer({ qui: 'ivanka', t: [116, 29], faction: 'civil', ia: { mode: 'immobile' }, arme: null }); }),
        dialogue([
          ['?', 'Le quai. Deux gobelets en carton. La Loire qui avance dans le noir comme une rumeur.'],
          ['ivanka', 'Tu sais pourquoi j\'aime 4 h 15 ? C\'est l\'heure où les riches dorment et où les pauvres ne dorment pas encore. Pendant cinq minutes, la ville est à nous.'],
          ['mercure', 'Et après ?'],
          ['ivanka', 'Après, la fourrière ouvre. J\'enlève des voitures à des gens qui vont rater leur boulot à cause de moi. Et le soir je rentre et je mange des pâtes en regardant le plafond.'],
          { qui: 'ivanka', question: 'Elle te regarde par-dessus son gobelet.', cle: 'rdv1', options: [
            { t: '« T\'as qu\'à démissionner. Viens avec nous. »', v: 'recrute', effet: () => relation('ivanka', 8), suite: [['ivanka', 'Avec vous. Une bande de rappeurs armés qui veulent braquer internet. Ma grand-mère serait fière. Elle braquait des bureaux de poste, en Bulgarie.']] },
            { t: '« Moi aussi, je regarde des plafonds. »', v: 'tendre', effet: () => relation('ivanka', 14), suite: [['ivanka', 'Le tien a des fissures ? Le mien en a une en forme de Loire. Je l\'appelle Loire.']] },
            { t: 'Ne rien dire. Boire le café.', v: 'silence', effet: () => relation('ivanka', 10), suite: [['ivanka', 'T\'es le premier mec qui sait se taire au bon moment. Me fais pas regretter de l\'avoir remarqué.']] }
          ] }
        ])
      ],
      recompense: { argent: 0 }, morale: 'Cinq minutes par nuit où la ville vous appartient. Certains en font une vie.'
    },
    {
      id: 'rdv2', meteo: 'nuageux', titre: 'La virée', lieu: 'appartPorte', min: 35, requis: ['rdv1', 'liquidation'], resume: 'elle veut voir la ville d\'en haut',
      etapes: [
        dialogue([['ivanka', 'Ce soir, tu conduis. Emmène-moi voir la Tour Indice de près. Je veux voir à quoi ressemble ce qui nous écrase.']], { sansBandes: true }),
        { type: 'compagnon', qui: 'ivanka' },
        { type: 'voiture' },
        { type: 'aller', cible: 'esplanade', texte: 'Emmène Ivanka sur l\'esplanade du Dividende.', vehicule: true, rayon: 60 },
        dialogue([
          ['ivanka', 'C\'est ça ? Une tour en verre et un taureau en bronze ?'],
          ['ivanka', 'Je pensais que ce serait plus... je sais pas. Plus méchant. C\'est juste moche et cher.'],
          ['mercure', 'C\'est ça, le mal. Moche et cher.'],
          ['ivanka', 'Mercure. J\'ai un appartement aux Prébendes, une fissure en forme de Loire et un lit trop grand. Et toi tu dors sur un canapé de garage avec un ressort dans le rein.'],
          { qui: 'ivanka', question: 'Elle ne te regarde pas. Elle regarde la tour.', cle: 'vivreIvanka', options: [
            { t: 'Emménager chez elle.', v: true, effet: () => { relation('ivanka', 20); ETAT.logement = 'prebendes'; ETAT.loyer = 300; }, suite: [['ivanka', 'Le loyer, on partage. Les armes restent dans la voiture. Et tu enlèves tes chaussures.'], ['mercure', 'Même quand on tire sur la porte ?'], ['ivanka', 'Surtout quand on tire sur la porte. Le parquet est d\'origine.']] },
            { t: '« Pas maintenant. Pas avec ce qui arrive. »', v: false, effet: () => relation('ivanka', -5), suite: [['ivanka', 'Rien n\'arrive jamais maintenant, avec toi. C\'est ton problème. Ramène-moi.']] }
          ] }
        ]),
        { type: 'aller', cible: 'appartPorte', texte: 'Ramène Ivanka aux Prébendes.', vehicule: true, rayon: 40 },
        { type: 'compagnon', qui: 'ivanka', part: true, vers: 'appartIvanka' }
      ],
      recompense: { argent: 0 }, morale: () => ETAT.choix.vivreIvanka ? 'Un lit trop grand, une fissure en forme de Loire, et quelqu\'un qui t\'attend. Dans cette ville, c\'est une fortune.' : 'Tu as dit plus tard. Plus tard, c\'est l\'endroit préféré des gens qui ont peur.'
    }
  ]
};

/* ======================================================================
   La rue : ce qu'on se dit en voiture, ce que dit le Fantôme dans les cabines
   ====================================================================== */
export const RUE = {
  trajet: {
    architecte: [
      { l: [['architecte', 'Tu conduis comme tu parles. Trop vite et sans regarder.'], ['mercure', 'Et toi tu parles comme tu conduis. Jamais.']] },
      { l: [['architecte', 'Tu sais combien de caméras on a passé depuis le garage ? Quarante et une.'], ['mercure', 'Et combien marchent ?'], ['architecte', 'Toutes. Ce sont les gens qui ne marchent plus.']] },
      { l: [['mercure', 'Pourquoi DBV ?'], ['architecte', 'Débrouillez-vous. Article 15. Le seul article de loi qui a jamais été appliqué à tout le monde.']] },
      { l: [['architecte', 'Arrête de sourire quand tu dérapes.'], ['mercure', 'Je souris pas.'], ['architecte', 'Je t\'entends sourire.']] },
      { l: [['mercure', 'T\'as déjà été heureux, toi ?'], ['architecte', 'Une fois. Un programme a compilé du premier coup. J\'ai pleuré.']], si: () => ETAT.missions.includes('deuxCerveaux') },
      { l: [['architecte', 'Si je meurs, tu effaces le disque du garage. Le gris. Pas le noir.'], ['mercure', 'Et y a quoi sur le noir ?'], ['architecte', 'Des photos de ma mère. Garde-les. Quelqu\'un doit s\'en souvenir.']] }
    ],
    ivanka: [
      { l: [['ivanka', 'Tourne à gauche. Non, ton autre gauche. T\'as volé ce permis aussi ?']] },
      { l: [['ivanka', 'Ma grand-mère disait : un homme qui roule vite a peur d\'arriver.'], ['mercure', 'Et un homme qui roule lentement ?'], ['ivanka', 'A peur de partir. Elle avait réponse à tout. Sauf au cancer.']] },
      { l: [['ivanka', 'Tu crois qu\'il fait beau quelque part ?'], ['mercure', 'Marseille.'], ['ivanka', 'Marseille c\'est pas quelque part, c\'est une ambiance.']] },
      { l: [['ivanka', 'Si tu tues encore un passant devant moi, je descends. Je te préviens une fois.']], si: () => ETAT.conscience.civils > 3 },
      { l: [['ivanka', 'J\'ai rêvé qu\'on avait une maison. Pas grande. Avec un ciel au-dessus.'], ['mercure', 'Un ciel ?'], ['ivanka', 'Bleu. Je sais, c\'est con.']], si: () => ETAT.relations.ivanka >= 50 },
      { l: [['ivanka', 'Arrête de regarder tes rétros comme si le CAC 40 allait apparaître dedans.'], ['mercure', 'Il apparaît toujours dedans.']] }
    ]
  },
  cabines: [
    [['fantome', 'Il y a un tampon « 15 » dans le tunnel du garage. Celui qui l\'a posé voulait que quelqu\'un passe par là un jour.']],
    [['fantome', 'Le Marché a calculé que ton espérance de vie à Tours est de quatorze nuits. Tu en es à combien ?']],
    [['fantome', 'Sous le pont Wilson, il y a un homme qu\'ils appellent le Prophète. Donne-lui quelque chose. Il voit des choses que les caméras ne voient pas.']],
    [['fantome', 'La pluie s\'arrêtera le jour où le Marché s\'arrêtera. Ce n\'est pas une métaphore.']],
    [['fantome', 'La Casse à Dédé, à l\'ouest, rachète tout ce qui roule. Même ce qui n\'est pas à toi. Surtout ça.']]
  ],
  archiQg: [
    [['architecte', 'Il y a des munitions sur l\'établi. Elles se paient. Tout se paie. C\'est leur règle. On la retournera contre eux.']],
    [['architecte', 'Le téléphone, T. Les missions, les contrats, la boutique du Comptable. Et la conscience. Regarde-la de temps en temps.']],
    [['architecte', 'Tu as des nouvelles de la fille de la fourrière ?'], ['mercure', 'Ivanka.'], ['architecte', 'Ivanka. Garde-la loin de tout ça. Ou garde-la près de toi. Mais décide.']],
    [['architecte', 'Les parkings souterrains te cachent. Le garage aussi. La Laverie Offshore efface ce que tu as fait, contre de l\'argent. Comme pour eux.']]
  ]
};

/* ======================================================================
   Les fins
   ====================================================================== */
export const FINS = {
  article15: {
    titre: 'Article 15', aube: true, apres: 'Le jour se lève sur Tours',
    texte: [
      'À 4 h 15, DBV Radio a diffusé la mémoire du Marché. Les listes, les dates, les noms. Toute la nuit.',
      'À 5 h, des fenêtres se sont ouvertes. À 5 h 30, des gens sont descendus dans la rue sans savoir pourquoi, et ils se sont trouvés nombreux.',
      'À 6 h, pour la première fois depuis des années, il a cessé de pleuvoir. Le Marché ne calculait plus rien. Le ciel, si.',
      () => ETAT.choix.vivreIvanka && !ETAT.choix.mortivanka ? 'Ivanka attendait sur le quai, deux cafés à la main. Elle a dit : « Il est bleu. Je t\'avais dit que c\'était con. »' : 'Sur le quai, Mercure a regardé le ciel changer de couleur. Personne à côté de lui. C\'était quand même beau.',
      () => !ETAT.choix.mortarchitecte ? 'L\'Architecte a écrasé sa dernière cigarette. Il a dit qu\'il arrêtait. Personne ne l\'a cru.' : 'Quelqu\'un a posé une casquette DBV sur le parapet du pont Wilson. Elle y est toujours.',
      () => ETAT.choix.sacha === 'epargne' ? 'Sacha conduit un taxi, maintenant. Il ne fait pas payer les gens de la cité Rabelais.' : 'Au pied de la tour Rabelais, quelqu\'un a repeint le prénom de Sacha. La mairie l\'efface. Il revient.',
      () => ETAT.choix.traitre === 'courtier' ? 'Le Courtier n\'a jamais ouvert son agence. La Tour paie mieux que toi, mais elle paie en retard, et lui n\'avait plus le temps.' : 'Le Courtier a ouvert une agence de conseil en transition. Il facture très cher. Il ne rappelle jamais.',
      () => ETAT.choix.duchesse === 'paye' ? 'La Duchesse a barré ton nom sur sa liste. Elle dit que c\'est le seul qu\'elle ait jamais barré.' : 'La Duchesse a gardé ton nom sur sa liste. Elle passera. Elle passe toujours.',
      'Le CAC 40 a perdu 15 % à l\'ouverture. Il s\'en remettra. Mais pas aujourd\'hui. Aujourd\'hui, il fait jour.'
    ]
  },
  krach: {
    titre: 'Krach', krach: true, meteo: 'orage', apres: 'La ville brûle',
    texte: [
      'La roquette a traversé la vitre du dernier étage. Le Marché s\'est éteint dans une odeur de plastique chaud.',
      'Avec lui, les distributeurs, les hôpitaux branchés dessus, les retraites, les feux rouges. Tout ce qu\'ils avaient branché dessus.',
      'Tours a brûlé trois nuits. Personne ne savait plus qui devait quoi à qui. Certains ont appelé ça la liberté. D\'autres, la faim.',
      'Il pleut toujours. Mais plus personne ne sait combien coûte une goutte.'
    ]
  },
  krachSang: {
    titre: 'Personne ne suit un tueur', krach: true, meteo: 'averse', apres: 'La ville n\'a pas écouté',
    texte: [
      'DBV Radio a diffusé la mémoire du Marché. Mais les gens avaient vu Mercure tirer dans la foule, nuit après nuit.',
      '« Un tueur nous parle de justice », a dit Radio Dividende. La ville a changé de fréquence.',
      'Le Marché, aveuglé, s\'est éteint quand même. Sans personne dans la rue pour prendre la suite.',
      'Il pleut. Le sang des passants ne part jamais tout à fait des pavés de Plumereau.'
    ]
  },
  rachat: {
    titre: 'Rachat', meteo: 'pluie', bandeau: 'MERCURE +400%   CAC40 +4,15%   DBV HOLDING +22%   LOGEMENT +30%   SALAIRES 0,0%   PLUIE +100%   ', apres: 'Tu es le Président',
    texte: [
      'Mercure s\'est assis dans le fauteuil. Le cuir était encore chaud.',
      'La première semaine, il a baissé les loyers de la cité Rabelais. La deuxième, le Marché a recommandé de les remonter. La troisième, il a lu les tableaux.',
      () => ETAT.choix.vivreIvanka && !ETAT.choix.mortivanka ? 'Ivanka est partie un mardi. Elle a laissé la clé sous la fissure en forme de Loire.' : 'Personne n\'est parti. Personne n\'était resté.',
      () => ETAT.choix.confiance === 'personne' ? 'Il n\'avait fait confiance à personne. Le fauteuil, lui, l\'a mis en confiance tout de suite.' : 'L\'Architecte n\'est jamais venu au dernier étage. Il a envoyé une seule phrase : « Tu lis les tableaux, maintenant. »',
      'Il pleut sur Tours. Les gens consomment plus quand il pleut. Les tableaux disent : continue.'
    ]
  },
  liquide: {
    titre: 'Liquidé', mort: true, meteo: 'averse', bandeau: 'MERCURE -100%   CAC40 +2,1%   CALME RETROUVE   PLUIE +100%   ', apres: '',
    texte: [
      'Mercure est mort dans le hall de la Tour Indice, seul, à 4 h 15.',
      'Radio Dividende a annoncé « un incident maîtrisé ». Les marchés ont salué le retour au calme.',
      'Le CAC 40 garde la ville. La pluie continue. Le Marché a ajouté une ligne à son tableau : « rébellion : non rentable ».',
      'Il était trop rebelle pour demander de l\'aide. C\'était sa force. C\'est ce qui l\'a tué.',
      () => ETAT.choix.rdv1 === 'tendre' && !ETAT.choix.mortivanka ? 'Rue des Prébendes, une fille regarde une fissure en forme de Loire au plafond. Elle attend un appel qui ne viendra pas.' : 'Au Garage 15, la radio est restée allumée toute la nuit. Personne pour l\'éteindre.',
      'Recommence. Cette fois, ne pars pas seul.'
    ]
  }
};
for (const f of Object.values(FINS)) f.texte = f.texte.map((t) => (typeof t === 'function' ? { get: t } : t));

/* ======================================================================
   Boutique
   ====================================================================== */
export const BOUTIQUE = {
  voitures: [
    { type: 'comete', nom: 'La Comète', prix: 0, texte: 'La tienne.' },
    { type: 'pigeon', nom: 'Pigeon 1.2', prix: 2500, texte: 'Discrète, lente, increvable. Comme une dette.' },
    { type: 'depot', nom: 'Dépôt de Bilan', prix: 3500, texte: 'Un break qui a tout vu.' },
    { type: 'taf', nom: 'Fourgon Taf', prix: 7000, texte: 'Pour transporter des choses. Ou des gens.' },
    { type: 'notable', nom: 'Notable', prix: 9000, texte: 'Personne ne contrôle une Notable.' },
    { type: 'corbillard', nom: 'Dernier Trajet', prix: 15000, texte: 'Un corbillard. Les flics baissent les yeux.' },
    { type: 'croissance', nom: 'Croissance', prix: 32000, texte: 'Un SUV qui pèse le poids d\'un remords.' },
    { type: 'goldenboy', nom: 'Golden Boy', prix: 48000, texte: 'Le coupé des gens qui n\'ont jamais attendu.' }
  ],
  armes: [
    { arme: 'dissuasif', prix: 600, mun: 60, texte: 'Pistolet. Précis, poli.' },
    { arme: 'liquidite', prix: 2400, mun: 120, requis: 'dividende', texte: 'Pistolet-mitrailleur. Ça coule vite.' },
    { arme: 'pompe', prix: 3200, mun: 150, requis: 'horsbilan', texte: 'Fusil à pompe. Restructure de près.' },
    { arme: 'opa', prix: 9000, mun: 900, requis: 'tooBig', texte: 'Lance-roquettes. Une seule. Rachète la cible.' }
  ]
};
