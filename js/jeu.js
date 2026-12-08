/* Make Tours Great Again, version 2 : de Tours à Mercure en quatre zones.
   Monde virtuel de 720 unités de haut ; la largeur suit l'écran. */
(function () {
  'use strict';
  var DBV = window.DBV = window.DBV || {};
  var doc = document.documentElement;
  function $(s) { return document.querySelector(s); }
  function borne(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lisse(a, b, x) { var t = borne((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function al(a, b) { return a + Math.random() * (b - a); }
  function lireLocal(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function ecrireLocal(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  var racine = $('#jeu');
  if (!racine) return;
  var toile = $('#jeuToile');
  var ctx = toile.getContext('2d');
  var panMenu = $('#jeuMenu'), panFin = $('#jeuFin');
  var teteImg = $('#teteImg'), teteNom = $('#teteNom');

  var H = 720, W = 1280, ech = 1, dpr = 1;
  var G = 1850, IMPULSION = -560, CHUTE_MAX = 900, PAS = 1 / 120;

  var TETES = [
    { id: 'donald', nom: 'Donald' }, { id: 'britney', nom: 'Britney' }, { id: 'manson', nom: 'Manson' },
    { id: 'mehdi', nom: 'Mehdi' }, { id: 'shek', nom: 'Sheck' }, { id: 'waluigi', nom: 'Waluigi' },
    { id: 'mercure', nom: 'Mercure B101', secret: true, pouvoir: 'mercure', legende: 'artillerie lourde' },
    { id: 'architecte', nom: 'Mr Robot', secret: true, pouvoir: 'robot', legende: 'pirate tout' }
  ];
  var ZONES = [
    { nom: 'zone 1 : ciel de Tours', debut: 0 },
    { nom: 'zone 2 : stratosphère', debut: 10 },
    { nom: 'zone 3 : orbite basse', debut: 22 },
    { nom: 'zone 4 : Mercure', debut: 36 },
    { nom: 'zone 5 : couronne solaire', debut: 56 },
    { nom: 'zone 6 : hors du système solaire', debut: 84 },
    { nom: 'zone 7 : système B101', debut: 120 }
  ];
  var RANGS = [[0, 'Resté à Tours'], [5, 'Pigeon de la place Plumereau'], [12, 'Stagiaire à la NASA'], [22, 'Agent orbital'], [36, 'Ambassadeur de Mercure'], [60, 'Article 15 incarné'], [84, 'Plus loin que le Soleil'], [120, 'Résident du système B101']];

  var images = {}, panorama = null, texMercure = null, charge = false;
  function chargerImages() {
    if (charge) return;
    charge = true;
    TETES.forEach(function (t) { var i = new Image(); i.src = 'assets/img/tetes/' + t.id + '.webp'; images[t.id] = i; });
    panorama = new Image(); panorama.src = 'assets/img/tours.webp';
    texMercure = fabriquerMercure();
    // les décors portent du texte au pochoir : on les peint une fois les polices là
    var peindre = function () { DECORS = {}; try { preparerDecors(); } catch (e) {} };
    if (document.fonts && document.fonts.load) {
      Promise.all([document.fonts.load('900 80px Pochoir'), document.fonts.load('400 14px Plex')]).then(peindre, peindre);
    } else setTimeout(peindre, 0);
  }
  function pret(i) { return i && i.complete && i.naturalWidth > 0; }

  /* ---------- Textures procédurales ---------- */
  function fabriquerMercure() {
    var c = document.createElement('canvas'), T = 900;
    c.width = c.height = T;
    var g = c.getContext('2d');
    var base = g.createRadialGradient(T * 0.3, T * 0.28, 40, T * 0.5, T * 0.5, T * 0.5);
    base.addColorStop(0, '#9c9891'); base.addColorStop(0.6, '#55524d'); base.addColorStop(1, '#1d1c1b');
    g.fillStyle = base; g.beginPath(); g.arc(T / 2, T / 2, T / 2, 0, Math.PI * 2); g.fill();
    g.save(); g.clip();
    for (var i = 0; i < 320; i++) {
      var r = 3 + Math.pow(Math.random(), 3) * 75, x = Math.random() * T, y = Math.random() * T;
      g.fillStyle = 'rgba(18,17,16,' + al(0.18, 0.4).toFixed(2) + ')';
      g.beginPath(); g.ellipse(x, y, r, r * al(0.8, 1), 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(225,220,210,' + al(0.05, 0.14).toFixed(2) + ')';
      g.lineWidth = Math.max(1, r * 0.07);
      g.beginPath(); g.arc(x + r * 0.12, y + r * 0.12, r, Math.PI * 0.95, Math.PI * 1.75); g.stroke();
    }
    var t = g.createLinearGradient(T * 0.15, T * 0.1, T * 0.85, T * 0.95);
    t.addColorStop(0, 'rgba(0,0,0,0)'); t.addColorStop(0.5, 'rgba(0,0,0,.12)'); t.addColorStop(0.72, 'rgba(0,0,0,.85)'); t.addColorStop(1, '#000');
    g.fillStyle = t; g.fillRect(0, 0, T, T);
    g.restore();
    return c;
  }
  function genererRoche(o) {
    var pts = [], y, pas = 38;
    for (y = 0; y <= o.haut; y += pas) pts.push([o.x + al(-10, 8), y]);
    pts.push([o.x - 4, o.haut]); pts.push([o.x + o.w * 0.5, o.haut + al(4, 16)]); pts.push([o.x + o.w + 4, o.haut]);
    for (y = o.haut; y >= 0; y -= pas) pts.push([o.x + o.w + al(-8, 10), y]);
    var bas = [];
    bas.push([o.x - 4, o.bas]); bas.push([o.x + o.w * 0.5, o.bas - al(4, 16)]); bas.push([o.x + o.w + 4, o.bas]);
    for (y = o.bas; y <= H + pas; y += pas) bas.push([o.x + o.w + al(-8, 10), y]);
    for (y = H + pas; y >= o.bas; y -= pas) bas.push([o.x + al(-10, 8), y]);
    o.formes = [pts.map(function (p) { return [p[0] - o.x, p[1]]; }), bas.map(function (p) { return [p[0] - o.x, p[1]]; })];
    o.joints = [o.w * al(0.2, 0.3), o.w * al(0.48, 0.58), o.w * al(0.74, 0.84)];
    o.fissures = [fissures(o, o.haut, -1), fissures(o, o.bas, 1)];
  }
  // fissures de lave qui partent de la pointe et s'enfoncent dans la roche
  function fissures(o, pointe, sens) {
    var liste = [], n = 2 + Math.floor(Math.random() * 2);
    for (var k = 0; k < n; k++) {
      var x = o.w * al(0.18, 0.82), y = pointe + sens * al(2, 10), long = al(80, 280), ligne = [[x, y]];
      while (Math.abs(y - pointe) < long) {
        y += sens * al(12, 28); x = borne(x + al(-13, 13), 8, o.w - 8);
        ligne.push([x, y]);
        if (Math.random() < 0.12) liste.push([[x, y], [borne(x + al(-22, 22), 6, o.w - 6), y + sens * al(14, 36)]]);
      }
      liste.push(ligne);
    }
    return liste;
  }

  /* ---------- Son ---------- */
  var ac = null, maitre = null, muet = lireLocal('dbv-son') === 'non';
  function audio() {
    if (!ac) {
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ac = new C(); maitre = ac.createGain(); maitre.gain.value = 0.9; maitre.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function bip(f, duree, type, vol, f2, decalage) {
    if (muet) return;
    var a = audio(); if (!a) return;
    var t = a.currentTime + (decalage || 0);
    var o = a.createOscillator(), g = a.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + duree);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
    o.connect(g); g.connect(maitre); o.start(t); o.stop(t + duree + 0.02);
  }
  var tamponBruit = null;
  function bruit(duree, vol, coupure) {
    if (muet) return;
    var a = audio(); if (!a) return;
    if (!tamponBruit) {
      tamponBruit = a.createBuffer(1, a.sampleRate, a.sampleRate);
      var d = tamponBruit.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    var s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime;
    s.buffer = tamponBruit; f.type = 'lowpass'; f.frequency.value = coupure;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
    s.connect(f); f.connect(g); g.connect(maitre); s.start(t); s.stop(t + duree);
  }
  var SONS = {
    flap: function () { bruit(0.12, 0.16, 1600); bip(320, 0.09, 'sine', 0.06, 170); },
    point: function () { bip(880, 0.06, 'square', 0.035); bip(1320, 0.07, 'square', 0.03, 0, 0.05); },
    piece: function () { bip(1046, 0.06, 'triangle', 0.08); bip(1568, 0.1, 'triangle', 0.08, 0, 0.06); },
    bouclier: function () { bip(220, 0.45, 'sawtooth', 0.045, 880); },
    brise: function () { bruit(0.3, 0.3, 2200); bip(600, 0.25, 'square', 0.05, 90); },
    choc: function () { bruit(0.5, 0.4, 700); bip(150, 0.4, 'square', 0.08, 38); },
    zone: function () { bip(110, 0.9, 'sawtooth', 0.045, 440); bip(165, 0.9, 'sawtooth', 0.03, 660); },
    alerte: function () { bip(700, 0.11, 'square', 0.035); bip(700, 0.11, 'square', 0.035, 0, 0.2); },
    pirate: function () { [1400, 700, 2100].forEach(function (f, i) { bip(f, 0.05, 'square', 0.03, 0, i * 0.045); }); },
    secret: function () { [523, 659, 784, 1046, 1568].forEach(function (f, i) { bip(f, 0.12 + i * 0.03, 'square', 0.045, 0, i * 0.07); }); bruit(0.25, 0.08, 3000); }
  };
  function son(n) { try { SONS[n](); } catch (e) {} }
  function basculerSon() {
    muet = !muet;
    ecrireLocal('dbv-son', muet ? 'non' : 'oui');
  }

  /* ---------- État ---------- */
  var etat = 'menu', choix = borne(parseInt(lireLocal('dbv-tete'), 10) || 0, 0, TETES.length - 1);
  // x : position de vol ; xa : position affichée (elle diffère pendant et juste après l'invasion)
  var joueur = { x: 300, xa: 300, y: 360, vy: 0, r: 23, angle: 0, bouclier: 0, invuln: 0 };
  var PREMIERE_INVASION = 20, ECART_INVASIONS = 30;
  var invasion = null, prochaineInvasion = PREMIERE_INVASION, nInvasion = 0, repriseT = 0;
  var obstacles = [], objets = [], dangers = [], eruptions = [], particules = [], etoiles = [];
  var score = 0, nObstacles = 0, dernierCentre = null, depuis = 0, vitesse = 230, espacement = 380;
  var zone = 0, temps = 0, accum = 0, ralenti = 1, secousse = 0, flash = 0, popScore = 1;
  var progression = 0, defTours = 0, banniere = null, decollageT = 0, mortT = 0, pauseAvant = null;
  var eruptionDans = 5, nouveauRecord = false;

  for (var e = 0; e < 170; e++) etoiles.push({ x: Math.random(), y: Math.random() * H, z: al(0.15, 1), b: Math.random() });

  function dimensionner() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    toile.width = Math.round(window.innerWidth * dpr);
    toile.height = Math.round(window.innerHeight * dpr);
    ech = toile.height / H;
    W = toile.width / ech;
    joueur.x = borne(W * 0.28, 90, 420);
    if (etat !== 'invasion' && etat !== 'reprise' && etat !== 'mort') joueur.xa = joueur.x;
  }

  function zonePour(s) { var z = 0; for (var i = 0; i < ZONES.length; i++) if (s >= ZONES[i].debut) z = i; return z; }

  function reinitialiser() {
    obstacles = []; objets = []; dangers = []; eruptions = []; particules = [];
    score = 0; nObstacles = 0; dernierCentre = null; depuis = 0; zone = 0; ralenti = 1; secousse = 0; flash = 0;
    progression = 0; banniere = null; eruptionDans = 5; nouveauRecord = false; accum = 0;
    joueur.y = H * 0.56; joueur.vy = 0; joueur.angle = 0; joueur.bouclier = 0; joueur.invuln = 0; joueur.xa = joueur.x;
    invasion = null; prochaineInvasion = PREMIERE_INVASION; nInvasion = 0; repriseT = 0;
  }

  /* ---------- Le jeu dans le jeu ---------- */
  function tactile() { return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches); }
  function lancerInvasion() {
    if (!DBV.Invasion) return;
    etat = 'invasion';
    accum = 0;
    invasion = DBV.Invasion.creer({
      H: H, W: function () { return W; }, joueur: joueur,
      image: function () { return images[TETES[choix].id]; },
      bip: bip, bruit: bruit, tactile: tactile(), pouvoir: TETES[choix].pouvoir || null,
      secousse: function (v) { secousse = Math.max(secousse, v); },
      flash: function (v) { flash = Math.max(flash, v); },
      vider: viderPourInvasion, fin: finInvasion, mort: mortInvasion
    }, nInvasion);
    nInvasion++;
  }
  function viderPourInvasion() {
    var gris = ['#ebe8e1', '#ff3a1d', '#74767b', '#ffb347'];
    obstacles.forEach(function (o) {
      explosion(o.x + o.w / 2, Math.max(30, o.haut - 40), 16, gris, 420);
      explosion(o.x + o.w / 2, Math.min(H - 30, o.bas + 40), 16, gris, 420);
    });
    dangers.forEach(function (o) { explosion(o.x, o.y, 14, gris, 360); });
    objets.forEach(function (o) { explosion(o.x, o.y, 8, ['#3dff6b'], 240); });
    obstacles = []; objets = []; dangers = []; eruptions = []; banniere = null;
  }
  function finInvasion(prime, x, y) {
    invasion = null;
    joueur.bouclier = 1;
    decouvrir('invasion');
    score += prime; popScore = 1.8;
    prochaineInvasion = score + ECART_INVASIONS;
    var z = zonePour(score);
    if (z !== zone) { zone = z; banniere = { texte: ZONES[z].nom, t: 0 }; }
    etat = 'reprise'; repriseT = 0;
    joueur.xa = x; joueur.y = y; joueur.vy = 0; joueur.invuln = 0; joueur.angle = 0;
    dernierCentre = null;
  }
  function mortInvasion(x, y) {
    joueur.xa = x; joueur.y = y;
    mourir();
  }
  function majReprise(dt) {
    repriseT += dt;
    var k = 1 - Math.exp(-dt * 3);
    joueur.xa += (joueur.x - joueur.xa) * k;
    joueur.y += (H * 0.45 + Math.sin(repriseT * 3) * 8 - joueur.y) * k;
    defTours += dt * 60;
    if (repriseT > 2.1) {
      etat = 'jeu'; joueur.xa = joueur.x; joueur.vy = IMPULSION * 0.75;
      depuis = espacement * 0.35; accum = 0;
      son('flap');
    }
  }

  /* ---------- Génération ---------- */
  // jusqu'à la première invasion, la difficulté suit le score ; ensuite elle monte deux fois moins vite
  function difficulte() { return score <= PREMIERE_INVASION ? score : PREMIERE_INVASION + (score - PREMIERE_INVASION) * 0.5; }
  function apparition() {
    var gap = Math.max(176, 238 - difficulte() * 1.5);
    var marge = 72, min = marge + gap / 2, max = H - marge - gap / 2;
    var c = dernierCentre === null ? H / 2 : borne(dernierCentre + al(-1, 1) * 250, min, max);
    dernierCentre = c;
    var type = zone <= 1 ? 'tuyau' : (zone === 2 || zone === 5) ? 'satellite' : 'roche';
    var w = type === 'tuyau' ? 84 : type === 'satellite' ? 58 : 92;
    var o = { x: nObstacles === 0 ? Math.min(W + 40, joueur.x + 560) : W + 40, w: w, haut: c - gap / 2, bas: c + gap / 2, type: type, zone: zone, passe: false, brise: false, graine: Math.random() * 1000 };
    if (type === 'roche') genererRoche(o);
    obstacles.push(o);
    nObstacles++;
    if (nObstacles % 12 === 0) objets.push({ x: o.x + w / 2, y: c, type: 'bouclier', r: 22, phase: 0 });
    else if (Math.random() < 0.5) objets.push({ x: o.x + w / 2, y: c + al(-0.25, 0.25) * gap, type: 'piece', r: 15, phase: Math.random() * 6, rouge: Math.random() < 0.04 });
    if (zone >= 1 && Math.random() < ([0, 0.3, 0.36, 0.4, 0.4, 0.38, 0.42][zone] || 0.42)) {
      var autres = TETES.filter(function (t, i) { return i !== choix && !t.secret; });
      var base = borne(c + al(-90, 90), 130, H - 130);
      dangers.push({ x: o.x + w + espacement * 0.5, base: base, y: base, amp: al(45, 100), phase: Math.random() * 6, vit: al(1.4, 2.4), tete: autres[Math.floor(Math.random() * autres.length)].id, r: 20, rot: 0, vr: al(-3, 3) });
    }
  }

  // forme 0 : éclat ; 1 : vapeur ; 2 : braise. Vapeur et braises suivent le décor.
  function particule(x, y, vx, vy, vie, taille, couleur, gravite, forme) {
    if (particules.length > 400) particules.shift();
    particules.push({ x: x, y: y, vx: vx, vy: vy, vie: vie, max: vie, t: taille, c: couleur, g: gravite === undefined ? 300 : gravite, f: forme || 0 });
  }
  function explosion(x, y, n, couleurs, force) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, v = al(0.2, 1) * (force || 420);
      particule(x, y, Math.cos(a) * v, Math.sin(a) * v, al(0.4, 1.1), al(2, 6), couleurs[i % couleurs.length]);
    }
  }

  /* ---------- Actions ---------- */
  function flap() {
    if (etat !== 'jeu' && etat !== 'decollage') return;
    joueur.vy = IMPULSION;
    son('flap');
    var espace = progression > 0.5;
    for (var i = 0; i < 7; i++) particule(joueur.x - 10, joueur.y + 18, al(-180, -60), al(80, 220), al(0.25, 0.5), al(2, 5), espace ? (i % 2 ? '#9fd8ff' : '#ffffff') : (i % 2 ? '#e8e5de' : '#b8b5ae'));
  }

  /* ---------- Le dossier secret : douze choses à découvrir en jouant ----------
     Chaque secret s'annonce une seule fois (tampon à l'écran, son), reste noté dans le
     navigateur, et le menu tient le compte. Deux d'entre eux débloquent la tête de l'architecte. */
  var SECRETS = [
    { id: 'sol', titre: 'Resté au sol', indice: 'parfois, ne pas décoller est un choix.', texte: 'mourir sans un seul point.' },
    { id: 'quinze', titre: 'Quinze pile', indice: 'un nombre, pile, au mauvais moment.', texte: 'mourir à 15 points exactement. un code circule depuis : mrrobot.' },
    { id: 'piece-rouge', titre: 'La pièce rouge', indice: 'toutes les pièces ne sont pas vertes.', texte: 'une pièce sur vingt-cinq est rouge. elle vaut 15 points.' },
    { id: 'chirurgien', titre: 'Chirurgien', indice: 'pile au milieu, cinq fois de suite.', texte: 'passer cinq obstacles d\'affilée au centre exact.' },
    { id: 'tete-brulee', titre: 'Tête brûlée', indice: 'le bouclier sert aussi à cogner.', texte: 'détruire une tête volante avec le bouclier.' },
    { id: 'invasion', titre: 'Défense orbitale', indice: 'survivre au CAC 40.', texte: 'repousser une invasion.' },
    { id: 'mercure', titre: 'Un an sur Mercure', indice: 'le nombre de jours d\'une année, là-bas.', texte: 'atteindre 88 points.' },
    { id: 'b101', titre: 'B101 en personne', indice: 'trois chiffres, pas un de plus.', texte: 'mourir à 101 points exactement.' },
    { id: 'casting', titre: 'Casting complet', indice: 'chaque tête a sa chance.', texte: 'décoller avec les six têtes.' },
    { id: 'bunker', titre: 'Le bunker', indice: 'le studio est un bunker. restes-y.', texte: 'rester quinze secondes en pause.' },
    { id: 'insomnie', titre: 'Insomniaque', indice: 'les logs s\'effacent à 4 h 15.', texte: 'jouer entre minuit et 4 h 15, heure de Paris.' },
    { id: 'code', titre: 'Le code B101', indice: 'le titre cache un bouton. ou un mot.', texte: 'taper b101 dans le menu, ou toucher cinq fois le titre : Mercure B101 entre en jeu, avec son artillerie.' },
    { id: 'mrrobot', titre: 'Mr Robot', indice: 'deux mots collés, comme un pseudo. ou un doigt qui insiste.', texte: 'taper mrrobot dans le menu, ou garder le doigt deux secondes sur le titre : l\'architecte entre en jeu, et il pirate tout.' }
  ];
  var trouves = (function () {
    var o = {};
    try { (JSON.parse(lireLocal('dbv-secrets') || '[]') || []).forEach(function (id) { o[id] = true; }); } catch (e) {}
    return o;
  })();
  var trouvesPartie = [], tampons = [], pauseT = 0, serieCentre = 0;
  function secret(id) { for (var i = 0; i < SECRETS.length; i++) if (SECRETS[i].id === id) return SECRETS[i]; return null; }
  function nombreTrouves() { return SECRETS.filter(function (s) { return trouves[s.id]; }).length; }
  // les têtes secrètes ne restent pas débloquées : il faut taper le code à chaque visite
  var codesTapes = {};
  function architecteLibre() { return !!codesTapes.architecte; }
  function mercureLibre() { return !!codesTapes.mercure; }
  function teteLibre(t) { return !t.secret || (t.id === 'mercure' ? mercureLibre() : architecteLibre()); }
  function decouvrir(id) {
    var s = secret(id);
    if (!s || trouves[id]) return false;
    trouves[id] = true;
    ecrireLocal('dbv-secrets', JSON.stringify(Object.keys(trouves)));
    trouvesPartie.push(s);
    var n = nombreTrouves();
    tampons.push({ haut: n === SECRETS.length ? 'DOSSIER COMPLET' : 'SECRET ' + n + ' SUR ' + SECRETS.length, titre: s.titre, t: 0 });
    son('secret');
    flash = Math.max(flash, 0.25);
    majDossier();
    return true;
  }
  function heureParis() {
    var o = {};
    new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date()).forEach(function (p) { o[p.type] = p.value; });
    return (+o.hour) * 60 + (+o.minute);
  }
  // le menu : compteur et liste, les secrets non trouvés ne montrent que leur indice
  function majDossier() {
    var compte = $('#jeuDossierCompte'), liste = $('#jeuDossierListe'), total = $('#jeuDossierTotal');
    if (compte) compte.textContent = nombreTrouves();
    if (total) total.textContent = SECRETS.length;
    if (!liste) return;
    liste.textContent = '';
    SECRETS.forEach(function (s) {
      var li = document.createElement('li'), t = document.createElement('b'), d = document.createElement('span');
      if (trouves[s.id]) { t.textContent = s.titre; d.textContent = s.texte; li.className = 'trouve'; }
      else { t.textContent = '???'; d.textContent = s.indice; }
      li.appendChild(t); li.appendChild(d); liste.appendChild(li);
    });
  }
  // l'écran de fin : ce qui a été découvert pendant la partie
  function majFinSecrets() {
    var bloc = $('#finSecrets');
    if (!bloc) return;
    bloc.textContent = '';
    bloc.hidden = !trouvesPartie.length;
    trouvesPartie.forEach(function (s) {
      var p = document.createElement('p'), b = document.createElement('b');
      b.textContent = 'secret découvert : ' + s.titre;
      p.appendChild(b);
      p.appendChild(document.createTextNode(' ' + s.texte));
      bloc.appendChild(p);
    });
    if (nombreTrouves() === SECRETS.length && trouvesPartie.length) {
      var f = document.createElement('p'); f.className = 'complet'; f.textContent = 'dossier complet. tu en sais autant que l\'architecte.';
      bloc.appendChild(f);
    }
  }
  // le code tapé dans le menu, ou cinq touches rapides sur le titre
  var codeTape = '', tapsTitre = [], appuiTitre = 0;
  function codeTrouve(secretId, teteId) {
    codesTapes[teteId] = true;
    var nouveau = decouvrir(secretId);
    var i = TETES.map(function (t) { return t.id; }).indexOf(teteId);
    if (i >= 0) { choix = i; majTete(); }
    var marque = $('.jeu-marque');
    if (marque) { marque.classList.remove('code-trouve'); void marque.offsetWidth; marque.classList.add('code-trouve'); }
    if (!nouveau) son('secret');
  }
  var marqueJeu = $('.jeu-marque');
  if (marqueJeu) {
    marqueJeu.addEventListener('pointerdown', function () {
      if (etat !== 'menu') return;
      var t = performance.now();
      tapsTitre = tapsTitre.filter(function (x) { return t - x < 1800; });
      tapsTitre.push(t);
      if (tapsTitre.length >= 5) { tapsTitre = []; codeTrouve('code', 'mercure'); }
      clearTimeout(appuiTitre);
      appuiTitre = setTimeout(function () { tapsTitre = []; codeTrouve('mrrobot', 'architecte'); }, 2000);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) { marqueJeu.addEventListener(ev, function () { clearTimeout(appuiTitre); }); });
    marqueJeu.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }
  var boutonDossier = $('#jeuDossier');
  if (boutonDossier) boutonDossier.addEventListener('click', function () {
    var liste = $('#jeuDossierListe');
    liste.hidden = !liste.hidden;
    boutonDossier.setAttribute('aria-expanded', liste.hidden ? 'false' : 'true');
  });

  function decoller() {
    chargerImages();
    reinitialiser();
    panMenu.hidden = true; panFin.hidden = true;
    etat = 'decollage'; decollageT = 0;
    audio();
    trouvesPartie = []; serieCentre = 0;
    var jouees = {};
    try { (JSON.parse(lireLocal('dbv-tetes-jouees') || '[]') || []).forEach(function (id) { jouees[id] = true; }); } catch (e) {}
    if (!TETES[choix].secret) { jouees[TETES[choix].id] = true; ecrireLocal('dbv-tetes-jouees', JSON.stringify(Object.keys(jouees))); }
    if (TETES.filter(function (t) { return !t.secret && !jouees[t.id]; }).length === 0) decouvrir('casting');
    if (heureParis() < 4 * 60 + 15) decouvrir('insomnie');
    if (TETES[choix].pouvoir === 'robot') banniere = { texte: 'Mr Robot en ligne', t: 0 };
    if (TETES[choix].pouvoir === 'mercure') banniere = { texte: 'Mercure B101 en ligne', t: 0 };
    toile.focus && toile.focus();
  }

  function mourir() {
    if (etat !== 'jeu' && etat !== 'invasion') return;
    etat = 'mort'; mortT = 0; ralenti = 0.25; secousse = 18; flash = 0.8;
    invasion = null;
    son('choc');
    explosion(joueur.xa, joueur.y, 46, ['#ff3a1d', '#ebe8e1', '#ffb347', '#74767b'], 520);
    joueur.vy = -420;
    var r = parseInt(lireLocal('dbv-record'), 10) || 0;
    if (score > r) { ecrireLocal('dbv-record', String(score)); nouveauRecord = true; document.dispatchEvent(new CustomEvent('dbv:record')); }
  }

  function finPartie() {
    etat = 'fin';
    var rang = RANGS[0][1];
    RANGS.forEach(function (r) { if (score >= r[0]) rang = r[1]; });
    if (score === 0) { rang = 'Resté au sol'; decouvrir('sol'); }
    else if (score === 15) { rang = 'Quinze. Pile. Coïncidence ?'; decouvrir('quinze'); }
    else if (score === 101) { rang = 'B101 en personne'; decouvrir('b101'); }
    majFinSecrets();
    $('#finScore').textContent = score;
    $('#finRang').textContent = rang;
    var rec = parseInt(lireLocal('dbv-record'), 10) || 0;
    $('#finRecord').textContent = nouveauRecord ? 'nouveau record !' : 'record : ' + rec;
    panFin.hidden = false;
    $('#rejouer').focus();
  }

  function toucher() {
    if (joueur.invuln > 0) return false;
    if (joueur.bouclier) {
      joueur.bouclier = 0; joueur.invuln = 1.3; secousse = 9; flash = 0.35;
      son('brise');
      explosion(joueur.x, joueur.y, 26, ['#3dff6b', '#ffffff'], 360);
      return false;
    }
    mourir();
    return true;
  }

  function pause() { if (etat !== 'jeu' && etat !== 'invasion' && etat !== 'reprise') return; pauseAvant = etat; etat = 'pause'; pauseT = 0; }
  function reprendre() { if (etat !== 'pause') return; etat = pauseAvant || 'jeu'; }

  /* ---------- Collisions ---------- */
  function cercleRect(cx, cy, r, x, y, w, h) {
    var px = borne(cx, x, x + w), py = borne(cy, y, y + h);
    var dx = cx - px, dy = cy - py;
    return dx * dx + dy * dy < r * r;
  }
  function heurteObstacle(o) {
    var r = joueur.r * 0.82, cx = joueur.x, cy = joueur.y;
    if (cercleRect(cx, cy, r, o.x, -50, o.w, o.haut + 50)) return true;
    if (cercleRect(cx, cy, r, o.x, o.bas, o.w, H - o.bas + 50)) return true;
    if (o.type === 'tuyau') {
      if (cercleRect(cx, cy, r, o.x - 7, o.haut - 34, o.w + 14, 34)) return true;
      if (cercleRect(cx, cy, r, o.x - 7, o.bas, o.w + 14, 34)) return true;
    }
    return false;
  }

  /* ---------- Mise à jour ---------- */
  function avancer(h) {
    var j = joueur;
    j.vy = Math.min(j.vy + G * h, CHUTE_MAX);
    j.y += j.vy * h;
    j.invuln = Math.max(0, j.invuln - h);
    var cible = borne(j.vy / 900, -0.45, 1.15);
    j.angle += (cible - j.angle) * Math.min(1, h * 9);
    if (j.y < j.r) { j.y = j.r; if (j.vy < 0) j.vy = 0; }

    if (etat === 'decollage') {
      decollageT += h;
      if (decollageT > 0.1 && decollageT - h <= 0.1) flap();
      if (decollageT > 0.5 && decollageT - h <= 0.5) flap();
      if (decollageT > 0.95) { etat = 'jeu'; depuis = espacement; }
    }

    vitesse = 230 + Math.min(140, difficulte() * 3.2);
    espacement = Math.max(305, 380 - difficulte() * 2.4);
    var dx = vitesse * h;
    defTours += dx * 0.25;
    depuis += dx;
    if (etat === 'jeu' && depuis >= espacement) { depuis = 0; apparition(); }

    var i, o;
    for (i = 0; i < obstacles.length; i++) {
      o = obstacles[i];
      o.x -= dx;
      if (!o.passe && o.x + o.w < j.x - j.r) {
        o.passe = true; score++; popScore = 1.45; son('point');
        if (Math.abs(j.y - (o.haut + o.bas) / 2) < 18) { if (++serieCentre >= 5) decouvrir('chirurgien'); } else serieCentre = 0;
        if (score >= 88) decouvrir('mercure');
        var z = zonePour(score);
        if (z !== zone) {
          zone = z; banniere = { texte: ZONES[z].nom, t: 0 }; flash = 0.45; son('zone');
          if (z === 3) eruptionDans = 2.5;
        }
      }
      if (etat === 'jeu' && !o.brise && heurteObstacle(o)) {
        if (!toucher()) o.brise = true;
      }
    }
    obstacles = obstacles.filter(function (o) { return o.x + o.w > -120; });

    for (i = 0; i < objets.length; i++) {
      o = objets[i];
      o.x -= dx; o.phase += h * 4;
      if (!o.pris && etat === 'jeu') {
        var ddx = o.x - j.x, ddy = o.y - j.y, rr = o.r + j.r;
        if (ddx * ddx + ddy * ddy < rr * rr) {
          o.pris = true;
          if (o.type === 'piece' && o.rouge) { score += 15; popScore = 2.1; son('piece'); son('secret'); explosion(o.x, o.y, 30, ['#ff3a1d', '#ffd2c4', '#ebe8e1'], 320); decouvrir('piece-rouge'); }
          else if (o.type === 'piece') { score += 2; popScore = 1.6; son('piece'); explosion(o.x, o.y, 12, ['#3dff6b', '#ebe8e1'], 220); }
          else { j.bouclier = 1; son('bouclier'); explosion(o.x, o.y, 18, ['#3dff6b'], 260); }
        }
      }
    }
    objets = objets.filter(function (o) { return !o.pris && o.x > -60; });

    for (i = 0; i < dangers.length; i++) {
      o = dangers[i];
      o.x -= dx + 30 * h; o.phase += h * o.vit; o.rot += o.vr * h;
      o.y = o.base + Math.sin(o.phase) * o.amp;
      if (TETES[choix].pouvoir === 'robot' && !o.pirate && etat === 'jeu' && o.x > j.x && o.x - j.x < 430) {
        o.pirate = true; son('pirate');
        for (var pk = 0; pk < 10; pk++) particule(o.x, o.y, al(-140, 140), al(-140, 140), al(0.3, 0.7), al(2, 4), pk % 2 ? '#3dff6b' : '#ffffff');
      }
      if (o.pirate) { o.amp = Math.max(0, o.amp - h * 90); o.vr *= 0.98; }
      if (etat === 'jeu' && !o.mort && !o.pirate) {
        var ex = o.x - j.x, ey = o.y - j.y, rs = (o.r + j.r) * 0.85;
        if (ex * ex + ey * ey < rs * rs) {
          var avaitBouclier = !!j.bouclier && j.invuln <= 0;
          if (!toucher()) { o.mort = true; explosion(o.x, o.y, 20, ['#ebe8e1', '#ff3a1d'], 300); if (avaitBouclier) decouvrir('tete-brulee'); }
        }
      }
    }
    dangers = dangers.filter(function (o) { return !o.mort && o.x > -80; });

    if ((zone === 3 || zone === 4) && etat === 'jeu') {
      eruptionDans -= h;
      if (eruptionDans <= 0) {
        eruptionDans = al(5.5, 8.5);
        var suivant = null;
        for (i = 0; i < obstacles.length; i++) if (obstacles[i].x + obstacles[i].w > j.x) { suivant = obstacles[i]; break; }
        var y = H / 2;
        for (var essai = 0; essai < 14; essai++) {
          y = al(70, H - 70);
          if (!suivant || Math.abs(y - (suivant.haut + suivant.bas) / 2) > (suivant.bas - suivant.haut) / 2 + 56) break;
        }
        eruptions.push({ y: y, h: 52, t: 0, pirate: TETES[choix].pouvoir === 'robot' });
        son('alerte');
      }
    }
    for (i = 0; i < eruptions.length; i++) {
      o = eruptions[i];
      o.t += h;
      if (!o.pirate && o.t > 0.95 && o.t < 1.45 && etat === 'jeu' && Math.abs(j.y - o.y) < o.h / 2 + j.r * 0.6) toucher();
    }
    eruptions = eruptions.filter(function (o) { return o.t < 1.55; });

    if (etat === 'jeu' && j.y > H - j.r * 0.7) {
      if (j.bouclier) { toucher(); j.vy = -720; }
      else mourir();
    }
    for (i = 0; i < particules.length; i++) if (particules[i].f) particules[i].x -= dx;
    if (etat === 'jeu') emanations(h);
    if (progression > 0.5 && Math.random() < h * 30) particule(j.x - 16, j.y + al(-6, 6), al(-160, -90), al(-10, 10), 0.35, 2, 'rgba(159,216,255,.8)');
    if (etat === 'jeu' && score >= prochaineInvasion && DBV.Invasion) lancerInvasion();
  }

  function mettreAJour(dt) {
    temps += dt;
    if (tampons.length) { tampons[0].t += dt; if (tampons[0].t > 3.2) tampons.shift(); }
    if (etat === 'pause') { pauseT += dt; if (pauseT >= 15) decouvrir('bunker'); }
    popScore += (1 - popScore) * Math.min(1, dt * 8);
    secousse = Math.max(0, secousse - dt * 40);
    flash = Math.max(0, flash - dt * 1.8);
    var cibleProg = etat === 'menu' ? 0 : lisse(0, 22, score + (etat === 'jeu' ? depuis / espacement : 0));
    progression += (cibleProg - progression) * Math.min(1, dt * 1.2);
    if (banniere) { banniere.t += dt; if (banniere.t > 2.6) banniere = null; }

    for (var i = particules.length - 1; i >= 0; i--) {
      var p = particules[i];
      p.vie -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt;
      if (!p.f) p.vx *= 0.985;
      if (p.vie <= 0) particules.splice(i, 1);
    }

    if (etat === 'menu' || etat === 'fin' || etat === 'pause') {
      if (etat !== 'pause') defTours += dt * 40;
      return;
    }
    if (etat === 'invasion' && invasion) { invasion.maj(dt); defTours += dt * 60; return; }
    if (etat === 'reprise') { majReprise(dt); return; }
    if (etat === 'mort') {
      mortT += dt;
      ralenti = Math.min(1, ralenti + dt * 0.8);
      joueur.vy = Math.min(joueur.vy + G * dt * ralenti, CHUTE_MAX);
      joueur.y += joueur.vy * dt * ralenti;
      joueur.angle += dt * 9 * ralenti;
      if (mortT > 1.25) finPartie();
      return;
    }
    accum += dt;
    var n = 0;
    while (accum >= PAS && n < 12) { avancer(PAS); accum -= PAS; n++; if (etat !== 'jeu' && etat !== 'decollage') break; }
  }

  /* ---------- Dessin ---------- */
  function melange(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function rgb(c, a) { return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + (a === undefined ? 1 : a) + ')'; }
  var CIEL = [
    [[96, 184, 236], [149, 229, 255]],
    [[6, 12, 30], [34, 62, 104]],
    [[0, 0, 0], [3, 4, 8]]
  ];
  function couleursCiel(p) {
    if (p < 0.5) { var t = p / 0.5; return [melange(CIEL[0][0], CIEL[1][0], t), melange(CIEL[0][1], CIEL[1][1], t)]; }
    var u = (p - 0.5) / 0.5; return [melange(CIEL[1][0], CIEL[2][0], u), melange(CIEL[1][1], CIEL[2][1], u)];
  }

  // Après Mercure : la Terre et Mercure s'éloignent, on frôle le Soleil, on quitte le système solaire,
  // puis on arrive dans le système B101 (deux soleils, une planète à anneaux).
  function etiquette(texte, x, y, a) {
    if (a <= 0.02) return;
    ctx.save(); ctx.globalAlpha = a;
    ctx.font = '500 11px Plex, monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(235,232,225,.8)'; ctx.fillText(texte, x, y);
    ctx.restore();
  }
  function astre(x, y, r, couleurs, halo, aHalo) {
    if (halo) {
      var gh = ctx.createRadialGradient(x, y, 0, x, y, halo);
      gh.addColorStop(0, 'rgba(' + couleurs[3] + ',' + aHalo + ')'); gh.addColorStop(1, 'rgba(' + couleurs[3] + ',0)');
      ctx.fillStyle = gh; ctx.fillRect(x - halo, y - halo, halo * 2, halo * 2);
    }
    var g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    g.addColorStop(0, couleurs[0]); g.addColorStop(0.6, couleurs[1]); g.addColorStop(1, couleurs[2]);
    ctx.fillStyle = g; rond(ctx, x, y, r);
  }
  function fondLointain(s) {
    if (etat === 'menu') return;
    // voie lactée, hors du système solaire
    var inter = lisse(84, 94, s) * (1 - lisse(118, 128, s));
    if (inter > 0.01) {
      ctx.save(); ctx.globalAlpha = inter * 0.6;
      ctx.translate(W / 2, H / 2); ctx.rotate(-0.38);
      var gv = ctx.createLinearGradient(0, -H * 0.28, 0, H * 0.28);
      gv.addColorStop(0, 'rgba(90,70,160,0)'); gv.addColorStop(0.5, 'rgba(185,170,235,.34)'); gv.addColorStop(1, 'rgba(90,70,160,0)');
      ctx.fillStyle = gv; ctx.fillRect(-W * 1.2, -H * 0.28, W * 2.4, H * 0.56);
      ctx.restore();
    }
    // système B101 : nébuleuse, deux soleils, planète à anneaux
    var b = lisse(118, 132, s);
    if (b > 0.01) {
      ctx.save(); ctx.globalAlpha = b;
      var n1 = ctx.createRadialGradient(W * 0.68, H * 0.3, 0, W * 0.68, H * 0.3, W * 0.62);
      n1.addColorStop(0, 'rgba(150,50,210,.32)'); n1.addColorStop(1, 'rgba(150,50,210,0)');
      ctx.fillStyle = n1; ctx.fillRect(0, 0, W, H);
      var n2 = ctx.createRadialGradient(W * 0.2, H * 0.72, 0, W * 0.2, H * 0.72, W * 0.5);
      n2.addColorStop(0, 'rgba(20,190,170,.26)'); n2.addColorStop(1, 'rgba(20,190,170,0)');
      ctx.fillStyle = n2; ctx.fillRect(0, 0, W, H);
      var an = temps * 0.15, ox = W * 0.82, oy = H * 0.2;
      var ax = ox + Math.cos(an) * 36, ay = oy + Math.sin(an) * 14, bx = ox - Math.cos(an) * 58, by = oy - Math.sin(an) * 22;
      astre(ax, ay, 15, ['#fff1d6', '#ff9a4a', '#d2401a', '255,120,50'], 120, 0.55);
      astre(bx, by, 8, ['#ffffff', '#cfe3ff', '#7aa8ff', '170,200,255'], 70, 0.55);
      etiquette('B101 A', ax + 22, ay - 16, b * 0.8);
      etiquette('B101 B', bx + 14, by + 16, b * 0.8);
      var px = W * 0.2, py = H * 1.02, pr = Math.min(H * 0.34, W * 0.3);
      ctx.save(); ctx.translate(px, py); ctx.rotate(-0.22);
      ctx.strokeStyle = 'rgba(175,240,255,.42)'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.ellipse(0, 0, pr * 1.75, pr * 0.32, 0, Math.PI, Math.PI * 2); ctx.stroke();
      ctx.restore();
      astre(px, py, pr, ['#6fe0d0', '#1f6f7a', '#06151c', '60,220,210'], pr * 1.5, 0.22);
      ctx.save(); ctx.translate(px, py); ctx.rotate(-0.22);
      ctx.strokeStyle = 'rgba(175,240,255,.55)'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.ellipse(0, 0, pr * 1.75, pr * 0.32, 0, 0, Math.PI); ctx.stroke();
      ctx.restore();
      ctx.restore();
    }
    // la Terre au loin, jusqu'au point bleu pâle
    var aT = lisse(34, 42, s) * (1 - lisse(122, 132, s));
    if (aT > 0.01) {
      var rT = 3 + 20 * (1 - lisse(40, 96, s)), tx = W * 0.2, ty = H * 0.22;
      ctx.save(); ctx.globalAlpha = aT;
      astre(tx, ty, rT, ['#bfe6ff', '#2f6fae', '#0b2a55', '120,190,255'], rT * 3.2, 0.45);
      ctx.restore();
      etiquette(s >= 84 ? 'point bleu pâle' : 'Terre', tx + rT + 9, ty, aT * 0.85);
    }
    // le Soleil : on le frôle, puis il ne reste qu'une étoile
    var proche = lisse(52, 64, s) * (1 - lisse(82, 96, s));
    if (proche > 0.01) {
      var Rs = H * (0.22 + 0.6 * proche), cx = W * 0.04 - Rs * 0.4, cy = H * 0.52;
      ctx.save(); ctx.globalAlpha = proche;
      var gc = ctx.createRadialGradient(cx, cy, Rs * 0.6, cx, cy, Rs * 2.4);
      gc.addColorStop(0, 'rgba(255,220,140,.85)'); gc.addColorStop(0.3, 'rgba(255,140,50,.45)'); gc.addColorStop(0.65, 'rgba(255,70,20,.14)'); gc.addColorStop(1, 'rgba(255,60,20,0)');
      ctx.fillStyle = gc; ctx.fillRect(cx - Rs * 2.4, cy - Rs * 2.4, Rs * 4.8, Rs * 4.8);
      astre(cx, cy, Rs, ['#fffbe8', '#ffc65a', '#ff7a1d', '255,180,80'], 0, 0);
      // protubérances qui ondulent au bord
      ctx.strokeStyle = 'rgba(255,120,40,.5)'; ctx.lineCap = 'round';
      for (var k = 0; k < 6; k++) {
        var a0 = -1.05 + k * 0.42 + Math.sin(temps * 0.35 + k * 1.7) * 0.05;
        var x0 = cx + Math.cos(a0) * Rs, y0 = cy + Math.sin(a0) * Rs, a1 = a0 + 0.16;
        var x1 = cx + Math.cos(a1) * Rs, y1 = cy + Math.sin(a1) * Rs;
        var hautP = Rs * (0.14 + 0.08 * Math.sin(temps * 0.9 + k));
        ctx.lineWidth = 5 + (k % 3) * 3;
        ctx.beginPath(); ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(cx + Math.cos(a0 + 0.08) * (Rs + hautP * 2), cy + Math.sin(a0 + 0.08) * (Rs + hautP * 2), x1, y1);
        ctx.stroke();
      }
      ctx.restore();
    }
    var etoileSol = lisse(88, 104, s) * (1 - lisse(124, 134, s));
    if (etoileSol > 0.01) {
      var sx2 = W * 0.09, sy2 = H * 0.14;
      ctx.save(); ctx.globalAlpha = etoileSol;
      astre(sx2, sy2, 3.2, ['#ffffff', '#fff1c4', '#ffc65a', '255,220,150'], 34, 0.6);
      ctx.restore();
      etiquette('Soleil', sx2 + 12, sy2, etoileSol * 0.8);
    }
  }

  function dessinerFond(dt) {
    var p = progression;
    var c = couleursCiel(p);
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, rgb(c[0])); g.addColorStop(1, rgb(c[1]));
    ctx.fillStyle = g; ctx.fillRect(-20, -20, W + 40, H + 40);

    var ae = lisse(0.3, 0.75, p);
    var traine = lisse(84, 94, score) * (1 - lisse(118, 128, score));
    // près du Soleil, le ciel chauffe par la gauche
    var chaud = lisse(50, 60, score) * (1 - lisse(84, 94, score));
    if (chaud > 0.01) {
      var gch = ctx.createLinearGradient(0, 0, W, 0);
      gch.addColorStop(0, 'rgba(255,90,20,' + (0.4 * chaud).toFixed(3) + ')'); gch.addColorStop(0.6, 'rgba(120,20,10,' + (0.12 * chaud).toFixed(3) + ')'); gch.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gch; ctx.fillRect(-20, -20, W + 40, H + 40);
    }
    if (ae > 0) {
      var v = (etat === 'jeu' || etat === 'decollage') ? vitesse : 40;
      for (var i = 0; i < etoiles.length; i++) {
        var s = etoiles[i];
        if (etat !== 'pause') s.x -= (v * s.z * 0.12 * dt) / W;
        if (s.x < 0) { s.x += 1; s.y = Math.random() * H; }
        var tw = 0.6 + 0.4 * Math.sin(temps * (1 + s.b * 3) + s.b * 50);
        ctx.fillStyle = 'rgba(235,240,255,' + (ae * s.z * tw).toFixed(3) + ')';
        var t = s.z > 0.8 ? 2 : 1.2;
        ctx.fillRect(s.x * W, s.y, t + traine * s.z * 26, t);
      }
    }
    fondLointain(score);

    // Terre, vue de l'orbite
    var aTerre = lisse(0.45, 0.8, p) * (1 - lisse(26, 36, score));
    if (aTerre > 0.01) {
      var R = W * 2.4, cy = H + R - 120 + (1 - aTerre) * 160;
      ctx.save();
      ctx.globalAlpha = aTerre;
      var gt = ctx.createRadialGradient(W / 2, cy, R - 260, W / 2, cy, R);
      gt.addColorStop(0, '#020812'); gt.addColorStop(0.85, '#0b2a55'); gt.addColorStop(1, '#2f6fae');
      ctx.fillStyle = gt; ctx.beginPath(); ctx.arc(W / 2, cy, R, 0, Math.PI * 2); ctx.fill();
      for (var k = 0; k < 4; k++) {
        ctx.strokeStyle = 'rgba(120,190,255,' + (0.22 - k * 0.05) + ')';
        ctx.lineWidth = 3 + k * 7;
        ctx.beginPath(); ctx.arc(W / 2, cy, R + k * 4, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      }
      ctx.restore();
    }

    // Mercure et le Soleil
    var aMer = lisse(30, 38, score) * (1 - lisse(124, 134, score)) * (etat === 'menu' ? 0 : 1);
    if (aMer > 0.01 && texMercure) {
      var loinM = lisse(48, 72, score), RMg = Math.max(W, H) * 0.62;
      var RM = RMg + (Math.min(W, H) * 0.035 - RMg) * loinM;
      var mx = W * 0.72 + W * 0.12 * loinM, my = (H + RMg * 0.55 + (1 - lisse(30, 38, score)) * 260) * (1 - loinM) + H * 0.32 * loinM;
      ctx.save();
      ctx.globalAlpha = aMer;
      ctx.translate(mx, my); ctx.rotate(temps * 0.01);
      ctx.drawImage(texMercure, -RM, -RM, RM * 2, RM * 2);
      ctx.restore();
      if (loinM > 0.6) etiquette('Mercure', mx + RM + 9, my, aMer * (loinM - 0.6) * 2);
      var aSol = aMer * (1 - lisse(50, 58, score));
      if (aSol > 0.01) {
        var sx = W * 0.12, sy = 80;
        var gs = ctx.createRadialGradient(sx, sy, 0, sx, sy, 420);
        gs.addColorStop(0, 'rgba(255,250,235,' + (0.95 * aSol) + ')'); gs.addColorStop(0.06, 'rgba(255,230,190,' + (0.6 * aSol) + ')'); gs.addColorStop(0.3, 'rgba(255,170,90,' + (0.12 * aSol) + ')'); gs.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gs; ctx.fillRect(sx - 420, sy - 420, 840, 840);
      }
    }

    // Tours, qui s'enfonce à mesure qu'on monte
    var aTours = 1 - lisse(0.25, 0.62, p);
    if (aTours > 0.01 && pret(panorama)) {
      var hp = 640, wp = panorama.naturalWidth * hp / panorama.naturalHeight;
      var y0 = H - hp + p * 1100;
      ctx.save();
      ctx.globalAlpha = aTours;
      var x0 = -(defTours % wp);
      for (var xx = x0; xx < W; xx += wp) ctx.drawImage(panorama, xx, y0, wp, hp);
      // fondu entre le ciel de la photo et le ciel calculé
      var cy0 = melange(c[0], c[1], borne(y0 / H, 0, 1));
      var fondu = ctx.createLinearGradient(0, y0 - 2, 0, y0 + 190);
      fondu.addColorStop(0, rgb(cy0, 1)); fondu.addColorStop(1, rgb(cy0, 0));
      ctx.fillStyle = fondu; ctx.fillRect(0, y0 - 2, W, 192);
      ctx.restore();
    }
  }

  /* ---------- Décors précalculés ----------
     Les obstacles sont peints une fois dans des toiles hors écran, puis découpés
     à la bonne longueur à chaque image. Côté « embout » en haut de la toile ;
     la copie retournée sert aux colonnes qui descendent du plafond. */
  var S_DECOR = 2, LONG = 760, DECORS = {};
  function toileDecor(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.ceil(w * S_DECOR); c.height = Math.ceil(h * S_DECOR);
    var g = c.getContext('2d');
    g.scale(S_DECOR, S_DECOR);
    return { c: c, g: g, w: w, h: h, ox: 0 };
  }
  function retourner(src) {
    var d = toileDecor(src.w, src.h);
    d.ox = src.ox;
    d.g.translate(0, src.h); d.g.scale(1, -1);
    d.g.drawImage(src.c, 0, 0, src.w, src.h);
    d.g.setTransform(S_DECOR, 0, 0, S_DECOR, 0, 0);
    return d;
  }
  function hasard(n) {
    var s = n >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function rond(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
  function degrade(g, x0, x1, arrets) {
    var d = g.createLinearGradient(x0, 0, x1, 0);
    for (var i = 0; i < arrets.length; i += 2) d.addColorStop(arrets[i], arrets[i + 1]);
    return d;
  }
  // texte au pochoir couché le long d'une colonne, lisible de bas en haut
  function pochoir(d, texte, taille, couleur, distance, retourne, cx) {
    var g = d.g;
    g.save();
    g.translate(cx === undefined ? d.w / 2 : cx, retourne ? d.h - distance : distance);
    g.rotate(-Math.PI / 2);
    g.font = '900 ' + taille + 'px Pochoir, Impact, sans-serif';
    g.textAlign = retourne ? 'left' : 'right'; g.textBaseline = 'middle';
    g.fillStyle = couleur; g.fillText(texte, 0, 1);
    g.restore();
  }
  function paire(fabrique, texte) {
    var bas = fabrique(), haut = retourner(bas);
    if (texte) { texte(bas, false); texte(haut, true); }
    return { bas: bas, haut: haut };
  }
  function preparerDecors() { ['tuyau', 'mat', 'station', 'roche', 'piece', 'pieceRouge'].forEach(decor); }
  function decor(nom) {
    if (!DECORS[nom]) DECORS[nom] = FABRIQUES[nom]();
    return DECORS[nom];
  }

  /* zone 1 : conduite d'acier au-dessus de Tours */
  function corpsTuyau() {
    var w = 84, d = toileDecor(w, LONG), g = d.g, r = hasard(15), y, k;
    var cyl = degrade(g, 0, w, [0, '#15171a', 0.12, '#4a4f55', 0.3, '#c6cacf', 0.38, '#eef0f1', 0.5, '#9ba1a7', 0.78, '#3b3f45', 1, '#0c0d0f']);
    g.fillStyle = cyl; g.fillRect(0, 0, w, LONG);
    for (k = 0; k < 90; k++) {
      g.fillStyle = (r() < 0.5 ? 'rgba(255,255,255,' : 'rgba(0,0,0,') + (0.02 + r() * 0.05).toFixed(3) + ')';
      g.fillRect(r() * w, 0, 0.5 + r(), LONG);
    }
    for (y = 118; y < LONG; y += 168) {
      // coulures de rouille sous la bride
      for (k = 0; k < 5; k++) {
        var rx = 6 + r() * (w - 12), rl = 18 + r() * 90, cou = g.createLinearGradient(0, y + 12, 0, y + 12 + rl);
        cou.addColorStop(0, 'rgba(126,58,24,.42)'); cou.addColorStop(1, 'rgba(126,58,24,0)');
        g.fillStyle = cou; g.fillRect(rx, y + 12, 1 + r() * 2.5, rl);
      }
      g.fillStyle = cyl; g.fillRect(0, y, w, 12);
      var b = g.createLinearGradient(0, y, 0, y + 12);
      b.addColorStop(0, 'rgba(255,255,255,.6)'); b.addColorStop(0.2, 'rgba(255,255,255,.08)'); b.addColorStop(0.75, 'rgba(0,0,0,.2)'); b.addColorStop(1, 'rgba(0,0,0,.65)');
      g.fillStyle = b; g.fillRect(0, y, w, 12);
      g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, y + 12, w, 4);
      for (k = 0; k < 5; k++) {
        var bx = 9 + k * (w - 18) / 4;
        g.fillStyle = '#1c1e21'; rond(g, bx, y + 6, 2.3);
        g.fillStyle = 'rgba(255,255,255,.7)'; rond(g, bx - 0.6, y + 5.3, 0.9);
      }
    }
    // bande de danger contre l'embout
    g.save();
    g.beginPath(); g.rect(0, 5, w, 22); g.clip();
    g.fillStyle = '#e6e1d6'; g.fillRect(0, 5, w, 22);
    g.fillStyle = '#ff3a1d';
    for (var s = -34; s < w + 34; s += 16) { g.beginPath(); g.moveTo(s, 5); g.lineTo(s + 8, 5); g.lineTo(s + 30, 27); g.lineTo(s + 22, 27); g.closePath(); g.fill(); }
    g.restore();
    g.fillStyle = degrade(g, 0, w, [0, 'rgba(0,0,0,.8)', 0.28, 'rgba(0,0,0,0)', 0.38, 'rgba(255,255,255,.28)', 0.55, 'rgba(0,0,0,0)', 0.8, 'rgba(0,0,0,.35)', 1, 'rgba(0,0,0,.85)']);
    g.fillRect(0, 5, w, 22);
    g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, 27, w, 2);
    var ao = g.createLinearGradient(0, 0, 0, 9);
    ao.addColorStop(0, 'rgba(0,0,0,.65)'); ao.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = ao; g.fillRect(0, 0, w, 9);
    var sal = g.createLinearGradient(0, 0, 0, LONG);
    sal.addColorStop(0, 'rgba(24,18,12,0)'); sal.addColorStop(1, 'rgba(24,18,12,.4)');
    g.fillStyle = sal; g.fillRect(0, 0, w, LONG);
    return d;
  }
  function emboutTuyau() {
    var w = 98, h = 34, d = toileDecor(w, h), g = d.g;
    g.fillStyle = degrade(g, 0, w, [0, '#1d1f23', 0.1, '#5a5f66', 0.3, '#d3d6da', 0.37, '#fafbfb', 0.5, '#a9aeb4', 0.8, '#45494f', 1, '#101113']);
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, 0, w, 3);
    g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(0, 3, w, 1.2);
    g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(0, 22, w, 7);
    g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(0, h - 5, w, 1);
    g.fillStyle = '#08090a'; g.fillRect(5, h - 3, w - 10, 3);
    for (var k = 0; k < 6; k++) {
      var bx = 10 + k * (w - 20) / 5;
      g.fillStyle = '#26292d';
      g.beginPath();
      for (var a = 0; a < 6; a++) g.lineTo(bx + Math.cos(a * Math.PI / 3) * 3.4, 13 + Math.sin(a * Math.PI / 3) * 3.4);
      g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,.65)'; rond(g, bx - 0.9, 12.1, 1.1);
    }
    g.fillStyle = '#ebe8e1'; g.fillRect(w / 2 - 9, 18, 18, 6);
    g.fillStyle = '#ff3a1d'; g.fillRect(w / 2 - 9, 18, 5, 6);
    return d;
  }

  /* zone 2 : pylône de relais, balisé rouge et blanc */
  function corpsMat() {
    var w = 84, d = toileDecor(w, LONG), g = d.g, y, seg = 56;
    g.lineCap = 'round';
    g.strokeStyle = '#141a26'; g.lineWidth = 2;
    for (y = 0; y < LONG; y += seg) { g.beginPath(); g.moveTo(9, y + 4); g.lineTo(w - 9, y + seg - 4); g.moveTo(w - 9, y + 4); g.lineTo(9, y + seg - 4); g.stroke(); }
    g.strokeStyle = '#4b5567'; g.lineWidth = 2.6;
    for (y = 0; y < LONG; y += seg) { g.beginPath(); g.moveTo(9, y + 2); g.lineTo(w / 2, y + seg / 2); g.lineTo(w - 9, y + 2); g.moveTo(9, y + seg - 2); g.lineTo(w / 2, y + seg / 2); g.lineTo(w - 9, y + seg - 2); g.stroke(); }
    g.strokeStyle = 'rgba(160,190,230,.35)'; g.lineWidth = 0.8;
    for (y = 0; y < LONG; y += seg) { g.beginPath(); g.moveTo(9, y + 1); g.lineTo(w / 2, y + seg / 2 - 1); g.stroke(); }
    for (y = 0; y < LONG; y += seg) {
      g.fillStyle = '#39424f'; g.fillRect(6, y - 2, w - 12, 4);
      g.fillStyle = 'rgba(190,210,240,.35)'; g.fillRect(6, y - 2, w - 12, 1);
    }
    // câble d'alimentation et ses colliers
    g.strokeStyle = '#07090d'; g.lineWidth = 3.2;
    g.beginPath(); g.moveTo(w * 0.64, 0); g.lineTo(w * 0.64, LONG); g.stroke();
    g.fillStyle = '#5e6878';
    for (y = 14; y < LONG; y += 28) g.fillRect(w * 0.64 - 3, y, 6, 2);
    // montants peints par bandes rouges et blanches
    for (y = 0; y < LONG; y += 92) {
      var rouge = Math.floor(y / 92) % 2 === 0;
      g.fillStyle = rouge ? '#c8341f' : '#d9d4ca';
      g.fillRect(0, y, 9, 92); g.fillRect(w - 9, y, 9, 92);
    }
    var mont = degrade(g, 0, 9, [0, 'rgba(0,0,0,.6)', 0.35, 'rgba(255,255,255,.22)', 0.6, 'rgba(0,0,0,0)', 1, 'rgba(0,0,0,.55)']);
    g.fillStyle = mont; g.fillRect(0, 0, 9, LONG);
    g.save(); g.translate(w - 9, 0); g.fillStyle = mont; g.fillRect(0, 0, 9, LONG); g.restore();
    g.fillStyle = 'rgba(0,0,0,.5)';
    for (y = 0; y < LONG; y += 46) { g.fillRect(0, y, 9, 1); g.fillRect(w - 9, y, 9, 1); }
    // feux secondaires éteints
    for (y = 150; y < LONG; y += 184) { g.fillStyle = '#2a0b06'; g.fillRect(-1, y, 4, 6); g.fillRect(w - 3, y, 4, 6); }
    // passage à la nuit
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(5,12,32,.45)'; g.fillRect(0, 0, w, LONG);
    g.globalCompositeOperation = 'source-over';
    return d;
  }
  function emboutMat() {
    var w = 98, h = 34, d = toileDecor(w, h), g = d.g;
    g.fillStyle = degrade(g, 0, w, [0, '#090b10', 0.2, '#2d3442', 0.4, '#56607a', 0.55, '#2b3240', 1, '#07080b']);
    g.fillRect(2, 2, w - 4, h - 8);
    g.fillStyle = 'rgba(0,0,0,.55)';
    for (var y = 7; y < h - 9; y += 3) g.fillRect(14, y, 30, 1.2);
    g.fillStyle = '#0d1018'; g.fillRect(52, 6, 32, 14);
    g.fillStyle = '#3dff6b'; g.fillRect(55, 9, 3, 3);
    g.fillStyle = '#123d1d'; g.fillRect(61, 9, 3, 3); g.fillRect(67, 9, 3, 3);
    g.save();
    g.beginPath(); g.rect(0, h - 7, w, 7); g.clip();
    g.fillStyle = '#d9d4ca'; g.fillRect(0, h - 7, w, 7);
    g.fillStyle = '#c8341f';
    for (var s = -10; s < w + 10; s += 14) g.fillRect(s, h - 7, 7, 7);
    g.restore();
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(5,12,32,.35)'; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = 'rgba(170,200,255,.35)'; g.fillRect(2, 2, w - 4, 1);
    return d;
  }

  /* zone 3 : modules de station en orbite */
  function corpsStation() {
    var w = 58, aile = 58, d = toileDecor(w + aile * 2, LONG), g = d.g, r = hasard(22), y, k;
    d.ox = aile;
    g.translate(aile, 0);
    function module(y0, hh) {
      g.fillStyle = degrade(g, 0, w, [0, '#34332f', 0.14, '#8d8a83', 0.33, '#e4dfd5', 0.43, '#faf7f0', 0.6, '#b4b0a7', 0.85, '#55534e', 1, '#1f1e1c']);
      g.fillRect(0, y0, w, hh);
      for (var yy = y0 + 12; yy < y0 + hh - 4; yy += 22) {
        g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, yy, w, 1);
        g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, yy + 1, w, 0.7);
      }
      g.fillStyle = 'rgba(214,170,60,.9)';
      for (yy = y0 + 18; yy < y0 + hh - 18; yy += 30) g.fillRect(5, yy, 1.4, 12);
      var cy = y0 + hh - 24;
      g.fillStyle = '#9a968e'; rond(g, w / 2, cy, 8);
      g.fillStyle = '#04060b'; rond(g, w / 2, cy, 6);
      g.strokeStyle = 'rgba(130,180,255,.7)'; g.lineWidth = 1.2;
      g.beginPath(); g.arc(w / 2, cy, 4, Math.PI * 1.05, Math.PI * 1.45); g.stroke();
      g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, y0, w, 2); g.fillRect(0, y0 + hh - 2, w, 2);
    }
    function or(y0, hh) {
      g.fillStyle = degrade(g, 0, w, [0, '#3a2808', 0.18, '#8a6420', 0.38, '#e6be62', 0.46, '#fbe39a', 0.62, '#b8872e', 1, '#2c1d05']);
      g.fillRect(2, y0, w - 4, hh);
      for (var c = 0; c < 70; c++) {
        var px = 2 + r() * (w - 4), py = y0 + r() * hh, t = 2 + r() * 7;
        g.fillStyle = r() < 0.5 ? 'rgba(255,244,200,.22)' : 'rgba(70,40,0,.25)';
        g.beginPath(); g.moveTo(px, py); g.lineTo(px + t, py + r() * 3 - 1.5); g.lineTo(px + r() * t, py + t * 0.8); g.closePath(); g.fill();
      }
      g.fillStyle = 'rgba(25,16,2,.8)';
      for (var yy = y0 + 10; yy < y0 + hh; yy += 28) g.fillRect(2, yy, w - 4, 2.5);
    }
    function treillis(y0, hh) {
      g.strokeStyle = '#6a717b'; g.lineWidth = 2;
      g.beginPath();
      g.moveTo(8, y0); g.lineTo(8, y0 + hh); g.moveTo(w - 8, y0); g.lineTo(w - 8, y0 + hh);
      for (var yy = y0; yy < y0 + hh - 1; yy += 14) { g.moveTo(8, yy); g.lineTo(w - 8, Math.min(y0 + hh, yy + 14)); }
      g.stroke();
      g.fillStyle = '#2a2e35'; g.fillRect(w / 2 - 5, y0, 10, hh);
      g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(w / 2 - 5, y0, 2, hh);
    }
    function panneaux(cy) {
      for (var cote = -1; cote <= 1; cote += 2) {
        var x0 = cote < 0 ? -aile : w + 6, lw = aile - 6;
        g.fillStyle = '#8f949b'; g.fillRect(cote < 0 ? -6 : w, cy - 1.5, 6, 3);
        g.fillStyle = degrade(g, x0, x0 + lw, [0, '#071026', 0.45, '#1f4a8c', 0.55, '#3a6fbf', 0.7, '#14326a', 1, '#060d20']);
        g.fillRect(x0, cy - 17, lw, 34);
        g.strokeStyle = 'rgba(150,190,255,.35)'; g.lineWidth = 0.6;
        g.beginPath();
        for (var i = 1; i < 6; i++) { g.moveTo(x0 + i * lw / 6, cy - 17); g.lineTo(x0 + i * lw / 6, cy + 17); }
        g.moveTo(x0, cy); g.lineTo(x0 + lw, cy);
        g.stroke();
        g.strokeStyle = '#c9a24a'; g.lineWidth = 1.2; g.strokeRect(x0, cy - 17, lw, 34);
      }
    }
    function radiateurs(cy) {
      for (var cote = -1; cote <= 1; cote += 2) {
        var x0 = cote < 0 ? -aile + 14 : w + 4, lw = aile - 18;
        g.fillStyle = '#d6d2c8'; g.fillRect(x0, cy - 10, lw, 20);
        g.fillStyle = 'rgba(0,0,0,.22)';
        for (var i = 3; i < lw; i += 5) g.fillRect(x0 + i, cy - 10, 1, 20);
        g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x0, cy + 8, lw, 2);
      }
    }
    // adaptateur d'amarrage, toujours tourné vers le passage
    g.fillStyle = '#4a4843';
    g.beginPath(); g.moveTo(w * 0.18, 0); g.lineTo(w * 0.82, 0); g.lineTo(w, 22); g.lineTo(0, 22); g.closePath(); g.fill();
    g.fillStyle = degrade(g, 0, w, [0, 'rgba(0,0,0,.6)', 0.4, 'rgba(255,255,255,.35)', 0.6, 'rgba(255,255,255,0)', 1, 'rgba(0,0,0,.6)']);
    g.fill();
    g.fillStyle = '#0b0c0e'; g.fillRect(w * 0.3, 0, w * 0.4, 3);
    g.fillStyle = '#d9d4ca'; g.fillRect(w * 0.18, 8, w * 0.64, 2);
    var motif = [['module', 112], ['treillis', 46, panneaux], ['or', 86], ['treillis', 40, radiateurs]];
    y = 22; k = 0;
    while (y < LONG) {
      var m = motif[k % motif.length];
      if (m[0] === 'module') module(y, m[1]);
      else if (m[0] === 'or') or(y, m[1]);
      else { treillis(y, m[1]); m[2](y + m[1] / 2); }
      y += m[1]; k++;
    }
    g.setTransform(S_DECOR, 0, 0, S_DECOR, 0, 0);
    return d;
  }

  /* zone 4 : basalte de Mercure */
  function basalte() {
    var T = 256, d = toileDecor(T, T), g = d.g, r = hasard(427), i, ox, oy;
    g.fillStyle = '#110d0b'; g.fillRect(0, 0, T, T);
    function partout(fn) { for (ox = -T; ox <= T; ox += T) for (oy = -T; oy <= T; oy += T) fn(ox, oy); }
    for (i = 0; i < 240; i++) {
      var x = r() * T, y = r() * T, ra = 3 + Math.pow(r(), 2) * 22, c = r() < 0.55 ? 'rgba(0,0,0,' + (0.15 + r() * 0.3).toFixed(2) + ')' : 'rgba(120,96,80,' + (0.03 + r() * 0.06).toFixed(2) + ')';
      partout(function (a, b) { g.fillStyle = c; rond(g, x + a, y + b, ra); });
    }
    var N = 4, P = [];
    for (i = 0; i < N * N; i++) P.push([(i % N) * T / N + (r() - 0.5) * 30, Math.floor(i / N) * T / N + (r() - 0.5) * 30]);
    function pt(ix, iy) { var p = P[((iy + N) % N) * N + ((ix + N) % N)]; return [p[0] + Math.floor(ix / N) * T, p[1] + Math.floor(iy / N) * T]; }
    partout(function (a, b) {
      for (var iy = 0; iy < N; iy++) for (var ix = 0; ix < N; ix++) {
        var p = pt(ix, iy), voisins = [pt(ix + 1, iy), pt(ix, iy + 1), pt(ix + 1, iy + 1)];
        for (var v = 0; v < 3; v++) {
          g.strokeStyle = 'rgba(0,0,0,.42)'; g.lineWidth = 1.6;
          g.beginPath(); g.moveTo(p[0] + a, p[1] + b); g.lineTo(voisins[v][0] + a, voisins[v][1] + b); g.stroke();
          g.strokeStyle = 'rgba(255,196,150,.045)'; g.lineWidth = 1;
          g.beginPath(); g.moveTo(p[0] + a + 1.2, p[1] + b + 1.2); g.lineTo(voisins[v][0] + a + 1.2, voisins[v][1] + b + 1.2); g.stroke();
        }
      }
    });
    for (i = 0; i < 70; i++) {
      var vx = r() * T, vy = r() * T, vr = 0.8 + r() * 2.2;
      partout(function (a, b) {
        g.fillStyle = 'rgba(0,0,0,.7)'; rond(g, vx + a, vy + b, vr);
        g.fillStyle = 'rgba(255,190,140,.12)'; rond(g, vx + a + vr * 0.35, vy + b + vr * 0.4, vr * 0.55);
      });
    }
    for (i = 0; i < 2200; i++) {
      g.fillStyle = r() < 0.5 ? 'rgba(255,225,200,' + (0.03 + r() * 0.08).toFixed(3) + ')' : 'rgba(0,0,0,.3)';
      g.fillRect(r() * T, r() * T, 1, 1);
    }
    return d;
  }

  var FABRIQUES = {
    tuyau: function () {
      return {
        corps: paire(corpsTuyau, function (d, ret) { pochoir(d, 'DBV 15', 30, 'rgba(10,10,12,.45)', 44, ret); }),
        embout: paire(emboutTuyau)
      };
    },
    mat: function () {
      return {
        corps: paire(corpsMat),
        embout: paire(emboutMat, function (d, ret) {
          d.g.fillStyle = '#8a94a6'; d.g.font = '500 6px Plex, monospace'; d.g.textBaseline = 'top';
          d.g.fillText('B101 RLY', 55, ret ? 15.5 : 13.5);
        })
      };
    },
    station: function () {
      return { corps: paire(corpsStation, function (d, ret) { pochoir(d, 'B101', 22, 'rgba(255,58,29,.8)', 32, ret, d.ox + 29); }) };
    },
    roche: function () {
      var t = basalte(), modele = null;
      return {
        motif: function () {
          if (!modele) modele = ctx.createPattern(t.c, 'repeat');
          return modele;
        }
      };
    },
    piece: function () { return fabriquerPiece(['#c4ffd2', '#1fae45', '#09501d', '#d4ffde', '#5cff86', '#17a03d', 'rgba(4,40,14,', '#05351a', '61,255,107']); },
    pieceRouge: function () { return fabriquerPiece(['#ffd0c4', '#d4321a', '#5e0d04', '#ffe0d8', '#ff5a3c', '#b0230f', 'rgba(60,6,0,', '#3d0802', '255,58,29']); }
  };
  function fabriquerPiece(k) {
    {
      var face = toileDecor(36, 36), g = face.g, c = 18, R = 15;
      var tranche = g.createLinearGradient(0, 0, 36, 36);
      tranche.addColorStop(0, k[0]); tranche.addColorStop(0.5, k[1]); tranche.addColorStop(1, k[2]);
      g.fillStyle = tranche; rond(g, c, c, R);
      var f = g.createRadialGradient(c - 5, c - 6, 1, c, c, R - 2.4);
      f.addColorStop(0, k[3]); f.addColorStop(0.45, k[4]); f.addColorStop(1, k[5]);
      g.fillStyle = f; rond(g, c, c, R - 2.4);
      g.strokeStyle = k[6] + '.5)'; g.lineWidth = 0.7;
      g.beginPath(); g.arc(c, c, R - 4.6, 0, Math.PI * 2); g.stroke();
      g.fillStyle = k[6] + '.35)';
      for (var i = 0; i < 30; i++) { var a = i / 30 * Math.PI * 2; g.fillRect(c + Math.cos(a) * (R - 1.2) - 0.4, c + Math.sin(a) * (R - 1.2) - 0.4, 0.8, 0.8); }
      g.font = '900 16px Pochoir, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = 'rgba(255,255,255,.6)'; g.fillText('15', c - 0.6, c + 0.3);
      g.fillStyle = k[7]; g.fillText('15', c + 0.4, c + 1.3);
      var halo = toileDecor(64, 64), gh = halo.g;
      var hg = gh.createRadialGradient(32, 32, 8, 32, 32, 32);
      hg.addColorStop(0, 'rgba(' + k[8] + ',.35)'); hg.addColorStop(1, 'rgba(' + k[8] + ',0)');
      gh.fillStyle = hg; gh.fillRect(0, 0, 64, 64);
      return { face: face, halo: halo };
    }
  }

  function colonne(p, x, yA, yB, versLeHaut) {
    var len = Math.min(yB - yA, LONG);
    if (len < 1) return;
    var s = versLeHaut ? p.haut : p.bas;
    var sy = versLeHaut ? (s.h - len) * S_DECOR : 0;
    ctx.drawImage(s.c, 0, sy, s.c.width, len * S_DECOR, x - s.ox, versLeHaut ? yB - len : yA, s.w, len);
  }
  function lueur(x, y, rayon, couleur, alpha) {
    var g = ctx.createRadialGradient(x, y, 0, x, y, rayon);
    g.addColorStop(0, 'rgba(' + couleur + ',' + alpha.toFixed(3) + ')'); g.addColorStop(1, 'rgba(' + couleur + ',0)');
    ctx.fillStyle = g; ctx.fillRect(x - rayon, y - rayon, rayon * 2, rayon * 2);
  }

  function tuyau(o) {
    var mat = o.zone === 1, d = decor(mat ? 'mat' : 'tuyau'), x = o.x;
    colonne(d.corps, x, -10, o.haut - 34, true);
    colonne(d.corps, x, o.bas + 34, H + 10, false);
    // les embouts sont peints embouchure en bas : l'original coiffe la colonne du haut
    ctx.drawImage(d.embout.bas.c, x - 7, o.haut - 34, 98, 34);
    ctx.drawImage(d.embout.haut.c, x - 7, o.bas, 98, 34);
    if (mat) {
      var on = Math.sin(temps * 5 + o.graine) > 0.1;
      var ys = [o.haut - 17, o.bas + 17];
      for (var i = 0; i < 2; i++) {
        ctx.fillStyle = on ? '#ff3a1d' : '#3d0c06';
        ctx.fillRect(x - 10, ys[i] - 3, 5, 6); ctx.fillRect(x + o.w + 5, ys[i] - 3, 5, 6);
        if (on) { lueur(x - 7, ys[i], 26, '255,58,29', 0.45); lueur(x + o.w + 7, ys[i], 26, '255,58,29', 0.45); }
      }
    }
  }

  function station(o) {
    var d = decor('station');
    colonne(d.corps, o.x, -10, o.haut, true);
    colonne(d.corps, o.x, o.bas, H + 10, false);
    var vert = Math.sin(temps * 4 + o.graine) > 0.55, rouge = Math.sin(temps * 4 + o.graine + 2.4) > 0.7;
    var pts = [[o.x + 4, o.haut - 6, vert, '61,255,107', '#3dff6b'], [o.x + o.w - 4, o.haut - 6, rouge, '255,58,29', '#ff3a1d'], [o.x + 4, o.bas + 6, vert, '61,255,107', '#3dff6b'], [o.x + o.w - 4, o.bas + 6, rouge, '255,58,29', '#ff3a1d']];
    for (var i = 0; i < 4; i++) {
      var p = pts[i];
      ctx.fillStyle = p[2] ? p[4] : 'rgba(255,255,255,.12)';
      ctx.fillRect(p[0] - 1.5, p[1] - 1.5, 3, 3);
      if (p[2]) lueur(p[0], p[1], 14, p[3], 0.55);
    }
  }

  var TEINTES_ROCHE = {
    3: { lave: '255,80,20', fil: '255,150,60', pointe: '255,120,40', pointe2: '200,50,10', bord: '255,170,90', lueur: '255,100,30', voile: '' },
    4: { lave: '255,150,40', fil: '255,236,160', pointe: '255,205,100', pointe2: '240,100,20', bord: '255,232,170', lueur: '255,170,60', voile: 'rgba(255,120,40,.12)' },
    6: { lave: '60,210,255', fil: '180,255,245', pointe: '100,230,255', pointe2: '120,60,220', bord: '175,240,255', lueur: '120,100,255', voile: 'rgba(80,40,160,.3)' }
  };
  function cheminsRoche(o) {
    o.chemins = []; o.lave = [];
    for (var f = 0; f < 2; f++) {
      var c = new Path2D(), pts = o.formes[f], cr = o.fissures[f], l = new Path2D(), i, k;
      c.moveTo(pts[0][0], pts[0][1]);
      for (i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
      c.closePath();
      for (k = 0; k < cr.length; k++) {
        l.moveTo(cr[k][0][0], cr[k][0][1]);
        for (i = 1; i < cr[k].length; i++) l.lineTo(cr[k][i][0], cr[k][i][1]);
      }
      o.chemins.push(c); o.lave.push(l);
    }
    o.modele = degrade(ctx, -10, o.w + 10, [0, 'rgba(255,190,140,.16)', 0.18, 'rgba(0,0,0,0)', 0.6, 'rgba(0,0,0,.35)', 1, 'rgba(0,0,0,.8)']);
  }
  function dessinerRoche(o) {
    if (!o.chemins) cheminsRoche(o);
    var motif = decor('roche').motif(), pouls = 0.55 + 0.45 * Math.sin(temps * 2.6 + o.graine);
    var tr = TEINTES_ROCHE[o.zone] || TEINTES_ROCHE[3];
    var decale = motif.setTransform && typeof DOMMatrix !== 'undefined';
    ctx.save();
    ctx.translate(o.x, 0);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (var f = 0; f < 2; f++) {
      var chemin = o.chemins[f], pointe = f === 0 ? o.haut : o.bas, sens = f === 0 ? -1 : 1, k;
      if (decale) motif.setTransform(new DOMMatrix([1 / S_DECOR, 0, 0, 1 / S_DECOR, o.graine % 256, f * 97]));
      ctx.fillStyle = motif; ctx.fill(chemin);
      ctx.fillStyle = o.modele; ctx.fill(chemin);
      if (tr.voile) { ctx.fillStyle = tr.voile; ctx.fill(chemin); }
      ctx.save();
      ctx.clip(chemin);
      // joints des colonnes de basalte
      for (k = 0; k < o.joints.length; k++) {
        ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(o.joints[k], -10, 2, H + 20);
        ctx.fillStyle = 'rgba(255,200,160,.07)'; ctx.fillRect(o.joints[k] + 2, -10, 1.2, H + 20);
      }
      // lave qui remonte par les fissures
      ctx.strokeStyle = 'rgba(' + tr.lave + ',' + (0.22 * pouls).toFixed(3) + ')'; ctx.lineWidth = 7; ctx.stroke(o.lave[f]);
      ctx.strokeStyle = 'rgba(' + tr.fil + ',' + (0.55 + 0.35 * pouls).toFixed(3) + ')'; ctx.lineWidth = 1.8; ctx.stroke(o.lave[f]);
      // pointe chauffée à blanc
      var ch = ctx.createLinearGradient(0, pointe, 0, pointe + sens * 120);
      ch.addColorStop(0, 'rgba(' + tr.pointe + ',' + (0.5 + 0.25 * pouls).toFixed(3) + ')'); ch.addColorStop(0.35, 'rgba(' + tr.pointe2 + ',.18)'); ch.addColorStop(1, 'rgba(' + tr.pointe2 + ',0)');
      ctx.fillStyle = ch; ctx.fillRect(-14, Math.min(pointe, pointe + sens * 120), o.w + 28, 120);
      ctx.restore();
      ctx.strokeStyle = 'rgba(210,180,160,.2)'; ctx.lineWidth = 1; ctx.stroke(chemin);
      var li = ctx.createLinearGradient(0, pointe, 0, pointe + sens * 200);
      li.addColorStop(0, 'rgba(' + tr.bord + ',' + (0.75 + 0.2 * pouls).toFixed(3) + ')'); li.addColorStop(1, 'rgba(' + tr.lave + ',0)');
      ctx.strokeStyle = li; ctx.lineWidth = 1.6; ctx.stroke(chemin);
      lueur(o.w / 2, pointe, 70, tr.lueur, 0.16 + 0.1 * pouls);
    }
    ctx.restore();
  }

  function dessinerPiece(o, by) {
    var d = decor(o.rouge ? 'pieceRouge' : 'piece'), lx = Math.cos(o.phase * 0.7), ax = Math.max(0.1, Math.abs(lx));
    ctx.save();
    ctx.translate(o.x, by);
    ctx.drawImage(d.halo.c, -32, -32, 64, 64);
    ctx.save();
    ctx.scale(ax, 1);
    if (ax < 0.97) { ctx.fillStyle = o.rouge ? '#5e0d04' : '#0a5221'; rond(ctx, (lx > 0 ? -1 : 1) * 2.6 / ax * (1 - ax), 0, 15); }
    ctx.drawImage(d.face.c, -18, -18, 36, 36);
    ctx.restore();
    var eclat = borne((ax - 0.86) / 0.14, 0, 1);
    if (eclat > 0) {
      ctx.fillStyle = 'rgba(255,255,255,' + (0.9 * eclat).toFixed(3) + ')';
      ctx.fillRect(-7.5, -14, 1.2, 9); ctx.fillRect(-11.5, -10, 9, 1.2);
    }
    ctx.restore();
  }

  function dessinerBouclier(o, by) {
    var r = o.r, t = o.phase, i;
    ctx.save();
    ctx.translate(o.x, by);
    lueur(0, 0, r * 2.4, '61,255,107', 0.22 + 0.08 * Math.sin(t * 2));
    ctx.beginPath();
    for (i = 0; i < 6; i++) ctx.lineTo(Math.cos(i * Math.PI / 3 + Math.PI / 6) * r, Math.sin(i * Math.PI / 3 + Math.PI / 6) * r);
    ctx.closePath();
    ctx.fillStyle = 'rgba(6,40,16,.65)'; ctx.fill();
    ctx.strokeStyle = '#3dff6b'; ctx.lineWidth = 2; ctx.stroke();
    ctx.save();
    ctx.clip();
    var bal = ((t * 9) % (r * 4)) - r * 2;
    ctx.fillStyle = 'rgba(61,255,107,.22)'; ctx.fillRect(-r, bal, r * 2, 5);
    ctx.restore();
    ctx.rotate(t * 0.7);
    ctx.strokeStyle = 'rgba(61,255,107,.85)'; ctx.lineWidth = 2;
    for (i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(0, 0, r + 7 + Math.sin(t * 2) * 1.5, i * 2.094, i * 2.094 + 1.25); ctx.stroke(); }
    ctx.fillStyle = '#3dff6b';
    for (i = 0; i < 3; i++) { var a = i * 2.094 + 1.6; ctx.fillRect(Math.cos(a) * (r + 7) - 1.5, Math.sin(a) * (r + 7) - 1.5, 3, 3); }
    ctx.rotate(-t * 0.7);
    ctx.fillStyle = '#3dff6b'; ctx.font = '600 12px Plex, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('A15', 0, 1);
    ctx.restore();
  }

  // vapeur, braises et gouttes de lave qui s'échappent des décors
  function emanations(dt) {
    for (var i = 0; i < obstacles.length; i++) {
      var o = obstacles[i];
      if (o.brise || o.x > W + 20 || o.x + o.w < -20) continue;
      if (o.type === 'tuyau' && o.zone === 0) {
        if (Math.random() < dt * 2.2) particule(o.x + al(0.25, 0.75) * o.w, o.haut + 2, al(-12, 12), al(18, 46), al(0.7, 1.2), al(5, 8), '#f2f4f5', -10, 1);
        if (Math.random() < dt * 2.2) particule(o.x + al(0.25, 0.75) * o.w, o.bas - 2, al(-12, 12), -al(30, 60), al(0.7, 1.2), al(5, 8), '#f2f4f5', -25, 1);
      } else if (o.type === 'roche') {
        var cristal = o.zone === 6;
        if (Math.random() < dt * 5) particule(o.x + al(0.2, 0.8) * o.w, o.bas - 2, al(-20, 20), -al(40, 110), al(0.6, 1.3), al(1.5, 3), cristal ? (Math.random() < 0.5 ? '#9ff0ff' : '#a88bff') : (Math.random() < 0.5 ? '#ffb347' : '#ff5a1f'), -40, 2);
        if (Math.random() < dt * 1.6) particule(o.x + al(0.3, 0.7) * o.w, o.haut + 4, 0, al(10, 40), al(0.5, 0.9), al(2, 3.5), cristal ? '#7fe8ff' : '#ff7a2a', 520, 2);
      }
    }
  }

  function dessinerTete(id, x, y, hauteur, angle, alpha) {
    var img = images[id];
    if (!pret(img)) return;
    var w = hauteur * img.naturalWidth / img.naturalHeight;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(angle);
    if (alpha !== undefined) ctx.globalAlpha = alpha;
    ctx.drawImage(img, -w / 2, -hauteur / 2, w, hauteur);
    ctx.restore();
  }

  function dessiner(dt) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, toile.width, toile.height);
    var sx = secousse ? al(-1, 1) * secousse : 0, sy = secousse ? al(-1, 1) * secousse : 0;
    ctx.setTransform(ech, 0, 0, ech, sx * ech, sy * ech);
    dessinerFond(dt);

    var i, o;
    for (i = 0; i < obstacles.length; i++) {
      o = obstacles[i];
      ctx.save();
      if (o.brise) ctx.globalAlpha = 0.25;
      if (o.type === 'tuyau') tuyau(o);
      else if (o.type === 'satellite') station(o);
      else dessinerRoche(o);
      ctx.restore();
    }

    for (i = 0; i < objets.length; i++) {
      o = objets[i];
      var by = o.y + Math.sin(o.phase) * 5;
      if (o.type === 'piece') dessinerPiece(o, by);
      else dessinerBouclier(o, by);
    }

    for (i = 0; i < dangers.length; i++) {
      o = dangers[i];
      if (!o.pirate) { dessinerTete(o.tete, o.x, o.y, 48, o.rot); continue; }
      var gl = Math.random() < 0.25 ? al(-6, 6) : 0;
      dessinerTete(o.tete, o.x + gl, o.y, 48, o.rot, 0.38);
      ctx.save();
      ctx.strokeStyle = 'rgba(61,255,107,.85)'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]);
      ctx.strokeRect(o.x - 28, o.y - 30, 56, 60); ctx.setLineDash([]);
      ctx.fillStyle = '#3dff6b'; ctx.font = '500 11px Plex, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('piraté', o.x, o.y - 40);
      ctx.restore();
    }

    for (i = 0; i < eruptions.length; i++) {
      o = eruptions[i];
      if (o.t < 0.95) {
        var a = 0.25 + 0.25 * Math.sin(o.t * 30);
        var coul = o.pirate ? '61,255,107' : '255,58,29';
        ctx.fillStyle = 'rgba(' + coul + ',' + (o.pirate ? a * 0.5 : a).toFixed(2) + ')';
        ctx.fillRect(0, o.y - o.h / 2, W, o.h);
        ctx.strokeStyle = 'rgba(' + coul + ',.9)'; ctx.lineWidth = 1; ctx.setLineDash([12, 8]);
        ctx.strokeRect(-2, o.y - o.h / 2, W + 4, o.h); ctx.setLineDash([]);
        ctx.fillStyle = o.pirate ? '#3dff6b' : '#ff3a1d'; ctx.font = '500 13px Plex, monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(o.pirate ? 'éruption solaire piratée : tir annulé' : 'éruption solaire imminente', 16, o.y);
      } else if (o.pirate) {
        // rien ne sort : le tir a été coupé à la source
      } else if (o.t < 1.45) {
        var k = 1 - Math.abs((o.t - 1.2) / 0.25);
        var g = ctx.createLinearGradient(0, o.y - o.h, 0, o.y + o.h);
        g.addColorStop(0, 'rgba(255,120,40,0)'); g.addColorStop(0.4, 'rgba(255,170,80,' + (0.8 * k + 0.2) + ')'); g.addColorStop(0.5, 'rgba(255,250,235,1)'); g.addColorStop(0.6, 'rgba(255,170,80,' + (0.8 * k + 0.2) + ')'); g.addColorStop(1, 'rgba(255,120,40,0)');
        ctx.fillStyle = g; ctx.fillRect(0, o.y - o.h, W, o.h * 2);
      }
    }

    var enInvasion = !!invasion && (etat === 'invasion' || (etat === 'pause' && pauseAvant === 'invasion'));
    if (enInvasion) invasion.dessiner(ctx);

    for (i = 0; i < particules.length; i++) {
      var p = particules[i], v = Math.max(0, p.vie / p.max);
      ctx.fillStyle = p.c;
      if (p.f === 1) { ctx.globalAlpha = v * 0.3; rond(ctx, p.x, p.y, p.t * (2.2 - v * 1.2)); continue; }
      ctx.globalAlpha = v;
      ctx.fillRect(p.x - p.t / 2, p.y - p.t / 2, p.t, p.t);
      if (p.f === 2) { ctx.globalAlpha = v * 0.22; ctx.fillRect(p.x - p.t * 1.6, p.y - p.t * 1.6, p.t * 3.2, p.t * 3.2); }
    }
    ctx.globalAlpha = 1;

    if (etat !== 'menu' && etat !== 'fin' && !enInvasion) {
      var clignote = joueur.invuln > 0 && Math.floor(temps * 18) % 2 === 0;
      if (!clignote) dessinerTete(TETES[choix].id, joueur.xa, joueur.y, 62, joueur.angle);
      if (joueur.bouclier) {
        ctx.strokeStyle = 'rgba(61,255,107,' + (0.6 + 0.3 * Math.sin(temps * 8)).toFixed(2) + ')';
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(joueur.xa, joueur.y, 42, 0, Math.PI * 2); ctx.stroke();
      }
    }

    if (enInvasion) invasion.dessinerDessus(ctx);
    if (etat === 'reprise') {
      var compte = Math.max(1, 3 - Math.floor(repriseT / 0.7));
      var phaseC = (repriseT % 0.7) / 0.7;
      ctx.save();
      ctx.globalAlpha = 1 - phaseC * 0.7;
      ctx.font = '900 ' + Math.round(Math.min(160, W * 0.3) * (1.4 - phaseC * 0.4)) + 'px Pochoir, Impact, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ebe8e1';
      ctx.fillText(String(compte), W / 2, H * 0.42);
      ctx.globalAlpha = 1;
      ctx.font = '400 14px Plex, monospace'; ctx.fillStyle = '#3dff6b';
      ctx.fillText('reprise du vol, gravité rétablie dans ' + compte + ' s', W / 2, H * 0.42 + 90);
      ctx.restore();
    }

    // interface
    if (!enInvasion && (etat === 'jeu' || etat === 'decollage' || etat === 'mort' || etat === 'pause' || etat === 'reprise')) {
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.font = '900 ' + Math.round(86 * popScore) + 'px Pochoir, Impact, sans-serif';
      ctx.fillStyle = progression < 0.3 ? 'rgba(8,8,10,.92)' : '#ebe8e1';
      ctx.fillText(String(score), W / 2, 22);
      ctx.restore();
      // sur écran étroit, les informations passent en bas pour ne pas heurter le score
      var etroit = W < 620, yInfo = etroit ? H - 74 : 22;
      ctx.font = '400 13px Plex, monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillStyle = (progression < 0.3 && !etroit) ? 'rgba(8,8,10,.8)' : 'rgba(235,232,225,.85)';
      if (etroit) { ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 6; }
      ctx.fillText(ZONES[zone].nom, 18, yInfo);
      ctx.fillText(altitudeTexte(), 18, yInfo + 20);
      if (joueur.bouclier) { ctx.fillStyle = '#3dff6b'; ctx.fillText('bouclier article 15 actif', 18, yInfo + 40); }
      if (etroit) ctx.restore();
    }
    if (etat === 'decollage') {
      ctx.save();
      ctx.globalAlpha = 1 - lisse(0.5, 0.95, decollageT);
      ctx.font = '900 ' + Math.round(Math.min(120, W * 0.17)) + 'px Pochoir, Impact, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ebe8e1'; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 3;
      ctx.strokeText('DÉCOLLAGE', W / 2, H * 0.4); ctx.fillText('DÉCOLLAGE', W / 2, H * 0.4);
      ctx.restore();
    }
    if (banniere) {
      var bt = banniere.t, ap = lisse(0, 0.25, bt) * (1 - lisse(2.1, 2.6, bt));
      var dxb = (1 - lisse(0, 0.35, bt)) * -80;
      ctx.save();
      ctx.globalAlpha = ap;
      ctx.fillStyle = 'rgba(2,2,3,.72)'; ctx.fillRect(0, H * 0.42 - 48, W, 96);
      ctx.font = '900 ' + Math.round(Math.min(66, W * 0.085)) + 'px Pochoir, Impact, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = ['#ebe8e1', '#ebe8e1', '#ebe8e1', '#ff3a1d', '#ffb347', '#b9c6ff', '#7fe8ff'][zone] || '#ebe8e1';
      ctx.fillText(banniere.texte.toUpperCase(), W / 2 + dxb, H * 0.42 + 2);
      ctx.restore();
    }
    if (tampons.length) {
      var tp = tampons[0], ta = lisse(0, 0.18, tp.t) * (1 - lisse(2.7, 3.2, tp.t));
      var tj = tp.t < 0.35 ? (Math.random() - 0.5) * 14 : 0;
      ctx.save();
      ctx.globalAlpha = ta;
      var ty = (etat === 'menu' || etat === 'fin') ? H - 64 : H * 0.2, tw = Math.min(W - 40, 520);
      ctx.fillStyle = 'rgba(2,2,3,.86)'; ctx.fillRect(W / 2 - tw / 2 + tj, ty - 46, tw, 98);
      ctx.strokeStyle = '#3dff6b'; ctx.lineWidth = 2; ctx.strokeRect(W / 2 - tw / 2 + tj, ty - 46, tw, 98);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '500 13px Plex, monospace'; ctx.fillStyle = '#3dff6b';
      ctx.fillText(tp.haut, W / 2 + tj, ty - 22);
      ctx.font = '900 ' + Math.round(Math.min(44, W * 0.07)) + 'px Pochoir, Impact, sans-serif';
      ctx.fillStyle = '#ff3a1d'; ctx.fillText(tp.titre.toUpperCase(), W / 2 + tj + 3, ty + 16);
      ctx.fillStyle = '#ebe8e1'; ctx.fillText(tp.titre.toUpperCase(), W / 2 + tj, ty + 14);
      ctx.restore();
    }
    if (etat === 'pause') {
      ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, 0, W, H);
      ctx.font = '900 ' + Math.round(Math.min(110, W * 0.2)) + 'px Pochoir, Impact, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ebe8e1';
      ctx.fillText('PAUSE', W / 2, H / 2 - 20);
      ctx.font = '400 14px Plex, monospace'; ctx.fillText('touchez ou appuyez sur P', W / 2, H / 2 + 50);
      if (pauseT > 8) { ctx.fillStyle = '#3dff6b'; ctx.fillText(pauseT >= 15 ? 'le bunker tient.' : 'toujours là ?', W / 2, H / 2 + 80); }
    }
    if (flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (flash * 0.6).toFixed(3) + ')'; ctx.fillRect(-20, -20, W + 40, H + 40); }
    if (enInvasion) invasion.post(ctx, toile);
  }

  function altitudeTexte() {
    var s = score + (etat === 'jeu' ? borne(depuis / espacement, 0, 1) : 0), km;
    if (s >= 120) return 'système B101, à ' + (4.2 + (s - 120) * 0.9).toFixed(1).replace('.', ',') + ' années-lumière';
    if (s >= 84) return 'hors du système solaire, ' + Math.round(120 * Math.pow(1.06, s - 84)).toLocaleString('fr-FR') + ' UA';
    if (s >= 56) return 'couronne solaire, 1 500 000 °C';
    if (s >= 36) return 'en orbite de Mercure';
    if (s < 10) km = s / 10 * 12;
    else if (s < 22) km = 12 + (s - 10) / 12 * 388;
    else km = 400 * Math.pow(77000000 / 400, (s - 22) / 14);
    return 'altitude ' + (km < 100 ? km.toFixed(1).replace('.', ',') : String(Math.round(km)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')) + ' km';
  }

  /* ---------- Boucle ---------- */
  var boucleId = 0, avant = 0;
  function boucle(t) {
    boucleId = requestAnimationFrame(boucle);
    var dt = Math.min(0.05, (t - avant) / 1000 || 0);
    avant = t;
    mettreAJour(dt);
    dessiner(dt);
  }

  /* ---------- Menu ---------- */
  function majTete() {
    teteImg.src = 'assets/img/tetes/' + TETES[choix].id + '.webp';
    teteNom.textContent = TETES[choix].nom + (TETES[choix].legende ? ' : ' + TETES[choix].legende : '');
    if (!TETES[choix].secret) ecrireLocal('dbv-tete', String(choix));
  }
  function changerTete(d) {
    do { choix = (choix + d + TETES.length) % TETES.length; } while (!teteLibre(TETES[choix]));
    majTete();
  }
  $('#tetePrec').addEventListener('click', function () { changerTete(-1); });
  $('#teteSuiv').addEventListener('click', function () { changerTete(1); });
  $('#decoller').addEventListener('click', decoller);
  $('#rejouer').addEventListener('click', decoller);
  $('#changerTete').addEventListener('click', function () { panFin.hidden = true; panMenu.hidden = false; etat = 'menu'; reinitialiser(); $('#decoller').focus(); });
  $('#jeuQuitter').addEventListener('click', fermer);

  /* ---------- DBV Radio pendant la partie ---------- */
  var boutonRadio = $('#jeuRadio'), radioTic = 0;
  function majRadio() {
    if (!boutonRadio) return;
    var r = DBV.radio && DBV.radio.etat ? DBV.radio.etat() : null;
    boutonRadio.hidden = !r || !r.pret;
    if (!r || !r.pret) return;
    var allumee = r.mode === 1 || r.mode === 2 || r.mode === 'archive';
    boutonRadio.classList.toggle('allumee', allumee);
    boutonRadio.setAttribute('aria-pressed', allumee ? 'true' : 'false');
    $('#jeuRadioCanal').textContent = r.mode === 'archive' ? 'archive' : 'radio';
    $('#jeuRadioTitre').textContent = allumee ? r.titre : 'éteinte';
  }
  function radioSuivante() {
    if (!DBV.radio || !DBV.radio.suivant) return;
    DBV.radio.suivant();
    majRadio();
  }
  if (boutonRadio) boutonRadio.addEventListener('click', function () { radioSuivante(); if (etat === 'jeu' || etat === 'invasion') toile.focus && toile.focus(); });

  function monde(e) {
    var r = toile.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H];
  }
  toile.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (etat === 'pause') reprendre();
    else if (etat === 'invasion' && invasion) {
      var m = monde(e);
      try { toile.setPointerCapture(e.pointerId); } catch (er) {}
      invasion.pointeur('down', m[0], m[1], e.pointerType !== 'mouse');
    } else flap();
  });
  toile.addEventListener('pointermove', function (e) {
    if (etat !== 'invasion' || !invasion) return;
    var m = monde(e);
    invasion.pointeur('move', m[0], m[1], e.pointerType !== 'mouse');
  });
  ['pointerup', 'pointercancel'].forEach(function (ev) {
    toile.addEventListener(ev, function (e) { if (invasion) invasion.pointeur('up', 0, 0, e.pointerType !== 'mouse'); });
  });
  document.addEventListener('keyup', function (e) { if (invasion && !racine.hidden) invasion.touche(e.code, false); });
  function surTouche(e) {
    if (racine.hidden) return;
    var k = e.code;
    if (k === 'Escape') { e.preventDefault(); fermer(); return; }
    if (etat === 'invasion' && invasion) {
      if (k === 'KeyP') { pause(); return; }
      if (k === 'KeyM') { basculerSon(); return; }
      if (k === 'KeyR') { radioSuivante(); return; }
      if (invasion.touche(k, true)) e.preventDefault();
      return;
    }
    var surBouton = e.target && e.target.tagName === 'BUTTON';
    if (surBouton && (k === 'Space' || k === 'Enter' || k === 'NumpadEnter')) return;
    if (k === 'Space' || k === 'ArrowUp' || k === 'KeyW' || k === 'Enter') {
      e.preventDefault();
      if (etat === 'jeu' || etat === 'decollage') flap();
      else if (etat === 'menu') decoller();
      else if (etat === 'fin') decoller();
      else if (etat === 'pause') reprendre();
    } else if (k === 'KeyP') {
      if (etat === 'jeu' || etat === 'reprise') pause(); else if (etat === 'pause') reprendre();
    } else if (k === 'KeyM') {
      basculerSon();
    } else if (k === 'KeyR') {
      radioSuivante();
    } else if (etat === 'menu' && (k === 'ArrowLeft' || k === 'ArrowRight')) {
      changerTete(k === 'ArrowLeft' ? -1 : 1);
    }
    if (etat === 'menu' && e.key && e.key.length === 1) {
      codeTape = (codeTape + e.key.toLowerCase()).slice(-7);
      if (codeTape.slice(-4) === 'b101') { codeTape = ''; codeTrouve('code', 'mercure'); }
      else if (codeTape === 'mrrobot') { codeTape = ''; codeTrouve('mrrobot', 'architecte'); }
    }
  }
  document.addEventListener('keydown', surTouche);
  document.addEventListener('visibilitychange', function () { if (document.hidden && (etat === 'jeu' || etat === 'invasion' || etat === 'reprise')) pause(); });
  window.addEventListener('resize', function () { if (!racine.hidden) dimensionner(); });

  /* ---------- Ouverture et fermeture ---------- */
  var focusAvant = null;
  function ouvrir() {
    chargerImages();
    focusAvant = document.activeElement;
    racine.hidden = false;
    doc.classList.add('jeu-ouvert', 'modal');
    if (DBV.cosmos) DBV.cosmos.pause = true;
    if (DBV.son) DBV.son.suspendre('jeu');
    majRadio();
    clearInterval(radioTic); radioTic = setInterval(majRadio, 1000);
    muet = lireLocal('dbv-son') === 'non';
    dimensionner();
    reinitialiser();
    etat = 'menu';
    if (!teteLibre(TETES[choix])) choix = 0;
    majTete();
    majDossier();
    panFin.hidden = true; panMenu.hidden = false;
    avant = performance.now();
    cancelAnimationFrame(boucleId);
    boucleId = requestAnimationFrame(boucle);
    $('#decoller').focus();
  }
  function fermer() {
    racine.hidden = true;
    doc.classList.remove('jeu-ouvert', 'modal');
    cancelAnimationFrame(boucleId);
    etat = 'menu';
    invasion = null;
    if (DBV.cosmos) DBV.cosmos.pause = false;
    clearInterval(radioTic);
    if (DBV.son) DBV.son.reprendre('jeu');
    if (focusAvant && focusAvant.focus) focusAvant.focus();
  }
  DBV.jeu = { ouvrir: ouvrir, fermer: fermer };
  if (location.hash === '#jouer') document.addEventListener('dbv:acces', function () { setTimeout(ouvrir, 400); });
})();
