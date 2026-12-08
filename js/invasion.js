/* Le jeu dans le jeu : en plein vol, l'invasion commence. Tir automatique, trois vagues,
   puis le vaisseau-mère CAC 40. Tout est calculé dans un repère (u, v) : u suit l'avancée
   des aliens, v l'axe latéral. Sur ordinateur on joue à l'horizontale, sur un téléphone
   tenu droit on joue à la verticale, avec le même code. jeu.js fournit l'environnement. */
(function () {
  'use strict';
  var DBV = window.DBV = window.DBV || {};
  function borne(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function al(a, b) { return a + Math.random() * (b - a); }
  function lisse(a, b, x) { var t = borne((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function sortie(t) { t = borne(t, 0, 1); return 1 - Math.pow(1 - t, 3); }
  var TAU = Math.PI * 2;

  /* ---------- Sprites, dessinés une fois avec leur lueur ---------- */
  var SP = null;
  function creerSprite(w, h, dessin) {
    var c = document.createElement('canvas');
    c.width = Math.ceil(w * 2); c.height = Math.ceil(h * 2);
    var g = c.getContext('2d');
    g.scale(2, 2); g.translate(w / 2, h / 2);
    dessin(g);
    var b = document.createElement('canvas');
    b.width = c.width; b.height = c.height;
    var gb = b.getContext('2d');
    gb.drawImage(c, 0, 0);
    gb.globalCompositeOperation = 'source-in';
    gb.fillStyle = '#ffffff'; gb.fillRect(0, 0, b.width, b.height);
    return { img: c, blanc: b, w: w, h: h };
  }
  function preparer() {
    if (SP) return SP;
    SP = {};
    SP.drone = creerSprite(64, 52, function (g) {
      g.shadowColor = '#3dff6b'; g.shadowBlur = 12;
      g.fillStyle = 'rgba(8,36,16,.95)'; g.strokeStyle = '#3dff6b'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(-24, 0); g.lineTo(6, -18); g.lineTo(22, -8); g.lineTo(12, 0); g.lineTo(22, 8); g.lineTo(6, 18); g.closePath(); g.fill(); g.stroke();
      g.shadowBlur = 6; g.fillStyle = '#e4ffe9'; g.beginPath(); g.arc(-6, 0, 4.5, 0, TAU); g.fill();
    });
    SP.chasseur = creerSprite(68, 52, function (g) {
      g.shadowColor = '#ff3a1d'; g.shadowBlur = 14;
      g.fillStyle = 'rgba(48,8,4,.95)'; g.strokeStyle = '#ff5a3d'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(-28, 0); g.lineTo(4, -15); g.lineTo(0, -5); g.lineTo(24, -17); g.lineTo(14, 0); g.lineTo(24, 17); g.lineTo(0, 5); g.lineTo(4, 15); g.closePath(); g.fill(); g.stroke();
      g.shadowColor = '#ffd25a'; g.fillStyle = '#ffd25a'; g.beginPath(); g.arc(-10, 0, 3.5, 0, TAU); g.fill();
    });
    SP.tourelle = creerSprite(80, 58, function (g) {
      g.shadowColor = 'rgba(235,232,225,.9)'; g.shadowBlur = 12;
      var gr = g.createLinearGradient(0, -10, 0, 18); gr.addColorStop(0, '#dedbd4'); gr.addColorStop(1, '#3b3a38');
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, 6, 32, 11, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(61,255,107,.35)'; g.strokeStyle = '#3dff6b'; g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(4, -1, 14, 12, 0, Math.PI, 0); g.fill(); g.stroke();
      g.shadowColor = '#ff3a1d'; g.fillStyle = '#ff3a1d'; g.beginPath(); g.arc(-22, 6, 5, 0, TAU); g.fill();
      g.fillStyle = '#fff'; for (var i = -1; i <= 1; i++) { g.beginPath(); g.arc(i * 12 + 4, 12, 2, 0, TAU); g.fill(); }
    });
    SP.boss = creerSprite(320, 220, function (g) {
      g.shadowColor = '#ff3a1d'; g.shadowBlur = 26;
      var gr = g.createLinearGradient(0, -70, 0, 70); gr.addColorStop(0, '#5f5d58'); gr.addColorStop(0.5, '#1c1b1a'); gr.addColorStop(1, '#090909');
      g.fillStyle = gr; g.strokeStyle = '#ebe8e1'; g.lineWidth = 2.5;
      g.beginPath(); g.ellipse(10, 10, 132, 58, 0, 0, TAU); g.fill(); g.stroke();
      g.shadowColor = '#3dff6b'; g.fillStyle = 'rgba(61,255,107,.2)'; g.strokeStyle = '#3dff6b';
      g.beginPath(); g.ellipse(26, -30, 58, 46, 0, Math.PI, 0); g.fill(); g.stroke();
      g.shadowBlur = 0; g.fillStyle = '#0d0d0f'; g.fillRect(-100, 2, 222, 26);
      g.strokeStyle = 'rgba(235,232,225,.45)'; g.lineWidth = 1; g.strokeRect(-100, 2, 222, 26);
      g.fillStyle = '#ff3a1d'; g.font = '900 21px Pochoir, Impact, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'center';
      g.fillText('CAC 40 ▼', 11, 16);
      g.shadowColor = '#ff3a1d'; g.shadowBlur = 22; g.fillStyle = '#ff3a1d';
      g.beginPath(); g.arc(-118, 12, 14, 0, TAU); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(-118, 12, 5, 0, TAU); g.fill();
      g.shadowBlur = 8;
      for (var i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#3dff6b' : '#ebe8e1'; g.beginPath(); g.arc(-82 + i * 22, 52, 3, 0, TAU); g.fill(); }
      g.shadowBlur = 0; g.fillStyle = '#2b2a28'; g.strokeStyle = 'rgba(235,232,225,.35)';
      g.beginPath(); g.moveTo(92, -22); g.lineTo(146, -76); g.lineTo(134, -12); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(92, 42); g.lineTo(146, 96); g.lineTo(134, 32); g.closePath(); g.fill(); g.stroke();
    });
    SP.balle = creerSprite(24, 24, function (g) {
      var r = g.createRadialGradient(0, 0, 0, 0, 0, 11);
      r.addColorStop(0, '#fff'); r.addColorStop(0.35, '#ffb199'); r.addColorStop(0.6, 'rgba(255,58,29,.85)'); r.addColorStop(1, 'rgba(255,58,29,0)');
      g.fillStyle = r; g.fillRect(-12, -12, 24, 24);
    });
    SP.tir = creerSprite(36, 12, function (g) {
      var r = g.createLinearGradient(-18, 0, 18, 0);
      r.addColorStop(0, 'rgba(61,255,107,0)'); r.addColorStop(0.6, '#3dff6b'); r.addColorStop(1, '#ffffff');
      g.shadowColor = '#3dff6b'; g.shadowBlur = 8; g.fillStyle = r;
      g.beginPath(); g.ellipse(0, 0, 17, 3.5, 0, 0, TAU); g.fill();
    });
    return SP;
  }

  /* ---------- Une invasion ---------- */
  function creer(env, niveau) {
    var sp = preparer();
    var H = env.H, W = env.W();
    var paysage = W >= H * 0.9;
    var A = paysage ? 0 : -Math.PI / 2;
    var d = 1 + niveau * 0.22;
    function L() { return paysage ? W : H; }
    function Lw() { return paysage ? H : W; }
    function ecran(u, v) { return paysage ? [u, v] : [v, H - u]; }
    function repere(x, y) { return paysage ? [x, y] : [H - y, x]; }
    function deltaRepere(dx, dy) { return paysage ? [dx, dy] : [-dy, dx]; }
    var echBoss = paysage ? 1 : Math.min(1, W / 380);

    var S = {
      tir: function () { env.bip(1500, 0.05, 'square', 0.014, 520); },
      boum: function () { env.bruit(0.25, 0.22, 1300); env.bip(140, 0.18, 'sine', 0.07, 45); },
      gros: function () { env.bruit(1, 0.5, 520); env.bip(80, 0.9, 'sawtooth', 0.07, 24); },
      alarme: function () { for (var i = 0; i < 3; i++) { env.bip(440, 0.22, 'sawtooth', 0.04, 880, i * 0.46); env.bip(880, 0.22, 'sawtooth', 0.04, 440, i * 0.46 + 0.23); } },
      slam: function () { env.bruit(0.7, 0.45, 380); env.bip(55, 0.7, 'square', 0.09, 30); },
      aie: function () { env.bruit(0.3, 0.35, 900); env.bip(300, 0.3, 'square', 0.06, 60); },
      bombe: function () { env.bruit(1.2, 0.5, 300); env.bip(60, 1, 'sine', 0.14, 28); env.bip(1300, 0.7, 'sawtooth', 0.03, 70); },
      bonus: function () { env.bip(660, 0.08, 'triangle', 0.08); env.bip(990, 0.08, 'triangle', 0.08, 0, 0.08); env.bip(1320, 0.12, 'triangle', 0.08, 0, 0.16); },
      pique: function () { env.bip(900, 0.25, 'sawtooth', 0.025, 220); },
      rafale: function () { env.bip(260, 0.18, 'square', 0.035, 120); },
      laser: function () { env.bip(180, 1, 'sawtooth', 0.04, 1700); },
      boss: function () { env.bip(55, 2.2, 'sawtooth', 0.06, 42); env.bruit(2, 0.1, 200); },
      detache: function () { env.bip(500, 0.4, 'triangle', 0.06, 120); }
    };

    var phase = 'entree', t = 0, tc = 0, tv = 0, lent = 1;
    var glitch = 0.4, zoom = 0, warp = 0, alarme = 1;
    var j = env.joueur;
    var dep = repere(j.xa, j.y);
    var p = { u: dep[0], v: dep[1], cu: dep[0], cv: dep[1], r: 13, vie: 3 + (j.bouclier ? 1 : 0), invuln: 0, canon: 0, cad: 0.3, triple: 0, bombe: 1, nTirs: 0, eclair: 0 };
    j.bouclier = 0;
    var aliens = [], tirs = [], balles = [], bonus = [], parts = [], ondes = [], souffles = [], lumieres = [], popups = [], bannieres = [];
    var poussiere = [];
    for (var i = 0; i < 90; i++) poussiere.push({ u: al(0, L()), v: al(0, Lw()), z: al(0.25, 1) });
    var boss = null, hpMax = Math.round(150 * (1 + niveau * 0.6));
    var points = 0, tues = 0, combo = 0, comboT = 0, blesse = false, prime = 0;
    var touches = {}, glisse = null, chute = null, prochaineExplo = 0, pv0 = null, retour = null;
    var evts = {};

    env.vider();
    S.alarme();
    env.secousse(8);

    /* ---------- Effets ---------- */
    function particule(x, y, vx, vy, vie, taille, c, add, croit) {
      if (parts.length > 700) parts.shift();
      parts.push({ x: x, y: y, vx: vx, vy: vy, vie: vie, max: vie, t: taille, c: c, add: add, croit: croit || 0 });
    }
    function etincelles(u, v, n, force, couleurs) {
      var e = ecran(u, v);
      for (var k = 0; k < n; k++) {
        var a = Math.random() * TAU, s = al(0.2, 1) * force;
        particule(e[0], e[1], Math.cos(a) * s, Math.sin(a) * s, al(0.15, 0.45), al(1.5, 3.5), couleurs[k % couleurs.length], true);
      }
    }
    function explosion(u, v, taille, gros) {
      var e = ecran(u, v), k;
      var n = Math.round(16 + taille * 26);
      var COUL = ['#ffffff', '#ffe08a', '#ffb347', '#ff6a3d', '#ff3a1d', '#3dff6b'];
      for (k = 0; k < n; k++) {
        var a = Math.random() * TAU, s = al(0.15, 1) * (200 + taille * 260);
        particule(e[0], e[1], Math.cos(a) * s, Math.sin(a) * s, al(0.3, 0.9), al(2, 4 + taille * 2), COUL[k % COUL.length], true);
      }
      for (k = 0; k < 4 + taille * 4; k++) {
        particule(e[0] + al(-10, 10) * taille, e[1] + al(-10, 10) * taille, al(-40, 40), al(-40, 40), al(0.6, 1.2), al(6, 14) * (0.6 + taille * 0.4), 'rgba(40,38,36,.55)', false, 40);
      }
      ondes.push({ x: e[0], y: e[1], r: 6, max: 50 + taille * 80, vie: 0.42, maxv: 0.42, c: gros ? '#ffffff' : '#ffb347', l: gros ? 5 : 3 });
      lumieres.push({ x: e[0], y: e[1], r: 50 + taille * 70, vie: 0.2, maxv: 0.2 });
      env.secousse(gros ? 12 : 1.5 + taille * 2);
      if (gros) S.gros(); else S.boum();
    }
    function popup(u, v, txt, c) { var e = ecran(u, v); popups.push({ x: e[0], y: e[1], txt: txt, t: 0, c: c || '#ebe8e1' }); }
    function annonce(txt, sous, c) { bannieres.push({ txt: txt, sous: sous || '', t: 0, duree: 1.9, c: c || '#ebe8e1' }); }

    /* ---------- Programme des vagues (secondes depuis le début du combat) ---------- */
    var prog = (function () {
      var s = [];
      function a(tt, f) { s.push([tt, f]); }
      a(0.3, function () { formation('drone', 6, Lw() * 0.3, 'sinus'); });
      a(1.9, function () { formation('drone', 6, Lw() * 0.7, 'sinus'); });
      a(3.5, function () { formation('drone', 8, Lw() * 0.5, 'serpent'); });
      a(5.6, function () { annonce('Vague 2', 'les chasseurs piquent, les tourelles visent'); });
      a(6.0, function () { chasseurs(3); });
      a(7.2, function () { tourelle(Lw() * 0.25); tourelle(Lw() * 0.75); });
      a(9.6, function () { formation('drone', 6, Lw() * 0.5, 'sinus'); });
      a(10.6, function () { chasseurs(4); });
      a(13.2, function () { annonce('Vague 3', 'tout le monde'); });
      a(13.6, function () { formation('drone', 8, Lw() * 0.28, 'serpent'); formation('drone', 8, Lw() * 0.72, 'serpent'); });
      a(15.4, function () { tourelle(Lw() * 0.5); });
      a(16.4, function () { chasseurs(5); });
      a(18.8, function () { tourelle(Lw() * 0.2); tourelle(Lw() * 0.8); });
      a(19.8, function () { chasseurs(4 + niveau); });
      if (niveau > 0) { a(12, function () { chasseurs(3); }); a(17.5, function () { formation('drone', 8, Lw() * 0.5, 'serpent'); }); }
      a(23.0, function () { alarme = 1; S.alarme(); annonce('Alerte', 'vaisseau-mère en approche', '#ff3a1d'); });
      a(25.0, arriveeBoss);
      s.sort(function (x, y) { return x[0] - y[0]; });
      return s;
    })();
    var iProg = 0;

    function formation(type, n, vBase, motif, u0) {
      for (var k = 0; k < n; k++) {
        aliens.push({
          type: type, u: (u0 || L() + 50) + k * 50, v: vBase, base: vBase, ph: k * 0.55, t: 0,
          amp: Lw() * (motif === 'serpent' ? 0.16 : 0.11), freq: motif === 'serpent' ? 3 : 2,
          vit: al(165, 185) * d, hp: 1, r: 19, flash: 0
        });
      }
    }
    function chasseurs(n) {
      for (var k = 0; k < n; k++) {
        aliens.push({ type: 'chasseur', u: L() + 60 + k * 70, v: al(0.15, 0.85) * Lw(), t: 0, mode: 0, attente: 0, vu: 0, vv: 0, hp: 2, r: 20, flash: 0 });
      }
    }
    function tourelle(v) {
      aliens.push({ type: 'tourelle', u: L() + 70, v: v, base: v, t: 0, pos: L() * 0.8, cad: 1.2, reste: 7, hp: 6 + niveau * 2, r: 27, flash: 0 });
    }
    function arriveeBoss() {
      boss = { u: L() + 240, v: Lw() / 2, hp: hpMax, t: 0, flash: 0, cadR: 2.4, cadV: 1.6, cadL: 4, cadD: 5, laser: null, enrage: false, r: 86 * echBoss };
      S.boss(); env.secousse(10); glitch = 0.5;
      annonce('Vaisseau-mère CAC 40', 'cotation suspendue à sa destruction', '#ff3a1d');
    }

    function viser(u, v, vit, n, ecart) {
      var base = Math.atan2(p.v - v, p.u - u);
      for (var k = 0; k < n; k++) {
        var a = base + (k - (n - 1) / 2) * ecart;
        balles.push({ u: u, v: v, vu: Math.cos(a) * vit, vv: Math.sin(a) * vit });
      }
    }
    function rafale(u, v, n, vit, decal) {
      for (var k = 0; k < n; k++) { var a = decal + k / n * TAU; balles.push({ u: u, v: v, vu: Math.cos(a) * vit, vv: Math.sin(a) * vit }); }
    }

    /* ---------- Joueur ---------- */
    function tirer() {
      var angles = p.triple > 0 ? [-0.2, 0, 0.2] : [0];
      for (var k = 0; k < angles.length; k++) {
        var a = angles[k];
        tirs.push({ u: p.u + 28, v: p.v + 14, vu: Math.cos(a) * 980, vv: Math.sin(a) * 980, a: a });
      }
      p.eclair = 0.06;
      if ((p.nTirs++ & 1) === 0) S.tir();
    }
    function blesserJoueur() {
      if (p.invuln > 0 || phase !== 'combat') return;
      p.vie--; blesse = true; p.invuln = 1.6;
      glitch = 0.75; env.secousse(14); env.flash(0.35); S.aie();
      explosion(p.u, p.v, 0.8, false);
      if (p.vie <= 0) {
        phase = 'fini';
        try { if (env.musique) env.musique.playbackRate = 1; } catch (er) {}
        var e = ecran(p.u, p.v);
        env.mort(e[0], e[1]);
      }
    }
    function bombe() {
      // la première seconde, on ignore : le joueur tape peut-être encore espace pour voler
      if (p.bombe <= 0 || phase !== 'combat' || tc < 1) return;
      p.bombe--;
      balles.length = 0;
      souffles.push({ u: p.u, v: p.v, r: 10, max: Math.hypot(L(), Lw()) * 1.1, deja: [] , bossTouche: false });
      env.flash(0.7); env.secousse(18); glitch = 0.8; zoom = 1; S.bombe();
      annonce('Article 15 !', 'débrouillez-vous pour survivre', '#3dff6b');
    }

    /* ---------- Aliens ---------- */
    function gagner(base, u, v) {
      combo = comboT > 0 ? combo + 1 : 1;
      comboT = 1.3;
      var mult = Math.min(5, 1 + Math.floor(combo / 4));
      var gain = base * mult;
      points += gain;
      popup(u, v, '+' + gain, mult > 1 ? '#3dff6b' : '#ebe8e1');
    }
    function tuer(a) {
      a.mort = true; tues++;
      var taille = a.type === 'tourelle' ? 1.6 : a.type === 'chasseur' ? 1.1 : 0.8;
      explosion(a.u, a.v, taille, a.type === 'tourelle');
      gagner(a.type === 'tourelle' ? 500 : a.type === 'chasseur' ? 250 : 100, a.u, a.v);
      var chance = a.type === 'tourelle' ? 0.4 : 0.07;
      if (Math.random() < chance) bonus.push({ u: a.u, v: a.v, type: (p.vie < 5 && Math.random() < 0.3) ? 'vie' : 'triple', t: 0 });
    }
    function blesser(a, dmg) {
      a.hp -= dmg; a.flash = 0.07;
      if (a.hp <= 0 && !a.mort) tuer(a);
    }
    function blesserBoss(dmg) {
      if (!boss || phase !== 'combat') return;
      boss.hp -= dmg; boss.flash = 0.05;
      if (boss.hp <= 0) {
        boss.hp = 0;
        phase = 'victoire'; tv = 0; prochaineExplo = 0;
        gagner(5000, boss.u, boss.v);
        prime = Math.min(8, Math.round(points / 3000)) + (blesse ? 0 : 2);
        S.gros(); env.secousse(14); glitch = 0.6;
      }
    }
    function majAlien(a, dt) {
      a.t += dt; a.flash = Math.max(0, a.flash - dt);
      if (a.type === 'drone') {
        a.u -= a.vit * dt;
        a.v = a.base + Math.sin(a.t * a.freq + a.ph) * a.amp;
      } else if (a.type === 'chasseur') {
        if (a.mode === 0) { a.u -= 250 * d * dt; if (a.u < L() * 0.84) { a.mode = 1; a.attente = 0.45; } }
        else if (a.mode === 1) {
          a.attente -= dt; a.v += Math.sin(a.t * 22) * 40 * dt;
          if (a.attente <= 0) {
            a.mode = 2;
            var du = p.u - a.u, dv = p.v - a.v, n = Math.hypot(du, dv) || 1;
            a.vu = du / n * 430 * d; a.vv = dv / n * 430 * d;
            S.pique();
          }
        } else { a.u += a.vu * dt; a.v += a.vv * dt; }
      } else if (a.type === 'tourelle') {
        if (a.u > a.pos) a.u -= 170 * dt;
        else {
          a.v = a.base + Math.sin(a.t * 1.3) * 40;
          a.cad -= dt;
          if (a.cad <= 0) { a.cad = 1.5 / d; viser(a.u - 24, a.v, 250 * d, 1 + (niveau > 0 ? 2 : 0), 0.22); }
          a.reste -= dt;
          if (a.reste <= 0) a.pos = -9999;
        }
      }
      if (a.u < -90 || a.v < -120 || a.v > Lw() + 120) a.sorti = true;
    }
    function majBoss(dt) {
      var b = boss;
      b.t += dt; b.flash = Math.max(0, b.flash - dt);
      var arret = L() * (paysage ? 0.8 : 0.78);
      if (b.u > arret) b.u -= 150 * dt;
      if (!b.laser) b.v = Lw() / 2 + Math.sin(b.t * 0.6) * Lw() * 0.3;
      if (b.u > arret + 1 || phase !== 'combat') return;
      var f = b.enrage ? 1.45 : 1;
      b.cadR -= dt * f; b.cadV -= dt * f; b.cadL -= dt * f; b.cadD -= dt;
      if (b.cadR <= 0) { b.cadR = 2.1; rafale(b.u - 20, b.v, 14 + niveau * 2, 185 * d, b.t); S.rafale(); }
      if (b.cadV <= 0) { b.cadV = 1.25; viser(b.u - 110 * echBoss, b.v + 12 * echBoss, 300 * d, 3, 0.16); }
      if (b.hp < hpMax * 0.65 && b.cadL <= 0 && !b.laser) { b.cadL = 6.5; b.laser = { t: 0, v: b.v }; S.laser(); }
      if (b.laser) { b.laser.t += dt; if (b.laser.t > 1.9) b.laser = null; }
      if (b.cadD <= 0) { b.cadD = 5.5; formation('drone', 4, borne(b.v + (Math.random() < 0.5 ? -1 : 1) * Lw() * 0.25, 40, Lw() - 40), 'sinus', b.u - 60); }
      if (!b.enrage && b.hp < hpMax * 0.5) {
        b.enrage = true; env.secousse(10); glitch = 0.6; S.alarme();
        annonce('Le CAC 40 panique', 'cadence de tir doublée', '#ff3a1d');
      }
    }

    /* ---------- Mise à jour ---------- */
    function maj(dtReel) {
      W = env.W();
      dtReel = Math.min(0.04, dtReel);
      var dt = dtReel * lent;
      t += dtReel;
      glitch = Math.max(0, glitch - dtReel * 1.5);
      zoom = Math.max(0, zoom - dtReel * 2.4);
      if (phase === 'entree') majEntree(dtReel);
      else if (phase === 'combat') {
        tc += dt;
        while (iProg < prog.length && prog[iProg][0] <= tc) { prog[iProg][1](); iProg++; }
        alarme = Math.max(0, alarme - dt * 0.6);
        majPilotage(dt);
      } else if (phase === 'victoire') majVictoire(dt, dtReel);
      majMonde(dt, dtReel);
    }
    function majEntree(dt) {
      var cible = [L() * 0.2, Lw() * 0.5];
      var k = sortie(t / 1.4);
      p.u = dep[0] + (cible[0] - dep[0]) * k; p.v = dep[1] + (cible[1] - dep[1]) * k;
      p.cu = p.u; p.cv = p.v;
      p.canon = lisse(0.75, 1.35, t);
      warp = t < 0.9 ? 0 : t < 1.6 ? lisse(0.9, 1.6, t) : 1 - lisse(2.0, 2.9, t);
      alarme = t < 1 ? 1 : 1 - lisse(1, 1.6, t);
      if (t > 0.6 && t < 1.5) glitch = Math.max(glitch, 0.5 + Math.random() * 0.35);
      if (!evts.slam && t > 1.62) { evts.slam = true; env.secousse(16); zoom = 1; env.flash(0.5); S.slam(); }
      if (!evts.vite && t > 2.3) { evts.vite = true; try { if (env.musique) env.musique.playbackRate = 1.12; } catch (er) {} }
      if (t > 2.95) { phase = 'combat'; tc = 0; warp = 0; }
    }
    function majPilotage(dt) {
      var kx = (touches.ArrowRight || touches.KeyD ? 1 : 0) - (touches.ArrowLeft || touches.KeyA ? 1 : 0);
      var ky = (touches.ArrowDown || touches.KeyS ? 1 : 0) - (touches.ArrowUp || touches.KeyW ? 1 : 0);
      if (kx || ky) { var dd = deltaRepere(kx, ky); p.cu += dd[0] * 470 * dt; p.cv += dd[1] * 470 * dt; }
      p.cu = borne(p.cu, 40, L() * 0.55); p.cv = borne(p.cv, 34, Lw() - 34);
      var s = 1 - Math.exp(-dt * 16);
      p.u += (p.cu - p.u) * s; p.v += (p.cv - p.v) * s;
      p.cad -= dt;
      if (p.cad <= 0) { p.cad = 0.11; tirer(); }
    }
    function majVictoire(dt, dtReel) {
      tv += dtReel;
      lent = 0.25 + 0.75 * lisse(0, 1.3, tv);
      if (boss && tv < 1.2 && tv > prochaineExplo) {
        prochaineExplo += 0.11;
        explosion(boss.u + al(-100, 100) * echBoss, boss.v + al(-55, 55) * echBoss, 1.3, false);
      }
      if (!evts.mega && tv > 1.25) {
        evts.mega = true;
        if (boss) {
          explosion(boss.u, boss.v, 4, true);
          var e = ecran(boss.u, boss.v);
          ondes.push({ x: e[0], y: e[1], r: 10, max: Math.max(W, H) * 1.2, vie: 1, maxv: 1, c: '#ffffff', l: 10 });
        }
        boss = null;
        aliens.forEach(function (a) { if (!a.mort) { a.mort = true; explosion(a.u, a.v, 0.8, false); } });
        balles.length = 0;
        env.flash(1); env.secousse(26); glitch = 1; zoom = 1;
      }
      if (!evts.canon && tv > 2.4) {
        evts.canon = true;
        var ec = ecran(p.u, p.v);
        chute = { x: ec[0], y: ec[1], vx: al(-120, 120), vy: -260, rot: 0, vr: al(-6, 6) };
        p.canon = 0; S.detache();
      }
      warp = tv < 2.6 ? 0 : tv < 3.2 ? lisse(2.6, 3.2, tv) : 1 - lisse(3.4, 3.95, tv);
      if (tv > 2.6) {
        if (!pv0) { pv0 = [p.u, p.v]; retour = repere(j.x, H * 0.45); }
        var k = sortie((tv - 2.6) / 1.2);
        p.u = pv0[0] + (retour[0] - pv0[0]) * k; p.v = pv0[1] + (retour[1] - pv0[1]) * k;
      }
      if (!evts.lent && tv > 2.2) { evts.lent = true; try { if (env.musique) env.musique.playbackRate = 1; } catch (er) {} }
      if (tv > 3.95 && phase === 'victoire') {
        phase = 'fini';
        var ef = ecran(p.u, p.v);
        env.fin(prime, ef[0], ef[1], tues);
      }
    }
    function majMonde(dt, dtReel) {
      var k, a, q;
      var vit = 140 + warp * 2600;
      for (k = 0; k < poussiere.length; k++) {
        q = poussiere[k];
        q.u -= vit * q.z * dtReel;
        if (q.u < -60) { q.u = L() + al(0, 80); q.v = al(0, Lw()); }
      }
      p.invuln = Math.max(0, p.invuln - dt);
      p.eclair = Math.max(0, p.eclair - dt);
      p.triple = Math.max(0, p.triple - dt);
      comboT = Math.max(0, comboT - dt);
      if (comboT === 0) combo = 0;

      for (k = tirs.length - 1; k >= 0; k--) {
        q = tirs[k]; q.u += q.vu * dt; q.v += q.vv * dt;
        if (q.u > L() + 40 || q.v < -40 || q.v > Lw() + 40) tirs.splice(k, 1);
      }
      for (k = balles.length - 1; k >= 0; k--) {
        q = balles[k]; q.u += q.vu * dt; q.v += q.vv * dt;
        if (q.u < -40 || q.u > L() + 80 || q.v < -40 || q.v > Lw() + 40) balles.splice(k, 1);
      }
      for (k = 0; k < aliens.length; k++) majAlien(aliens[k], dt);
      if (boss) majBoss(dt);
      for (k = bonus.length - 1; k >= 0; k--) {
        q = bonus[k]; q.t += dt; q.u -= 90 * dt;
        if (q.u < -40) { bonus.splice(k, 1); continue; }
        if (phase === 'combat' && Math.hypot(q.u - p.u, q.v - p.v) < 34) {
          if (q.type === 'vie') { p.vie++; popup(q.u, q.v, '+1 vie', '#3dff6b'); }
          else { p.triple = 9; popup(q.u, q.v, 'tir triple', '#3dff6b'); }
          S.bonus(); etincelles(q.u, q.v, 24, 260, ['#3dff6b', '#ffffff']);
          bonus.splice(k, 1);
        }
      }
      // souffle de la bombe
      for (k = souffles.length - 1; k >= 0; k--) {
        var so = souffles[k];
        so.r += 1500 * dt;
        for (var m = 0; m < aliens.length; m++) {
          a = aliens[m];
          if (!a.mort && so.deja.indexOf(a) < 0 && Math.hypot(a.u - so.u, a.v - so.v) < so.r) { so.deja.push(a); blesser(a, 6); }
        }
        if (boss && !so.bossTouche && Math.hypot(boss.u - so.u, boss.v - so.v) < so.r) { so.bossTouche = true; blesserBoss(28); }
        if (so.r > so.max) souffles.splice(k, 1);
      }

      if (phase === 'combat') collisions();
      aliens = aliens.filter(function (x) { return !x.mort && !x.sorti; });

      for (k = parts.length - 1; k >= 0; k--) {
        q = parts[k]; q.vie -= dtReel; q.x += q.vx * dtReel; q.y += q.vy * dtReel; q.vx *= 0.96; q.vy *= 0.96; q.t += q.croit * dtReel * 0.3;
        if (q.vie <= 0) parts.splice(k, 1);
      }
      for (k = ondes.length - 1; k >= 0; k--) { q = ondes[k]; q.vie -= dtReel; q.r += (q.max - q.r) * Math.min(1, dtReel * 7); if (q.vie <= 0) ondes.splice(k, 1); }
      for (k = lumieres.length - 1; k >= 0; k--) { lumieres[k].vie -= dtReel; if (lumieres[k].vie <= 0) lumieres.splice(k, 1); }
      for (k = popups.length - 1; k >= 0; k--) { popups[k].t += dtReel; popups[k].y -= 40 * dtReel; if (popups[k].t > 0.9) popups.splice(k, 1); }
      for (k = bannieres.length - 1; k >= 0; k--) { bannieres[k].t += dtReel; if (bannieres[k].t > bannieres[k].duree) bannieres.splice(k, 1); }
      if (chute) { chute.vy += 900 * dtReel; chute.x += chute.vx * dtReel; chute.y += chute.vy * dtReel; chute.rot += chute.vr * dtReel; if (chute.y > H + 100) chute = null; }
    }
    function collisions() {
      var k, m, q, a;
      for (k = tirs.length - 1; k >= 0; k--) {
        q = tirs[k];
        var touche = false;
        for (m = 0; m < aliens.length; m++) {
          a = aliens[m];
          if (a.mort) continue;
          var du = q.u - a.u, dv = q.v - a.v;
          if (du * du + dv * dv < a.r * a.r) { blesser(a, 1); touche = true; break; }
        }
        if (!touche && boss && boss.u < L() * 0.96) {
          var bu = q.u - boss.u, bv = (q.v - boss.v) * 1.6;
          if (bu * bu + bv * bv < boss.r * boss.r) { blesserBoss(1); touche = true; }
        }
        if (touche) { etincelles(q.u, q.v, 5, 160, ['#3dff6b', '#ffffff']); tirs.splice(k, 1); }
      }
      if (p.invuln > 0) return;
      for (k = 0; k < balles.length; k++) {
        q = balles[k];
        if (Math.hypot(q.u - p.u, q.v - p.v) < 15) { balles.splice(k, 1); blesserJoueur(); return; }
      }
      for (k = 0; k < aliens.length; k++) {
        a = aliens[k];
        if (!a.mort && Math.hypot(a.u - p.u, a.v - p.v) < a.r * 0.75 + 11) { blesser(a, 3); blesserJoueur(); return; }
      }
      if (boss && boss.laser && boss.laser.t > 1 && boss.laser.t < 1.9 && p.u < boss.u && Math.abs(p.v - boss.laser.v) < 26 + 9) blesserJoueur();
    }

    /* ---------- Dessin ---------- */
    function dessinerSprite(ctx, s, x, y, rot, echelle, blancA) {
      var w = s.w * (echelle || 1), h = s.h * (echelle || 1);
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
      ctx.drawImage(s.img, -w / 2, -h / 2, w, h);
      if (blancA > 0) { ctx.globalAlpha = blancA; ctx.drawImage(s.blanc, -w / 2, -h / 2, w, h); }
      ctx.restore();
    }
    function dessiner(ctx) {
      var k, q, e;
      // poussière d'étoiles, étirée en hyperespace
      ctx.save();
      ctx.lineCap = 'round';
      for (k = 0; k < poussiere.length; k++) {
        q = poussiere[k]; e = ecran(q.u, q.v);
        var len = (6 + warp * 260) * q.z;
        ctx.strokeStyle = 'rgba(225,235,255,' + ((0.18 + 0.5 * q.z) * (0.35 + warp * 0.65)).toFixed(3) + ')';
        ctx.lineWidth = 0.8 + q.z * 1.4;
        ctx.beginPath(); ctx.moveTo(e[0], e[1]);
        if (paysage) ctx.lineTo(e[0] + len, e[1]); else ctx.lineTo(e[0], e[1] - len);
        ctx.stroke();
      }
      ctx.restore();

      // laser du vaisseau-mère
      if (boss && boss.laser) {
        var lz = boss.laser, larg = 52, debut = ecran(0, lz.v), fin = ecran(boss.u - 110 * echBoss, lz.v);
        var x0 = Math.min(debut[0], fin[0]), y0 = Math.min(debut[1], fin[1]);
        var lw = paysage ? Math.abs(fin[0] - debut[0]) : larg, lh = paysage ? larg : Math.abs(fin[1] - debut[1]);
        if (paysage) y0 -= larg / 2; else x0 -= larg / 2;
        ctx.save();
        if (lz.t < 1) {
          ctx.fillStyle = 'rgba(255,58,29,' + (0.12 + 0.12 * Math.sin(lz.t * 40)).toFixed(3) + ')';
          ctx.fillRect(x0, y0, lw, lh);
          ctx.setLineDash([10, 8]); ctx.strokeStyle = 'rgba(255,58,29,.9)'; ctx.lineWidth = 1.5; ctx.strokeRect(x0, y0, lw, lh);
        } else {
          var gl = paysage ? ctx.createLinearGradient(0, y0, 0, y0 + lh) : ctx.createLinearGradient(x0, 0, x0 + lw, 0);
          gl.addColorStop(0, 'rgba(255,58,29,0)'); gl.addColorStop(0.3, 'rgba(255,90,50,.85)'); gl.addColorStop(0.5, '#ffffff'); gl.addColorStop(0.7, 'rgba(255,90,50,.85)'); gl.addColorStop(1, 'rgba(255,58,29,0)');
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = gl;
          var jit = al(-3, 3);
          if (paysage) ctx.fillRect(x0, y0 + jit, lw, lh); else ctx.fillRect(x0 + jit, y0, lw, lh);
        }
        ctx.restore();
      }

      // bonus
      for (k = 0; k < bonus.length; k++) {
        q = bonus[k]; e = ecran(q.u, q.v);
        ctx.save(); ctx.translate(e[0], e[1]); ctx.rotate(q.t * 2);
        ctx.strokeStyle = '#3dff6b'; ctx.lineWidth = 2; ctx.fillStyle = 'rgba(61,255,107,.15)';
        ctx.beginPath(); for (var h = 0; h < 6; h++) { var an = h / 6 * TAU; ctx.lineTo(Math.cos(an) * 16, Math.sin(an) * 16); } ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.rotate(-q.t * 2);
        ctx.fillStyle = '#3dff6b'; ctx.font = '900 15px Pochoir, Impact, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(q.type === 'vie' ? '+1' : 'x3', 0, 1);
        ctx.restore();
      }

      // aliens
      for (k = 0; k < aliens.length; k++) {
        q = aliens[k]; e = ecran(q.u, q.v);
        var rot = A;
        if (q.type === 'chasseur' && q.mode === 2) {
          var sx = paysage ? q.vu : q.vv, sy = paysage ? q.vv : -q.vu;
          rot = Math.atan2(sy, sx) - Math.PI;
        }
        dessinerSprite(ctx, sp[q.type], e[0], e[1], rot, 1, q.flash > 0 ? 0.85 : 0);
      }
      // vaisseau-mère
      if (boss) {
        e = ecran(boss.u, boss.v);
        var tremble = boss.enrage ? al(-2, 2) : 0;
        dessinerSprite(ctx, sp.boss, e[0] + tremble, e[1] + tremble, A, echBoss, boss.flash > 0 ? 0.6 : 0);
        if (boss.enrage) {
          ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.15 + 0.1 * Math.sin(t * 20);
          var gr = ctx.createRadialGradient(e[0], e[1], 10, e[0], e[1], 170 * echBoss);
          gr.addColorStop(0, '#ff3a1d'); gr.addColorStop(1, 'rgba(255,58,29,0)');
          ctx.fillStyle = gr; ctx.fillRect(e[0] - 180, e[1] - 180, 360, 360); ctx.restore();
        }
      }
      // balles ennemies et tirs
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (k = 0; k < balles.length; k++) { q = balles[k]; e = ecran(q.u, q.v); ctx.drawImage(sp.balle.img, e[0] - 12, e[1] - 12, 24, 24); }
      for (k = 0; k < tirs.length; k++) { q = tirs[k]; e = ecran(q.u, q.v); dessinerSprite(ctx, sp.tir, e[0], e[1], A + q.a, 1, 0); }
      ctx.restore();

      // joueur armé
      if (phase !== 'fini' || chute) dessinerJoueur(ctx);

      // particules, ondes, lumières
      ctx.save();
      for (k = 0; k < parts.length; k++) {
        q = parts[k];
        ctx.globalCompositeOperation = q.add ? 'lighter' : 'source-over';
        ctx.globalAlpha = Math.max(0, q.vie / q.max);
        ctx.fillStyle = q.c;
        if (q.add) ctx.fillRect(q.x - q.t / 2, q.y - q.t / 2, q.t, q.t);
        else { ctx.beginPath(); ctx.arc(q.x, q.y, q.t, 0, TAU); ctx.fill(); }
      }
      ctx.globalCompositeOperation = 'lighter';
      for (k = 0; k < lumieres.length; k++) {
        q = lumieres[k];
        var rl = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, q.r);
        rl.addColorStop(0, 'rgba(255,230,180,' + (0.8 * q.vie / q.maxv).toFixed(3) + ')'); rl.addColorStop(1, 'rgba(255,120,40,0)');
        ctx.globalAlpha = 1; ctx.fillStyle = rl; ctx.fillRect(q.x - q.r, q.y - q.r, q.r * 2, q.r * 2);
      }
      ctx.globalCompositeOperation = 'source-over';
      for (k = 0; k < ondes.length; k++) {
        q = ondes[k];
        ctx.globalAlpha = Math.max(0, q.vie / q.maxv);
        ctx.strokeStyle = q.c; ctx.lineWidth = q.l * (q.vie / q.maxv) + 0.5;
        ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, TAU); ctx.stroke();
      }
      for (k = 0; k < souffles.length; k++) {
        q = souffles[k]; e = ecran(q.u, q.v);
        ctx.globalAlpha = Math.max(0, 1 - q.r / q.max);
        ctx.strokeStyle = '#3dff6b'; ctx.lineWidth = 14;
        ctx.beginPath(); ctx.arc(e[0], e[1], q.r, 0, TAU); ctx.stroke();
        ctx.lineWidth = 3; ctx.strokeStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(e[0], e[1], q.r * 0.96, 0, TAU); ctx.stroke();
      }
      ctx.restore();
    }
    function dessinerJoueur(ctx) {
      if (chute) {
        ctx.save(); ctx.translate(chute.x, chute.y); ctx.rotate(chute.rot + A);
        dessinerCanon(ctx, 1, false);
        ctx.restore();
      }
      if (phase === 'fini') return;
      if (p.invuln > 0 && Math.floor(t * 20) % 2) return;
      var e = ecran(p.u, p.v);
      // flamme du réacteur, vers l'arrière
      ctx.save(); ctx.translate(e[0], e[1]); ctx.rotate(A);
      ctx.globalCompositeOperation = 'lighter';
      var fl = 18 + Math.random() * 14;
      var gf = ctx.createLinearGradient(-26, 0, -26 - fl, 0);
      gf.addColorStop(0, 'rgba(160,230,255,.9)'); gf.addColorStop(1, 'rgba(61,255,107,0)');
      ctx.fillStyle = gf;
      ctx.beginPath(); ctx.moveTo(-22, 6); ctx.lineTo(-26 - fl, 14); ctx.lineTo(-22, 22); ctx.closePath(); ctx.fill();
      ctx.restore();
      // canon
      if (p.canon > 0) {
        var c = p.canon, rebond = c < 1 ? 1 + Math.sin(c * Math.PI) * 0.25 : 1;
        ctx.save(); ctx.translate(e[0], e[1]); ctx.rotate(A); ctx.scale(c * rebond, c * rebond);
        dessinerCanon(ctx, c, p.eclair > 0);
        ctx.restore();
      }
      // la tête
      var img = env.image();
      if (img && img.complete && img.naturalWidth) {
        var hh = 60, ww = hh * img.naturalWidth / img.naturalHeight;
        ctx.save(); ctx.translate(e[0], e[1]);
        ctx.rotate(borne((p.cv - p.v) * (paysage ? 0.004 : 0), -0.35, 0.35));
        ctx.drawImage(img, -ww / 2, -hh / 2, ww, hh);
        ctx.restore();
      }
      if (p.vie > 3) {
        ctx.save(); ctx.strokeStyle = 'rgba(61,255,107,.55)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(e[0], e[1], 40, 0, TAU); ctx.stroke(); ctx.restore();
      }
    }
    function dessinerCanon(ctx, c, eclair) {
      var gm = ctx.createLinearGradient(0, 8, 0, 22);
      gm.addColorStop(0, '#d6d9dd'); gm.addColorStop(0.5, '#6d7278'); gm.addColorStop(1, '#25282c');
      ctx.fillStyle = '#1b1c1f'; ctx.fillRect(-16, 6, 28, 18);
      ctx.fillStyle = gm; ctx.fillRect(8, 10, 46, 9);
      ctx.fillStyle = '#3dff6b'; ctx.fillRect(-10, 10, 6, 4);
      ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(20, 10, 2, 9); ctx.fillRect(34, 10, 2, 9);
      if (eclair) {
        ctx.globalCompositeOperation = 'lighter';
        var gx = ctx.createRadialGradient(58, 14, 0, 58, 14, 22);
        gx.addColorStop(0, '#ffffff'); gx.addColorStop(0.4, 'rgba(61,255,107,.8)'); gx.addColorStop(1, 'rgba(61,255,107,0)');
        ctx.fillStyle = gx; ctx.fillRect(36, -8, 44, 44);
        ctx.globalCompositeOperation = 'source-over';
      }
    }

    function texteGeant(ctx, txt, x, y, taille, couleur, alpha, decal) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '900 ' + Math.round(taille) + 'px Pochoir, Impact, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (decal) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(255,0,60,.7)'; ctx.fillText(txt, x - decal, y);
        ctx.fillStyle = 'rgba(0,255,200,.7)'; ctx.fillText(txt, x + decal, y);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.fillStyle = couleur; ctx.fillText(txt, x, y);
      ctx.restore();
    }
    function texteMono(ctx, txt, x, y, taille, couleur, align, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha === undefined ? 1 : alpha;
      ctx.font = '400 ' + taille + 'px Plex, monospace';
      ctx.textAlign = align || 'left'; ctx.textBaseline = 'top';
      ctx.fillStyle = couleur; ctx.fillText(txt, x, y);
      ctx.restore();
    }
    function format(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }

    function dessinerDessus(ctx) {
      var k, q;
      var grand = Math.min(W * 0.17, 150);
      // alarme : bords rouges qui pulsent
      if (alarme > 0.01) {
        var a = alarme * (0.5 + 0.5 * Math.sin(t * 16));
        var gv = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
        gv.addColorStop(0, 'rgba(255,30,10,0)'); gv.addColorStop(1, 'rgba(255,30,10,' + (0.55 * a).toFixed(3) + ')');
        ctx.fillStyle = gv; ctx.fillRect(0, 0, W, H);
      }
      // textes de l'entrée en combat
      if (phase === 'entree') {
        if (t < 0.95 && Math.sin(t * 26) > -0.2) {
          texteGeant(ctx, 'ALERTE', W / 2, H * 0.4, grand * 0.8, '#ff3a1d', 1, 4);
          texteMono(ctx, 'signal non identifié en approche', W / 2, H * 0.4 + grand * 0.5, 14, '#ff3a1d', 'center');
        }
        if (t > 0.8 && t < 1.55) {
          texteGeant(ctx, 'MODE COMBAT', W / 2, H * 0.4, grand * 0.62, '#3dff6b', 1, glitch * 10);
          texteMono(ctx, 'armement du canon ... ' + Math.round(p.canon * 100) + ' %', W / 2, H * 0.4 + grand * 0.42, 14, '#3dff6b', 'center');
        }
        if (t > 1.55) {
          var sc = 1 + 2.6 * (1 - lisse(1.55, 1.66, t));
          var al1 = 1 - lisse(2.45, 2.95, t);
          texteGeant(ctx, 'INVASION', W / 2, H * 0.4, grand * sc, '#ebe8e1', al1, 3 + glitch * 12);
          texteMono(ctx, 'n° ' + (niveau + 1) + ' : trois vagues, puis le vaisseau-mère', W / 2, H * 0.4 + grand * 0.55, 14, '#ebe8e1', 'center', al1);
          texteMono(ctx, env.tactile ? 'glissez le doigt pour viser, le tir est automatique' : 'la souris ou les flèches pour viser, espace pour la bombe', W / 2, H * 0.4 + grand * 0.55 + 22, 12, '#b8b5ae', 'center', al1);
        }
      }
      // tableau de bord du combat
      if (phase === 'combat' || phase === 'victoire') {
        var img = env.image(), x0 = 18;
        texteMono(ctx, 'invasion n° ' + (niveau + 1), x0, 18, 13, '#ebe8e1');
        texteMono(ctx, 'aliens abattus : ' + tues, x0, 38, 13, '#b8b5ae');
        texteMono(ctx, 'points : ' + format(points), x0, 58, 13, '#b8b5ae');
        for (k = 0; k < p.vie; k++) {
          if (img && img.complete && img.naturalWidth) ctx.drawImage(img, x0 + k * 26, 82, 20, 20 * img.naturalHeight / img.naturalWidth);
        }
        texteMono(ctx, p.bombe > 0 ? (env.tactile ? 'bombe A15 prête' : 'bombe A15 prête : espace') : 'bombe utilisée', x0, 112, 12, p.bombe > 0 ? '#3dff6b' : '#74767b');
        if (p.triple > 0) texteMono(ctx, 'tir triple ' + Math.ceil(p.triple) + ' s', x0, 130, 12, '#3dff6b');
        var mult = Math.min(5, 1 + Math.floor(combo / 4));
        if (mult > 1 && comboT > 0) texteGeant(ctx, 'COMBO x' + mult, W - 110, 120, 34 + mult * 4, '#3dff6b', Math.min(1, comboT * 2), 2);
      }
      // jauge du vaisseau-mère
      if (boss && (phase === 'combat' || phase === 'victoire')) {
        var bw = Math.min(W * 0.62, 560), bx = (W - bw) / 2, by = paysage ? 22 : 150;
        var ratio = boss.hp / hpMax;
        texteMono(ctx, 'VAISSEAU-MÈRE CAC 40', bx, by, 12, '#ff3a1d');
        texteMono(ctx, format(7015 * ratio) + ' pts  ▼ −' + Math.round((1 - ratio) * 100) + ' %', bx + bw, by, 12, '#ebe8e1', 'right');
        ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(bx, by + 20, bw, 8);
        ctx.fillStyle = boss.enrage ? (Math.sin(t * 20) > 0 ? '#ff3a1d' : '#ffb347') : '#ff3a1d';
        ctx.fillRect(bx, by + 20, bw * ratio, 8);
      }
      // gains qui flottent
      for (k = 0; k < popups.length; k++) {
        q = popups[k];
        ctx.save(); ctx.globalAlpha = 1 - q.t / 0.9;
        ctx.font = '900 18px Pochoir, Impact, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = q.c;
        ctx.fillText(q.txt, q.x, q.y); ctx.restore();
      }
      // annonces
      for (k = 0; k < bannieres.length; k++) {
        q = bannieres[k];
        var ap = lisse(0, 0.2, q.t) * (1 - lisse(q.duree - 0.4, q.duree, q.t));
        var glisseX = (1 - sortie(q.t / 0.35)) * -120;
        ctx.save(); ctx.globalAlpha = ap;
        ctx.fillStyle = 'rgba(2,2,3,.7)'; ctx.fillRect(0, H * 0.3 - 46, W, 100);
        ctx.restore();
        texteGeant(ctx, q.txt.toUpperCase(), W / 2 + glisseX, H * 0.3, Math.min(64, W * 0.1), q.c, ap, 2);
        texteMono(ctx, q.sous, W / 2, H * 0.3 + 30, 13, '#b8b5ae', 'center', ap);
      }
      // victoire
      if (phase === 'victoire' || (phase === 'fini' && tv > 0)) {
        if (tv > 1.25 && tv < 2.6) {
          var av = lisse(1.25, 1.45, tv) * (1 - lisse(2.3, 2.6, tv));
          texteGeant(ctx, 'CAC 40 : −100 %', W / 2, H * 0.36, Math.min(W * 0.12, 110), '#ff3a1d', av, 4 + glitch * 10);
          texteMono(ctx, 'aliens abattus : ' + tues + (blesse ? '' : '   sans une égratignure'), W / 2, H * 0.36 + 60, 14, '#ebe8e1', 'center', av);
        }
        if (tv > 2.0 && tv < 3.4) {
          var ap2 = lisse(2.0, 2.2, tv) * (1 - lisse(3.1, 3.4, tv));
          var affiche = Math.round(prime * lisse(2.0, 2.7, tv));
          texteGeant(ctx, 'PRIME +' + affiche, W / 2, H * 0.56, Math.min(W * 0.1, 84), '#3dff6b', ap2, 2);
        }
        if (tv > 2.9) {
          var ar = lisse(2.9, 3.1, tv) * (1 - lisse(3.7, 3.95, tv));
          texteGeant(ctx, 'RETOUR EN VOL', W / 2, H * 0.4, Math.min(W * 0.11, 96), '#ebe8e1', ar, 3);
        }
      }
      // bouton de bombe sur écran tactile
      if (env.tactile && phase === 'combat' && p.bombe > 0) {
        var bx2 = W - 62, by2 = H - 62;
        ctx.save();
        ctx.fillStyle = 'rgba(61,255,107,.14)'; ctx.strokeStyle = '#3dff6b'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(bx2, by2, 40, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#3dff6b'; ctx.font = '900 20px Pochoir, Impact, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('A15', bx2, by2 + 1);
        ctx.restore();
      }
    }

    // effets appliqués à l'image entière : déchirures horizontales, fantôme zoomé, raies colorées
    function post(ctx, toile) {
      if (glitch < 0.02 && zoom < 0.02) return;
      var cw = toile.width, ch = toile.height;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (zoom > 0.02) {
        var z = 1 + zoom * 0.09;
        ctx.globalAlpha = 0.45 * zoom;
        ctx.drawImage(toile, cw * (1 - 1 / z) / 2, ch * (1 - 1 / z) / 2, cw / z, ch / z, 0, 0, cw, ch);
        ctx.globalAlpha = 1;
      }
      if (glitch > 0.02) {
        var n = Math.floor(2 + glitch * 12);
        for (var k = 0; k < n; k++) {
          var y = Math.random() * ch, h = (4 + Math.random() * 46) * (ch / 900);
          var dx = (Math.random() - 0.5) * 140 * glitch * (cw / 1280);
          ctx.drawImage(toile, 0, y, cw, h, dx, y, cw, h);
        }
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.22 * glitch;
        for (var m = 0; m < 3; m++) {
          ctx.fillStyle = m % 2 ? '#00ffc8' : '#ff0040';
          ctx.fillRect(0, Math.random() * ch, cw, (2 + Math.random() * 16) * (ch / 900));
        }
      }
      ctx.restore();
    }

    function pointeur(type, x, y, tactile) {
      if (phase !== 'combat') return;
      if (type === 'down') {
        if (tactile && p.bombe > 0 && Math.hypot(x - (W - 62), y - (H - 62)) < 48) { bombe(); return; }
        glisse = { x: x, y: y, u: p.cu, v: p.cv };
        if (!tactile) { var r = repere(x, y); p.cu = r[0]; p.cv = r[1]; }
      } else if (type === 'move') {
        if (!tactile) { var r2 = repere(x, y); p.cu = r2[0]; p.cv = r2[1]; }
        else if (glisse) { var dd = deltaRepere(x - glisse.x, y - glisse.y); p.cu = glisse.u + dd[0] * 1.3; p.cv = glisse.v + dd[1] * 1.3; }
      } else if (type === 'up') glisse = null;
    }
    function touche(code, bas) {
      if (code === 'Space' || code === 'KeyB') { if (bas) bombe(); return true; }
      if (/^(Arrow(Up|Down|Left|Right)|Key[WASD])$/.test(code)) { touches[code] = bas; return true; }
      return false;
    }

    return { maj: maj, dessiner: dessiner, dessinerDessus: dessinerDessus, post: post, pointeur: pointeur, touche: touche };
  }

  DBV.Invasion = { creer: creer, preparer: preparer };
})();
