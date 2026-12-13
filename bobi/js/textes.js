/* Ce que dit la ville. Des répliques courtes, lancées au hasard selon qui parle.
   Les listes bougent avec l'histoire, l'heure et le temps qu'il fait : chaque liste est relue au moment
   où quelqu'un ouvre la bouche. Jamais de hasard dans la construction d'une liste (ia.js la lit, puis
   pioche dedans : elle doit rester la même entre les deux). Une bulle de rue, c'est une phrase courte. */
import { ETAT } from './etat.js';
import { M } from './monde.js';

const fait = (id) => ETAT.missions.includes(id);
const C = () => ETAT.choix || {};
const temps = () => (M.meteo && M.meteo.etat) || 'pluie';
const pleut = () => ['bruine', 'pluie', 'averse', 'orage'].includes(temps());
const sec = () => ['sec', 'nuageux'].includes(temps());
// 22 h vaut 22, 3 h du matin vaut 27
const heure = () => { const h = Number.isFinite(M.heure) ? M.heure : 23; return h < 12 ? h + 24 : h; };
const tues = () => (ETAT.conscience && ETAT.conscience.civils) || 0;
const dons = () => (ETAT.conscience && ETAT.conscience.aumones) || 0;
// une liste de base, plus des morceaux qui s'ajoutent quand leur condition est vraie
const avec = (base, ...extras) => { const l = base.slice(); for (const [si, t] of extras) if (si) l.push(...t); return l; };

/* ---------- Les passants ---------- */
const PASSANT = [
  "Allô ? Je suis sur Nationale, j'arrive, cinq minutes, enfin dix.",
  "Pardon. Pardon, excusez-moi.",
  "Bonsoir.",
  "Non mais je te jure, elle m'a mis trois étoiles, la vieille, alors que le colis est arrivé.",
  "Ma cote a pris vingt points, du coup mon proprio m'augmente, il dit que je peux me le permettre.",
  "Ma conseillère m'a appelée à dix heures du soir pour me proposer un crédit, à dix heures du soir.",
  "Je commence à cinq heures à Saint-Pierre, ça sert à rien que je me couche.",
  "On se connaît ? Non ? Tant mieux, c'est pas méchant.",
  "Ma sœur m'envoie des photos de Joué, il fait beau là-bas tous les soirs, je comprends pas.",
  "Regarde, encore une buse, elles volent la nuit, maintenant, les buses ?",
  "J'ai trois boulots et je sais même plus lequel me fatigue.",
  "Ils ont fermé les urgences, alors je traverse aux passages piétons, voilà.",
  "Je cherche mon chat, un gris, il répond au nom de Pompon, enfin il répond pas.",
  "T'aurais pas du feu ? Non ? Bon.",
  "Moi je trouve que c'est mieux, hein, les rues sont propres, y a plus de crottes.",
  "Je suis à 640, j'ai rien à cacher, je vois pas le problème.",
  "Ils ont mis mon fils à 380 parce qu'il a redoublé sa quatrième, sa quatrième !",
  "Six mois pour un dentiste, et il me dit que ma cote est pas prioritaire pour les molaires.",
  "Rue Nationale, avant, y avait des magasins, maintenant y a des magasins de téléphones.",
  "Le distributeur de Jean-Jaurès m'a mangé ma carte, tu connais un distributeur qui mange pas ?",
  "Je rentre à pied jusqu'à Tours-Nord, voilà, c'est ma soirée.",
  "Ma femme dit qu'on congèle pas les rillettes, alors on fait quoi, on les jette ?",
  "Mon beau-frère vend des parapluies sur le pont Wilson, il s'est acheté une maison.",
  "Trois ans qu'il pleut, ma mère a des champignons dans la salle de bains, des vrais.",
  "Je fais pas de bruit, je suis à 302, je fais pas de bruit.",
  "Mon patron m'a mis deux sur cinq en savoir-être, c'est quoi, le savoir-être ?",
  "Entretien demain à la Tour Indice, ils regardent la cote avant le CV, alors j'ai pas fait de CV.",
  "On m'a volé mon vélo devant la gare, ils m'ont laissé la roue avant, c'est gentil.",
  "Je vais pas pleurer, je vais pas pleurer, je suis dans la rue.",
  "Ma voisine dit que les lampadaires écoutent, elle a quatre-vingts ans, mais elle dit ça.",
  "Le vouvray à douze euros la bouteille, à Tours, en Touraine, douze euros.",
  "Mon fils est parti à Nantes, il dit qu'ils ont pas la cote, là-bas, enfin pas encore.",
  "Faut que j'appelle ma mère, elle est à 296 depuis lundi, elle mange plus.",
  "Allez, bonne nuit, hein.",
  "Je viens de faire trois heures de ménage dans une banque, ils ont des plantes plus grandes que moi.",
  "Allô, maman ? Non, je dors pas chez toi, non, parce que, voilà, non.",
  "Si t'as cinq minutes, ma voiture démarre pas, faut juste pousser, juste pousser.",
  "Le tram, la nuit, ça me manque, je le prenais même pas, mais ça me manque.",
  "J'ai mis une étoile au livreur, il m'en a mis une, on est quittes, on est à 410 tous les deux.",
  "Excusez-moi, la cathédrale, c'est par où ? Non, laissez, je vais demander à mon téléphone.",
  "Je suis aide-soignante, je sors de garde, me parle pas, s'il te plaît, me parle pas.",
  "Ma fille veut que je mette mes lasagnes sur une appli pour la cote, je fais des lasagnes, moi.",
  "Au revoir, monsieur.",
  "Elle m'a dit « on fait une pause », une pause de quoi, on est pas au travail."
];
const PASSANT_PLUIE = [
  "Encore. Encore la pluie.",
  "J'ai payé ce parapluie douze euros, il a tenu deux rues.",
  "Ma grand-mère dit qu'avant il pleuvait un jour sur trois, elle radote, ma grand-mère.",
  "Je sais même plus où j'ai rangé mes lunettes de soleil, je crois que je les ai jetées.",
  "J'ai les chaussettes mouillées depuis mars, mars de quelle année, je sais plus.",
  "À la radio ils disent « météo offerte par Indice », offerte, comme si on l'avait demandée."
];
const PASSANT_SEC = [
  "Il pleut pas, pourquoi il pleut pas ?",
  "Nuit sèche, je sors, je sais pas quand ça revient.",
  "J'ai pris mon parapluie pour rien, ça m'énerve d'avoir eu tort.",
  "T'as vu, il pleut pas, tout le monde est dehors, on dirait l'été d'avant."
];
const PASSANT_BROUILLARD = [
  "On voit même plus la Loire, on l'entend juste.",
  "Avec le brouillard, on voit plus la Tour Indice, ça repose."
];
const PASSANT_TOT = [
  "Le dernier tram pour Joué, il est passé ? Il est passé. Putain.",
  "Ma femme m'attend pour dîner, enfin, elle m'attend plus, elle a mangé."
];
const PASSANT_TARD = [
  "Il est quelle heure ? Trois heures ? Ah non, je vais jamais y arriver, demain.",
  "Je sors du service, j'ai l'odeur de la friteuse jusque dans les dents.",
  "La boulangerie ouvre à quatre heures, je suis le premier, j'aime bien être le premier quelque part.",
  "À cette heure-là, ceux qui rentrent croisent ceux qui partent bosser, et personne se regarde."
];
const PASSANT_RECALCUL = [
  "Dans un quart d'heure, le recalcul, je regarde jamais mon téléphone à 4 h 15, jamais.",
  "4 h 15, je retourne le téléphone sur la table, comme ça je le vois pas tomber."
];
const PASSANT_CH2 = [
  "T'as vu les affiches « Rachetez votre cote » ? Y en a même dans les toilettes de la gare.",
  "On était trois devant la mairie, hier, trois et le chien de Josiane, il pleuvait, on est rentrés.",
  "Ma voisine est soldée depuis lundi, elle dit encore bonjour, personne lui répond.",
  "Le Prophète du pont Wilson a dit qu'il pleuvrait jeudi, il a plu jeudi, je commence à flipper.",
  "Paraît que la fourrière d'Indice perd des voitures, des voitures entières, comme des clés."
];
const PASSANT_CH3 = [
  "Momo a fermé le Byzance, vingt-huit ans, et personne dit rien.",
  "La file de la banque alimentaire, elle va jusqu'au tram, maintenant.",
  "Ils ont mis des voitures noires à tous les carrefours de Nationale, on dirait un salon de l'auto."
];
const PASSANT_ACTIF = [
  "À la radio ils disent « l'actif Mercure », c'est un mec ou une action ?",
  "Y a une prime sur un gars de Rabelais, ils le passent en boucle sur Radio Dividende."
];
const PASSANT_CH4 = [
  "Trois contrôles entre la gare et chez moi, trois, j'ai montré ma cote trois fois.",
  "Les drones descendent jusqu'aux fenêtres, maintenant, ma fille leur fait coucou.",
  "Je parle plus dans la rue, voilà, je parle plus."
];
const PASSANT_DRONES = [
  "Le grand type de la Conformité, celui avec le carnet, on le voit plus, c'est des drones à la place.",
  "Un drone a recalculé le livreur du troisième devant tout le monde, en pleine rue, comme à la télé."
];
const PASSANT_CH5 = [
  "Ma cote a perdu deux cent quarante points cette nuit et je suis toujours là, regarde, je suis là.",
  "Le distributeur m'a affiché zéro, j'ai ri, première fois que je ris devant un distributeur.",
  "Personne sait ce qui va se passer, et tu sais quoi, c'est presque reposant."
];
const PASSANT_CH5_SEC = [
  "T'as vu ? Des gens avec des parapluies ouverts, et il pleut même pas.",
  "Il fait sec et personne rentre, tout le monde reste dehors, à attendre je sais pas quoi."
];
const PASSANT_TUEUR = [
  "Y a un mec en noir qui tire sur les gens, paraît, fais gaffe à toi.",
  "Ma mère veut plus que je sorte, à cause du type en capuche qui tire."
];
const PASSANT_DONS = [
  "Paraît qu'un type file des billets aux gens qui dorment sous le pont Wilson, un fou."
];

/* ---------- Les gens qui vendent leur nuit ---------- */
const TAPIN = [
  "Bonsoir. Non ? Bonne soirée quand même.",
  "Si t'es pas client, bouge, tu me caches la lumière.",
  "Les cadres de la Tour descendent le jeudi, ils paient bien et ils parlent de leurs bonus.",
  "Pour le Marché je gagne zéro, alors je suis à 210, mais mon loyer, je le paie, moi.",
  "La Duchesse dit de jamais monter dans une berline noire, même s'ils paient le double.",
  "Ma fille fait du violoncelle au conservatoire, alors je suis là, voilà.",
  "Il pleut, ça fait fuir les clients, les clients c'est des chats.",
  "Un conseil gratuit, mon grand : rentre chez toi.",
  "T'as une tête de mec qui doit de l'argent, je connais cette tête, je la vois tous les soirs.",
  "Avant, les flics nous embarquaient, maintenant ils nous notent, je sais pas ce qui est pire.",
  "Je fais un BTS compta par correspondance, oui, ça te fait rire, la compta ?",
  "Ma copine Nina est pas rentrée hier, si tu vois une rousse en manteau jaune, dis-lui d'appeler.",
  "Les clients de la Tour mettent cinq étoiles en partant, je sais pas où ça va, ces étoiles.",
  "T'as l'air gelé, toi aussi, on est deux.",
  "J'étais aide-soignante, avant, ils ont fermé mon service, alors je fais mes nuits ici.",
  "Me regarde pas comme ça, je suis pas un fait divers, je suis en pause."
];
const TAPIN_CHAUFFEURS = [
  "Y a un chauffeur du Conseil qui vient juste pour parler, il parle de sa mère, tout le temps."
];
const TAPIN_VOITURE = [
  "Tu t'arrêtes ou tu tournes ? Décide, t'es pas tout seul.",
  "Coupe tes phares, tu m'aveugles.",
  "Si t'es de la Conformité, dis-le, on gagnera du temps tous les deux.",
  "Elle est à toi, la voiture ? Non ? Alors passe ton chemin.",
  "Pas dans une caisse volée, chéri, j'ai des principes, j'en ai trois.",
  "Avance, y a une berline noire qui fait le tour du pâté depuis tout à l'heure.",
  "Baisse ta vitre ou dégage, il caille.",
  "Les prix sont pas indexés sur ta cote, ici, c'est le seul endroit de Tours."
];

/* ---------- Ceux qui tendent la main ---------- */
const CRACK = [
  "Frère, deux euros, je te les rends, je sais pas quand, mais je te les rends.",
  "Excuse, t'aurais une pièce, une clope, n'importe quoi ?",
  "J'étais cariste à Saint-Pierre, onze ans, et puis voilà, voilà.",
  "Je te demande pas pour la came, je te demande pour manger, enfin, pour les deux.",
  "Me regarde pas comme ça, j'ai un fils, il a ton âge, il me parle plus.",
  "Mercure ? Mercure de Rabelais ? On jouait au foot derrière la tour 4, tu te rappelles pas, normal.",
  "Le foyer prend plus personne sous cent, même le foyer, frère, même le foyer.",
  "Il fait froid dans les os, pas dehors, dans les os.",
  "Je suis clean depuis mardi, enfin depuis ce matin, mardi c'était bien.",
  "Ils ont mis Mozart dans le passage de la gare pour qu'on parte, moi j'aime bien, Mozart.",
  "J'ai pas mangé depuis hier, je dis pas ça pour toi, je dis ça comme ça.",
  "Donne ce que tu veux, même rien, mais dis bonsoir, au moins.",
  "Bientôt on braque internet, frère, je te jure, bientôt.",
  "Les drones me suivent, je suis pas fou, ils me suivent vraiment.",
  "Ma sœur m'appelle le dimanche, je réponds pas, j'ai honte, je réponds pas.",
  "Tu vas où ? Je viens avec toi, non ? D'accord, d'accord.",
  "J'ai rendu mon appart avec la caution, propre, j'étais quelqu'un de propre, tu sais."
];
const CLODO = [
  "Fais pas de bruit, je dors.",
  "Vingt ans de logistique à Saint-Pierre, ils m'ont remplacé par un logiciel, il dort pas, lui.",
  "Ils ont mis des pics sous le pont, alors je dors à côté des pics.",
  "C'est provisoire, je te dis, ça fait quatre ans que c'est provisoire.",
  "T'as pas un carton propre ? Le mien a pris la pluie.",
  "Je m'appelle Gérard, au cas où, personne le demande jamais.",
  "Mon ancien patron passe le matin, il me dit bonjour, il est poli, ce connard.",
  "Le 115, ça sonne occupé depuis trois ans.",
  "Ils m'ont radié de partout, mais j'ai encore faim, c'est con.",
  "Fatou m'a gardé un yaourt, je le mange demain, demain c'est mardi.",
  "Range ton argent, petit, je t'ai rien demandé.",
  "Ils m'ont trouvé une place en foyer pour avril, ils ont pas dit quelle année.",
  "Ma fille habite à Saint-Avertin, elle sait pas que je suis là, faut pas lui dire.",
  "Laisse-moi le bout de trottoir, c'est le seul qui est sec."
];

/* ---------- Plumereau, les terrasses ---------- */
const FETARD = [
  "Viens à Plum', on est quinze, on était vingt, cinq sont partis vomir.",
  "Encore un vouvray ! J'ai plus de sous, mais encore un vouvray !",
  "Je suis pas bourré, je suis en M2.",
  "T'es qui, toi ? T'as une tête de mec qui part sans payer.",
  "La pinte à neuf euros, je vais devenir sobre par pauvreté.",
  "On fête quoi ? Ma cote est repassée au-dessus de 300, cinq points, tournée générale !",
  "Elle m'a quitté par notification, par notification, mec.",
  "Ma boîte fait un séminaire sur le burn-out, j'y vais comme cas d'étude.",
  "Quelqu'un a vu mon écharpe ? Une verte, avec un trou ?",
  "Le prochain qui parle de cote, il paie la tournée !",
  "Il pleut, on s'en fout, on est sous la bâche, la bâche c'est la vie.",
  "Attends, je connais une blague sur un banquier... non, je l'ai oubliée, attends.",
  "Je l'aime, mais elle est à 310 et moi à 720, ma mère dit que c'est pas raisonnable.",
  "T'étais pas aux Tanneurs, toi ? En socio ? Non ? Tu ressembles à un mec en socio.",
  "J'ai dit à mon père que je révisais, je révise, là, je révise la vie.",
  "Il est quelle heure ? Toujours la nuit ? Cool.",
  "On finit à la guinguette ? Elle est fermée ? Depuis quand elle est fermée ?"
];

/* ---------- Les costumes ---------- */
const COSTARD = [
  "Je vous prends en photo, c'est pour un post sur la résilience.",
  "On restructure, ne le prenez pas personnellement, moi je le prends pas personnellement.",
  "J'ai un call avec Singapour à une heure, poussez-vous.",
  "Je donne à des associations, c'est défiscalisé, mais je donne.",
  "On a libéré quarante postes cet après-midi, j'avais apporté des croissants, c'est important.",
  "La pauvreté, c'est d'abord un problème de mindset, j'ai lu un livre là-dessus.",
  "Ma femme veut un deuxième enfant, je lui ai demandé un business plan.",
  "Vous n'êtes pas dans mon périmètre, monsieur.",
  "Excusez-moi, vous êtes à combien ? Non, c'est pour savoir à qui je parle.",
  "Je suis à 912, je vous le dis pas pour me vanter, je vous le dis pour que vous sachiez.",
  "Les expulsions, c'est triste, mais les chiffres sont très bons.",
  "Mon stagiaire dort au bureau, il dit que c'est par passion, je le crois.",
  "J'ai pleuré en réunion, la DRH m'a félicité pour ma vulnérabilité.",
  "Tours a un potentiel énorme, il faudrait juste changer les habitants.",
  "Mon père était boulanger à Joué, il serait fier, enfin, il serait gêné, mais fier.",
  "Je ne suis pas méchant, je suis aligné.",
  "La pluie, honnêtement, c'est bon pour le chiffre, les gens restent chez eux et ils commandent.",
  "Ne me regardez pas comme ça, je suis un salarié, moi aussi, à un certain niveau."
];
const COSTARD_BYZANCE = ["Le Byzance, rue Nationale, j'y vais en cachette, ça fait du bien de manger avec des gens."];
const COSTARD_CH5 = ["Ma cote a pris quarante pour cent dans la vue, je fais comment, moi, je suis cadre."];

/* ---------- Au volant ---------- */
const CONDUCTEUR = [
  "Avance, connard !",
  "T'as eu ton permis à la tombola ?",
  "Bouge ta caisse !",
  "Va te faire foutre !",
  "Mets ton clignotant, abruti !",
  "Oh ! Tu dors ?",
  "Sérieux ? Sérieux, là ?",
  "C'est pas un parking, ici !",
  "La priorité à droite, ça te dit quelque chose ?",
  "Je livre, moi, je suis payé à la course !",
  "Je vais te noter, toi, une étoile, une !",
  "Dégage, j'ai encore quatre ans de crédit sur cette bagnole !",
  "Je klaxonne, ça me détend, c'est tout.",
  "Allez, allez, allez, putain.",
  "Je suis en retard, je suis toujours en retard, à cause de gens comme toi !"
];
const VOLE = [
  "Ma voiture ! Elle est même pas payée !",
  "Hé, rends-la, connard !",
  "Au voleur, bordel, au voleur !",
  "Mes rillettes sont dans le coffre !",
  "J'appelle l'assurance, ils vont pas rembourser, mais j'appelle !",
  "C'est une voiture de location, je suis mort !",
  "Enfoiré, elle a même pas quarante mille bornes !",
  "Ma cote ! La voiture était dans ma cote !",
  "Rendez-moi au moins mon sac, mon sac !"
];

/* ---------- Le CAC 40 et la Conformité ---------- */
const AGENT_TIR = [
  "Contact.",
  "Cible identifiée, on procède.",
  "Position à solder, feu.",
  "Rien de personnel, monsieur.",
  "Vous êtes en défaut de paiement !",
  "Engagement autorisé, c'est provisionné.",
  "On le traite.",
  "Mise en recouvrement !",
  "Je prends le défaut, couvre l'angle.",
  "Conformité, on neutralise.",
  "Celui-là compte double pour le trimestre !",
  "Arrêtez de bouger, ça fausse le constat !",
  "Le dossier est ouvert, on le ferme."
];
const AGENT_FUIT = [
  "Repli ! Repli !",
  "Je suis en CDD, moi !",
  "C'est pas dans ma fiche de poste !",
  "Couvrez-moi, putain !",
  "J'ai pas signé pour ça !",
  "Ma prime vaut pas ça !",
  "Je pose une RTT, là, maintenant !",
  "J'ai deux gosses et un crédit !",
  "Je démissionne ! C'est noté ? Je démissionne !"
];
const ARRESTATION = [
  "Les mains bien en vue, monsieur.",
  "Monsieur, vous êtes en situation d'impayé.",
  "On vous saisit, à titre conservatoire.",
  "Ne résistez pas, ce serait contraire à vos intérêts.",
  "Doucement, on va vous restructurer.",
  "Calmez-vous, c'est juste une saisie.",
  "Vos poches, s'il vous plaît, c'est pour l'inventaire.",
  "Procédure de recouvrement, ne bougez plus.",
  "Vous signerez en bas, là, et là.",
  "C'est le Marché qui décide, moi j'exécute."
];
const ARRESTATION_ACTIF = ["Mercure, vous êtes un actif sous surveillance, ne bougez plus."];
const CIBLE = [
  "Sécurité ! Sécurité !",
  "Vous savez combien je vaux ?",
  "Mes avocats ! Appelez mes avocats !",
  "Je négocie ! Attendez, je négocie !",
  "Je peux faire un virement, là, tout de suite !",
  "Qui vous paie ? Je paie le double !",
  "Pas le visage, j'ai un plateau télé demain !",
  "Je suis à 960, vous pouvez pas faire ça !",
  "Gardes ! Je vous paie pour quoi, bordel ?"
];
const COMPAGNON_COMBAT = [
  "À gauche !",
  "Recharge, je te couvre.",
  "Baisse la tête, bordel.",
  "Ils arrivent par la droite.",
  "Bouge, bouge !",
  "Derrière la voiture !",
  "Ça va ? Réponds.",
  "Encore deux.",
  "Arrête de jouer au héros.",
  "J'ai plus beaucoup de balles.",
  "Respire. Vise.",
  "Couvre-moi, je passe."
];

const PANIQUE = [
  "Au secours !",
  "Il tire, il tire !",
  "Pas moi, s'il vous plaît, pas moi !",
  "Couchez-vous !",
  "Maman !",
  "Putain, putain, putain !",
  "Je veux rentrer chez moi !",
  "Mon téléphone, j'ai fait tomber mon téléphone !",
  "Appelez quelqu'un !",
  "Qui on appelle ? Y a plus personne à appeler !",
  "Courez, bordel !",
  "J'ai rien vu, je dirai rien !",
  "Il est malade, ce mec !",
  "Laisse les courses, laisse les courses !",
  "Je suis à 700, moi, je suis à 700 !",
  "Ouvrez la porte, ouvrez !",
  "Mon fils est là-bas !"
];

export const REPLIQUES = {
  get passant() {
    const h = heure();
    return avec(PASSANT,
      [pleut(), PASSANT_PLUIE], [sec(), PASSANT_SEC], [temps() === 'brouillard', PASSANT_BROUILLARD],
      [h < 24.5, PASSANT_TOT], [h >= 26.5, PASSANT_TARD], [h >= 27.75 && h < 28.25, PASSANT_RECALCUL],
      [fait('depanneuse'), PASSANT_CH2], [fait('tooBig'), PASSANT_CH3], [fait('contreMarche') && !fait('blackMonday'), PASSANT_ACTIF],
      [fait('trahison'), PASSANT_CH4], [fait('liquidateur'), PASSANT_DRONES], [fait('blackMonday'), PASSANT_CH5], [fait('blackMonday') && sec(), PASSANT_CH5_SEC], [tues() >= 5, PASSANT_TUEUR], [dons() >= 3, PASSANT_DONS]);
  },
  panique: PANIQUE,
  get tapin() { return avec(TAPIN, [fait('assemblee') && !fait('trahison'), TAPIN_CHAUFFEURS]); },
  tapinVoiture: TAPIN_VOITURE,
  crack: CRACK,
  clodo: CLODO,
  fetard: FETARD,
  get costard() { return avec(COSTARD, [!fait('tooBig'), COSTARD_BYZANCE], [fait('blackMonday'), COSTARD_CH5]); },
  conducteur: CONDUCTEUR,
  vole: VOLE,
  agentTir: AGENT_TIR,
  agentFuit: AGENT_FUIT,
  get arrestation() { return avec(ARRESTATION, [fait('contreMarche'), ARRESTATION_ACTIF]); },
  cible: CIBLE,
  compagnonCombat: COMPAGNON_COMBAT
};

// ce que dit Mercure quand il fait des siennes
export const MERCURE = {
  carjack: [
    "Descends. Allez.",
    "Descends, je te dis. Doucement.",
    "Je te la rends. Un jour, peut-être.",
    "Les clés. Merci.",
    "T'inquiète, l'assurance paie.",
    "Désolé. Enfin, pas vraiment.",
    "Article 15. Débrouille-toi.",
    "Sors, sors, sors.",
    "Garde ton sac, je prends que la voiture.",
    "C'est une réquisition. Va te plaindre au Conseil."
  ],
  ecrase: ["Merde.", "Il sortait d'où, lui ?", "Pardon. Pardon...", "Putain, je l'avais pas vu.", "Lève-toi. Allez, lève-toi.", "Non, non, non.", "J'ai pas le temps. J'ai pas le temps."],
  menace: ["Ils sortent les grosses voitures.", "Là, c'est chaud.", "Bon. On court.", "Tout le CAC 40 pour moi tout seul ?", "Ok. Tranquille. Tranquille.", "Ils lâchent rien, ces enfoirés."],
  perdu: ["Lâchés.", "C'est bon. Respire.", "Personne. Enfin.", "Plus rien dans le rétro.", "On rentre. Doucement."],
  degats: ["Putain.", "Aïe.", "Ah, l'enfoiré.", "Ça pique.", "C'est rien. C'est rien.", "Mon épaule, putain."]
};
