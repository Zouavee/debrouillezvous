/* La rue, quand on ne fait rien : des scènes qui arrivent sans toi, et qui continuent sans toi
   si tu passes ton chemin. Un vol à l'arraché, une expulsion, un contrôle qui dérape, un accrochage.
   Chacune peut être ignorée ; aucune ne se rejoue à l'identique ; toutes laissent une trace. */
import { M, bus, ajouterPerso, ajouterVehicule, bulle, sortir } from './monde.js';
import { TS, T, tuile, aretes } from './carte.js';
import { lookCivil, LOOKS } from './persos.js';
import { ETAT, payer, gagner, relation } from './etat.js';
import { notifier } from './hud.js';
import { MENACE, fixerMenace } from './menace.js';
import { H } from './util.js';

let actif = null;
const NOMS_SCENES = { arrache: 'Un vol à l\'arraché', expulsion: 'Une expulsion', controle: 'Un contrôle qui dérape', accrochage: 'Un accrochage' };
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
        dire(s.victime, ['Mon sac ! Il a mon sac !', 'Au voleur ! Il a toute ma paye dedans !', 'Arrêtez-le ! C\'est l\'argent du loyer !']);
        notifier('Vol à l\'arraché', 'Un gamin part en courant avec un sac. Personne ne bouge. Personne ne bouge jamais.', { duree: 4500 });
      }
      // le voleur touché lâche le sac ; mort, il le lâche aussi, mais ça se paiera
      if (s.parti && !s.sac && s.voleur && (s.voleur.mort || s.voleur.pv < s.voleur.pvMax)) {
        s.sac = { type: 'objet', x: s.voleur.x + 5, y: s.voleur.y + 3, nom: 'Sac', evenement: true };
        M.objets.push(s.sac);
        if (!s.voleur.mort) { dire(s.voleur, ['Prends-le ! Prends-le, putain !', 'C\'est bon, c\'est bon, je lâche !', 'Fallait bien que je mange, moi aussi !']); s.voleur.ia = { mode: 'fuit', t: 12, danger: { x: j.x, y: j.y } }; }
      }
      if (s.sac && s.sac.pris && !s.aSac) {
        s.aSac = true;
        notifier('Un sac', 'Une ordonnance, des clés, 64 €. Ramène-le à sa propriétaire (E), ou oublie qu\'elle existe.', { duree: 6000 });
        if (vivant(s.victime)) { s.victime.parler = () => rendre(s); s.victime.parlerTexte = 'rendre le sac'; s.victime.ia = { mode: 'immobile' }; }
      }
      if (s.aSac && !s.rendu && (loin(s.victime, 520) || !vivant(s.victime))) {
        s.rendu = true; gagner(64);
        notifier('64 € de plus', 'Tu gardes le sac. Quelque part, une dame ne paiera pas son loyer. Ce n\'est pas ton problème. C\'est justement ça, le problème.', { duree: 6500 });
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
        const tour = Math.floor(s.t / 4.2) % 3;
        if (tour === 0) dire(s.huissier, ['Madame, je ne fais qu\'appliquer une décision. Je n\'ai pas d\'avis. On me paie pour ne pas en avoir.', 'Trois mois d\'impayés. Le propriétaire est une SCI. La SCI est triste.', 'Vos affaires seront consignées. Le garde-meuble est payant, évidemment.']);
        else if (tour === 1) dire(s.femme, ['J\'ai deux enfants à l\'école à huit heures. Je les réveille où ?', 'J\'ai payé dix ans. Dix ans. Trois mois de retard et je suis une ligne à supprimer.', 'Il pleut. Vous pourriez au moins attendre qu\'il pleuve plus.']);
        else dire(s.agent, ['Circulez. Il n\'y a rien à voir. Il n\'y a jamais rien à voir.', 'Madame, ne compliquez pas les choses.', 'Moi aussi j\'ai un loyer, alors bon.']);
      }
      if (!s.regle && s.t > 150) {
        // personne n'a payé : le huissier s'en va, la femme reste sur le trottoir
        s.regle = true; s.femme.allonge = true; s.femme.type = 'clodo'; s.femme.ia = { mode: 'allonge', t: 9999 };
        for (const p of [s.huissier, s.agent]) if (vivant(p)) { p.parler = null; partir(p); }
      }
      if (vivant(s.huissier) && s.huissier.pv < s.huissier.pvMax && !s.regle) {
        s.regle = true; s.huissier.parler = null;
        dire(s.huissier, ['Vous venez d\'agresser un officier ministériel. C\'est noté. Tout est toujours noté.']);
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
        if (H() < 0.5) dire(debout[0], ['Papiers. Non, pas ceux-là. Les autres.', 'Tu fais quoi dehors à cette heure-ci ? Tu existes ? Prouve-le.', 'Les mains sur le mur. Le mur, il est innocent, lui.', 'On a eu un signalement. Un signalement de toi, en fait. De ta tête.']);
        else dire(s.gamin, ['J\'ai rien fait. J\'attendais le bus.', 'C\'est la troisième fois cette semaine. Vous m\'aimez bien ou quoi ?', 'Mon père il a bossé quarante ans pour vos patrons. Il est mort avant la retraite. Contrôlez-le, lui.']);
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
        dire(s.gamin, ['Bonne soirée, hein.', 'À demain, alors.']);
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
      return { v: [v1, v2], c: [c1, c2], t: 0, tParle: 0 };
    },
    maj(s, dt) {
      s.t += dt; s.tParle -= dt;
      if (s.tParle <= 0 && !loin(s.c[0], 220)) {
        s.tParle = 3.4;
        const qui = s.c[Math.floor(s.t / 3.4) % 2];
        dire(qui, ['T\'as vu le feu ? Il était orange. Orange, c\'est pas rouge !', 'Ma voiture a trois mois ! Elle est même pas à moi, elle est à la banque !', 'On fait un constat. Tu sais remplir un constat ? Moi non plus.', 'Je suis en retard pour un entretien d\'embauche. Le quatrième ce mois-ci.', 'Mon assurance va me résilier. Mon assurance, c\'est la seule qui m\'écrivait encore.', 'Ça va, c\'est de la tôle. Moi j\'ai plus de dents, regarde.']);
      }
      return s.t < 110 && !(s.t > 25 && loin(s.c[0], 560));
    },
    fin(s) { for (const v of s.v) { v.garde = false; } }
  }
};

function rendre(s) {
  if (s.rendu) return;
  s.rendu = true;
  s.victime.parler = null;
  dire(s.victime, ['Vous... merci. Il n\'y a plus personne qui rend quoi que ce soit, ici.', 'Mon loyer. Vous m\'avez rendu mon loyer. Je sais pas quoi dire.', 'Je vous donnerais bien quelque chose. Mais vous venez de me le rendre.']);
  notifier('Rendu', 'Elle a recompté. Tout y était. Elle a eu l\'air surprise, surtout de ça.', { duree: 5000 });
  ETAT.conscience.aumones++;
  if (M.persos.some((p) => p.compagnon && p.type === 'ivanka' && !p.mort)) relation('ivanka', 3);
  s.victime.ia = { mode: 'flane', t: 4, dir: H() * 6.3, base: { x: s.victime.x, y: s.victime.y }, pause: 0 };
}
function payerDette(s) {
  if (s.regle) return;
  if (ETAT.argent < s.dette) { notifier('Pas assez', 'Il te manque ' + (s.dette - ETAT.argent) + ' €. Le huissier attend. Il est payé à l\'heure.', { duree: 4000 }); return; }
  payer(s.dette);
  s.regle = true;
  s.huissier.parler = null;
  dire(s.huissier, ['C\'est... irrégulier. Mais c\'est payé. Le dossier est clos. Pour ce mois-ci.']);
  dire(s.femme, ['Pourquoi vous faites ça ? Personne fait ça.', 'Je vous rembourserai. Je sais pas quand. Je sais pas comment.']);
  notifier('Arriéré réglé', s.dette + ' € pour une nuit de plus sous un toit. Le marché appelle ça une mauvaise allocation de capital.', { duree: 6000 });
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
  const noms = Object.keys(SCENES).filter((n) => !dejaVu.includes(n));
  const nom = noms[Math.floor(H() * noms.length)];
  const s = SCENES[nom].debut();
  if (!s) { attente = 6; return; }
  actif = { nom, def: SCENES[nom], s };
}
export function annulerEvenement() { if (actif) { nettoyer(actif.s); actif = null; attente = 40; } }
// pour les essais (?essai) : déclencher une scène précise et regarder où elle en est
export function forcerScene(nom) { if (actif) annulerEvenement(); const s = SCENES[nom] && SCENES[nom].debut(); if (s) actif = { nom, def: SCENES[nom], s }; return !!s; }
export function sceneActive() { return actif && { nom: actif.nom, s: actif.s }; }
