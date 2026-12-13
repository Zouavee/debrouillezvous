/* La rue, quand on ne fait rien : des scènes qui arrivent sans toi, et qui continuent sans toi
   si tu passes ton chemin. Un vol à l'arraché, une expulsion, un contrôle qui dérape, un accrochage.
   Chacune peut être ignorée ; aucune ne se rejoue à l'identique ; toutes laissent une trace. */
import { M, bus, ajouterPerso, ajouterVehicule, bulle, sortir } from './monde.js';
import { TS, T, tuile, aretes, props } from './carte.js';
import { lookCivil, LOOKS } from './persos.js';
import { ETAT, payer, gagner, relation, choix } from './etat.js';
import { notifier } from './hud.js';
import { MENACE, fixerMenace } from './menace.js';
import { H } from './util.js';

let actif = null;
// parler() de l'histoire, branché par main : les scènes qui demandent un choix passent par l'interface narrative
let parler = null;
export function brancher(o) { parler = o.parler; }
const fait = (id) => ETAT.missions.includes(id);
const ivankaPres = () => M.persos.find((p) => p.type === 'ivanka' && p.compagnon && !p.mort && Math.hypot(p.x - M.joueur.x, p.y - M.joueur.y) < 160);
const NOMS_SCENES = { arrache: 'Un vol à l\'arraché', expulsion: 'Une expulsion', controle: 'Un contrôle qui dérape', accrochage: 'Un accrochage', veillee: 'Une veillée', recalcul: 'Un recalcul public', parapluies: 'Les parapluies' };
let attente = 35;           // la première scène arrive vite, les suivantes prennent leur temps
const dejaVu = [];          // on évite de rejouer la même scène deux fois de suite

const dire = (p, l) => { if (p && !p.mort) bulle(p, l[Math.floor(H() * l.length)], 3.6); };
const loin = (p, d) => !p || Math.hypot(p.x - M.joueur.x, p.y - M.joueur.y) > d;
const vivant = (p) => p && !p.mort && M.persos.includes(p);
// s'en aller par les rues, dos au joueur (le champ de marche fait le reste)
const partir = (p) => { p.retraite = true; p.ia = { mode: 'flane', t: 5, dir: 0, base: { x: p.x, y: p.y }, pause: 0 }; };

function personne(o) {
  const p = ajouterPerso({ pv: 40, pvMax: 40, vitesse: 48, ...o, look: o.look || lookCivil(o.type) });
  p.evenement = true; p.garde = true;
  p.ia = o.ia || { mode: 'immobile' };
  return p;
}
// un bout de trottoir hors de l'écran, pas trop loin, que le joueur croisera s'il continue
function trottoir(dmin, dmax) {
  const j = M.joueur.vehicule || M.joueur;
  for (let i = 0; i < 40; i++) {
    const a = H() * Math.PI * 2, d = dmin + H() * (dmax - dmin);
    const x = j.x + Math.cos(a) * d, y = j.y + Math.sin(a) * d;
    const tx = Math.floor(x / TS), ty = Math.floor(y / TS);
    if (tuile(tx, ty) !== T.TROTTOIR) continue;
    let mur = null;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const t = tuile(tx + dx, ty + dy); if (t !== T.ROUTE && t !== T.TROTTOIR && t !== T.PAVES && t !== T.PORTE) mur = [dx, dy]; }
    return { x: (tx + 0.5) * TS, y: (ty + 0.5) * TS, mur };
  }
  return null;
}

// les disputes d'accrochage : deux conducteurs, une réplique chacun, dans l'ordre
const DISPUTES = [
  ['T\'as vu le feu ? Il était orange ! Orange, c\'est pas rouge !', 'Orange, ça veut dire qu\'on s\'arrête, abruti !', 'Ça veut dire qu\'on accélère, tout le monde sait ça !', 'Ma voiture a trois mois. Elle est même pas à moi, elle est à la banque !', 'Et la mienne, tu crois qu\'elle est à qui ?', 'On fait un constat. Tu sais remplir un constat ?', 'Non. Toi ?', 'Bon. Vous avez un stylo, au moins ?'],
  ['Vous savez combien ça coûte, une aile comme ça ?', 'Non, et je m\'en fous, j\'ai un entretien d\'embauche dans vingt minutes !', 'À une heure du matin ? C\'est pour quoi ?', 'La plonge. Au Krach. Le quatrième entretien ce mois-ci.', 'Écoutez. On s\'arrange. Vous êtes à combien ?', 'Pourquoi vous me demandez ma cote ?', 'Pour savoir si ça vaut le coup de s\'arranger.', 'Ça va, c\'est de la tôle. Moi j\'ai perdu une dent, regardez.'],
  ['Mon assurance va me résilier. C\'est la seule qui m\'écrivait encore.', 'Vous êtes pas blessé ? Vous êtes sûr ?', 'Je sais pas. Un accrochage, ça fait perdre combien de points ?', 'Vingt, je crois. Moi j\'en ai déjà eu un en mars.', 'Vingt points. Je suis à 315.', '...', 'Bon. On a qu\'à dire qu\'on s\'est pas vus. On s\'est pas vus, hein ?', 'On s\'est jamais vus. Bonne nuit, monsieur.']
];

const SCENES = {
  /* Un gamin arrache un sac et part en courant. On peut le rattraper, rendre le sac, ou le garder. */
  arrache: {
    debut() {
      const pt = trottoir(190, 300); if (!pt) return null;
      const victime = personne({ x: pt.x, y: pt.y, faction: 'civil', type: 'passant', ia: { mode: 'immobile' } });
      const voleur = personne({ x: pt.x + 8, y: pt.y + 3, faction: 'civil', type: 'jeune', vitesse: 50 });
      voleur.voleur = true;
      return { victime, voleur, t: 0, parti: false, sac: null, rendu: false };
    },
    maj(s, dt) {
      const j = M.joueur;
      s.t += dt;
      if (!s.parti && !loin(s.victime, 240)) {
        s.parti = true;
        s.voleur.ia = { mode: 'fuit', t: 30, danger: { x: s.victime.x, y: s.victime.y } };
        dire(s.victime, ['Mon sac ! Il a pris mon sac !', 'Au voleur ! Toute ma paye est dedans !', 'Arrêtez-le, c\'est l\'argent du loyer !', 'Mes médicaments, mes médicaments sont dedans !']);
        notifier('Vol à l\'arraché', 'Un gamin part en courant avec le sac d\'une dame. Autour, les gens regardent leurs chaussures.', { duree: 4500 });
      }
      // le voleur touché lâche le sac ; mort, il le lâche aussi, mais ça se paiera
      if (s.parti && !s.sac && s.voleur && (s.voleur.mort || s.voleur.pv < s.voleur.pvMax)) {
        s.sac = { type: 'objet', x: s.voleur.x + 5, y: s.voleur.y + 3, nom: 'Sac', evenement: true };
        M.objets.push(s.sac);
        if (!s.voleur.mort) { dire(s.voleur, ['Prends-le ! Prends-le, putain !', 'C\'est bon, c\'est bon, je lâche !', 'Fallait bien que je mange, moi aussi !', 'Me frappe pas, j\'ai quinze ans !']); s.voleur.ia = { mode: 'fuit', t: 12, danger: { x: j.x, y: j.y } }; }
      }
      if (s.sac && s.sac.pris && !s.aSac) {
        s.aSac = true;
        notifier('Un sac', 'Une ordonnance, des clés, 64 €. Ramène-le à sa propriétaire (E), ou oublie qu\'elle existe.', { duree: 6000 });
        if (vivant(s.victime)) { s.victime.parler = () => rendre(s); s.victime.parlerTexte = 'rendre le sac'; s.victime.ia = { mode: 'immobile' }; }
      }
      if (s.aSac && !s.rendu && (loin(s.victime, 520) || !vivant(s.victime))) {
        s.rendu = true; gagner(64);
        notifier('64 € de plus', 'Tu gardes le sac. Les clés et l\'ordonnance finissent dans une poubelle de la rue Nationale. Quelque part, une dame refait ses comptes, puis les refait encore.', { duree: 6500 });
        if (M.persos.some((p) => p.compagnon && p.type === 'ivanka' && !p.mort)) relation('ivanka', -3);
      }
      return s.t < 90 && !(s.rendu && loin(s.victime, 400));
    }
  },

  /* Une expulsion à minuit : un huissier, un agent, une femme et ses sacs sur le trottoir. */
  expulsion: {
    debut() {
      const pt = trottoir(200, 320); if (!pt) return null;
      const femme = personne({ x: pt.x, y: pt.y, faction: 'civil', type: 'passant', look: lookCivil('clodo') });
      femme.allonge = false;
      const huissier = personne({ x: pt.x + 16, y: pt.y - 6, faction: 'civil', type: 'costard', look: lookCivil('costard') });
      const agent = personne({ x: pt.x + 22, y: pt.y + 8, faction: 'civil', type: 'agent', look: LOOKS.agent, pv: 58, pvMax: 58 });
      for (const p of [huissier, agent]) p.ia = { mode: 'immobile', regarde: { x: femme.x, y: femme.y } };
      femme.ia = { mode: 'immobile', regarde: { x: huissier.x, y: huissier.y } };
      const dette = 280 + Math.floor(H() * 5) * 20;
      huissier.parler = () => payerDette(s);
      huissier.parlerTexte = 'payer son arriéré (' + dette + ' €)';
      const s = { femme, huissier, agent, dette, t: 0, regle: false, tParle: 0 };
      return s;
    },
    maj(s, dt) {
      s.t += dt; s.tParle -= dt;
      if (s.tParle <= 0 && !loin(s.femme, 200) && !s.regle) {
        s.tParle = 4.2;
        // un échange qui avance : chaque tour, l'huissier, puis la femme, puis l'agent
        const k = s.k = (s.k || 0) + 1, tour = (k - 1) % 3, n = Math.floor((k - 1) / 3);
        const HUISSIER = ['Madame, je ne fais qu\'appliquer une décision. Je n\'ai pas d\'avis. On ne me paie pas pour en avoir.', 'Le propriétaire est une SCI, madame. Une SCI, ça ne se met pas à votre place.', 'Vos meubles seront consignés. Le garde-meuble est payant, évidemment.', 'Optimisation de l\'occupation, madame. C\'est écrit en haut du formulaire.', 'Je vous laisse dix minutes pour les papiers et les photos. Le reste suivra.', 'Signez là. Ce n\'est pas une reconnaissance, c\'est un accusé de réception.'];
        const FEMME = ['J\'ai deux enfants à l\'école à huit heures. Je les réveille où ?', 'Il manque ' + s.dette + ' euros. Pour ' + s.dette + ' euros, vous me mettez dehors ?', 'Dix ans que je paie. Dix ans. Et je suis une ligne à supprimer.', 'Il pleut. Vous pourriez attendre demain, non ?', 'Le frigo est à moi. Laissez-moi au moins le frigo.', 'Je vais pas pleurer devant vous. Je pleurerai après.'];
        const AGENT = ['Circulez, il n\'y a rien à voir.', 'Madame, ne compliquez pas les choses.', 'Moi aussi j\'ai un loyer, alors bon.', 'Je fais mes heures, madame, c\'est tout.', 'Les sacs sur le trottoir, pas sur la chaussée.', 'Monsieur, reculez, vous gênez la procédure.'];
        if (tour === 0) dire(s.huissier, [HUISSIER[n % HUISSIER.length]]);
        else if (tour === 1) dire(s.femme, [FEMME[n % FEMME.length]]);
        else dire(s.agent, [AGENT[n % AGENT.length]]);
      }
      if (!s.regle && s.t > 150) {
        // personne n'a payé : le huissier s'en va, la femme reste sur le trottoir
        s.regle = true; s.femme.allonge = true; s.femme.type = 'clodo'; s.femme.ia = { mode: 'allonge', t: 9999 };
        for (const p of [s.huissier, s.agent]) if (vivant(p)) { p.parler = null; partir(p); }
      }
      if (vivant(s.huissier) && s.huissier.pv < s.huissier.pvMax && !s.regle) {
        s.regle = true; s.huissier.parler = null;
        dire(s.huissier, ['Vous venez d\'agresser un officier ministériel. C\'est noté.', 'Agression d\'un officier ministériel. Ce sera dans le rapport. Tout est dans le rapport.']);
        s.huissier.ia = { mode: 'fuit', t: 15, danger: { x: M.joueur.x, y: M.joueur.y } };
        if (vivant(s.agent)) { s.agent.faction = 'cac40'; s.agent.arme = 'dissuasif'; s.agent.armes = { dissuasif: { chargeur: 12, reserve: 99 } }; s.agent.precision = 0.45; s.agent.ia = { mode: 'combat', t: 0 }; }
        fixerMenace(Math.max(1, MENACE.niveau));
      }
      return s.t < 220 && !(s.regle && loin(s.femme, 520));
    }
  },

  /* Un contrôle qui dure trop longtemps. Deux agents, un gamin contre un mur. */
  controle: {
    debut() {
      const pt = trottoir(200, 320); if (!pt) return null;
      const gamin = personne({ x: pt.x, y: pt.y, faction: 'civil', type: 'jeune' });
      const a1 = personne({ x: pt.x + 14, y: pt.y + 4, faction: 'cac40', type: 'agent', look: LOOKS.agent, pv: 58, pvMax: 58 });
      const a2 = personne({ x: pt.x + 10, y: pt.y - 12, faction: 'cac40', type: 'agent', look: LOOKS.agent, pv: 58, pvMax: 58 });
      for (const a of [a1, a2]) { a.arme = 'dissuasif'; a.armes = { dissuasif: { chargeur: 12, reserve: 99 } }; a.precision = 0.45; a.ia = { mode: 'immobile', regarde: { x: gamin.x, y: gamin.y } }; }
      gamin.ia = { mode: 'immobile', regarde: { x: pt.x + (pt.mur ? pt.mur[0] * 20 : 0), y: pt.y + (pt.mur ? pt.mur[1] * 20 : -20) } };
      return { gamin, agents: [a1, a2], t: 0, tParle: 0, vise: 0, fini: false };
    },
    maj(s, dt) {
      const j = M.joueur;
      s.t += dt; s.tParle -= dt;
      const debout = s.agents.filter(vivant);
      if (!s.fini && s.tParle <= 0 && !loin(s.gamin, 200)) {
        s.tParle = 3.8;
        if (H() < 0.5) dire(debout[0], ['Papiers. Non, pas ceux-là. Les autres.', 'Tu fais quoi dehors à cette heure-ci ? T\'as un justificatif ?', 'Les mains sur le mur. Écarte les pieds.', 'On a eu un signalement. Ta tête correspond au signalement.', 'Ta cote dit 290. À 290, on reste chez soi après minuit.', 'Ouvre le sac. Doucement. C\'est quoi, ça ? Un livre ? Pourquoi t\'as un livre ?', 'Contrôle de routine. La routine, c\'est trois fois par semaine.']);
        else dire(s.gamin, ['J\'ai rien fait. J\'attendais le bus. Je sais, y a plus de bus.', 'C\'est la troisième fois cette semaine. Vous avez pas d\'autres têtes ?', 'Mon père a bossé quarante ans pour vos patrons. Il est mort avant la retraite.', 'Je rentre du taf. Je fais la plonge à Plumereau. Sentez mes mains.', 'Je bouge pas. Je bouge pas. Me touchez pas.', 'Ma mère m\'attend. Elle va encore croire que je suis mort.']);
      }
      // braquer une arme sur eux, ça ne se fait pas
      if (!s.fini && debout.length && !j.vehicule && j.vise && j.arme !== 'poing' && debout.some((a) => !loin(a, 110))) {
        s.vise += dt;
        if (s.vise > 0.2 && s.vise - dt <= 0.2) dire(debout[0], ['Lâche ça. Tout de suite.', 'Pose. Ton. Arme.', 'Tu veux finir sur le mur à côté de lui ?']);
        if (s.vise > 2.2) { s.fini = true; for (const a of debout) a.ia = { mode: 'combat', t: 0, reaction: 0.6 }; fixerMenace(Math.max(2, MENACE.niveau)); }
      } else s.vise = Math.max(0, s.vise - dt);
      // touchés, ils ripostent ; tombés, le gamin s'en va en te remerciant à sa façon
      if (!s.fini && debout.some((a) => a.pv < a.pvMax)) { s.fini = true; for (const a of debout) a.ia = { mode: 'combat', t: 0 }; }
      if (s.agents.every((a) => a.mort) && !s.merci && vivant(s.gamin)) {
        s.merci = true; s.fini = true;
        dire(s.gamin, ['Je te connais pas. Je t\'ai jamais vu. Merci.', 'T\'es malade. Merci quand même.', 'Ils vont revenir à dix. Mais merci.']);
        s.gamin.ia = { mode: 'fuit', t: 10, danger: { x: s.gamin.x, y: s.gamin.y + 1 } };
        ETAT.conscience.epargnes++;
      }
      if (!s.fini && s.t > 70) {
        s.fini = true;
        dire(s.gamin, ['Bonne soirée, hein.', 'À demain, alors.', 'C\'est ça. À jeudi.']);
        s.gamin.ia = { mode: 'flane', t: 3, dir: H() * 6.3, base: { x: s.gamin.x, y: s.gamin.y }, pause: 0 };
        for (const a of debout) partir(a);
      }
      return s.t < 160 && !(s.fini && loin(s.gamin, 520));
    }
  },

  /* Un accrochage au carrefour. Deux conducteurs qui s'engueulent sous la pluie. */
  accrochage: {
    debut() {
      const j = M.joueur.vehicule || M.joueur;
      const ok = aretes.filter((e) => !e.anneau && !e.b.bord && !e.a.bord && Math.hypot((e.a.x + e.b.x) / 2 - j.x, (e.a.y + e.b.y) / 2 - j.y) < 360 && Math.hypot((e.a.x + e.b.x) / 2 - j.x, (e.a.y + e.b.y) / 2 - j.y) > 200);
      if (!ok.length) return null;
      const e = ok[Math.floor(H() * ok.length)];
      const lx = e.b.x - e.a.x, ly = e.b.y - e.a.y, l = Math.hypot(lx, ly) || 1, ux = lx / l, uy = ly / l;
      // garées de travers sur le bas-côté : la circulation passe, en ralentissant pour regarder
      const bord = e.decal + 24 * Math.sign(e.decal || 1);
      const mx = e.a.x + lx * 0.5 - uy * bord, my = e.a.y + ly * 0.5 + ux * bord;
      const ang = Math.atan2(uy, ux);
      const v1 = ajouterVehicule(['pigeon', 'depot', 'notable'][Math.floor(H() * 3)], mx, my, ang + 0.25);
      const v2 = ajouterVehicule(['taxi', 'pigeon', 'taf'][Math.floor(H() * 3)], mx + ux * 24, my + uy * 24, ang - 0.4);
      for (const v of [v1, v2]) { v.pv = v.pvMax * 0.45; v.garde = true; v.evenement = true; v.cmd = { gaz: 0, dir: 0, frein: true }; v.allume = true; }
      const c1 = personne({ x: mx - uy * 18, y: my + ux * 18, faction: 'civil', type: 'passant' });
      const c2 = personne({ x: mx - uy * 18 + ux * 22, y: my + ux * 18 + uy * 22, faction: 'civil', type: H() < 0.5 ? 'costard' : 'passant' });
      c1.ia = { mode: 'immobile', regarde: { x: c2.x, y: c2.y } }; c2.ia = { mode: 'immobile', regarde: { x: c1.x, y: c1.y } };
      return { v: [v1, v2], c: [c1, c2], t: 0, tParle: 0, dispute: Math.floor(H() * DISPUTES.length), n: 0 };
    },
    maj(s, dt) {
      s.t += dt; s.tParle -= dt;
      if (s.tParle <= 0 && !loin(s.c[0], 220)) {
        s.tParle = 3.4;
        const l = DISPUTES[s.dispute] || DISPUTES[0], k = s.n++;
        dire(s.c[k % 2], [l[k % l.length]]);
      }
      return s.t < 110 && !(s.t > 25 && loin(s.c[0], 560));
    },
    fin(s) { for (const v of s.v) { v.garde = false; } }
  },

  /* Une veillée contre un mur : des bougies, une photo, trois personnes. Quelqu'un est mort parce que sa cote
     était trop basse pour la clinique, ou, si Mercure a beaucoup tiré, dans une fusillade, il y a une semaine. */
  veillee: {
    histoire: true,
    possible: () => fait('depanneuse'),
    debut() {
      const pt = trottoir(190, 300); if (!pt || !pt.mur) return null;
      const [mx, my] = pt.mur, ax = -my, ay = mx;
      const fusillade = ETAT.conscience.civils >= 3 && H() < 0.6;
      const [nom, elle] = [['Didier', 0], ['Nadia', 1], ['Patrice', 0], ['Samia', 1], ['Jean-Luc', 0], ['Karim', 0], ['Martine', 1], ['Sylvie', 1], ['Mamadou', 0]][Math.floor(H() * 9)];
      const age = 31 + Math.floor(H() * 30);
      const cx = pt.x + mx * 6, cy = pt.y + my * 6;
      const bougies = [];
      for (let i = -2; i <= 2; i++) bougies.push({ type: 'bougie', x: Math.round(cx + ax * i * 3 + (H() - 0.5) * 2), y: Math.round(cy + ay * i * 3 + (H() - 0.5) * 2) });
      const photo = { type: 'photo', x: Math.round(pt.x + mx * 9), y: Math.round(pt.y + my * 9) };
      props.push(...bougies, photo);
      M.bougies = bougies;
      const place = (d, l) => ({ x: pt.x - mx * d + ax * l, y: pt.y - my * d + ay * l });
      const soeur = personne({ ...place(11, 6), faction: 'civil', type: 'passant' });
      const vieux = personne({ ...place(13, -9), faction: 'civil', type: 'passant', vitesse: 30 });
      const jeune = personne({ ...place(18, 15), faction: 'civil', type: 'jeune' });
      for (const p of [soeur, vieux, jeune]) { p.look = { ...p.look, parapluie: null }; p.ia = { mode: 'immobile', regarde: { x: cx, y: cy } }; }
      const s = { soeur, vieux, jeune, bougies, photo, fusillade, nom, age, elle: !!elle, t: 0, tParle: 0, vu: false };
      soeur.parler = () => parlerVeillee(s); soeur.parlerTexte = 'parler à la sœur de ' + nom;
      return s;
    },
    maj(s, dt) {
      s.t += dt; s.tParle -= dt;
      if (!s.vu && !loin(s.soeur, 210)) {
        s.vu = true;
        notifier('Une veillée', 'Des bougies contre un mur, une photo, trois personnes. ' + s.nom + ', ' + s.age + ' ans. ' + (s.fusillade ? (s.elle ? 'Tuée' : 'Tué') + ' l\'autre nuit, dans une fusillade.' : 'La clinique ne l\'a pas ' + (s.elle ? 'prise' : 'pris') + '.'), { duree: 6500 });
      }
      if (s.vu && s.tParle <= 0 && !loin(s.soeur, 180)) {
        s.tParle = 5;
        const tour = Math.floor(s.t / 5) % 3;
        const il = s.elle ? 'Elle' : 'Il', ilm = s.elle ? 'elle' : 'il', lui = s.elle ? 'elle' : 'lui', e = s.elle ? 'e' : '';
        const L = s.fusillade ? {
          soeur: [il + ' rentrait du travail. Ils disent qu\'' + ilm + ' était au mauvais endroit. C\'était sa rue.', 'Un type en noir, une capuche. La police dit règlement de comptes. ' + il + ' réglait rien. ' + il + ' rentrait.', 'On a reçu un courrier. Sa cote a été soldée. Le courrier est arrivé avant le corps.'],
          vieux: ['On sait jamais qui tire, ici. On sait qui tombe.', 'Je prenais le café avec ' + lui + ' le dimanche. Je sais pas quoi faire du dimanche, maintenant.'],
          jeune: ['Si je le trouve, le type en noir...', 'Personne a cherché. Une enquête, ça coûte. Pour ' + lui + ', personne a voulu payer.']
        } : {
          soeur: [il + ' avait 412. La réanimation, c\'est à partir de 450. Trente-huit points. Trente-huit.', 'Refus de prise en charge, ils ont dit. Moi j\'appelle ça autrement. Tout bas.', il + ' réparait les vélos des gamins de l\'escalier, pour rien. Ça comptait pas.'],
          vieux: ['Moi je suis à 380. Je viens voir comment ça se passe. Pour savoir.', 'On avait fait une collecte dans l\'immeuble. Quatre cents euros. Il en fallait onze mille.'],
          jeune: ['Allumez une bougie, si vous voulez. Les bougies, c\'est pas encore noté.', 'La clinique a envoyé la facture de l\'ambulance. Celle qui l\'a ramené' + e + ' chez ' + lui + '.']
        };
        dire([s.soeur, s.vieux, s.jeune][tour], L[['soeur', 'vieux', 'jeune'][tour]]);
      }
      return s.t < 170 && !(s.vu && s.t > 40 && loin(s.soeur, 560));
    },
    fin(s) {
      for (const b of [...s.bougies, s.photo]) { const i = props.indexOf(b); if (i >= 0) props.splice(i, 1); }
      if (M.bougies === s.bougies) M.bougies = null;
    }
  },

  /* Chapitre IV : le Conseil a remplacé le Liquidateur par des drones. L'un d'eux recalcule la cote d'un livreur
     en pleine rue, devant tout le monde. On peut regarder, ou l'abattre (et la Conformité le saura). */
  recalcul: {
    histoire: true,
    possible: () => fait('liquidateur') && !fait('blackMonday') && !ETAT.fin,
    debut() {
      const pt = trottoir(200, 310); if (!pt) return null;
      const homme = personne({ x: pt.x, y: pt.y, faction: 'civil', type: 'livreur', look: lookCivil('livreur') });
      homme.look = { ...homme.look, parapluie: null };
      const temoins = [];
      for (let i = 0; i < 3; i++) { const a = i * 2.1 + H(); const t = personne({ x: pt.x + Math.cos(a) * (26 + i * 5), y: pt.y + Math.sin(a) * (26 + i * 5), faction: 'civil', type: 'passant' }); t.ia = { mode: 'immobile', regarde: { x: pt.x, y: pt.y } }; temoins.push(t); }
      const drone = ajouterPerso({ x: pt.x + 40, y: pt.y - 70, faction: 'cac40', type: 'drone', drone: true, pv: 30, pvMax: 30, arme: null, r: 6 });
      drone.evenement = true; drone.garde = true; drone.ia = { mode: 'drone' };
      drone.planer = { x: pt.x, y: pt.y - 4, regarde: homme };
      return { homme, temoins, drone, t: 0, vu: false, etape: 0, tEtape: 0, verdict: false, abattu: false, depart: 0 };
    },
    maj(s, dt) {
      s.t += dt;
      const d = s.drone;
      if (!s.vu && !loin(s.homme, 230)) { s.vu = true; s.tEtape = 1; notifier('Recalcul public', 'Un drone de la Conformité s\'est arrêté au-dessus d\'un livreur et le tient dans sa lumière. Il recalcule sa cote. En public. C\'est la nouvelle procédure.', { duree: 6500 }); }
      if (!s.vu) return s.t < 120;
      // abattu avant le verdict : le livreur s'enfuit, la rue applaudit, la Conformité note
      if (!s.abattu && !s.verdict && (d.mort || !M.persos.includes(d))) {
        s.abattu = true;
        dire(s.homme, ['Il est tombé, il est tombé !', 'Je vous connais pas. Je vous dois rien. Merci.', 'Mon vélo... Laisse le vélo. Laisse.']);
        s.homme.ia = { mode: 'fuit', t: 12, danger: { x: s.homme.x, y: s.homme.y + 1 } };
        for (const t of s.temoins) if (vivant(t)) dire(t, ['Encore !', 'Ils vont en envoyer dix.', 'J\'ai rien vu. J\'ai tout vu.', 'Putain. Putain, il l\'a fait.']);
        notifier('Drone abattu', 'Il tombe en grésillant sur le trottoir. Le livreur part en courant sans son vélo. Quelque part, un écran de la Conformité affiche ton visage.', { duree: 6500 });
        ETAT.conscience.epargnes++;
        if (ivankaPres()) relation('ivanka', 2);
        fixerMenace(Math.max(1, MENACE.niveau));
      }
      if (!s.abattu && !s.verdict) {
        s.tEtape -= dt;
        if (s.tEtape <= 0) {
          s.tEtape = 3.8;
          const SEQ = [
            [d, 'Recalcul de cote en cours. Veuillez rester immobile. Merci de votre coopération.'],
            [s.homme, 'J\'ai trois livraisons en retard, il pleut, laissez-moi passer, s\'il vous plaît.'],
            [d, 'Retards de livraison : quatorze. Note client moyenne : trois virgule un. Arrêts maladie : deux.'],
            [s.temoins[0], 'Filme pas. Ça baisse ta cote, de filmer.'],
            [d, 'Proximité avec des profils dépréciés : élevée. Mère. Frère. Code postal.'],
            [s.homme, 'Je bouge pas. Je bouge pas. Je bouge pas.'],
            [s.temoins[1], 'Il est gentil, lui. Il me monte mes packs d\'eau au quatrième.'],
            [d, 'Témoignages de moralité : non pris en compte.'],
            [d, 'Cote recalculée : 287. Seuil de la zone : 300.'],
            [d, 'Déclassement. Vos accès au réseau de transport et au parc locatif sont suspendus. Bonne nuit.']
          ];
          const [qui, l] = SEQ[s.etape] || [];
          if (qui && vivant(qui)) bulle(qui, l, 3.6);
          s.etape++;
          if (s.etape > SEQ.length) {
            s.verdict = true; s.depart = s.t;
            if (vivant(s.homme)) { s.homme.ia = { mode: 'immobile' }; dire(s.homme, ['Treize points. Il me manquait treize points.', 'Treize points. Je fais comment, demain, pour aller bosser ?']); }
            d.planer = { x: d.x + 160, y: d.y - 260 };
          }
        }
      }
      if (s.verdict && vivant(d) && s.t - s.depart > 7) { M.persos = M.persos.filter((x) => x !== d); }
      if (s.verdict && s.t - s.depart > 14 && !s.parti) { s.parti = true; if (vivant(s.homme)) partir(s.homme); for (const t of s.temoins) if (vivant(t)) partir(t); }
      return s.t < 150 && !(s.t > 30 && loin(s.homme, 560));
    },
    fin(s) { if (s.drone && !s.drone.mort) M.persos = M.persos.filter((x) => x !== s.drone); }
  },

  /* Chapitre IV : la répétition de la manif des parapluies. Une file silencieuse, des parapluies ouverts,
     une cote peinte sur chaque toile. Ivanka en tête, ou Baba Rada si Ivanka est avec Mercure. */
  parapluies: {
    histoire: true,
    possible: () => fait('trahison') && !ETAT.choix.mortivanka && !ETAT.choix.ivankaPartie && !ETAT.fin,
    debut() {
      const pt = trottoir(230, 330); if (!pt || !pt.mur) return null;
      const [mx, my] = pt.mur;
      // le sens de la marche : le plus long bout de trottoir droit
      const longueur = (ax, ay) => { let n = 0; while (n < 24) { const t = tuile(Math.floor(pt.x / TS) + ax * (n + 1), Math.floor(pt.y / TS) + ay * (n + 1)); if (t !== T.TROTTOIR && t !== T.PAVES) break; n++; } return n; };
      const dirs = [[-my, mx], [my, -mx]].map(([ax, ay]) => ({ ax, ay, n: longueur(ax, ay) })).sort((a, b) => b.n - a.n);
      const { ax, ay, n } = dirs[0];
      if (n < 9) return null;
      const dest = { x: pt.x + ax * n * TS, y: pt.y + ay * n * TS };
      const avecIvanka = !M.persos.some((p) => p.type === 'ivanka' && !p.mort);
      const tete = avecIvanka
        ? personne({ x: pt.x, y: pt.y, faction: 'civil', type: 'ivanka', look: { ...LOOKS.ivanka, parapluie: '#d6d2c8' }, nom: 'Ivanka', pv: 180, pvMax: 180, vitesse: 26 })
        : personne({ x: pt.x, y: pt.y, faction: 'civil', type: 'passant', look: { ...lookCivil('passant'), corps: '#3a3c40', bras: '#3a3c40', cheveux: '#d6d2c8', coupe: 'chignon', manteau: 1, couleurManteau: '#2b2d31', parapluie: '#d6d2c8', taille: 0.88 }, nom: 'Baba Rada', vitesse: 22 });
      if (avecIvanka) M.ivankaScene = tete;
      tete.ia = { mode: 'aller', cible: dest, vitesse: 18 };
      const file = [];
      for (let i = 1; i <= 9; i++) {
        const decal = (i % 2 ? 1 : -1) * 4;
        const x = pt.x - ax * i * 11 - mx * decal, y = pt.y - ay * i * 11 - my * decal;
        const p = personne({ x, y, faction: 'civil', type: 'passant' });
        p.look = { ...p.look, parapluie: '#d6d2c8' };
        p.ia = { mode: 'aller', cible: { x: dest.x - ax * i * 11 - mx * decal, y: dest.y - ay * i * 11 - my * decal }, vitesse: 18 };
        file.push(p);
      }
      const s = { tete, file, dest, avecIvanka, ax, ay, t: 0, vu: false, tParle: 6, agents: [], arrive: false };
      tete.parler = () => parlerParapluies(s); tete.parlerTexte = avecIvanka ? 'parler à Ivanka' : 'parler à Baba Rada';
      return s;
    },
    maj(s, dt) {
      s.t += dt; s.tParle -= dt;
      if (!s.vu && !loin(s.tete, 230)) { s.vu = true; s.tVu = s.t; notifier('Les parapluies', 'Une file de parapluies ouverts avance sur le trottoir, sans un mot. Sur chaque toile, un nombre peint en blanc : la cote de celui qui la tient.', { duree: 7000 }); }
      if (s.vu && s.tParle <= 0 && !loin(s.tete, 200) && !s.arrive) {
        s.tParle = 7;
        if (s.avecIvanka) dire(s.tete, ['On parle pas. On marche. Marcher, c\'est pas encore noté.', 'C\'est une répétition. Le jour où il fera sec, on sera trois cents.', 'Regarde-les. Personne a la même cote. Tout le monde a le même parapluie.', 'La dame derrière moi, c\'est celle de la Clio. Elle a voulu venir. Elle a peint son 260 en gros.']);
        else dire(s.tete, ['Ivanka dit qu\'il faut pas parler. Moi je parle. J\'ai quatre-vingt-trois ans, j\'ai le droit.', 'À Plovdiv, on manifestait avec des casseroles. Après, ça servait pour la soupe.', 'Prends soin de ma petite-fille, ou je viens te voir avec mon parapluie. Il est bulgare.']);
      }
      // deux agents viennent disperser ; la file ne s'arrête pas
      if (s.vu && !s.agents.length && s.t - s.tVu > 8 && !s.arrive) {
        for (let k = 0; k < 2; k++) {
          const a = personne({ x: s.dest.x + s.ax * 40 + (k ? 8 : -8), y: s.dest.y + s.ay * 40, faction: 'cac40', type: 'agent', look: LOOKS.agent, pv: 58, pvMax: 58 });
          a.arme = 'dissuasif'; a.armes = { dissuasif: { chargeur: 12, reserve: 99 } }; a.precision = 0.45;
          a.ia = { mode: 'aller', cible: { x: s.tete.x + s.ax * 20 + (k ? 10 : -10), y: s.tete.y + s.ay * 20 }, vitesse: 40, ensuite: { mode: 'immobile', regarde: { x: s.tete.x, y: s.tete.y } } };
          s.agents.push(a);
        }
        dire(s.agents[0], ['Rassemblement non déclaré. Dispersez-vous.', 'Les parapluies fermés, s\'il vous plaît. C\'est un arrêté de la préfecture.', 'Ce rassemblement n\'a pas fait l\'objet d\'une demande. Rentrez chez vous.']);
        s.tReponse = s.t + 3;
      }
      if (s.tReponse && s.t > s.tReponse) { s.tReponse = 0; dire(s.tete, s.avecIvanka ? ['On se disperse pas. On avance. Vous avez qu\'à reculer.', 'On marche sur le trottoir. Le trottoir, c\'est autorisé, je me suis renseignée.'] : ['Fermer mon parapluie ? Il pleut, jeune homme. Même vous, vous êtes mouillé.']); }
      // un agent touché : les deux sortent leur arme
      if (s.agents.some((a) => vivant(a) && a.pv < a.pvMax && a.ia.mode !== 'combat')) { for (const a of s.agents) if (vivant(a)) a.ia = { mode: 'combat', t: 0 }; fixerMenace(Math.max(2, MENACE.niveau)); }
      // arrivés au bout : on ferme les parapluies, on rentre
      if (!s.arrive && vivant(s.tete) && Math.hypot(s.tete.x - s.dest.x, s.tete.y - s.dest.y) < 12) {
        s.arrive = true; s.tFin = s.t;
        dire(s.tete, s.avecIvanka ? ['Répétition terminée. Le jour où il fera sec, on recommence. Pour de vrai.'] : ['Voilà. Maintenant je rentre, j\'ai des tomates qui m\'attendent.']);
      }
      if (s.arrive && s.t - s.tFin > 5 && !s.disperse) {
        s.disperse = true;
        for (const p of [s.tete, ...s.file]) if (vivant(p)) { p.look = { ...p.look, parapluie: null }; partir(p); }
        for (const a of s.agents) if (vivant(a) && a.ia.mode !== 'combat') partir(a);
      }
      return s.t < 200 && !(s.disperse && loin(s.tete, 400)) && !(s.t > 40 && !s.vu);
    },
    fin(s) { if (M.ivankaScene === s.tete) M.ivankaScene = null; if (s.avecIvanka && vivant(s.tete)) M.persos = M.persos.filter((p) => p !== s.tete); }
  }
};

function parlerVeillee(s) {
  if (!parler) return;
  const options = [];
  const il = s.elle ? 'Elle' : 'Il', le = s.elle ? 'la' : 'le';
  if (ETAT.argent >= 50 && !s.donne) options.push({ t: 'Laisser 50 € pour l\'enterrement.', effet: () => { s.donne = true; payer(50); ETAT.conscience.aumones++; if (ivankaPres()) relation('ivanka', 2); }, suite: [['?', s.nom + ', ' + s.age + ' ans.'], ['Sa sœur', 'Cinquante euros, pour quelqu\'un que vous connaissiez pas. ' + il + ' aurait aimé vous rencontrer. ' + il + ' aimait les gens bizarres.']] });
  if (!s.bougie) options.push({ t: 'Allumer une bougie.', effet: () => { s.bougie = true; const b = { type: 'bougie', x: s.bougies[0].x + 2, y: s.bougies[0].y + 2 }; s.bougies.push(b); props.push(b); }, suite: [['?', 'Tu allumes une bougie. Elle tremble, puis elle tient. Tu restes une minute sans rien dire, comme les autres.']] });
  if (s.fusillade && !s.demande) options.push({ t: 'Demander à quoi il ressemblait, le type en noir.', effet: () => { s.demande = true; }, suite: [['Sa sœur', 'Grand. Une capuche. Les mains dans les poches, après. C\'est ce que dit la voisine. Il a même pas couru. Il a marché.'], ['?', 'Tu remontes ta capuche. Puis tu la baisses. Puis tu ne sais plus quoi faire de tes mains.']] });
  options.push({ t: 'Rien.', suite: [['Sa sœur', 'Merci d\'être passé. Les gens passent plus. Ils changent de trottoir, comme si c\'était contagieux.']] });
  parler([{ qui: 'Sa sœur', question: s.fusillade ? 'Vous ' + le + ' connaissiez ? Non. Personne ' + le + ' connaissait. ' + il + ' était juste là quand ça a tiré.' : 'Vous ' + le + ' connaissiez ? ' + il + ' connaissait tout l\'immeuble. Ça compte pas non plus, ça.', options }], { sansBandes: true });
}
function parlerParapluies(s) {
  if (!parler) return;
  const qui = s.avecIvanka ? 'ivanka' : 'Baba Rada';
  const options = [];
  if (!ETAT.choix.parapluie) options.push({ t: 'Prendre un parapluie et marcher avec eux.', effet: () => { choix('parapluie', true); relation('ivanka', s.avecIvanka ? 5 : 3); }, suite: [[qui, s.avecIvanka ? 'Tiens. Le tien. J\'ai peint un zéro dessus. C\'est le seul chiffre qu\'ils peuvent pas faire baisser.' : 'Tiens, mon garçon. Ivanka a peint un zéro dessus, pour toi. Elle dit que tu comprendras. Moi j\'ai rien compris, mais il est joli.']] });
  options.push({ t: 'Marcher à côté, sans parapluie.', effet: () => relation('ivanka', 2), suite: [[qui, 'Comme tu veux. À côté, c\'est déjà un peu dedans.']] });
  options.push({ t: 'Les regarder passer.', suite: [[qui, 'Regarde bien. Un jour, tu raconteras.']] });
  parler([{ qui, question: s.avecIvanka ? 'Tu viens ? On a un parapluie de trop. On en a toujours un de trop, pour ceux qui arrivent en retard.' : 'Ivanka est occupée, ce soir. Alors c\'est moi qui marche devant. Tu viens, mon garçon ?', options }], { sansBandes: true });
}
function rendre(s) {
  if (s.rendu) return;
  s.rendu = true;
  s.victime.parler = null;
  dire(s.victime, ['Vous... merci. Plus personne rend rien, ici.', 'Mon loyer. Vous m\'avez rendu mon loyer. Je sais pas quoi dire.', 'Je vous donnerais bien quelque chose. Mais vous venez de me le rendre.', 'Vous êtes de la police ? Non ? Ah. Alors merci.']);
  notifier('Rendu', 'Elle a recompté. Tout y était. Elle a eu l\'air surprise, surtout de ça.', { duree: 5000 });
  ETAT.conscience.aumones++;
  if (M.persos.some((p) => p.compagnon && p.type === 'ivanka' && !p.mort)) relation('ivanka', 3);
  s.victime.ia = { mode: 'flane', t: 4, dir: H() * 6.3, base: { x: s.victime.x, y: s.victime.y }, pause: 0 };
}
function payerDette(s) {
  if (s.regle) return;
  if (ETAT.argent < s.dette) { notifier('Pas assez', 'Il te manque ' + (s.dette - ETAT.argent) + ' €. L\'huissier attend. Il est payé à l\'heure.', { duree: 4000 }); return; }
  payer(s.dette);
  s.regle = true;
  s.huissier.parler = null;
  dire(s.huissier, ['C\'est... irrégulier. Mais c\'est payé. Le dossier est clos. Pour ce mois-ci.', 'Je vous fais un reçu. Je fais toujours un reçu. Même pour ça.']);
  dire(s.femme, ['Pourquoi vous faites ça ? Personne fait ça.', 'Je vous rembourserai. Je sais pas quand. Je sais pas comment.', 'Je vous connais pas. Pourquoi ? Non. Dites rien. Merci.']);
  notifier('Arriéré réglé', s.dette + ' € pour un mois de plus sous un toit. Dans les tableaux du Conseil, ça s\'appelle une mauvaise allocation de capital.', { duree: 6000 });
  ETAT.conscience.aumones++;
  if (M.persos.some((p) => p.compagnon && p.type === 'ivanka' && !p.mort)) relation('ivanka', 4);
  for (const p of [s.huissier, s.agent]) if (vivant(p)) partir(p);
  s.femme.ia = { mode: 'immobile' };
}

function nettoyer(s) {
  for (const k of Object.keys(s)) {
    const x = s[k];
    const liste = Array.isArray(x) ? x : [x];
    for (const p of liste) if (p && typeof p === 'object' && p.evenement) { p.garde = false; p.evenement = false; if (p.parler) p.parler = null; }
  }
  M.objets = M.objets.filter((o) => !o.evenement || o.pris);
}

export function majEvenements(dt, enMission) {
  const j = M.joueur;
  if (!j || j.mort) return;
  // sur la carte : là où la scène se joue, tant qu'elle se joue
  M.evenementCarte = null;
  if (actif && actif.s) { const p = Object.values(actif.s).flat().find((x) => x && typeof x === 'object' && Number.isFinite(x.x) && x.evenement && !x.mort); if (p) M.evenementCarte = { x: p.x, y: p.y, nom: NOMS_SCENES[actif.nom] || 'Il se passe quelque chose' }; }
  if (actif && enMission) { annulerEvenement(); return; }
  if (actif) {
    let continuer = true;
    try { continuer = actif.def.maj(actif.s, dt); } catch (e) { console.warn('BOBI : scène de rue interrompue', e); continuer = false; }
    if (!continuer) { if (actif.def.fin) actif.def.fin(actif.s); nettoyer(actif.s); dejaVu.push(actif.nom); if (dejaVu.length > 2) dejaVu.shift(); actif = null; attente = 50 + H() * 50; }
    return;
  }
  // pas pendant une mission ni une poursuite : la rue a la décence d'attendre
  if (enMission || MENACE.niveau > 0 || M.dedans) return;
  attente -= dt;
  if (attente > 0) return;
  const noms = Object.keys(SCENES).filter((n) => !dejaVu.includes(n) && (!SCENES[n].possible || SCENES[n].possible()));
  // les scènes liées à l'histoire passent devant, tant qu'on ne les a pas encore vues
  const vues = ETAT.scenesVues || (ETAT.scenesVues = []);
  const neuves = noms.filter((n) => SCENES[n].histoire && !vues.includes(n));
  const tirage = neuves.length && H() < 0.75 ? neuves : noms;
  const nom = tirage[Math.floor(H() * tirage.length)];
  if (!nom) { attente = 20; return; }
  const s = SCENES[nom].debut();
  if (!s) { attente = 6; return; }
  actif = { nom, def: SCENES[nom], s };
  if (!vues.includes(nom)) vues.push(nom);
}
export function annulerEvenement() { if (actif) { if (actif.def.fin) { try { actif.def.fin(actif.s); } catch (e) { console.warn('BOBI : fin de scène', e); } } nettoyer(actif.s); actif = null; attente = 40; } }
// pour les essais (?essai) : déclencher une scène précise et regarder où elle en est
export function forcerScene(nom) { if (actif) annulerEvenement(); const s = SCENES[nom] && SCENES[nom].debut(); if (s) { actif = { nom, def: SCENES[nom], s }; (ETAT.scenesVues ||= []).includes(nom) || ETAT.scenesVues.push(nom); } return !!s; }
export function sceneActive() { return actif && { nom: actif.nom, s: actif.s }; }
