/* La campagne de BOBI. Ce fichier suit la bible (bobi/BIBLE.md) : si l'un change, l'autre change.
   Les choix s'écrivent dans ETAT.choix ; les missions suivantes, les conversations et l'épilogue les relisent.
   Les conséquences passent par des actes que le joueur se rappelle avoir faits, jamais par des compteurs cachés. */
import { M, bus, lieux, sortir, entrer, tuer } from './monde.js';
import { ETAT, relation, gagner, payer, choix } from './etat.js';
import { creer, vehicule, R, fin, position, dire as parler, differer, pointLibre, parlerArchiQg } from './histoire.js';
import { fixerMenace, effacerMenace, MENACE } from './menace.js';
import { notifier } from './hud.js';
import { H } from './util.js';

export const NOMS = {
  mercure: 'Mercure', architecte: "L'Architecte", ivanka: 'Ivanka', courtier: 'Le Courtier', comptable: 'Le Comptable', fantome: 'Le Fantôme',
  president: 'Le Président', liquidateur: 'Le Liquidateur', sacha: 'Sacha', radio: 'Radio Dividende', duchesse: 'La Duchesse', prophete: 'Le Prophète',
  sablier: 'Montaigu-Sablier', odile: 'Odile', huissier: 'Maître Brémond', awa: 'Awa', voix: 'Une voix', '?': ''
};

/* ---------- petits outils ---------- */
const C = () => ETAT.choix;
const fait = (id) => ETAT.missions.includes(id);
const appel = (de, lignes) => ({ type: 'appel', de, lignes });
const dialogue = (lignes, o = {}) => ({ type: 'dialogue', lignes, ...o });
const code = (f, jusque) => ({ type: 'code', f, jusque });
const pl = (o) => pointLibre(position(o));
const sacha = () => M.persos.find((p) => p.type === 'sacha');
// l'état des gens, lu dans les actes
export const architecteVivant = () => !C().mortarchitecte;
export const ivankaLa = () => !C().mortivanka && !C().ivankaPartie;
const lechSpare = () => C().liquidateur === 'epargne' || C().liquidateur === 'dialyse';
const sachaLa = () => C().sacha === 'epargne';
const aveu = () => C().aveuArchi === 'dit' || C().aveuIvanka === 'dit';
// la deuxième personne que le Conseil vient chercher la nuit des enlèvements : celle que Mercure a rendue visible
const deuxiemeCible = () => (C().odile === 'rachetee' ? 'odile' : ivankaLa() ? 'ivanka' : null);
// qui peut tenir l'émetteur de DBV Radio la dernière nuit
const peutDiffuser = () => architecteVivant() || C().odile === 'cachee' || C().odileSauveeParSacha || ivankaLa();
// la fin secrète : trois pièces, un aveu, Sacha vivant, presque pas de sang de passants
export const registrePossible = () => !!(C().charte && C().cielCouvert && C().cession) && aveu() && C().sacha !== 'tue' && ETAT.conscience.civils <= 5;
const LOOK_ODILE = { corps: '#45474c', bas: '#2b2d31', chaussures: '#17181b', bras: '#45474c', tete: '#c9b9a8', cheveux: '#b8b5ae', coupe: 'chignon', manteau: 1, couleurManteau: '#5c5e63', taille: 0.9 };

// à genoux, le chef ; ses hommes décrochent : la scène qui suit ne se joue pas sous les balles
bus.on('agenou', ({ p }) => {
  if (!R.mission || !['sacha', 'liquidateur'].includes(p.type)) return;
  for (const q of M.persos) if (q.mission && q !== p && !q.mort && (q.faction === 'ennemi' || q.faction === 'cac40')) { q.faction = 'neutre'; q.retraite = true; q.ia = { mode: 'flane', t: 5, dir: 0, base: { x: q.x, y: q.y }, pause: 0 }; }
});
// où qu'il tombe, le Liquidateur reste mort : les missions suivantes le savent
bus.on('mort', ({ victime }) => { if (victime && victime.type === 'liquidateur') choix('mortliquidateur', true); });

const CH1 = 'Chapitre I : Il pleut depuis que tu es parti', CH2 = 'Chapitre II : Les hommes de l\'ombre', CH3 = 'Chapitre III : La guerre des intérêts', CH4 = 'Chapitre IV : La trahison', CH5 = 'Chapitre V : La chute du marché';

export const CAMPAGNE = [
  /* ======================================================================
     CHAPITRE I : Il pleut depuis que tu es parti
     ====================================================================== */
  {
    id: 'arrivee', meteo: 'pluie', titre: 'Bienvenue à Tours', chapitreNom: CH1, donneur: 'architecte', lieu: 'parvis', lettre: 'A',
    etapes: [
      appel('architecte', [
        ['?', "Gare de Tours, 23 h 15. Le dernier train, trois heures de retard. Dans la poche de Mercure, une lettre écrite à la main : « Ils viennent le 15. Ne viens pas. »"],
        ['architecte', "T'es descendu ?"],
        ['mercure', "Je suis sur le parvis. Il pleut."],
        ['architecte', "Il pleut tout le temps, maintenant. Tu verras. T'as de quoi rouler ?"],
        ['mercure', "J'ai un sac et une lettre."],
        ['architecte', "Alors prends une voiture sur le parvis. Il y en a toujours une qui attend quelqu'un d'autre."],
        ['mercure', "Tu me demandes de voler une caisse, là ? Toi ?"],
        ['architecte', "Je te demande de venir au Garage 15, impasse de l'Article-15, sans dormir sous un abribus. Le comment, c'est ton rayon. Ça l'a toujours été."]
      ]),
      { type: 'voiture', texte: 'Vole une voiture : approche-toi d\'une portière et appuie sur F.' },
      { type: 'aller', cible: 'qgPorte', texte: 'Va au Garage 15, impasse de l\'Article-15. Le chemin est sur la mini-carte.', vehicule: true, rayon: 34 },
      code(() => { const a = creer({ qui: 'architecte', ou: 'qg', dx: -10, ia: { mode: 'immobile' } }); a.ang = Math.PI / 2; R.mission.archi = a; }),
      { type: 'aller', cible: 'qg', texte: 'Descends et entre dans le garage, à pied.', aPied: true, rayon: 30 },
      dialogue([
        ['?', "Le Garage 15. Une bâche, un établi couvert de radios éventrées, un canapé crevé. Au mur, une affiche jaunie : « LE REGISTRE. On se prête entre nous. » Quelqu'un a gratté le mot « nous »."],
        ['architecte', "T'as maigri."],
        ['mercure', "Toi t'as vieilli."],
        ['architecte', "Oui. C'est ce qui arrive aux gens qui restent."],
        ['?', "Il rallume une cigarette déjà entamée. Il ne la finira pas."],
        ['architecte', "Ta mère m'a fait lire la lettre. Je passais pour sa radio. C'est pour ça que je t'ai appelé. Elle le sait pas."],
        ['mercure', "Elle a dit ne viens pas. Alors je suis venu. C'est elle qui m'a élevé, elle sait comment je marche."],
        ['architecte', "T'es parti avant que ça commence. Je te fais la version courte."],
        ['architecte', "Tout le monde a une cote, sur mille. Le Marché la recalcule chaque nuit à 4 h 15. Ton loyer, ton crédit, ton rendez-vous à la clinique : c'est elle qui décide."],
        ['architecte', "Sous 300, tu es... déprécié. C'est le terme. Ils résilient le bail, ils gèlent le compte. Pas de juge. C'est automatique."],
        ['mercure', "Elle est à combien ?"],
        ['architecte', "212."],
        ['mercure', "..."],
        ['mercure', "Ça se remonte comment ?"],
        ['architecte', "Ça se rachète. Bureau de réhabilitation, rue Nationale, à côté du Byzance. Pour 212, c'est douze mille. Onze mille six cents de rachat, quatre cents de frais de dossier."],
        ['architecte', "Les quatre cents, c'est le formulaire. Tu paies le papier qui t'a mis dehors."],
        ['mercure', "Douze mille. Ouais. Je les ai pas sur moi, là."],
        ['architecte', "Le 15 au matin, ils viennent. Un huissier, deux agents, un serrurier, un camion. Pour une femme de soixante-deux ans. C'est le protocole."],
        ['mercure', "Et toi, tu fais quoi, dans ce garage ?"],
        ['architecte', "Je répare des radios."],
        ['?', "Sur l'établi, quinze radios ouvertes. Aucune ne marche."],
        ['architecte', "Je connais un type qui paie pour des services. Des colis, des courses. Rien que tu raconteras à ta mère."],
        ['mercure', "Tu me fais la morale ou tu me files le flingue ?"],
        ['architecte', "Le Glock est sur l'établi. Il a jamais servi. J'aimerais que ça dure."],
        ['architecte', "Ta Comète est au fond. Je l'ai fait tourner un dimanche sur deux pendant trois ans, je sais pas pourquoi. Elle démarre une fois sur deux."]
      ]),
      code(() => { const a = R.mission.archi; if (a) { a.parler = () => parlerArchiQg(); a.parlerTexte = 'parler à l\'Architecte'; a.garde = true; a.mission = false; a.invulnerable = true; a.compagnon = false; R.archiQg = a; R.mission.entites = R.mission.entites.filter((x) => x !== a); } })
    ],
    recompense: { argent: 300, arme: 'dissuasif' }, apres: () => { import('./histoire.js').then((h) => h.garageVoiture()); },
    morale: () => 'Douze mille euros avant le 15. Tu en as ' + Math.max(0, Math.floor(ETAT.argent)).toLocaleString('fr-FR') + ', un Glock, et une voiture qui démarre une fois sur deux.'
  },
  {
    id: 'odile', meteo: 'bruine', titre: 'Troisième étage, sans ascenseur', chapitreNom: CH1, donneur: 'architecte', lieu: 'qg', lettre: 'A', requis: ['arrivee'], resume: 'ta mère, cité Rabelais',
    etapes: [
      { type: 'aller', cible: 'cite', texte: 'Va voir ta mère : cité Rabelais, tour 4, de l\'autre côté du Cher.', rayon: 90 },
      code(() => {
        const o = pl({ lieu: 'cite', dx: -26, dy: 8 });
        R.mission.odile = creer({ qui: 'civil', type: 'odile', nom: 'Odile', look: LOOK_ODILE, x: o.x, y: o.y, ia: { mode: 'immobile' } });
        const s = pl({ lieu: 'cite', dx: 14, dy: -4 });
        R.mission.sacha = creer({ qui: 'sacha', x: s.x, y: s.y, faction: 'civil', arme: null, ia: { mode: 'immobile' } });
        M.marqueurs = [{ x: o.x, y: o.y }];
      }),
      { type: 'aller', cible: { lieu: 'cite', dx: -26, dy: 8 }, texte: 'Monte chez ta mère, au troisième. À pied.', aPied: true, rayon: 30 },
      dialogue([
        ['?', "Tour 4. Sur l'ascenseur, un papier : « En panne depuis 2019. Merci de votre compréhension. » Troisième étage. Plus d'électricité : trois bougies sur la machine à coudre."],
        ['odile', "T'as mangé ?"],
        ['mercure', "Maman."],
        ['odile', "Je te demande si t'as mangé, Mercure. Le reste, je sais. C'est moi qui ai écrit la lettre."],
        ['?', "Elle dit « Mercure » comme on dit « monsieur ». Depuis qu'il a pris ce nom, à quinze ans, pour l'agacer, elle ne l'a jamais appelé autrement."],
        ['odile', "Assieds-toi. Il reste du pain et des rillettes. Le gras, ça tient sans frigo."],
        ['mercure', "Ils ont coupé quand ?"],
        ['odile', "Jeudi. Le frigo, je m'en fiche. C'est la radio qui me manque. L'Architecte passe la réparer. Il la répare jamais, mais il passe."],
        ['mercure', "Pourquoi t'as pas appelé ?"],
        ['odile', "Avec quoi ? Ils ont fermé le compte, la ligne est partie avec. Il me reste les timbres. Les timbres, ils peuvent pas me les couper."],
        ['odile', "Pour le 15, ils ont envoyé un plan. Où mettre les meubles sur le trottoir. Côté gauche, le long du mur. Au moins c'est organisé."],
        ['odile', "Et ça, c'est de la banque. Je comprends rien, sauf la dernière ligne."],
        ['?', "« Garantie de cote 36 mois : échue. » Mercure lit la ligne deux fois. Il plie la feuille en quatre et la met dans sa poche."],
        ['odile', "Trente-six mois. Ils comptent en mois, comme pour les bébés."],
        ['odile', "..."],
        ['odile', "Tu la gardes ? Bon. Garde-la."],
        ['odile', "La Simone du deuxième va étendre son linge chez sa fille, à Joué. Il fait beau, à Joué. Ici, plus rien sèche."],
        ['odile', "Avant l'Architecte, c'était la petite Hélène qui me réparait la radio. Celle de l'asso, avec ses mitaines. Elle est morte. Enfin, c'est ce qu'ils ont écrit. J'ai pas vu d'enterrement."],
        ['odile', "Et le Bureau de la rue Nationale, tu y vas pas. Je veux pas de leur rachat. Je veux pas que tu les trouves, leurs douze mille."],
        ['mercure', "Je vais pas te laisser sur un trottoir."],
        ['odile', "Il y a le foyer Article 12. Il paraît qu'ils ont la télé."],
        ['?', "On frappe sur le palier d'en face. Une voix qu'il connaît : « Daronne, c'est moi, j'ai les courses ! »"],
        ['sacha', "Attends, attends. Mercure ? Non mais Mercure ! T'es là ? T'as fondu, frère. Ils te nourrissent pas, à Lille ?"],
        ['mercure', "Sacha. C'est à toi, la voiture neuve, en bas ?"],
        ['sacha', "La grise ? Non mais c'est pour le boulot. VTC. C'est un leasing. Enfin, elle est à moi, mais c'est un leasing. C'est pas ce que tu crois."],
        ['sacha', "Tu te souviens de la pince à démarrer ? La 205 du gardien ? On l'avait ramenée avant qu'il se lève, avec le plein fait."],
        ['mercure', "Il a jamais compris pourquoi il avait plus d'essence qu'avant."],
        ['odile', "C'est moi qui avais payé le plein."],
        ['?', "Ils rient tous les trois, dans la cuisine aux bougies. Comme avant."],
        ['sacha', "Et l'Architecte, il fait quoi, en ce moment ? Mes clients parlent que de l'assemblée générale du Conseil, au Siège. Vous préparez un truc ? Je connais tous les parkings de la Cote, moi."],
        ['mercure', "L'Architecte répare des radios."],
        ['sacha', "Ouais. Non mais je dis ça. Dis-lui, quand même."],
        ['mercure', "Et Malika ? Ça va ?"],
        ['sacha', "La daronne ? Ouais. Ouais, ouais. Elle tient. Sa tension, tout ça. Elle tient."],
        ['?', "Il le dit au sac de courses."],
        ['odile', "Sacha, ta mère attend son lait. Et toi, Mercure, mange."],
        { qui: 'mercure', question: 'Deux cents euros dans ta poche. Le pot de géranium, près de la porte.', cle: 'odile200', options: [
          { t: 'Glisser les deux cents euros sous le pot.', v: true, effet: () => payer(200), suite: [['?', "Il glisse les billets sous le pot. Elle regarde la bougie. Ni l'un ni l'autre n'en parle."]] },
          { t: 'Les garder. Elle ne les prendrait pas.', v: false, suite: [['?', "Il touche les billets dans sa poche. Il les laisse où ils sont."], ['odile', "La porte, tu la tires fort, sinon elle ferme pas. Ça non plus, ils l'ont pas réparé."]] }
        ] }
      ])
    ],
    recompense: { argent: 0 },
    morale: 'Tu as plié la feuille en quatre. Elle t\'a regardé faire. Personne n\'a dit d\'où venaient les trente-six mois.'
  },
  {
    id: 'dividende', meteo: 'averse', titre: 'Le dernier dividende', chapitreNom: CH1, donneur: 'architecte', lieu: 'qg', lettre: 'A', requis: ['odile'], resume: 'la liste du 15, aux Halles', aPied: true,
    etapes: [
      dialogue([
        ['architecte', "Il existe une liste. Celle du 15. Tous ceux que le Marché fait passer sous 300 le même matin, avec la date et l'adresse."],
        ['architecte', "Un analyste de Tours Performance en a sorti une copie. Il l'a planquée aux Halles, sous l'étal du poissonnier. Il devait me l'apporter ce soir."],
        ['mercure', "Et il te l'apporte pas."],
        ['architecte', "On l'a repêché à 21 h, quai Paul-Bert. Sa cote était à 980 ce matin. Il est mort solvable."],
        ['mercure', "Et moi, j'y gagne quoi ?"],
        ['architecte', "Jean-Pierre, l'ancien trésorier de l'asso, la paiera mille deux cents. Il achète tout ce qui a des chiffres dessus. Et ta mère est sûrement dedans. Tu veux savoir, ou pas ?"],
        ['architecte', "Ceux qui l'ont mis à l'eau vont venir chercher la liste, eux aussi. T'as trois minutes et demie d'avance. Pas plus."]
      ]),
      { type: 'minuteur', duree: 210, echec: 'Trop tard. La liste est repartie dans une berline noire. L\'analyste du quai Paul-Bert est mort pour rien.' },
      { type: 'aller', cible: 'halles', texte: 'Va aux Halles. La liste est sous l\'étal du poissonnier.', rayon: 70 },
      code(() => {
        M.alerteMission = false;
        // deux costards qui fument devant l'étal ; ils ne savent pas encore que tu es là
        for (const [dx, dy] of [[-26, -4], [44, 14]]) creer({ qui: 'garde', ou: 'halles', dx, dy, precision: 0.45, ia: { mode: 'immobile', sentinelle: 62 } });
        notifier('L\'Architecte', 'Deux types en costume devant l\'étal. Ils fument, ils s\'ennuient. Passe dans leur dos. Sinon, le Glock : touche 2, clic pour tirer.', { duree: 6500, de: 'L\'Architecte' });
      }),
      { type: 'ramasser', ou: { lieu: 'halles', dx: 30, dy: -20 }, texte: 'Prends la liste sous l\'étal. Sans te faire voir, si possible.', nom: 'Liste du 15' },
      code(() => { M.alerteMission = true; }),
      { type: 'stopMinuteur' },
      { type: 'menace', niveau: 1 },
      appel('architecte', [
        ['architecte', "Berline noire, gyrophare vert, en face des Halles. C'est le CAC 40."],
        ['mercure', "Le quoi ?"],
        ['architecte', "Compagnie d'Assistance au Contentieux. C'est écrit sur la portière, personne le lit. Le recouvrement privé de la ville. Ils ne tirent pas tout de suite. D'abord, ils notent."],
        ['architecte', "Sème-les avant de rentrer. Un parking couvert, ça les décourage. Le parking des Halles est juste à côté."]
      ]),
      { type: 'semer', texte: 'Sème le CAC 40. Les parkings et le garage sont des refuges.' },
      { type: 'aller', cible: 'qg', texte: 'Rapporte la liste au Garage 15.', rayon: 34 },
      dialogue([
        ['architecte', "Quatre cent douze noms. Pour la seule nuit du 15. À côté de chacun, la cote, l'adresse, et une colonne « motif »."],
        ['mercure', "Et ça dit quoi, le motif ?"],
        ['architecte', "« Optimisation de l'occupation. » Quatre cent douze fois. Ils n'ont même pas pris la peine de mentir différemment."],
        ['?', "Page 9, entre une boulangère de la rue Colbert et un chauffeur de bus : « Odile. 212. 15 mars. Optimisation de l'occupation. » Mercure referme le dossier."],
        ['mercure', "Y avait un type, devant les Halles. Manteau long. Il a rien fait. Il m'a regardé, il a regardé sa montre, et il est parti d'un coup. Comme s'il avait un rendez-vous."],
        ['architecte', "Grand, gris, les mains vides ?"],
        ['mercure', "Ouais."],
        ['architecte', "On l'appelle le Liquidateur. Il travaille pour la Conformité. Quand quelqu'un refuse sa dépréciation, c'est lui qu'on envoie."],
        ['architecte', "S'il t'a regardé sans bouger, t'es sur aucune de ses listes. Pas encore."],
        ['architecte', "Je porte la liste à Jean-Pierre demain. La page 9, tu la gardes."]
      ])
    ],
    recompense: { argent: 1200, relations: { architecte: 5 } },
    morale: 'Quatre cent douze noms, un seul motif. Page 9, ta mère.'
  },
  {
    id: 'horsbilan', meteo: 'pluie', titre: 'Opération hors bilan', chapitreNom: CH1, donneur: 'courtier', lieu: 'squat', lettre: 'C', requis: ['dividende'], resume: 'une mallette à porter, sans l\'ouvrir', aPied: true,
    etapes: [
      code(() => { R.mission.courtier = creer({ qui: 'courtier', ou: 'squat', dx: 10, ia: { mode: 'immobile' } }); }),
      dialogue([
        ['?', "Le Squat. Des matelas contre les murs, un brasero, une radio qui grésille. Au milieu, un homme en imperméable beige, chaussures cirées, qui ne s'assoit sur rien."],
        ['courtier', "Mercure ! Associé ! Viens là que je te regarde. T'as une gueule de déficit, dis donc."],
        ['courtier', "On a déjà fait affaire, toi et moi. Tu te souviens pas ? Moi si."],
        ['mercure', "Je vois pas."],
        ['courtier', "C'est pas grave, la mémoire c'est mon département. Lucien. Tout le monde dit le Courtier, ça fait plus sérieux et ça se déclare pas."],
        ['mercure', "L'Architecte m'a dit que tu payais."],
        ['courtier', "Je paie. En liquide. J'ai pas de compte, donc pas de cote. Pour le Marché, j'existe pas. C'est très reposant. Sauf la nuit."],
        ['courtier', "Le job. Une mallette, d'ici au parvis de la gare. Tu l'ouvres pas, tu la secoues pas, tu lui demandes pas comment s'est passée sa journée. Deux mille."],
        ['mercure', "Y a quoi dedans ?"],
        ['courtier', "Du papier qui existe pas. Du hors bilan. C'est très tendance, tout le monde en fait, même les mairies."],
        ['mercure', "Il m'en faut douze. Pas deux."],
        ['courtier', "Alors on va regarder ça ensemble. Six mallettes. Ou un dossier plus... qualitatif. J'ai les deux en rayon."],
        ['courtier', "Ah, et si une berline noire te colle, tu fais pas le malin. Tu roules. Doucement. Le papier, ça déteste les chocs. Livraison sous trois minutes trente, sinon c'est des pénalités."]
      ]),
      { type: 'voiture', texte: 'Prends une voiture. La mallette ne se porte pas à pied.' },
      { type: 'minuteur', duree: 210, echec: 'Trop tard. Le Courtier ne paie pas les retards. Il les facture.' },
      code(() => { differer(15, () => { if (R.mission && R.mission.def.id === 'horsbilan') { fixerMenace(1); notifier('Quelqu\'un a parlé', 'Une berline noire du CAC 40 te suit, trois voitures derrière. Pour l\'instant, elle regarde.'); } }); }),
      { type: 'livrer', vers: 'parvis', texte: 'Porte la mallette au parvis de la gare. Doucement.', fragile: 70, vehicule: true, echecFragile: 'La mallette s\'est ouverte. Des papiers plein l\'habitacle. Et maintenant, ils savent ce que tu transportes.' },
      { type: 'stopMinuteur' },
      code(() => { R.mission.compta = creer({ qui: 'comptable', ou: 'parvis', dx: 16, ia: { mode: 'immobile' } }); }),
      dialogue([
        ['comptable', "Dans les temps. C'est rare. Je le note."],
        ['comptable', "Jean-Pierre. Le trésorier de l'asso, tu te rappelles ? Maintenant je tiens les comptes des gens qui n'ont plus le droit d'en avoir."],
        ['comptable', "L'Architecte m'a apporté ta liste du 15. Je l'ai recopiée à la main. Quatre cent douze lignes. Le papier, on ne peut pas le désactiver."],
        ['mercure', "Y avait quoi, dans la mallette ?"],
        ['comptable', "Les factures des urgences. Vendues trois fois à trois sociétés qui appartiennent aux mêmes personnes. Les patients, eux, n'ont été vendus qu'une fois."],
        ['comptable', "Je tenais les registres de l'asso. Les chèques, c'est toi qui les signais. Le président, à l'époque, c'était toi."],
        ['mercure', "Président pour les photos. Pour les subventions."],
        ['comptable', "Les photos, ça se garde. Les signatures aussi."],
        ['comptable', "Deux mille. Compte-les devant moi. Et si tu as besoin d'armes ou de munitions, je fais boutique, par téléphone. Pas de crédit, pas de remise. Tout se paie."]
      ])
    ],
    recompense: { argent: 2000, relations: { courtier: 10, comptable: 10 } },
    morale: 'Deux mille euros pour porter des factures d\'urgences fermées. Le Courtier se souvient de toi. Toi, tu fais semblant que non.'
  },
  {
    id: 'canape', meteo: 'sec', titre: 'Le canapé du Garage 15', chapitreNom: CH1, donneur: 'architecte', lieu: 'qg', lettre: 'A', requis: ['horsbilan'], resume: 'une nuit sans pluie', aPied: true,
    etapes: [
      dialogue([
        ['?', "Cette nuit, il ne pleut pas. L'Architecte a remonté le rideau de fer et tourné le canapé vers la rue sèche. Dans l'impasse, des voisins sont sortis sur le pas de leur porte, juste pour voir."],
        ['architecte', "Deux cent quatre-vingt-dix-sept nuits de pluie l'an dernier. Je les note dans un carnet."],
        ['mercure', "Tu comptes les nuits, maintenant ?"],
        ['architecte', "Je compte tout. C'est une maladie de banquier. Ça part pas avec la démission."],
        ['architecte', "La nuit où t'es parti, il a fait sec. La dernière. Le lendemain matin il pleuvait, et depuis, il pleut quand il faut."],
        ['mercure', "Quand il faut pour qui ?"],
        ['architecte', "Je sais pas encore. Je regarde."],
        ['?', "Il ouvre le tiroir de l'établi pour chercher un briquet. Sous les clés, une fiche de paie à en-tête de Tours Performance. Il referme le tiroir du genou."],
        ['architecte', "Hélène aurait aimé ça. Une nuit sèche. Elle disait toujours que..."],
        ['?', "Il ne finit pas."],
        ['mercure', "Ma mère m'a parlé d'elle. Les mitaines."],
        ['architecte', "On avait écrit un truc, au local, elle et moi. Pour la cité. Elle faisait la sécurité, moi le moteur."],
        ['architecte', "Elle l'a vendu à la banque. Avec ses accès à elle, à quatre heures du matin. Et après, la Loire a rendu quelqu'un que personne a..."],
        ['architecte', "Bref."],
        ['mercure', "T'es sûr que c'est elle ?"],
        ['architecte', "Ses identifiants, son heure de connexion, sa clé. J'ai vérifié quarante fois. J'avais besoin que ce soit quelqu'un, gamin."],
        ['architecte', "Et toi. Trois ans. Pas un appel, pas une carte. Tu prends le premier train et tu disparais. Pourquoi t'es parti ?"],
        { qui: 'mercure', question: 'L\'Architecte attend. La cigarette s\'est éteinte entre ses doigts.', cle: 'aveuArchi', options: [
          { t: '« C\'est moi qui ai signé. Pas elle. »', v: 'dit', effet: () => relation('architecte', -10), suite: [
            ['architecte', "..."],
            ['mercure', "Le Courtier. Lucien. Il m'a fait signer, j'étais président de l'asso. Soixante mille, et la dette de ma mère effacée, garantie trois ans."],
            ['mercure', "Il a fait passer le transfert par les accès d'Hélène. Pour que ma signature tienne. Elle a rien vendu. Elle savait même pas."],
            ['architecte', "Lucien. Et c'est moi qui t'ai renvoyé chez lui."],
            ['architecte', "Trois ans que je la maudis. Tous les soirs, en baissant le rideau. Et elle est..."],
            ['?', "Il va jusqu'au seuil. Il regarde la rue sèche un long moment. Il ne se retourne pas."],
            ['architecte', "Va dormir. Je sais pas si je te parle, demain. Je te dirai."]
          ] },
          { t: '« Une offre à Paris. Un label. Ça s\'est pas fait. »', v: 'ment', suite: [
            ['architecte', "Un label."],
            ['architecte', "Tu regardes tes chaussures. Tu faisais déjà ça à dix-sept ans, quand tu piquais les feutres de l'atelier dessin."],
            ['?', "Il ne pose pas d'autre question. Il rallume la cigarette. Elle s'éteint."]
          ] },
          { t: 'Ne rien dire. Regarder la rue.', v: 'tait', suite: [['architecte', "D'accord."], ['architecte', "On a le temps. Enfin. On a jusqu'au 15."]] }
        ] }
      ])
    ],
    recompense: { argent: 0 },
    morale: () => ({ dit: 'Tu lui as dit. Il a regardé la rue sèche jusqu\'au matin. Quand la pluie est revenue, il a baissé le rideau.', ment: 'Un label à Paris. Il n\'a pas posé d\'autre question. Il a regardé tes chaussures.', tait: 'Une nuit sans pluie. Il t\'a posé la question. Tu as regardé la rue avec lui.' }[C().aveuArchi] || '')
  },

  /* ======================================================================
     CHAPITRE II : Les hommes de l'ombre
     ====================================================================== */
  {
    id: 'depanneuse', meteo: 'pluie', titre: 'La dépanneuse', chapitreNom: CH2, donneur: 'comptable', lieu: 'parkingGare', lettre: '$', requis: ['canape'], resume: 'ta Comète est à la fourrière',
    etapes: [
      code(() => { M.vehicules = M.vehicules.filter((v) => !v.mienne || v.conducteur === M.joueur); R.mission.iv = creer({ qui: 'ivanka', ou: 'parkingGare', dx: -10, faction: 'civil', ia: { mode: 'immobile' }, arme: null }); R.mission.comete = vehicule({ type: 'comete', ou: 'parkingGare', dx: 30, dy: 10, ang: -Math.PI / 2, persiste: 1 }); R.mission.comete.mienne = true; R.mission.comete.verrouille = true; }),
      { type: 'aller', cible: 'parkingGare', texte: 'Ta Comète a été enlevée. Va la chercher à la Fourrière Privée Indice, parking de la gare.', rayon: 60 },
      dialogue([
        ['?', "Fourrière Privée Indice, une heure du matin. Une dépanneuse recule tous feux éteints vers la sortie de service, une vieille Clio sur le plateau."],
        ['?', "Dans la cabine, la radio : « La météo vous est offerte par Indice. Pluie sur l'agglomération jusqu'à 8 h. Éclaircies sur Joué-lès-Tours. » Une femme en blouson fluo délavé saute à terre."],
        ['ivanka', "C'est fermé. Revenez à 8 h avec une pièce d'identité, un justificatif de cote et beaucoup de patience."],
        ['mercure', "La noire, avec la bande blanche. C'est la mienne."],
        ['ivanka', "C'était la tienne. Garée sur une place « actionnaires ». Maintenant elle est à Indice. Neuf cents euros, frais de dossier compris, mépris offert."],
        ['mercure', "Et la Clio ?"],
        ['ivanka', "Quelle Clio ?"],
        ['mercure', "Celle qui sort par derrière, sans bon, à une heure du mat'."],
        ['?', "Elle le regarde enfin. Vraiment."],
        ['ivanka', "La Clio, elle est à une dame qui dort dedans depuis qu'on l'a mise dehors. Demain, l'huissier la saisit. Ce soir, elle est en fourrière. Et une voiture en fourrière, personne peut la saisir."],
        ['ivanka', "C'est la seule loi bien écrite de cette ville. Je m'en sers."],
        ['ivanka', "La dame est à 260. Si elle tombe à zéro, elle est soldée : décès administratif. Elle respire encore, mais plus rien est à son nom. Même pas la carte grise. Alors je garde la Clio avant."],
        ['mercure', "Et toi, t'es qui, au juste ?"],
        ['ivanka', "Ivanka. Je déteste ce boulot. C'est le seul patron qui accepte ma cote, alors je le sabote de l'intérieur. Doucement. Comme une carie."],
        { qui: 'ivanka', question: 'Comment tu récupères la Comète ?', cle: 'ivanka1', options: [
          { t: 'Payer les 900 €. Et oublier la Clio.', v: 'paye', effet: () => { payer(900); relation('ivanka', 8); }, suite: [['ivanka', "Un client qui paie et qui oublie. J'en vois deux par an. Je vais t'encadrer."], ['ivanka', "Tes clés. Et mon numéro. Pas pour toi. Pour la dame de la Clio, si un jour tu la croises et qu'elle a besoin de quelque chose."]] },
          { t: 'Sortir le Glock. « Mes clés. Ou je raconte pour la Clio. »', v: 'menace', effet: () => { relation('ivanka', -15); }, suite: [['ivanka', "..."], ['ivanka', "Tiens. Tes clés."], ['ivanka', "Ma grand-mère dit qu'un homme qui braque une femme pour une bagnole finit à pied. Elle dit beaucoup de conneries, ma grand-mère. Pas celle-là."]] },
          { t: '« Je te paie un café. Tu me rends ma caisse, et je t\'aide pour la Clio. »', v: 'cafe', effet: () => { relation('ivanka', 18); }, suite: [['ivanka', "Un café. À une heure du matin. À la fille de la fourrière. T'es un poète ou un psychopathe ?"], ['mercure', "J'ai pas encore décidé."], ['ivanka', "La Clio, Dédé passe la prendre. Mon chef a mis deux gars sur moi, il se doute que je pique des voitures. Ramène-moi aux Prébendes. Et roule pas comme un connard."]] }
        ] }
      ]),
      code(() => { const c = R.mission.comete; c.verrouille = false; }),
      { type: 'voiture', texte: 'Monte dans la Comète.', modele: 'comete', si: () => true },
      code(() => { if (C().ivanka1 === 'cafe') { const iv = R.mission.iv; iv.faction = 'allie'; iv.arme = 'liquidite'; iv.armes.liquidite = { chargeur: 30, reserve: 999 }; iv.ia = { mode: 'compagnon' }; iv.compagnon = true; R.compagnons.ivanka = iv; R.mission.entites = R.mission.entites.filter((x) => x !== iv); fixerMenace(2); } }),
      { type: 'aller', cible: 'appartPorte', texte: 'Ramène Ivanka chez elle, aux Prébendes. Les gars de la fourrière vous collent.', vehicule: true, rayon: 34, si: () => C().ivanka1 === 'cafe' },
      dialogue([
        ['ivanka', "C'est là. Cinquième, sans ascenseur. Ma grand-mère fait pousser des tomates sur le balcon. Elles poussent mal. Elle dit que c'est la pluie qui a tort."],
        ['ivanka', "Les deux gars, ils vont dire à mon chef que je suis partie avec un mec en Comète. Il va croire que j'ai une vie. Ça va le rendre malade."],
        ['ivanka', "Tiens. Quatre cents balles, pris dans la caisse de la fourrière. Pour l'essence. Et pour faire chier mon chef."],
        ['mercure', "Et le café ?"],
        ['ivanka', "Appelle-moi. Si t'es encore vivant mardi."]
      ], { si: () => C().ivanka1 === 'cafe' }),
      code(() => { const iv = R.compagnons.ivanka; if (iv) { if (iv.vehicule) sortir(iv); iv.ia = { mode: 'aller', cible: lieux.appartIvanka }; iv.compagnon = false; iv.garde = false; delete R.compagnons.ivanka; } })
    ],
    recompense: () => ({ argent: C().ivanka1 === 'cafe' ? 400 : 0 }),
    morale: () => ({ paye: 'Neuf cents euros, tes clés, et le numéro d\'une fille qui cache des voitures aux huissiers.', menace: 'Tu as repris ta voiture avec un flingue. Elle a vu ta tête. Elle la retiendra.', cafe: 'Une Clio chez Dédé, une fille aux Prébendes, et un café que tu lui dois toujours.' }[C().ivanka1] || '')
  },
  {
    id: 'mainInvisible', meteo: 'brouillard', titre: 'La main invisible', chapitreNom: CH2, donneur: 'fantome', lieu: { t: [62, 55] }, lettre: 'F', requis: ['canape'], resume: 'une voix dans une cabine',
    etapes: [
      appel('fantome', [
        ['?', "Sur le quai, une cabine téléphonique sonne. Mercure croyait qu'il n'en restait plus une seule qui marche, à Tours. Il décroche. Une voix de femme, basse, pressée."],
        ['fantome', "Ne dis pas ton nom. Ne dis rien."],
        ['fantome', "« Débrouillez-vous pour survivre, et survivez pour vous débrouiller. » Deuxième couplet. Tu montais trop tôt sur « débrouiller ». Toujours au même endroit."],
        ['mercure', "C'est qui ? Ce texte, il a jamais été enregistré."],
        ['fantome', "Une limousine blanche va quitter la Tour Indice. Dans le coffre, des disques qu'ils ne déclarent nulle part. Suis-la. Pas trop près. Si tu la perds, elle n'aura jamais existé."],
        ['fantome', "Suis-la jusqu'au bout et tu trouveras mille cinq cents euros sous la tablette de cette cabine. Je paie ce que je dois."],
        ['mercure', "Et toi, t'existes ?"],
        ['fantome', "Administrativement, non. Cote zéro. Décès administratif. La rue dit soldée."],
        ['fantome', "Avenue de la Cote. Maintenant. Je ne rappelle pas deux..."],
        ['?', "Tonalité."]
      ]),
      { type: 'aller', cible: { t: [205, 162] }, texte: 'Rejoins l\'avenue de la Cote, devant la Tour Indice. En voiture.', vehicule: true, rayon: 60 },
      { type: 'filer', texte: 'File la limousine. Ni trop près, ni trop loin.', vehicule: { type: 'limousine', t: [228, 161], ang: Math.PI },
        points: [{ t: [200, 161] }, { t: [150, 161] }, { t: [131, 161] }, { t: [131, 140] }, { t: [131, 132] }, { t: [138, 123] }, { t: [139, 116] }, { t: [134, 108] }, { t: [130, 100] }, { t: [130, 70] }, { t: [130, 40] }, { t: [130, 20] }, { t: [130, 7] }, { t: [110, 5] }, { t: [80, 5] }, { t: [67, 4] }], vitesse: 115 },
      dialogue([
        ['?', "La limousine s'arrête devant l'Entrepôt Bertin, rive nord. Un homme sort une valise métallique. La porte s'ouvre avant qu'il ait frappé."],
        ['?', "Le téléphone de Mercure sonne. Numéro masqué."],
        ['fantome', "L'Entrepôt Bertin. C'est là qu'il dort."],
        ['mercure', "Qui ça, il ?"],
        ['fantome', "Le Marché. Ses calculs, ses nuits, sa mémoire. Trois ans de cotes, dans des armoires réfrigérées. Retiens l'adresse. Oublie ma..."],
        ['?', "Elle a raccroché."]
      ])
    ],
    recompense: { argent: 1500, relations: { fantome: 15 } },
    morale: 'Une voix sans nom qui connaît ton deuxième couplet. Et une adresse sur la rive nord : l\'Entrepôt Bertin.'
  },
  {
    id: 'liquidation', meteo: 'averse', titre: 'La liquidation judiciaire', chapitreNom: CH2, donneur: 'courtier', lieu: 'squat', lettre: 'C', requis: ['horsbilan', 'depanneuse'], resume: 'un contrat sur un banquier', aPied: true,
    etapes: [
      dialogue([
        ['courtier', "Associé. Assieds-toi. Non, pas là, c'est mouillé. Là. Voilà."],
        ['courtier', "J'ai un dossier de restructuration. Hugues Montaigu-Sablier, président de la Banque du Sablier. Le client souhaite sa sortie du capital. Définitive."],
        ['mercure', "Tu veux que je bute un banquier."],
        ['courtier', "Moi je veux rien, je suis intermédiaire. Le client veut un départ non anticipé. Six mille. Tu disais qu'il t'en fallait douze."],
        ['courtier', "Ce soir, il préside un gala contre la précarité, place Plumereau. Huit cents euros le couvert. Les précaires sont représentés par une photo, à l'entrée."],
        ['mercure', "Qui paie ?"],
        ['courtier', "Quelqu'un qui existe pas et qui paie d'avance. Mes clients préférés."],
        ['mercure', "Je tue pas les gens pour de l'argent."],
        ['courtier', "Personne fait ça, associé. On fait des choses pour de l'argent, et des fois des gens meurent à côté. C'est une nuance. Mais c'est toute la profession."],
        ['courtier', "Trois gardes, une voiture de sport, des pavés glissants. Signe là, c'est pour ma comptabilité."],
        ['?', "Il tend un carnet à souches et un stylo. Mercure signe."],
        ['courtier', "Ta signature tremble toujours ?"],
        ['mercure', "Comment ça, toujours ?"],
        ['courtier', "Façon de parler. Allez, file. On regardera le reste après."]
      ]),
      { type: 'aller', cible: 'plumereau', texte: 'Va au gala, place Plumereau.', rayon: 120 },
      { type: 'eliminer', texte: 'Montaigu-Sablier, trois gardes et une voiture de sport. Ne le laisse pas filer.', fuiteMax: 1300,
        cibles: [{ qui: 'civil', nom: 'Montaigu-Sablier', look: 'president', pv: 90, ou: 'plumereau', dx: 20, genou: 0.6, ia: { mode: 'cible', vue: 90, cri: 'cible' } }],
        gardes: [{ qui: 'garde', ou: 'plumereau', dx: 0, dy: -20 }, { qui: 'garde', ou: 'plumereau', dx: 40, dy: 10 }, { qui: 'gardeLourd', ou: 'plumereau', dx: -20, dy: 25 }],
        vehicules: [{ type: 'goldenboy', ou: 'plumereau', dx: 80, dy: -60, pour: 0, ang: 0 }] }
    ],
    recompense: () => ({ argent: C().sablier === 'paye' ? 20000 : 6000, relations: { courtier: C().sablier === 'paye' ? -15 : 10 } }),
    apres: () => { if (C().sablier !== 'paye') { ETAT.conscience.cibles++; choix('sablier', 'tue'); } differer(3, () => notifier('Le Courtier', C().sablier === 'paye' ? 'Le client avait commandé un décès. On lui livre une délocalisation à Genève. Il est pas content. On va regarder.' : 'Dossier soldé. Le client a disparu, son numéro existe plus, mais le virement est arrivé. De l\'argent sans personne derrière. Ça me fout les jetons.', { de: 'Le Courtier', duree: 9000 })); },
    morale: () => C().sablier === 'paye' ? 'Vingt mille pour sa vie, dans le coffre d\'une voiture de sport. Tu as fait le calcul, toi aussi.' : 'Un banquier de moins. La Banque du Sablier a ouvert le lendemain à 9 h, comme d\'habitude.'
  },
  {
    id: 'assemblee', meteo: 'orage', titre: 'L\'assemblée générale', chapitreNom: CH2, donneur: 'architecte', lieu: 'qg', lettre: 'A', requis: ['mainInvisible', 'liquidation'], resume: 'trois micros dans la salle du Conseil', aPied: true,
    proteger: ['architecte'],
    etapes: [
      dialogue([
        ['architecte', "Ce soir, le Conseil tient son assemblée générale au Siège, avenue de la Cote. Huis clos. Pas de presse, pas de compte rendu."],
        ['architecte', "Le 15 est à l'ordre du jour. Ta mère aussi, donc. Je veux entendre comment ils en parlent quand personne écoute. On pose trois micros dans la salle."],
        ['mercure', "On rentre comment ? À la Cote, ils te demandent ta cote pour pisser."],
        ['architecte', "Sacha m'a prêté son badge de parking. Il conduit pour une boîte de la Cote, maintenant. Il a dit que c'était bien le minimum, entre gens de Rabelais."],
        ['mercure', "Il t'a demandé pour quoi faire ?"],
        ['architecte', "Non. Rien du tout. Ça m'a plu."],
        ['architecte', "Il y aura des gardes. S'ils donnent l'alerte, on n'a plus le temps de fouiller les bureaux. Alors on se fait pas voir. Tu conduis, je fais la porte."]
      ]),
      { type: 'compagnon', qui: 'architecte' },
      { type: 'aller', cible: { t: [145, 164] }, texte: 'Va au Siège Hors-Normes, avenue de la Cote. Gare-toi devant.', rayon: 40 },
      { type: 'pirater', ou: { t: [145, 165] }, duree: 9, texte: 'L\'Architecte ouvre la porte de service. Couvre-le.' },
      code(() => notifier('L\'Architecte', 'Code de service : 1503. Ne me demande pas comment je le connais. Avance.', { de: 'L\'Architecte', duree: 6000 })),
      { type: 'infiltrer', texte: 'Pose les trois micros sans te faire voir : E pour poser. Courir (Maj) fait du bruit.', action: 'poser le micro', actionFaite: 'Micro posé',
        gardes: [{ qui: 'garde', t: [141, 169], regarde: { t: [146, 169] }, vue: 90 }, { qui: 'garde', t: [150, 175], ronde: [{ t: [150, 175] }, { t: [142, 175] }], vue: 85 }, { qui: 'gardeLourd', t: [148, 170], regarde: { t: [141, 177] }, vue: 80 }],
        points: [{ t: [140, 172] }, { t: [151, 168] }, { t: [146, 178] }], menaceSiRepere: 1, cleRepere: 'assembleeRepere' },
      // sans alerte, on a le temps de fouiller le bureau du secrétaire général
      code(() => { if (!C().assembleeRepere) { choix('cielCouvert', true); notifier('Une chemise grise', 'Sur le bureau du secrétaire général : « Programme Ciel Couvert. Reconduction. » Tu la glisses sous ta veste.', { duree: 7000 }); } else notifier('Pas le temps', 'L\'alarme sonne. Pas question de fouiller les bureaux.', { duree: 4000 }); }),
      dialogue([
        ['?', "Dans l'oreillette, la salle du Conseil. Des chaises qui grincent, un gobelet qu'on repose. Des voix d'hommes qui n'ont jamais attendu un bus de nuit."],
        ['president', "Bien. Point quatre. Programme Ciel Couvert. Reconduction pour un an. Quatre millions deux."],
        ['voix', "C'est cher, la pluie."],
        ['president', "Vingt-trois pour cent de rassemblements en moins. Onze pour cent de consommation à domicile en plus. Quarante pour cent de plaintes en moins : les gens ne sortent pas pour aller au commissariat."],
        ['president', "Le Marché a fait le calcul. La pluie se rembourse en neuf semaines. Ensuite, elle nous rapporte."],
        ['voix', "Et le 15 ?"],
        ['president', "Quatre cent douze dépréciations le même matin. C'est une nuit à risque. Il pleuvra, de trois heures à huit heures. Adopté ?"],
        ['voix', "Adopté."],
        ['president', "Point cinq. La Conformité propose de remplacer le Liquidateur par un abonnement de drones au prochain trimestre. Pas de mutuelle, pas d'arrêts maladie. Quelqu'un est contre ?"],
        ['?', "Silence. Personne n'est contre."],
        ['president', "Point six. L'auteur du code vit toujours à Tours. Le jour où il comprendra ce que nous avons fait de son travail, il voudra le reprendre. Je propose que nous le laissions croire que c'est possible."],
        ['voix', "Pourquoi ?"],
        ['president', "Parce que ça l'occupe."],
        ['?', "L'Architecte ne bouge plus. Sa cigarette s'est éteinte."],
        ['mercure', "Archi."],
        ['architecte', "On s'en va. Maintenant."]
      ]),
      { type: 'aller', cible: 'qgPorte', texte: 'Ramène l\'Architecte au Garage 15.', rayon: 40 },
      { type: 'compagnon', qui: 'architecte', part: true, vers: 'qg' }
    ],
    recompense: () => ({ argent: C().assembleeRepere ? 2500 : 5000, relations: { architecte: C().assembleeRepere ? -5 : 8 } }),
    morale: () => C().cielCouvert ? 'Quatre millions deux pour la pluie, adoptés sans débat. La chemise grise est sous ta veste.' : 'Quatre millions deux pour la pluie, adoptés sans débat. La preuve est restée sur un bureau, derrière l\'alarme.'
  },
  {
    id: 'quinze', meteo: 'averse', titre: 'Le 15', chapitreNom: CH2, donneur: 'odile', lieu: 'qg', lettre: 'O', requis: ['assemblee'], resume: 'le matin de l\'expulsion', aPied: true,
    etapes: [
      appel('architecte', [
        ['architecte', "Mercure. Ils ont avancé l'heure. Le Marché a recalculé à 4 h 15, l'huissier est déjà en bas de chez ta mère. Deux agents, un serrurier, le camion."],
        ['mercure', "J'arrive."],
        ['architecte', "Gamin. Elle sera là. Elle verra tout ce que tu fais."]
      ]),
      { type: 'aller', cible: 'cite', texte: 'Cité Rabelais, tour 4. Fonce.', rayon: 90 },
      code(() => {
        const o = pl({ lieu: 'cite', dx: -26, dy: 8 }), h = pl({ lieu: 'cite', dx: -6, dy: 14 });
        R.mission.odile = creer({ qui: 'civil', type: 'odile', nom: 'Odile', look: LOOK_ODILE, x: o.x, y: o.y, ia: { mode: 'immobile' } });
        R.mission.huissier = creer({ qui: 'civil', nom: 'Maître Brémond', typeCivil: 'costard', x: h.x, y: h.y, ia: { mode: 'immobile', regarde: { x: o.x, y: o.y } } });
        R.mission.agentsQuinze = [[10, 22], [-16, 26]].map(([dx, dy]) => { const p = pl({ lieu: 'cite', dx, dy }); return creer({ qui: 'agent', x: p.x, y: p.y, precision: 0.45, ia: { mode: 'immobile', regarde: { x: o.x, y: o.y } } }); });
      }),
      { type: 'aller', cible: { lieu: 'cite', dx: -14, dy: 12 }, texte: 'Rejoins ta mère, à pied.', aPied: true, rayon: 30 },
      dialogue(() => {
        const l = [
          ['?', "Tour 4. Sur le trottoir, la machine à coudre, deux chaises, un carton marqué « photos ». Il pleut dessus."],
          ['?', "Au troisième, chez Malika, la fenêtre est allumée. Le rideau bouge. Personne ne descend."],
          ['huissier', "Bonjour. Enfin, bonsoir. À cette heure-ci, je ne sais jamais. Vous êtes de la famille ? Maître Brémond, commissaire de justice."],
          ['huissier', "Je ne fais qu'exécuter, monsieur. Je suis à 612. Je n'ai pas les moyens d'avoir un avis."],
          ['odile', "Mercure. Va-t'en. Je t'avais écrit."],
          ['odile', "La machine, je l'ai descendue moi-même. Je voulais pas qu'ils la portent. Ils la tiennent mal."],
          ['huissier', "Il ne s'agit pas d'une expulsion, madame. C'est une optimisation de l'occupation. C'est écrit en haut du document."],
          ['odile', "Ça change quoi ?"],
          ['huissier', "Pour vous, rien."],
          ['huissier', "La loi m'oblige à rappeler qu'il existe une solution : le rachat de cote. Douze mille euros. Le Bureau de réhabilitation a une permanence de nuit. Paiement sans contact."]
        ];
        if (C().odile200) l.push(['odile', "Tes deux cents euros, sous le pot, je les ai vus. J'y ai pas touché. Ils sont dans le carton, avec les photos."]);
        if (ETAT.argent < 12000) l.push(['?', "Le rachat coûte douze mille euros. Mercure en a " + Math.max(0, Math.floor(ETAT.argent)).toLocaleString('fr-FR') + "."]);
        const options = [];
        if (ETAT.argent >= 12000) options.push({ t: 'Payer le rachat : 12 000 €.', v: 'rachetee', effet: () => payer(12000), suite: () => [
          ['huissier', "Je lance la transaction."],
          ['?', "Un bip. Un deuxième. Le terminal imprime un ticket long comme un avant-bras."],
          ['huissier', "Transaction validée. Cote : 400. Madame, vous pouvez remonter vos meubles. Le serrurier vous laisse la nouvelle clé. Elle est incluse dans les frais."],
          ['odile', "Douze mille."],
          ...(C().sablier === 'tue' ? [['odile', "La Simone avait la radio, cette semaine. Ils ont parlé d'un banquier, place Plumereau. Mort sur les pavés, pendant un gala."], ['odile', "..."]] : []),
          ['odile', "Mercure. Où t'as trouvé douze mille euros en si peu de temps ?"],
          { qui: 'mercure', question: 'Elle attend la réponse. Elle la connaît peut-être déjà.', cle: 'odileSait', options: [
            { t: '« Des contrats. Je fais des choses pour des gens. »', v: 'verite', suite: [['odile', "Des choses."], ['odile', "Ça sent quoi, cet argent ?"], ['mercure', "..."], ['odile', "Bon. Je le prends, ton rachat. J'ai bien pris le reste, sans rien demander."]] },
            { t: '« Des concerts. Ça a bien marché, à Lille. »', v: 'mensonge', suite: [['odile', "Des concerts. Bon."], ['?', "Quand il ment, il regarde ses chaussures. Depuis qu'il a six ans. Il regarde ses chaussures."], ['odile', "Aide-moi à remonter la machine. Elle est lourde."]] }
          ] }
        ] });
        if (C().ivanka1 !== 'menace') options.push({ t: 'Appeler Ivanka. Sa fourrière, son réseau.', v: 'cachee', suite: [
          ['?', "Vingt minutes plus tard, une dépanneuse tous feux éteints tourne au coin de la tour 4."],
          () => C().ivanka1 === 'cafe' ? [['ivanka', "T'avais dit un café. C'est un déménagement. On en reparlera."]] : [['ivanka', "Mon numéro, c'était pour la dame de la Clio. Bon. Une mère, ça compte aussi."]],
          ['ivanka', "Bonjour, madame. On charge la machine à coudre en premier, c'est ce qui coûte le plus cher à remplacer. Les photos, on fait un deuxième voyage."],
          ['huissier', "Mademoiselle, ces biens sont saisis."],
          ['ivanka', "Ces biens sont en fourrière, maître. Fourrière Privée Indice, voilà le bon. Un bien en fourrière ne peut pas être saisi. Vous connaissez la loi mieux que moi."],
          ['huissier', "..."],
          ['huissier', "J'écrirai « biens non localisés ». Bonne journée, madame."],
          ['odile', "Et moi, je vais où ?"],
          ['ivanka', "Chez ma grand-mère, aux Prébendes. Elle a une chambre, une radio qui marche et des tomates qui poussent mal. Vous allez vous disputer. Ça lui fera du bien."]
        ] });
        options.push({ t: 'Sortir le Glock. Personne ne touche à ses affaires.', v: 'combat', suite: [
          ['?', "L'huissier lève les mains. Pas très haut. Il a l'habitude."],
          ['huissier', "Vous allez me tirer dessus pour une machine à coudre ? J'ai trois enfants, monsieur."],
          ['odile', "Mercure. Range ça."],
          ['odile', "RANGE ÇA."]
        ] });
        options.push({ t: 'La laisser partir au foyer. Pas de guerre ce soir.', v: 'foyer', suite: [
          ['odile', "C'est pas si mal, le foyer Article 12. Il y a la télé. Il paraît qu'ils passent des documentaires sur les animaux."],
          ['mercure', "Maman."],
          ['odile', "Je t'ai pas élevé pour que tu te battes avec un huissier sous la pluie."],
          ['mercure', "Je viens te voir quand ?"],
          ['odile', "Le dimanche. De deux heures à quatre heures. Apporte du pain, le leur est trop mou."]
        ] });
        l.push({ qui: 'mercure', question: 'La pluie sur la machine à coudre. Deux agents. Ta mère.', cle: 'odile', options });
        return l;
      }),
      code(() => {
        if (C().odile !== 'combat') { for (const a of R.mission.agentsQuinze || []) { a.faction = 'neutre'; a.retraite = true; a.ia = { mode: 'flane', t: 5, dir: 0, base: { x: a.x, y: a.y }, pause: 0 }; } return; }
        // Mercure dégaine le premier : les agents mettent une seconde et demie à comprendre, ta mère ne prend pas de balle,
        // et c'est une affaire de quartier (menace 1), pas une guerre (les renforts n'arrivent pas en masse)
        for (const a of R.mission.agentsQuinze || []) a.ia = { mode: 'combat', t: 0 };
        const h = R.mission.huissier; if (h) h.ia = { mode: 'fuit', t: 30, danger: { x: M.joueur.x, y: M.joueur.y } };
        if (R.mission.odile) R.mission.odile.invulnerable = true;
        M.treve = M.t + 1.6;
        fixerMenace(1);
      }),
      { type: 'eliminer', texte: 'Les agents dégainent. Règle ça.', si: () => C().odile === 'combat', cibles: [], ciblesMission: (mm) => mm.agentsQuinze || [], fuiteMax: 1600 },
      dialogue(() => {
        if (C().odile === 'combat') return [['odile', "Devant chez moi. Devant les voisins."], ['odile', "Je te reconnais plus, Mercure."], ['?', "Elle part vers le foyer, à pied, sous la pluie, sans la machine à coudre. Elle ne se retourne pas."]];
        choix('charte', true);
        const pourquoi = { rachetee: "Garde-la, toi. Maintenant qu'ils me revoient, ils vont revenir fouiller.", cachee: "Je vais pas emporter ça chez des gens que je connais pas. Prends-la.", foyer: "Au foyer, ils fouillent les sacs à l'entrée. Prends-la." }[C().odile] || "Prends-la.";
        return [
          ['odile', "Attends. Tiens."],
          ['?', "Elle sort une chemise cartonnée du carton « photos »."],
          ['odile', "C'est à Hélène. Elle me l'a laissée il y a trois ans, juste avant qu'ils la disent morte. Elle m'a dit : le jour où quelqu'un pose les bonnes questions, vous lui donnez ça."],
          ['odile', "Je sais pas si c'est toi, la bonne personne. " + pourquoi],
          ['?', "« Charte du Registre. Article 9 : Garde-fou. Rédacteur : l'Architecte. »"]
        ];
      })
    ],
    recompense: { argent: 0 },
    apres: () => { if (C().odile === 'cachee') relation('ivanka', 12); if (C().odile === 'combat') relation('ivanka', -10); },
    morale: () => ({ rachetee: 'Cote : 400. Le Marché appelle ça une réhabilitation. Il sait de nouveau où elle habite.', cachee: 'Une machine à coudre en fourrière, une chambre chez Baba Rada. Pour le Marché, ta mère n\'habite plus nulle part.', combat: 'Tu as sorti une arme devant chez elle. Elle est partie au foyer à pied, sans sa machine.', foyer: 'Foyer Article 12. Visites le dimanche, de deux heures à quatre heures. Apporte du pain.' }[C().odile] || '')
  },

  /* ======================================================================
     CHAPITRE III : La guerre des intérêts
     ====================================================================== */
  {
    id: 'tooBig', meteo: 'averse', titre: 'Too Big to Fail', chapitreNom: CH3, donneur: 'comptable', lieu: 'parvis', lettre: '$', requis: ['quinze'], resume: 'tes micros sont morts : qui savait ?',
    etapes: [
      appel('comptable', [
        ['comptable', "Tes trois micros du Siège. Ils les ont trouvés. Tous les trois, du premier coup, sans fouiller. Qui savait ?"],
        ['mercure', "L'Architecte. Moi."],
        ['comptable', "Et celui qui a prêté le badge."],
        ['mercure', "Fais pas ça."],
        ['comptable', "Je fais rien. Je fais l'inventaire."],
        ['comptable', "Ta mère ?"],
        ['mercure', "Elle est vivante."],
        ['comptable', "Bon."],
        ['comptable', "Autre chose. Ils sortent la flotte pour toi ce soir. Berlines, OPA, tout le parc. Pas de fusils : la direction veut des constats, pas des cadavres. Ils vont te rentrer dedans. Tiens quarante-cinq secondes : à 1 h 10, ils changent d'équipe. Convention collective."],
        ['comptable', "Après, tu disparais. Et chaque carrosserie que tu cabosses, c'est sur ta note. Pas sur la mienne."]
      ]),
      // une poursuite en voiture se joue en voiture : la flotte n'arrive qu'une fois Mercure au volant
      { type: 'voiture', texte: 'Prends une voiture, n\'importe laquelle (F) : la flotte arrive dès que tu es au volant.' },
      code(() => { const v = vehicule({ type: 'opa', ou: 'gare', dx: -300, dy: -40, ang: 0 }); const l = creer({ qui: 'liquidateur', x: v.x, y: v.y, invulnerable: true }); entrer(l, v); v.invulnerable = true; /* il revient dans trois missions : ce soir, il ne peut pas mourir */ v.alerte = true; v.ia = { mode: 'poursuite', role: 'percuter', hargne: 1.05 }; R.mission.liqV = v; notifier('Le Liquidateur', "L'OPA de tête n'a pas de chauffeur : c'est lui qui conduit. D'habitude, il envoie quelqu'un."); }),
      { type: 'survivre', duree: 45, menace: 3, sansTir: true, texte: 'Tiens 45 secondes. Ils ne tirent pas, ils percutent : roule, coupe par les ruelles, ou terre-toi dans un parking.' },
      code(() => { const v = R.mission.liqV; if (v) { v.ia = { mode: 'fuite' }; v.alerte = false; } notifier('Au passage', "L'OPA du Liquidateur décroche et te double sans tirer. À son rétroviseur pend un bracelet d'hôpital. Un bracelet d'enfant.", { duree: 6500 }); /* 1 h 10 : la relève. La flotte rentre au dépôt, il ne reste qu'une berline avec ton signalement */ effacerMenace(); fixerMenace(1); differer(1.5, () => notifier('1 h 10', 'Relève de la Conformité. La flotte rentre au dépôt. Il reste une berline de la nouvelle équipe, avec ton signalement.', { duree: 6000 })); }),
      { type: 'semer', texte: 'Sème la berline de la relève : une ruelle, un parking, et elle te perd.' }
    ],
    recompense: { argent: 3000 },
    morale: 'Toute une flotte pour un seul homme. Quelque part, quelqu\'un a signé la note de carburant.'
  },
  {
    id: 'deuxCerveaux', meteo: 'orage', titre: 'Les deux cerveaux', chapitreNom: CH3, donneur: 'architecte', lieu: 'qg', lettre: 'A', requis: ['tooBig'], resume: 'la mémoire du Marché, à l\'Entrepôt Bertin', aPied: true,
    proteger: ['architecte'],
    etapes: [
      dialogue(() => [
        ['architecte', "Les micros sont morts. On change d'échelle. L'Entrepôt Bertin, rive nord : c'est là que le Marché range sa mémoire. Chaque cote, chaque calcul, chaque nuit depuis trois ans."],
        ['architecte', "On la copie. Avec ça, on sait ce qu'il va faire avant qu'il le fasse. Toi, tu tiens la porte. Moi, je tape."],
        ['mercure', "Au Siège, ils ont parlé de l'auteur du code. Celui qui vit à Tours."],
        ['architecte', "J'ai entendu."],
        ...(C().charte ? [['mercure', "La Charte que ma mère m'a donnée. Article 9, le Garde-fou. En bas, c'est marqué : l'Architecte."]] : [['mercure', "Et ?"]]),
        ['architecte', "Plus tard."],
        ['mercure', "Tu dis tout le temps plus tard."],
        ['architecte', "Là, j'ai besoin que tu conduises, et moi de penser à autre chose. Prends le volant."]
      ]),
      { type: 'compagnon', qui: 'architecte' },
      { type: 'aller', cible: 'entrepot', texte: 'L\'Entrepôt Bertin, rive nord, avec l\'Architecte.', rayon: 40 },
      { type: 'pirater', ou: { lieu: 'entrepot', dy: 0 }, duree: 40, texte: 'L\'Architecte copie la mémoire du Marché. Tiens la porte jusqu\'à la fin du transfert.',
        vagues: [[{ qui: 'garde', ou: 'entrepot', dx: -200, dy: 40 }, { qui: 'garde', ou: 'entrepot', dx: 200, dy: 40 }], [{ qui: 'gardeLourd', ou: 'entrepot', dx: -180, dy: 60 }, { qui: 'garde', ou: 'entrepot', dx: 150, dy: 50 }, { qui: 'garde', ou: 'entrepot', dx: 0, dy: 90 }], [{ qui: 'garde', ou: 'entrepot', dx: -120, dy: 70 }, { qui: 'garde', ou: 'entrepot', dx: 120, dy: 70 }, { qui: 'gardeLourd', ou: 'entrepot', dx: 0, dy: 110 }]] },
      code(() => { const a = R.compagnons.architecte; const l = creer({ qui: 'liquidateur', ou: 'entrepot', dx: 120, dy: 50, invulnerable: true }); R.mission.liq = l; l.ia = { mode: 'immobile', regarde: a ? { x: a.x, y: a.y } : null }; if (a) { if (a.vehicule) sortir(a); a.aTerre = true; a.invulnerable = true; a.pv = Math.max(1, a.pv * 0.3); } for (const p of M.persos) if (p.mission && p !== l && (p.faction === 'ennemi' || p.faction === 'cac40') && !p.mort) { p.faction = 'neutre'; p.retraite = true; p.ia = { mode: 'flane', t: 5, dir: 0, base: { x: p.x, y: p.y }, pause: 0 }; } }),
      dialogue([
        ['?', "Les gardes reculent d'un coup, comme sur un signal. Entre deux rayonnages, un homme en manteau long. Il ne court pas."],
        ['liquidateur', "Monsieur l'Architecte. Vous n'êtes pas sur ma liste. Vous n'êtes sur aucune liste, d'ailleurs. C'est rare. Il n'est pas prévu que vous mouriez ce soir."],
        ['?', "Une détonation. Une seule. Dans la hanche. L'Architecte tombe sur le quai de chargement."],
        ['liquidateur', "Seulement que vous ne finissiez pas."],
        ['mercure', "Et moi ?"],
        ['liquidateur', "Vous êtes sur une liste. Pas encore la mienne."]
      ], { sansBandes: false }),
      code(() => { const l = R.mission.liq; if (l) { l.ia = { mode: 'aller', cible: { x: l.x + 400, y: l.y } }; l.invisible = false; differer(2.5, () => { if (l) l.invisible = true; }); } }),
      { type: 'reveiller', qui: 'architecte', duree: 35, texte: 'L\'Architecte saigne sur le quai. Relève-le : E.', echec: 'L\'Architecte s\'est vidé de son sang sur le quai de chargement. La clé est restée dans sa main.' },
      { type: 'aller', cible: 'clinique', texte: 'Emmène-le à la Clinique du Rebond. Vite, et sans secousses.', vehicule: true, rayon: 40 },
      dialogue(() => [
        ['?', "Parking de la Clinique du Rebond. L'Architecte a gardé la main crispée sur sa poche pendant tout le trajet."],
        ['architecte', "La clé. Poche gauche. La copie est passée. Presque toute."],
        ['mercure', "Ils nous attendaient."],
        ['architecte', "Quelqu'un leur a donné l'entrepôt, l'heure, et ma manie de passer par le quai. Ça fait beaucoup pour un hasard."],
        ['mercure', "L'auteur du code. Maintenant."],
        ['architecte', "Le moteur, c'est moi. Hélène faisait la sécurité. Le calcul, la cote, c'est moi."],
        ['architecte', "Et l'article 9. Le Garde-fou. La fonction qui déprécie. Je l'ai écrite pour des types qui empruntaient quatre-vingts euros et qui ne rendaient jamais."],
        ...(C().charte ? [['architecte', "Tu le savais. « L'Architecte », en bas de la Charte. Tu m'as laissé le dire quand même."]] : []),
        ['architecte', "Ils ont gardé ma fonction et changé un seul chiffre. Le poids de la solidarité : de 0,6 à 0. Une ligne."],
        ['mercure', "Et tu me dis ça maintenant. Avec un trou dans la hanche."],
        ['architecte', "Je te le dis pendant que j'ai peur, gamin. Après, je redeviendrai malin."],
        ...(C().aveuArchi === 'dit' ? [['architecte', "Toi, t'as dit la tienne sur le canapé. Sans qu'on te tire dessus. T'es meilleur que moi, là-dessus. Seulement là-dessus."]] : []),
        ['?', "Deux brancardiers arrivent. Le premier scanne le poignet de l'Architecte avant de le toucher. L'écran reste vide. Il scanne celui de Mercure à la place. Le brancard se met à rouler."]
      ]),
      { type: 'compagnon', qui: 'architecte', part: true, vers: 'clinique' }
    ],
    recompense: { argent: 4000, relations: { architecte: 12 } },
    morale: 'Vingt lignes écrites pour des lunettes à quatre-vingts euros. Ils s\'en servent pour vider des tours entières.'
  },
  {
    id: 'contreMarche', meteo: 'averse', titre: 'Mercure contre le marché', chapitreNom: CH3, donneur: 'comptable', lieu: 'parvis', lettre: '$', requis: ['deuxCerveaux'], resume: 'une OPA sur ta tête',
    etapes: [
      dialogue([
        ['radio', "Radio Dividende, flash marchés. Tours Performance lance une offre publique d'achat sur l'actif Mercure, vingt-six ans, ancien président de l'association Débrouillez-vous."],
        ['radio', "Prime de deux cent cinquante mille euros, versée à la livraison de l'actif, en l'état. La Conformité rappelle que la prime est imposable."],
        ['radio', "Le titre Mercure perd quarante pour cent à l'ouverture. Tout de suite, la météo, offerte par Indice : pluie."],
        ['comptable', "Ancien président de l'association. Ils auraient pu dire « individu dangereux ». Ils ont choisi ça."],
        ['comptable', "Ils veulent que les gens se posent la question. À Rabelais, ils se la posent déjà."],
        ['comptable', "« En l'état », ça veut dire vivant. Un actif abîmé se revend moins bien. Ils tireront pas : ils vont te rentrer dedans jusqu'à ce que tu sortes de ta caisse. Alors tu sors pas. L'offre expire dans une minute. Roule."]
      ], { sansBandes: true, enRoulant: true, distance: true }),
      { type: 'voiture', texte: 'Prends une voiture (F) : ils te veulent vivant, ils vont te percuter.' },
      { type: 'survivre', duree: 60, menace: 3, sansTir: true, texte: 'Ta tête vaut 250 000 €, vivante. Ils percutent sans tirer : tiens 60 secondes, ne sors pas de ta voiture.' },
      code(() => { effacerMenace(); fixerMenace(1); differer(1.2, () => notifier('Radio Dividende', 'L\'offre sur l\'actif Mercure expire sans livraison. Une seule berline garde le dossier ouvert.', { de: 'Radio Dividende', duree: 6000 })); }),
      { type: 'semer', texte: 'L\'offre a expiré. Sème la dernière berline : une ruelle, un parking.' }
    ],
    recompense: { argent: 6000 },
    apres: () => notifier('Radio Dividende', "Tours Performance retire son offre sur l'actif Mercure, faute de livraison. L'actif reste sous surveillance. Prochain point à 4 h 15.", { de: 'Radio Dividende', duree: 8000 }),
    morale: 'Deux cent cinquante mille euros, imposables. Vingt fois le rachat de ta mère.'
  },
  {
    id: 'conseil', meteo: 'pluie', titre: 'Le conseil d\'administration', chapitreNom: CH3, donneur: 'architecte', lieu: 'clinique', lettre: 'A', requis: ['contreMarche'], resume: 'le Président, en personne', aPied: true,
    etapes: [
      dialogue([
        ['?', "Clinique du Rebond. L'Architecte a une perfusion dans le bras et la télécommande de la télé démontée sur le ventre."],
        ['architecte', "Le Conseil se réunit au Siège ce soir. Daubrac sera là. Le Président. En personne, ce qui n'arrive jamais."],
        ['mercure', "Et tu viens pas ?"],
        ['architecte', "J'ai un trou dans la hanche et une perfusion à quarante euros de l'heure. Je reste ici, à coûter cher."],
        ['architecte', "Il va te parler. Ne le laisse pas parler trop longtemps. Moi, je l'ai laissé parler un an."],
        ['mercure', "Un an ?"],
        ['architecte', "Va. Il est ponctuel."]
      ]),
      { type: 'aller', cible: { t: [145, 164] }, texte: 'Le Siège Hors-Normes, avenue de la Cote. Cette fois, par la grande porte.', rayon: 40 },
      { type: 'vagues', texte: 'La sécurité du Conseil. Ils ne discutent pas.', vagues: [
        [{ qui: 'garde', t: [141, 170] }, { qui: 'garde', t: [150, 170] }, { qui: 'gardeLourd', t: [146, 176] }],
        [{ qui: 'garde', t: [141, 176] }, { qui: 'garde', t: [151, 176] }, { qui: 'agent', t: [146, 162] }, { qui: 'agent', t: [140, 162] }],
        [{ qui: 'gardeLourd', t: [142, 172] }, { qui: 'gardeLourd', t: [150, 172] }]
      ] },
      code(() => { R.mission.pres = creer({ qui: 'president', t: [146, 175], invulnerable: true, ia: { mode: 'immobile' }, arme: null }); }),
      { type: 'aller', cible: { t: [146, 173] }, texte: 'Entre dans la salle du Conseil, à pied. Il t\'attend.', aPied: true, rayon: 20 },
      dialogue([
        ['?', "Salle du Conseil. Une table pour vingt, un seul homme. Il a retiré sa veste et roulé ses manches, comme quelqu'un qui va faire la vaisselle."],
        ['president', "Mercure. Asseyez-vous. Vous avez cassé pour quarante mille euros de matériel pour me voir. J'avais un créneau mardi."],
        ['president', "Un café ? Il est à deux euros, même pour moi. La machine ne fait pas d'exception. C'est ce que j'aime chez elle."],
        ['mercure', "La pluie. La liste du 15. C'est toi."],
        ['president', "C'est un tableau. Je le lis. Mais je vais vous répondre. Vous méritez mieux qu'un communiqué."],
        ['president', "Il y a dix ans, une banquière de la rue Nationale vous aurait refusé un prêt. À cause de votre prénom, et de votre adresse. Le Marché ne connaît ni l'un ni l'autre."],
        ['president', "Avant lui, le cousin d'un adjoint avait un logement et votre mère attendait. Plus de piston, plus de passe-droits. Les impayés ont baissé de moitié."],
        ['president', "Vous voulez revenir aux humains ? Les humains notaient déjà. Ils notaient mal, et ils appelaient ça du flair."],
        ['mercure', "Et le 15 ? Quatre cent douze personnes sur le trottoir ?"],
        ['president', "Quatre cent douze en une nuit, oui. Avant le Marché, il y en avait autant chaque mois, au hasard des huissiers, et personne ne les comptait. Je ne dis pas que c'est juste. Je dis que c'est compté."],
        ['president', "J'ai dirigé un hôpital, vous savez. J'ai fermé les urgences un mardi de février. J'ai pleuré dans ma voiture, sur le parking du personnel. Et je suis remonté signer."],
        ['mercure', "T'as fini ?"],
        ['president', "Presque. Votre ami l'Architecte faisait très bien ce genre de calcul. Quand il travaillait pour nous."],
        ['mercure', "Il a jamais bossé pour vous."],
        ['?', "Le Président fait glisser une feuille sur la table. Une fiche de paie. Tours Performance, mission de conseil. Nom : effacé à la demande de l'intéressé. Fonction : architecte. 9 000 euros."],
        ['president', "Neuf mille par mois, pendant un an. Il voulait corriger le Marché de l'intérieur. Il n'a rien corrigé. Il a appris. Comme vous, à Lille."],
        ['president', "Puisqu'on parle de signatures. Il y a trois ans, un jeune président d'association a signé une cession. J'en ai la copie, dans ce tiroir."],
        ['president', "Je ne m'en servirai pas. Je n'ai pas besoin de vous faire honte. Et la radio s'en occupe très bien."],
        ['?', "Il ne sourit pas. Il est trop poli pour ça."],
        ['president', "Nous sommes tous notés, Mercure. Moi aussi. Ma cote baisse depuis six mois : le Marché trouve que je coûte cher. Il n'a pas tort."],
        ['president', "Un jour, un tableau me remplacera. Je le sais, et je reste. C'est la différence entre nous. Vous, vous prenez le train de 6 h 02."],
        { qui: 'president', question: 'Il pousse une carte sur la table. « Tours Performance. Direction de la Conformité. Bureau 15. » Au dos, à la main : « Venez travailler avec nous. »', cle: 'president', options: [
          { t: 'Prendre la carte. L\'écouter jusqu\'au bout.', v: 'ecoute', suite: [
            ['president', "Vous connaissez la rue, la nuit, les gens qui n'ouvrent pas leur courrier. Nous connaissons les tableaux. Ensemble, on rendrait la machine plus douce."],
            ['president', "Personne ne vous demande d'y croire. On vous demande de conduire. Vous conduisez bien, d'après nos caméras."],
            ['mercure', "Je vais réfléchir."],
            ['president', "Vous réfléchirez. Tout le monde réfléchit. Gardez la carte, elle n'expire pas."]
          ] },
          { t: 'Déchirer la carte.', v: 'refus', suite: [
            ['?', "Mercure déchire la carte en deux. Puis en quatre. Il laisse les morceaux sur la table."],
            ['president', "Ce n'est rien. On les commande par cinq cents, c'est plus économique."]
          ] }
        ] },
        ['?', "Un panneau s'ouvre dans la boiserie. Le Président ramasse ses dossiers, sa veste, sa tasse. Il éteint la lumière en sortant. Dehors, les sirènes commencent."]
      ]),
      code(() => { const p = R.mission.pres; if (p) p.invisible = true; }),
      { type: 'menace', niveau: 3 },
      { type: 'semer' }
    ],
    recompense: { argent: 7000 },
    morale: 'Il ne t\'a pas menti une seule fois. Il a seulement choisi dans quel ordre te dire les choses.'
  },
  {
    id: 'chambre15', meteo: 'bruine', titre: 'Chambre 15', chapitreNom: CH3, donneur: 'architecte', lieu: 'clinique', lettre: 'A', requis: ['conseil'], resume: 'l\'Architecte, à la clinique', aPied: true,
    etapes: [
      code(() => { const p = pl({ lieu: 'clinique', dx: 18, dy: -6 }); const b = creer({ qui: 'architecte', x: p.x, y: p.y, faction: 'civil', arme: null, ia: { mode: 'immobile' } }); b.allonge = true; R.mission.lit = b; }),
      dialogue(() => {
        const l = [
          ['?', "Clinique du Rebond, chambre 15, deux heures du matin. La perfusion goutte à quarante euros de l'heure. Awa, l'infirmière de nuit, scanne le poignet de l'Architecte avant de changer la poche."],
          ['awa', "Toujours rien. La machine ne sait pas quoi vous refuser, alors vous avez droit à la poche. Le monsieur de la 16 est à deux cent quatre-vingts. Lui, il a eu du sérum physiologique et mes excuses."],
          ['?', "Elle se tient les reins en se relevant."],
          ['awa', "Dix minutes. Après, la chambre passe en tarif nuit, et je dois noter les visites. La nuit, je note mal."],
          ['architecte', "Il t'a montré ma fiche de paie."],
          ['mercure', "Neuf mille."],
          ['architecte', "Par mois. Pendant douze mois. Je croyais qu'on pouvait corriger un poids de l'intérieur. On ne corrige rien de l'intérieur. On s'habitue."],
          ['architecte', "Au bout de trois mois, je trouvais leurs tableaux élégants. Au bout de six, je déjeunais avec eux. J'ai démissionné le jour où j'ai ri à une de leurs blagues."],
          ['architecte', "Il t'a dit autre chose. Il dit toujours autre chose."]
        ];
        if (C().aveuArchi === 'dit') return l.concat([
          ['mercure', "Il a la copie de ma signature. Dans un tiroir."],
          ['architecte', "Évidemment. Il range tout. C'est un homme d'ordre."],
          ['architecte', "On a vendu la même chose, gamin. Toi soixante mille, pour ta mère. Moi cent huit mille, pour rester dans la pièce."],
          ['?', "La perfusion goutte. Dans le couloir, un chariot passe sans s'arrêter."]
        ]);
        return l.concat([{ qui: 'mercure', question: 'L\'Architecte attend. Il a la tête de quelqu\'un qui connaît déjà la réponse et qui espère se tromper.', cle: 'aveuChambre', options: [
          { t: '« Il a la copie de la cession. C\'est moi qui ai signé. »', v: 'dit', effet: () => { choix('aveuArchiAvant', C().aveuArchi); choix('aveuArchi', 'dit'); }, suite: () => [
            ['architecte', "..."],
            ['architecte', "Hélène."],
            ['architecte', "Trois ans que je la traite de traîtresse. Tous les soirs, en baissant le rideau, à voix haute. Et c'était toi. Assis sur mon canapé."],
            ...(C().aveuArchiAvant === 'ment' ? [['architecte', "Un label à Paris. Je savais que tu mentais. Je croyais que c'était pour une fille."]] : []),
            ['architecte', "Va-t'en. Reviens demain. Ou dans un an, je sais pas."],
            ['?', "Il se tourne vers le mur. La perfusion continue de goutter, à quarante euros de l'heure."]
          ] },
          { t: '« Et toi ? Un an chez eux, et tu me fais la morale ? »', v: 'accuse', suite: [['architecte', "Oui. Je te fais la morale. C'est tout ce qui reste aux vieux qui ont eu tort."], ['architecte', "Et t'as pas répondu. Je le connais, ce silence-là. Je l'ai pratiqué pendant un an."]] },
          { t: '« Rien. Il a parlé de toi, c\'est tout. »', v: 'tait', suite: [['architecte', "D'accord."], ['?', "Il ferme les yeux. Il ne dort pas. Ses doigts tapent sur le drap, comme sur un clavier."]] }
        ] }]);
      }),
      code(() => { if (C().aveuChambre === 'dit') relation('architecte', -5); })
    ],
    recompense: { argent: 0 },
    morale: () => ({ dit: 'Tu l\'as dit à un homme qui ne pouvait pas partir. Il s\'est tourné vers le mur. C\'est tout ce qu\'il pouvait faire.', accuse: 'Il a posé son secret sur la table. Tu lui as renvoyé le sien. Le tien est resté dans ta poche.', tait: 'Il a mis ses neuf mille sur la table. Tu as gardé ta signature. La perfusion a continué.' }[C().aveuChambre] || 'Deux hommes dans une chambre à quarante euros de l\'heure, qui ont vendu la même chose à des prix différents.')
  },

  /* ======================================================================
     CHAPITRE IV : La trahison
     ====================================================================== */
  {
    id: 'trahison', meteo: 'bruine', titre: 'Le prix de la trahison', chapitreNom: CH4, donneur: 'architecte', lieu: 'qg', lettre: 'A', requis: ['chambre15'], resume: 'qui nous a vendus ?', aPied: true,
    etapes: [
      dialogue(() => [
        ['?', "Garage 15. L'Architecte est rentré de la clinique avec une canne qu'il refuse d'utiliser. Il a passé la nuit dans la copie de l'Entrepôt."],
        ...(C().aveuChambre === 'dit' ? [['architecte', "On ne parle pas de la clinique. Pas ce soir. Ce soir, on parle de ça."]] : []),
        ['architecte', "Le Conseil savait pour les micros avant qu'on les pose. Un informateur. Pas de nom, un numéro. Le même jour, ce numéro a fait valider un rachat de cote."],
        ['architecte', "Malika. La mère de Sacha. Deux cent quatre-vingt-dix le 13 au matin. Quatre cents le 13 au soir. Deux jours avant le camion."],
        ['mercure', "..."],
        ['architecte', "Le badge, l'heure, le garage. Il a tout donné. Comment on appelle quelqu'un qui vend ses amis pour sauver sa mère ?"],
        ...(C().aveuArchi === 'dit' ? [['architecte', "..."], ['architecte', "Non. Je sais comment on l'appelle. Pardon."]] : [['mercure', "On l'appelle Sacha. C'est son prénom."]]),
        ['architecte', "Il conduit le Président, maintenant. Il dort chaque nuit ailleurs. Si quelqu'un sait où, c'est la Duchesse. Rue de la Fuye."]
      ]),
      code(() => { M.persos = M.persos.filter((p) => p.nomme !== 'duchesse'); R.mission.duch = creer({ qui: 'civil', nom: 'La Duchesse', look: 'ivanka', t: [223, 88], ia: { mode: 'immobile' } }); R.mission.duch.nomme = 'duchesse'; R.mission.duch.look = { ...R.mission.duch.look, corps: '#0d0e10', cheveux: '#5c5850', accent: '#3dff6b', talons: 1 }; }),
      { type: 'aller', cible: { t: [223, 88] }, texte: 'Rue de la Fuye. Trouve la Duchesse, à pied.', aPied: true, rayon: 22 },
      dialogue([
        ['duchesse', "Mercure. Le seul homme du quartier qui me regarde dans les yeux. Et encore, c'est parce qu'il cherche quelqu'un derrière moi."],
        ['mercure', "Sacha."],
        ['duchesse', "Le petit Sacha. Il vient le mardi, il paie une heure, il touche personne. Il parle. De sa mère, de toi. Il dit que c'est toi qui lui as appris à voler des voitures."],
        ['duchesse', "Il dit que de vous deux, c'était toi le plus doué. Il le dit pas comme un compliment."],
        ['duchesse', "Ce soir, il dort chez sa mère. Tour 4. Il a peur de dormir ailleurs. Il paie toujours ses dettes, ce garçon. C'est ça qui le perdra."],
        { qui: 'duchesse', question: 'Elle attend. Dans cette rue, une adresse, ça se paie. Elle ne fait pas semblant du contraire.', cle: 'duchesse', options: [
          { t: 'Lui donner 500 €.', v: 'paye', effet: () => payer(500), suite: [['duchesse', "Les filles mangeront chaud cette semaine."], ['duchesse', "Et merci de pas avoir fait semblant que c'était gratuit. Les hommes font toujours semblant."]] },
          { t: '« Je te revaudrai ça. »', v: 'dette', suite: [['duchesse', "Ils disent tous ça. Je t'inscris. Ma liste est plus longue que celle du Conseil, et moi, je relance en personne."]] }
        ] }
      ]),
      { type: 'aller', cible: 'cite', texte: 'Cité Rabelais, tour 4. Encore une fois.', rayon: 80 },
      { type: 'eliminer', texte: 'Sacha et ses gardes du corps, au pied de la tour 4. Mets-le à genoux, ou pas.', fuiteMax: 1400,
        cibles: [{ qui: 'sacha', ou: 'cite', dy: 4, jamaisFuir: true, pv: 160, genou: 0.2, finGenou: true }],
        gardes: [{ qui: 'garde', ou: 'cite', dx: -30, dy: -10 }, { qui: 'garde', ou: 'cite', dx: 30, dy: -10 }, { qui: 'gardeLourd', ou: 'cite', dx: 0, dy: -30 }, { qui: 'garde', ou: 'cite', dx: 50, dy: 20 }] },
      dialogue(() => (sacha() && !sacha().mort ? [
        ['?', "Sacha est à terre, adossé au pied de la tour 4, là où il y avait le toboggan. Au troisième, une fenêtre s'allume. Malika regarde."],
        ...(C().odile === 'rachetee' ? [['?', "Sur le même palier, chez Odile, la lumière s'allume aussi."]] : []),
        ['sacha', "Attends. Attends, attends. Je sais pourquoi t'es là. Je sais."],
        ['mercure', "Pourquoi ?"],
        ['sacha', "Non mais tu crois que j'ai choisi ? Ma daronne était à deux cent quatre-vingt-dix, frère. Le 15, ils venaient pour elle aussi. Même matin que ta mère. Même camion."],
        ['sacha', "Ils m'ont proposé de racheter sa cote contre ce que je savais. J'ai donné l'Architecte, le garage, l'heure des micros. Le tien, je l'ai pas donné. Ils l'avaient déjà."],
        ['sacha', "Et tu sais ce que je me suis dit ? Mercure l'aurait fait. Il l'a déjà fait. Toute la cité sait qui était président de l'asso. On en parle juste pas."],
        ['sacha', "La pince à démarrer, c'est toi qui me l'as montrée. J'avais douze ans. T'as dit : on prend que ce qui sert à rentrer chez soi."],
        ['?', "La pluie coule sur le canon. Pour une fois, Sacha te regarde dans les yeux."],
        { qui: 'mercure', question: 'Au troisième, Malika regarde. Elle ne crie pas. Elle attend de voir ce que tu vas faire de son fils.', cle: 'sacha', options: [
          { t: 'Tirer.', v: 'tue', effet: () => { ETAT.conscience.cibles++; const p = sacha(); if (p) { p.genou = 0; p.invulnerable = false; tuer(p, M.joueur, 'balle'); } }, suite: () => [['?', "Un coup. Au troisième, la fenêtre s'éteint. Personne ne descend."], ...(C().odile === 'rachetee' ? [['?', "Chez Odile, la lumière reste allumée jusqu'au matin."]] : [])] },
          { t: 'Baisser l\'arme.', v: 'epargne', effet: () => { ETAT.conscience.epargnes++; relation('ivanka', 6); const p = sacha(); if (p) { p.genou = 0; p.agenou = false; p.invulnerable = false; p.faction = 'neutre'; p.epargne = true; p.retraite = true; p.ia = { mode: 'flane', t: 5, dir: 0, base: { x: p.x, y: p.y }, pause: 0 }; } }, suite: () => [['mercure', "Remonte voir ta mère."], ['sacha', "..."], ['sacha', "Je te dois une porte. Celle de service, à la Tour Indice. Je l'ai ouverte au Président cent fois. Le soir où t'y vas, je l'ouvre."], C().odile === 'rachetee' ? ['sacha', "Et ta mère. S'ils montent un jour chez elle, je suis sur le palier. Le palier, c'est à moi."] : ['sacha', "Et je rends la voiture. Elle sent le neuf. Je supporte plus l'odeur."]] },
          { t: 'Lui donner 3 000 € pour partir avec elle. Loin.', v: 'parti', effet: () => { payer(3000); ETAT.conscience.epargnes++; const p = sacha(); if (p) { p.genou = 0; p.agenou = false; p.invulnerable = false; p.faction = 'neutre'; p.epargne = true; p.retraite = true; p.ia = { mode: 'flane', t: 5, dir: 0, base: { x: p.x, y: p.y }, pause: 0 }; } }, suite: [['sacha', "Trois mille ? Non mais attends. C'est assez pour Marseille, avec elle ?"], ['mercure', "C'est assez pour que je te revoie jamais."], ['?', "À l'aube, la voiture neuve n'est plus en bas de la tour 4. Malika a laissé ses plantes vertes sur le palier, avec un mot pour Odile."]] }
        ] }
      ] : (choix('sacha', 'tue'), ETAT.conscience.cibles++, [['?', "Sacha est mort au pied de la tour où il a grandi, là où il y avait le toboggan. Il n'a rien eu le temps de dire. Au troisième, une fenêtre reste allumée toute la nuit."]])))
    ],
    recompense: { argent: 3500 },
    morale: () => ({ tue: 'Il avait vendu ses amis pour sa mère. Tu as vendu une ville pour la tienne. Au troisième, la fenêtre s\'est éteinte.', epargne: 'Tu l\'as renvoyé chez sa mère avec ce qu\'il a fait. Toi, ça fait trois ans que tu vis avec.', parti: 'Trois mille euros pour ne plus jamais voir ta propre histoire sur la figure de quelqu\'un d\'autre.' }[C().sacha] || '')
  },
  {
    id: 'liquidateur', meteo: 'pluie', titre: 'Le Liquidateur', chapitreNom: CH4, donneur: 'liquidateur', lieu: 'parkingHalles', lettre: 'L', requis: ['trahison'], resume: 'il te donne rendez-vous', aPied: true,
    etapes: [
      appel('liquidateur', [
        ['liquidateur', "Mercure. Parking des Halles, niveau moins un. Seul. Les témoins font des dossiers."],
        ['mercure', "Et si je viens pas ?"],
        ['liquidateur', "Ils m'ont remplacé ce matin par un abonnement de drones. On m'a laissé une dernière position, à titre gracieux. Vous."],
        ['liquidateur', "Si je la solde, ma mutuelle court jusqu'en juin. Venez. Ou je viendrai."]
      ]),
      { type: 'aller', cible: 'parkingHalles', texte: 'Le parking des Halles, niveau moins un. Seul.', rayon: 50 },
      code(() => { for (const p of Object.values(R.compagnons)) if (p) { p.ia.attendre = true; } R.mission.boss = creer({ qui: 'liquidateur', ou: 'parkingHalles', dx: 60, jamaisFuir: true, genou: 0.15 }); R.mission.boss.jamaisFuir = true; }),
      dialogue([['liquidateur', "Marc Vautrin. Nous n'avions pas été présentés. Vingt-deux ans de maison. Pot de départ ce matin, à 9 h, avec des chips. Ouverture de la position."]], { sansBandes: true }),
      code(() => {}, (m) => { const b = m.boss; return !b || b.agenou || b.mort; }),
      dialogue(() => (R.mission.boss && R.mission.boss.mort ? (choix('liquidateur', 'tue'), ETAT.conscience.cibles++, [['?', "Le Liquidateur est mort sur le béton, dans l'huile de vidange, sans un mot. Dans la poche de son manteau, un téléphone vibre. « Lison ». Personne ne décroche."]]) : [
        ['liquidateur', "Fin de position."],
        ['?', "Son téléphone vibre dans la poche du manteau. Il ne le sort pas. L'écran éclaire la doublure : « Lison »."],
        ['liquidateur', "Ma fille. Neuf ans. Dialyse le mardi, le jeudi, le samedi, à la Clinique du Rebond. Payée par la mutuelle du Conseil. Jusqu'à ce matin."],
        ['liquidateur', "Le bracelet, à mon rétroviseur. C'est le sien. Le premier."],
        ['liquidateur', "Cinq mille euros le trimestre. Je ne vous demande rien. Je vous donne le prix. C'est une habitude de métier."],
        { qui: 'mercure', question: 'Le Liquidateur, à genoux dans l\'huile de vidange. Le téléphone vibre toujours.', cle: 'liquidateur', options: [
          { t: 'Finir le travail.', v: 'tue', effet: () => { ETAT.conscience.cibles++; }, suite: [['liquidateur', "Position soldée."], ['?', "Dans son carnet, trois cent douze noms. Chacun avec une date, et une petite fleur dessinée au stylo. Le sien n'y est pas. Tu ne l'écris pas."]] },
          { t: 'Le laisser partir.', v: 'epargne', effet: () => { ETAT.conscience.epargnes++; }, suite: [['liquidateur', "Mauvais placement. Je n'oublie jamais un créancier."], ['?', "Il se relève et décroche en marchant vers la sortie. À voix basse. Tu n'entends que « oui » et « bientôt »."]] },
          { t: 'Le laisser partir. Et payer trois mois de dialyse : 5 000 €.', v: 'dialyse', effet: () => { payer(5000); ETAT.conscience.epargnes++; }, suite: [['liquidateur', "..."], ['?', "Il compte les billets. Deux fois. Puis il décroche."], ['liquidateur', "Oui, ma puce. Papa arrive. Non. Pas fâché."], ['liquidateur', "Vous venez d'acheter quelque chose qui n'est pas à vendre. Je ne sais pas encore quoi. Je vous le dirai."]] }
        ] }
      ])),
      code(() => { const b = R.mission.boss; if (!b) return; b.genou = 0; if (C().liquidateur === 'tue') { b.invulnerable = false; tuer(b, M.joueur, 'balle'); } else { b.agenou = false; b.invulnerable = true; b.faction = 'neutre'; b.retraite = true; b.ia = { mode: 'flane', t: 5, dir: 0, base: { x: b.x, y: b.y }, pause: 0 }; } for (const p of Object.values(R.compagnons)) if (p) p.ia.attendre = false; })
    ],
    recompense: { argent: 5000 },
    morale: () => ({ tue: 'Il est mort dans un parking, en manteau. Ils l\'avaient remplacé le matin même par un abonnement. Le téléphone a vibré longtemps.', epargne: 'Tu l\'as laissé partir sans sa mutuelle. Il est vivant. Sa fille a dialyse jeudi.', dialyse: 'Cinq mille euros pour une enfant que tu n\'as jamais vue. Tu ne sais pas ce que tu as acheté. Lui non plus.' }[C().liquidateur] || '')
  },
  {
    id: 'personne', meteo: 'orage', titre: 'Personne ne quitte le marché', chapitreNom: CH4, donneur: 'fantome', lieu: 'qg', lettre: 'F', requis: ['liquidateur'], resume: 'l\'Architecte a disparu', aPied: true,
    etapes: [
      dialogue(() => {
        const c2 = deuxiemeCible(); choix('secondeCible', c2);
        const l = [
          ['?', "Le Garage 15 est ouvert, la bâche arrachée. Sur le canapé, la casquette de l'Architecte, posée à l'endroit, comme par quelqu'un qui allait revenir."],
          ['?', "Ton téléphone sonne. Numéro masqué. Derrière la voix, la pluie sur la vitre d'une cabine."],
          ['fantome', "Ils ont pris l'Architecte. Entrepôt Bertin. Ils veulent savoir ce qu'il a copié, et où il l'a mis. Après, la Loire. Tu as..."],
          ['?', "Coupé."]
        ];
        if (c2 === 'odile') l.push(['?', "Le téléphone vibre encore. Le fixe de ta mère, cité Rabelais. La ligne est revenue avec le rachat."], ['odile', "Mercure ? Il y a des agents dans l'escalier. Ils disent que ma cote est « à vérifier ». J'ai fermé à clé."], ['odile', "Ils rigolent, derrière la porte. J'ai poussé la machine à coudre devant. Elle pèse quatorze kilos. Ça va les occuper un moment."]);
        if (c2 === 'ivanka') l.push(['?', "Le téléphone vibre encore. Ivanka."], ['ivanka', C().vivreIvanka ? "Deux voitures noires en bas de chez nous. Ils montent. Ils ont mon nom sur une tablette, je l'ai vu de la fenêtre." : "Deux voitures noires en bas des Prébendes. Ils montent. Ils ont mon nom sur une tablette, je l'ai vu de la fenêtre."], C().odile === 'cachee' ? ['ivanka', "Ta mère est dans la chambre du fond avec Baba. Elles font semblant de dormir. Pour moi."] : ['ivanka', "Baba dort. Elle dort toujours quand il faut pas."], ['ivanka', "Je fais quoi ? Dis-moi juste quoi faire. Pour une fois, je t'écoute."]);
        return l;
      }),
      dialogue(() => [{ qui: 'mercure', question: 'Deux adresses, une seule voiture. Tu n\'arriveras pas à temps aux deux.', cle: 'sauve', options: [
        { t: 'L\'Architecte, à l\'Entrepôt Bertin.', v: 'architecte' },
        C().secondeCible === 'odile' ? { t: 'Ta mère, cité Rabelais.', v: 'odile' } : { t: 'Ivanka, aux Prébendes.', v: 'ivanka' }
      ] }], { si: () => !!C().secondeCible }),
      // le trajet se joue contre la montre, une berline dans le rétroviseur : pas d'armée, pas d'arrestation
      code(() => { if (!C().secondeCible) choix('sauve', 'architecte'); fixerMenace(1, { min: 1 }); }),
      { type: 'minuteur', duree: 150, echec: 'Trop tard. Ils ont fini. Ils sont toujours à l\'heure.' },
      { type: 'aller', cible: 'entrepot', texte: 'L\'Entrepôt Bertin, rive nord. Fonce. Une berline te colle : ignore-la, l\'heure compte plus.', rayon: 60, si: () => C().sauve === 'architecte' },
      { type: 'aller', cible: 'appartPorte', texte: 'Les Prébendes, chez Ivanka. Fonce.', rayon: 50, si: () => C().sauve === 'ivanka' },
      { type: 'aller', cible: 'cite', texte: 'Cité Rabelais, tour 4, chez ta mère. Fonce.', rayon: 80, si: () => C().sauve === 'odile' },
      { type: 'stopMinuteur' },
      { type: 'vagues', texte: 'Les agents tiennent encore l\'entrepôt. Dégage-les.', si: () => C().sauve === 'architecte', vagues: [[{ qui: 'garde', ou: 'entrepot', dx: -40, dy: 30 }, { qui: 'garde', ou: 'entrepot', dx: 40, dy: 30 }, { qui: 'gardeLourd', ou: 'entrepot', dx: 0, dy: 50 }], [{ qui: 'agent', ou: 'entrepot', dx: -90, dy: 50 }, { qui: 'agent', ou: 'entrepot', dx: 90, dy: 50 }]] },
      { type: 'vagues', texte: 'Ils sont dans l\'escalier des Prébendes. Dégage-les.', si: () => C().sauve === 'ivanka', vagues: [[{ qui: 'garde', ou: 'appartPorte', dx: -30, dy: -20 }, { qui: 'garde', ou: 'appartPorte', dx: 30, dy: 20 }, { qui: 'gardeLourd', ou: 'appartPorte', dx: -10, dy: 40 }], [{ qui: 'agent', ou: 'appartPorte', dx: -60, dy: 0 }, { qui: 'agent', ou: 'appartPorte', dx: 60, dy: 0 }]] },
      { type: 'vagues', texte: 'Ils sont dans l\'escalier de la tour 4. Dégage-les.', si: () => C().sauve === 'odile', vagues: [[{ qui: 'garde', ou: 'cite', dx: -30, dy: -10 }, { qui: 'garde', ou: 'cite', dx: 30, dy: 10 }, { qui: 'gardeLourd', ou: 'cite', dx: -10, dy: 30 }], [{ qui: 'agent', ou: 'cite', dx: -60, dy: 0 }, { qui: 'agent', ou: 'cite', dx: 60, dy: 0 }]] },
      // ce qui se passe ailleurs pendant ce temps : d'autres que Mercure peuvent agir
      code(() => {
        MENACE.min = 0;
        const s = C().sauve, c2 = C().secondeCible;
        if (s === 'architecte') {
          relation('architecte', 15);
          if (c2 === 'ivanka') {
            if (lechSpare()) { choix('ivankaSauveeParLiq', true); if (C().aveuIvanka !== 'dit') choix('ivankaPartie', true); }
            else { choix('mortivanka', true); if (ETAT.logement === 'prebendes') { ETAT.logement = 'garage'; ETAT.loyer = 0; } }
          }
          if (c2 === 'odile') { if (sachaLa()) choix('odileSauveeParSacha', true); else choix('odileInternee', true); }
        } else { choix('mortarchitecte', true); choix('enregistrement', true); if (s === 'ivanka') relation('ivanka', 25); }
      }),
      dialogue(() => {
        const s = C().sauve, c2 = C().secondeCible;
        if (s === 'ivanka') return [
          ['ivanka', "T'es venu. T'es venu, toi."],
          ...(C().odile === 'cachee' ? [['?', "Dans la chambre du fond, Odile et Baba Rada se tiennent la main. Elles n'ont pas lâché."]] : []),
          ['?', "Ton téléphone vibre. Numéro masqué. Une voix de femme ne dit qu'un mot : « Loire. » Puis elle raccroche."],
          ['ivanka', "C'était qui ? C'est l'Architecte ?"],
          ['mercure', "..."],
          ['?', "Elle s'assoit à côté de toi sur une marche de l'escalier. Elle te prend le poignet, comme pour vérifier que ça bat encore."],
          ['ivanka', "C'est eux qui l'ont tué. Pas toi. Tu vas le répéter. Je le répéterai avec toi, autant de fois qu'il faudra."]
        ];
        if (s === 'odile') return [
          ['odile', "T'es venu pour moi. T'aurais pas dû."],
          ['?', "Ton téléphone vibre. Numéro masqué. Une voix de femme : « Loire. » Elle raccroche."],
          ['odile', "C'est l'Architecte ?"],
          ['mercure', "..."],
          ['odile', "Le monsieur à la casquette. Il venait réparer ma radio. Il la réparait jamais. Il restait boire le café, et il parlait de toi."],
          ['?', "Elle redresse la machine à coudre. Elle vérifie que l'aiguille n'est pas tordue. Elle ne pleure pas devant son fils."]
        ];
        const l = [['?', "Entrepôt Bertin. L'Architecte est attaché à une chaise de bureau, devant un écran éteint. Ils lui ont laissé sa cigarette. Éteinte aussi."], ['architecte', "T'es venu. Pour moi."]];
        // s'il ne l'a pas appris de Mercure, il l'apprend du Président : quelqu'un finit toujours par le dire
        if (C().aveuArchi !== 'dit') l.push(['architecte', "Daubrac est passé me voir, pendant qu'ils me tenaient. Avec un café. Il tenait à ce que je sache une chose, avant la Loire."], ['architecte', "La cession. Ta signature. Il m'a montré la copie."], ['mercure', "..."], ['architecte', "Pas ici. Pas maintenant. Détache-moi."]);
        if (c2 === 'ivanka' && C().ivankaSauveeParLiq) l.push(
          ['?', "Plus tard, aux Prébendes. Dans l'escalier, deux agents qui ne se relèveront pas, alignés comme pour un inventaire. Sur la porte, un post-it."],
          ['?', C().liquidateur === 'dialyse' ? "« Acompte. M. V. »" : "« Créance soldée. M. V. »"],
          ['ivanka', "L'homme au manteau. Il est arrivé avant eux. Il a dit à Baba de fermer les yeux et de compter jusqu'à cent, comme un jeu."],
          ...(C().odile === 'cachee' ? [['ivanka', "Ta mère a compté avec elle. En français. Baba en bulgare. Elles sont arrivées à cent en même temps."]] : []),
          ...(C().ivankaPartie
            ? [['ivanka', "T'as choisi l'Architecte. Je comprends. Mais tu m'as jamais dit ce que t'avais fait, toi. Et moi, je viens de compter jusqu'à cent avec ma grand-mère."], ['ivanka', C().odile === 'cachee' ? "Je pars avec Baba. Ta mère garde l'appartement, elle a les clés. Me cherche pas." : "Je pars avec Baba. Me cherche pas."]]
            : [['ivanka', "T'as choisi l'Architecte. Je comprends. Tu m'avais dit la vérité, dans la voiture. Ça pèse plus lourd que l'escalier. Je reste."]])
        );
        else if (c2 === 'ivanka') l.push(
          ['?', "Plus tard, aux Prébendes. La porte est ouverte. Une tasse de café froid sur la table. Au plafond, la fissure en forme de Loire."],
          ['?', "Baba Rada est assise sur le lit. Elle parle bulgare, seulement bulgare, à quelqu'un qui n'est plus là."],
          ...(C().odile === 'cachee' ? [['?', "Odile lui tient la main. Ce soir, elles n'ont plus de langue en commun. Elles se tiennent la main quand même."]] : []),
          ['mercure', "Il faut prévenir Dédé. Pour la dépanneuse. Elle est garée en double file."],
          ['architecte', "Je m'en occupe. Assieds-toi, gamin."]
        );
        else if (c2 === 'odile' && C().odileSauveeParSacha) l.push(
          ['?', "Plus tard, cité Rabelais. L'escalier sent la poudre. Sur le palier, Sacha est assis par terre, un fusil sur les genoux. Odile lui fait un pansement avec une écharpe."],
          ['sacha', "Je t'avais dit. Le palier, c'est à moi. Non mais j'ai même pas eu peur. Si. J'ai eu peur."],
          ['odile', "Il saigne sur mon paillasson, ton copain. Entrez, j'ai du thé. J'ai l'électricité, maintenant. Je suis rachetée."]
        );
        else if (c2 === 'odile') l.push(
          ['?', "Plus tard, cité Rabelais. La porte est fracturée, la machine à coudre renversée sur le paillasson. Sur la table, un reçu."],
          ['?', "« Transfert au Centre Article 12 pour vérification de cote. Durée : indéterminée. »"],
          ['mercure', "C'est où, le Centre Article 12 ? Les visites, c'est quand ?"],
          ['architecte', "Il n'y a pas de visites. Il y a une adresse mail."],
          ['architecte', "Le rachat l'a remise dans leurs tableaux. C'est comme ça qu'ils l'ont trouvée. Je ne dis pas que c'est ta faute. Je dis comment ça marche."]
        );
        else l.push(['mercure', "Ta hanche, ça va ?"], ['architecte', "Elle a connu mieux. Moi aussi. Ramène-moi."]);
        return l;
      })
    ],
    recompense: { argent: 4000 },
    morale: () => {
      const c = C();
      if (c.mortarchitecte) return 'Tu as sauvé quelqu\'un. L\'autre est dans la Loire. Il avait une casquette, et des radios qu\'il ne réparait jamais.';
      if (c.mortivanka) return 'Tu es allé chercher l\'Architecte. Aux Prébendes, une tasse de café a refroidi sur la table.';
      if (c.ivankaSauveeParLiq) return 'Tu as choisi l\'Architecte. Un homme que tu avais laissé vivre est allé aux Prébendes sans que personne le lui demande.';
      if (c.odileSauveeParSacha) return 'Tu as choisi l\'Architecte. Sur le palier, celui qui vous avait vendus a tenu la porte.';
      if (c.odileInternee) return 'Tu as choisi l\'Architecte. Ta mère est quelque part, en cours de vérification.';
      return 'Ils sont venus le chercher. Tu es arrivé avant la Loire.';
    }
  },
  {
    id: 'ennemi', meteo: 'pluie', titre: 'L\'ennemi de mon ennemi', chapitreNom: CH4, donneur: 'fantome', lieu: 'terrainVague', lettre: 'F', requis: ['personne'], resume: 'une alliance contre nature', aPied: true,
    etapes: [
      dialogue(() => lechSpare()
        ? [
          ['?', "Un terrain vague sous le périphérique. Un homme en manteau long attend, appuyé contre une OPA noire, phares éteints."],
          ['liquidateur', "Le convoi du Président passe cette nuit, avenue de Grammont. Dans la limousine, la clé du Marché. Celle qui ouvre la Tour."],
          ['liquidateur', "Le chauffeur est nouveau. Vous savez pourquoi."],
          ['liquidateur', "Vous voulez la clé. Je veux qu'ils perdent quelque chose. Ça tombe le même soir."],
          ...(C().liquidateur === 'dialyse' ? [['liquidateur', "Lison a fait sa dialyse jeudi. Je vous avais dit que je vous dirais ce que vous aviez acheté. Voilà : je ne vous trahirai pas. Je ne l'ai jamais dit à personne."]] : [['liquidateur', "Lison a manqué sa séance de jeudi. Ils ont été très aimables, au téléphone."]]),
          { qui: 'mercure', question: 'Il tend la main. Elle ne tremble pas. Il attend de savoir ce que vaut la tienne.', cle: 'pacte', options: [{ t: 'Lui donner ta parole.', v: 'parole', effet: () => relation('architecte', -3), suite: [['liquidateur', "Une parole. On ne m'en avait pas donné depuis longtemps. D'habitude, on me donne des noms."]] }, { t: '« Je te dois rien. On verra après. »', v: 'rien', suite: [['liquidateur', "C'est honnête. Je le note."]] }] }
        ]
        : [
          ['?', "Un terrain vague sous le périphérique. Le Courtier t'attend, trempé, sans parapluie. C'est la première fois que tu le vois sans sourire."],
          ['courtier', "Associé. Tu sais ce qu'ils m'ont fait ? Ils m'ont créé une cote. À moi. Pas de compte, pas de carte, rien. Et ce matin à 4 h 15, je suis né. Avec 112."],
          ['courtier', "Déprécié de naissance, à cinquante ans. Je suis devenu un risque, Mercure. Moi. Qui en vendais."],
          ['courtier', "Bref. Le convoi du Président passe cette nuit, avenue de Grammont. Dans la limousine, la clé du Marché, celle qui ouvre la Tour. Je sais quand, je sais où. Toi, tu sais tirer. On a un business plan."],
          { qui: 'mercure', question: 'Le Courtier veut une part. Il veut toujours une part. Ce soir, il a l\'air d\'en avoir besoin.', cle: 'pacte', options: [{ t: 'Le payer d\'avance : 5 000 €.', v: 'parole', effet: () => { payer(5000); relation('courtier', 25); }, suite: [['courtier', "Payé d'avance. Ça m'était pas arrivé depuis 2011. Je suis ému. C'est rien, c'est la pluie."]] }, { t: 'Le menacer.', v: 'rien', effet: () => relation('courtier', -25), suite: [['courtier', "D'accord. D'accord ! On est associés. Façon de parler. On va regarder ça ensemble, calmement."]] }] }
        ]),
      code(() => { const qui = lechSpare() ? 'liquidateur' : 'courtier'; const p = creer({ qui, ou: 'terrainVague', dx: 20, faction: 'allie', arme: qui === 'liquidateur' ? 'pompe' : 'dissuasif', compagnon: true, pv: qui === 'liquidateur' ? 400 : 120 }); p.ia = { mode: 'compagnon' }; R.compagnons.allie = p; R.mission.entites = R.mission.entites.filter((x) => x !== p); }),
      { type: 'minuteur', duree: 150, echec: 'Le convoi est reparti, la clé du Marché avec. Le Président n\'a pas levé les yeux de son téléphone.' },
      { type: 'aller', cible: { t: [131, 150] }, texte: 'Avenue de Grammont. Le convoi est arrêté au feu, il ne le restera pas.', rayon: 60 },
      { type: 'eliminer', texte: 'Le convoi : le chauffeur et les deux gardes d\'escorte. La limousine est blindée, pas eux.', fuiteMax: 1500,
        cibles: [{ qui: 'garde', nom: 'Chauffeur du Président', t: [133, 175] }, { qui: 'gardeLourd', t: [129, 181] }, { qui: 'gardeLourd', t: [129, 169] }],
        gardes: [{ qui: 'agent', t: [126, 180] }, { qui: 'agent', t: [134, 180] }],
        vehicules: [{ type: 'limousine', t: [131, 175], ang: Math.PI / 2, invulnerable: true }, { type: 'opa', t: [131, 169], ang: Math.PI / 2 }, { type: 'opa', t: [131, 181], ang: Math.PI / 2 }] },
      { type: 'stopMinuteur' },
      { type: 'ramasser', ou: { t: [133, 174] }, texte: 'Prends la clé du Marché, dans la boîte à gants de la limousine.', nom: 'Clé du Marché', detail: 'Une clé USB plaquée or. Sur le porte-clés, gravé : « H. D. »' },
      code(() => {
        const allie = R.compagnons.allie;
        // la dialyse payée lie le Liquidateur ; sinon, on ne tient que ce qu'on a promis
        const trahit = C().pacte !== 'parole' && !(allie && allie.type === 'liquidateur' && C().liquidateur === 'dialyse');
        if (!allie || !trahit) return;
        choix('trahi', true); choix('traitre', allie.type);
        allie.faction = 'ennemi'; allie.compagnon = false; allie.ia = { mode: 'combat', t: 0 }; delete R.compagnons.allie; R.mission.entites.push(allie); R.mission.traitre = allie;
        if (allie.type === 'liquidateur') { allie.pv = allie.pvMax = 500; allie.boss = true; allie.jamaisFuir = true; }
      }),
      dialogue(() => C().trahi
        ? (R.mission.traitre && R.mission.traitre.type === 'liquidateur'
          ? [['liquidateur', "Vous ne m'avez rien promis. Je ne vous ai rien promis. La clé, s'il vous plaît. La Tour me la rachète contre une mutuelle à vie pour Lison."]]
          : [['courtier', "Associé, je suis désolé. Sincèrement. La Tour efface ma cote si je lui ramène la clé."], ['courtier', "Toi, tu comprends. Mieux que personne. T'as fait pareil, pour ta mère."]])
        : (lechSpare()
          ? [['?', "Le Liquidateur regarde la clé dans ta main. Il ne la réclame pas. Il remonte son col et retourne à sa voiture."]]
          : [['courtier', "Je la regarde, hein. Je fais que la regarder. C'est gratuit, de regarder ? Bon. D'accord."]])),
      { type: 'eliminer', texte: 'Il t\'a trahi. Règle ça.', si: () => !!C().trahi, cibles: [], ciblesMission: (mm) => (mm.traitre ? [mm.traitre] : []), fuiteMax: 2000 },
      code(() => {}, (m) => !m.traitre || m.traitre.mort),
      code(() => { const a = R.compagnons.allie; if (a) { a.ia = { mode: 'aller', cible: lieux.terrainVague }; a.compagnon = false; delete R.compagnons.allie; } choix('allie', C().trahi ? null : (lechSpare() ? 'liquidateur' : 'courtier')); }),
      // l'acte de cession : sur le corps du Courtier, offert, ou à racheter
      dialogue(() => {
        if (C().traitre === 'courtier') { choix('cession', true); return [['?', "Dans la poche intérieure du Courtier, une enveloppe pliée en deux, encore tiède. L'acte de cession, il y a trois ans. Ta signature. Elle tremble un peu."]]; }
        if (C().allie === 'courtier' && C().pacte === 'parole') { choix('cession', true); return [['courtier', "Associé. Tu m'as payé d'avance. Plus personne fait ça. J'ai un cadeau."], ['courtier', "L'original de la cession. Avec ta signature, celle qui tremble. Je l'appelais ma retraite."], ['courtier', "Je préfère dormir la nuit. Et me remercie pas, ça me rendrait sentimental. C'est mauvais pour les affaires."]]; }
        return [['?', "Ton téléphone vibre. Le Courtier."], ['courtier', "Associé ! Toujours vivant, j'adore. J'ai un papier qui te concerne. L'acte de cession. L'original, avec ta jolie signature qui tremble."], ['courtier', "Le Président a une copie. Une copie, c'est une rumeur. L'original, c'est une preuve. Dix mille. Prix d'ami. J'ai plus d'amis, profites-en."], { qui: 'mercure', question: 'L\'original de ta signature. Dix mille euros.', cle: 'acte', options: [{ t: 'Le racheter : 10 000 €.', v: 'achete', effet: () => { payer(10000); choix('cession', true); }, suite: [['courtier', "Vendu. Je te le dépose au Garage, sous l'établi, entre deux radios mortes. Pas de reçu, entre nous."]] }, { t: '« Garde-le. Ou brûle-le. Je m\'en fous. »', v: 'refuse', suite: [['courtier', "Personne s'en fout d'une signature, associé. Surtout pas ceux qui le disent. Je le garde au chaud. On va regarder."]] }] }];
      })
    ],
    recompense: { argent: 8000 },
    morale: () => C().trahi ? 'Il a fait son calcul. À sa place, tu aurais fait le même. Tu l\'as déjà fait.' : 'Il pouvait te trahir. Il ne l\'a pas fait. Personne n\'a rien signé.'
  },

  /* ======================================================================
     CHAPITRE V : La chute du marché
     ====================================================================== */
  {
    id: 'blackMonday', meteo: 'averse', titre: 'Black Monday', chapitreNom: CH5, donneur: 'comptable', lieu: 'parvis', lettre: '$', requis: ['ennemi'], resume: 'aveugler le Marché',
    etapes: [
      dialogue([
        ['comptable', "La clé ouvre la Tour. Mais tant que ses relais tournent, le Marché voit tout venir. Trois camions-relais blindés, garés en ville. Je te les ai mis sur la carte."],
        ['comptable', "Tu les détruis tous les trois. Tu as quatre minutes avant qu'il déplace sa mémoire. Pour une fois, la casse est remboursée. Par moi."],
        ['radio', "Radio Dividende, flash. Panne générale sur les marchés tourangeaux. Les feux ne répondent plus, les distributeurs donnent des billets au hasard."],
        ['radio', "Nos analystes parlent d'un « lundi noir ». Nous sommes jeudi. Le Conseil appelle la population au calme, et à ne pas ramasser les billets."]
      ], { sansBandes: true, enRoulant: true, distance: true }),
      code(() => { M.panneForcee = true; fixerMenace(3, { min: 3 }); }),
      { type: 'minuteur', duree: 300, echec: 'Le Marché a déplacé sa mémoire. Il t\'a vu venir. Il t\'attend.' },
      { type: 'detruire', texte: 'Détruis les trois camions-relais du Marché. Ils sont blindés.', cibles: [{ t: [62, 84], ang: 0 }, { t: [205, 124], ang: 0 }, { t: [160, 56], ang: 0 }] },
      { type: 'stopMinuteur' },
      code(() => { MENACE.min = 0; if (ETAT.conscience.civils > 15 && ivankaLa()) { choix('ivankaPartie', true); notifier('Ivanka', "J'ai compté, moi aussi. Les gens dans la rue, ceux qui avaient rien à voir. Je pars avec Baba. Me cherche pas.", { de: 'Ivanka', duree: 9000 }); } }),
      { type: 'semer' }
    ],
    recompense: { argent: 6000 },
    morale: 'Trois camions. La machine qui voyait toute la ville tenait dans trois camions garés en double file.'
  },
  {
    id: 'retournement', meteo: 'brouillard', titre: 'Le grand retournement', chapitreNom: CH5, donneur: 'fantome', lieu: 'caveFantome', lettre: 'F', requis: ['blackMonday'], resume: 'la voix des cabines', aPied: true,
    etapes: [
      code(() => { R.mission.f = creer({ qui: 'fantome', ou: 'caveFantome', dx: 10, ia: { mode: 'immobile' } }); }),
      dialogue(() => {
        const l = [
          ['?', "Rive nord. Une cave creusée dans le tuffeau, où on gardait le vouvray quand il y en avait. Des écrans récupérés, des câbles, une bouilloire. Une femme d'une cinquantaine d'années, pull troué, lunettes réparées au scotch."],
          ['fantome', "Hélène Garnier. Décédée il y a trois ans, d'après la préfecture. J'ai gardé l'avis. Je l'ai fait encadrer."],
          ['fantome', "« Débrouillez-vous pour survivre. » Au deuxième couplet, tu montais trop tôt. Tu montes toujours trop tôt."],
          ['mercure', "Ma mère croit que t'es morte."],
          ['fantome', "Tout le monde le croit. C'est ce qui me laisse travailler."],
          ['mercure', "Tu savais. Pour la signature."],
          ['fantome', "Depuis le premier matin. Le Courtier a fait passer le transfert par mes accès, pour que la signature d'un garçon de vingt-trois ans tienne devant un notaire."],
          ['fantome', "L'Architecte a cru que c'était moi. Je l'ai laissé croire. Il fallait que quelqu'un reste dehors pour regarder la machine marcher. Lui, il était trop dedans."],
          ['fantome', "La pluie, maintenant. Ciel Couvert. Des drones, de l'iodure d'argent, quatre millions deux par an. Il pleut quand le Marché prévoit que les gens pourraient sortir."],
          ['fantome', "Premier vol le 15 mars, il y a trois ans. À 6 h du matin. Ton train partait à 6 h 02."],
          ['mercure', "..."]
        ];
        if (C().cielCouvert) l.push(['fantome', "La chemise grise que tu as prise au Siège. « Reconduction. » Ils ne l'avaient pas cachée. Ils l'avaient rangée."]);
        if (C().enregistrement) l.push(
          ['?', "Elle appuie sur une touche. Un message laissé la veille de l'enlèvement, sur le répondeur de la cabine du quai. Derrière, la pluie sur la tôle du garage, et la voix de l'Architecte."],
          ['architecte', "Hélène. Si tu entends ça, c'est que t'avais raison de te cacher, et que j'avais tort de te détester. L'article 9, c'est moi. Pas toi."],
          C().aveuArchi === 'dit' ? ['architecte', "Le reste, demande au gamin. Il dit la vérité trop tard. Moi aussi. On est..."] : ['architecte', "Le reste, je sais pas. Le gamin sait quelque chose. Il change de sujet chaque fois que je dis ton nom. On est..."],
          ['?', "L'enregistrement s'arrête là."],
          ['fantome', "..."]
        );
        else if (architecteVivant()) l.push(['fantome', "L'Architecte sait que je suis vivante. Je l'ai appelé hier. Il a pleuré dans le combiné. Je ne savais pas qu'on pouvait pleurer aussi fort au téléphone."]);
        if (registrePossible()) l.push(['?', "Tu poses sur sa table ce que tu as ramené : la Charte, la chemise Ciel Couvert, l'acte de cession."], ['fantome', "Tout. Même ce que tu aurais pu brûler."]);
        else l.push(['fantome', "Il y aurait une autre porte. Pas pour toi. Pas ce soir."]);
        l.push(['fantome', "Demain soir, la Tour Indice, dernier étage. C'est là qu'est le Marché. Je t'ai amené jusqu'ici, cabine après cabine, pour ce moment. Je ne m'en cache pas. Choisis."]);
        const options = [];
        if (peutDiffuser()) options.push({ t: 'Diffuser la mémoire du Marché sur DBV Radio. Les listes, les noms, la pluie.', v: 'diffuser' });
        options.push({ t: 'Faire sauter le Marché. Tout. Qu\'il ne reste rien à lire.', v: 'bruler' });
        if (C().president === 'ecoute') options.push({ t: 'Prendre la place du Président, avec sa carte. Faire tourner la machine pour nous.', v: 'racheter' });
        options.push({ t: 'Y aller seul. Sans plan. Sans personne.', v: 'seul' });
        if (registrePossible()) options.push({ t: 'Tout ouvrir. Le code, les cotes, la pluie, les noms. Et ma signature en premier.', v: 'ouvrir' });
        if (!peutDiffuser()) l.push(['fantome', "Pour la radio, il faudrait quelqu'un à l'émetteur. Il n'y a plus personne. Tu as vu ce qu'il reste."]);
        l.push({ qui: 'mercure', question: 'La dernière nuit. Qu\'est-ce que tu fais, en haut de la Tour ?', cle: 'plan', options });
        l.push(() => ({
          diffuser: [
            ['fantome', "Une émission. Pour une fois, cette radio servira à quelque chose. Je préviens ceux qui restent."],
            (C().odile === 'cachee' || C().odileSauveeParSacha) ? ['fantome', "Ta mère sera à l'émetteur. Elle a insisté. Elle m'a demandé s'il fallait mettre une robe. Je lui ai dit que c'était la radio."]
              : architecteVivant() ? ['fantome', "L'Architecte branchera l'émetteur depuis la Tour. Il dit qu'il sait où sont les prises. Il dit toujours ça."]
                : ['fantome', "Ivanka tiendra l'émetteur, sur le plateau de sa dépanneuse. Elle dit qu'une radio, ça se sangle comme une Clio."]
          ],
          bruler: [['fantome', "Tout faire sauter. Les dialyses sont branchées dessus. Les feux rouges, les retraites. Je te le dis pour que tu ne puisses pas dire que tu ne savais pas."]],
          racheter: [['fantome', "Tu veux t'asseoir à sa place. Je ne te juge pas. Je te regarde. Avec le temps, ça fait le même effet."]],
          seul: [['fantome', "Mercure. Non. Écoute-moi. Mercure ?"], ['?', "Il est déjà dans l'escalier du tuffeau. En haut, il pleut."]],
          ouvrir: [['fantome', "..."], ['fantome', "C'est ce que je voulais il y a trois ans. Un code que tout le monde peut lire et que personne ne possède."], ['fantome', "Tu sais ce que le Marché fera, quand ta signature sera en haut de la première page ?"], ['mercure', "Il me notera."], ['fantome', "Zéro. Comme moi. On a de la place, chez les morts. C'est frais, et c'est sec."]]
        }[C().plan] || []));
        return l;
      })
    ],
    recompense: { argent: 0 },
    morale: 'Une morte dans une cave t\'a raconté ta propre vie. Elle avait les dates. Toi, tu n\'avais que les souvenirs.'
  },
  {
    id: 'derniereCotation', meteo: 'orage', titre: 'La dernière cotation', chapitreNom: CH5, donneur: 'fantome', lieu: 'esplanade', lettre: '!', requis: ['retournement'], resume: 'la Tour Indice',
    etapes: [
      dialogue(() => {
        const l = [['?', "Esplanade du Dividende, minuit passé. Sur le bandeau de la Tour, ton nom défile entre deux indices : MERCURE -100 %. Il pleut en biais."]];
        if (C().plan === 'seul') return l.concat([['mercure', "Personne. Juste moi et leur tour."]]);
        const plan = C().plan;
        if (architecteVivant()) l.push(['architecte', { diffuser: "J'ai écrit la porte d'entrée de ce système. Je sais où elle grince. Donne-moi dix minutes de clavier, et toute la ville nous entend.", bruler: "Tu vas faire sauter dix ans de mon travail. Je viens quand même. Je veux voir.", racheter: "Je viens. Pas pour t'aider. Pour être là quand tu liras ton premier tableau.", ouvrir: "Ouvrir. Hélène disait ça, au local. Je lui répondais qu'elle était naïve. Je viens lui donner raison." }[plan] || "J'ai écrit la porte d'entrée. Je sais où elle grince."]);
        if (ivankaLa()) {
          l.push(['ivanka', plan === 'racheter' ? "Je t'emmène jusqu'à la porte. Tu vas t'asseoir dans son fauteuil, j'ai compris. Après, je sais pas si je t'attends." : C().aveuIvanka === 'dit' || (C().vivreIvanka === true && C().aveuIvanka !== 'ment') ? "Je laisse tourner le moteur. Tu montes, tu fais ton truc, tu redescends. Et tu redescends, Mercure. C'est pas une question." : "Je suis pas là pour toi. Je suis là pour les gens de la liste. Le moteur tourne. Te fais pas tuer, ça me ferait chier quand même."]);
          if (plan === 'diffuser' && !architecteVivant() && C().odile !== 'cachee' && !C().odileSauveeParSacha) l.push(['ivanka', "L'émetteur est sur le plateau, sanglé comme une Clio. Quand tu parles, je pousse le volume. Parle pas trop vite."]);
        }
        if (sachaLa()) l.push(['sacha', "La porte de service, côté livraisons. Je t'avais dit. Non mais attends, j'ai même gardé mon badge. Je paie mes dettes, frère. C'est mon problème."]);
        if (C().allie === 'liquidateur') l.push(['liquidateur', "Il me reste quelques écritures à passer, au dernier étage. Après, je clôture."]);
        if (C().allie === 'courtier') l.push(['courtier', "Moi, je tire mal. Par contre, j'ai les codes des ascenseurs. Tout se négocie, même un étage. Surtout le dernier."]);
        if (plan === 'diffuser' && C().odile === 'cachee') l.push(['?', "Dans la cuisine des Prébendes, Odile ajuste un casque trop grand. Devant elle, la liste du 15. Son nom est dessus."]);
        else if (plan === 'diffuser' && C().odileSauveeParSacha) l.push(['?', "Cité Rabelais, troisième étage. Odile ajuste un casque trop grand. Devant elle, la liste du 15. Son nom est dessus."]);
        if (l.length === 1) l.push(['mercure', "Personne. Bon."]);
        return l;
      }),
      code(() => {
        if (C().plan !== 'seul') {
          if (architecteVivant()) { const p = creer({ qui: 'architecte', ou: 'esplanade', dx: -20 }); p.ia = { mode: 'compagnon' }; R.compagnons.architecte = p; R.mission.entites = R.mission.entites.filter((x) => x !== p); }
          if (C().allie === 'liquidateur') { const p = creer({ qui: 'liquidateur', ou: 'esplanade', dx: 20, faction: 'allie', compagnon: true, pv: 400 }); p.ia = { mode: 'compagnon' }; R.compagnons.allie = p; R.mission.entites = R.mission.entites.filter((x) => x !== p); }
        }
        // la dernière nuit : tendue, pas une guerre totale (la bataille, c'est le hall de la Tour)
        fixerMenace(3, { min: 3 });
      }),
      { type: 'aller', cible: 'tourIndice', texte: 'Entre dans la Tour Indice, à pied.', rayon: 40, aPied: true },
      { type: 'vagues', texte: 'Le hall de la Tour. Tout le CAC 40 est là.', vagues: [
        [{ qui: 'agent', t: [224, 172] }, { qui: 'agent', t: [234, 172] }, { qui: 'gardeLourd', t: [229, 178] }, { qui: 'garde', t: [222, 180] }],
        [{ qui: 'gardeLourd', t: [224, 182] }, { qui: 'gardeLourd', t: [234, 182] }, { qui: 'agent', t: [229, 170] }, { qui: 'agent', t: [236, 176] }],
        [{ qui: 'gardeLourd', t: [229, 176] }, { qui: 'garde', t: [222, 172] }, { qui: 'garde', t: [236, 172] }, { qui: 'gardeLourd', t: [229, 184] }]
      ] },
      code(() => {
        // seul, Mercure ne meurt pas d'un coup de fusil au hasard : il tombe, et la fin se joue.
        // Le dernier étage est tenu par la garde rapprochée du Président (le Liquidateur, vivant, n'est jamais de leur côté à la fin)
        if (C().plan === 'seul') { M.joueur.genou = 0.34; R.mission.boss = creer({ qui: 'gardeLourd', t: [229, 182], nom: 'Le Dernier Rempart', boss: true, jamaisFuir: true, pv: 900 }); R.mission.boss.jamaisFuir = true; }
      }),
      code(() => {}, (m) => {
        if (C().plan === 'seul' && M.joueur.pv < 35) { M.joueur.invulnerable = true; return true; }
        return !m.boss || m.boss.mort;
      }),
      code(() => { if (C().plan !== 'seul') { R.mission.pres = creer({ qui: 'president', t: [229, 176], invulnerable: true, ia: { mode: 'immobile' }, arme: null }); } }),
      dialogue(() => {
        const plan = C().plan;
        if (plan === 'seul') return [
          ['?', "Mercure est à terre, dans le hall de marbre. Son sang se mélange à l'eau de pluie qu'il a ramenée sous ses semelles."],
          ['?', "Dans les haut-parleurs du hall, une voix calme, qui a l'habitude des micros."],
          ['president', "Seul. Les gens comme vous finissent seuls. Ce n'est pas un jugement. C'est une moyenne."],
          ['president', "Vous n'avez jamais supporté d'avoir besoin de quelqu'un. Nous, si. Nous avons besoin de tout le monde. C'est pour ça que nous sommes encore là."],
          ['?', "Un dernier coup de feu. Puis la pluie, toute seule."]
        ];
        const l = [
          ['?', "Dernier étage. Derrière une vitre, des baies de serveurs ronronnent dans le froid. Le Président est debout devant, les mains dans le dos, comme devant un aquarium."],
          ['president', "Le voilà, le Marché. On dirait un réfrigérateur. Tout le monde est déçu, la première fois."],
          ['president', "Regardez, en haut à droite. Ma cote. Trois cent quarante et un. Dans un mois, ma propre machine me dépréciera. Vous voyez ? Elle est juste."],
          ['president', "Je vous aurais offert un café. La machine de l'étage refuse mon badge depuis lundi."]
        ];
        if (plan === 'diffuser') l.push(['mercure', "On va pas la casser. On va la faire parler. En direct, sur DBV Radio. Les listes, les noms, toutes les nuits de pluie."], ['president', "Personne n'écoute la radio."], ['mercure', "Ce soir, si. Il pleut. Ils sont tous chez eux."], { qui: 'mercure', question: 'Le micro est ouvert. Sur le pupitre, le dossier de la cession. Ta signature est sur la première page.', cle: 'aveuAntenne', options: [{ t: 'Lire aussi ta signature. Ton nom en premier.', v: true, suite: [['mercure', "Bonsoir Tours. C'est Mercure. Avant les quatre cent douze noms, il y en a un. Le mien. Il y a trois ans, j'ai signé."], ['?', "Le Président s'assoit. Pour la première fois de la nuit, il ne dit rien."]] }, { t: 'Lire les autres. Le tien, une autre fois.', v: false, suite: [['mercure', "Bonsoir Tours. Voilà ce qu'ils savent de vous."], ['president', "Et ce qu'ils savent de vous, Mercure, vous le lirez quand ?"]] }] });
        if (plan === 'ouvrir') l.push(['mercure', "Ouvre-le."], ['president', "Pardon ?"], ['mercure', "Tout. Le code, les cotes, les calculs. Ceux qui l'ont écrit, celui qui l'a vendu. Lisible par n'importe qui. À personne."], ['president', "Vous savez ce que ça fera, pour vous ?"], ['mercure', "Ouais."], ['president', "..."], ['president', "Alors je vous laisse le clavier. C'est la première fois depuis trois ans que quelqu'un me surprend. C'est désagréable. Je m'y ferais."]);
        if (plan === 'bruler') l.push(['mercure', "J'ai pas de discours. J'ai de quoi faire sauter l'étage. Dédé m'a fait un prix."], ['president', "Les dialyses, les retraites, les feux rouges. Tout est branché dessus. Vous le savez ?"], ['mercure', "Fallait pas tout brancher dessus."]);
        if (plan === 'racheter') l.push(['mercure', "Le fauteuil, là. C'est le tien ?"], ['president', "Pour l'instant."], ['mercure', "Plus maintenant."], ['president', "Avec plaisir. Il est confortable, vous verrez. Au bout d'une semaine, vous lirez les tableaux. Et les tableaux vous diront : continuez."], ['?', "Il pose son badge sur le bureau. Il garde la tasse."]);
        return l;
      }),
      code(() => {
        const plan = C().plan;
        let f = plan === 'seul' ? 'liquide' : plan === 'racheter' ? 'rachat' : plan === 'bruler' ? 'krach' : plan === 'ouvrir' ? 'registre' : C().aveuAntenne ? 'aube' : 'article15';
        // personne ne suit un tueur : la vérité ne passe pas si tu as trop de sang de passants sur les mains
        if ((f === 'article15' || f === 'aube') && ETAT.conscience.civils > 20) f = 'krachSang';
        choix('finCle', f);
        differer(1.5, () => fin(f));
      })
    ],
    recompense: { argent: 0 },
    morale: () => ({ article15: 'La ville a entendu quatre cent douze noms. Il en manquait un. Tu savais lequel.', aube: 'Tu as lu ton nom en premier. Après, tu as lu les autres, jusqu\'au matin.', krachSang: 'Ils ont entendu la vérité. Ils ont regardé qui la disait. Ils ont changé de fréquence.', krach: 'Plus rien n\'a de prix, ce matin. Plus rien n\'est payé non plus. La dialyse de 8 h n\'a pas eu lieu.', rachat: 'Le fauteuil, le badge, les tableaux. Les tableaux disent : continuez.', liquide: 'Une ligne dans un bilan, validée à 4 h 15.', registre: 'Zéro. La première cote que tout le monde a pu vérifier.' }[C().finCle] || '')
  }
];

// la liquidation : Montaigu-Sablier tombe à genoux, et il reconnaît quelqu'un
bus.on('agenou', ({ p: cible }) => {
  if (!R.mission || R.mission.def.id !== 'liquidation' || cible.nom !== 'Montaigu-Sablier' || cible.supplie || cible.mort) return;
  cible.supplie = true; cible.invulnerable = true; cible.ia = { mode: 'immobile' };
  parler([
    ['sablier', "Attendez ! Attendez. On peut trouver un accord. Vingt mille, en liquide, dans le coffre de la voiture. Trois fois votre commission. Je connais vos tarifs, c'est moi qui les finance."],
    ['sablier', "...Attendez. Je vous connais. Le garçon de la signature. Sixième étage, il y a trois ans. Un sweat à capuche. Vous êtes reparti avec mon stylo."],
    ['mercure', "Ferme ta gueule."],
    ['sablier', "Je ne dirai rien ! Rien. Je prends le train pour Genève ce soir. Dites-leur que c'est fait. Personne ne vérifie, à la Cote. On ne vérifie que les pauvres."],
    { qui: 'mercure', question: 'Montaigu-Sablier, à genoux sur les pavés mouillés de Plumereau. Vingt mille euros. Ta mère en coûte douze.', cle: 'sablier', options: [
      { t: 'Prendre les vingt mille. Le laisser partir.', v: 'paye', effet: () => { cible.genou = 0; cible.agenou = false; cible.epargne = true; cible.invulnerable = false; cible.faction = 'neutre'; cible.ia = { mode: 'fuit', t: 60, danger: M.joueur }; ETAT.conscience.epargnes++; }, suite: [['sablier', "Le coffre est ouvert. Servez-vous. Merci. Vous êtes un homme raisonnable. Je l'avais dit, à l'époque."]] },
      { t: 'Le contrat, c\'est le contrat.', v: 'tue', effet: () => { cible.genou = 0; cible.invulnerable = false; tuer(cible, M.joueur, 'balle'); }, suite: [['?', "Un coup. Sous le chapiteau du gala, les conversations s'arrêtent. Le pianiste, lui, continue."]] }
    ] }
  ]);
});

/* ======================================================================
   Contrats du Courtier : quatre visages du système, et quelqu'un qui en parle après
   ====================================================================== */
const apresContrat = (texte) => () => { ETAT.conscience.cibles++; differer(4, () => { const de = ivankaLa() && fait('depanneuse') ? 'Ivanka' : 'Radio Dividende'; notifier(de, texte[de === 'Ivanka' ? 0 : 1], { de, duree: 8000 }); }); };
export const CONTRATS = [
  {
    id: 'cHuissier', titre: 'L\'huissier de nuit', lieu: { t: [226, 95] }, requis: ['horsbilan'], prime: 2500, resume: 'Gérald Bonnefoy-Dettes, huissier privatisé. Il expulse à 3 h du matin.',
    etapes: [
      dialogue([
        ['courtier', "Associé ! Petit dossier, gros cœur. Gérald Bonnefoy-Dettes, huissier privatisé. Il expulse à 3 h du matin, parce qu'à 3 h, les voisins filment pas."],
        ['courtier', "Ce soir, rue de la Fuye. Une mère, trois gosses, un frigo sur le trottoir. La cliente, c'est la grand-mère. Elle a payé en pièces de deux euros, dans un sac de congélation."],
        ['courtier', "Je te dis pas de le faire. Je te dis que le sac est sur mon bureau, et qu'il pèse lourd."]
      ], { sansBandes: true, enRoulant: true, distance: true }),
      { type: 'eliminer', texte: 'Rue de la Fuye : l\'huissier et ses deux gardes. Avant qu\'il finisse sa nuit.', cibles: [{ qui: 'civil', nom: 'Bonnefoy-Dettes', look: 'courtier', t: [226, 95], pv: 70, ia: { mode: 'cible', vue: 80 } }], gardes: [{ qui: 'garde', t: [224, 93] }, { qui: 'garde', t: [228, 97] }], vehicules: [{ type: 'notable', t: [226, 100], pour: 0, ang: Math.PI / 2 }] }
    ],
    recompense: { argent: 2500 }, apres: apresContrat(["L'huissier de la rue de la Fuye. C'était toi ? Le frigo est remonté au troisième. Je sais pas si je dois te dire merci. Je te le dis pas.", "Un officier ministériel est décédé cette nuit rue de la Fuye. Son remplaçant prendra ses fonctions demain, à 3 h. La continuité du service est assurée."]),
    morale: 'Le frigo est remonté au troisième. Le remplaçant commence demain à 3 h. La grand-mère n\'a plus de pièces.'
  },
  {
    id: 'cOffshore', titre: 'Maître Clara Offshore', lieu: 'laverieEst', requis: ['liquidation'], prime: 4000, resume: 'La fiscaliste qui a domicilié l\'hôpital aux Caïmans.',
    etapes: [
      dialogue([
        ['courtier', "Maître Clara Offshore, fiscaliste. Elle a domicilié l'hôpital de Tours aux Caïmans, et la maternité dans le Delaware. Les bébés naissent à Tours. Fiscalement, ils sont américains."],
        ['courtier', "Ce soir, elle blanchit ses notes de frais à la Laverie Offshore, côté est. Trois gardes. Et le meilleur avocat de la ville : elle-même."],
        ['courtier', "La cliente est sage-femme. Elle a pas voulu donner son nom. Elle a bien raison."]
      ], { sansBandes: true, enRoulant: true, distance: true }),
      { type: 'eliminer', texte: 'Maître Offshore, à la Laverie Offshore, côté est. Ses gardes sont armés.', cibles: [{ qui: 'civil', nom: 'Clara Offshore', look: 'president', lookPatch: 1, lieu: 'laverieEst', pv: 80, ia: { mode: 'cible', vue: 100, cri: 'cible' } }], gardes: [{ qui: 'gardeLourd', lieu: 'laverieEst', dx: -30 }, { qui: 'garde', lieu: 'laverieEst', dx: 30 }, { qui: 'garde', lieu: 'laverieEst', dy: -40 }], vehicules: [{ type: 'goldenboy', lieu: 'laverieEst', dy: -80, pour: 0 }] }
    ],
    recompense: { argent: 4000 }, apres: apresContrat(["La fiscaliste de la Laverie. La maternité est toujours dans le Delaware. On peut pas tuer un montage fiscal, tu sais ? J'ai vérifié.", "Disparition de Maître Clara Offshore. Sa succession, domiciliée aux Caïmans, ne sera pas imposée. Son cabinet salue « une sortie optimisée »."]),
    morale: 'Sa succession est domiciliée aux Caïmans. Le fisc ne touchera rien. Elle aurait apprécié le montage.'
  },
  {
    id: 'cBaron', titre: 'Le Baron du Logement', lieu: 'squat', requis: ['assemblee'], prime: 5000, resume: 'Quatre cents logements insalubres, une montre en or, une conscience en règle.',
    etapes: [
      dialogue([
        ['courtier', "Le Baron du Logement. Quatre cents taudis, neuf cents euros les neuf mètres carrés, moisissure comprise. Dans ses annonces, il appelle ça du « charme ancien »."],
        ['courtier', "Ce soir, il vient au Squat avec sa milice, reprendre « son » immeuble. Les squatteurs ont fait une cagnotte pour la prime. Des billets de cinq, des tickets resto."],
        ['courtier', "La prime la plus sale que j'aie jamais touchée. Et la plus propre. Je m'y retrouve plus, associé."]
      ], { sansBandes: true, enRoulant: true, distance: true }),
      { type: 'eliminer', texte: 'Le Baron et sa milice privée, au Squat.', cibles: [{ qui: 'civil', nom: 'Le Baron', look: 'courtier', lieu: 'squat', pv: 100, ia: { mode: 'cible', vue: 90 } }], gardes: [{ qui: 'gardeLourd', lieu: 'squat', dx: -20, dy: 20 }, { qui: 'garde', lieu: 'squat', dx: 25 }, { qui: 'garde', lieu: 'squat', dx: -35 }, { qui: 'garde', lieu: 'squat', dy: 35 }] }
    ],
    recompense: { argent: 5000 }, apres: () => { apresContrat(["Le Baron. Les squatteurs ont repeint la façade en vert. Je suis passée. Je savais pas quoi penser, alors j'ai pris un rouleau.", "Le patrimoine du regretté Baron du Logement est transféré à Prébendes Patrimoine. Les loyers sont maintenus. Prébendes Patrimoine remercie ses locataires de leur fidélité."])(); relation('ivanka', 4); },
    morale: 'La façade est verte. Les loyers n\'ont pas bougé. Quelqu\'un a payé ta prime en tickets resto.'
  },
  {
    id: 'cKevin', titre: 'Kevin Disruptif', lieu: 'plumereau', requis: ['tooBig'], prime: 3500, resume: 'Le fondateur de « Crack-as-a-Service ».',
    etapes: [
      dialogue([
        ['courtier', "Kevin Disruptif, vingt-six ans. Son appli livre du crack en vingt minutes, avec notation du livreur et code promo à la deuxième commande."],
        ['courtier', "Il vient de lever douze millions. Il fête ça à Plumereau, en trottinette électrique."],
        ['courtier', "La cliente, c'est une mère du Sanitas. Son fils commandait chez Kevin. Il est mort mardi. Elle a pas laissé d'avis."]
      ], { sansBandes: true, enRoulant: true, distance: true }),
      { type: 'eliminer', texte: 'Kevin Disruptif, place Plumereau, en trottinette. Il ne marche jamais, il glisse.', cibles: [{ qui: 'civil', nom: 'Kevin Disruptif', typeCivil: 'fetard', ou: 'plumereau', dx: -10, pv: 50, ia: { mode: 'cible', vue: 60 }, vitesse: 90 }], gardes: [{ qui: 'garde', ou: 'plumereau', dx: 20, dy: 10 }] }
    ],
    recompense: { argent: 3500 }, apres: apresContrat(["Le gamin à la trottinette. L'appli marche toujours. Un fonds l'a rachetée ce matin. Elle livre en quinze minutes, maintenant.", "Disparition tragique d'un jeune entrepreneur place Plumereau. Son application, reprise par un fonds, annonce une nette amélioration de ses délais de livraison."]),
    morale: 'Un fonds a racheté l\'appli le lendemain. Elle livre en quinze minutes, maintenant.'
  }
];

/* ======================================================================
   Ivanka : sa vie, ses rendez-vous. Elle accepte, refuse ou part selon ce qu'elle a vu de toi
   ====================================================================== */
export const IVANKA = {
  rendezVous: [
    {
      id: 'rdv1', meteo: 'bruine', titre: 'Un café à 4 h 15', lieu: { t: [118, 29] }, requis: ['depanneuse'], resume: 'sur le quai, sous le pont Wilson',
      // menacée à la fourrière, elle ne vient que si elle a entendu dire que tu aides les gens
      condition: () => C().ivanka1 !== 'menace' || ETAT.conscience.aumones >= 3,
      etapes: [
        code(() => { R.mission.iv = creer({ qui: 'ivanka', t: [116, 29], faction: 'civil', ia: { mode: 'immobile' }, arme: null }); }),
        dialogue(() => [
          ['?', "Sous le pont Wilson, en pleine nuit. Au-delà des arches, une bruine fine. Deux cafés de distributeur posés sur le parapet. En dessous, la Loire passe, noire, sans un bruit."],
          ...(C().ivanka1 === 'menace' ? [['ivanka', "On m'a parlé d'un type qui file des billets aux gens qui dorment dehors. Je voulais voir si c'était le même que celui au flingue, à la fourrière. Je sais toujours pas."]] : C().ivanka1 === 'cafe' ? [['ivanka', "Les cafés, je les ai pris au distributeur de la gare. Donc tu me dois toujours un café. Un vrai, avec une tasse."]] : [['ivanka', "Le client qui paie. T'as appelé, je suis venue. Je sais pas encore pourquoi."]]),
          ['ivanka', "Il bruine. Sous le pont, ça compte pour du sec. C'est mon salon, ici : la Loire pour la télé, le distributeur pour le bar."],
          ['ivanka', "Moi, mon heure, c'est 4 h 15. Le Marché recalcule toute la ville. Pendant qu'il compte tout le monde, personne regarde personne."],
          ['mercure', "Et toi, tu fais quoi, pendant qu'il compte ?"],
          ['ivanka', "J'enlève des voitures. Le jour, à des gens qui vont rater le boulot à cause de moi. La nuit, à des gens qu'on va saisir, pour que l'huissier les trouve pas. Le jour paie la nuit."],
          ['ivanka', "Je les cache chez Dédé, à la casse. Je les rends quand ça se tasse. J'appelle ça la fourrière des pauvres. C'est pas un très bon nom. J'en ai pas d'autre."],
          ['ivanka', "Baba dit que je suis une voleuse qui rend. Elle dit que c'est le pire genre : personne sait comment te dire merci."],
          ['ivanka', "Après, je rentre. Je me couche. Je regarde le plafond jusqu'à ce que Baba fasse le café."],
          { qui: 'ivanka', question: 'Elle te regarde par-dessus son gobelet.', cle: 'rdv1', options: [
            { t: '« T\'as besoin d\'un chauffeur, la nuit ? »', v: 'recrute', effet: () => relation('ivanka', 8), suite: [['ivanka', "Un chauffeur qui vole des voitures pour m'aider à en cacher. Baba serait fière. Elle braquait des bureaux de poste, à Plovdiv. Elle dit que c'était politique."], ['ivanka', "Je t'appellerai. Peut-être."]] },
            { t: '« Moi aussi, je regarde le plafond. »', v: 'tendre', effet: () => relation('ivanka', 14), suite: [['ivanka', "Le tien a des fissures ?"], ['mercure', "Une. Au-dessus du canapé du garage."], ['ivanka', "Le mien en a une en forme de Loire. Je l'appelle la Loire. J'ai pas beaucoup d'imagination, à cinq heures du matin."]] },
            { t: 'Ne rien dire. Boire le café.', v: 'silence', effet: () => relation('ivanka', 10), suite: [['?', "Ils boivent. Le café est froid. Ni l'un ni l'autre ne le dit."], ['ivanka', "T'es le premier mec qui sait fermer sa gueule au bon moment. Me fais pas regretter de l'avoir remarqué."]] }
          ] }
        ])
      ],
      recompense: { argent: 0 }, morale: 'Un café froid sous le pont Wilson, à l\'abri de la bruine. Elle t\'a dit ce qu\'elle fait. Tu ne lui as pas dit ce que tu fais.'
    },
    {
      id: 'rdv2', meteo: 'nuageux', titre: 'La virée', lieu: 'appartPorte', requis: ['rdv1', 'liquidation'], resume: 'elle veut voir la Tour de près',
      condition: () => ivankaLa(),
      etapes: [
        dialogue([['ivanka', "Je descends. Ce soir, c'est toi qui conduis. Je veux voir la Tour Indice de près. Quatre ans que je bosse pour eux, j'ai jamais vu leur porte d'entrée."]], { sansBandes: true, enRoulant: true, distance: true }),
        { type: 'compagnon', qui: 'ivanka' },
        { type: 'voiture' },
        { type: 'aller', cible: 'esplanade', texte: 'Emmène Ivanka sur l\'esplanade du Dividende, au pied de la Tour Indice.', vehicule: true, rayon: 60 },
        dialogue(() => [
          ['?', "L'esplanade du Dividende. La Tour Indice disparaît dans les nuages bas. Au pied, un taureau en bronze et un vigile qui dort debout."],
          ['ivanka', "C'est ça ? Une tour en verre et une vache en bronze ?"],
          ['mercure', "C'est un taureau."],
          ['ivanka', "Mon grand-père élevait des bêtes, près de Plovdiv. Je sais reconnaître une vache qui se prend pour un taureau."],
          ['ivanka', "Je croyais que ça me ferait quelque chose, de la voir. C'est juste moche et cher."],
          ...(C().sablier === 'paye' ? [['ivanka', "Le banquier de Plumereau. La Duchesse tient du Courtier que quelqu'un l'a laissé filer contre vingt mille. Tu sais ce que j'en pense ? Moi non plus. Ça dépend de ce que t'as fait des vingt mille."]] : C().sablier === 'tue' ? [['ivanka', "Le banquier de Plumereau, à la radio. Une balle, devant un gala contre la précarité. Au boulot, les gars rigolaient. Moi, en montant, j'ai regardé tes mains."]] : []),
          ...(C().odile === 'cachee' ? [['ivanka', "Ta mère a refait l'ourlet de tous les rideaux de Baba. Elles se disputent sur le sel. C'est bon signe."]] : []),
          ['ivanka', "Mercure. Chez moi, y a Baba, des tomates, une fissure en forme de Loire au plafond" + (C().odile === 'cachee' ? ", ta mère," : "") + " et un lit trop grand. Toi, tu dors sur un canapé de garage avec un ressort dans le dos."],
          { qui: 'ivanka', question: 'Elle ne te regarde pas. Elle regarde la tour.', cle: 'vivreIvanka', options: [
            { t: 'Emménager chez elle.', v: true, effet: () => { relation('ivanka', 20); ETAT.logement = 'prebendes'; ETAT.loyer = 300; }, suite: [['ivanka', "Le loyer, on partage. Les armes restent dans la voiture. Et tu enlèves tes chaussures."], ['mercure', "Même quand on tire sur la porte ?"], ['ivanka', "Surtout. Le parquet est d'origine. Baba l'a ciré en 1987, elle le dit à tout le monde."]] },
            { t: '« Pas maintenant. Pas avec ce qui arrive. »', v: false, effet: () => relation('ivanka', -5), suite: [['ivanka', "Rien arrive jamais maintenant, avec toi."], ['ivanka', "Ramène-moi."]] }
          ] }
        ]),
        { type: 'aller', cible: 'appartPorte', texte: 'Ramène Ivanka aux Prébendes.', vehicule: true, rayon: 40 },
        { type: 'compagnon', qui: 'ivanka', part: true, vers: 'appartIvanka' }
      ],
      recompense: { argent: 0 }, morale: () => C().vivreIvanka ? 'Tu as une clé des Prébendes, une moitié de loyer, et l\'ordre d\'enlever tes chaussures.' : 'Tu as dit pas maintenant. Elle a monté l\'escalier sans se retourner.'
    },
    {
      id: 'rdv3', meteo: 'averse', titre: 'La voiture à l\'arrêt', lieu: 'appartPorte', requis: ['rdv2', 'conseil'], resume: 'parler, moteur coupé',
      condition: () => ivankaLa(),
      etapes: [
        { type: 'voiture', texte: 'Prends une voiture et passe la chercher aux Prébendes.' },
        { type: 'aller', cible: 'appartPorte', texte: 'Les Prébendes. Gare-toi en bas, doucement. Elle t\'attend.', vehicule: true, rayon: 40, lent: true },
        dialogue(() => [
          ['?', C().vivreIvanka ? "Une voiture à l'arrêt en bas de chez vous, aux Prébendes, moteur coupé. La pluie fait des rivières sur le pare-brise. Ivanka ne descend pas. Elle n'a pas envie de remonter non plus." : "Une voiture à l'arrêt devant les Prébendes, moteur coupé. La pluie fait des rivières sur le pare-brise. Ivanka est montée. Elle met un moment avant de parler."],
          ['ivanka', "Baba a fait des tomates farcies avec des tomates pas mûres. C'était dégueulasse. On a tout mangé."],
          ...(C().odile === 'cachee' ? [['ivanka', "Ta mère a dit que c'était très bon. Elle ment super bien, ta mère. Je me demande de qui tu tiens ça."]] : []),
          ['ivanka', "Dédé m'a gardé onze voitures, ce mois-ci. Dans trois, y a des gens qui dorment. Il leur laisse la clé des toilettes de la casse."],
          ['ivanka', "La manif des parapluies, c'est dans trois semaines. J'ai trois cents personnes. Ils feront pleuvoir, évidemment. On aura des parapluies. Ils prévoient tout, sauf les trucs cons."],
          ['ivanka', "La radio a dit « ancien président de l'association ». J'ai demandé autour de moi. Toute la cité savait. Moi pas."],
          ...(C().ivanka1 === 'menace' ? [['ivanka', "Le premier soir, tu m'as braqué un flingue pour une bagnole. Je l'ai pas oublié. Je l'ai rangé."]] : []),
          ['ivanka', "Qu'est-ce que t'as fait, Mercure ? À Lille. Et avant Lille."],
          { qui: 'mercure', question: 'Elle regarde la pluie sur le pare-brise. Pas toi.', cle: 'aveuIvanka', options: [
            { t: 'Tout lui dire. La signature, l\'argent, Lille.', v: 'dit', suite: [
              ['mercure', "C'est moi qui ai vendu le Registre. J'étais président de l'asso, j'ai signé. Soixante mille, et la dette de ma mère effacée pour trois ans."],
              ['mercure', "Après, je suis parti à Lille. Je récupérais l'argent des gens pour une agence. Je frappais trois coups à la porte. Comme les huissiers."],
              ['?', "Elle ouvre la portière. Elle sort sous la pluie, marche jusqu'au bout de la rue. Elle reste là un moment. Puis elle revient, trempée, et elle remonte."],
              ['ivanka', "Tu dis la vérité comme on vomit. Ça soulage, et c'est dégueulasse."],
              ['ivanka', "Je reste. Pas pour toi. Pour voir ce que tu vas en faire."]
            ] },
            { t: '« Du recouvrement. Rien d\'intéressant. »', v: 'ment', suite: [['ivanka', "Du recouvrement. D'accord."], ['?', "Elle descend. Elle referme la portière doucement, sans la claquer. Elle ne se retourne pas."]] },
            { t: 'Ne rien dire. Rallumer le moteur.', v: 'tait', suite: [['?', "Le moteur tousse, puis il prend."], ['ivanka', "Baba dit qu'un homme qui se tait a toujours quelque chose à vendre. Je lui ai répondu que t'avais déjà vendu. Elle a rigolé. Moi pas."]] }
          ] }
        ])
      ],
      recompense: { argent: 0 }, morale: () => ({ dit: 'Elle a marché jusqu\'au bout de la rue, et elle est revenue. Trempée. Elle n\'a rien promis.', ment: 'Elle a refermé la portière doucement. Tu as gardé ton secret, et perdu ta passagère.', tait: 'Le moteur a redémarré. Elle n\'a plus posé de question. Elle les garde.' }[C().aveuIvanka] || '')
    }
  ]
};

/* ======================================================================
   La rue : ce qu'on se dit en voiture (en fonction de ce qu'on a fait), les cabines, le garage
   ====================================================================== */
export const RUE = {
  // ce qu'on se dit en voiture : selon qui est assis à côté, la mission en cours et ce qu'on a vécu ensemble
  get trajet() {
    const c = C(), m = R.mission ? R.mission.def.id : null;
    const v = M.joueur && M.joueur.vehicule;
    const passager = v && v.passagers ? v.passagers.find((q) => q.compagnon) : null;
    const qui = passager ? passager.type : null;
    // l'allié de la nuit du convoi occupe la place de l'Architecte : c'est lui qui parle, jamais un absent
    if (qui === 'liquidateur') return { ivanka: [], architecte: [
      { l: [['liquidateur', "Feu orange. Vous pouvez passer. Je ne note plus."]] },
      { l: [['liquidateur', "Avenue de Grammont, le convoi roule à cinquante. Toujours. Le Président dit que c'est une question d'exemplarité."]] },
      { l: [['mercure', "Tu dors, des fois ?"], ['liquidateur', "Le mardi, le jeudi, le samedi. Sur une chaise, à la clinique. Quatre heures."]] },
      { l: [['liquidateur', "Vous conduisez mieux que mes anciens collègues. La plupart sont morts. Ça n'a pas de rapport."]] },
      { l: [['liquidateur', "Lison demande qui a payé. Je lui ai dit : un client."]], si: () => c.liquidateur === 'dialyse' },
      { l: [['liquidateur', "Lison m'a demandé pourquoi on n'allait pas à la clinique, jeudi. J'ai dit que la machine était en panne."]], si: () => c.liquidateur === 'epargne' },
      { l: [['liquidateur', "Vous m'avez donné votre parole. Je l'ai rangée avec les papiers importants."]], si: () => c.pacte === 'parole' },
      { l: [['liquidateur', "Vous ne m'avez rien promis. C'est reposant. Je n'ai rien à tenir non plus."]], si: () => c.pacte === 'rien' }
    ] };
    if (qui === 'courtier') return { ivanka: [], architecte: [
      { l: [['courtier', "Associé, en toute transparence : si on meurt ce soir, j'ai pas d'héritiers. Tu veux pas être mon héritier ? Non ? On va regarder."]] },
      { l: [['courtier', "Cent douze. Tu te rends compte ? J'ai la cote d'un livreur. Pardon pour les livreurs, c'est des gens bien."]] },
      { l: [['courtier', "Doucement sur les dos-d'âne. J'ai tout mon patrimoine dans la doublure."]] },
      { l: [['courtier', "Cinq mille d'avance. Je les ai comptés trois fois. Je les recompte, ça te dérange pas ?"]], si: () => c.pacte === 'parole' },
      { l: [['courtier', "Tu m'as menacé, tout à l'heure. Je dis ça pour la relation client. On en reparlera."]], si: () => c.pacte === 'rien' }
    ] };
    // l'Architecte, une balle dans la hanche, sur la route de la clinique
    if (m === 'deuxCerveaux' && R.mission.liq) return { ivanka: [], architecte: [
      { l: [['architecte', "Pas de bosses. J'ai dit pas de bosses."]] },
      { l: [['architecte', "Parle-moi. N'importe quoi. Le prix du pain. Si je m'endors, ça va te coûter plus cher."]] },
      { l: [['architecte', "Gamin. La clé. Si je tombe dans les pommes, c'est la poche gauche."]] },
      { l: [['mercure', "Ça va ?"], ['architecte', "Je saigne sur ta banquette. Elle était déjà sale. Roule."]] }
    ] };
    const architecte = [
      { l: [['architecte', "Tu conduis comme à seize ans. Trop vite, et en coupant les virages."]] },
      { l: [['architecte', "Quarante et une caméras depuis le garage. J'ai compté."], ['mercure', "Et combien qui marchent ?"], ['architecte', "Toutes. Indice les entretient mieux que les lampadaires."]] },
      { l: [['architecte', "Arrête de sourire quand tu dérapes."], ['mercure', "Je souris pas."], ['architecte', "Je t'entends sourire."]] },
      { l: [['architecte', "Ne conduis pas comme ça devant moi. J'ai cinquante-cinq ans et un sens esthétique."]] },
      { l: [['architecte', "Si je meurs, tu effaces le disque du garage. Le gris. Pas le noir."], ['mercure', "Y a quoi, sur le noir ?"], ['architecte', "Le local de Rabelais. Ta mère qui coud les banderoles. Toi à dix-sept ans, avec un micro trop grand. Garde-les."]] },
      { l: [['architecte', "Le badge de Sacha sent le sapin désodorisant. Une voiture neuve, ça sent ça."]], si: () => m === 'assemblee' },
      { l: [['architecte', "Trois micros. Un sous la table, un dans le faux plafond, un dans la plante verte. Il y a toujours une plante verte."]], si: () => m === 'assemblee' },
      { l: [['architecte', "Si on se fait prendre, tu ne me connais pas."], ['mercure', "Je te connais pas. Ça fait trois ans."]], si: () => m === 'assemblee' },
      { l: [['architecte', "Porte trois, quai de chargement. Le code n'a pas changé depuis 2019. Personne ne change jamais les codes."]], si: () => m === 'deuxCerveaux' },
      { l: [['architecte', "Dans l'entrepôt, tu ne me poses pas de question sur l'auteur. Tu me laisses travailler."], ['mercure', "J'ai rien dit."], ['architecte', "Tu le dis très fort."]], si: () => m === 'deuxCerveaux' },
      { l: [['architecte', "Prends le pont Napoléon, pas le pont Wilson. Moins de caméras, plus de nids-de-poule. Je préfère les nids-de-poule."]], si: () => m === 'deuxCerveaux' },
      { l: [['architecte', "Le banquier de Plumereau. Tu l'as laissé partir avec ses vingt mille."], ['mercure', "Ses vingt mille sont dans ma poche."], ['architecte', "C'est bien ce que je dis."]], si: () => c.sablier === 'paye' },
      { l: [['architecte', "La Banque du Sablier a un nouveau président. Première décision : fermer la ligne de crédit de la cité. Le communiqué était très bien écrit."]], si: () => c.sablier === 'tue' },
      { l: [['architecte', "Douze mille, le rachat de ta mère. Je ne te demande pas d'où ils viennent."], ['mercure', "Tu demandes quand même."], ['architecte', "Je demande en ne demandant pas. C'est plus poli."]], si: () => c.odile === 'rachetee' },
      { l: [['architecte', "Ta mère chez la grand-mère d'Ivanka. Deux femmes, une radio, des tomates. Le Conseil ne cherche jamais dans les cuisines."]], si: () => c.odile === 'cachee' },
      { l: [['architecte', "T'as sorti le Glock devant ta mère."], ['mercure', "Change de sujet."], ['?', "Il ne change pas de sujet. Il se tait jusqu'au pont."]], si: () => c.odile === 'combat' },
      { l: [['architecte', "Je suis passé au foyer Article 12. Une télé de 2008 et le code du wifi scotché au mur. Ta mère a pris la télécommande. Personne n'ose la lui reprendre."]], si: () => c.odile === 'foyer' },
      { l: [['architecte', "Tu me l'as dit, sur le canapé. Je t'en veux toujours. Mais en face. C'est mieux que dans le dos."]], si: () => c.aveuArchi === 'dit' && !c.aveuChambre },
      { l: [['mercure', "T'as déjà été heureux, toi ?"], ['architecte', "Une fois. Un programme a compilé du premier coup. J'ai pleuré. Hélène, elle..."], ['?', "Il ne finit pas."]], si: () => fait('deuxCerveaux') }
    ];
    const ivanka = [
      { l: [['ivanka', "Tourne à gauche. Non, ton autre gauche. T'as volé ton permis aussi ?"]] },
      { l: [['ivanka', "Baba dit qu'un homme qui roule vite a peur d'arriver."], ['mercure', "Et un homme qui roule doucement ?"], ['ivanka', "Il a peur de partir. Elle a réponse à tout. C'est épuisant."]] },
      { l: [['ivanka', "Tu crois qu'il fait beau quelque part ?"], ['mercure', "À Joué. Ma mère dit qu'il fait toujours beau à Joué."], ['ivanka', "C'est vrai, en plus. J'y suis née. Personne sait pourquoi."]] },
      { l: [['ivanka', "Arrête de regarder tes rétros comme si le CAC 40 allait apparaître dedans."], ['mercure', "Il apparaît toujours dedans."]] },
      { l: [['ivanka', "Si tu cales, je prends le volant. J'ai le permis poids lourd, moi. Et le CACES nacelle."]] },
      { l: [['ivanka', "Ralentis devant la pharmacie de garde. Je fais coucou à Nadia. Elle me met de côté de l'insuline pour une dame qui dort dans sa voiture."]] },
      { l: [['ivanka', "Si tu tues encore un passant devant moi, je descends. Je te préviens une fois. Une."]], si: () => ETAT.conscience.civils > 3 },
      { l: [['ivanka', "La première fois, t'as sorti un flingue pour récupérer ta caisse. J'y repense à chaque feu rouge."]], si: () => c.ivanka1 === 'menace' },
      { l: [['ivanka', "Tu me dois toujours un café. Baba dit qu'un café promis, c'est une dette de sang. Elle exagère. Un peu."]], si: () => c.ivanka1 === 'cafe' && !fait('rdv1') },
      { l: [['ivanka', "Le banquier de Plumereau. Vingt mille, d'après le Courtier. Il le raconte à tout le monde, ce con."], ['mercure', "Il raconte beaucoup de choses."], ['ivanka', "Je regarde pas ce qu'il raconte. Je regarde ce que t'achètes."]], si: () => c.sablier === 'paye' },
      { l: [['ivanka', "Le banquier de Plumereau. À la radio, ils ont dit « départ non anticipé ». Ils ont des mots pour tout."]], si: () => c.sablier === 'tue' },
      { l: [['ivanka', "Ta mère m'a appris le point de chausson. Elle dit que c'est le seul qui tient sous la pluie."]], si: () => c.odile === 'cachee' },
      { l: [['ivanka', "Ta mère et Baba se disputent sur le sel. En deux langues. Personne gagne, tout le monde mange."]], si: () => c.odile === 'cachee' },
      { l: [['ivanka', "Douze mille, le rachat de ta mère. Je fais pas la morale. Je demande juste combien de contrats ça fait."], ['mercure', "..."], ['ivanka', "D'accord. Ça répond."]], si: () => c.odile === 'rachetee' },
      { l: [['ivanka', "On m'a raconté, pour le 15. Le Glock, devant ta mère."], ['mercure', "Qui t'a raconté ?"], ['ivanka', "Tout le monde. C'est ça, le problème."]], si: () => c.odile === 'combat' },
      { l: [['ivanka', "Je suis passée au foyer Article 12. Ta mère m'a présentée comme ta « collègue ». Avec des guillemets dans la voix."]], si: () => c.odile === 'foyer' },
      { l: [['ivanka', "J'ai rêvé qu'on avait une maison. Pas grande. Avec du ciel au-dessus."], ['mercure', "Du ciel ?"], ['ivanka', "Bleu. Je sais, c'est con. Regarde la route."]], si: () => c.vivreIvanka === true },
      { l: [['ivanka', "T'as encore laissé tes chaussures au milieu du couloir. Baba a failli se tuer. Elle t'aime bien quand même, c'est louche."]], si: () => c.vivreIvanka === true },
      { l: [['ivanka', "Ton canapé à ressort, il tient toujours ? Non, réponds pas. Je m'en fous. Un peu."]], si: () => c.vivreIvanka === false },
      { l: [['ivanka', "Soixante mille. J'y repense, des fois. Pas au chiffre. Au fait que t'avais vingt-trois ans."]], si: () => c.aveuIvanka === 'dit' },
      { l: [['ivanka', "« Du recouvrement. Rien d'intéressant. » C'est ce que t'as dit, hein ?"], ['mercure', "..."], ['ivanka', "Je retiens les phrases. C'est mon défaut."]], si: () => c.aveuIvanka === 'ment' },
      { l: [['ivanka', "Tu me diras, un jour. Pour Lille. Pas ce soir. Ce soir, je suis fatiguée."]], si: () => c.aveuIvanka === 'tait' },
      { l: [['ivanka', "Momo a fermé le Byzance. Il a laissé la broche dans la vitrine. Elle tourne plus, mais elle est là."]], si: () => fait('tooBig') },
      { l: [['ivanka', "Deux cent cinquante mille, ta tête. Dédé dit que c'est plus que toutes ses voitures réunies. Il avait l'air vexé."]], si: () => fait('contreMarche') },
      { l: [['ivanka', "Quelqu'un a repeint le prénom de Sacha sur la tour 4. En vert. J'ai pas demandé qui."]], si: () => c.sacha === 'tue' },
      { l: [['ivanka', "Ton copain Sacha fait le taxi gratuit pour les vieux de Rabelais. Celui qui vous a vendus. Je sais pas quoi en penser. Toi non plus, je crois."]], si: () => c.sacha === 'epargne' },
      { l: [['ivanka', "Marseille. T'as payé pour qu'il disparaisse. C'est gentil, ou c'est lâche ? Je cherche encore."]], si: () => c.sacha === 'parti' },
      { l: [['ivanka', "On dit que t'as payé la dialyse d'une gamine. La fille du type au manteau. Je t'aurais pas cru capable. Je dis pas ça méchamment."]], si: () => c.liquidateur === 'dialyse' },
      { l: [['ivanka', "Baba compte encore jusqu'à cent, des fois, quand elle a peur. Elle arrive jamais à cent."]], si: () => !!c.ivankaSauveeParLiq },
      { l: [['ivanka', "T'as dormi combien d'heures ? Je te demande pas pour l'Architecte. Je te demande combien d'heures."]], si: () => !!c.mortarchitecte },
      { l: [['ivanka', "Ta mère m'a appelée. Sacha dort sur son palier, sur un tapis de bain. Elle lui fait des pâtes. Elle lui pardonne pas. Elle lui fait des pâtes."]], si: () => !!c.odileSauveeParSacha },
      { l: [['ivanka', "J'ai appelé le Centre Article 12. Quarante minutes de musique d'attente. Vivaldi. Si je tue quelqu'un un jour, ce sera Vivaldi."]], si: () => !!c.odileInternee },
      { l: [['ivanka', "L'autre nuit, rue Nationale, les distributeurs crachaient des billets. Personne les ramassait. Les gens avaient peur que ce soit un piège. Trois ans de Marché, voilà."]], si: () => fait('blackMonday') },
      { l: [['ivanka', "Ton parapluie avec le zéro. Tu l'as gardé ? Me mens pas, je l'ai vu dans le coffre."]], si: () => !!c.parapluie },
      { l: [['ivanka', "Demain soir, la Tour. Je viens. Me demande pas pourquoi, je saurais pas quoi répondre."]], si: () => fait('retournement') && !fait('derniereCotation') && !!c.plan && c.plan !== 'seul' },
      { l: [['ivanka', "Tu vas y aller seul. Je le vois à ta façon de tenir le volant. T'es con, Mercure."]], si: () => c.plan === 'seul' }
    ];
    return { architecte, ivanka };
  },
  // le Fantôme, depuis les cabines : une ou deux phrases, souvent coupées, qui savent ce qui s'est passé
  get cabines() {
    const c = C();
    const l = [
      [['fantome', "Il pleut quand ils ont peur que vous sortiez. Prends le calendrier des expulsions et le bulletin météo de Radio Dividende. Pose l'un sur l'autre."]],
      [['fantome', "Pourquoi 4 h 15 ? Parce qu'à cette heure-là, les serveurs coûtent le moins cher. Toute la ville est recalculée au tarif heures creuses."]],
      [['fantome', "Sous le pont Wilson, le Prophète lit la Bourse pour savoir s'il va pleuvoir. Il a raison neuf fois sur dix. La dixième, c'est une panne de drone."]],
      [['fantome', "La Casse à Dédé, à l'ouest, rachète tout ce qui roule. Même ce qui n'est pas à toi. Surtout ça."]]
    ];
    if (!c.cession) l.push([['fantome', "Le Courtier garde tout. Les montres, les dettes, les papiers. Surtout les papiers qui portent une signature."]]);
    if (!fait('quinze')) l.push([['fantome', "Ta mère a quelque chose à moi. Elle te le donnera quand tu auras posé les bonnes questions."]]);
    if (fait('deuxCerveaux') && architecteVivant()) l.push([['fantome', "Comment va sa hanche ?"], ['?', "Elle raccroche avant que tu répondes."]]);
    if (fait('trahison')) l.push([['fantome', "Le camion de l'asso, avec Sacha au volant. Il calait à chaque feu. On chantait fort, pour couvrir le démarreur. Je..."], ['?', "Coupé."]]);
    if (fait('liquidateur')) l.push([['fantome', "Vautrin tient un carnet. Trois cent douze noms, une fleur à côté de chacun. Le mien y est. Il m'a dessiné une tulipe."]]);
    if (c.mortarchitecte) l.push([['fantome', "..."], ['?', "Une respiration, longtemps, dans le combiné. Puis elle raccroche sans avoir rien dit."]]);
    if (fait('retournement')) l.push([['fantome', "Je t'appelle pour rien. Je voulais entendre respirer quelqu'un qui ne soit pas un serveur."]]);
    return l;
  },
  // ce que dit l'Architecte quand on passe au garage sans mission : une phrase, qui change avec l'histoire
  get archiQg() {
    const c = C();
    // l'Architecte connaît la signature : par Mercure, ou par le Président la nuit de l'enlèvement
    const parDaubrac = c.aveuArchi !== 'dit' && fait('personne') && c.sauve === 'architecte';
    const l = [
      [['architecte', "Les munitions sont sur l'établi. Elles se paient, au Comptable. Il m'a fait signer un reçu pour une boîte de neuf millimètres. À moi."]],
      [['architecte', "Ton téléphone, touche T. Les missions, les contrats, la boutique. Et la page conscience. Lis-la de temps en temps."]],
      [['architecte', "Ferme la bâche en entrant. Pas pour la pluie. Les drones regardent dans les garages ouverts. C'est dans leur cahier des charges."]]
    ];
    if (!fait('quinze')) l.push([['architecte', "La radio de ta mère. Une lampe grillée. Je la répare la semaine prochaine. Ça fait deux ans que je dis la semaine prochaine. Elle aime bien que je passe."]]);
    if (!fait('canape')) l.push([['architecte', "Tu dors sur le canapé ? Le ressort de gauche, c'est le mien. Je l'ai façonné pendant trois ans."]]);
    if (fait('depanneuse') && ivankaLa()) l.push([['architecte', "La fille de la fourrière. Ivanka. Garde-la loin de tout ça. Ou près de toi. Mais décide."]]);
    if (fait('assemblee')) l.push([['architecte', "Ciel Couvert. Quatre millions deux pour de la pluie. Voté entre le point trois et le parking du personnel."]]);
    if (fait('assemblee') && !fait('deuxCerveaux')) l.push([['architecte', "« L'auteur du code. » Ne me regarde pas comme ça. Mange quelque chose."]]);
    if (c.aveuArchi === 'dit') l.push([['architecte', "Je repense à Hélène. À tout ce que je lui ai dit, dans ma tête, pendant trois ans. Je voudrais..."]]);
    if (c.odile === 'rachetee' && !c.odileInternee) l.push([['architecte', "Ta mère m'a appelé. Elle a l'électricité, la radio marche toute seule. Elle n'a plus besoin de moi. Elle avait l'air déçue. Moi aussi."]]);
    if (c.odileInternee) l.push([['architecte', "J'ai écrit au Centre Article 12. Réponse automatique : « Votre demande a bien été prise en compte. » Trois fois."]]);
    if (c.odile === 'cachee') l.push([['architecte', "Ta mère m'a appelé de chez la grand-mère d'Ivanka. Elles ont une radio qui marche. Elle dit qu'elle n'a plus besoin de moi. Je l'ai mal pris."]]);
    if (c.odile === 'foyer') l.push([['architecte', "Je suis passé au foyer. Ta mère a pris la télécommande, et personne n'ose la lui reprendre. Elle va bien. Je crois."]]);
    if (c.odile === 'combat') l.push([['architecte', "Ta mère ne répond pas. Ni à toi ni à moi. Je laisse sonner dix fois, je raccroche, je rappelle le lendemain."]]);
    if (fait('chambre15')) l.push([['architecte', "J'ai gardé le bracelet de la clinique. À la place de la cote, ils ont imprimé un tiret. C'est la meilleure note que j'aie eue depuis trois ans."]]);
    if (c.sacha === 'tue') l.push([['architecte', "Malika est passée au garage. Elle n'a rien dit. Elle a posé une boîte de gâteaux sur l'établi, et elle est repartie. Je ne les ai pas mangés."]]);
    if (c.sacha === 'epargne') l.push([['architecte', "Sacha est passé. Il est resté sur le pas de la porte. Il n'est pas entré. Je n'aurais pas su quoi lui dire non plus."]]);
    if (c.sacha === 'parti') l.push([['architecte', "Une carte de Marseille, pour toi. La mer, un bateau. Au dos, un seul mot. Je l'ai mise sur le frigo."]]);
    if (c.liquidateur === 'dialyse' && !c.mortliquidateur) l.push([['architecte', "T'as payé la dialyse de la fille du type qui m'a tiré dessus. Je refais le calcul. Je ne tombe pas sur ton résultat."]]);
    if (c.liquidateur === 'epargne' && !c.mortliquidateur) l.push([['architecte', "Tu as laissé partir le type qui m'a mis une balle dans la hanche. Je ne dis rien. Ma hanche dit des choses."]]);
    if (c.liquidateur === 'tue') l.push([['architecte', "Le Liquidateur. Aux Halles. J'aurais cru être content. Je suis surtout fatigué."]]);
    if (c.mortliquidateur && (c.liquidateur === 'epargne' || c.liquidateur === 'dialyse')) l.push([['architecte', "Tu l'avais épargné aux Halles. Il est mort quand même. Je ne sais pas quoi faire de ces deux phrases ensemble."]]);
    if (parDaubrac) l.push([['architecte', "Daubrac m'a montré ta signature avec un café. Il a mis du sucre dans le mien sans demander. C'est ça que je n'arrive pas à oublier."]]);
    if (c.cession) l.push([['architecte', "L'acte de cession est sous l'établi. Je ne l'ai pas lu. Je connais l'écriture."]]);
    if (fait('blackMonday')) l.push([['architecte', "L'autre nuit, les feux clignotaient orange dans toute la ville. Trois ans que je n'avais pas vu un feu hésiter."]]);
    if (fait('retournement')) l.push([['architecte', "Elle est vivante. Je le dis à voix haute toutes les heures, pour vérifier que ça tient."]]);
    return l;
  },
  // ce que l'Architecte raconte du passé, un souvenir par soirée, dans l'ordre où le joueur peut l'entendre
  get souvenirs() {
    const c = C();
    const parDaubrac = c.aveuArchi !== 'dit' && fait('personne') && c.sauve === 'architecte';
    const camion = ['architecte', "Sacha conduisait le camion de l'asso. Il chantait faux exprès dans l'escalier, pour faire rire ta mère."];
    return [
      { id: 'local', si: () => fait('arrivee'), lignes: [
        ['architecte', "Le local de Rabelais, il y a onze ans. Un radiateur sur deux, et une machine à café qu'Hélène réparait avec un trombone."],
        ['architecte', "Toi, t'avais dix-sept ans. L'atelier rap du jeudi. Tu piquais les feutres de l'atelier dessin, tout le monde l'a vu. On trouvait ça bon signe. Un gamin qui vole des feutres, il a quelque chose à écrire."]] },
      { id: 'registre', si: () => fait('dividende'), lignes: [
        ['architecte', "Au début, le Registre, c'était un cahier. Qui doit quoi à qui, dans l'escalier. Deux cents euros pour un loyer, quatre-vingts pour des lunettes."],
        ['architecte', "La cote comptait ce qu'on avait rendu, ce qu'on avait donné, et le temps passé pour les autres. Le temps, gamin. Personne n'avait jamais compté ça."],
        ['mercure', "Et maintenant ?"],
        ['architecte', "Maintenant ils ont gardé les colonnes. Ils ont juste supprimé la troisième."]] },
      { id: 'hymne', si: () => fait('canape'), lignes: [
        ['architecte', "Tu as écrit Article 15 en une nuit, sur le capot du camion de Sacha. Hélène l'avait mis en sonnerie sur son... Enfin. Je l'entends encore quand un portable sonne dans le tram."],
        ['mercure', "Je chante plus."],
        ['architecte', "Tu fredonnes. Faux, toujours au même endroit, au deuxième couplet. C'est comme ça que je sais que t'es pas complètement parti."]] },
      { id: 'helene', si: () => fait('mainInvisible') && !fait('chambre15'), lignes: c.aveuArchi === 'dit'
        ? [['architecte', "Hélène écrivait la nuit, avec des mitaines, parce que le local n'était pas chauffé. Elle disait qu'un système qu'on ne peut pas lire ne peut pas être juste."],
          ['architecte', "Trois ans que je lui en veux. Pour rien. Pour toi. Elle..."],
          ['?', "Il ne finit pas. La pluie tape sur la tôle."]]
        : [['architecte', "Hélène écrivait la nuit, avec des mitaines, parce que le local n'était pas chauffé. Elle disait qu'un système qu'on ne peut pas lire ne peut pas être juste."],
          ['architecte', "Et puis elle a..."],
          ['?', "Il ne finit pas. Il ne finit jamais, sur Hélène. Toi, tu sais qu'elle n'a rien vendu. Tu sais qui a signé. La pluie tape sur la tôle."]] },
      { id: 'sacha', si: () => fait('quinze'), lignes: c.sacha === 'tue'
        ? [camion, ['architecte', "Malika l'a fait enterrer à La Riche. Elle a mis son blouson de l'asso dans le cercueil. Je n'y suis pas allé. Je ne savais pas si j'avais le droit."]]
        : c.sacha === 'epargne'
          ? [camion, ['architecte', "Il fait le taxi, maintenant. Il ne fait pas payer les gens de la cité. Il croit que ça rachète quelque chose. Je ne lui ai pas dit que je fais pareil avec les radios."]]
          : c.sacha === 'parti'
            ? [camion, ['architecte', "Marseille. Il paraît qu'il conduit un bus, là-bas. Il doit chanter faux dans le bus. J'espère."]]
            : [camion, ['architecte', "Il ne passe plus. Il a une voiture neuve, une berline grise, garée en bas de la tour 4. À Rabelais, une voiture neuve, je me méfie. Je me méfie de moi de me méfier. Mais je me méfie."]] },
      { id: 'gardefou', si: () => fait('quinze') && !fait('chambre15'), lignes: [
        ['architecte', "Il y a six ans, des types ont vidé la caisse commune. Trois mille euros. Pour nous, c'était la fin du monde."],
        ['architecte', "Après, il a fallu mettre des... garde-fous. Des règles. Quelqu'un les a écrites."],
        ...(c.charte
          ? [['mercure', "« Rédacteur : l'Architecte. » C'est marqué sur la Charte."], ['?', "Il rallume sa cigarette, qu'il ne finira pas. Il ne répond pas."]]
          : [['?', "Il rallume sa cigarette, qu'il ne finira pas. Il ne dit pas qui."]])] },
      { id: 'dépréciation', si: () => fait('chambre15'), lignes: [
        ['architecte', "Le Garde-fou, je l'ai écrit un dimanche, en mangeant des chips. Vingt lignes. Je l'ai appelé dépréciation pour faire rire Hélène. Elle a voté contre. Elle avait..."],
        ['architecte', "Tout ce qu'ils font aujourd'hui passe par ces vingt lignes. Tu veux savoir ce que ça fait ? Rien. C'est ça, le pire. Ça ne fait rien du tout."]] },
      { id: 'signature', si: () => fait('chambre15'), lignes: c.aveuArchi === 'dit'
        ? [['architecte', "La signature. J'y pense tous les jours. En me rasant, surtout. Je ne sais pas pourquoi en me rasant."], ['architecte', "Je t'en veux, et je comprends. Je ne savais pas qu'on pouvait faire les deux en même temps. On peut. C'est fatigant."]]
        : parDaubrac
          ? [['architecte', "Tu ne me l'as pas dit. C'est Daubrac qui me l'a dit. Avec un café."], ['architecte', "J'aurais préféré l'entendre de toi. Même mal dit. Surtout mal dit."]]
          : [['architecte', "Quelqu'un a signé, il y a trois ans. Un jour tu me diras qui. Ou je le devinerai."], ['architecte', "Je préférerais que tu me le dises. Deviner, à mon âge, ça fatigue."]] },
      { id: 'pluie', si: () => fait('assemblee'), lignes: [
        ['architecte', "La nuit où t'es parti, il a fait sec. La dernière nuit sèche. Depuis, il pleut parce qu'ils paient."],
        ['architecte', "Quand j'étais gamin, il pleuvait une semaine sur trois. Ils ont acheté les deux autres. Et on a dit merci, on croyait que c'était bon pour les nappes phréatiques."]] },
      { id: 'prix', si: () => fait('blackMonday'), lignes: [
        ['architecte', "Ma mère tenait la caisse d'une épicerie, à Saint-Pierre-des-Corps. Elle faisait crédit sur un carnet à spirale. La moitié ne l'a jamais remboursée."],
        ['mercure', "Et elle disait quoi ?"],
        ['architecte', "Rien. Elle rachetait un carnet quand le premier était plein."],
        ['architecte', "Le Marché aurait fermé son épicerie en une semaine. Il aurait eu raison, d'ailleurs. C'est ça qui m'empêche de dormir."]] }
    ];
  },
  // une bière sur le canapé : ce qu'on se dit quand on ne travaille pas
  canape() {
    if (fait('retournement')) return [
      ['?', "Il a mis deux bières au frais. Et une troisième sur l'établi, à côté. Il ne dit pas pour qui."],
      ['architecte', "Elle ne boit pas de bière. Elle buvait du thé froid. Je ne sais pas pourquoi j'ai sorti une bière."]
    ];
    // après l'enlèvement, l'Architecte est vivant : il sait, par Mercure ou par le Président
    if (fait('personne')) return C().aveuArchi === 'dit' ? [
      ['?', "Il s'assoit sur le canapé avec précaution, comme sur une chaise de bureau qui pourrait se refermer sur lui."],
      ['architecte', "Merci d'être venu, à l'entrepôt. Je ne le redirai pas. Profites-en."]
    ] : [
      ['?', "Il ouvre deux bières. Il pose la tienne sur l'accoudoir, du côté où il n'est pas."],
      ['architecte', "Je ne t'en parlerai pas ce soir. Je voulais juste que tu saches que je sais. Bois."]
    ];
    if (fait('trahison')) return [
      ['?', "Il ne boit pas sa bière. Il la tient à deux mains, comme un gobelet de café dans une salle d'attente."],
      ['architecte', "Si ça tourne mal, je veux que tu saches un truc. Le canapé est à toi. Le ressort aussi. C'est mon testament. Il est court, mais il a été relu."],
      { qui: 'mercure', question: 'Le canapé, le ressort, la pluie sur la tôle.', options: [
        { t: 'Ça va pas mal tourner.', effet: () => relation('architecte', 1), suite: [['architecte', "T'as toujours mieux menti que moi. C'est pour ça qu'on t'a fait président."]] },
        { t: 'On sera deux sur le canapé. Après.', effet: () => relation('architecte', 3), suite: [['architecte', "Deux sur ce canapé ? Il tiendra pas. Mais d'accord. Après."]] },
        { t: 'Ne rien dire. Boire.', effet: () => relation('architecte', 2), suite: [['?', "Vous buvez. La bière est tiède. Personne ne se lève pour en chercher une autre."]] }
      ] }
    ];
    if (fait('chambre15')) return [
      ['?', "Il a gardé le bracelet de la clinique. Il le fait tourner autour de son poignet, en regardant la télé éteinte."],
      ['architecte', "Quarante euros de l'heure. J'ai fait le calcul de ce que j'ai coûté, là-bas. C'est plus que ce que le garage m'a rapporté en dix ans."],
      ['architecte', "Donc, d'après eux, je vaux moins que ma convalescence. C'est vexant. C'est surtout faux. Enfin. Je crois."]
    ];
    return [
      ['?', "Il ouvre deux bières sur le bord de l'établi. La pluie tape sur la tôle. Pendant dix minutes, personne ne parle."],
      ['architecte', "Tu sais ce qui me manque ? Les soirées où on parlait de rien. On croyait que c'était du temps perdu."]
    ];
  }
};

/* ======================================================================
   Les fins : chacune répond autrement à la même question, et chacune dit ce que sont devenus les autres
   ====================================================================== */
const destins = (fin) => {
  const c = C(), l = [];
  const libere = ['article15', 'aube', 'registre', 'krach', 'krachSang'].includes(fin);
  const radio = ['article15', 'aube', 'krachSang'].includes(fin);
  // la mère
  if (c.odileInternee) l.push(libere ? "Le Centre Article 12 a ouvert ses portes le troisième matin. Odile est rentrée à pied à Rabelais. Elle a relevé la machine à coudre et vérifié l'aiguille." : fin === 'rachat' ? "Mercure a fait sortir sa mère du Centre Article 12 le premier jour, d'une signature. Elle est rentrée à Rabelais sans lui dire un mot." : "Odile est toujours au Centre Article 12. Sa cote est « en cours de vérification ».");
  else if (fin === 'rachat') l.push("Le courrier de Tours Performance est arrivé chez Odile : cote 1 000, à vie. Elle l'a rangé sans l'ouvrir dans la boîte à couture, sous les boutons.");
  else if (c.odileSauveeParSacha && radio) l.push(fin === 'krachSang' ? "Odile a lu les quatre cent douze noms depuis sa cuisine de la tour 4. Personne n'a écouté jusqu'au bout. Elle, si." : "C'est la voix d'Odile qui a lu les quatre cent douze noms, depuis sa cuisine de la tour 4. Elle a buté sur le sien. Puis elle a continué.");
  else if (c.odile === 'rachetee') l.push(fin === 'aube' ? "Odile a entendu la radio, comme tout le monde. Elle a éteint le poste. Le lendemain soir, elle a mis deux couverts." : c.odileSait === 'verite' ? "Odile a une cote de 400 et une radio qui marche. Elle n'a jamais redemandé d'où venait l'argent." + (c.odile200 ? " Elle lui a rendu ses deux cents euros, dans une enveloppe." : "") : "Odile a une cote de 400 et une radio qui marche. Elle fait semblant de croire à ses concerts de Lille. Elle a l'habitude de faire semblant.");
  else if (c.odile === 'cachee') l.push(radio
    ? (fin === 'krachSang' ? "Odile a lu les quatre cent douze noms. Elle a buté sur le sien, puis elle a continué. Personne n'a écouté jusqu'au bout. Elle, si." : fin === 'aube' ? "Après la voix de son fils, c'est celle d'Odile qu'on a entendue. Elle a lu les quatre cent douze noms. Elle a buté sur le sien. Puis elle a continué." : "C'est la voix d'Odile qui a lu les quatre cent douze noms. Elle a buté sur le sien. Puis elle a continué.")
    : c.mortivanka ? "Quand Baba Rada est partie, Odile a gardé l'appartement des Prébendes. Elle arrose les tomates. Elle ne sait pas pour qui."
      : c.ivankaPartie ? "Odile garde l'appartement des Prébendes. Ivanka et Baba Rada lui ont laissé les clés et les tomates."
        : "Odile vit chez Baba Rada. Elles se disputent en deux langues sur le sel des tomates farcies.");
  else if (c.odile === 'foyer') l.push(libere ? "Au printemps, le foyer Article 12 a fermé. Odile a retrouvé un deux-pièces à Rabelais. Au troisième, sans ascenseur." : "Odile a passé le printemps au foyer Article 12. Elle fait les ourlets des autres pensionnaires. Elle se fait payer en café.");
  else if (c.odile === 'combat') l.push(fin === 'aube' ? "Odile a entendu son fils à la radio. Elle n'a pas rappelé. Elle a laissé le poste allumé jusqu'au bout." : "Odile n'a pas rappelé. Elle a changé de numéro, ce qui est difficile quand on n'a plus de compte.");
  // Ivanka
  if (c.mortivanka) l.push("Baba Rada a ramené les cendres d'Ivanka à Plovdiv. Il y fait beau. Elle avait toujours voulu voir ça.");
  else if (c.ivankaPartie) l.push("Ivanka est partie avec Baba Rada. Une carte postale est arrivée au Garage 15 : un ciel bleu, rien au dos.");
  else if (fin === 'rachat') l.push("Ivanka a démissionné de la fourrière Indice le lendemain. Elle a déposé ses clés sur le bureau du nouveau Président. Sans un mot.");
  else if (fin === 'krach') l.push("Ivanka a passé la première semaine à dégager des voitures brûlées, gratuitement. Elle n'a plus parlé de parapluies.");
  else if (fin === 'krachSang') l.push("Ivanka a éteint la radio au deuxième nom. Elle enlève toujours les voitures de ceux qu'on va saisir. Elle ne prononce plus le prénom de Mercure.");
  else if (fin === 'liquide') l.push("Ivanka l'a appris par la radio. Elle enlève toujours les voitures de ceux qu'on va saisir. Elle n'écoute plus la radio.");
  else l.push("Ivanka a fait sa manif des parapluies. Trois cents personnes, parapluies ouverts sous un ciel sec. Personne ne les a refermés.");
  if (c.parapluie && !c.mortivanka) l.push("Le parapluie avec un zéro peint dessus est accroché dans l'entrée du Garage 15. Personne ne s'en sert. Personne ne le jette.");
  if (c.vivreIvanka && !c.mortivanka && !c.ivankaPartie && ['article15', 'aube', 'registre'].includes(fin)) l.push("Aux Prébendes, la fissure du plafond a changé de forme. Ivanka dit que non. Elle ment.");
  // l'Architecte
  if (c.mortarchitecte) {
    l.push("Sur le parapet du pont Wilson, quelqu'un a posé une casquette. Elle y est toujours, mouillée ou pas.");
    l.push("Au Garage 15, le disque gris a été effacé. Le noir passe en boucle sur la télé : un local, une machine à coudre, un gamin avec un micro trop grand.");
  }
  else if (fin === 'registre') l.push("L'Architecte et Hélène ont rouvert le local de Rabelais. Ils se disputent sur l'article 9. Elle gagne.");
  else if (fin === 'rachat') l.push("L'Architecte a rendu les clés du Garage 15. Il répare des radios à Joué-lès-Tours, où il fait beau. Il ne répond pas aux courriers de Tours Performance.");
  else if (fin === 'krach') l.push("L'Architecte a passé le printemps à remettre en route les dialyses de la Clinique du Rebond, à la main. Il dit que c'est le meilleur code qu'il ait écrit.");
  else if (libere) l.push("L'Architecte a rouvert le local de la cité Rabelais. Il y a raccroché l'affiche du Registre, et réécrit au feutre le mot « nous ».");
  else l.push("L'Architecte répare des radios. Elles marchent, maintenant. Il ne sait pas quoi faire de ses soirées.");
  // Sacha
  if (c.sacha === 'epargne') l.push("Sacha conduit un taxi. Il ne fait pas payer les gens de Rabelais. Il a gardé la pince à démarrer dans la boîte à gants.");
  else if (c.sacha === 'parti') l.push(c.odileInternee && !libere && fin !== 'rachat' ? "Malika envoie des photos de la mer au Centre Article 12. Elles reviennent avec un tampon : « Destinataire en cours de vérification »." : "Sacha et Malika sont à Marseille. Malika envoie des photos de la mer à Odile, qui les épingle au-dessus de son lit.");
  else if (c.sacha === 'tue') l.push("Sur la tour 4, quelqu'un repeint le prénom de Sacha chaque fois que la mairie l'efface.");
  // le Liquidateur
  if (c.liquidateur === 'dialyse' && !c.mortliquidateur) l.push(fin === 'krach' ? "Pendant le krach, les dialyses programmées se sont arrêtées. Marc Vautrin a porté Lison à la clinique lui-même, chaque nuit, en manteau. Elle a tenu." : "Lison a eu sa greffe au printemps. Son père attendait dans le couloir. Il n'a plus de liste. Il compte les jours, il les trouve longs.");
  else if (c.liquidateur === 'epargne' && !c.mortliquidateur) l.push("Marc Vautrin a déposé des fleurs sur trois cent douze tombes, une par une. Lison venait avec lui, les jours sans dialyse. Ça leur a pris l'été.");
  else if (c.liquidateur || c.mortliquidateur) l.push("On a retrouvé le carnet du Liquidateur. Trois cent douze noms, chacun avec une date et une fleur dessinée. Lison vit chez une tante, à Amboise.");
  // le Courtier, Sablier, la Duchesse, le Prophète
  if (c.traitre === 'courtier') l.push("Le coffre du Courtier contenait douze montres, une photo de la Duchesse à vingt ans, et rien d'autre.");
  else if (fin === 'rachat') l.push("Le Courtier a été le premier à demander un rendez-vous au nouveau Président. Il l'a obtenu. Il a apporté des chocolats.");
  else l.push("Le Courtier a ouvert une agence de conseil en transition. Il facture très cher. Il ne rappelle jamais.");
  if (c.sablier === 'paye') l.push("Montaigu-Sablier n'est jamais allé à Genève. Son propre Marché l'a déprécié en six jours. On le croise à la banque alimentaire, en costume, poli, le premier de la file.");
  else if (c.sablier === 'tue') l.push("Le successeur de Montaigu-Sablier a fermé la ligne de crédit de la cité Rabelais. Il a envoyé une couronne à l'enterrement.");
  if (c.duchesse) l.push(c.duchesse === 'paye' ? "La Duchesse tient la liste de tous ceux qui lui doivent quelque chose. Le nom de Mercure n'y a jamais été. Elle le fait remarquer aux autres." : "La Duchesse a gardé le nom de Mercure sur sa liste, à l'encre. Elle ne raye jamais personne.");
  if (fin !== 'registre') l.push(['article15', 'aube'].includes(fin) ? "Sous le pont Wilson, le Prophète a lu les cours du matin et annoncé du soleil. Personne ne l'a cru. Il avait raison." : fin === 'krachSang' ? "Sous le pont Wilson, le Prophète a annoncé du soleil. Il avait raison. Personne n'est sorti vérifier." : fin === 'krach' ? "Sous le pont Wilson, le Prophète n'a plus de cours de Bourse à lire. Il regarde le ciel, comme avant." : "Sous le pont Wilson, le Prophète annonce de la pluie pour demain. Il a raison.");
  return l;
};
const fin_ = (o) => { o.texte = [...o.debut, () => destins(o.cle), ...(o.finale || [])]; return o; };
export const FINS = {
  article15: fin_({ cle: 'article15', titre: 'Article 15', aube: true, apres: 'Le jour se lève sur Tours', debut: [
    "À 4 h 15, DBV Radio a lu la mémoire du Marché. Les listes, les dates, les cotes, les motifs. Quatre cent douze noms pour la seule nuit du 15.",
    "À 5 h, des fenêtres se sont allumées. À 5 h 30, des gens sont descendus dans la rue sans trop savoir pourquoi, et se sont trouvés nombreux.",
    "À 6 h, les drones de Ciel Couvert sont restés au sol. Pour la première fois depuis trois ans, le jour s'est levé sur Tours."
  ], finale: ["Dans une cabine du quai, le téléphone a sonné une dernière fois. Une voix de femme a dit : « Il manquait un nom. » Puis plus rien."] }),
  aube: fin_({ cle: 'aube', titre: 'L\'aube, et un nom', aube: true, apres: 'Le jour se lève sur Tours', debut: [
    "À 4 h 15, DBV Radio a lu la mémoire du Marché. Le premier nom lu à l'antenne était celui de Mercure.",
    "Il a donné la date et le prix : soixante mille euros, et trois ans de tranquillité pour sa mère. Puis il a lu les autres, tous, jusqu'au matin.",
    "À 6 h, il ne pleuvait plus. Des gens sont venus jusqu'au Garage 15. Certains pour cracher par terre, d'autres pour serrer une main. Souvent les mêmes."
  ], finale: [() => (ivankaLa()
    ? (C().aveuIvanka === 'dit' || (C().vivreIvanka === true && C().aveuIvanka !== 'ment') ? "Ivanka a attendu la fin de l'émission. Puis elle a garé la dépanneuse devant le garage, et elle n'est pas repartie." : "Ivanka a écouté l'émission jusqu'au bout, moteur coupé. Puis elle est repartie travailler. Devant la porte du garage, elle a laissé un café.")
    : "Sur le parvis de la gare, quelqu'un a sifflé le deuxième couplet d'Article 15. Juste, cette fois.")] }),
  krachSang: fin_({ cle: 'krachSang', titre: 'Personne ne suit un tueur', apres: 'La ville n\'a pas écouté', meteo: 'brouillard', debut: [
    "DBV Radio a lu la mémoire du Marché. Mais toute la ville avait vu Mercure tirer dans la rue, nuit après nuit.",
    "« Un tueur nous parle de justice », a dit Radio Dividende. La ville a changé de fréquence.",
    "Le Marché s'est éteint quand même. À 6 h, il ne pleuvait plus. Personne n'est sorti voir."
  ] }),
  krach: fin_({ cle: 'krach', titre: 'Krach', krach: true, meteo: 'orage', apres: 'La ville brûle', debut: [
    "La charge achetée à Dédé a soufflé la vitre du dernier étage. Le Marché s'est éteint dans une odeur de plastique chaud.",
    "Avec lui, les distributeurs, les feux, les retraites, les dialyses programmées. Tout ce qu'ils avaient branché dessus.",
    "Les drones de Ciel Couvert sont tombés dans la Loire. Le troisième jour, il a cessé de pleuvoir. Personne n'a levé la tête : la ville brûlait."
  ] }),
  rachat: fin_({ cle: 'rachat', titre: 'Rachat', meteo: 'pluie', bandeau: 'MERCURE +400 %   CAC40 +4,15 %   LOGEMENT +30 %   SALAIRES 0,0 %   PLUIE +100 %   ', apres: 'Tu es le Président', debut: [
    "Mercure s'est assis dans le fauteuil. Le cuir était encore chaud.",
    "Le premier jour, il a arrêté la pluie. Le deuxième, les livraisons ont baissé de trente pour cent et les rassemblements ont doublé. Le troisième, il a relu les tableaux, et il l'a remise.",
    "Le quatrième jour, sa propre cote est apparue en haut à droite de l'écran. 998. Elle baissait déjà.",
    "Sa mère a une cote de 1 000. Elle ne lui parle plus."
  ], finale: ["Il pleut sur Tours. Les gens consomment plus quand il pleut. Les tableaux disent : continuez."] }),
  liquide: fin_({ cle: 'liquide', titre: 'Liquidé', mort: true, meteo: 'averse', bandeau: 'MERCURE -100 %   CAC40 +2,1 %   CALME RETROUVÉ   PLUIE +100 %   ', apres: '', debut: [
    "Mercure est mort dans le hall de la Tour Indice, seul, à 4 h 15.",
    "Radio Dividende a annoncé « un incident maîtrisé ». Les marchés ont salué le retour au calme.",
    "Le Marché a ajouté une ligne à son tableau : « rébellion : non rentable ». La pluie a continué."
  ], finale: ["La dernière nuit peut se rejouer. Cette fois, ne monte pas seul."] }),
  registre: fin_({ cle: 'registre', titre: 'Cote zéro', aube: true, apres: 'Le jour se lève sur une ville qui sait lire', debut: [
    "À 4 h 15, le Marché s'est ouvert. Ni cassé, ni vendu : ouvert. Chaque cote, chaque calcul, chaque ligne de code, lisible par n'importe qui, depuis n'importe quel téléphone.",
    "En haut de la première page, l'acte de cession. Une signature qui tremble : Mercure, président de l'association Débrouillez-vous. Soixante mille euros.",
    "Le Marché a fait la seule chose qu'il savait faire. Il l'a noté. Zéro. Décès administratif. Mercure est devenu un soldé, dans une ville qui pouvait enfin lire comment on la jugeait.",
    "Le Conseil a tenu onze jours. Les cotes de ses membres étaient publiques, elles aussi.",
    "À 6 h, les drones sont restés au sol. Mercure a regardé le jour se lever depuis le pont Wilson, à côté du Prophète, qui pour une fois n'avait rien prévu."
  ], finale: ["Hélène est sortie de sa cave. À la mairie, elle a demandé un acte de naissance. On lui a répondu qu'elle était morte. Elle a ri, pour la première fois depuis trois ans."] })
};
for (const f of Object.values(FINS)) f.texte = f.texte.map((t) => (typeof t === 'function' ? { get: t } : t));

/* ======================================================================
   Boutique
   ====================================================================== */
export const BOUTIQUE = {
  voitures: [
    { type: 'comete', nom: 'La Comète', prix: 0, texte: 'La tienne. Personne n\'en voudrait, c\'est ce qui la protège.' },
    { type: 'pigeon', nom: 'Pigeon 1.2', prix: 2500, texte: 'Première main, une dame de Joué. Lente, discrète, increvable.' },
    { type: 'depot', nom: 'Dépôt de Bilan', prix: 3500, texte: 'Break familial. Siège bébé fourni. Traces de déménagement à la cloche de bois.' },
    { type: 'taf', nom: 'Fourgon Taf', prix: 7000, texte: 'Utilitaire, trois places. Le vendeur ne demande pas ce que vous mettez derrière.' },
    { type: 'notable', nom: 'Notable', prix: 9000, texte: 'Berline de cadre. Aux contrôles, on la laisse passer. Question de cote.' },
    { type: 'corbillard', nom: 'Dernier Trajet', prix: 15000, texte: 'Corbillard réformé. Aux barrages, les agents baissent les yeux.' },
    { type: 'croissance', nom: 'Croissance', prix: 32000, texte: 'SUV de deux tonnes quatre. Consomme pour trois. Le vendeur dit « familial ».' },
    { type: 'goldenboy', nom: 'Golden Boy', prix: 48000, texte: 'Coupé sport, saisi chez un trader du Sablier. Le siège garde la forme de quelqu\'un d\'autre.' }
  ],
  armes: [
    { arme: 'dissuasif', prix: 600, mun: 60, texte: 'Pistolet. Précis, discret. Facturé à l\'unité.' },
    { arme: 'liquidite', prix: 2400, mun: 120, requis: 'dividende', texte: 'Pistolet-mitrailleur. Vide un chargeur plus vite qu\'un compte joint.' },
    { arme: 'pompe', prix: 3200, mun: 150, requis: 'horsbilan', texte: 'Fusil à pompe. Pour les négociations à moins de trois mètres.' },
    { arme: 'opa', prix: 9000, mun: 900, requis: 'tooBig', texte: 'Lance-roquettes. Une roquette à la fois. Le Comptable ne reprend pas les invendus.' }
  ]
};
