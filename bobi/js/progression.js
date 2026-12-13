/* Ce qui avance avec le joueur : les adresses et les boutiques qui s'ouvrent au fil de l'histoire (annoncées une
   fois, au calme), et la voiture de Mercure, qui revient au Garage 15 quand elle a fini en épave. */
import { M } from './monde.js';
import { ETAT } from './etat.js';
import { notifier } from './hud.js';
import { SEUILS, cote } from './cote.js';
import { DEBLOCAGES } from './deblocages.js';
import { garageVoiture } from './histoire.js';

let tProg = 0;
let epave = null, tEpave = 0;

export function majProgression(dt, enMission) {
  const j = M.joueur;
  if (!j || j.invisible) return;
  tProg -= dt;
  if (tProg > 0) return;
  tProg = 0.5;
  annonces(enMission);
  voitureDetruite(j, enMission);
}

/* ---------- Les déblocages, annoncés une fois ---------- */
// une partie ancienne (d'avant les déblocages) : ce qui est déjà ouvert l'est sans annonce ; une partie neuve
// n'a encore rien fait, donc rien d'ouvert
function annonces(enMission) {
  const ouverts = ETAT.debloques || (ETAT.debloques = DEBLOCAGES.filter((d) => ETAT.missions.includes(d.requis)).map((d) => d.cle));
  // au calme : pas pendant une mission, ni sur l'écran de fin de mission, ni dans un menu
  if (enMission || M.pause) return;
  const d = DEBLOCAGES.find((x) => ETAT.missions.includes(x.requis) && !ouverts.includes(x.cle));
  if (!d) return;
  ouverts.push(d.cle);
  // un lieu à portique : on dit tout de suite quelle cote il faut, et si on l'a
  const seuil = Math.max(0, ...(d.sortes || []).map((x) => SEUILS[x] || 0));
  const portique = seuil ? ' Portique à l\'entrée : cote de ' + seuil + ' minimum' + (cote() >= seuil ? '. Tu passes.' : ', tu en as ' + cote() + '.') : '';
  notifier('Nouveau : ' + d.titre, d.texte + portique, { vert: true, duree: 8000 });
  tProg = 4; // un déblocage à la fois, pour qu'on ait le temps de lire
}

/* ---------- La voiture de Mercure, après l'épave ----------
   Une épave reste une épave tant qu'on est à côté. Quand on s'en éloigne (ou après un moment), Dédé la ramasse
   pour la casse et l'Architecte ressort la même du fond du garage : elle attend au Garage 15. Pas pendant une mission :
   les missions gèrent leurs propres voitures. */
function voitureDetruite(j, enMission) {
  const v = M.vehicules.find((x) => x.mienne && x.detruit);
  if (!v) { epave = null; return; }
  if (enMission || !ETAT.missions.includes('arrivee')) return;
  if (epave !== v) { epave = v; tEpave = M.t; return; }
  const e = j.vehicule || j;
  const loin = Math.hypot(v.x - e.x, v.y - e.y) > 260;
  if (!(loin && M.t - tEpave > 6) && M.t - tEpave < 45) return;
  v.mienne = false; v.garde = false;
  epave = null;
  const neuve = garageVoiture();
  if (neuve) notifier('Garage 15', 'Dédé a ramassé l\'épave pour la casse. L\'Architecte a ressorti la même du fond du garage, en moins brillant. Elle t\'attend au Garage 15.', { duree: 7000 });
}
