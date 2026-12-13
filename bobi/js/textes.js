/* Ce que dit la ville. Des répliques courtes, lancées au hasard selon qui parle. */
export const REPLIQUES = {
  passant: [
    'Il pleut encore. Ça s\'arrête jamais, cette ville.', 'Mon loyer a pris quinze pour cent. Mon salaire a pris froid.', 'Je commence à six heures. Enfin, tout à l\'heure.',
    'Fais gaffe, y a des voitures noires qui tournent depuis ce soir.', 'On se connaît ? Non ? Tant mieux.', 'Pardon.', 'T\'as pas vu un bus ? Non ? Personne a jamais vu un bus.',
    'J\'ai trois boulots et toujours pas de quoi payer le premier.', 'Ma banque m\'a appelé pour me dire qu\'elle m\'aimait bien. J\'ai pris peur.',
    'Ils ont fermé l\'hôpital de nuit. Faut tomber malade le jour maintenant.', 'Tours, la nuit, c\'est comme Tours le jour. Mais en pire.',
    'Bonsoir. Enfin, bonsoir, faut le dire vite.', 'Mon fils veut devenir trader. Je l\'aime quand même.', 'Ma retraite, c\'est le Loto. Mon Loto, c\'est la Loire.', 'J\'ai voté pour le changement. Le changement a gardé la monnaie.'
  ],
  panique: [
    'Au secours !', 'Il est taré, celui-là !', 'Pas moi, pas moi !', 'Putain, il tire !', 'Je veux rentrer chez moi !', 'Ma mère m\'avait dit de pas sortir à Tours.',
    'Appelez quelqu\'un ! N\'importe qui !', 'Je paie mes impôts, moi !', 'Courez !', 'J\'ai rien vu, j\'ai rien vu !'
  ],
  tapin: [
    'Pas ce soir, chéri. Le loyer, lui, il attend pas.', 'Circule, t\'as une tête de flic ou de conseiller bancaire. C\'est pareil.',
    'Tout le monde vend quelque chose ici. Moi au moins j\'affiche les prix.', 'Les costards de la Cote descendent le jeudi. Le reste de la semaine, ils baisent tout le monde à distance.',
    'Mon meilleur client, c\'est un député. Il paie en liquide et il vote contre nous. Le monde est bien fait.', 'Tu me regardes comme un problème. Je suis une solution, chéri.',
    'Si tu cherches Mercure, il est pas là. Si tu cherches des emmerdes, t\'es au bon endroit.', 'Il fait froid. Le seul truc chaud dans cette rue, c\'est la colère.',
    'T\'as l\'air d\'un mec qui doit de l\'argent à tout le monde.', 'Le Président ? Je l\'ai jamais vu. Ses chauffeurs, par contre, je les connais tous.'
  ],
  tapinVoiture: [
    'Tu cherches quoi ? Un GPS ? Une mère ? Une raison de vivre ?', 'Coupe le moteur ou dégage, tu fais fuir les vrais clients.', 'Moins cher que ton crédit auto, chéri. Et moins long.',
    'Belle caisse. Volée ou en leasing ? C\'est pareil, tu la rends jamais.', 'Avance, la brigade passe dans deux minutes.'
  ],
  crack: [
    'Frère. Deux euros. Juste deux. Je te rends trois mardi.', 'J\'ai vu le Président hier. Il était dans une poubelle. Ou c\'était moi.', 'La Loire, elle parle la nuit. Elle dit que des chiffres.',
    'T\'aurais pas une clope, un briquet, un appart ?', 'Je suis pas défoncé. Je suis en avance.', 'Ils ont racheté la pluie, tu savais ? On paie à la goutte.',
    'Wesh Mercure ! Tu me reconnais ? Non ? Normal, moi non plus.', 'Un euro pour la cause. Quelle cause ? La mienne.', 'J\'étais chef de projet. Ils m\'ont livré clé en main à la rue.',
    'Le bitume il est chaud là-dessous. Y a des serveurs. Je les entends ronronner.', 'Bientôt on braque internet, frère. Bientôt.', 'Donne. Donne. Donne. Je te bénis. Donne.', 'J\'avais un plan épargne. Maintenant j\'ai un plan B. Le B, c\'est pour banc.'
  ],
  clodo: [
    'Fais pas de bruit, je dors dans mon salon.', 'Vingt ans dans la logistique. Ils m\'ont optimisé.', 'La pluie, au moins, elle tombe sur tout le monde. Presque.',
    'T\'inquiète, c\'est provisoire. Depuis 2011.', 'Ils ont mis des pics sous le pont. Pour les pigeons, qu\'ils disent. Je suis un pigeon.',
    'Tu sais ce qui coûte rien à Tours ? Rien.', 'Mon ancien patron passe par là le matin. Il me dit bonjour. Il est poli, le connard.', 'Ils m\'ont trouvé un logement d\'urgence. Pour 2031. J\'ai mis une alarme.'
  ],
  fetard: [
    'Encore une tournée ! Ah non, plus de thunes. Encore une dette !', 'Viens à Plum\', on va pleurer en terrasse.', 'Je suis pas bourré, je suis en télétravail.',
    'T\'es qui toi ? T\'as une tête de gars qui finit mal.', 'Le prix de la pinte a doublé. Mon alcoolisme aussi, par solidarité.', 'Il est quelle heure ? Ah, toujours la nuit. Cool.'
  ],
  costard: [
    'Je vous prends en photo, ça fera un post.', 'Vous savez qui je suis ? Moi non plus, mais j\'ai un badge.', 'On restructure. Ne le prenez pas personnellement.',
    'J\'ai un call avec Singapour à minuit, poussez-vous.', 'La pauvreté, c\'est surtout un manque d\'ambition.', 'Je donne à des associations. Défiscalisé, mais je donne.',
    'Mes stagiaires dorment au bureau. Par passion.', 'J\'ai licencié trois cents personnes aujourd\'hui. Je me suis offert un massage. Je l\'avais mérité.', 'Les pauvres ? J\'en ai vu un, une fois. Il m\'a demandé l\'heure. J\'ai porté plainte.'
  ],
  conducteur: [
    'Avance, connard !', 'T\'as eu ton permis dans un paquet de chips ?', 'Bouge ta caisse !', 'Je klaxonne parce que je souffre, c\'est tout.', 'Va te faire foutre !',
    'Tu crois que la rue t\'appartient ? Elle appartient à la Cote, comme tout.', 'Dégage, j\'ai un crédit à rembourser !'
  ],
  vole: ['Ma voiture ! Mon crédit !', 'Hé ! Elle est même pas payée !', 'Fils de pute ! Rends-la !', 'J\'appelle mon assurance ! Ils vont rire !'],
  agentTir: ['Contact.', 'Cible verrouillée.', 'Ordre du conseil : neutraliser.', 'Rien de personnel. C\'est le marché.', 'Vous êtes en défaut de paiement !', 'Liquidez-le !', 'Feu à volonté, c\'est provisionné.'],
  agentFuit: ['Je me replie !', 'Je suis payé au SMIC des tueurs, moi !', 'Couvrez-moi, putain !', 'J\'ai une famille ! Enfin, une holding.', 'Je démissionne ! Je démissionne !'],
  arrestation: ['Les mains bien en vue !', 'Mercure, vous êtes en situation d\'impayé !', 'On vous saisit, monsieur.', 'Contrôle fiscal !', 'Ne résistez pas, ce serait contraire à vos intérêts.', 'Bougez pas, on va vous restructurer.'],
  cible: ['Gardes !', 'Vous savez combien je pèse ?!', 'Appelez mon avocat ! Mes avocats !', 'Je négocie ! Je négocie !', 'Vous n\'avez pas les moyens de me tuer !'],
  compagnonCombat: ['Gauche.', 'Recharge, je couvre.', 'Ils étaient trois. Étaient.', 'Baisse-toi.', 'Pas de héros. Des survivants.']
};

// ce que dit Mercure quand il fait des siennes
export const MERCURE = {
  carjack: ['Descends. C\'est une réquisition.', 'Merci pour la caisse. Je la rends jamais.', 'Article 15. Débrouille-toi.', 'Ton assurance va adorer.', 'Bouge, j\'ai un rendez-vous avec le chaos.'],
  ecrase: ['Pardon. Non, en fait.', 'Fallait traverser au vert. Y a pas de vert.', 'C\'est le marché.', 'Oups.'],
  menace: ['Ils sortent les grosses voitures.', 'Le CAC me kiffe, ce soir.', 'Ça devient sérieux.', 'Bon. On va courir.'],
  perdu: ['Lâchés.', 'Personne. Comme d\'habitude.', 'Le marché m\'a oublié. Pour l\'instant.'],
  degats: ['Putain.', 'Aïe. Ça se rembourse pas, ça.', 'Mon corps est un actif toxique.']
};
