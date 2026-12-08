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
  var musique = $('#musiqueJeu');

  var H = 720, W = 1280, ech = 1, dpr = 1;
  var G = 1850, IMPULSION = -560, CHUTE_MAX = 900, PAS = 1 / 120;

  var TETES = [
    { id: 'donald', nom: 'Donald' }, { id: 'britney', nom: 'Britney' }, { id: 'manson', nom: 'Manson' },
    { id: 'mehdi', nom: 'Mehdi' }, { id: 'shek', nom: 'Shek' }, { id: 'waluigi', nom: 'Waluigi' }
  ];
  var ZONES = [
    { nom: 'zone 1 : ciel de Tours', debut: 0 },
    { nom: 'zone 2 : stratosphère', debut: 10 },
    { nom: 'zone 3 : orbite basse', debut: 22 },
    { nom: 'zone 4 : Mercure', debut: 36 }
  ];
  var RANGS = [[0, 'Resté à Tours'], [5, 'Pigeon de la place Plumereau'], [12, 'Stagiaire à la NASA'], [22, 'Agent orbital'], [36, 'Ambassadeur de Mercure'], [60, 'Article 15 incarné']];

  var images = {}, panorama = null, texMercure = null, charge = false;
  function chargerImages() {
    if (charge) return;
    charge = true;
    TETES.forEach(function (t) { var i = new Image(); i.src = 'assets/img/tetes/' + t.id + '.webp'; images[t.id] = i; });
    panorama = new Image(); panorama.src = 'assets/img/tours.webp';
    texMercure = fabriquerMercure();
    if (document.fonts && document.fonts.load) { document.fonts.load('900 80px Pochoir'); document.fonts.load('400 14px Plex'); }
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
    alerte: function () { bip(700, 0.11, 'square', 0.035); bip(700, 0.11, 'square', 0.035, 0, 0.2); }
  };
  function son(n) { try { SONS[n](); } catch (e) {} }
  function musiqueJouer() {
    if (!musique || muet) return;
    musique.volume = 0.42;
    var p = musique.play(); if (p && p.catch) p.catch(function () {});
  }
  function basculerSon() {
    muet = !muet;
    ecrireLocal('dbv-son', muet ? 'non' : 'oui');
    if (muet) musique.pause(); else if (etat === 'jeu' || etat === 'decollage') musiqueJouer();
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
    try { if (musique) musique.playbackRate = 1; } catch (e) {}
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
      bip: bip, bruit: bruit, musique: musique, tactile: tactile(),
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
    score += prime; popScore = 1.8;
    prochaineInvasion = score + ECART_INVASIONS;
    var z = zonePour(score);
    if (z !== zone) { zone = z; banniere = { texte: ZONES[z].nom, t: 0 }; }
    etat = 'reprise'; repriseT = 0;
    joueur.xa = x; joueur.y = y; joueur.vy = 0; joueur.invuln = 0; joueur.angle = 0;
    dernierCentre = null;
    try { if (musique) musique.playbackRate = 1; } catch (e) {}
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
  function apparition() {
    var gap = Math.max(158, 238 - score * 1.5);
    var marge = 72, min = marge + gap / 2, max = H - marge - gap / 2;
    var c = dernierCentre === null ? H / 2 : borne(dernierCentre + al(-1, 1) * 250, min, max);
    dernierCentre = c;
    var type = zone <= 1 ? 'tuyau' : zone === 2 ? 'satellite' : 'roche';
    var w = type === 'tuyau' ? 84 : type === 'satellite' ? 58 : 92;
    var o = { x: nObstacles === 0 ? Math.min(W + 40, joueur.x + 560) : W + 40, w: w, haut: c - gap / 2, bas: c + gap / 2, type: type, zone: zone, passe: false, brise: false, graine: Math.random() * 1000 };
    if (type === 'roche') genererRoche(o);
    obstacles.push(o);
    nObstacles++;
    if (nObstacles % 12 === 0) objets.push({ x: o.x + w / 2, y: c, type: 'bouclier', r: 22, phase: 0 });
    else if (Math.random() < 0.5) objets.push({ x: o.x + w / 2, y: c + al(-0.25, 0.25) * gap, type: 'piece', r: 15, phase: Math.random() * 6 });
    if (zone >= 1 && Math.random() < [0, 0.32, 0.42, 0.5][zone]) {
      var autres = TETES.filter(function (t, i) { return i !== choix; });
      var base = borne(c + al(-90, 90), 130, H - 130);
      dangers.push({ x: o.x + w + espacement * 0.5, base: base, y: base, amp: al(45, 100), phase: Math.random() * 6, vit: al(1.4, 2.4), tete: autres[Math.floor(Math.random() * autres.length)].id, r: 20, rot: 0, vr: al(-3, 3) });
    }
  }

  function particule(x, y, vx, vy, vie, taille, couleur) {
    if (particules.length > 400) particules.shift();
    particules.push({ x: x, y: y, vx: vx, vy: vy, vie: vie, max: vie, t: taille, c: couleur });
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

  function decoller() {
    chargerImages();
    reinitialiser();
    panMenu.hidden = true; panFin.hidden = true;
    etat = 'decollage'; decollageT = 0;
    audio();
    if (musique) { try { musique.currentTime = 0; } catch (e) {} }
    musiqueJouer();
    toile.focus && toile.focus();
  }

  function mourir() {
    if (etat !== 'jeu' && etat !== 'invasion') return;
    etat = 'mort'; mortT = 0; ralenti = 0.25; secousse = 18; flash = 0.8;
    invasion = null;
    try { if (musique) musique.playbackRate = 1; } catch (e) {}
    son('choc');
    explosion(joueur.xa, joueur.y, 46, ['#ff3a1d', '#ebe8e1', '#ffb347', '#74767b'], 520);
    joueur.vy = -420;
    var r = parseInt(lireLocal('dbv-record'), 10) || 0;
    if (score > r) { ecrireLocal('dbv-record', String(score)); nouveauRecord = true; document.dispatchEvent(new CustomEvent('dbv:record')); }
  }

  function finPartie() {
    etat = 'fin';
    if (musique) musique.pause();
    var rang = RANGS[0][1];
    RANGS.forEach(function (r) { if (score >= r[0]) rang = r[1]; });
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

  function pause() { if (etat !== 'jeu' && etat !== 'invasion' && etat !== 'reprise') return; pauseAvant = etat; etat = 'pause'; if (musique) musique.pause(); }
  function reprendre() { if (etat !== 'pause') return; etat = pauseAvant || 'jeu'; musiqueJouer(); }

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

    vitesse = 230 + Math.min(170, score * 3.2);
    espacement = Math.max(290, 380 - score * 2.4);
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
          if (o.type === 'piece') { score += 2; popScore = 1.6; son('piece'); explosion(o.x, o.y, 12, ['#3dff6b', '#ebe8e1'], 220); }
          else { j.bouclier = 1; son('bouclier'); explosion(o.x, o.y, 18, ['#3dff6b'], 260); }
        }
      }
    }
    objets = objets.filter(function (o) { return !o.pris && o.x > -60; });

    for (i = 0; i < dangers.length; i++) {
      o = dangers[i];
      o.x -= dx + 30 * h; o.phase += h * o.vit; o.rot += o.vr * h;
      o.y = o.base + Math.sin(o.phase) * o.amp;
      if (etat === 'jeu' && !o.mort) {
        var ex = o.x - j.x, ey = o.y - j.y, rs = (o.r + j.r) * 0.85;
        if (ex * ex + ey * ey < rs * rs) {
          if (!toucher()) { o.mort = true; explosion(o.x, o.y, 20, ['#ebe8e1', '#ff3a1d'], 300); }
        }
      }
    }
    dangers = dangers.filter(function (o) { return !o.mort && o.x > -80; });

    if (zone === 3 && etat === 'jeu') {
      eruptionDans -= h;
      if (eruptionDans <= 0) {
        eruptionDans = al(4.2, 6.5);
        var suivant = null;
        for (i = 0; i < obstacles.length; i++) if (obstacles[i].x + obstacles[i].w > j.x) { suivant = obstacles[i]; break; }
        var y = H / 2;
        for (var essai = 0; essai < 14; essai++) {
          y = al(70, H - 70);
          if (!suivant || Math.abs(y - (suivant.haut + suivant.bas) / 2) > (suivant.bas - suivant.haut) / 2 + 56) break;
        }
        eruptions.push({ y: y, h: 52, t: 0 });
        son('alerte');
      }
    }
    for (i = 0; i < eruptions.length; i++) {
      o = eruptions[i];
      o.t += h;
      if (o.t > 0.95 && o.t < 1.45 && etat === 'jeu' && Math.abs(j.y - o.y) < o.h / 2 + j.r * 0.6) toucher();
    }
    eruptions = eruptions.filter(function (o) { return o.t < 1.55; });

    if (etat === 'jeu' && j.y > H - j.r * 0.7) {
      if (j.bouclier) { toucher(); j.vy = -720; }
      else mourir();
    }
    if (progression > 0.5 && Math.random() < h * 30) particule(j.x - 16, j.y + al(-6, 6), al(-160, -90), al(-10, 10), 0.35, 2, 'rgba(159,216,255,.8)');
    if (etat === 'jeu' && score >= prochaineInvasion && DBV.Invasion) lancerInvasion();
  }

  function mettreAJour(dt) {
    temps += dt;
    popScore += (1 - popScore) * Math.min(1, dt * 8);
    secousse = Math.max(0, secousse - dt * 40);
    flash = Math.max(0, flash - dt * 1.8);
    var cibleProg = etat === 'menu' ? 0 : lisse(0, 22, score + (etat === 'jeu' ? depuis / espacement : 0));
    progression += (cibleProg - progression) * Math.min(1, dt * 1.2);
    if (banniere) { banniere.t += dt; if (banniere.t > 2.6) banniere = null; }

    for (var i = particules.length - 1; i >= 0; i--) {
      var p = particules[i];
      p.vie -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; p.vx *= 0.985;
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

  function dessinerFond(dt) {
    var p = progression;
    var c = couleursCiel(p);
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, rgb(c[0])); g.addColorStop(1, rgb(c[1]));
    ctx.fillStyle = g; ctx.fillRect(-20, -20, W + 40, H + 40);

    var ae = lisse(0.3, 0.75, p);
    if (ae > 0) {
      var v = (etat === 'jeu' || etat === 'decollage') ? vitesse : 40;
      for (var i = 0; i < etoiles.length; i++) {
        var s = etoiles[i];
        if (etat !== 'pause') s.x -= (v * s.z * 0.12 * dt) / W;
        if (s.x < 0) { s.x += 1; s.y = Math.random() * H; }
        var tw = 0.6 + 0.4 * Math.sin(temps * (1 + s.b * 3) + s.b * 50);
        ctx.fillStyle = 'rgba(235,240,255,' + (ae * s.z * tw).toFixed(3) + ')';
        var t = s.z > 0.8 ? 2 : 1.2;
        ctx.fillRect(s.x * W, s.y, t, t);
      }
    }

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
    var aMer = lisse(30, 38, score) * (etat === 'menu' ? 0 : 1);
    if (aMer > 0.01 && texMercure) {
      var RM = Math.max(W, H) * 0.62, mx = W * 0.72, my = H + RM * 0.55 + (1 - aMer) * 260;
      ctx.save();
      ctx.globalAlpha = aMer;
      ctx.translate(mx, my); ctx.rotate(temps * 0.01);
      ctx.drawImage(texMercure, -RM, -RM, RM * 2, RM * 2);
      ctx.restore();
      var sx = W * 0.12, sy = 80;
      var gs = ctx.createRadialGradient(sx, sy, 0, sx, sy, 420);
      gs.addColorStop(0, 'rgba(255,250,235,' + (0.95 * aMer) + ')'); gs.addColorStop(0.06, 'rgba(255,230,190,' + (0.6 * aMer) + ')'); gs.addColorStop(0.3, 'rgba(255,170,90,' + (0.12 * aMer) + ')'); gs.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gs; ctx.fillRect(sx - 420, sy - 420, 840, 840);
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

  function tuyau(x, w, yA, yB, chapeauEnBas, sombre) {
    if (yB - yA < 1) return;
    var g = ctx.createLinearGradient(x, 0, x + w, 0);
    if (sombre) { g.addColorStop(0, '#0e0f11'); g.addColorStop(0.3, '#3d4146'); g.addColorStop(0.5, '#6d7278'); g.addColorStop(0.75, '#25282c'); g.addColorStop(1, '#08090a'); }
    else { g.addColorStop(0, '#24272b'); g.addColorStop(0.25, '#8e939a'); g.addColorStop(0.45, '#d6d9dd'); g.addColorStop(0.7, '#5b5f65'); g.addColorStop(1, '#17191b'); }
    ctx.fillStyle = g; ctx.fillRect(x, yA, w, yB - yA);
    var cy = chapeauEnBas ? yB - 34 : yA;
    var gc = ctx.createLinearGradient(x - 7, 0, x + w + 7, 0);
    gc.addColorStop(0, sombre ? '#121315' : '#2b2e33'); gc.addColorStop(0.3, sombre ? '#575c62' : '#a8adb3'); gc.addColorStop(0.5, sombre ? '#80868c' : '#eceef0'); gc.addColorStop(1, sombre ? '#0b0c0d' : '#1d1f22');
    ctx.fillStyle = gc; ctx.fillRect(x - 7, cy, w + 14, 34);
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.fillRect(x - 7, chapeauEnBas ? cy : cy + 31, w + 14, 3);
    // rivets
    ctx.fillStyle = sombre ? 'rgba(255,255,255,.18)' : 'rgba(0,0,0,.35)';
    for (var i = 0; i < 4; i++) ctx.fillRect(x - 1 + i * (w + 2) / 3.5, cy + 15, 3, 3);
    // marquage au pochoir
    var long = yB - yA - 40;
    if (long > 150) {
      ctx.save();
      ctx.translate(x + w / 2, chapeauEnBas ? yB - 60 : yA + 60);
      ctx.rotate(-Math.PI / 2);
      ctx.font = '900 34px Pochoir, Impact, sans-serif';
      ctx.textAlign = chapeauEnBas ? 'left' : 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = sombre ? 'rgba(255,58,29,.55)' : 'rgba(10,10,12,.42)';
      ctx.fillText('DBV 15', 0, 1);
      ctx.restore();
    }
    if (sombre) {
      var on = Math.sin(temps * 6 + x * 0.01) > 0;
      ctx.fillStyle = on ? '#ff3a1d' : '#4a0f08';
      ctx.beginPath(); ctx.arc(x + w / 2, chapeauEnBas ? cy - 6 : cy + 40, 5, 0, Math.PI * 2); ctx.fill();
      if (on) { ctx.fillStyle = 'rgba(255,58,29,.25)'; ctx.beginPath(); ctx.arc(x + w / 2, chapeauEnBas ? cy - 6 : cy + 40, 16, 0, Math.PI * 2); ctx.fill(); }
    }
  }

  function colonneSatellite(o, yA, yB, versLeHaut) {
    var x = o.x, w = o.w;
    ctx.strokeStyle = '#5d636b'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 10, yA); ctx.lineTo(x + 10, yB); ctx.moveTo(x + w - 10, yA); ctx.lineTo(x + w - 10, yB);
    for (var y = yA; y < yB; y += 28) { ctx.moveTo(x + 10, y); ctx.lineTo(x + w - 10, Math.min(yB, y + 28)); }
    ctx.stroke();
    var depart = versLeHaut ? yB - 46 : yA;
    var pas = versLeHaut ? -150 : 150;
    for (var m = depart, n = 0; versLeHaut ? m > yA - 46 : m < yB; m += pas, n++) {
      var mod = ctx.createLinearGradient(x, 0, x + w, 0);
      mod.addColorStop(0, '#5a4318'); mod.addColorStop(0.4, '#d8ad4e'); mod.addColorStop(0.6, '#b08a3a'); mod.addColorStop(1, '#3e2e10');
      ctx.fillStyle = mod; ctx.fillRect(x + 2, m, w - 4, 46);
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x + 2, m + 20, w - 4, 2);
      ctx.fillStyle = '#0c1a36'; ctx.fillRect(x - 50, m + 11, 46, 24); ctx.fillRect(x + w + 4, m + 11, 46, 24);
      ctx.strokeStyle = '#2f5590'; ctx.lineWidth = 1;
      for (var k = 0; k < 4; k++) { ctx.strokeRect(x - 50 + k * 11.5, m + 11, 11.5, 24); ctx.strokeRect(x + w + 4 + k * 11.5, m + 11, 11.5, 24); }
      ctx.fillStyle = (Math.sin(temps * 5 + n + o.graine) > 0.4) ? '#3dff6b' : '#123d1d';
      ctx.fillRect(x + w / 2 - 3, m + 6, 6, 6);
    }
  }

  function dessinerRoche(o) {
    for (var f = 0; f < 2; f++) {
      var pts = o.formes[f];
      ctx.beginPath();
      ctx.moveTo(o.x + pts[0][0], pts[0][1]);
      for (var i = 1; i < pts.length; i++) ctx.lineTo(o.x + pts[i][0], pts[i][1]);
      ctx.closePath();
      var g = ctx.createLinearGradient(o.x - 10, 0, o.x + o.w + 10, 0);
      g.addColorStop(0, '#3a3532'); g.addColorStop(0.35, '#1c1918'); g.addColorStop(1, '#090808');
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = 'rgba(255,128,48,' + (0.45 + 0.25 * Math.sin(temps * 3 + o.graine)).toFixed(2) + ')';
      ctx.lineWidth = 2; ctx.stroke();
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
      if (o.type === 'tuyau') { tuyau(o.x, o.w, -10, o.haut, true, o.zone === 1); tuyau(o.x, o.w, o.bas, H + 10, false, o.zone === 1); }
      else if (o.type === 'satellite') { colonneSatellite(o, -10, o.haut, true); colonneSatellite(o, o.bas, H + 10, false); }
      else dessinerRoche(o);
      ctx.restore();
    }

    for (i = 0; i < objets.length; i++) {
      o = objets[i];
      var by = o.y + Math.sin(o.phase) * 5;
      if (o.type === 'piece') {
        var lx = Math.abs(Math.cos(o.phase * 0.7));
        ctx.save(); ctx.translate(o.x, by); ctx.scale(Math.max(0.15, lx), 1);
        ctx.fillStyle = '#3dff6b'; ctx.beginPath(); ctx.arc(0, 0, o.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#062a10'; ctx.font = '900 19px Pochoir, Impact, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('15', 0, 1);
        ctx.restore();
      } else {
        ctx.save(); ctx.translate(o.x, by);
        ctx.strokeStyle = '#3dff6b'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, o.r + 4 + Math.sin(o.phase * 2) * 2, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = 'rgba(61,255,107,.18)'; ctx.beginPath(); ctx.arc(0, 0, o.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#3dff6b'; ctx.font = '500 12px Plex, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('A15', 0, 1);
        ctx.restore();
      }
    }

    for (i = 0; i < dangers.length; i++) { o = dangers[i]; dessinerTete(o.tete, o.x, o.y, 48, o.rot); }

    for (i = 0; i < eruptions.length; i++) {
      o = eruptions[i];
      if (o.t < 0.95) {
        var a = 0.25 + 0.25 * Math.sin(o.t * 30);
        ctx.fillStyle = 'rgba(255,58,29,' + a.toFixed(2) + ')';
        ctx.fillRect(0, o.y - o.h / 2, W, o.h);
        ctx.strokeStyle = 'rgba(255,58,29,.9)'; ctx.lineWidth = 1; ctx.setLineDash([12, 8]);
        ctx.strokeRect(-2, o.y - o.h / 2, W + 4, o.h); ctx.setLineDash([]);
        ctx.fillStyle = '#ff3a1d'; ctx.font = '500 13px Plex, monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText('éruption solaire imminente', 16, o.y);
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
      var p = particules[i];
      ctx.globalAlpha = Math.max(0, p.vie / p.max);
      ctx.fillStyle = p.c;
      ctx.fillRect(p.x - p.t / 2, p.y - p.t / 2, p.t, p.t);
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
      ctx.fillStyle = zone === 3 ? '#ff3a1d' : '#ebe8e1';
      ctx.fillText(banniere.texte.toUpperCase(), W / 2 + dxb, H * 0.42 + 2);
      ctx.restore();
    }
    if (etat === 'pause') {
      ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, 0, W, H);
      ctx.font = '900 ' + Math.round(Math.min(110, W * 0.2)) + 'px Pochoir, Impact, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ebe8e1';
      ctx.fillText('PAUSE', W / 2, H / 2 - 20);
      ctx.font = '400 14px Plex, monospace'; ctx.fillText('touchez ou appuyez sur P', W / 2, H / 2 + 50);
    }
    if (flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (flash * 0.6).toFixed(3) + ')'; ctx.fillRect(-20, -20, W + 40, H + 40); }
    if (enInvasion) invasion.post(ctx, toile);
  }

  function altitudeTexte() {
    var s = score + (etat === 'jeu' ? borne(depuis / espacement, 0, 1) : 0), km;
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
    teteNom.textContent = TETES[choix].nom;
    ecrireLocal('dbv-tete', String(choix));
  }
  function changerTete(d) { choix = (choix + d + TETES.length) % TETES.length; majTete(); }
  $('#tetePrec').addEventListener('click', function () { changerTete(-1); });
  $('#teteSuiv').addEventListener('click', function () { changerTete(1); });
  $('#decoller').addEventListener('click', decoller);
  $('#rejouer').addEventListener('click', decoller);
  $('#changerTete').addEventListener('click', function () { panFin.hidden = true; panMenu.hidden = false; etat = 'menu'; reinitialiser(); $('#decoller').focus(); });
  $('#jeuQuitter').addEventListener('click', fermer);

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
    } else if (etat === 'menu' && (k === 'ArrowLeft' || k === 'ArrowRight')) {
      changerTete(k === 'ArrowLeft' ? -1 : 1);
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
    if (DBV.son) DBV.son.suspendre();
    muet = lireLocal('dbv-son') === 'non';
    dimensionner();
    reinitialiser();
    etat = 'menu';
    majTete();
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
    if (musique) { musique.pause(); try { musique.playbackRate = 1; } catch (e) {} }
    if (DBV.cosmos) DBV.cosmos.pause = false;
    if (DBV.son) DBV.son.reprendre();
    if (focusAvant && focusAvant.focus) focusAvant.focus();
  }
  DBV.jeu = { ouvrir: ouvrir, fermer: fermer };
  if (location.hash === '#jouer') document.addEventListener('dbv:acces', function () { setTimeout(ouvrir, 400); });
})();
