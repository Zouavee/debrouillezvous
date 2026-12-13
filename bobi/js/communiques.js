/* Les communiqués. La radio parlée s'est tue ; les institutions écrivent. Hors mission, toutes les trois à six
   minutes de jeu, le téléphone reçoit un message : Tours Performance, le Marché, la Banque du Sablier, la Clinique
   du Rebond, Indice, la Conformité, la Laverie Offshore... Calmes, positifs, à côté de tout. Ce qu'ils disent suit
   l'histoire (missions faites, choix) et ce que fait Mercure (passants tués, dette, aumônes, menace, la nuit qui
   recommence, les saisies). Jamais pendant une mission, une scène, un écran ou un mini-jeu ; jamais deux fois le
   même message à peu d'intervalle. Le temps compté est celui du jeu (M.t, dt), pas celui du navigateur. */
import { M, bus } from './monde.js';
import { ETAT } from './etat.js';
import { notifier } from './hud.js';
import { MENACE } from './menace.js';
import { H } from './util.js';
import * as audio from './audio.js';

// branché par main : un écran, un menu, une scène ou une mission occupe-t-il le joueur ? (pas d'import circulaire)
const crochets = { libre: () => true };
export function brancher(o) { Object.assign(crochets, o); }

const fait = (id) => ETAT.missions.includes(id);
const C = () => ETAT.choix;
const CS = () => ETAT.conscience;
const choisir = (l) => l[Math.floor(H() * l.length)];
const entre = (a, b) => a + Math.floor(H() * (b - a + 1));
const euros = (n) => Math.round(n).toLocaleString('fr-FR') + ' €';
const heureNuit = () => (M.heure < 12 ? M.heure + 24 : M.heure);
// le vocabulaire arrive dans l'ordre de la bible : le rachat (chapitre I), les soldés (chapitre II), Ciel Couvert (l'assemblée)
const rachat = () => fait('odile');
const soldes = () => fait('canape');
const ciel = () => fait('assemblee');
const meteo = () => (ciel() ? 'Ciel Couvert' : 'Indice');

/* ======================================================================
   Les messages. Chaque groupe : une condition, un sujet (une mission ou un événement : le message est
   « frais » juste après, et passe devant les autres), un poids.
   ====================================================================== */
const L = [];
function groupe(si, sujet, liste, o = {}) {
  for (const [de, titre, texte] of liste) L.push({ de, titre, texte, si, sujet, poids: o.poids || 1, fin: !!o.fin, recalcul: !!o.recalcul });
}
const toujours = () => true;

/* ---------- La ville qui parle d'elle-même, du premier soir au dernier ---------- */
groupe(toujours, null, [
  ['Tours Performance', 'Communiqué', 'Bonne nouvelle : la cote moyenne des Tourangeaux progresse de 0,4 % cette semaine. Merci aux habitants qui ont quitté la ville d\'y avoir contribué.'],
  ['Tours Performance', 'Votre ville vous informe', 'Les bancs du centre sont remplacés par des appuis assis-debout. Ils permettent une pause de deux minutes, conformément à l\'usage.'],
  ['Tours Performance', 'Information voyageurs', 'Le bus de nuit est supprimé depuis trois ans. Tours Performance vous remercie de votre fidélité à ce service.'],
  ['Tours Performance', 'Bilan de la nuit', 'Aucun incident signalé dans les quartiers notés au-dessus de 600. Les autres quartiers ne font pas l\'objet de signalements.'],
  ['Tours Performance', 'Démocratie participative', 'Le budget participatif est ouvert. Chaque habitant dispose d\'une voix par tranche de 100 points de cote. Proposez vos idées, nous les noterons.'],
  ['Tours Performance', 'Prévention', 'Par temps de pluie, la ville recommande de rester chez soi, de commander à domicile et de laisser la rue aux professionnels.'],
  ['Tours Performance', 'Culture', 'Le musée des Beaux-Arts ouvre ses salles aux cotes supérieures à 700 le jeudi soir. Les autres soirs, les œuvres se reposent.'],
  ['Tours Performance', 'Votre avis compte', 'Vous venez de traverser une place publique. Comment évaluez-vous cette traversée ? Votre réponse sera prise en compte dans votre cote.'],
  ['Tours Performance', 'Emploi', 'Le Conseil recrute des Ambassadeurs de la Tranquillité. Missions : sourire, signaler. Rémunération : en points de cote.'],
  ['Tours Performance', 'Emploi', 'Chômage à Tours : 4 %. Les personnes sans emploi depuis plus d\'un an ne sont plus comptées : selon nos indicateurs, elles ne cherchent plus.'],
  ['Tours Performance', 'Transports', 'Le tram ne dessert plus les arrêts dont la cote moyenne est inférieure à 400. La marche à pied est recommandée pour la santé, remboursée selon votre cote.'],
  ['Tours Performance', 'Patrimoine', 'La cathédrale Saint-Gatien sera éclairée cette nuit aux couleurs de la Banque du Sablier, mécène de l\'année.'],
  ['Tours Performance', 'Animation', 'La guinguette des bords de Loire rouvrira l\'été prochain. La date sera fixée en fonction des prévisions.'],
  ['Tours Performance', 'Jeunesse', 'Le conseil municipal des enfants a voté. Les enfants notés au-dessus de 600 avaient deux voix. Les autres ont eu un goûter.'],
  ['Tours Performance', 'Éclairage public', 'L\'éclairage public est désormais réservé aux rues dont la cote moyenne dépasse 450. Dans les autres rues, la nuit est naturelle.'],
  ['Tours Performance', 'Gastronomie', 'Le concours des rillettes est maintenu malgré la pluie. Le jury notera les rillettes, puis les producteurs.'],
  ['Tours Performance', 'Tourisme', 'Tours, ville d\'art et d\'histoire, accueille ses visiteurs dans la limite de leur cote. Les châteaux de la Loire restent ouverts aux cotes supérieures à 800.'],
  ['Tours Performance', 'Bibliothèque', 'Les livres empruntés par des habitants passés sous le seuil sont considérés comme perdus. Ils seront facturés au prix neuf.'],
  ['Tours Performance', 'Sondage', 'Comment jugez-vous votre sentiment de sécurité ce soir ? Très satisfait, satisfait, ou souhaitez-vous être recontacté par la Conformité ?'],
  ['Le Conseil', 'Ordre du jour', 'Prochaine séance du Conseil : optimisation de l\'occupation des logements, ajustement des quartiers sous-performants, questions diverses. Séance publique, sur invitation.'],
  ['Le Marché', 'Alerte cote', 'Votre cote a été consultée 14 fois aujourd\'hui. Le détail des consultations n\'est pas consultable.'],
  ['Le Marché', 'Rappel', 'Le Marché ne connaît ni les noms ni les adresses. Il connaît seulement ce que vous valez. Bonne soirée.'],
  ['Le Marché', 'Conseil du soir', 'Pour améliorer votre cote : payez à l\'heure, dormez chez vous, évitez les fréquentations sous 300. Elles apparaissent en orange dans votre répertoire.'],
  ['Le Marché', 'Nouveauté', 'La cote de vos contacts est désormais visible dans votre répertoire. Vous pouvez trier vos proches par solvabilité.'],
  ['Le Marché', 'Transparence', 'Votre cote est calculée selon 412 critères. 411 sont publics. Le dernier est confidentiel, pour votre sécurité.'],
  ['Le Marché', 'Astuce', 'Saviez-vous que noter votre livreur cinq étoiles améliore aussi votre cote ? La bienveillance est un indicateur.'],
  ['Registre de solvabilité citoyenne', 'Rappel', 'Votre cote n\'est pas une opinion. C\'est une moyenne. Contester une moyenne n\'a pas de sens statistique.'],
  ['Registre de solvabilité citoyenne', 'Votre relevé', 'Vous n\'avez rien acheté depuis six heures. Tout va bien ? Une absence de consommation prolongée peut être interprétée comme un signal faible.'],
  ['Banque du Sablier', 'Offre personnalisée', 'Prêt Lendemain : empruntez ce soir l\'argent que vous gagnerez peut-être demain. Taux de nuit : 4 %.'],
  ['Banque du Sablier', 'Votre conseiller', 'Votre conseiller a changé. Le précédent a été restructuré. Le nouveau ne répond pas non plus, mais plus vite.'],
  ['Banque du Sablier', 'Épargne', 'Livret Sablier : votre argent travaille pendant que vous dormez. Rémunération : 0,1 % par an. Frais de tenue de compte : 0,3 % par an.'],
  ['Banque du Sablier', 'Conditions générales', 'Nos conditions générales évoluent. En continuant à respirer à Tours, vous les acceptez.'],
  ['Banque du Sablier', 'Sécurité', 'La Banque du Sablier ne vous demandera jamais votre code confidentiel. Elle l\'a déjà.'],
  ['Clinique du Rebond', 'Prévention', 'Les nuits de mars restent froides. Pensez au vaccin, disponible à partir de 650 de cote. En dessous, pensez aux couvertures.'],
  ['Clinique du Rebond', 'Votre santé', 'Vos urgences sont importantes pour nous. Elles sont traitées dans l\'ordre de votre cote. Votre temps d\'attente estimé : non communiqué.'],
  ['Clinique du Rebond', 'Information patients', 'Les chambres individuelles sont facturées à l\'heure. Les chambres doubles aussi, mais par patient.'],
  ['Clinique du Rebond', 'Rappel de rendez-vous', 'Votre rendez-vous de mars a été reporté : votre cote ne permettait pas mars. Nous vous proposons novembre.'],
  ['Groupe Rebond', 'Mutuelle', 'Rebond Sérénité : remboursement à 100 % des soins que vous n\'aurez pas. Le reste est à votre charge.'],
  ['Groupe Rebond', 'Prévoyance', 'Rebond Obsèques : réservez dès maintenant votre emplacement au cimetière de La Salle. Les meilleures places partent vite.'],
  ['Prébendes Patrimoine', 'Opportunité', 'Investissez dans la pierre tourangelle : rendement de 9 %, locataires remplaçables sans contestation. Un appartement libéré est un appartement qui travaille.'],
  ['Prébendes Patrimoine', 'Avis aux locataires', 'Les loyers sont révisés chaque nuit à 4 h 15, à la hausse ou à la stabilité.'],
  ['Prébendes Patrimoine', 'Rénovation', 'Votre immeuble fait l\'objet d\'une rénovation énergétique. Pendant les travaux, le chauffage est coupé. Après les travaux, le loyer augmente.'],
  ['Prébendes Patrimoine', 'Enquête', 'Êtes-vous satisfait de votre logement ? Si oui, le loyer sera ajusté. Si non, d\'autres candidats attendent.'],
  ['Indice', 'Votre consommation', 'Votre consommation électrique est inférieure à celle de vos voisins. Nous vous en félicitons, et nous ajustons votre tarif.'],
  ['Indice', 'Compteur connecté', 'Votre compteur a détecté une présence à votre domicile après minuit. Si c\'est vous, aucune action n\'est requise. Si ce n\'est pas vous, aucune action n\'est requise.'],
  ['Indice', 'Stationnement', 'Votre véhicule est stationné depuis 47 minutes. Au-delà d\'une heure, il sera considéré comme abandonné, puis comme à nous.'],
  ['Indice', 'Facture', 'Votre facture d\'énergie est disponible. Elle comprend désormais une ligne « contribution climatique ». Elle n\'est pas négociable, le climat non plus.'],
  ['Laverie Offshore', 'Programme fidélité', 'Dix lavages achetés, un pays offert. Domiciliation possible aux îles Caïmans, au Delaware ou à Jersey.'],
  ['Laverie Offshore', 'Horaires', 'Ouvert toute la nuit. Aucun ticket, aucune caméra, aucune question. Nos tarifs ne sont affichés nulle part : c\'est une politique.'],
  ['Service Conformité', 'Rappel', 'En cas de contrôle, gardez les mains visibles et votre cote à jour. Nos agents sont formés à reconnaître un sourire coopératif.'],
  ['Service Conformité', 'Signalement', 'Vous avez été signalé par un voisin. Le signalement a été classé sans suite. Le voisin a gagné 3 points.'],
  ['Service Conformité', 'Prévention', 'La nuit, un comportement normal se reconnaît à trois signes : vous rentrez chez vous, vous ne courez pas, vous ne regardez pas les drones.'],
  ['CAC 40', 'Recrutement', 'La Compagnie d\'Assistance au Contentieux recrute. Profil : calme, ponctuel, sans attaches. Voiture de fonction, mutuelle, objectifs trimestriels.'],
  ['Hors-Bilan Assurances', 'Démarchage', 'Bonsoir. Avez-vous pensé à assurer votre cote ? En cas de chute sous 300, nous vous versons une indemnité égale à votre nouvelle cote, en euros.'],
  ['Hors-Bilan Assurances', 'Rappel', 'Votre contrat continue même quand vous ne pouvez plus le payer. Il continue sans vous.'],
  ['Groupe Dividendo', 'Lettre aux actionnaires', 'Excellent trimestre : chiffre d\'affaires en hausse, effectifs en baisse, ambiance studieuse. Le dividende sera versé à 4 h 15.'],
  ['Livraison Express', 'Notez votre livreur', 'Un repas a été livré dans votre rue en 19 minutes, sous la pluie. Notez le livreur, même si ce n\'était pas pour vous. En dessous de quatre étoiles, il ne sera plus livreur.'],
  ['Station Liquidité', 'Prix à la pompe', 'Le litre prend dix centimes. Explication : la pluie. Nos équipes travaillent à une explication plus précise.'],
  ['Radio Dividende', 'Flash', 'Bourse de Tours : le CAC 40 local gagne 4,15 % sur la nuit. Le logement suit. Les salaires restent stables, à zéro.'],
  ['Radio Dividende', 'Flash', 'Les marchés ouvriront en hausse à 4 h 15. Il pleut. Ces deux informations ne sont pas liées.']
]);
// la météo : « offerte par Indice » tant qu'elle n'a pas de nom public
groupe(() => !ciel(), null, [
  ['Indice', 'Météo', 'La météo, offerte par Indice : pluie ce soir, pluie cette nuit. À Joué-lès-Tours, ciel dégagé. Bonne soirée.'],
  ['Indice', 'Météo', 'Prévisions offertes par Indice. Tours : pluie. Saint-Pierre-des-Corps : pluie. Joué-lès-Tours : beau temps. Fiabilité de nos prévisions : 100 %.']
]);
// le rachat de cote existe depuis que Mercure a vu l'avis d'expulsion
groupe(rachat, null, [
  ['Bureau de réhabilitation', 'Offre', 'Passé sous le seuil ? Remontez. Paiement en trois fois sans frais, réservé aux cotes supérieures à 300.'],
  ['Bureau de réhabilitation', 'Information', 'Le rachat de cote est une seconde chance. La troisième est facturée au double.'],
  ['Bureau de réhabilitation', 'Parrainage', 'Parrainez un proche déprécié : s\'il rachète sa cote, vous gagnez 10 points. S\'il ne la rachète pas, vous en perdez 10. Choisissez bien vos proches.'],
  ['Tabac de la Place', 'Jeux', 'Ticket Avenir : grattez trois cotes identiques et gagnez un rendez-vous au Bureau de réhabilitation.']
]);
// les soldés, le décès administratif : chapitre II
groupe(soldes, null, [
  ['Tours Performance', 'Solidarité', 'Il est rappelé qu\'il est interdit de nourrir les soldés sur la voie publique. Ils pourraient s\'habituer.'],
  ['Registre de solvabilité citoyenne', 'Mise à jour', 'Les personnes en décès administratif ne reçoivent plus de courrier. Pour votre confort, cessez de leur écrire.'],
  ['Le Marché', 'Statistique', 'Les soldés n\'ayant plus d\'existence légale, ils ne figurent plus dans les statistiques de pauvreté. La pauvreté recule de 18 %.'],
  ['Banque du Sablier', 'Assurance emprunteur', 'En cas de décès, votre prêt est transmis à vos proches. En cas de décès administratif, aussi. Nous pensons à eux.'],
  ['Tours Performance', 'Affichage', 'Nouvelle campagne : « Rachetez votre cote ». Les affiches sont posées cette nuit, en priorité sur les portes des personnes concernées.'],
  ['Tours Performance', 'Manifestation', 'Un rassemblement non déclaré a réuni trois personnes et un chien place Jean-Jaurès, sous la pluie. Le chien a été identifié.'],
  ['Tours Performance', 'Météo et opinion', 'Un ancien professeur d\'économie annonce les nuits de pluie sous le pont Wilson. Tours Performance rappelle que la météo est un service, pas une opinion.']
]);

/* ---------- L'histoire : ce que les institutions disent de ce qui vient d'arriver ---------- */
const H1 = { poids: 1.5 };
groupe(() => fait('odile'), 'odile', [
  ['Indice', 'Information clients', 'Cité Rabelais : des coupures préventives ont lieu dans les logements sous le seuil. Les bougies restent en vente libre dans nos points de vente.'],
  ['Prébendes Patrimoine', 'Travaux', 'L\'ascenseur de la tour 4 sera réparé quand la cote de l\'immeuble le justifiera. Il est en panne depuis 2019. Nous suivons le dossier.']
], H1);
groupe(() => fait('dividende'), 'dividende', [
  ['Le Conseil', 'Démenti', 'Aucune liste d\'« optimisations de l\'occupation » n\'a été dérobée aux Halles. Le Conseil rappelle que cette liste n\'existe pas. Une plainte a été déposée.']
], H1);
groupe(() => fait('canape'), 'canape', [
  ['Indice', 'Anomalie météo', 'La nuit sèche que vous avez constatée était une anomalie. Les prévisions reprennent leur cours normal : pluie. Nous vous prions d\'excuser la gêne occasionnée.']
], H1);
groupe(() => fait('depanneuse'), 'depanneuse', [
  ['Fourrière Privée Indice', 'Avis', 'Des véhicules ont quitté le dépôt sans bon de sortie. La direction évoque un phénomène météorologique et renforce la surveillance du parking.'],
  ['Fourrière Privée Indice', 'Recrutement', 'La fourrière recrute des chauffeurs de nuit. Aucune cote minimale. Nous sommes fiers d\'être le seul employeur de la ville à ne pas la demander.']
], H1);
groupe(() => fait('mainInvisible'), 'mainInvisible', [
  ['Tours Performance', 'Modernisation', 'Les dernières cabines publiques seront démontées : elles servent à moins de 0,2 % des habitants solvables. Les autres utilisateurs ne sont pas comptés.']
], H1);
groupe(() => C().sablier === 'tue', 'liquidation', [
  ['Banque du Sablier', 'Communiqué', 'La Banque du Sablier a la tristesse d\'annoncer le départ non anticipé de son président, M. Montaigu-Sablier. Les échéances de ses clients restent inchangées.'],
  ['Registre de solvabilité citoyenne', 'Mouvement', 'La cote de M. Montaigu-Sablier est maintenue à titre posthume. Elle reste supérieure à celle de la plupart des vivants.']
], H1);
groupe(() => C().sablier === 'tue' && fait('assemblee'), null, [
  ['Banque du Sablier', 'Nouvelle direction', 'La nouvelle direction a revu nos engagements. La ligne de crédit de la cité Rabelais est fermée : segment sous-performant.']
], H1);
groupe(() => fait('liquidation') && C().sablier !== 'tue', 'liquidation', [
  ['Banque du Sablier', 'Communiqué', 'M. Montaigu-Sablier quitte la direction pour raisons personnelles. La banque lui souhaite le meilleur, dans la limite de sa cote.']
], H1);
groupe(() => C().sablier === 'paye' && fait('quinze'), null, [
  ['Registre de solvabilité citoyenne', 'Mouvement', 'M. Montaigu-Sablier, ancien président de la Banque du Sablier, passe sous le seuil de 300. Le Conseil salue un système qui ne fait pas d\'exception.']
], H1);
groupe(ciel, 'assemblee', [
  ['Ciel Couvert', 'Programme reconduit', 'Le programme Ciel Couvert est reconduit pour un an. Il pleuvra donc, pour raisons climatiques.'],
  ['Ciel Couvert', 'Votre soirée', 'Ciel Couvert vous souhaite une bonne soirée chez vous. Une pluie fine est prévue de 22 h à 6 h, puis une pluie moins fine.'],
  ['Ciel Couvert', 'Questionnaire', 'Avez-vous renoncé à sortir ce soir à cause de la pluie ? Oui : merci. Non : merci de préciser votre adresse.'],
  ['Ciel Couvert', 'Bilan', 'Bilan de l\'année : 297 nuits de pluie sur l\'agglomération, aucune réclamation recevable. Les nuages ont atteint leurs objectifs.'],
  ['Ciel Couvert', 'Météo', 'Prévisions de la semaine : pluie, pluie, pluie, pluie, pluie, pluie, pluie. Une éclaircie est à l\'étude pour le jour de la fête des mères.']
], H1);
groupe(() => ciel() && C().cielCouvert, 'assemblee', [
  ['Le Conseil', 'Objet perdu', 'Le secrétariat signale la disparition d\'un dossier gris sans importance. Une récompense importante est offerte.']
], H1);
groupe(() => C().odile === 'rachetee', 'quinze', [
  ['Bureau de réhabilitation', 'Félicitations', 'Une habitante de la cité Rabelais, 62 ans, a racheté sa cote. Son dossier est réactivé et fait désormais l\'objet d\'un suivi attentif.']
], H1);
groupe(() => C().odile === 'cachee', 'quinze', [
  ['Service Conformité', 'Avis de recherche administratif', 'Une locataire de la tour 4 ne s\'est pas présentée à son expulsion. Le Conseil rappelle que l\'absence ne suspend pas la procédure. Elle la simplifie.']
], H1);
groupe(() => C().odile === 'combat', 'quinze', [
  ['Service Conformité', 'Incident', 'Expulsion perturbée cité Rabelais : un huissier légèrement blessé, un serrurier en arrêt maladie. L\'optimisation de l\'occupation est reportée de six heures.']
], H1);
groupe(() => C().odile === 'foyer', 'quinze', [
  ['Foyer Article 12', 'Bienvenue', 'Bienvenue à nos nouveaux résidents. Chambres partagées, repas à 18 h, extinction à 21 h, documentaires animaliers le jeudi.']
], H1);
groupe(() => fait('quinze') && C().odile !== 'rachetee', 'quinze', [
  ['Prébendes Patrimoine', 'Disponibilité', 'Appartement disponible, tour 4, cité Rabelais, troisième étage sans ascenseur. Libéré récemment. Machine à coudre non incluse.']
], H1);
groupe(() => fait('tooBig'), 'tooBig', [
  ['Tours Performance', 'Commerce', 'Le Byzance, rue Nationale, ferme ses portes. Le Conseil salue un ajustement naturel de l\'offre et remercie le gérant pour ses années de service.'],
  ['Tours Performance', 'Solidarité', 'La file de la banque alimentaire a doublé. Le Conseil y voit le signe d\'un tissu associatif dynamique, et lui offre un barnum.'],
  ['Le Conseil', 'Sécurité', 'Des micros ont été découverts dans la salle du Conseil. Le Président rappelle que le Conseil n\'a rien à cacher, et demande qui l\'écoutait.'],
  ['Tours Performance', 'Reconversion', 'Commerçant soldé ? Devenez livreur. Vous connaissez déjà le quartier, et le quartier vous connaît déjà.']
], H1);
groupe(() => fait('deuxCerveaux'), 'deuxCerveaux', [
  ['Indice', 'Incident', 'Incendie à l\'Entrepôt Bertin. Aucune donnée n\'a été perdue. Les sauvegardes ont été évacuées en priorité, conformément au plan.']
], H1);
groupe(() => fait('contreMarche'), 'contreMarche', [
  ['CAC 40', 'Avis au public', 'Une prime est attachée à l\'actif Mercure, ancien président de l\'association DBV. Tout signalement vérifié sera rémunéré. Ne pas tenter de négocier avec l\'actif.'],
  ['Le Marché', 'Cotation', 'L\'actif Mercure reste suspendu de cotation. Il est déconseillé de lui parler, de le transporter ou de lui louer une chambre.'],
  ['Radio Dividende', 'Flash', 'Malgré une prime de deux cent cinquante mille euros, l\'actif Mercure n\'a pas été livré. Les analystes jugent le titre difficile à saisir.']
], H1);
groupe(() => C().president === 'ecoute', 'conseil', [
  ['Service Conformité', 'Bureau 15', 'Le Bureau 15 de la Direction de la Conformité reste à pourvoir. Le candidat pressenti a pris la carte. Nous attendons son appel.']
], H1);
groupe(() => C().president === 'refus', 'conseil', [
  ['Service Conformité', 'Bureau 15', 'Le Bureau 15 de la Direction de la Conformité reste à pourvoir. La carte de visite déchirée a été recollée et archivée.']
], H1);
groupe(() => fait('conseil'), 'conseil', [
  ['Tours Performance', 'Gouvernance', 'Le Président Daubrac rappelle que nul n\'est au-dessus du Marché, pas même lui. Sa cote n\'est pas publique, pour des raisons de sécurité.']
], H1);
groupe(() => fait('chambre15'), 'chambre15', [
  ['Clinique du Rebond', 'Facturation', 'Un patient de la chambre 15 est sorti contre avis médical. La facture reste due. Elle comprend la perfusion, débranchée mais consommée.']
], H1);
groupe(() => fait('trahison'), 'trahison', [
  ['Service Conformité', 'Contrôles', 'Des contrôles sont organisés dans tout le centre. Ils sont aléatoires. Les cotes inférieures à 400 sont plus aléatoires que les autres.'],
  ['Tours Performance', 'Vie nocturne', 'Le Conseil remercie les habitants restés chez eux ces dernières nuits. Les autres ont été remerciés individuellement.'],
  ['Service Conformité', 'Modernisation', 'La Conformité modernise ses effectifs. Un plan d\'accompagnement est prévu pour les agents concernés : un pot de départ.']
], H1);
groupe(() => C().sacha === 'tue', 'trahison', [
  ['Tours Performance', 'Recrutement', 'La présidence recrute un chauffeur. Cote minimale exigée : 600. Discrétion, ponctualité, aucune attache dans les quartiers.']
], H1);
groupe(() => C().sacha === 'parti', 'trahison', [
  ['Registre de solvabilité citoyenne', 'Mouvement', 'Deux habitants de la tour 4 ont quitté Tours sans préavis, en laissant leurs plantes vertes sur le palier. Le Registre étudie s\'il s\'agit d\'une sortie d\'actifs.']
], H1);
groupe(() => C().sacha === 'epargne', 'trahison', [
  ['Tours Performance', 'Information', 'Un chauffeur de la présidence a rendu les clés de sa voiture de fonction. Il roule désormais en voiture d\'occasion. Le Conseil respecte ce choix.']
], H1);
groupe(() => fait('liquidateur'), 'liquidateur', [
  ['Service Conformité', 'Conformité 2.0', 'Nos agents sont progressivement remplacés par des drones. Ils ne dorment pas, ne cotisent pas, et ne regardent pas leur montre.']
], H1);
groupe(() => C().liquidateur === 'tue', 'liquidateur', [
  ['Service Conformité', 'Effectifs', 'M. Marc Vautrin, chargé des positions, a quitté nos effectifs. Il est remplacé par trois drones et une application. Gain de productivité estimé : 340 %.']
], H1);
groupe(() => C().liquidateur === 'epargne', 'liquidateur', [
  ['Service Conformité', 'Effectifs', 'M. Marc Vautrin ne fait plus partie de nos effectifs. Sa mutuelle non plus. Le service lui souhaite bonne chance dans ses projets.']
], H1);
groupe(() => C().liquidateur === 'dialyse', 'liquidateur', [
  ['Clinique du Rebond', 'Facturation', 'Trois mois de dialyse pédiatrique ont été réglés d\'avance, en espèces, par un tiers. La Clinique rappelle que les dons en liquide ne sont pas déductibles.']
], H1);
// les deuils restent des deuils : l'institution n'y met que sa froideur
groupe(() => !!C().mortarchitecte, 'personne', [
  ['Registre de solvabilité citoyenne', 'Clôture de compte', 'Le compte n° 0001 est clôturé. Titulaire : non renseigné. Solde : 0. Cote : sans objet. Le Registre remercie le titulaire pour sa contribution à la conception du Registre.']
], H1);
groupe(() => !!C().mortivanka, 'personne', [
  ['Fourrière Privée Indice', 'Information interne', 'Le poste de chauffeuse de nuit de Mme Petrova est à pourvoir. Ses heures supplémentaires seront versées à sa succession, après vérification.']
], H1);
groupe(() => !!C().odileInternee, 'personne', [
  ['Centre Article 12', 'Admission', 'Une nouvelle résidente a été admise pour fragilité administrative. Les visites ne sont pas prévues. Les familles peuvent écrire à l\'adresse dédiée : un accusé de réception leur est garanti.']
], H1);
groupe(() => fait('ennemi'), 'ennemi', [
  ['Le Conseil', 'Démenti', 'Le convoi du Président a été attaqué avenue de Grammont. Le Conseil dément le vol d\'une clé : le Marché n\'a pas de clé, il est ouvert à tous.']
], H1);
groupe(() => fait('blackMonday'), 'blackMonday', [
  ['Le Marché', 'Incident technique', 'Le Marché rencontre une indisponibilité partielle. Vos cotes sont conservées en lieu sûr. Le lieu sûr est momentanément indisponible.'],
  ['Tours Performance', 'Consigne', 'Pendant l\'interruption du Marché, merci de continuer à vous comporter comme si vous étiez notés. Vous le serez rétroactivement.'],
  ['Banque du Sablier', 'Information clientèle', 'Suite à l\'incident, nos distributeurs délivrent des billets au hasard. Merci de rapporter les sommes perçues par erreur. Les sommes manquantes restent manquantes.'],
  ['Le Marché', 'Recommandation', 'La cote moyenne a perdu 40 % cette nuit. Le Conseil recommande de ne pas paniquer, sauf en dessous de 300.'],
  ['Tours Performance', 'Phénomène', 'Des parapluies ont été ouverts sous un ciel sec, place Plumereau. L\'usage d\'un parapluie hors de la pluie peut être assimilé à un rassemblement.']
], H1);
groupe(() => fait('retournement'), 'retournement', [
  ['Indice', 'Fermeture exceptionnelle', 'La Tour Indice est fermée au public jusqu\'à nouvel ordre pour un exercice de sécurité. Les habitants sont invités à rester chez eux. Il pleuvra.']
], H1);

/* ---------- Ce que fait Mercure, vu d'en haut ---------- */
const R1 = { poids: 1.5 };
groupe(() => CS().civils >= 1, 'civil', [
  ['Le Marché', 'Mise à jour', 'Un passant est sorti du Registre ce soir. Sa cote a été retirée du calcul de la moyenne, qui progresse légèrement.'],
  ['Hors-Bilan Assurances', 'Démarchage', 'Un décès a été constaté près de chez vous. Avez-vous pensé à votre propre contrat ? Les tarifs de votre quartier viennent d\'être révisés.']
], R1);
groupe(() => CS().civils >= 3, 'civil', [
  ['Tours Performance', 'Sécurité routière', 'Rappel : traverser la rue reste un choix personnel. Le Conseil ne peut être tenu responsable des choix personnels.']
], R1);
groupe(() => CS().civils >= 5, 'civil', [
  ['Le Marché', 'Statistique', () => 'Ce mois-ci, ' + CS().civils + ' passants ont été retirés du Registre pour cause de décès. Corrigée de ces départs, la cote moyenne progresse de 0,2 %.'],
  ['Service Conformité', 'Avis de recherche', () => 'Un individu est recherché pour ' + CS().civils + ' restructurations non autorisées sur la voie publique. Signalement rémunéré. Ne pas tenter de le raisonner.']
], R1);
groupe(() => CS().civils >= 10, 'civil', [
  ['Clinique du Rebond', 'Capacité', 'Pour faire face à l\'afflux, la morgue de la Clinique ouvre un second niveau. Tarif préférentiel pour les familles notées au-dessus de 500.'],
  ['Groupe Rebond', 'Obsèques Sérénité', 'Cercueil, cérémonie, et transfert de la dette du défunt à la personne de votre choix. Devis gratuit, sous 24 h.']
], R1);
groupe(() => CS().civils >= 20, 'civil', [
  ['Tours Performance', 'Communiqué', 'Le Conseil constate une hausse des départs non anticipés dans le centre. Une cellule d\'écoute est ouverte le mardi, de 9 h à 11 h.']
], R1);
groupe(() => CS().agents >= 1, 'agent', [
  ['CAC 40', 'Note de service', 'Un collaborateur a été retiré du service actif cette nuit. Ses objectifs trimestriels sont répartis entre les membres de l\'équipe.']
], R1);
groupe(() => CS().agents >= 5, 'agent', [
  ['CAC 40', 'Recrutement', 'Suite à plusieurs départs, la Compagnie recrute. Prime d\'arrivée, prime de risque, prime d\'obsèques.'],
  ['Service Conformité', 'Bilan', () => 'Le service enregistre ' + CS().agents + ' pertes ce mois-ci. Le budget drones est relevé de 12 %. Chaque famille recevra un drone commémoratif.']
], R1);
groupe(() => CS().aumones >= 1, 'aumone', [
  ['Le Marché', 'Transaction non reconnue', 'Un don sans contrepartie a été détecté. Ce type de flux n\'a aucune incidence sur votre cote. Nous vous remercions de votre compréhension.']
], R1);
groupe(() => CS().aumones >= 3, 'aumone', [
  ['Banque du Sablier', 'Alerte', 'Vos dépenses récentes comportent des versements à des bénéficiaires non identifiés. Pour votre sécurité, privilégiez les placements.'],
  ['Tours Performance', 'Rappel', 'La mendicité est une activité non déclarée. Y contribuer peut être assimilé à du travail dissimulé. Le Conseil vous fait confiance.']
], R1);
groupe(() => ETAT.benevolat > 0, null, [
  ['Tours Performance', 'Bénévolat', 'Merci pour votre heure de bénévolat à la banque alimentaire. Elle a été enregistrée. Elle ne compte pas.']
], R1);
groupe(() => (ETAT.rachatsDetail || 0) >= 1, null, [
  ['Registre de solvabilité citoyenne', 'Rachat au détail', 'Votre rachat de cote au détail a bien été enregistré. Il sera pris en compte sous 36 à 48 mois, selon l\'évolution de votre cote.']
], R1);
groupe(() => ETAT.dette > 0, 'dette', [
  ['Banque du Sablier', 'Rappel de paiement', () => 'Votre dette s\'élève à ' + euros(ETAT.dette) + '. Elle progresse de 4 % chaque nuit à 4 h 15. Vous n\'avez rien à faire, elle s\'occupe de tout.'],
  ['Banque du Sablier', 'Votre conseiller', 'Votre dette fait de vous un client prioritaire. Vous serez désormais contacté en priorité, de jour comme de nuit.']
], R1);
groupe(() => ETAT.dette > 1000, 'dette', [
  ['Banque du Sablier', 'Proposition', () => 'Pour alléger votre dette de ' + euros(ETAT.dette) + ', nous vous proposons un nouveau prêt. Il rembourse l\'ancien, au même taux, en plus long.'],
  ['Hors-Bilan Assurances', 'Démarchage', 'Votre dette dépasse votre espérance de solvabilité. Pensez à l\'assurance décès : vos proches en hériteront plus sereinement.']
], R1);
groupe(() => ETAT.argent >= 15000, null, [
  ['Banque du Sablier', 'Statut Privilège', 'Votre solde a attiré notre attention. Vous êtes éligible au statut Privilège : un conseiller dédié, un taux préférentiel, et aucune question sur la provenance des fonds.']
], R1);
groupe(() => ETAT.argent >= 5000, null, [
  ['Laverie Offshore', 'Offre ciblée', 'Vous transportez des espèces. Nous aussi. Parlons-en.']
], R1);
groupe(() => ETAT.argent < 40 && !ETAT.dette, null, [
  ['Banque du Sablier', 'Offre', 'Votre solde est faible. Nous pouvons vous aider : micro-crédit de 50 €, à rembourser 80 € avant la nuit prochaine.']
], R1);
groupe(() => CS().arrestations >= 1, 'saisi', [
  ['Tribunal de commerce', 'Suite de votre affaire', 'Votre amende a été encaissée. Le tribunal vous remercie de votre participation au financement de la justice.']
], R1);
groupe(() => CS().arrestations >= 3, 'saisi', [
  ['Service Conformité', 'Fidélité', 'Troisième garde à vue : vous accédez au statut Habitué. Vos prochaines procédures seront simplifiées.']
], R1);
groupe(() => CS().morts >= 1, 'tombe', [
  ['Clinique du Rebond', 'Offre personnalisée', () => (CS().morts > 1 ? 'Vous êtes tombé ' + CS().morts + ' fois ce mois-ci.' : 'Vous êtes déjà tombé une fois ce mois-ci.') + ' Pensez au forfait Rebond Illimité : on vous relève, on vous facture, on recommence.'],
  ['Hors-Bilan Assurances', 'Résiliation', 'Suite à vos nombreux sinistres, votre contrat est résilié. Vous pouvez souscrire un nouveau contrat, plus cher, chez nous.']
], R1);
groupe(() => CS().morts >= 3, 'tombe', [
  ['Registre de solvabilité citoyenne', 'Anomalie', 'Votre dossier présente plusieurs constats de décès suivis d\'une reprise d\'activité. Le Registre ne sait pas traiter ce cas. Il vous note par défaut.']
], R1);
groupe(() => ETAT.tampons.length >= 3, 'tampon', [
  ['Tours Performance', 'Propreté', 'Des tampons verts « Article 15 » ont été signalés sur plusieurs murs. L\'article 15 ne figure dans aucun règlement. Les tampons seront effacés, puis recensés.']
], R1);
groupe(() => (ETAT.record && ETAT.record.billard) >= 1 || (ETAT.record && ETAT.record.arcade) > 0, null, [
  ['Tours Performance', 'Loisirs', 'Les salles de jeux de la ville connaissent une belle fréquentation nocturne. Le Conseil rappelle que le jeu est un loisir, et la cote un jeu sérieux.']
], R1);
groupe(() => ETAT.tenue === 'costume', null, [
  ['Le Marché', 'Observation', 'Votre tenue a été remarquée par nos capteurs. Un costume améliore la perception de solvabilité de 4 points. D\'occasion, de 2.']
], R1);
groupe(() => ETAT.tenue === 'imper', null, [
  ['Service Conformité', 'Méprise', 'Plusieurs commerçants nous signalent un contrôle fiscal en cours dans le quartier. Aucun contrôle n\'est en cours. Nous les avons contrôlés quand même.']
], R1);
groupe(() => ETAT.tenue === 'bleu', null, [
  ['Le Marché', 'Observation', 'Votre tenue de travail a été remarquée. Le Marché rappelle qu\'un travail se déclare, même la nuit.']
], R1);
groupe(() => ETAT.logement === 'prebendes' && !C().mortivanka, null, [
  ['Prébendes Patrimoine', 'Votre bail', 'Nous avons constaté un occupant supplémentaire dans votre logement. Le loyer est ajusté. La présence de tomates sur le balcon est tolérée.']
], R1);
groupe(() => ETAT.vehicules.length >= 3, null, [
  ['Hors-Bilan Assurances', 'Votre flotte', 'Vous possédez plusieurs véhicules. Assurez-les tous : en cas de vol, nous vous remboursons le moins cher.']
], R1);
groupe(() => true, 'course', [
  ['Tours Performance', 'Sécurité routière', 'Les rodéos nocturnes sont en baisse de 12 %. Ceux qui restent vont plus vite. Le Conseil étudie la question.']
], { poids: 0.2 });
// le bonsoir de la ville : seulement en début de nuit
groupe(() => heureNuit() < 23.5, 'nuit', [
  ['Tours Performance', 'Bonsoir', 'La nuit commence. Tours Performance vous souhaite une nuit sereine et productive. Les commerces de nuit sont ouverts, profitez-en.'],
  ['Le Marché', 'Nouvelle nuit', () => 'Nuit ' + ETAT.jour + '. Votre cote a été recalculée pendant votre sommeil. Si vous n\'avez pas dormi, elle a été recalculée quand même.']
], { poids: 0.4 });

/* ---------- Quand le CAC 40 s'intéresse à Mercure ---------- */
groupe(() => MENACE.niveau === 1, 'menace', [
  ['Service Conformité', 'Information', 'Un véhicule de la Conformité circule dans votre secteur. Il ne vous suit pas. Il va dans la même direction que vous.'],
  ['Tours Performance', 'Sondage express', 'Êtes-vous actuellement suivi par une berline noire ? Oui, non, je préfère ne pas répondre. Toutes les réponses sont transmises.']
]);
groupe(() => MENACE.niveau >= 2, 'menace', [
  ['Service Conformité', 'Audit en cours', 'Un audit de votre situation est en cours. Merci de rester à disposition et de ne pas changer de quartier pendant l\'audit.'],
  ['Laverie Offshore', 'Offre ciblée', 'Vous semblez faire l\'objet d\'un intérêt soutenu. Un lavage complet dissipe bien des malentendus. Ouvert toute la nuit.']
]);
groupe(() => MENACE.niveau >= 3, 'menace', [
  ['CAC 40', 'Offre publique', 'Une offre publique a été lancée sur votre personne. Vous pouvez y répondre en vous présentant au véhicule le plus proche.'],
  ['Le Marché', 'Alerte', 'Votre cote connaît une forte volatilité. Le Marché vous recommande de vous immobiliser.']
]);

/* ---------- À 4 h 15, le traitement par lots ---------- */
const enPanne = () => fait('blackMonday') && !ETAT.fin;
groupe(() => !enPanne(), null, [
  ['Le Marché', 'Recalcul', 'Il est 4 h 15. Votre cote est en cours de recalcul. Ne bougez pas, ne dépensez rien, ne parlez à personne pendant le traitement.'],
  ['Registre de solvabilité citoyenne', 'Avis de recalcul', 'Le traitement par lots de 4 h 15 a démarré, à l\'heure où les serveurs coûtent le moins cher. Merci de dormir pendant ce temps.'],
  ['Le Marché', 'Recalcul terminé', 'Recalcul terminé. Variation de votre cote : confidentielle. Variation moyenne de la ville : positive. Vous pouvez reprendre une activité normale.'],
  ['Le Marché', 'Avis de recalcul', () => '4 h 15. ' + entre(180, 460) + ' habitants changent de catégorie cette nuit. La liste est disponible sur demande, sauf pour les personnes concernées.'],
  ['Le Marché', 'Avis de recalcul', 'Rappel : le recalcul de 4 h 15 est automatique et sans appel. Les réclamations sont recalculées à 4 h 15, elles aussi.'],
  ['Le Marché', 'Recalcul', 'Recalcul en cours. Durée estimée : quatre minutes. Pendant ce temps, vous ne valez rien. C\'est normal.'],
  ['Le Marché', 'Avis de recalcul', 'Le Marché vous remercie d\'être éveillé à 4 h 15. L\'insomnie est un facteur de risque. Il en a été tenu compte.']
], { recalcul: true });
groupe(() => soldes() && !enPanne(), null, [
  ['Registre de solvabilité citoyenne', 'Mouvements de la nuit', () => 'Recalcul effectué. Entrées sous le seuil de 300 : ' + entre(70, 160) + '. Sorties par rachat : ' + entre(1, 4) + '. Sorties par décès : non comptabilisées.']
], { recalcul: true });
groupe(enPanne, null, [
  ['Le Marché', 'Recalcul reporté', 'Le recalcul de 4 h 15 est reporté pour raisons techniques. Vos cotes de la veille restent valables. Celles de l\'avant-veille aussi, par précaution.'],
  ['Le Marché', 'Recalcul reporté', 'Le traitement de 4 h 15 n\'a pas pu aboutir. Le Marché vous prie de continuer à valoir ce que vous valiez hier.']
], { recalcul: true });

/* ---------- Après la dernière nuit ---------- */
const fin = (...cles) => () => cles.includes(ETAT.fin);
const FIN = { fin: true };
groupe(fin('article15', 'aube', 'krachSang', 'registre', 'krach'), null, [
  ['Tours Performance', 'Information', 'Ce service de communication est maintenu par habitude.']
], FIN);
groupe(fin('article15', 'aube', 'krachSang'), null, [
  ['Tours Performance', 'Communiqué', 'Suite à un incident technique, la ville fonctionne sans cote depuis plusieurs nuits. Aucune hausse de la délinquance n\'a été constatée. Le Conseil enquête sur cette anomalie.'],
  ['Ciel Couvert', 'Interruption de service', 'Le programme Ciel Couvert est suspendu jusqu\'à nouvel ordre. Il fait beau. Le Conseil décline toute responsabilité.']
], FIN);
groupe(fin('article15', 'aube'), null, [
  ['Banque du Sablier', 'Information clientèle', 'En l\'absence de cote, nos conseillers doivent regarder les clients pour étudier leur dossier. Les délais s\'allongent.'],
  ['Tours Performance', 'Sondage', 'Depuis l\'arrêt du Marché, diriez-vous que vos voisins sont plus aimables, moins aimables, ou que vous ne les connaissiez pas ?'],
  ['Prébendes Patrimoine', 'Avis aux locataires', 'Sans recalcul de nuit, les loyers sont gelés. Nous étudions un moyen de les dégeler à la main.']
], FIN);
groupe(fin('aube'), null, [
  ['Radio Dividende', 'Revue de presse', 'L\'ancien président de l\'association DBV a lu son propre nom à l\'antenne. Les analystes ne savent pas comment noter ce comportement.']
], FIN);
groupe(fin('krachSang'), null, [
  ['Radio Dividende', 'Éditorial', 'Le Marché est éteint et il ne pleut plus. Les rues restent vides. Les habitants restent chez eux sans qu\'on le leur demande.']
], FIN);
groupe(fin('registre'), null, [
  ['Registre de solvabilité citoyenne', 'Accès public', 'Le Registre est désormais lisible par tous. Votre cote : 0. Vous pouvez vérifier le calcul vous-même, ligne par ligne.'],
  ['Le Conseil', 'Démission', 'Les membres du Conseil ont consulté leurs propres cotes, désormais publiques. Le Conseil a démissionné, puis demandé un recalcul.'],
  ['Tours Performance', 'Courrier', 'Vous n\'avez plus d\'existence légale. Ce message vous est envoyé par erreur. Merci de ne pas en tenir compte, ni d\'y répondre.'],
  ['Ciel Couvert', 'Interruption de service', 'Les drones sont restés au sol. Le code de Ciel Couvert est lisible par tous. Il tient en quarante lignes.']
], FIN);
groupe(fin('krach'), null, [
  ['Banque du Sablier', 'Incident', 'Le Marché ne répond plus. Nos distributeurs non plus. Vos dettes, elles, avaient été imprimées sur papier par précaution.'],
  ['Clinique du Rebond', 'Information patients', 'Les dialyses programmées sont suspendues : le planning était stocké dans le Marché. Présentez-vous quand vous vous sentez mal.'],
  ['Tours Performance', 'Message d\'urgence', 'Incendies en cours dans plusieurs quartiers. Le Conseil invite chacun à rester calme et à attendre ses instructions. Le Conseil n\'a pas d\'instructions.']
], FIN);
groupe(fin('rachat'), null, [
  ['Tours Performance', 'Pour le Président', 'Monsieur le Président, voici vos indicateurs de la nuit : livraisons en hausse, rassemblements en baisse, pluie à 100 %. Rien à signaler.'],
  ['Le Marché', 'Note confidentielle', 'Monsieur le Président, votre cote est de 998. Celle de votre mère est de 1 000. Elle n\'a pas répondu à votre message.'],
  ['Ciel Couvert', 'Validation requise', 'Monsieur le Président, la pluie de demain attend votre validation. Sans réponse avant 4 h 15, elle sera validée automatiquement.'],
  ['Service Conformité', 'Bureau 15', 'Le Bureau 15 vous transmet la liste des optimisations de la semaine. Elle est prête à signer. Votre signature tremble, nous l\'avons numérisée.'],
  ['Banque du Sablier', 'Statut Privilège', 'Monsieur le Président, votre conseiller dédié vous attend. Il était déjà celui de votre prédécesseur. Il sait s\'adapter.'],
  ['Prébendes Patrimoine', 'Pour le Président', 'Monsieur le Président, la tour 4 de la cité Rabelais a été rénovée. Elle a désormais un ascenseur, et des locataires solvables.'],
  ['Clinique du Rebond', 'Pour le Président', 'Monsieur le Président, votre bilan de santé est excellent. Votre cote aussi. Les deux sont liés, nous l\'avons vérifié.'],
  ['Tours Performance', 'Agenda', 'Monsieur le Président, votre discours de demain est prêt. Il commence par « Nous ». Il a été relu par les tableaux.']
], FIN);

/* ======================================================================
   Quand parler
   ====================================================================== */
const recents = [];             // les derniers messages envoyés (indices dans L)
const commentes = new Set();    // les missions déjà commentées une fois
const sujets = new Map();       // événement récent -> M.t où il a eu lieu
let attente = 150 + H() * 90;   // secondes de jeu avant le prochain message
let calme = 0;                  // secondes passées hors mission, hors scène, hors écran
let delaiCalme = 50;            // le calme qu'il faut avant de parler (après une mission, une scène, un menu)
let dernier = -1e9, deDernier = null, nuitRecalcul = -1;

const noter = (s) => sujets.set(s, M.t);
bus.on('mort', ({ victime, tueur }) => {
  const j = M.joueur;
  if (!j) return;
  if (victime === j) { noter('tombe'); return; }
  const parLui = tueur === j || (tueur && tueur.vehicule && tueur.vehicule.conducteur === j);
  if (!parLui) return;
  if (victime.faction === 'civil') noter('civil');
  else if (victime.faction === 'cac40') noter('agent');
});
bus.on('aumone', () => noter('aumone'));
bus.on('nuitRecommence', () => noter('nuit'));
bus.on('arrete', () => noter('saisi'));
bus.on('tampon', () => noter('tampon'));
bus.on('courseFin', (r) => { if (r && r.place === 1) noter('course'); });

// un sujet est frais si l'événement vient d'arriver, ou si la mission fait partie des deux dernières et n'a pas encore été commentée
function frais(s) {
  if (!s) return false;
  if (sujets.has(s)) return M.t - sujets.get(s) < 300;
  return ETAT.missions.slice(-2).includes(s) && !commentes.has(s);
}
function tirer(l) {
  let r = H() * l.reduce((s, x) => s + x.w, 0);
  for (const x of l) { r -= x.w; if (r <= 0) return x; }
  return l[l.length - 1];
}
function candidat(recalcul) {
  const apresFin = !!ETAT.fin;
  const ok = [];
  L.forEach((e, i) => { if (e.recalcul === recalcul && (recalcul || e.fin === apresFin) && e.si()) ok.push({ e, i, w: 1 }); });
  if (!ok.length) return null;
  // pas de répétition rapprochée : les messages déjà lus récemment attendent leur tour
  // (une petite liste, après la fin : on en fait le tour complet avant de recommencer)
  const bloques = new Set(recents.slice(-(ok.length <= 10 ? ok.length - 1 : Math.min(45, Math.floor(ok.length * 0.7)))));
  const l = ok.filter((x) => !bloques.has(x.i));
  const pool = l.length ? l : ok;
  for (const x of pool) {
    let w = x.e.poids;
    if (frais(x.e.sujet)) w *= 8;
    // le CAC 40 aux trousses : c'est presque toujours de ça qu'on parle
    if (x.e.sujet === 'menace') w *= 40;
    if (x.e.de === deDernier) w *= 0.3;
    x.w = w;
  }
  return tirer(pool);
}
function envoyer(x) {
  if (!x) return;
  const e = x.e;
  const texte = typeof e.texte === 'function' ? e.texte() : e.texte;
  notifier(e.titre, texte, { de: e.de, duree: Math.min(13000, 5600 + texte.length * 45) });
  audio.son('notif');
  dernier = M.t; deDernier = e.de;
  // trois à six minutes ; après la dernière nuit, la ville parle deux fois moins
  attente = (180 + H() * 180) * (ETAT.fin ? 2 : 1);
  delaiCalme = 40 + H() * 35;
  recents.push(x.i); if (recents.length > 90) recents.shift();
  if (e.sujet) { sujets.delete(e.sujet); commentes.add(e.sujet); }
}

export function majCommuniques(dt, enMission) {
  const j = M.joueur;
  if (!j || j.invisible || !ETAT.missions.includes('arrivee')) return;
  attente -= dt;
  // jamais pendant une mission, une scène, un écran, un mini-jeu, une course, ou quand Mercure est à terre
  const occupe = enMission || M.pause || M.scene || M.cinematique || M.courseActive || j.tombe || j.mort || M.minuteur != null || !crochets.libre();
  if (occupe) { calme = 0; return; }
  calme += dt;
  if (calme < delaiCalme) return;
  // 4 h 15 : le recalcul, une nuit sur deux, s'il y a eu trois minutes de silence avant (le Marché ne recalcule plus après la fin, sauf pour le Président)
  const h = heureNuit();
  if (h >= 28.25 && h < 28.75 && nuitRecalcul !== ETAT.jour) {
    nuitRecalcul = ETAT.jour;
    if (H() < 0.5 && M.t - dernier > 180 && (!ETAT.fin || ETAT.fin === 'rachat')) { envoyer(candidat(true)); return; }
  }
  if (attente > 0) return;
  const x = candidat(false);
  if (x) envoyer(x); else attente = 60;
}
