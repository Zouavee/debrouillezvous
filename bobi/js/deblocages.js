/* Ce qui s'ouvre au fil de l'histoire. Au début, Mercure ne connaît que le Garage 15 et la rue : les adresses,
   les boutiques du téléphone et les distractions arrivent avec les gens qui les lui font connaître.
   Chaque entrée s'ouvre quand la mission `requis` est faite. Module sans dépendance (sauf l'état), pour que la
   carte, le téléphone et les lieux puissent tous le lire. */
import { ETAT } from './etat.js';

export const DEBLOCAGES = [
  { cle: 'distribution', requis: 'odile', titre: 'Resto Dernière Chance', texte: 'La file de la banque alimentaire, cité Rabelais. Fatou y donne des colis toute la nuit. Elle demande pas la cote.' },
  { cle: 'voitures', requis: 'dividende', titre: 'Le Mauvais Coin', texte: 'Des voitures d\'occasion, sans questions, livrées au Garage 15. Dans ton téléphone (T).' },
  { cle: 'friperie', requis: 'dividende', sortes: ['friperie'], titre: 'Les friperies', texte: 'Deux friperies ont rouvert, une près des Halles, une à la cité. Changer de tête coûte moins cher que de changer de vie.' },
  { cle: 'armurerie', requis: 'horsbilan', titre: 'Armurerie du Comptable', texte: 'Le Comptable livre au garage. Paiement d\'avance, pas de reçu. Dans ton téléphone (T).' },
  { cle: 'resto', requis: 'canape', sortes: ['resto'], titre: 'Les restaurants', texte: 'Chez Paulette, près de Plumereau, et le Relais de la Gare. On y mange assis, et ça remet d\'aplomb.' },
  { cle: 'ivanka', requis: 'depanneuse', titre: 'Chez Ivanka', texte: 'Ivanka t\'a montré où elle crèche, aux Prébendes. Elle t\'a dit de pas passer. C\'est noté sur ta carte.' },
  { cle: 'garageAuto', requis: 'depanneuse', sortes: ['garageAuto'], titre: 'Garage Pignon', texte: 'Ivanka connaît un mécano qui répare, repeint et pose des néons, sans facture. À l\'ouest, vers la casse.' },
  { cle: 'boite', requis: 'depanneuse', sortes: ['boite'], titre: 'Le Krach', texte: 'La boîte de Jean-Jaurès. Un videur, des basses, et personne qui regarde personne.' },
  { cle: 'courses', requis: 'depanneuse', titre: 'Courses de nuit', texte: 'Après minuit, le Starter attend à trois départs. Arrête-toi à côté de lui en voiture.' },
  { cle: 'salleJeux', requis: 'liquidation', sortes: ['salleJeux'], titre: 'Salle Jackpot', texte: 'Près de la gare : des bornes d\'arcade et un billard penché. Un euro la partie.' }
];
const PAR_CLE = Object.fromEntries(DEBLOCAGES.map((d) => [d.cle, d]));
const PAR_SORTE = {};
for (const d of DEBLOCAGES) for (const s of d.sortes || []) PAR_SORTE[s] = d;

export function debloque(cle) { const d = PAR_CLE[cle]; return !d || ETAT.missions.includes(d.requis); }
export function sorteDebloquee(sorte) { const d = PAR_SORTE[sorte]; return !d || ETAT.missions.includes(d.requis); }
