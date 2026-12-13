/* La campagne de BOBI. Ce fichier suit la bible (bobi/BIBLE.md) : si l'un change, l'autre change.
   Les choix s'écrivent dans ETAT.choix ; les missions suivantes, les conversations et l'épilogue les relisent.
   Les conséquences passent par des actes que le joueur se rappelle avoir faits, jamais par des compteurs cachés. */
import { M, bus, lieux, sortir, entrer, tuer } from './monde.js';
import { ETAT, relation, gagner, payer, choix } from './etat.js';
import { creer, vehicule, R, fin, position, dire as parler, differer, pointLibre, parlerArchiQg } from './histoire.js';
import { fixerMenace, MENACE } from './menace.js';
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
export const bastienVivant = () => !C().mortarchitecte;
export const ivankaLa = () => !C().mortivanka && !C().ivankaPartie;
const lechSpare = () => C().liquidateur === 'epargne' || C().liquidateur === 'dialyse';
const sachaLa = () => C().sacha === 'epargne';
const aveu = () => C().aveuBastien === 'dit' || C().aveuIvanka === 'dit';
// la deuxième personne que le Conseil vient chercher la nuit des enlèvements : celle que Mercure a rendue visible
const deuxiemeCible = () => (C().odile === 'rachetee' ? 'odile' : ivankaLa() ? 'ivanka' : null);
// qui peut tenir l'émetteur de DBV Radio la dernière nuit
const peutDiffuser = () => bastienVivant() || C().odile === 'cachee' || C().odileSauveeParSacha || ivankaLa();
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
        ['?', "Gare de Tours, 23 h 15. Le dernier TER arrive avec trois heures de retard. Dans la poche de Mercure, une lettre écrite à la main : « Ils viennent le 15. Ne viens pas. »"],
        ['architecte', "T'es descendu ?"],
        ['mercure', "Il pleut."],
        ['architecte', "Il pleut toutes les nuits qui comptent. Tu t'y referas. Garage 15, impasse de l'Article-15. Tu te souviens du chemin ?"],
        ['mercure', "J'ai pas de voiture."],
        ['architecte', "T'as jamais eu de voiture. Ça t'a jamais empêché de conduire."]
      ]),
      { type: 'voiture', texte: 'Vole une voiture : approche-toi d\'une portière et appuie sur F.' },
      { type: 'aller', cible: 'qgPorte', texte: 'Va au Garage 15, impasse de l\'Article-15. Le chemin est sur la mini-carte.', vehicule: true, rayon: 34 },
      code(() => { const a = creer({ qui: 'architecte', ou: 'qg', dx: -10, ia: { mode: 'immobile' } }); a.ang = Math.PI / 2; R.mission.archi = a; }),
      { type: 'aller', cible: 'qg', texte: 'Entre dans le garage, à pied.', aPied: true, rayon: 30 },
      dialogue([
        ['?', "Le Garage 15. Une bâche, un établi couvert de radios ouvertes, un canapé crevé. Au mur, une affiche jaunie : « LE REGISTRE. On se prête entre nous. » Quelqu'un a gratté le mot « nous »."],
        ['architecte', "T'as maigri."],
        ['mercure', "T'as vieilli."],
        ['architecte', "C'est le même mouvement, vu de deux côtés."],
        ['?', "Il rallume une cigarette déjà entamée. Il ne la finira pas."],
        ['architecte', "Ta mère m'a montré la lettre. Elle t'a écrit de ne pas venir. Donc t'es venu."],
        ['mercure', "Je suis venu pour la musique."],
        ['architecte', "..."],
        ['mercure', "Combien ?"],
        ['architecte', "Douze mille. C'est le tarif du rachat de cote, pour quelqu'un à 212. Bureau de réhabilitation, rue Nationale. Ils ont même un ticket d'attente."],
        ['mercure', "Et ils viennent le 15."],
        ['architecte', "Le matin du 15. Un huissier, deux agents, un serrurier. Ils sont toujours à l'heure. C'est ce qu'il y a de pire chez eux."],
        ['mercure', "Douze mille."],
        ['architecte', "Je connais quelqu'un qui paie pour des choses. Tu n'aimeras pas les choses. Le Glock est sur l'établi. Ta Comète est au fond, elle démarre une fois sur deux. Comme toi."],
        ['mercure', "Et toi, tu fais quoi, ici ?"],
        ['architecte', "Je répare des radios."],
        ['?', "Sur l'établi, il y a quinze radios ouvertes. Aucune ne marche."]
      ]),
      code(() => { const a = R.mission.archi; if (a) { a.parler = () => parlerArchiQg(); a.parlerTexte = 'parler à l\'Architecte'; a.garde = true; a.mission = false; a.invulnerable = true; a.compagnon = false; R.archiQg = a; R.mission.entites = R.mission.entites.filter((x) => x !== a); } })
    ],
    recompense: { argent: 300, arme: 'dissuasif' }, apres: () => { import('./histoire.js').then((h) => h.garageVoiture()); },
    morale: 'Tu es revenu dans la ville que tu as quittée sans prévenir. Elle non plus ne t\'a pas prévenu.'
  },
  {
    id: 'odile', meteo: 'bruine', titre: 'Troisième étage, sans ascenseur', chapitreNom: CH1, donneur: 'architecte', lieu: 'qg', lettre: 'A', requis: ['arrivee'], resume: 'ta mère, cité Rabelais',
    etapes: [
      { type: 'aller', cible: 'cite', texte: 'Cité Rabelais, tour 4. Ta mère.', rayon: 90 },
      code(() => {
        const o = pl({ lieu: 'cite', dx: -26, dy: 8 });
        R.mission.odile = creer({ qui: 'civil', type: 'odile', nom: 'Odile', look: LOOK_ODILE, x: o.x, y: o.y, ia: { mode: 'immobile' } });
        const s = pl({ lieu: 'cite', dx: 14, dy: -4 });
        R.mission.sacha = creer({ qui: 'sacha', x: s.x, y: s.y, faction: 'civil', arme: null, ia: { mode: 'immobile' } });
        M.marqueurs = [{ x: o.x, y: o.y }];
      }),
      { type: 'aller', cible: { lieu: 'cite', dx: -26, dy: 8 }, texte: 'Monte voir ta mère. À pied.', aPied: true, rayon: 30 },
      dialogue([
        ['?', "Tour 4. L'ascenseur porte un papier : « En panne depuis 2019. Merci de votre compréhension. » Troisième étage. Il n'y a plus d'électricité : des bougies sur la machine à coudre."],
        ['odile', "T'as mangé ?"],
        ['mercure', "Maman."],
        ['odile', "Je te demande si t'as mangé, Mercure. Le reste, je sais."],
        ['?', "Elle l'appelle Mercure comme on dit monsieur. Depuis qu'il a choisi ce nom, à quinze ans, pour la faire enrager, elle ne l'a jamais appelé autrement."],
        ['odile', "Ils ont coupé jeudi. Le frigo, je m'en fiche, il y avait rien dedans. C'est la radio qui me manque. Bastien passe la réparer. Il la répare jamais, mais il passe."],
        ['mercure', "La lettre. Le 15."],
        ['odile', "Ils ont envoyé un plan pour savoir où mettre les meubles sur le trottoir. Ils sont organisés, au moins."],
        ['odile', "Tiens. Le papier de la banque. Je comprends pas un mot, sauf le dernier."],
        ['?', "« Garantie de cote 36 mois : échue. » Mercure lit la ligne deux fois. Il plie le papier en quatre et ne dit rien."],
        ['odile', "Trente-six mois. Trois ans. Tu te rends compte, ils comptent même ça."],
        ['odile', "La petite Hélène, tu te souviens ? Elle venait me réparer la radio, avant Bastien. Elle est morte, tu sais. Enfin, c'est ce qu'ils ont écrit."],
        ['?', "On frappe sur le palier, en face. Une voix qu'il connaît : « Daronne, c'est moi, j'ai les courses. »"],
        ['sacha', "Mercure ? Non. Mercure ! Le revenant. T'es tout maigre, frère."],
        ['mercure', "Sacha. T'as une voiture neuve, en bas."],
        ['sacha', "VTC. Je conduis des costards, ils téléphonent, ils me voient pas. C'est reposant d'être invisible."],
        ['sacha', "Tu te souviens du toboggan ? Tu disais qu'un jour on le revendrait à la mairie."],
        ['mercure', "On l'a revendu à la mairie."],
        ['sacha', "...Ouais. Bon. Vous préparez un truc, avec Bastien ? Si je peux aider. Je connais tous les parkings de la Cote, maintenant."],
        ['odile', "Sacha, rentre, ta mère attend ses courses. Et toi, Mercure, mange quelque chose."],
        { qui: 'mercure', question: 'Avant de partir, il te reste deux cents euros dans la poche.', cle: 'odile200', options: [
          { t: 'Les laisser sous le pot de fleurs.', v: true, effet: () => payer(200), suite: [['?', "Il les glisse sous le pot. Elle fait semblant de ne pas voir. Il fait semblant de ne pas voir qu'elle fait semblant."]] },
          { t: 'Les garder. Elle ne les prendrait pas.', v: false, suite: [['odile', "Tu fais bien. Je les aurais pas pris. Je les aurais rangés pour toi."]] }
        ] }
      ])
    ],
    recompense: { argent: 0 },
    morale: 'Elle n\'a jamais demandé d\'où venait l\'argent, il y a trois ans. C\'est sa façon d\'aimer. C\'est aussi la tienne de te taire.'
  },
  {
    id: 'dividende', meteo: 'averse', titre: 'Le dernier dividende', chapitreNom: CH1, donneur: 'architecte', lieu: 'qg', lettre: 'A', requis: ['odile'], resume: 'la liste du 15, aux Halles', aPied: true,
    etapes: [
      dialogue([
        ['architecte', "Il existe une liste. Celle du 15 : tous ceux que le Marché passe sous la ligne le même matin. Un comptable de la Cote en a sorti une copie. Il l'a cachée aux Halles, sous l'étal du poissonnier."],
        ['mercure', "Et le comptable ?"],
        ['architecte', "Repêché à 21 h, quai Paul-Bert. Le Marché l'avait noté à 980 le matin même. Il est mort avec une excellente cote."],
        ['architecte', "La liste vaut quelque chose pour des gens que je connais. Et pour toi, je pense."]
      ]),
      { type: 'minuteur', duree: 210, echec: 'La Cote a récupéré la liste. Le comptable est mort pour rien. Comme d\'habitude.' },
      { type: 'aller', cible: 'halles', texte: 'Les Halles. Vite.', rayon: 70 },
      code(() => {
        M.alerteMission = false;
        // deux costards qui fument devant l'étal ; ils ne savent pas encore que tu es là
        for (const [dx, dy] of [[-26, -4], [44, 14]]) creer({ qui: 'garde', ou: 'halles', dx, dy, precision: 0.45, ia: { mode: 'immobile', sentinelle: 62 } });
        notifier('L\'Architecte', 'Deux costards devant l\'étal. Ils fument, ils ne regardent rien. Passe derrière, ou sors le Glock : touche 2, clic pour tirer.', { duree: 6500, de: 'L\'Architecte' });
      }),
      { type: 'ramasser', ou: { lieu: 'halles', dx: 30, dy: -20 }, texte: 'La liste, sous l\'étal. Sans te faire voir, si possible.', nom: 'Liste du 15' },
      code(() => { M.alerteMission = true; }),
      { type: 'stopMinuteur' },
      { type: 'menace', niveau: 1 },
      appel('architecte', [['architecte', "Une berline noire vient de se garer en face des Halles. Ils ne tirent pas : ils notent. Rentre, mais pas tout droit. Jamais tout droit."]]),
      { type: 'semer', texte: 'Sème le CAC 40. Les parkings et le garage sont des refuges.' },
      { type: 'aller', cible: 'qg', texte: 'Rapporte la liste au Garage 15.', rayon: 34 },
      dialogue([
        ['architecte', "Quatre cent douze noms. À côté de chacun : la cote, la date, et une colonne « motif »."],
        ['mercure', "Et le motif ?"],
        ['architecte', "« Optimisation. » Pour tout le monde. Ils n'ont même pas fait l'effort de mentir différemment."],
        ['?', "Page 9, entre une boulangère et un chauffeur de bus : « Odile. 212. 15 mars. Optimisation. » Mercure referme le dossier."],
        ['architecte', "Sur le parvis, il y avait un type en manteau long. Il n'a pas bougé. Il a regardé sa montre deux fois, comme quelqu'un qui doit être ailleurs à heure fixe."],
        ['mercure', "Un flic."],
        ['architecte', "Pire. Un homme ponctuel. On l'appelle le Liquidateur."]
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
        ['courtier', "Mercure. Je t'aurais reconnu de dos. On a déjà fait affaire, toi et moi."],
        ['mercure', "Je crois pas."],
        ['courtier', "Toi tu crois pas, moi je me souviens. C'est la répartition des tâches habituelle. Lucien. On m'appelle le Courtier, je trouve ça chaleureux."],
        ['courtier', "Une mallette, du squat au parvis de la gare. Tu ne l'ouvres pas, tu ne la secoues pas, tu ne lui poses pas de questions sur sa vie privée. Deux mille."],
        ['mercure', "Il m'en faut douze."],
        ['courtier', "Alors il te faudra six mallettes. Ou une seule chose que tu n'aimeras pas faire. J'ai les deux en stock."]
      ]),
      { type: 'voiture', texte: 'Prends une voiture. La mallette n\'aime pas marcher.' },
      { type: 'minuteur', duree: 210, echec: 'Trop tard. Le Courtier ne paie pas les retards, il les facture.' },
      code(() => { differer(15, () => { if (R.mission && R.mission.def.id === 'horsbilan') { fixerMenace(1); notifier('Quelqu\'un a parlé', 'Une berline noire te suit. Pas trop près. Pour l\'instant.'); } }); }),
      { type: 'livrer', vers: 'parvis', texte: 'Porte la mallette au parvis de la gare. Doucement.', fragile: 70, vehicule: true, echecFragile: 'La mallette s\'est ouverte. Des papiers partout dans l\'habitacle. Et maintenant, ils savent.' },
      { type: 'stopMinuteur' },
      code(() => { R.mission.compta = creer({ qui: 'comptable', ou: 'parvis', dx: 16, ia: { mode: 'immobile' } }); }),
      dialogue([
        ['comptable', "Quatre secondes de retard. J'arrondis à zéro, par charité."],
        ['comptable', "Jean-Pierre. J'étais trésorier de l'asso, avant. Maintenant je compte pour les gens qui n'ont plus le droit de compter."],
        ['mercure', "Y avait quoi, dans la mallette ?"],
        ['comptable', "Les factures des urgences. Vendues trois fois à des sociétés qui appartiennent aux mêmes gens. Les patients, eux, n'ont été vendus qu'une fois."],
        ['comptable', "Trésorier, je te disais. Je tenais les registres. Les vrais. C'est toi qui signais les chèques, à l'époque, non ? Le président de l'asso, c'était toi."],
        ['mercure', "Président pour les photos."],
        ['comptable', "Les photos, c'est ce qui reste."]
      ])
    ],
    recompense: { argent: 2000, relations: { courtier: 10, comptable: 10 } },
    morale: 'Ce qui n\'apparaît pas dans les comptes finit toujours quelque part. Souvent sous un pont.'
  },
  {
    id: 'canape', meteo: 'sec', titre: 'Le canapé du Garage 15', chapitreNom: CH1, donneur: 'architecte', lieu: 'qg', lettre: 'A', requis: ['horsbilan'], resume: 'une nuit sans pluie', aPied: true,
    etapes: [
      dialogue([
        ['?', "Cette nuit, il ne pleut pas. Bastien a ouvert la porte du garage pour regarder la rue sèche, comme on regarde un animal rare."],
        ['architecte', "Trois cent douze nuits de pluie l'an dernier. J'ai compté. On compte tous quelque chose."],
        ['mercure', "Tu comptes les nuits, toi."],
        ['architecte', "La nuit où t'es parti, il a fait sec. La dernière. Le lendemain matin il pleuvait, et depuis il pleut quand il faut."],
        ['mercure', "Quand il faut pour qui ?"],
        ['architecte', "Je sais pas encore. Je regarde."],
        ['?', "Dans le tiroir de l'établi, sous les clés, une enveloppe à en-tête de Tours Performance. Bastien referme le tiroir du genou, sans y penser."],
        ['architecte', "Elle s'appelait Hélène. Elle écrivait la sécurité, moi le moteur. Elle disait qu'un code, c'est comme une chanson : une fois que tu l'as chantée, elle est à tout le monde."],
        ['architecte', "Elle l'a vendue quand même. À la banque. Avec ses accès à elle. Et après, la Loire."],
        ['mercure', "T'es sûr que c'est elle ?"],
        ['architecte', "Ses accès, son heure, sa signature électronique. On est toujours sûr de ce qu'on a besoin de croire, gamin."],
        ['architecte', "Et toi. Trois ans sans un mot. Pourquoi t'es parti ?"],
        { qui: 'mercure', question: 'Bastien attend. La cigarette s\'est éteinte entre ses doigts.', cle: 'aveuBastien', options: [
          { t: '« C\'est moi qui ai signé. Pas elle. »', v: 'dit', effet: () => relation('architecte', -10), suite: [
            ['architecte', "..."],
            ['mercure', "Le Courtier m'a fait signer. J'étais président de l'asso. Soixante mille, et la dette de ma mère effacée pour trois ans. Ils ont fait passer le transfert par ses accès à elle, pour que ma signature tienne."],
            ['architecte', "Trois ans."],
            ['architecte', "Trois ans que je crache sur une morte."],
            ['?', "Il va jusqu'à la porte. Il regarde la rue sèche un long moment."],
            ['architecte', "Va dormir. Demain je te parlerai peut-être. On verra ce que dit le tableau."]
          ] },
          { t: '« Une offre à Paris. Un label. Ça s\'est pas fait. »', v: 'ment', suite: [
            ['architecte', "Un label."],
            ['architecte', "T'as toujours mal menti. C'est ce que j'aimais chez toi."],
            ['?', "Il ne pose pas d'autre question. Il rallume la cigarette."]
          ] },
          { t: 'Ne rien dire. Regarder la rue.', v: 'tait', suite: [['architecte', "D'accord. On a le temps. Enfin, on a jusqu'au 15."]] }
        ] }
      ])
    ],
    recompense: { argent: 0 },
    morale: () => C().aveuBastien === 'dit' ? 'La vérité ne t\'a rien coûté ce soir. Elle te coûtera plus tard. C\'est son seul défaut.' : 'Il a fait sec une nuit. Tu as gardé ton secret au sec, lui aussi.'
  },

  /* ======================================================================
     CHAPITRE II : Les hommes de l'ombre
     ====================================================================== */
  {
    id: 'depanneuse', meteo: 'pluie', titre: 'La dépanneuse', chapitreNom: CH2, donneur: 'comptable', lieu: 'parkingGare', lettre: '$', requis: ['canape'], resume: 'ta Comète est à la fourrière',
    etapes: [
      code(() => { M.vehicules = M.vehicules.filter((v) => !v.mienne || v.conducteur === M.joueur); R.mission.iv = creer({ qui: 'ivanka', ou: 'parkingGare', dx: -10, faction: 'civil', ia: { mode: 'immobile' }, arme: null }); R.mission.comete = vehicule({ type: 'comete', ou: 'parkingGare', dx: 30, dy: 10, ang: -Math.PI / 2, persiste: 1 }); R.mission.comete.mienne = true; R.mission.comete.verrouille = true; }),
      { type: 'aller', cible: 'parkingGare', texte: 'La Fourrière Privée Indice, parking de la gare. Ta Comète y est.', rayon: 60 },
      dialogue([
        ['?', "Fourrière Privée Indice, une heure du matin. Une dépanneuse recule sans phares vers la sortie de service, une vieille Clio sur le plateau. Une femme en blouson fluo délavé saute de la cabine."],
        ['ivanka', "On est fermés. Revenez à 8 h, avec un justificatif de cote et le sens de l'humour."],
        ['mercure', "La noire, avec la bande blanche. C'est la mienne."],
        ['ivanka', "C'est celle d'Indice, maintenant. Garée sur une place réservée aux actionnaires. Neuf cents euros, frais de dossier en sus, mépris offert."],
        ['mercure', "Et la Clio ?"],
        ['ivanka', "Quelle Clio ?"],
        ['mercure', "Celle qui sort par la porte de service, sans bon, à une heure du matin."],
        ['?', "Elle le regarde enfin. Elle a les yeux de quelqu'un qui calcule vite et qui n'aime pas le résultat."],
        ['ivanka', "La Clio est à une dame qui dort dedans depuis qu'on l'a expulsée. Demain, l'huissier la saisit. Ce soir, elle est en fourrière. Une voiture en fourrière, personne n'a le droit de la saisir. C'est la seule loi bien écrite de cette ville."],
        ['ivanka', "Ivanka. Je déteste ce boulot. C'est le seul patron qui accepte ma cote, alors je le sabote de l'intérieur. Comme une carie."],
        { qui: 'ivanka', question: 'Comment tu récupères la Comète ?', cle: 'ivanka1', options: [
          { t: 'Payer les 900 €. Et oublier la Clio.', v: 'paye', effet: () => { payer(900); relation('ivanka', 8); }, suite: [['ivanka', "Un client qui paie et qui a la mémoire courte. Je vais t'encadrer."], ['ivanka', "Tes clés. Et mon numéro. Pas pour toi : pour la dame de la Clio, si un jour tu la croises."]] },
          { t: 'Sortir le Glock. « Mes clés. Ou je raconte pour la Clio. »', v: 'menace', effet: () => { relation('ivanka', -15); }, suite: [['ivanka', "..."], ['ivanka', "Tiens. Tes clés. Ma grand-mère dit qu'un homme qui menace une femme pour une voiture finit à pied. Elle dit beaucoup de choses, ma grand-mère. Elle se trompe rarement."]] },
          { t: '« Je te paie un café. Tu me rends ma caisse. Et je t\'aide pour la Clio. »', v: 'cafe', effet: () => { relation('ivanka', 18); }, suite: [['ivanka', "Un café à une heure du matin. T'es soit un poète, soit un psychopathe. Les deux font de bons chauffeurs."], ['ivanka', "Mon chef a mis deux gars sur moi, il sait que je pique dans la caisse. Ramène-moi aux Prébendes. Et roule pas comme un connard."]] }
        ] }
      ]),
      code(() => { const c = R.mission.comete; c.verrouille = false; }),
      { type: 'voiture', texte: 'Monte dans la Comète.', modele: 'comete', si: () => true },
      code(() => { if (C().ivanka1 === 'cafe') { const iv = R.mission.iv; iv.faction = 'allie'; iv.arme = 'liquidite'; iv.armes.liquidite = { chargeur: 30, reserve: 999 }; iv.ia = { mode: 'compagnon' }; iv.compagnon = true; R.compagnons.ivanka = iv; R.mission.entites = R.mission.entites.filter((x) => x !== iv); fixerMenace(2); } }),
      { type: 'aller', cible: 'appartPorte', texte: 'Ramène Ivanka chez elle, aux Prébendes. Les gars de la fourrière vous collent.', vehicule: true, rayon: 34, si: () => C().ivanka1 === 'cafe' },
      dialogue([
        ['ivanka', "C'est là. Troisième, sans ascenseur, une grand-mère qui fait pousser des tomates sous la pluie. Elles poussent mal. Elle dit que c'est la pluie qui a tort."],
        ['ivanka', "Merci. Je sais qui t'es. Les gens de la nuit se reconnaissent."],
        ['mercure', "Et le café ?"],
        ['ivanka', "Appelle-moi. Si t'es encore vivant mardi."]
      ], { si: () => C().ivanka1 === 'cafe' }),
      code(() => { const iv = R.compagnons.ivanka; if (iv) { if (iv.vehicule) sortir(iv); iv.ia = { mode: 'aller', cible: lieux.appartIvanka }; iv.compagnon = false; iv.garde = false; delete R.compagnons.ivanka; } })
    ],
    recompense: () => ({ argent: C().ivanka1 === 'cafe' ? 400 : 0 }),
    morale: () => C().ivanka1 === 'menace' ? 'Tu as eu ta voiture. Elle t\'a eu, toi : elle se souviendra.' : 'Elle cache des voitures aux huissiers. Dans cette ville, c\'est une forme de tendresse.'
  },
  {
    id: 'mainInvisible', meteo: 'brouillard', titre: 'La main invisible', chapitreNom: CH2, donneur: 'fantome', lieu: { t: [62, 55] }, lettre: 'F', requis: ['canape'], resume: 'une voix dans une cabine',
    etapes: [
      appel('fantome', [
        ['?', "La cabine du quai sonne. Personne ne sait que cette cabine marche encore. Personne ne sait qui paie l'abonnement."],
        ['fantome', "Ne dis pas ton nom."],
        ['fantome', "« Débrouillez-vous pour survivre, et survivez pour vous débrouiller. » Tu chantais faux, là. Toujours au même endroit."],
        ['mercure', "Qui t'a donné ce texte ?"],
        ['fantome', "Une limousine blanche va quitter la Tour Indice. Elle transporte quelque chose qu'ils n'écrivent sur aucun papier. Suis-la. Pas trop près. Si tu la perds, elle n'aura jamais existé."],
        ['mercure', "Et toi, t'existes ?"],
        ['fantome', "Administrativement, non."]
      ]),
      { type: 'aller', cible: { t: [205, 162] }, texte: 'Rejoins l\'avenue de la Cote, devant la Tour Indice. En voiture.', vehicule: true, rayon: 60 },
      { type: 'filer', texte: 'File la limousine. Ni trop près, ni trop loin.', vehicule: { type: 'limousine', t: [228, 161], ang: Math.PI },
        points: [{ t: [200, 161] }, { t: [150, 161] }, { t: [131, 161] }, { t: [131, 140] }, { t: [131, 132] }, { t: [138, 123] }, { t: [139, 116] }, { t: [134, 108] }, { t: [130, 100] }, { t: [130, 70] }, { t: [130, 40] }, { t: [130, 20] }, { t: [130, 7] }, { t: [110, 5] }, { t: [80, 5] }, { t: [67, 4] }], vitesse: 115 },
      dialogue([
        ['?', "La limousine s'arrête devant l'Entrepôt Bertin. Un homme sort une valise de disques durs. Personne ne lui tient la porte : elle s'ouvre toute seule."],
        ['fantome', "L'Entrepôt Bertin. C'est là qu'il dort. Retiens l'adresse. Oublie ma voix."]
      ])
    ],
    recompense: { argent: 1500, relations: { fantome: 15 } },
    morale: 'La main invisible a une plaque d\'immatriculation. Elle est juste trop chère pour être lue.'
  },
  {
    id: 'liquidation', meteo: 'averse', titre: 'La liquidation judiciaire', chapitreNom: CH2, donneur: 'courtier', lieu: 'squat', lettre: 'C', requis: ['horsbilan', 'depanneuse'], resume: 'un contrat sur un banquier', aPied: true,
    etapes: [
      dialogue([
        ['courtier', "Un contrat. Le vrai métier. Hugues Montaigu-Sablier, président de la Banque du Sablier."],
        ['courtier', "Ce soir, il préside un gala contre la précarité, place Plumereau. Huit cents euros le couvert. Les pauvres sont représentés par une photo."],
        ['mercure', "Qui paie ?"],
        ['courtier', "Quelqu'un qui n'existe pas, et qui paie d'avance. Six mille. Tu disais qu'il t'en fallait douze."],
        ['mercure', "Je tue pas les gens pour de l'argent."],
        ['courtier', "Personne ne fait ça. On fait des choses pour de l'argent, et parfois des gens meurent à côté. C'est une nuance, mais c'est toute la profession."]
      ]),
      { type: 'aller', cible: 'plumereau', texte: 'Place Plumereau. Le gala.', rayon: 120 },
      { type: 'eliminer', texte: 'Montaigu-Sablier. Il a trois gardes et une voiture de sport.', fuiteMax: 1300,
        cibles: [{ qui: 'civil', nom: 'Montaigu-Sablier', look: 'president', pv: 90, ou: 'plumereau', dx: 20, genou: 0.6, ia: { mode: 'cible', vue: 90, cri: 'cible' } }],
        gardes: [{ qui: 'garde', ou: 'plumereau', dx: 0, dy: -20 }, { qui: 'garde', ou: 'plumereau', dx: 40, dy: 10 }, { qui: 'gardeLourd', ou: 'plumereau', dx: -20, dy: 25 }],
        vehicules: [{ type: 'goldenboy', ou: 'plumereau', dx: 80, dy: -60, pour: 0, ang: 0 }] }
    ],
    recompense: () => ({ argent: C().sablier === 'paye' ? 20000 : 6000, relations: { courtier: C().sablier === 'paye' ? -15 : 10 } }),
    apres: () => { if (C().sablier !== 'paye') { ETAT.conscience.cibles++; choix('sablier', 'tue'); } differer(3, () => notifier('Le Courtier', C().sablier === 'paye' ? 'Le client voulait un mort. Il a un banquier en fuite. Je lui dirai que c\'est une forme de mort, la Suisse.' : 'Le commanditaire a disparu. Son numéro n\'existe plus. Le virement, lui, est arrivé. Je déteste quand l\'argent arrive sans personne derrière.', { de: 'Le Courtier', duree: 9000 })); },
    morale: () => C().sablier === 'paye' ? 'Il a racheté sa vie vingt mille euros. Il savait combien elle valait. Toi aussi, maintenant.' : 'Un banquier de moins. La banque a ouvert le lendemain à 9 h.'
  },
  {
    id: 'assemblee', meteo: 'orage', titre: 'L\'assemblée générale', chapitreNom: CH2, donneur: 'architecte', lieu: 'qg', lettre: 'A', requis: ['mainInvisible', 'liquidation'], resume: 'trois micros dans la salle du Conseil', aPied: true,
    proteger: ['architecte'],
    etapes: [
      dialogue([
        ['architecte', "Ce soir, le Conseil tient son assemblée générale au Siège. Pas d'actionnaires, pas de compte rendu. On pose trois micros."],
        ['mercure', "On rentre comment ?"],
        ['architecte', "Sacha m'a prêté son badge de parking. Il conduit pour une boîte de la Cote, maintenant. Il a dit que c'était le minimum, entre gens de Rabelais."],
        ['mercure', "Il t'a demandé pourquoi ?"],
        ['architecte', "Non. C'est ce qui m'a plu."]
      ]),
      { type: 'compagnon', qui: 'architecte' },
      { type: 'aller', cible: { t: [145, 164] }, texte: 'Le Siège, à la Cote. Gare-toi devant.', rayon: 40 },
      { type: 'pirater', ou: { t: [145, 165] }, duree: 9, texte: 'L\'Architecte parle à la porte. Couvre-le.' },
      code(() => notifier('L\'Architecte', 'Code de service : 1503. Ne me demande pas comment je le connais.', { de: 'L\'Architecte', duree: 6000 })),
      { type: 'infiltrer', texte: 'Pose les trois micros sans te faire voir. E pour poser. Maj fait du bruit.', action: 'poser le micro', actionFaite: 'Micro posé',
        gardes: [{ qui: 'garde', t: [141, 169], regarde: { t: [146, 169] }, vue: 90 }, { qui: 'garde', t: [150, 175], ronde: [{ t: [150, 175] }, { t: [142, 175] }], vue: 85 }, { qui: 'gardeLourd', t: [148, 170], regarde: { t: [141, 177] }, vue: 80 }],
        points: [{ t: [140, 172] }, { t: [151, 168] }, { t: [146, 178] }], menaceSiRepere: 3, cleRepere: 'assembleeRepere' },
      // sans alerte, on a le temps de fouiller le bureau du secrétaire général
      code(() => { if (!C().assembleeRepere) { choix('cielCouvert', true); notifier('Un dossier gris', 'Sur le bureau du secrétaire général : « Programme Ciel Couvert. Reconduction. » Tu l\'as pris.', { duree: 7000 }); } else notifier('Pas le temps', 'Avec l\'alarme, pas question de fouiller les bureaux.', { duree: 4000 }); }),
      dialogue([
        ['?', "Dans l'oreillette, la salle du Conseil. Des voix d'hommes qui n'ont jamais attendu un bus."],
        ['president', "Point quatre. Ciel Couvert. Reconduction pour un an. Quatre millions."],
        ['voix', "C'est cher, la pluie."],
        ['president', "Vingt-trois pour cent de rassemblements en moins, onze pour cent de consommation à domicile en plus. Le Marché a fait le calcul : la pluie se rembourse en neuf semaines."],
        ['voix', "Et le 15 ?"],
        ['president', "Quatre cent douze dépréciations. Il pleuvra. Point cinq : le service Conformité propose de remplacer le Liquidateur par des drones au prochain trimestre. Quelqu'un est contre ?"],
        ['?', "Silence. Personne n'est contre. Personne n'est jamais contre."],
        ['president', "Point six. L'auteur du code. Il vit à Tours. Le jour où il comprendra ce qu'on a fait de son travail, il voudra le reprendre. Je propose qu'on le lui laisse croire."],
        ['?', "L'Architecte ne bouge plus. Sa cigarette s'est éteinte."],
        ['mercure', "Bastien."],
        ['architecte', "On s'en va."]
      ]),
      { type: 'aller', cible: 'qgPorte', texte: 'Ramène l\'Architecte au Garage 15.', rayon: 40 },
      { type: 'compagnon', qui: 'architecte', part: true, vers: 'qg' }
    ],
    recompense: () => ({ argent: C().assembleeRepere ? 2500 : 5000, relations: { architecte: C().assembleeRepere ? -5 : 8 } }),
    morale: 'Ils ont voté la pluie comme on vote un budget. Personne n\'était contre. Personne n\'est jamais contre.'
  },
  {
    id: 'quinze', meteo: 'averse', titre: 'Le 15', chapitreNom: CH2, donneur: 'odile', lieu: 'qg', lettre: 'O', requis: ['assemblee'], resume: 'le matin de l\'expulsion', aPied: true,
    etapes: [
      appel('architecte', [
        ['architecte', "Ils ont avancé l'heure. Le Marché a recalculé à 4 h 15 : l'huissier est déjà en bas de chez ta mère. Deux agents, un serrurier, et le camion."],
        ['mercure', "J'arrive."],
        ['architecte', "Mercure. Quoi que tu fasses, fais-le en sachant que ta mère regarde."]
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
          ['?', "Tour 4. Sur le trottoir, une machine à coudre, deux chaises, un carton marqué « photos ». La pluie tombe dessus avec application."],
          ['huissier', "Monsieur, vous êtes de la famille ? Parfait. Maître Brémond. Je ne fais qu'exécuter. Je n'ai pas d'avis : c'est même pour ça qu'on me paie."],
          ['odile', "Mercure, va-t'en. Je t'avais écrit de pas venir."],
          ['huissier', "Il existe une solution, la loi m'oblige à vous la rappeler : le rachat de cote. Douze mille euros. Le Bureau a une permanence de nuit. Le Marché pense à tout."]
        ];
        if (C().odile200) l.push(['odile', "Et tes deux cents euros. Sous le pot. Je les ai pas touchés. Tiens."]);
        const options = [];
        if (ETAT.argent >= 12000) options.push({ t: 'Payer le rachat : 12 000 €.', v: 'rachetee', effet: () => payer(12000), suite: () => [
          ['huissier', "Transaction validée. Cote : 400. Madame, vous pouvez remonter vos meubles. Le serrurier vous laissera la nouvelle clé. Elle est offerte."],
          ['odile', "Douze mille."],
          ['odile', "Mercure. Où t'as trouvé douze mille euros en une semaine ?"],
          { qui: 'mercure', question: 'Elle attend. Elle sait déjà, peut-être.', cle: 'odileSait', options: [
            { t: '« Des contrats. Je fais des choses pour des gens. »', v: 'verite', suite: [['odile', "Des choses."], ['odile', "Ton père disait qu'on reconnaît l'argent sale à ce qu'il fait taire les gens. Je vais me taire. Tu vois, ça marche."]] },
            { t: '« Des concerts. Ça a marché, à Lille. »', v: 'mensonge', suite: [['odile', "Des concerts. Bon."], ['?', "Elle a toujours su quand il mentait : il regarde ses chaussures. Il regarde ses chaussures."]] }
          ] }
        ] });
        if (C().ivanka1 !== 'menace') options.push({ t: 'Appeler Ivanka. Sa fourrière, son réseau.', v: 'cachee', suite: [
          ['?', "Vingt minutes plus tard, une dépanneuse sans phares tourne au coin de la tour."],
          ['ivanka', "Madame, on charge la machine à coudre en premier, c'est ce qui coûte le plus cher à remplacer. Les souvenirs, on fera un deuxième voyage."],
          ['huissier', "Mademoiselle, ces biens sont saisis."],
          ['ivanka', "Ces biens sont en fourrière, maître. Regardez le bon : Indice. Un bien en fourrière ne peut pas être saisi. C'est la seule loi bien écrite de cette ville."],
          ['odile', "Et moi, je vais où ?"],
          ['ivanka', "Chez ma grand-mère. Elle a une chambre, une radio qui marche, et des tomates qui poussent mal. Vous allez vous entendre."]
        ] });
        options.push({ t: 'Sortir le Glock. Personne ne touche à ses affaires.', v: 'combat', suite: [
          ['?', "L'huissier lève les mains, pas très haut, comme quelqu'un qui a l'habitude."],
          ['huissier', "Vous allez me tirer dessus pour une machine à coudre ?"],
          ['odile', "Mercure. Range ça. RANGE ÇA."]
        ] });
        options.push({ t: 'La laisser partir au foyer. Pas de guerre ce soir.', v: 'foyer', suite: [
          ['odile', "C'est pas si mal, le foyer Article 12. Il y a la télé. Il paraît qu'ils passent des documentaires sur les animaux."],
          ['mercure', "Maman."],
          ['odile', "Je t'ai pas élevé pour que tu te battes contre un huissier sous la pluie. Je t'ai élevé pour que tu manges."]
        ] });
        l.push({ qui: 'mercure', question: 'La pluie sur la machine à coudre. Deux agents. Ta mère.', cle: 'odile', options });
        return l;
      }),
      code(() => {
        if (C().odile !== 'combat') { for (const a of R.mission.agentsQuinze || []) { a.faction = 'neutre'; a.retraite = true; a.ia = { mode: 'flane', t: 5, dir: 0, base: { x: a.x, y: a.y }, pause: 0 }; } return; }
        for (const a of R.mission.agentsQuinze || []) a.ia = { mode: 'combat', t: 0 };
        const h = R.mission.huissier; if (h) h.ia = { mode: 'fuit', t: 30, danger: { x: M.joueur.x, y: M.joueur.y } };
        fixerMenace(2);
      }),
      { type: 'eliminer', texte: 'Les agents dégainent. Règle ça.', si: () => C().odile === 'combat', cibles: [], ciblesMission: (mm) => mm.agentsQuinze || [], fuiteMax: 1600 },
      dialogue(() => {
        if (C().odile === 'combat') return [['odile', "Je te reconnais plus."], ['?', "Elle part au foyer à pied, sous la pluie, sans la machine à coudre. Elle ne se retourne pas."]];
        choix('charte', true);
        return [
          ['odile', "Attends. Tiens."],
          ['?', "Une chemise cartonnée, sortie du carton « photos »."],
          ['odile', "Hélène me l'avait laissée, il y a trois ans. Elle a dit : « Le jour où quelqu'un posera les bonnes questions, donnez-lui ça. » Je sais pas si c'est toi. Mais t'es le seul qui en pose."],
          ['?', "« Charte du Registre. Article 9 : Garde-fou. Rédacteur : B. Roy. »"]
        ];
      })
    ],
    recompense: { argent: 0 },
    apres: () => { if (C().odile === 'cachee') relation('ivanka', 12); if (C().odile === 'combat') relation('ivanka', -10); },
    morale: () => ({ rachetee: 'Tu as racheté ta mère avec l\'argent des autres. Le Marché appelle ça une réhabilitation.', cachee: 'Une machine à coudre en fourrière. La seule loi bien écrite de cette ville.', combat: 'Tu l\'as défendue comme ils l\'auraient fait : avec une arme. Elle ne t\'a pas remercié.', foyer: 'Elle a choisi pour toi. Les mères font ça. Les machines aussi.' }[C().odile] || '')
  },

  /* ======================================================================
     CHAPITRE III : La guerre des intérêts
     ====================================================================== */
  {
    id: 'tooBig', meteo: 'averse', titre: 'Too Big to Fail', chapitreNom: CH3, donneur: 'comptable', lieu: 'parvis', lettre: '$', requis: ['quinze'], resume: 'une flotte noire arrive',
    etapes: [
      appel('comptable', [
        ['comptable', "Tes micros sont morts. Quelqu'un leur a dit où chercher. Qui savait, pour le Siège ?"],
        ['mercure', "Bastien. Moi."],
        ['comptable', "Et celui qui a prêté le badge."],
        ['comptable', "Ils envoient la flotte. Tiens une minute. Après, disparais. Et réfléchis en conduisant, ça te changera."]
      ]),
      code(() => { const v = vehicule({ type: 'opa', ou: 'gare', dx: -300, dy: -40, ang: 0 }); const l = creer({ qui: 'liquidateur', x: v.x, y: v.y }); entrer(l, v); v.alerte = true; v.ia = { mode: 'poursuite', role: 'percuter', hargne: 1.05 }; R.mission.liqV = v; notifier('Le Liquidateur', 'Il conduit lui-même, ce soir. C\'est mauvais signe.'); }),
      { type: 'survivre', duree: 70, menace: 4, texte: 'Tiens bon. La flotte noire du CAC 40 est sur toi.' },
      code(() => { const v = R.mission.liqV; if (v) { v.ia = { mode: 'fuite' }; v.alerte = false; } notifier('Au passage', 'L\'OPA du Liquidateur te dépasse en décrochant. Au rétroviseur, un bracelet d\'hôpital d\'enfant.', { duree: 6500 }); }),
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
        ['architecte', "L'Entrepôt Bertin. La mémoire du Marché : chaque calcul, chaque cote, chaque nuit depuis trois ans. Si on la copie, on sait ce qu'il fera avant lui."],
        ['mercure', "L'assemblée. « L'auteur du code. » T'as pas répondu."],
        ['architecte', "Plus tard."],
        ['mercure', "Tu dis toujours plus tard."],
        ['architecte', "Plus tard, c'est le seul endroit où on est encore vivants tous les deux. Conduis."]
      ]),
      { type: 'compagnon', qui: 'architecte' },
      { type: 'aller', cible: 'entrepot', texte: 'L\'Entrepôt Bertin, sur la rive nord.', rayon: 40 },
      { type: 'pirater', ou: { lieu: 'entrepot', dy: 0 }, duree: 40, texte: 'L\'Architecte copie la mémoire du Marché. Tiens la porte.',
        vagues: [[{ qui: 'garde', ou: 'entrepot', dx: -200, dy: 40 }, { qui: 'garde', ou: 'entrepot', dx: 200, dy: 40 }], [{ qui: 'gardeLourd', ou: 'entrepot', dx: -180, dy: 60 }, { qui: 'garde', ou: 'entrepot', dx: 150, dy: 50 }, { qui: 'garde', ou: 'entrepot', dx: 0, dy: 90 }], [{ qui: 'garde', ou: 'entrepot', dx: -120, dy: 70 }, { qui: 'garde', ou: 'entrepot', dx: 120, dy: 70 }, { qui: 'gardeLourd', ou: 'entrepot', dx: 0, dy: 110 }]] },
      code(() => { const a = R.compagnons.architecte; const l = creer({ qui: 'liquidateur', ou: 'entrepot', dx: 120, dy: 50, invulnerable: true }); R.mission.liq = l; l.ia = { mode: 'immobile', regarde: a ? { x: a.x, y: a.y } : null }; if (a) { if (a.vehicule) sortir(a); a.aTerre = true; a.invulnerable = true; a.pv = Math.max(1, a.pv * 0.3); } for (const p of M.persos) if (p.mission && p !== l && (p.faction === 'ennemi' || p.faction === 'cac40') && !p.mort) { p.faction = 'neutre'; p.retraite = true; p.ia = { mode: 'flane', t: 5, dir: 0, base: { x: p.x, y: p.y }, pause: 0 }; } }),
      dialogue([
        ['liquidateur', "Bonsoir. Je ne vais pas vous tuer, monsieur Roy. Vous n'êtes pas sur ma liste."],
        ['liquidateur', "Je vais seulement vous empêcher de finir. C'est une écriture comptable."],
        ['?', "Une détonation. Une seule. À la hanche, pas au cœur. L'Architecte tombe."],
        ['liquidateur', "Vous, Mercure, vous êtes sur une liste. Pas encore sur la mienne. Je repasserai."]
      ], { sansBandes: false }),
      code(() => { const l = R.mission.liq; if (l) { l.ia = { mode: 'aller', cible: { x: l.x + 400, y: l.y } }; l.invisible = false; differer(2.5, () => { if (l) l.invisible = true; }); } }),
      { type: 'reveiller', qui: 'architecte', duree: 35, texte: 'L\'Architecte saigne. Relève-le (E).', echec: 'L\'Architecte est mort sur le quai, la clé dans la main.' },
      { type: 'aller', cible: 'clinique', texte: 'Emmène-le à la Clinique du Rebond. Vite, et pas de bosses.', vehicule: true, rayon: 40 },
      dialogue(() => [
        ['architecte', "La clé. Dans ma poche. La copie est faite."],
        ['mercure', "Ils savaient qu'on venait."],
        ['architecte', "Quelqu'un qui connaissait l'entrepôt, l'heure, et ma manie de passer par le quai."],
        ['architecte', "L'auteur du code, c'est moi. Le moteur. Hélène faisait la sécurité. Et l'article 9, le Garde-fou, la dépréciation : c'est moi aussi. Pour les fraudeurs. On prêtait quatre-vingts euros pour des lunettes, il fallait bien que ceux qui ne rendaient jamais arrêtent d'emprunter."],
        ['architecte', "Ils ont gardé ma fonction et changé un chiffre. Un seul. Le poids de la solidarité, de 0,6 à 0."],
        ['mercure', "Tu me dis ça maintenant. Avec une balle dans la hanche."],
        ['architecte', "C'est le seul moment où on dit la vérité. Les autres moments, on négocie."],
        ...(C().aveuBastien === 'dit' ? [['architecte', "Toi, tu m'as dit la tienne avant. Sur le canapé. Ça m'a pris du temps de te le pardonner. Ça m'en prendra plus pour moi."]] : [])
      ]),
      { type: 'compagnon', qui: 'architecte', part: true, vers: 'clinique' }
    ],
    recompense: { argent: 4000, relations: { architecte: 12 } },
    morale: 'Il a écrit la fonction qui déprécie. Pour de bonnes raisons. C\'est toujours pour de bonnes raisons.'
  },
  {
    id: 'contreMarche', meteo: 'averse', titre: 'Mercure contre le marché', chapitreNom: CH3, donneur: 'comptable', lieu: 'parvis', lettre: '$', requis: ['deuxCerveaux'], resume: 'une OPA sur ta tête',
    etapes: [
      dialogue([
        ['radio', "Flash. Le Conseil lance une offre publique d'achat sur un certain Mercure, ancien président de l'association Débrouillez-vous. Prime : deux cent cinquante mille euros. Le titre perd quarante pour cent à l'ouverture."],
        ['radio', "Nos analystes recommandent de vendre. Ou de tirer. Les deux sont déductibles."],
        ['comptable', "Ancien président de l'association. Ils ont ressorti ça exprès. Ils veulent que quelqu'un se pose la question."]
      ], { sansBandes: true, enRoulant: true, distance: true }),
      { type: 'survivre', duree: 90, menace: 5, texte: 'Effondrement du marché : survis à l\'OPA. 90 secondes.' },
      { type: 'semer', texte: 'L\'offre expire. Disparais avant qu\'ils la renouvellent.' }
    ],
    recompense: { argent: 6000 },
    apres: () => notifier('Radio Dividende', 'L\'offre sur Mercure est retirée faute de preneur. Le marché déteste les actifs invendus.', { de: 'Radio Dividende', duree: 8000 }),
    morale: 'Quand ils ne peuvent pas t\'acheter, ils te mettent un prix. C\'est leur façon d\'avoir peur.'
  },
  {
    id: 'conseil', meteo: 'pluie', titre: 'Le conseil d\'administration', chapitreNom: CH3, donneur: 'architecte', lieu: 'clinique', lettre: 'A', requis: ['contreMarche'], resume: 'le Président, en personne', aPied: true,
    etapes: [
      dialogue([
        ['architecte', "Le Conseil se réunit au Siège ce soir. Le Président sera là. En vrai."],
        ['mercure', "Et tu viens pas ?"],
        ['architecte', "J'ai un trou dans la hanche et une perfusion à quarante euros de l'heure. Va. Et ne crois rien de ce qu'il dit. Surtout s'il dit la vérité."]
      ]),
      { type: 'aller', cible: { t: [145, 164] }, texte: 'Le Siège. Cette fois, par la grande porte.', rayon: 40 },
      { type: 'vagues', texte: 'Le service de sécurité du Conseil. Ils ne négocient pas.', vagues: [
        [{ qui: 'garde', t: [141, 170] }, { qui: 'garde', t: [150, 170] }, { qui: 'gardeLourd', t: [146, 176] }],
        [{ qui: 'garde', t: [141, 176] }, { qui: 'garde', t: [151, 176] }, { qui: 'agent', t: [146, 162] }, { qui: 'agent', t: [140, 162] }],
        [{ qui: 'gardeLourd', t: [142, 172] }, { qui: 'gardeLourd', t: [150, 172] }]
      ] },
      code(() => { R.mission.pres = creer({ qui: 'president', t: [146, 175], invulnerable: true, ia: { mode: 'immobile' }, arme: null }); }),
      { type: 'aller', cible: { t: [146, 173] }, texte: 'La salle du Conseil. Il t\'attend.', aPied: true, rayon: 20 },
      dialogue([
        ['president', "Mercure. Asseyez-vous. Vous avez abîmé beaucoup de matériel pour venir me voir, alors que j'avais un créneau mardi."],
        ['mercure', "La pluie. Les listes. Le 15. C'est toi."],
        ['president', "C'est un tableau. Je le lis. Mais je vais vous répondre, parce que vous méritez mieux qu'un slogan."],
        ['president', "Il y a cinq ans, une banquière vous aurait refusé un prêt à cause de votre prénom et de votre adresse. Le Marché ne connaît ni votre prénom ni votre adresse. Il connaît ce que vous rendez."],
        ['president', "Avant lui, on expulsait selon l'humeur du préfet, et le cousin du maire avait un logement. Aujourd'hui il n'y a plus de passe-droit. Les impayés ont baissé de moitié. Les urgences rouvriront l'an prochain, financées par ce que vous appelez un crime."],
        ['president', "Vous voulez revenir aux humains ? Les humains notaient déjà. Ils notaient mal, et ils n'en avaient pas honte."],
        ['mercure', "Et le 15 ? Quatre cent douze personnes ?"],
        ['president', "Quatre cent douze personnes qui ne pouvaient pas payer, et qui ne paieront pas plus demain parce qu'on les laisse dans un appartement qu'elles ne chauffent pas. Je ne dis pas que c'est juste. Je dis que c'est exact. Votre ami l'Architecte faisait très bien la différence, quand il travaillait pour nous."],
        ['mercure', "Il a jamais travaillé pour vous."],
        ['president', "Neuf mille euros par mois, pendant un an. Il corrigeait le Marché de l'intérieur, disait-il. Il n'a rien corrigé. Il a appris. Comme vous, à Lille."],
        ['president', "Et vous savez qui a signé la cession, il y a trois ans. Moi aussi. J'ai la copie dans ce tiroir. Je ne m'en servirai pas : je n'ai pas besoin de vous faire honte, vous faites ça très bien tout seul."],
        ['?', "Le Président ne sourit pas. Il est trop poli pour ça."],
        ['president', "Nous sommes tous notés, Mercure. Moi aussi. Ma cote baisse depuis six mois : le Marché trouve que je coûte cher. Un jour, il me remplacera par un tableau qui se lit tout seul. Je le sais. Je reste quand même. C'est la différence entre vous et moi : je reste."],
        { qui: 'president', question: 'Il pousse une carte de visite sur la table : « Direction de la Conformité. Bureau 15. »', cle: 'president', options: [
          { t: 'Prendre la carte. L\'écouter jusqu\'au bout.', v: 'ecoute', suite: [['president', "Vous connaissez la rue, la nuit, les gens. Nous connaissons les tableaux. Ensemble, on rendrait la machine plus douce. Personne ne vous demande d'y croire. On vous demande de la conduire."], ['mercure', "Je vais y penser."], ['president', "Vous y penserez. Tout le monde y pense."]] },
          { t: 'Déchirer la carte.', v: 'refus', suite: [['president', "Dommage. Les gens qui déchirent les cartes reviennent toujours chercher les morceaux."]] }
        ] },
        ['?', "Un panneau s'ouvre dans le mur. Le Président disparaît avec ses dossiers. Les sirènes commencent."]
      ]),
      code(() => { const p = R.mission.pres; if (p) p.invisible = true; }),
      { type: 'menace', niveau: 3 },
      { type: 'semer' }
    ],
    recompense: { argent: 7000 },
    morale: 'Il ne t\'a pas menti une seule fois. Il a seulement choisi l\'ordre des vérités.'
  },
  {
    id: 'chambre15', meteo: 'bruine', titre: 'Chambre 15', chapitreNom: CH3, donneur: 'architecte', lieu: 'clinique', lettre: 'A', requis: ['conseil'], resume: 'Bastien, à la clinique', aPied: true,
    etapes: [
      code(() => { const p = pl({ lieu: 'clinique', dx: 18, dy: -6 }); const b = creer({ qui: 'architecte', x: p.x, y: p.y, faction: 'civil', arme: null, ia: { mode: 'immobile' } }); b.allonge = true; R.mission.lit = b; }),
      dialogue(() => {
        const l = [
          ['?', "Clinique du Rebond, chambre 15. Une perfusion à quarante euros de l'heure. Awa, l'infirmière de nuit, vérifie la cote de Bastien sur sa tablette avant de changer la poche. 640. Il a droit à la poche."],
          ['awa', "Vous avez dix minutes. Après, la chambre passe en tarif nuit."],
          ['architecte', "Il t'a parlé de mes neuf mille."],
          ['mercure', "Un an."],
          ['architecte', "Je croyais qu'on pouvait corriger un chiffre de l'intérieur. On ne corrige rien de l'intérieur. On s'habitue. Au bout de trois mois, je trouvais les tableaux élégants."],
          ['architecte', "Il a dit autre chose ? Il a toujours autre chose."]
        ];
        if (C().aveuBastien === 'dit') return l.concat([
          ['mercure', "Il a la copie de ma signature."],
          ['architecte', "Évidemment. Il garde tout. C'est un homme d'ordre."],
          ['architecte', "On est deux à avoir vendu la même chose, gamin. Toi pour ta mère, moi pour mon orgueil. Le tien coûtait moins cher."],
          ['?', "Il rit, ça lui fait mal à la hanche, et il rit encore."]
        ]);
        return l.concat([{ qui: 'mercure', question: 'Bastien te regarde. Il sait que tu as quelque chose.', cle: 'aveuChambre', options: [
          { t: '« Il a la copie de la cession. C\'est moi qui ai signé. »', v: 'dit', effet: () => { choix('aveuBastienAvant', C().aveuBastien); choix('aveuBastien', 'dit'); }, suite: () => [
            ['architecte', "..."],
            ['architecte', "Hélène."],
            ['architecte', "Trois ans que je la traite de traîtresse dans ma tête, tous les soirs, en fermant le garage. Et c'était toi. Sur le canapé. À côté de moi."],
            ...(C().aveuBastienAvant === 'ment' ? [['architecte', "Un label à Paris. Je me souviens."]] : []),
            ['architecte', "Laisse-moi. Reviens demain. Ou dans un an."]
          ] },
          { t: '« Et toi ? Un an chez eux, et tu me fais la morale ? »', v: 'accuse', suite: [['architecte', "Oui. Je te fais la morale. C'est le privilège des vieux qui ont tort."], ['architecte', "Mais tu réponds pas à ma question. Ça aussi, c'est une réponse."]] },
          { t: '« Rien. Il a parlé de toi, c\'est tout. »', v: 'tait', suite: [['architecte', "D'accord."], ['?', "Il ferme les yeux. Il ne dort pas. Il compte quelque chose."]] }
        ] }]);
      }),
      code(() => { if (C().aveuChambre === 'dit') relation('architecte', -5); })
    ],
    recompense: { argent: 0 },
    morale: 'Deux hommes dans une chambre à quarante euros de l\'heure, qui ont chacun vendu un morceau de la même chose.'
  },

  /* ======================================================================
     CHAPITRE IV : La trahison
     ====================================================================== */
  {
    id: 'trahison', meteo: 'bruine', titre: 'Le prix de la trahison', chapitreNom: CH4, donneur: 'architecte', lieu: 'qg', lettre: 'A', requis: ['chambre15'], resume: 'qui nous a vendus ?', aPied: true,
    etapes: [
      dialogue(() => [
        ['architecte', "J'ai fouillé la copie. Le Conseil a eu les micros par un nom. À côté du nom, un rachat de cote validé le lendemain. Sacha. Pour sa mère."],
        ['mercure', "Malika."],
        ['architecte', "Elle était à 288. Elle est à 400. Il a vendu le badge, l'heure, le garage. Comment on appelle quelqu'un qui vend ses amis pour sa mère ?"],
        ...(C().aveuBastien === 'dit' ? [['architecte', "...Non. Je sais comment on l'appelle. Excuse-moi."]] : [['mercure', "..."]]),
        ['architecte', "Il conduit le Président, maintenant. Personne ne sait où il dort. Sauf peut-être la Duchesse, rue de la Fuye."]
      ]),
      code(() => { M.persos = M.persos.filter((p) => p.nomme !== 'duchesse'); R.mission.duch = creer({ qui: 'civil', nom: 'La Duchesse', look: 'ivanka', t: [223, 88], ia: { mode: 'immobile' } }); R.mission.duch.nomme = 'duchesse'; R.mission.duch.look = { ...R.mission.duch.look, corps: '#0d0e10', cheveux: '#5c5850', accent: '#3dff6b', talons: 1 }; }),
      { type: 'aller', cible: { t: [223, 88] }, texte: 'Rue de la Fuye. Trouve la Duchesse.', aPied: true, rayon: 22 },
      dialogue([
        ['duchesse', "Mercure. Le seul homme de la ville qui me regarde dans les yeux. Et encore, c'est parce qu'il cherche quelqu'un d'autre."],
        ['mercure', "Sacha."],
        ['duchesse', "Le gentil Sacha. Il vient le mardi, il ne touche à personne, il parle. De toi, souvent. Il dit que tu lui as appris à voler des voitures et à avoir honte, et que de vous deux, c'est toi qui as gardé le métier."],
        ['duchesse', "Ce soir il dort chez sa mère, tour 4. Il paie toujours ses dettes, Sacha. C'est son problème."],
        { qui: 'duchesse', question: 'Elle attend quelque chose. Elle attend toujours quelque chose.', cle: 'duchesse', options: [
          { t: 'Lui donner 500 €.', v: 'paye', effet: () => payer(500), suite: [['duchesse', "Merci. Pas pour l'argent. Pour ne pas avoir fait semblant que c'était gratuit."]] },
          { t: '« Je te revaudrai ça. »', v: 'dette', suite: [['duchesse', "Tout le monde me revaudra ça. J'ai une liste plus longue que celle du Conseil, et moi je relance."]] }
        ] }
      ]),
      { type: 'aller', cible: 'cite', texte: 'Cité Rabelais, tour 4. Encore.', rayon: 80 },
      { type: 'eliminer', texte: 'Sacha et ses gardes. Le prendre vivant, ou pas.', fuiteMax: 1400,
        cibles: [{ qui: 'sacha', ou: 'cite', dy: 4, jamaisFuir: true, pv: 160, genou: 0.2, finGenou: true }],
        gardes: [{ qui: 'garde', ou: 'cite', dx: -30, dy: -10 }, { qui: 'garde', ou: 'cite', dx: 30, dy: -10 }, { qui: 'gardeLourd', ou: 'cite', dx: 0, dy: -30 }, { qui: 'garde', ou: 'cite', dx: 50, dy: 20 }] },
      dialogue(() => (sacha() && !sacha().mort ? [
        ['?', "Sacha est à terre, adossé au pied de la tour 4. Au troisième, une fenêtre s'allume. Malika regarde."],
        ['sacha', "Vas-y. T'es venu pour ça."],
        ['mercure', "Pourquoi ?"],
        ['sacha', "Elle était à 288. Dépréciée le 15, comme ta mère. Ils m'ont proposé de racheter son nom contre trois noms. J'ai donné le badge, l'heure, le garage."],
        ['sacha', "Tu sais ce qui m'a décidé ? Je me suis dit : Mercure l'aurait fait. Il l'a déjà fait. Toute la cité sait qui était président de l'asso. On en parle juste pas."],
        ['?', "La pluie coule sur le canon."],
        { qui: 'mercure', question: 'Malika regarde par la fenêtre du troisième.', cle: 'sacha', options: [
          { t: 'Tirer.', v: 'tue', effet: () => { ETAT.conscience.cibles++; const p = sacha(); if (p) { p.genou = 0; p.invulnerable = false; tuer(p, M.joueur, 'balle'); } }, suite: [['?', "Un coup. La fenêtre du troisième s'éteint. Personne ne descend."]] },
          { t: 'Baisser l\'arme.', v: 'epargne', effet: () => { ETAT.conscience.epargnes++; relation('ivanka', 6); const p = sacha(); if (p) { p.genou = 0; p.agenou = false; p.invulnerable = false; p.faction = 'neutre'; p.epargne = true; p.retraite = true; p.ia = { mode: 'flane', t: 5, dir: 0, base: { x: p.x, y: p.y }, pause: 0 }; } }, suite: [['mercure', "Remonte voir ta mère."], ['sacha', "Je te dois une porte. Celle de service, à la Tour, je la connais. Le jour où tu y vas, je l'ouvre. Et ta mère, si un jour ils viennent, je suis sur le palier."]] },
          { t: 'Lui donner 3 000 € pour partir avec elle. Loin.', v: 'parti', effet: () => { payer(3000); ETAT.conscience.epargnes++; const p = sacha(); if (p) { p.genou = 0; p.agenou = false; p.invulnerable = false; p.faction = 'neutre'; p.epargne = true; p.retraite = true; p.ia = { mode: 'flane', t: 5, dir: 0, base: { x: p.x, y: p.y }, pause: 0 }; } }, suite: [['sacha', "Trois mille. C'est ce qu'il faut pour Marseille, avec elle ?"], ['mercure', "C'est ce qu'il faut pour que je te revoie pas."], ['?', "À l'aube, la voiture neuve n'est plus en bas de la tour 4. Malika a laissé ses plantes sur le palier, avec un mot pour Odile."]] }
        ] }
      ] : (choix('sacha', 'tue'), ETAT.conscience.cibles++, [['?', "Sacha est mort au pied de la tour où il a grandi. Il n'a rien eu le temps de dire. Au troisième, une fenêtre reste allumée toute la nuit."]])))
    ],
    recompense: { argent: 3500 },
    morale: () => ({ tue: 'Il avait fait ce que tu as fait, pour la même raison. Tu l\'as jugé pour vous deux.', epargne: 'Tu l\'as laissé vivre avec ça. C\'est parfois la pire des peines. Parfois la seule qui change quelqu\'un.', parti: 'Trois mille euros pour ne plus le voir. Tu as acheté ta paix au prix d\'un billet pour Marseille.' }[C().sacha] || '')
  },
  {
    id: 'liquidateur', meteo: 'pluie', titre: 'Le Liquidateur', chapitreNom: CH4, donneur: 'liquidateur', lieu: 'parkingHalles', lettre: 'L', requis: ['trahison'], resume: 'il te donne rendez-vous', aPied: true,
    etapes: [
      appel('liquidateur', [
        ['liquidateur', "Parking des Halles, niveau moins un. Seul. Je déteste les témoins, ça fait des dossiers."],
        ['mercure', "Et si je viens pas ?"],
        ['liquidateur', "Ils m'ont remplacé ce matin. Un abonnement de drones, sans charges sociales. Je n'ai plus de liste. Il ne me reste que vous. Venez, ou je viendrai."]
      ]),
      { type: 'aller', cible: 'parkingHalles', texte: 'Le parking des Halles. Seul.', rayon: 50 },
      code(() => { for (const p of Object.values(R.compagnons)) if (p) { p.ia.attendre = true; } R.mission.boss = creer({ qui: 'liquidateur', ou: 'parkingHalles', dx: 60, jamaisFuir: true, genou: 0.15 }); R.mission.boss.jamaisFuir = true; }),
      dialogue([['liquidateur', "Marc Vautrin. On ne s'était pas présentés. Vingt ans de maison, un pot de départ, et ce matin ma mutuelle a été résiliée. Il me reste une position à solder."]], { sansBandes: true }),
      code(() => {}, (m) => { const b = m.boss; return !b || b.agenou || b.mort; }),
      dialogue(() => (R.mission.boss && R.mission.boss.mort ? (choix('liquidateur', 'tue'), ETAT.conscience.cibles++, [['?', "Le Liquidateur est mort dans l'huile de vidange, sans un mot. Dans sa poche, son téléphone vibre. « Lison. » Personne ne décroche."]]) : [
        ['liquidateur', "Fin de position."],
        ['?', "Son téléphone vibre dans la poche du manteau. Il ne le sort pas. L'écran éclaire la doublure : « Lison »."],
        ['liquidateur', "Ma fille. Neuf ans. Dialyse le mardi, le jeudi, le samedi, à la Clinique du Rebond. Payée par la mutuelle du Conseil. Jusqu'à ce matin."],
        ['liquidateur', "Je ne vous demande rien. Je vous dis le prix. C'est une habitude de métier."],
        { qui: 'mercure', question: 'Le Liquidateur, à genoux dans l\'huile de vidange. Le téléphone vibre toujours.', cle: 'liquidateur', options: [
          { t: 'Finir le travail.', v: 'tue', effet: () => { ETAT.conscience.cibles++; }, suite: [['liquidateur', "Position soldée."], ['?', "Dans son carnet, trois cent douze noms, chacun avec une date et une fleur dessinée. Le sien n'y est pas. Tu ne l'écris pas."]] },
          { t: 'Le laisser partir.', v: 'epargne', effet: () => { ETAT.conscience.epargnes++; }, suite: [['liquidateur', "Mauvais placement. Mais je n'oublie jamais un créancier."]] },
          { t: 'Le laisser partir. Et payer trois mois de dialyse : 5 000 €.', v: 'dialyse', effet: () => { payer(5000); ETAT.conscience.epargnes++; }, suite: [['liquidateur', "..."], ['liquidateur', "Vous venez d'acheter quelque chose qu'ils ne vendent pas, Mercure. Je ne sais pas encore quoi. Je vous le dirai."]] }
        ] }
      ])),
      code(() => { const b = R.mission.boss; if (!b) return; b.genou = 0; if (C().liquidateur === 'tue') { b.invulnerable = false; tuer(b, M.joueur, 'balle'); } else { b.agenou = false; b.invulnerable = true; b.faction = 'neutre'; b.retraite = true; b.ia = { mode: 'flane', t: 5, dir: 0, base: { x: b.x, y: b.y }, pause: 0 }; } for (const p of Object.values(R.compagnons)) if (p) p.ia.attendre = false; })
    ],
    recompense: { argent: 5000 },
    morale: () => ({ tue: 'Le meilleur tueur de la ville est mort dans un parking. Ils l\'avaient déjà remplacé. Moins cher.', epargne: 'Tu as épargné l\'homme qui solde les vies. Il ne sait pas encore ce qu\'il te doit. Toi non plus.', dialyse: 'Cinq mille euros pour une enfant que tu ne connais pas. Le Marché n\'aurait jamais fait ce calcul. C\'est peut-être pour ça qu\'il est juste.' }[C().liquidateur] || '')
  },
  {
    id: 'personne', meteo: 'orage', titre: 'Personne ne quitte le marché', chapitreNom: CH4, donneur: 'fantome', lieu: 'qg', lettre: 'F', requis: ['liquidateur'], resume: 'Bastien a disparu', aPied: true,
    etapes: [
      dialogue(() => {
        const c2 = deuxiemeCible(); choix('secondeCible', c2);
        const l = [['?', "Le garage est vide. Sur le canapé, la casquette de Bastien, posée à l'endroit, comme quelqu'un qui allait revenir."], ['fantome', "Ils ont pris Bastien. Entrepôt Bertin. Ils veulent qu'il réécrive ce qu'ils n'arrivent pas à réparer. Après, la Loire."]];
        if (c2 === 'odile') l.push(['?', "Le téléphone vibre. Un numéro de la cité."], ['odile', "Mercure, il y a des agents dans l'escalier. Ils disent que ma cote est « à vérifier ». J'ai fermé à clé. Ça les fait rire."]);
        if (c2 === 'ivanka') l.push(['?', "Le téléphone vibre. Ivanka."], ['ivanka', "Deux voitures noires en bas des Prébendes. Ils montent. Baba Rada dort. Je fais quoi, là ? Dis-moi juste quoi faire."]);
        return l;
      }),
      dialogue(() => [{ qui: 'mercure', question: 'Deux endroits, une seule nuit. Tu n\'arriveras pas à temps aux deux.', cle: 'sauve', options: [
        { t: 'Bastien, à l\'Entrepôt Bertin.', v: 'architecte' },
        C().secondeCible === 'odile' ? { t: 'Ta mère, cité Rabelais.', v: 'odile' } : { t: 'Ivanka, aux Prébendes.', v: 'ivanka' }
      ] }], { si: () => !!C().secondeCible }),
      code(() => { if (!C().secondeCible) choix('sauve', 'architecte'); fixerMenace(3, { min: 3 }); }),
      { type: 'minuteur', duree: 150, echec: 'Trop tard. Ils ont fini leur travail.' },
      { type: 'aller', cible: 'entrepot', texte: 'L\'Entrepôt Bertin. Fonce. La ville entière te cherche.', rayon: 60, si: () => C().sauve === 'architecte' },
      { type: 'aller', cible: 'appartPorte', texte: 'Les Prébendes. Fonce.', rayon: 50, si: () => C().sauve === 'ivanka' },
      { type: 'aller', cible: 'cite', texte: 'Cité Rabelais, tour 4. Fonce.', rayon: 80, si: () => C().sauve === 'odile' },
      { type: 'stopMinuteur' },
      { type: 'vagues', texte: 'Ils sont encore là. Fais-les payer.', si: () => C().sauve === 'architecte', vagues: [[{ qui: 'garde', ou: 'entrepot', dx: -40, dy: 30 }, { qui: 'garde', ou: 'entrepot', dx: 40, dy: 30 }, { qui: 'gardeLourd', ou: 'entrepot', dx: 0, dy: 50 }], [{ qui: 'agent', ou: 'entrepot', dx: -90, dy: 50 }, { qui: 'agent', ou: 'entrepot', dx: 90, dy: 50 }]] },
      { type: 'vagues', texte: 'Ils sont dans l\'escalier. Fais-les payer.', si: () => C().sauve === 'ivanka', vagues: [[{ qui: 'garde', ou: 'appartPorte', dx: -30, dy: -20 }, { qui: 'garde', ou: 'appartPorte', dx: 30, dy: 20 }, { qui: 'gardeLourd', ou: 'appartPorte', dx: -10, dy: 40 }], [{ qui: 'agent', ou: 'appartPorte', dx: -60, dy: 0 }, { qui: 'agent', ou: 'appartPorte', dx: 60, dy: 0 }]] },
      { type: 'vagues', texte: 'Ils sont dans l\'escalier de la tour 4. Fais-les payer.', si: () => C().sauve === 'odile', vagues: [[{ qui: 'garde', ou: 'cite', dx: -30, dy: -10 }, { qui: 'garde', ou: 'cite', dx: 30, dy: 10 }, { qui: 'gardeLourd', ou: 'cite', dx: -10, dy: 30 }], [{ qui: 'agent', ou: 'cite', dx: -60, dy: 0 }, { qui: 'agent', ou: 'cite', dx: 60, dy: 0 }]] },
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
        if (s === 'ivanka') return [['ivanka', "T'es venu. T'es venu, toi."], ['?', "La cabine du quai sonne, au loin. Une voix de femme ne dit qu'un mot : « Loire. » Puis elle raccroche."], ['ivanka', "C'est pas toi qui l'as tué, Mercure. C'est eux. Répète-le jusqu'à ce que tu y croies. Je le répéterai avec toi."]];
        if (s === 'odile') return [['odile', "T'es venu pour moi. T'aurais pas dû."], ['?', "Au loin, la cabine du quai sonne longtemps sous la pluie. Personne ne décroche."], ['odile', "Bastien. Le monsieur à la casquette. Il venait réparer ma radio. Il la réparait jamais."]];
        const l = [['architecte', "Tu es venu pour moi."]];
        if (c2 === 'ivanka' && C().ivankaSauveeParLiq) l.push(['?', "Plus tard, aux Prébendes. Dans l'escalier, deux agents qui ne se relèveront pas, alignés comme pour un inventaire. Sur la porte, un post-it : « Position soldée. Je ne vous dois rien. M. V. »"], ['ivanka', "L'homme au manteau. Il est arrivé avant eux. Il a dit à Baba de fermer les yeux et de compter jusqu'à cent, comme un jeu."], ...(C().ivankaPartie ? [['ivanka', "Tu as choisi Bastien. C'est normal. C'est juste que je l'ai entendu, ton choix. Je pars avec Baba. Me cherche pas."]] : [['ivanka', "Tu as choisi Bastien. Tu m'avais dit la vérité dans la voiture. Ça compte plus que l'escalier. Je reste."]]));
        else if (c2 === 'ivanka') l.push(['?', "Plus tard, aux Prébendes, la porte est ouverte. Une tasse de café froid sur la table, une fissure en forme de Loire au plafond. Baba Rada est assise sur le lit. Ce soir, elle ne parle plus français."], ['architecte', "Ils prennent ce qu'on aime pour qu'on devienne comme eux. Ne leur donne pas ça aussi."]);
        else if (c2 === 'odile' && C().odileSauveeParSacha) l.push(['?', "Plus tard, cité Rabelais. L'escalier sent la poudre. Sur le palier, Sacha, assis par terre, un fusil sur les genoux. Odile lui fait un pansement avec une écharpe."], ['sacha', "Je t'avais dit. Le palier, c'est à moi."], ['odile', "Il saigne sur mon paillasson, ton copain. Rentrez, j'ai du thé. Il y a l'électricité, maintenant que je suis rachetée."]);
        else if (c2 === 'odile') l.push(['?', "Plus tard, cité Rabelais. La porte est fracturée, la machine à coudre renversée. Sur la table, un reçu : « Transfert au Centre Article 12 pour vérification de cote. Durée : indéterminée. »"], ['architecte', "Tu l'as rendue visible. C'est pour ça qu'ils l'ont trouvée. Ce n'est pas toi, c'est la machine. Mais c'est ton argent qui l'a allumée."]);
        else l.push(['mercure', "T'avais encore des choses à me dire. Je voulais pas que tu les emportes."]);
        return l;
      })
    ],
    recompense: { argent: 4000 },
    morale: 'Choisir qui sauver, c\'est choisir qui perdre. Le Marché fait ça toute la journée sans trembler. Toi, tu as tremblé. Et d\'autres ont agi sans te demander.'
  },
  {
    id: 'ennemi', meteo: 'pluie', titre: 'L\'ennemi de mon ennemi', chapitreNom: CH4, donneur: 'fantome', lieu: 'terrainVague', lettre: 'F', requis: ['personne'], resume: 'une alliance contre nature', aPied: true,
    etapes: [
      dialogue(() => lechSpare()
        ? [['?', "Un terrain vague sous le périphérique. Un homme en long manteau attend, appuyé sur une OPA noire."], ['liquidateur', "Le convoi du Président passe cette nuit, avenue de Grammont. Dans la limousine, la clé du Marché. Je veux ma revanche. Vous, vous voulez la clé."], ...(C().liquidateur === 'dialyse' ? [['liquidateur', "Lison a fait sa dialyse jeudi. Je vous ai dit que je vous dirais ce que vous avez acheté. C'est ça : je ne vous trahirai pas. Je n'ai jamais dit ça à personne."]] : []), { qui: 'mercure', question: 'Le Liquidateur tend la main.', cle: 'pacte', options: [{ t: 'Lui donner ta parole.', v: 'parole', effet: () => relation('architecte', -3), suite: [['liquidateur', "Une parole. Ça fait longtemps qu'on ne m'en avait pas donné une. D'habitude, on me donne des noms."]] }, { t: '« Je te dois rien. On verra après. »', v: 'rien', suite: [['liquidateur', "Honnête. C'est presque pire."]] }] }]
        : [['?', "Un terrain vague sous le périphérique. Le Courtier t'attend, trempé, sans parapluie, sans sourire."], ['courtier', "Ils ont gelé mon coffre à la banque. Moi qui n'ai même pas de compte. Je suis devenu un risque, Mercure. À mon âge."], ['courtier', "Le convoi du Président passe cette nuit. Dans la limousine, la clé du Marché. Je sais quand, je sais où. Tu sais tirer."], { qui: 'mercure', question: 'Le Courtier veut une part.', cle: 'pacte', options: [{ t: 'Le payer d\'avance : 5 000 €.', v: 'parole', effet: () => { payer(5000); relation('courtier', 25); }, suite: [['courtier', "Un client qui paie d'avance. Je vais pleurer."]] }, { t: 'Le menacer.', v: 'rien', effet: () => relation('courtier', -25), suite: [['courtier', "D'accord. D'accord. On est associés. Façon de parler."]] }] }]),
      code(() => { const qui = lechSpare() ? 'liquidateur' : 'courtier'; const p = creer({ qui, ou: 'terrainVague', dx: 20, faction: 'allie', arme: qui === 'liquidateur' ? 'pompe' : 'dissuasif', compagnon: true, pv: qui === 'liquidateur' ? 400 : 120 }); p.ia = { mode: 'compagnon' }; R.compagnons.allie = p; R.mission.entites = R.mission.entites.filter((x) => x !== p); }),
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
        // la dialyse payée lie le Liquidateur ; sinon, on ne tient que ce qu'on a promis
        const trahit = C().pacte !== 'parole' && !(allie && allie.type === 'liquidateur' && C().liquidateur === 'dialyse');
        if (!allie || !trahit) return;
        choix('trahi', true); choix('traitre', allie.type);
        allie.faction = 'ennemi'; allie.compagnon = false; allie.ia = { mode: 'combat', t: 0 }; delete R.compagnons.allie; R.mission.entites.push(allie); R.mission.traitre = allie;
        if (allie.type === 'liquidateur') { allie.pv = allie.pvMax = 500; allie.boss = true; allie.jamaisFuir = true; }
      }),
      dialogue(() => C().trahi ? (R.mission.traitre && R.mission.traitre.type === 'liquidateur' ? [['liquidateur', "Vous ne m'avez rien promis. Moi non plus. Donnez-moi la clé. Je la revends à la Tour, et Lison a une mutuelle à vie."]] : [['courtier', "Désolé, associé. La Tour paie mieux que toi. Elle paie toujours mieux. C'est pour ça qu'elle gagne."]]) : [['?', "Ton allié regarde la clé dans ta main. Il ne bouge pas. Il tient parole."]]),
      { type: 'eliminer', texte: 'Il t\'a trahi. Règle ça.', si: () => !!C().trahi, cibles: [], ciblesMission: (mm) => (mm.traitre ? [mm.traitre] : []), fuiteMax: 2000 },
      code(() => {}, (m) => !m.traitre || m.traitre.mort),
      code(() => { const a = R.compagnons.allie; if (a) { a.ia = { mode: 'aller', cible: lieux.terrainVague }; a.compagnon = false; delete R.compagnons.allie; } choix('allie', C().trahi ? null : (lechSpare() ? 'liquidateur' : 'courtier')); }),
      // l'acte de cession : sur le corps du Courtier, offert, ou à racheter
      dialogue(() => {
        if (C().traitre === 'courtier') { choix('cession', true); return [['?', "Dans la poche intérieure du Courtier, une enveloppe pliée en deux. L'acte de cession, il y a trois ans. Ta signature. Elle tremble un peu."]]; }
        if (C().allie === 'courtier' && C().pacte === 'parole') { choix('cession', true); return [['courtier', "Associé. Tu as tenu parole, ça ne m'était pas arrivé depuis 2011. J'ai un cadeau. L'original de la cession, avec ta jolie signature qui tremble."], ['courtier', "Je l'appelais ma retraite. Je préfère dormir. Ne me remercie pas, ça me rendrait sentimental."]]; }
        return [['?', "Le téléphone vibre. Le Courtier."], ['courtier', "Associé. J'ai dans mon coffre un papier qui te concerne : l'acte de cession, il y a trois ans, avec ta signature qui tremble. Le Président a une copie. Moi, j'ai l'original."], ['courtier', "Celui qui a la vraie signature décide de ce qu'on raconte. Dix mille. Prix d'ami. Je n'ai plus d'amis."], { qui: 'mercure', question: 'L\'original de ta signature. Dix mille euros.', cle: 'acte', options: [{ t: 'Le racheter : 10 000 €.', v: 'achete', effet: () => { payer(10000); choix('cession', true); }, suite: [['courtier', "Vendu. Je te le dépose au Garage, sous l'établi, entre deux radios mortes."]] }, { t: '« Garde-le. Ou brûle-le. Je m\'en fous. »', v: 'refuse', suite: [['courtier', "Personne ne s'en fout d'une signature, Mercure. Surtout pas ceux qui le disent."]] }] }];
      })
    ],
    recompense: { argent: 8000 },
    morale: () => C().trahi ? 'L\'ennemi de ton ennemi reste un homme qui calcule. Toi aussi, tu calcules, maintenant.' : 'Une parole tenue, dans cette ville, c\'est plus rare qu\'un ciel dégagé.'
  },

  /* ======================================================================
     CHAPITRE V : La chute du marché
     ====================================================================== */
  {
    id: 'blackMonday', meteo: 'averse', titre: 'Black Monday', chapitreNom: CH5, donneur: 'comptable', lieu: 'parvis', lettre: '$', requis: ['ennemi'], resume: 'aveugler le Marché',
    etapes: [
      dialogue([
        ['comptable', "La clé ouvre la Tour. Mais le Marché verra tout venir tant que ses relais tournent. Trois camions-relais, garés dans la ville."],
        ['comptable', "Détruis-les. Quatre minutes avant qu'il ne déplace sa mémoire. Pour une fois, la casse est remboursée."],
        ['radio', "Radio Dividende, flash : panne géante sur les marchés tourangeaux. Les feux rouges ne répondent plus, les distributeurs donnent des billets au hasard. Les analystes parlent de « lundi noir ». Nous sommes jeudi."]
      ], { sansBandes: true, enRoulant: true, distance: true }),
      code(() => { M.panneForcee = true; fixerMenace(3, { min: 3 }); }),
      { type: 'minuteur', duree: 240, echec: 'Le Marché a déplacé sa mémoire. Il a tout vu. Il t\'attend.' },
      { type: 'detruire', texte: 'Détruis les trois relais du Marché (camions blindés).', cibles: [{ t: [62, 84], ang: 0 }, { t: [205, 124], ang: 0 }, { t: [160, 56], ang: 0 }] },
      { type: 'stopMinuteur' },
      code(() => { MENACE.min = 0; if (ETAT.conscience.civils > 15 && ivankaLa()) { choix('ivankaPartie', true); notifier('Ivanka', 'J\'ai vu ce que tu fais aux gens dans la rue. Je pars avec Baba. Me cherche pas.', { de: 'Ivanka', duree: 9000 }); } }),
      { type: 'semer' }
    ],
    recompense: { argent: 6000 },
    morale: 'Il a suffi de trois camions pour aveugler la machine qui voit tout. Elle n\'était pas si intelligente. Juste partout.'
  },
  {
    id: 'retournement', meteo: 'brouillard', titre: 'Le grand retournement', chapitreNom: CH5, donneur: 'fantome', lieu: 'caveFantome', lettre: 'F', requis: ['blackMonday'], resume: 'la voix des cabines', aPied: true,
    etapes: [
      code(() => { R.mission.f = creer({ qui: 'fantome', ou: 'caveFantome', dx: 10, ia: { mode: 'immobile' } }); }),
      dialogue(() => {
        const l = [
          ['?', "Rive nord. Une cave creusée dans le tuffeau, là où on gardait le vin quand il y en avait. Des écrans récupérés, des câbles, une bouilloire. Au milieu, une femme de cinquante ans, pull troué, lunettes réparées au scotch."],
          ['fantome', "Hélène Garnier. Décédée il y a trois ans, d'après la préfecture. J'ai gardé l'avis. Il est encadré."],
          ['fantome', "Je chantais le deuxième couplet juste, moi. Toi tu montais trop tôt."],
          ['mercure', "Tu savais. Pour la signature."],
          ['fantome', "Depuis le premier matin. Le Courtier a fait passer le transfert par mes accès, pour que la signature d'un gamin de vingt-trois ans tienne. Bastien a cru que c'était moi. Je l'ai laissé croire. Il fallait que quelqu'un reste dehors pour regarder la machine marcher."],
          ['fantome', "La pluie, c'est Ciel Couvert. Des drones, de l'iodure d'argent, quatre millions par an. Il pleut quand le Marché prévoit que les gens pourraient sortir. Le premier vol, c'était le matin où tu as pris le train."]
        ];
        if (C().enregistrement) l.push(['?', "Elle appuie sur une touche. La voix de Bastien, enregistrée dans le garage la veille de l'enlèvement."], ['architecte', "Hélène. Si tu entends ça, c'est que tu avais raison de te cacher et que j'avais tort de te détester. L'article 9, c'est moi. Pas toi. Le reste, demande au gamin. Il dit toujours la vérité trop tard. Comme moi."]);
        else if (bastienVivant()) l.push(['fantome', "Bastien sait que je suis vivante. Je l'ai appelé hier. Il a pleuré dans une cabine. Je ne savais pas qu'on pouvait pleurer aussi fort dans une cabine."]);
        l.push(['fantome', "Demain soir, la Tour. Ce que tu feras là-haut, c'est ce que tu es. Pas ce que tu as fait."]);
        const options = [];
        if (peutDiffuser()) options.push({ t: 'Diffuser la mémoire du Marché sur DBV Radio. Les listes, les noms, la pluie.', v: 'diffuser' });
        options.push({ t: 'Faire sauter le Marché. Tout. Qu\'il ne reste rien à lire.', v: 'bruler' });
        if (C().president === 'ecoute') options.push({ t: 'Prendre la place du Président. Faire tourner la machine pour nous.', v: 'racheter' });
        options.push({ t: 'Y aller seul, ce soir. Sans plan. Sans personne.', v: 'seul' });
        if (registrePossible()) options.push({ t: 'Tout ouvrir. Le code, les cotes, la pluie, les noms. Et ma signature en premier.', v: 'ouvrir' });
        if (!peutDiffuser()) l.push(['fantome', "Pour la radio, il faudrait quelqu'un qui tienne l'émetteur. Il ne reste plus personne pour ça. Tu as vu ce qu'il reste."]);
        l.push({ qui: 'mercure', question: 'La dernière nuit. Ce que tu feras dans la Tour.', cle: 'plan', options });
        l.push(() => ({
          diffuser: [['fantome', "Une émission. Pour une fois, la radio servira à quelque chose. Je préviens ceux qui restent."], ...(C().odile === 'cachee' || C().odileSauveeParSacha ? [['fantome', "Ta mère sera au micro. Elle a insisté. Elle a une belle voix pour les listes."]] : [])],
          bruler: [['fantome', "Tout brûler. Les dialyses aussi sont branchées dessus. Je préviens ceux qui voudront encore venir."]],
          racheter: [['fantome', "Tu veux t'asseoir à sa place. Je ne te juge pas. Je te regarde. C'est pire."]],
          seul: [['fantome', "Mercure. Non. Mercure ?"]],
          ouvrir: [['fantome', "..."], ['fantome', "C'est ce que je voulais il y a trois ans. Un code que tout le monde peut lire et que personne ne possède. Tu sais ce que le Marché fera, quand ta signature sera en haut de la première page ?"], ['mercure', "Il me notera."], ['fantome', "Zéro. Comme moi. Bienvenue chez les morts, Mercure. On a de la place."]]
        }[C().plan] || []));
        return l;
      })
    ],
    recompense: { argent: 0 },
    morale: 'Ce n\'est jamais un homme qui tient la ville. C\'est ce que les hommes ont accepté de ne plus regarder.'
  },
  {
    id: 'derniereCotation', meteo: 'orage', titre: 'La dernière cotation', chapitreNom: CH5, donneur: 'fantome', lieu: 'esplanade', lettre: '!', requis: ['retournement'], resume: 'la Tour Indice',
    etapes: [
      dialogue(() => {
        const l = [['?', "Esplanade du Dividende. Le bandeau de cotation défile : MERCURE -100 %. Il pleut en biais, comme si la pluie aussi voulait voir."]];
        if (C().plan === 'seul') return l.concat([['mercure', "Personne. Juste moi et leur tour."]]);
        if (bastienVivant()) l.push(['architecte', "J'ai écrit la porte d'entrée. Je sais où elle grince. Et je sais ce que je ferai là-haut, si tu me laisses le clavier."]);
        if (ivankaLa()) l.push(['ivanka', "Je laisse tourner le moteur. Tu sors, tu sautes. Et tu sors, Mercure. C'est pas une question."]);
        if (sachaLa()) l.push(['sacha', "La porte de service. Je te l'avais dit. Je paie toujours mes dettes, c'est mon problème."]);
        if (C().allie === 'liquidateur') l.push(['liquidateur', "J'ai encore deux ou trois écritures à passer, là-haut."]);
        if (C().allie === 'courtier') l.push(['courtier', "Je ne tire pas bien. Je connais les codes des ascenseurs. Tout se négocie, même un étage."]);
        if (C().plan === 'diffuser' && (C().odile === 'cachee' || C().odileSauveeParSacha)) l.push(['?', "Dans la cuisine de Baba Rada, Odile ajuste un casque trop grand. Devant elle, la liste du 15, page 9."]);
        if (l.length === 1) l.push(['mercure', "Personne. Bon."]);
        return l;
      }),
      code(() => {
        if (C().plan !== 'seul') {
          if (bastienVivant()) { const p = creer({ qui: 'architecte', ou: 'esplanade', dx: -20 }); p.ia = { mode: 'compagnon' }; R.compagnons.architecte = p; R.mission.entites = R.mission.entites.filter((x) => x !== p); }
          if (C().allie === 'liquidateur') { const p = creer({ qui: 'liquidateur', ou: 'esplanade', dx: 20, faction: 'allie', compagnon: true, pv: 400 }); p.ia = { mode: 'compagnon' }; R.compagnons.allie = p; R.mission.entites = R.mission.entites.filter((x) => x !== p); }
        }
        fixerMenace(5, { min: 4 });
      }),
      { type: 'aller', cible: 'tourIndice', texte: 'Entre dans la Tour Indice.', rayon: 40, aPied: true },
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
        if (plan === 'seul') return [['?', "Mercure est à terre, dans le hall de marbre. Le sang se mélange à l'eau de pluie sous ses semelles."], ['president', "Seul. Les gens comme vous finissent toujours seuls. Ce n'est pas une morale, c'est une statistique."], ['president', "Vous savez ce qui vous fait tomber ? Pas nous. Vous ne supportez pas d'avoir besoin de quelqu'un."], ['?', "Un dernier coup de feu. Puis la pluie, seule."]];
        const l = [
          ['president', "Le dernier étage. Le Marché est là, derrière cette vitre. On dirait un réfrigérateur. Tout le monde est déçu."],
          ['president', "Regardez ma cote, en haut à droite : 341. Dans un mois, ma propre machine me dépréciera. Vous voyez ? Elle est juste."]
        ];
        if (plan === 'diffuser') l.push(['mercure', "On va pas la casser. On va la faire parler. En direct, sur DBV Radio. Toutes les listes, tous les noms, toutes les nuits de pluie."], ['president', "Personne n'écoute la radio."], ['mercure', "Ce soir, si. Il pleut. Ils sont tous chez eux."], { qui: 'mercure', question: 'Le micro est ouvert. Dans le dossier de la cession, il y a ta signature.', cle: 'aveuAntenne', options: [{ t: 'Lire aussi ta signature. Ton nom en premier.', v: true, suite: [['mercure', "Bonsoir Tours. Avant les quatre cent douze noms, il y en a un. Le mien. Il y a trois ans, j'ai signé."]] }, { t: 'Lire les autres. Le tien, une autre fois.', v: false, suite: [['mercure', "Bonsoir Tours. Voilà ce qu'ils savent de vous."]] }] });
        if (plan === 'ouvrir') l.push(['mercure', "Ouvre-le."], ['president', "Pardon ?"], ['mercure', "Tout. Le code, les cotes, les calculs, ceux qui l'ont écrit, celui qui l'a vendu. Lisible par n'importe qui. À personne."], ['president', "Vous savez ce que ça fera, pour vous ?"], ['mercure', "Oui."], ['president', "..."], ['president', "Alors je vous laisse le clavier. C'est la première fois que quelqu'un me surprend depuis trois ans."]);
        if (plan === 'bruler') l.push(['mercure', "J'ai pas de discours. J'ai un RPG."], ['president', "Les dialyses, les retraites, les feux rouges. Tout est branché dessus."], ['mercure', "Alors fallait pas tout brancher dessus."]);
        if (plan === 'racheter') l.push(['mercure', "Lève-toi. C'est mon fauteuil."], ['president', "Avec plaisir. Au bout d'une semaine, vous lirez les tableaux, vous aussi. Et les tableaux vous diront : continue."]);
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
    morale: () => ({ article15: 'Une vie vaut ce que d\'autres risquent pour elle. Il manquait la tienne.', aube: 'Tu as dit ton prix à voix haute. C\'est la seule façon de cesser d\'en avoir un.', krachSang: 'Ils ont entendu la vérité. Ils ont vu qui la disait.', krach: 'Plus rien n\'a de prix. Plus rien n\'est protégé.', rachat: 'Tu lis les tableaux. Ils disent : continue.', liquide: 'Une ligne dans un bilan.', registre: 'Zéro. Comme tout le monde. C\'est la seule cote juste.' }[C().finCle] || '')
  }
];

// la liquidation : Montaigu-Sablier tombe à genoux, et il reconnaît quelqu'un
bus.on('agenou', ({ p: cible }) => {
  if (!R.mission || R.mission.def.id !== 'liquidation' || cible.nom !== 'Montaigu-Sablier' || cible.supplie || cible.mort) return;
  cible.supplie = true; cible.invulnerable = true; cible.ia = { mode: 'immobile' };
  parler([
    ['sablier', "Attendez. Attendez ! Vingt mille, en liquide, dans le coffre. Le triple de ce qu'on vous paie. Prenez-les. Prenez la voiture."],
    ['sablier', "...Attendez. Je vous connais. Le garçon. Le garçon de la signature, il y a trois ans, au sixième étage. Vous aviez un sweat. Vous avez demandé si on pouvait payer en deux fois."],
    ['mercure', "Ferme-la."],
    ['sablier', "Je ne dirai rien ! Je pars à Genève ce soir. Dites qu'ils m'ont tué. Personne ne vérifie, à la Cote. On ne vérifie que les pauvres."],
    { qui: 'mercure', question: 'Montaigu-Sablier, à genoux sur les pavés mouillés de Plumereau. Vingt mille euros. Ta mère en coûte douze.', cle: 'sablier', options: [
      { t: 'Prendre les vingt mille. Le laisser partir.', v: 'paye', effet: () => { cible.genou = 0; cible.agenou = false; cible.epargne = true; cible.invulnerable = false; cible.faction = 'neutre'; cible.ia = { mode: 'fuit', t: 60, danger: M.joueur }; ETAT.conscience.epargnes++; } },
      { t: 'Le contrat, c\'est le contrat.', v: 'tue', effet: () => { cible.genou = 0; cible.invulnerable = false; tuer(cible, M.joueur, 'balle'); } }
    ] }
  ]);
});

/* ======================================================================
   Contrats du Courtier : quatre visages du système, et quelqu'un qui en parle après
   ====================================================================== */
const apresContrat = (texte) => () => { ETAT.conscience.cibles++; differer(4, () => { const de = ivankaLa() && fait('depanneuse') ? 'Ivanka' : 'Radio Dividende'; notifier(de, texte[de === 'Ivanka' ? 0 : 1], { de, duree: 8000 }); }); };
export const CONTRATS = [
  {
    id: 'cHuissier', titre: 'L\'huissier de nuit', lieu: { t: [226, 95] }, requis: ['horsbilan'], prime: 2500, resume: 'Gérald Bonnefoy-Dettes expulse des familles à 3 h du matin.',
    etapes: [
      dialogue([['courtier', "Gérald Bonnefoy-Dettes. Huissier privatisé. Il expulse à 3 h du matin, parce que la nuit, les voisins ne filment pas."], ['courtier', "Ce soir, rue de la Fuye. Une mère, trois gosses, un frigo sur le trottoir. Le client, c'est la grand-mère. Elle a payé en pièces de deux euros."]], { sansBandes: true, enRoulant: true, distance: true }),
      { type: 'eliminer', texte: 'Liquide l\'huissier avant qu\'il ne finisse sa nuit.', cibles: [{ qui: 'civil', nom: 'Bonnefoy-Dettes', look: 'courtier', t: [226, 95], pv: 70, ia: { mode: 'cible', vue: 80 } }], gardes: [{ qui: 'garde', t: [224, 93] }, { qui: 'garde', t: [228, 97] }], vehicules: [{ type: 'notable', t: [226, 100], pour: 0, ang: Math.PI / 2 }] }
    ],
    recompense: { argent: 2500 }, apres: apresContrat(["L'huissier de la rue de la Fuye. C'était toi ? Le frigo est remonté au troisième. Je sais pas si je dois te remercier. Je le fais pas.", "Un officier ministériel retrouvé mort rue de la Fuye. Son remplaçant prend ses fonctions demain, à 3 h."]),
    morale: 'Le frigo est remonté au troisième. La grand-mère a payé en pièces. Son remplaçant commence demain.'
  },
  {
    id: 'cOffshore', titre: 'Maître Clara Offshore', lieu: 'laverieEst', requis: ['liquidation'], prime: 4000, resume: 'La fiscaliste qui a mis l\'hôpital aux Caïmans.',
    etapes: [
      dialogue([['courtier', "Maître Clara Offshore. Elle a domicilié l'hôpital de Tours aux Caïmans, la maternité au Delaware, et sa conscience nulle part."], ['courtier', "Elle blanchit ses propres notes de frais à la Laverie Offshore, côté est. Elle a des gardes. Surtout, elle a un excellent avocat : elle-même."]], { sansBandes: true, enRoulant: true, distance: true }),
      { type: 'eliminer', texte: 'Maître Offshore, à la Laverie. Ses gardes sont armés.', cibles: [{ qui: 'civil', nom: 'Clara Offshore', look: 'president', lookPatch: 1, lieu: 'laverieEst', pv: 80, ia: { mode: 'cible', vue: 100, cri: 'cible' } }], gardes: [{ qui: 'gardeLourd', lieu: 'laverieEst', dx: -30 }, { qui: 'garde', lieu: 'laverieEst', dx: 30 }, { qui: 'garde', lieu: 'laverieEst', dy: -40 }], vehicules: [{ type: 'goldenboy', lieu: 'laverieEst', dy: -80, pour: 0 }] }
    ],
    recompense: { argent: 4000 }, apres: apresContrat(["La fiscaliste de la Laverie. La maternité est toujours au Delaware. Tu sais qu'on peut pas tuer un montage fiscal ?", "Disparition de Maître Offshore : sa succession, domiciliée aux Caïmans, ne sera pas imposée."]),
    morale: 'Sa succession est domiciliée aux Caïmans. L\'État ne touchera rien. Elle aurait adoré.'
  },
  {
    id: 'cBaron', titre: 'Le Baron du Logement', lieu: 'squat', requis: ['assemblee'], prime: 5000, resume: '400 appartements insalubres, une montre en or, aucun remords.',
    etapes: [
      dialogue([['courtier', "Le Baron du Logement. Quatre cents taudis, neuf cents euros les neuf mètres carrés, champignons offerts."], ['courtier', "Il vient au Squat ce soir avec ses gros bras, récupérer « son » immeuble. Les squatteurs ont mis l'argent en commun pour la prime. C'est la prime la plus sale et la plus propre que j'aie jamais vue."]], { sansBandes: true, enRoulant: true, distance: true }),
      { type: 'eliminer', texte: 'Le Baron et sa milice privée, au Squat.', cibles: [{ qui: 'civil', nom: 'Le Baron', look: 'courtier', lieu: 'squat', pv: 100, ia: { mode: 'cible', vue: 90 } }], gardes: [{ qui: 'gardeLourd', lieu: 'squat', dx: -20, dy: 20 }, { qui: 'garde', lieu: 'squat', dx: 25 }, { qui: 'garde', lieu: 'squat', dx: -35 }, { qui: 'garde', lieu: 'squat', dy: 35 }] }
    ],
    recompense: { argent: 5000 }, apres: () => { apresContrat(["Le Baron. Les squatteurs ont repeint la façade en vert. Je suis passée. J'ai pas su quoi penser, alors j'ai aidé à peindre.", "Le patrimoine du Baron passe à Prébendes Patrimoine. Les loyers sont maintenus."])(); relation('ivanka', 4); },
    morale: 'Les squatteurs ont repeint la façade en vert. Ça ne durera pas. Ça a eu lieu.'
  },
  {
    id: 'cKevin', titre: 'Kevin Disruptif', lieu: 'plumereau', requis: ['tooBig'], prime: 3500, resume: 'Le fondateur de « Crack-as-a-Service ».',
    etapes: [
      dialogue([['courtier', "Kevin Disruptif. Vingt-six ans. Une appli qui livre du crack en vingt minutes, avec notation des livreurs."], ['courtier', "Il a levé douze millions. Il fête ça à Plumereau en trottinette. Le client, c'est une mère du Sanitas. Elle n'a pas laissé de note."]], { sansBandes: true, enRoulant: true, distance: true }),
      { type: 'eliminer', texte: 'Kevin Disruptif, place Plumereau. Il ne marche jamais, il glisse.', cibles: [{ qui: 'civil', nom: 'Kevin Disruptif', typeCivil: 'fetard', ou: 'plumereau', dx: -10, pv: 50, ia: { mode: 'cible', vue: 60 }, vitesse: 90 }], gardes: [{ qui: 'garde', ou: 'plumereau', dx: 20, dy: 10 }] }
    ],
    recompense: { argent: 3500 }, apres: apresContrat(["Le gamin à la trottinette. L'appli marche encore. Ils l'ont rachetée ce matin. Elle livre en quinze minutes, maintenant.", "Mort d'un entrepreneur à Plumereau. Son application, rachetée par un fonds, améliore ses délais de livraison."]),
    morale: 'L\'appli a été rachetée le lendemain par un fonds. Elle livre maintenant en quinze minutes.'
  }
];

/* ======================================================================
   Ivanka : sa vie, ses rendez-vous. Elle accepte, refuse ou part selon ce qu'elle a vu de toi
   ====================================================================== */
export const IVANKA = {
  rendezVous: [
    {
      id: 'rdv1', meteo: 'sec', titre: 'Un café à 4 h 15', lieu: { t: [118, 29] }, requis: ['depanneuse'], resume: 'sur le quai, sous le pont Wilson',
      // menacée à la fourrière, elle ne vient que si elle a entendu dire que tu aides les gens
      condition: () => C().ivanka1 !== 'menace' || ETAT.conscience.aumones >= 3,
      etapes: [
        code(() => { R.mission.iv = creer({ qui: 'ivanka', t: [116, 29], faction: 'civil', ia: { mode: 'immobile' }, arme: null }); }),
        dialogue(() => [
          ['?', "Le quai, à 4 h 15. Il ne pleut pas. Deux gobelets en carton. La Loire avance dans le noir comme une rumeur."],
          ...(C().ivanka1 === 'menace' ? [['ivanka', "J'ai entendu parler de toi. Un type qui donne des pièces aux gens qui dorment dehors. Je voulais voir si c'était le même que celui de la fourrière. Je suis toujours pas sûre."]] : []),
          ['ivanka', "Tu sais pourquoi j'aime 4 h 15 ? C'est l'heure où les riches dorment et où les pauvres ne dorment pas encore. Cinq minutes par nuit, la ville est à nous. Le Marché recalcule tout le monde à cette heure-là. Pendant qu'il compte, personne ne regarde."],
          ['mercure', "Et après ?"],
          ['ivanka', "Après, j'enlève des voitures. Le jour, à des gens qui vont rater leur boulot à cause de moi. La nuit, à des gens qu'on va expulser, pour que l'huissier ne les trouve pas. Le jour me paie la nuit."],
          ['ivanka', "Baba dit que je suis une voleuse qui rend. Elle dit que c'est le pire genre : on ne sait jamais de quel côté se mettre."],
          { qui: 'ivanka', question: 'Elle te regarde par-dessus son gobelet.', cle: 'rdv1', options: [
            { t: '« T\'as besoin d\'un chauffeur, pour la nuit ? »', v: 'recrute', effet: () => relation('ivanka', 8), suite: [['ivanka', "Un chauffeur qui vole des voitures pour en cacher d'autres. Ma grand-mère serait fière. Elle braquait des bureaux de poste, en Bulgarie. Elle dit que c'était politique."]] },
            { t: '« Moi aussi, je regarde des plafonds. »', v: 'tendre', effet: () => relation('ivanka', 14), suite: [['ivanka', "Le tien a des fissures ? Le mien en a une en forme de Loire. Je l'appelle Loire. J'ai pas beaucoup d'imagination la nuit."]] },
            { t: 'Ne rien dire. Boire le café.', v: 'silence', effet: () => relation('ivanka', 10), suite: [['ivanka', "T'es le premier type qui sait se taire au bon moment. Me fais pas regretter de l'avoir remarqué."]] }
          ] }
        ])
      ],
      recompense: { argent: 0 }, morale: 'Cinq minutes par nuit où la ville vous appartient. Certains en font une vie.'
    },
    {
      id: 'rdv2', meteo: 'nuageux', titre: 'La virée', lieu: 'appartPorte', requis: ['rdv1', 'liquidation'], resume: 'elle veut voir la Tour de près',
      condition: () => ivankaLa(),
      etapes: [
        dialogue([['ivanka', "Ce soir, tu conduis. Emmène-moi voir la Tour Indice de près. Je veux voir à quoi ressemble ce qui nous écrase."]], { sansBandes: true, enRoulant: true, distance: true }),
        { type: 'compagnon', qui: 'ivanka' },
        { type: 'voiture' },
        { type: 'aller', cible: 'esplanade', texte: 'Emmène Ivanka sur l\'esplanade du Dividende.', vehicule: true, rayon: 60 },
        dialogue(() => [
          ['ivanka', "C'est ça ? Une tour en verre et un taureau en bronze ?"],
          ['ivanka', "Je pensais que ce serait plus... méchant. C'est juste moche et cher."],
          ['mercure', "C'est ça, le mal. Moche et cher."],
          ...(C().sablier === 'paye' ? [['ivanka', "Le banquier de Plumereau. On dit que quelqu'un l'a laissé partir contre vingt mille. Tu sais ce que je pense de ça ? Moi non plus. Ça dépend de ce que t'as fait des vingt mille."]] : []),
          ['ivanka', "Mercure. J'ai un appartement aux Prébendes, une fissure en forme de Loire et un lit trop grand. Toi, tu dors sur un canapé de garage avec un ressort dans le rein."],
          { qui: 'ivanka', question: 'Elle ne te regarde pas. Elle regarde la tour.', cle: 'vivreIvanka', options: [
            { t: 'Emménager chez elle.', v: true, effet: () => { relation('ivanka', 20); ETAT.logement = 'prebendes'; ETAT.loyer = 300; }, suite: [['ivanka', "Le loyer, on partage. Les armes restent dans la voiture. Et tu enlèves tes chaussures."], ['mercure', "Même quand on tire sur la porte ?"], ['ivanka', "Surtout quand on tire sur la porte. Le parquet est d'origine."]] },
            { t: '« Pas maintenant. Pas avec ce qui arrive. »', v: false, effet: () => relation('ivanka', -5), suite: [['ivanka', "Rien n'arrive jamais maintenant, avec toi. C'est ton problème. Ramène-moi."]] }
          ] }
        ]),
        { type: 'aller', cible: 'appartPorte', texte: 'Ramène Ivanka aux Prébendes.', vehicule: true, rayon: 40 },
        { type: 'compagnon', qui: 'ivanka', part: true, vers: 'appartIvanka' }
      ],
      recompense: { argent: 0 }, morale: () => C().vivreIvanka ? 'Un lit trop grand, une fissure en forme de Loire, et quelqu\'un qui t\'attend. Dans cette ville, c\'est une fortune.' : 'Tu as dit plus tard. Plus tard, c\'est l\'endroit préféré des gens qui ont peur.'
    },
    {
      id: 'rdv3', meteo: 'averse', titre: 'La voiture à l\'arrêt', lieu: 'appartPorte', requis: ['rdv2', 'conseil'], resume: 'parler, moteur coupé',
      condition: () => ivankaLa(),
      etapes: [
        { type: 'voiture', texte: 'Prends une voiture et passe la chercher aux Prébendes.' },
        { type: 'aller', cible: 'appartPorte', texte: 'Les Prébendes. Elle t\'attend en bas.', vehicule: true, rayon: 40, lent: true },
        dialogue(() => [
          ['?', "Une voiture à l'arrêt devant les Prébendes, moteur coupé. La pluie sur le pare-brise fait des rivières qui ne vont nulle part. Ivanka ne descend pas. Elle n'a pas envie de monter non plus."],
          ['ivanka', "Baba a fait des tomates farcies avec des tomates qui n'ont pas mûri. C'était dégueulasse. On a tout mangé."],
          ['ivanka', "La manif des parapluies, c'est dans trois semaines. J'ai trois cents personnes. Le Marché fera pleuvoir, évidemment. On aura des parapluies. Ils n'ont pas prévu ça. Ils prévoient tout sauf les choses bêtes."],
          ['ivanka', "La radio a dit « ancien président de l'association ». Toute la cité le savait. Moi pas."],
          ['ivanka', "Qu'est-ce que t'as fait, Mercure ? À Lille. Et avant."],
          { qui: 'mercure', question: 'Elle regarde la pluie sur le pare-brise. Pas toi.', cle: 'aveuIvanka', options: [
            { t: 'Tout lui dire. La signature, l\'argent, Lille.', v: 'dit', suite: [['mercure', "J'ai vendu le Registre. Soixante mille et la dette de ma mère. Après, je suis allé à Lille récupérer l'argent des gens pour une agence. Je frappais trois coups. Comme les huissiers."], ['?', "Elle ouvre la portière. Elle sort sous la pluie. Elle marche jusqu'au bout de la rue, puis elle revient, trempée, et elle remonte."], ['ivanka', "Tu dis la vérité comme on vomit. Ça soulage et c'est moche."], ['ivanka', "Je reste. Pas pour toi. Pour voir ce que tu vas en faire."]] },
            { t: '« Du recouvrement. Rien d\'intéressant. »', v: 'ment', suite: [['ivanka', "Du recouvrement. D'accord."], ['?', "Elle descend. Elle ne claque pas la portière. C'est pire."]] },
            { t: 'Ne rien dire. Rallumer le moteur.', v: 'tait', suite: [['ivanka', "Tu sais ce que dit Baba ? Qu'un homme qui se tait a toujours quelque chose à vendre. Je lui ai dit que tu avais déjà vendu. Elle a rigolé. Moi pas."]] }
          ] }
        ])
      ],
      recompense: { argent: 0 }, morale: () => ({ dit: 'Elle est sortie sous la pluie, et elle est revenue. Les gens qui reviennent, on ne les mérite pas. On les garde.', ment: 'Elle n\'a pas claqué la portière. Tu entendras longtemps ce silence-là.', tait: 'Le moteur a redémarré. Elle n\'a pas posé d\'autre question. Elle les gardera pour plus tard.' }[C().aveuIvanka] || '')
    }
  ]
};

/* ======================================================================
   La rue : ce qu'on se dit en voiture (en fonction de ce qu'on a fait), les cabines, le garage
   ====================================================================== */
export const RUE = {
  trajet: {
    architecte: [
      { l: [['architecte', "Tu conduis comme tu parles. Trop vite et sans regarder."], ['mercure', "Et toi tu parles comme tu conduis. Jamais."]] },
      { l: [['architecte', "Quarante et une caméras depuis le garage."], ['mercure', "Et combien marchent ?"], ['architecte', "Toutes. Ce sont les gens qui ne marchent plus."]] },
      { l: [['mercure', "Pourquoi DBV ?"], ['architecte', "Débrouillez-vous. Article 15. Le seul article de loi qui a jamais été appliqué à tout le monde."]] },
      { l: [['architecte', "Arrête de sourire quand tu dérapes."], ['mercure', "Je souris pas."], ['architecte', "Je t'entends sourire."]] },
      { l: [['architecte', "Le banquier de Plumereau. Tu l'as laissé partir avec ses vingt mille."], ['mercure', "Ses vingt mille sont dans ma poche."], ['architecte', "C'est ce que je dis."]], si: () => C().sablier === 'paye' },
      { l: [['architecte', "Ta mère. Le rachat. T'as payé avec quoi ?"], ['mercure', "Avec de l'argent."], ['architecte', "Il n'y a que ça, de l'argent. C'est tout le problème."]], si: () => C().odile === 'rachetee' },
      { l: [['architecte', "Sacha..."], ['mercure', "Change de sujet."], ['architecte', "D'accord."], ['?', "Il ne change pas de sujet. Il se tait."]], si: () => !!C().sacha },
      { l: [['architecte', "Tu me l'as dit, sur le canapé. Je t'en veux toujours. Mais je t'en veux en face. C'est mieux que dans le dos."]], si: () => C().aveuBastien === 'dit' },
      { l: [['mercure', "T'as déjà été heureux, toi ?"], ['architecte', "Une fois. Un programme a compilé du premier coup. J'ai pleuré. Hélène s'est moquée de moi pendant un an."]], si: () => fait('deuxCerveaux') },
      { l: [['architecte', "Si je meurs, tu effaces le disque du garage. Le gris. Pas le noir."], ['mercure', "Et y a quoi sur le noir ?"], ['architecte', "Des photos du local, à Rabelais. Ta mère qui coud les banderoles. Toi à dix-sept ans, avec un micro trop grand. Garde-les."]] }
    ],
    ivanka: [
      { l: [['ivanka', "Tourne à gauche. Non, ton autre gauche. T'as volé ce permis aussi ?"]] },
      { l: [['ivanka', "Baba dit : un homme qui roule vite a peur d'arriver."], ['mercure', "Et un homme qui roule lentement ?"], ['ivanka', "A peur de partir. Elle a réponse à tout. Sauf au cancer, mais elle l'a eu quand même, elle a gagné."]] },
      { l: [['ivanka', "Tu crois qu'il fait beau quelque part ?"], ['mercure', "À Joué. Ma mère dit qu'il fait beau à Joué."], ['ivanka', "C'est vrai. J'y suis née. Il fait beau à Joué et personne ne sait pourquoi."]] },
      { l: [['ivanka', "Si tu tues encore un passant devant moi, je descends. Je te préviens une fois."]], si: () => ETAT.conscience.civils > 3 },
      { l: [['ivanka', "Ta mère m'a appris un point de couture. Le point de chausson. Elle dit que c'est le seul qui tient sous la pluie."]], si: () => C().odile === 'cachee' },
      { l: [['ivanka', "Le banquier. Tu l'as tué ou tu l'as laissé payer ?"], ['mercure', "Ça change quoi ?"], ['ivanka', "Ça change ce que j'ai dans ma voiture."]], si: () => !!C().sablier },
      { l: [['ivanka', "Sacha avait une mère. Toi aussi. Moi j'ai une grand-mère. Le Marché a juste à choisir laquelle il prend en premier."]], si: () => !!C().sacha },
      { l: [['ivanka', "J'ai rêvé qu'on avait une maison. Pas grande. Avec un ciel au-dessus."], ['mercure', "Un ciel ?"], ['ivanka', "Bleu. Je sais, c'est con."]], si: () => !!C().vivreIvanka },
      { l: [['ivanka', "Arrête de regarder tes rétros comme si le CAC 40 allait apparaître dedans."], ['mercure', "Il apparaît toujours dedans."]] }
    ]
  },
  cabines: [
    [['fantome', "Il pleut quand ils ont peur que vous sortiez. Prends le calendrier des expulsions et le bulletin météo. Pose-les l'un sur l'autre."]],
    [['fantome', "Le deuxième couplet. « Survivez pour vous débrouiller. » Tu montes trop tôt sur « débrouiller ». Toujours."]],
    [['fantome', "Le Courtier garde tout. Les montres, les dettes, les papiers. Surtout les papiers."]],
    [['fantome', "Sous le pont Wilson, le Prophète lit la Bourse pour savoir s'il va pleuvoir. Il a raison neuf fois sur dix. La dixième, c'est une panne de drone."]],
    [['fantome', "Ta mère a quelque chose à moi. Elle te le donnera quand tu auras posé les bonnes questions."]],
    [['fantome', "La Casse à Dédé, à l'ouest, rachète tout ce qui roule. Même ce qui n'est pas à toi. Surtout ça."]]
  ],
  // ce que dit Bastien quand on passe au garage sans mission : ça change avec l'histoire
  get archiQg() {
    const l = [
      [['architecte', "Il y a des munitions sur l'établi. Elles se paient. Tout se paie, c'est leur règle. On la retournera contre eux."]],
      [['architecte', "Le téléphone, T. Les missions, les contrats, la boutique du Comptable. Et la conscience. Regarde-la de temps en temps, elle te regarde aussi."]],
      [['architecte', "La radio de ta mère. Une lampe grillée. Je la répare la semaine prochaine. Ça fait deux ans que je dis la semaine prochaine. Elle aime bien que je passe."]]
    ];
    if (!fait('canape')) l.push([['architecte', "Tu dors sur le canapé ? Le ressort de gauche, c'est le mien. Je l'ai sculpté pendant trois ans."]]);
    if (fait('depanneuse') && ivankaLa()) l.push([['architecte', "La fille de la fourrière. Ivanka. Garde-la loin de tout ça. Ou près de toi. Mais décide."]]);
    if (fait('assemblee')) l.push([['architecte', "Ciel Couvert. Quatre millions la pluie. Je les ai entendus voter ça comme on vote un parking."]]);
    if (C().aveuBastien === 'dit') l.push([['architecte', "Je repense à Hélène. À ce que je lui ai dit, dans ma tête, pendant trois ans. On devrait pouvoir s'excuser auprès des morts. Ils ont le temps d'écouter."]]);
    if (C().odile === 'cachee') l.push([['architecte', "Ta mère m'a appelé de chez la grand-mère d'Ivanka. Elle a une radio qui marche. Elle dit que c'est la première fois en trois ans qu'elle entend les infos sans moi."]]);
    if (C().sacha === 'tue') l.push([['architecte', "Malika est passée au garage. Elle n'a rien dit. Elle a posé une boîte de gâteaux sur l'établi et elle est repartie. Je sais pas ce que ça voulait dire. Je les ai pas mangés."]]);
    return l;
  },
  // ce que Bastien raconte du passé, un souvenir par soirée, dans l'ordre où le joueur peut l'entendre
  get souvenirs() {
    const c = C();
    return [
      { id: 'local', si: () => fait('arrivee'), lignes: [
        ['architecte', "Le local de Rabelais, il y a onze ans. Un radiateur sur deux, une machine à café qu'Hélène réparait avec un trombone."],
        ['architecte', "Toi, t'avais dix-sept ans. Tu faisais l'atelier rap du jeudi et tu piquais les feutres de l'atelier dessin. Tu crois que je l'ai pas vu ? Tout le monde l'a vu. On trouvait ça bon signe. Un gamin qui vole des feutres, il a quelque chose à écrire."]] },
      { id: 'registre', si: () => fait('dividende'), lignes: [
        ['architecte', "Au début, le Registre, c'était un cahier. Qui doit quoi à qui, dans l'escalier. Deux cents euros pour un loyer, quatre-vingts pour des lunettes."],
        ['architecte', "La cote mesurait ce qu'on avait rendu, ce qu'on avait donné, et le temps passé pour les autres. Le temps, gamin. On comptait le temps qu'on donnait. Personne fait ça. Personne l'a jamais fait."],
        ['mercure', "Et maintenant ?"],
        ['architecte', "Maintenant ils ont gardé les colonnes. Ils ont juste changé le verbe."]] },
      { id: 'hymne', si: () => fait('canape'), lignes: [
        ['architecte', "Tu as écrit Article 15 en une nuit, sur le capot du camion de Sacha. Hélène l'a mis en sonnerie sur son téléphone. Je l'entends encore quand un portable sonne dans le bus."],
        ['mercure', "Je chante plus."],
        ['architecte', "Tu fredonnes. Faux, toujours au même endroit, le deuxième couplet. C'est comme ça que je sais que t'es pas complètement parti."]] },
      { id: 'helene', si: () => fait('mainInvisible') && !fait('chambre15'), lignes: [
        ['architecte', "Hélène écrivait la nuit, avec des mitaines, parce que le local était pas chauffé. Elle disait qu'un système qu'on peut pas lire peut pas être juste."],
        ['architecte', "Et puis elle a..."],
        ['?', "Il ne finit pas. Il ne finit jamais, sur Hélène. Toi, tu sais qu'elle n'a rien vendu. Tu sais qui a signé. Tu ne dis rien. La pluie tape sur la tôle à ta place."]] },
      { id: 'sacha', si: () => fait('quinze'), lignes: [
        ['architecte', "Sacha conduisait le camion de l'asso. Il chantait faux exprès pour faire rire ta mère dans l'escalier."],
        ['architecte', "Il passe plus. Il a une voiture neuve, une berline grise, garée en bas de la tour 4. À Rabelais, une voiture neuve, je me méfie. Je me méfie de moi de me méfier. Mais je me méfie."]] },
      { id: 'gardefou', si: () => fait('quinze') && !fait('chambre15'), lignes: [
        ['architecte', "Il y a six ans, des types ont vidé la caisse commune. Trois mille euros. Pour nous c'était la fin du monde."],
        ['architecte', "Après, il a fallu mettre... des garde-fous. Des règles. Quelqu'un les a écrites."],
        ['?', "Il rallume sa cigarette, qu'il ne finira pas. Il ne dit pas qui."]] },
      { id: 'dépréciation', si: () => fait('chambre15'), lignes: [
        ['architecte', "Le Garde-fou, c'est moi. Je l'ai appelé dépréciation, pour rire, parce que c'était le mot des banquiers. J'ai ri tout seul. Hélène a voté contre."],
        ['architecte', "Tout ce qu'ils font aujourd'hui, ils le font avec une fonction de vingt lignes que j'ai écrite un dimanche, en mangeant des chips. Tu veux savoir ce que ça fait ? Ça fait rien. C'est ça, le pire. Ça fait rien du tout."]] },
      { id: 'signature', si: () => fait('chambre15'), lignes: c.aveuBastien === 'dit'
        ? [['architecte', "Tu me l'as dit, à la clinique. La signature. J'y pense tous les jours."], ['architecte', "Je t'en veux. Et je comprends. Les deux tiennent dans la même poitrine. Je savais pas que c'était possible avant toi."]]
        : [['architecte', "Quelqu'un a signé, il y a trois ans. Un jour tu me diras qui. Ou je le devinerai."], ['architecte', "Je préférerais que tu me le dises. Deviner, à mon âge, ça fatigue."]] },
      { id: 'pluie', si: () => fait('assemblee'), lignes: [
        ['architecte', "La nuit où t'es parti, il a fait sec. La dernière nuit sèche. Depuis, il pleut parce qu'ils le paient."],
        ['architecte', "Quand j'étais gamin, il pleuvait une semaine sur trois. Ils ont acheté les deux autres. Ils ont acheté le temps qu'il fait, et on a dit merci, parce qu'on croyait que c'était pour les nappes phréatiques."]] },
      { id: 'prix', si: () => fait('blackMonday'), lignes: [
        ['architecte', "Ma mère disait qu'une vie, ça vaut ce qu'on est prêt à perdre pour elle."],
        ['mercure', "Et le Marché ?"],
        ['architecte', "Le Marché dit autre chose. Le Marché a tort. Mais il a une meilleure calculatrice que ma mère."]] }
    ];
  },
  // une bière sur le canapé : ce qu'on se dit quand on ne travaille pas
  canape() {
    if (fait('trahison')) return [
      ['?', "Il ne boit pas sa bière. Il la tient, comme on tient la main de quelqu'un à l'hôpital."],
      ['architecte', "Si ça tourne mal, je veux que tu saches un truc. Le canapé est à toi. Le ressort aussi. C'est mon testament. Il est court, mais il est sincère."],
      { qui: 'mercure', question: 'Le canapé, le ressort, la pluie sur la tôle.', options: [
        { t: 'Ça va pas mal tourner.', effet: () => relation('architecte', 1), suite: [['architecte', "T'as toujours menti mieux que moi. C'est pour ça qu'on t'a fait président."]] },
        { t: 'On sera deux sur le canapé. Après.', effet: () => relation('architecte', 3), suite: [['architecte', "Deux sur ce canapé ? Il tiendra pas. Mais d'accord. Après."]] },
        { t: 'Ne rien dire. Boire.', effet: () => relation('architecte', 2), suite: [['?', "Vous buvez. La bière est tiède. C'est la meilleure de l'année."]] }
      ] }
    ];
    if (fait('chambre15')) return [
      ['?', "Il a gardé le bracelet de la clinique. Il le fait tourner autour de son poignet en regardant la télé éteinte."],
      ['architecte', "Quarante euros de l'heure. J'ai fait le calcul de ce que j'ai coûté. C'est plus que ce que j'ai gagné en dix ans."],
      ['architecte', "Donc, selon eux, je vaux moins que ma convalescence. C'est vexant. C'est surtout faux. Enfin, je crois."]
    ];
    return [
      ['?', "Il ouvre deux bières avec le bord de l'établi. La pluie tape sur la tôle. Pendant dix minutes, personne ne parle, et c'est le meilleur moment de la semaine."],
      ['architecte', "Tu sais ce qui me manque ? Les soirées où on parlait de rien. On croyait que c'était du temps perdu. C'était le seul qu'on avait."]
    ];
  }
};

/* ======================================================================
   Les fins : chacune répond autrement à la même question, et chacune dit ce que sont devenus les autres
   ====================================================================== */
const destins = (fin) => {
  const c = C(), l = [];
  const libere = ['article15', 'aube', 'registre', 'krach', 'krachSang'].includes(fin);
  // la mère
  if (c.odileInternee) l.push(libere ? "Le Centre Article 12 a ouvert ses portes le troisième matin. Odile est rentrée à pied, sa machine à coudre dans un caddie." : fin === 'rachat' ? "Mercure a fait sortir sa mère du Centre Article 12 le premier jour. Elle n'a pas demandé comment. Elle ne lui parle plus." : "Odile est toujours au Centre Article 12. Sa cote est « en cours de vérification ».");
  else if (c.odile === 'rachetee') l.push(c.odileSait === 'verite' ? "Odile a une cote de 400 et une radio qui marche. Elle n'a jamais redemandé d'où venait l'argent. Elle a rendu les deux cents euros du pot de fleurs." : "Odile a une cote de 400 et une radio qui marche. Elle croit aux concerts de Lille. Elle fait semblant, depuis trois ans, elle a l'habitude.");
  else if (c.odile === 'cachee') l.push((fin === 'article15' || fin === 'aube') ? "C'est la voix d'Odile qui a lu les quatre cent douze noms. Elle a buté sur le sien, page 9, puis elle a continué." : "Odile vit chez Baba Rada. Elles se disputent en deux langues sur les tomates.");
  else if (c.odile === 'foyer') l.push("Odile a passé l'hiver au foyer Article 12. Elle connaît le nom de tous les animaux des documentaires.");
  else if (c.odile === 'combat') l.push("Odile n'a pas rappelé. Elle a changé de numéro, ce qui est difficile quand on n'a plus de compte.");
  // Ivanka
  if (c.mortivanka) l.push("Baba Rada a ramené les cendres d'Ivanka à Plovdiv. Il y fait beau. C'est ce qu'elle voulait voir.");
  else if (c.ivankaPartie) l.push("Ivanka est partie avec Baba Rada. Une carte postale est arrivée au Garage 15 : un ciel bleu, rien au dos.");
  else if (libere && fin !== 'krachSang') l.push("Ivanka a fait sa manif des parapluies. Trois cents personnes, parapluies ouverts sous un ciel sec. Personne ne les a refermés.");
  else l.push("Ivanka enlève toujours les voitures de ceux qu'on va saisir. Ça ne s'est pas arrêté. Ça ne s'arrête pas.");
  if (c.parapluie && !c.mortivanka) l.push("Le parapluie avec un zéro peint dessus est accroché dans l'entrée du Garage 15. Personne ne s'en sert. Personne ne le jette.");
  if (c.vivreIvanka && !c.mortivanka && !c.ivankaPartie) l.push("Aux Prébendes, la fissure en forme de Loire a changé de forme. Ivanka dit que non. Elle ment.");
  // Bastien
  if (c.mortarchitecte) l.push("Sur le parapet du pont Wilson, quelqu'un a posé une casquette. Elle y est toujours, mouillée ou pas.");
  else if (c.aveuBastien === 'dit') l.push("Bastien a rouvert le local de la cité Rabelais. Il a gratté l'affiche du Registre jusqu'à retrouver le mot « nous ».");
  else l.push("Bastien répare des radios. Elles marchent, maintenant. Il ne sait pas quoi faire de ses soirées.");
  // Sacha
  if (c.sacha === 'epargne') l.push("Sacha conduit un taxi. Il ne fait pas payer les gens de la cité. Sa cote s'effondre. Il s'en fout.");
  else if (c.sacha === 'parti') l.push("Sacha et Malika sont à Marseille. Malika envoie des photos de la mer à Odile, qui les épingle au-dessus de la machine à coudre.");
  else if (c.sacha === 'tue') l.push("Sur la tour 4, quelqu'un repeint le prénom de Sacha chaque fois que la mairie l'efface.");
  // le Liquidateur
  if (c.liquidateur === 'dialyse' && !c.mortliquidateur) l.push("Lison a eu sa greffe au printemps. Son père attendait dans le couloir. Il n'a plus de liste. Il compte les jours, et il les trouve longs.");
  else if (c.liquidateur === 'epargne' && !c.mortliquidateur) l.push("Marc Vautrin a déposé des fleurs sur trois cent douze tombes, une par une. Ça lui a pris l'été.");
  else if (c.liquidateur || c.mortliquidateur) l.push("On a retrouvé le carnet du Liquidateur. Trois cent douze noms. Chacun avec une date, et une fleur dessinée.");
  // le Courtier, Sablier, la Duchesse
  if (c.traitre === 'courtier') l.push("Le coffre du Courtier contenait douze montres, une photo de la Duchesse à vingt ans, et rien d'autre.");
  else l.push("Le Courtier a ouvert une agence de conseil en transition. Il facture très cher. Il ne rappelle jamais.");
  if (c.sablier === 'paye') l.push("Montaigu-Sablier n'est jamais allé à Genève. Son propre Marché l'a déprécié en six jours. On le croise à la banque alimentaire, en costume, poli, le premier de la file.");
  if (c.duchesse) l.push(c.duchesse === 'paye' ? "La Duchesse a barré un nom de sa liste. Le tien. Le seul." : "La Duchesse a gardé ton nom sur sa liste. Elle passera. Elle passe toujours.");
  return l;
};
const fin_ = (o) => { o.texte = [...o.debut, () => destins(o.cle), ...(o.finale || [])]; return o; };
export const FINS = {
  article15: fin_({ cle: 'article15', titre: 'Article 15', aube: true, apres: 'Le jour se lève sur Tours', debut: [
    "À 4 h 15, DBV Radio a lu la mémoire du Marché. Les listes, les dates, les cotes. Quatre cent douze noms pour la seule nuit du 15.",
    "À 5 h, des fenêtres se sont ouvertes. À 5 h 30, des gens sont descendus sans savoir pourquoi, et se sont trouvés nombreux.",
    "À 6 h, les drones de Ciel Couvert sont restés au sol. Pour la première fois depuis trois ans, le jour s'est levé sur Tours."
  ], finale: ["Dans une cabine du quai, le téléphone a sonné une dernière fois. Une voix de femme a dit : « Il manquait un nom. » Puis plus rien."] }),
  aube: fin_({ cle: 'aube', titre: 'L\'aube, et un nom', aube: true, apres: 'Le jour se lève sur Tours', debut: [
    "À 4 h 15, DBV Radio a lu la mémoire du Marché. Le premier nom lu à l'antenne était celui de Mercure.",
    "Il a dit l'heure, le prix : soixante mille euros et trois ans de tranquillité pour sa mère. Puis il a lu les autres, tous, jusqu'au matin.",
    "À 6 h, il ne pleuvait plus. Des gens sont venus jusqu'au Garage 15. Certains pour cracher par terre. D'autres pour serrer une main. Souvent les mêmes."
  ], finale: [() => (ivankaLa() ? "Ivanka a attendu la fin de l'émission. Puis elle a garé la dépanneuse devant le garage, et elle n'est pas repartie." : "Sur le parvis de la gare, un type a sifflé le deuxième couplet d'Article 15. Juste, cette fois.")] }),
  krachSang: fin_({ cle: 'krachSang', titre: 'Personne ne suit un tueur', apres: 'La ville n\'a pas écouté', meteo: 'brouillard', debut: [
    "DBV Radio a lu la mémoire du Marché. Mais toute la ville avait vu Mercure tirer dans la rue, nuit après nuit.",
    "« Un tueur nous parle de justice », a dit Radio Dividende. La ville a changé de fréquence.",
    "Le Marché s'est éteint quand même. À 6 h, il ne pleuvait plus. Personne n'est sorti."
  ] }),
  krach: fin_({ cle: 'krach', titre: 'Krach', krach: true, meteo: 'orage', apres: 'La ville brûle', debut: [
    "La roquette a traversé la vitre du dernier étage. Le Marché s'est éteint dans une odeur de plastique chaud.",
    "Avec lui, les distributeurs, les feux, les retraites, les dialyses programmées. Tout ce qu'ils avaient branché dessus.",
    "Les drones de Ciel Couvert sont tombés dans la Loire. Le troisième jour, il a cessé de pleuvoir. Personne n'a levé la tête : la ville brûlait."
  ] }),
  rachat: fin_({ cle: 'rachat', titre: 'Rachat', meteo: 'pluie', bandeau: 'MERCURE +400 %   CAC40 +4,15 %   LOGEMENT +30 %   SALAIRES 0,0 %   PLUIE +100 %   ', apres: 'Tu es le Président', debut: [
    "Mercure s'est assis dans le fauteuil. Le cuir était encore chaud.",
    "Le premier jour, il a arrêté la pluie. Le deuxième, les livraisons ont baissé de trente pour cent et les rassemblements ont doublé. Le troisième, il a relu les tableaux, et il l'a remise.",
    "Sa mère a une cote de 1 000. Elle ne lui parle plus."
  ], finale: ["Il pleut sur Tours. Les gens consomment plus quand il pleut. Les tableaux disent : continue."] }),
  liquide: fin_({ cle: 'liquide', titre: 'Liquidé', mort: true, meteo: 'averse', bandeau: 'MERCURE -100 %   CAC40 +2,1 %   CALME RETROUVÉ   PLUIE +100 %   ', apres: '', debut: [
    "Mercure est mort dans le hall de la Tour Indice, seul, à 4 h 15.",
    "Radio Dividende a annoncé « un incident maîtrisé ». Les marchés ont salué le retour au calme.",
    "Le Marché a ajouté une ligne à son tableau : « rébellion : non rentable ». La pluie a continué."
  ], finale: ["Il était trop fier pour avoir besoin de quelqu'un. Recommence la dernière nuit. Cette fois, ne pars pas seul."] }),
  registre: fin_({ cle: 'registre', titre: 'Cote zéro', aube: true, apres: 'Le jour se lève sur une ville qui sait lire', debut: [
    "À 4 h 15, le Marché s'est ouvert. Ni cassé, ni vendu : ouvert. Chaque cote, chaque calcul, chaque ligne de code, lisible par n'importe qui, depuis n'importe quel téléphone.",
    "En haut de la première page, l'acte de cession. Une signature qui tremble : Mercure, président de l'association Débrouillez-vous. Soixante mille euros.",
    "Le Marché a fait la seule chose qu'il savait faire. Il l'a noté. Zéro. Décès administratif. Mercure est devenu un soldé, dans une ville qui pouvait enfin lire comment on la jugeait.",
    "Le Conseil a tenu onze jours. Les cotes de ses membres étaient publiques, elles aussi.",
    "À 6 h, les drones sont restés au sol. Mercure a regardé le jour se lever depuis le pont Wilson, à côté d'un homme qu'on appelle le Prophète, qui pour une fois n'avait rien prévu."
  ], finale: ["Hélène est sortie de sa cave. Elle a demandé un acte de naissance. On lui a répondu qu'elle était morte. Elle a ri, pour la première fois depuis trois ans."] })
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
