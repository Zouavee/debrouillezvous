/* Dans la tête de B101 : le mur d'enquête. Lampe torche, fils rouges, terminal de pensées,
   signal qui réagit au Freestyle CAC40, moniteurs et téléscripteur. Tout s'arrête hors écran. */
(function () {
  'use strict';
  var sec = document.getElementById('cerveau');
  if (!sec) return;
  var fen = document.getElementById('tableauFenetre');
  var taille = document.getElementById('tableauTaille');
  var tab = document.getElementById('tableau');
  var svg = document.getElementById('fils');
  var bouton = document.getElementById('lumiere');
  var log = document.getElementById('cerveauLog');
  var osc = document.getElementById('oscillo');
  var oscEtat = document.getElementById('oscilloEtat');
  var musique = document.getElementById('musique');
  var mqLarge = window.matchMedia('(min-width: 821px)');
  var mqFin = window.matchMedia('(pointer: fine)');
  var reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var NS = 'http://www.w3.org/2000/svg';
  var ech = 0.8, visible = false, vu = false, rafId = 0;

  function num(el, nom, defaut) { var v = parseFloat(el.style.getPropertyValue(nom)); return isNaN(v) ? defaut : v; }

  /* ---------- Échelle du mur ---------- */
  function mesurer() {
    var w = fen.clientWidth || window.innerWidth;
    ech = mqLarge.matches ? Math.min(1.2, w / 1600) : 0.62;
    tab.style.setProperty('--ech', ech.toFixed(4));
    taille.style.width = Math.round(1600 * ech) + 'px';
    taille.style.height = Math.round(1600 * ech) + 'px';
  }

  /* ---------- Fils rouges ---------- */
  var FILS = [
    ['nomades', 'avis'], ['cac40', 'bdf'], ['cac40', 'freestyle'], ['avis', 'shino'], ['avis', 't2te'],
    ['terminal', 'reseau'], ['reseau', 'bdf'], ['cam02', 'cac40'], ['cam04', 'reseau'], ['orbite', 'avis'],
    ['personne', 'note'], ['t2te', 'signal'], ['note', 'shino'], ['nomades', 'terminal'],
    ['donald', 'cac40'], ['donald', 'cam04'],
    ['affiche', 'avis'], ['carte', 'reseau'], ['carte', 'affiche'], ['negatif', 't2te'], ['negatif', 'carte'],
    ['studio', 'cam04'], ['accessoires', 'note'], ['compression', 'bdf'], ['studio', 'signal']
  ];
  function epingle(id) {
    var el = tab.querySelector('[data-fil="' + id + '"]');
    if (!el) return null;
    return [num(el, '--x', 0) + num(el, '--w', 160) / 2, num(el, '--y', 0) + 8];
  }
  function cercle(x, y, r, classe) {
    var c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', r);
    if (classe) c.setAttribute('class', classe);
    svg.appendChild(c);
  }
  function dessinerFils() {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var punaises = {};
    FILS.forEach(function (f, i) {
      var a = epingle(f[0]), b = epingle(f[1]);
      if (!a || !b) return;
      var dx = b[0] - a[0], dy = b[1] - a[1], d = Math.sqrt(dx * dx + dy * dy);
      var cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2 + Math.min(150, d * 0.17);
      var p = document.createElementNS(NS, 'path');
      p.setAttribute('d', 'M' + a[0] + ' ' + a[1] + ' Q' + cx + ' ' + cy + ' ' + b[0] + ' ' + b[1]);
      svg.appendChild(p);
      var L = p.getTotalLength ? p.getTotalLength() : d * 1.2;
      p.style.strokeDasharray = L;
      p.style.strokeDashoffset = (vu || reduit) ? 0 : L;
      p.style.transitionDelay = (i * 0.11).toFixed(2) + 's';
      punaises[f[0]] = a; punaises[f[1]] = b;
    });
    Object.keys(punaises).forEach(function (k) {
      var c = punaises[k];
      cercle(c[0], c[1], 6.5);
      cercle(c[0] - 2, c[1] - 2, 2, 'reflet');
    });
  }
  function tendreFils() {
    Array.prototype.forEach.call(svg.querySelectorAll('path'), function (p) { p.style.strokeDashoffset = 0; });
  }

  /* ---------- Lumière ---------- */
  var allume = !mqFin.matches || reduit;
  function majLumiere() {
    tab.classList.toggle('allume', allume);
    bouton.setAttribute('aria-pressed', allume ? 'true' : 'false');
    bouton.textContent = allume ? 'éteindre la lumière' : 'allumer la lumière';
  }
  bouton.addEventListener('click', function () { allume = !allume; majLumiere(); });

  var lampe = { x: 800, y: 550, cx: 800, cy: 550, dernier: -1e9 };
  var par = { x: 0, y: 0, cx: 0, cy: 0 };
  fen.addEventListener('pointermove', function (e) {
    var r = tab.getBoundingClientRect();
    lampe.cx = (e.clientX - r.left) / ech;
    lampe.cy = (e.clientY - r.top) / ech;
    lampe.dernier = performance.now();
    par.cx = ((e.clientX - r.left) / r.width - 0.5) * 2;
    par.cy = ((e.clientY - r.top) / r.height - 0.5) * 2;
  }, { passive: true });
  fen.addEventListener('pointerleave', function () { lampe.dernier = -1e9; par.cx = 0; par.cy = 0; });

  /* ---------- Signal : le Freestyle passe dans l'analyseur ---------- */
  var ctxA = null, analyseur = null, donnees = null, essaye = false;
  function brancherAudio() {
    if (ctxA) { if (ctxA.state === 'suspended') ctxA.resume(); return; }
    if (essaye || !musique || musique.paused) return;
    essaye = true;
    try {
      var C = window.AudioContext || window.webkitAudioContext;
      ctxA = new C();
      var source = ctxA.createMediaElementSource(musique);
      analyseur = ctxA.createAnalyser();
      analyseur.fftSize = 1024;
      analyseur.smoothingTimeConstant = 0.75;
      source.connect(analyseur);
      analyseur.connect(ctxA.destination);
      donnees = new Uint8Array(analyseur.fftSize);
      if (ctxA.state === 'suspended') ctxA.resume();
    } catch (e) { analyseur = null; }
  }
  ['pointerdown', 'keydown'].forEach(function (ev) {
    document.addEventListener(ev, function () { if (vu) brancherAudio(); }, { passive: true });
  });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && ctxA && ctxA.state !== 'running') ctxA.resume(); });

  var octx = osc.getContext('2d');
  var niveau = 0;
  function dessinerSignal(t) {
    var W = osc.width, H = osc.height, joue = musique && !musique.paused;
    octx.clearRect(0, 0, W, H);
    octx.strokeStyle = 'rgba(235,232,225,.07)'; octx.lineWidth = 1;
    octx.beginPath();
    for (var gx = 0; gx <= W; gx += W / 12) { octx.moveTo(gx, 0); octx.lineTo(gx, H); }
    for (var gy = 0; gy <= H; gy += H / 4) { octx.moveTo(0, gy); octx.lineTo(W, gy); }
    octx.stroke();
    octx.strokeStyle = joue ? '#3dff6b' : 'rgba(255,58,29,.8)';
    octx.lineWidth = 2.4;
    octx.shadowColor = joue ? 'rgba(61,255,107,.7)' : 'rgba(255,58,29,.5)';
    octx.shadowBlur = 8;
    octx.beginPath();
    var somme = 0, i, n, y;
    if (joue && analyseur) {
      analyseur.getByteTimeDomainData(donnees);
      n = donnees.length;
      for (i = 0; i < n; i++) {
        var v = donnees[i] / 128 - 1;
        somme += v * v;
        y = H / 2 + v * H * 0.46;
        if (i === 0) octx.moveTo(0, y); else octx.lineTo(i / (n - 1) * W, y);
      }
      niveau = niveau * 0.7 + Math.min(1, Math.sqrt(somme / n) * 3.2) * 0.3;
    } else {
      n = 160;
      var amp = joue ? 18 : 3;
      for (i = 0; i < n; i++) {
        y = H / 2 + Math.sin(i * 0.19 + t * 0.006) * amp * Math.sin(i * 0.031 + t * 0.0013) + (Math.random() - 0.5) * (joue ? 10 : 3);
        if (i === 0) octx.moveTo(0, y); else octx.lineTo(i / (n - 1) * W, y);
      }
      niveau = niveau * 0.9 + (joue ? 0.25 + Math.random() * 0.2 : 0) * 0.1;
    }
    octx.stroke();
    octx.shadowBlur = 0;
    var etat = joue ? 'Freestyle CAC40' : 'son coupé';
    if (oscEtat.textContent !== etat) { oscEtat.textContent = etat; oscEtat.classList.toggle('actif', joue); }
  }

  /* ---------- Boucle (seulement quand le mur est visible) ---------- */
  function boucle(t) {
    if (!visible) { rafId = 0; return; }
    rafId = requestAnimationFrame(boucle);
    var inactif = t - lampe.dernier > 1800;
    if (inactif && !reduit) {
      lampe.cx = 800 + 600 * Math.sin(t / 2900);
      lampe.cy = 800 + 640 * Math.sin(t / 2100 + 1.3);
    }
    var k = inactif ? 0.035 : 0.22;
    lampe.x += (lampe.cx - lampe.x) * k;
    lampe.y += (lampe.cy - lampe.y) * k;
    par.x += (par.cx - par.x) * 0.08;
    par.y += (par.cy - par.y) * 0.08;
    dessinerSignal(t);
    tab.style.setProperty('--lx', lampe.x.toFixed(1));
    tab.style.setProperty('--ly', lampe.y.toFixed(1));
    tab.style.setProperty('--lr', (300 + niveau * 160).toFixed(1));
    if (!reduit) {
      tab.style.setProperty('--mx', par.x.toFixed(3));
      tab.style.setProperty('--my', par.y.toFixed(3));
    }
  }

  /* ---------- Terminal de pensées ---------- */
  var PENSEES = [
    'recherche "B101" ... 0 résultat. parfait.',
    'scan des caméras de Tours : 214 yeux, aucun regard.',
    'le CAC 40 a pris 0,8 %. la rue n\'a rien pris.',
    'rappel : une année sur Mercure dure 88 jours.',
    'rappel : un jour sur Mercure dure 176 jours. la nuit aussi.',
    '! connexion entrante : banque-de-france.interne ... refusée',
    'ils écoutent. tant mieux, le son est bon.',
    'montage de l\'intranet sur /dev/tete ... ok',
    'chiffrement des pensées : aes-256, clé : article 15',
    'ping mercure ... réponse en 6 min 40 s',
    'la vérité est un fichier corrompu. réparation : 12 %',
    'question : qui a éteint la lumière ?',
    'réponse : celui qui vend les ampoules.',
    '! mémoire saturée. vider le CAC.',
    'T2TE : lecture en boucle n° 1015',
    'détection de visage : échec (turban). échec (lunettes).',
    'note : ne jamais regarder la caméra.',
    'température du cerveau : 430 °C côté jour, −180 °C côté nuit.',
    'processus "peur" introuvable.',
    'kill -9 doute',
    'onglets ouverts : complot, freestyle, sommeil (en pause).',
    'les satellites ne dorment pas. moi non plus.',
    'plan B introuvable. le plan A suffira.',
    '! traçage en cours ... signal déplacé vers Tours',
    'make tours great again : 0 électeur, 1 tête volante.',
    'sauvegarde de l\'âme sur clé usb ... 15 %',
    'personne ne viendra. donc on y va.',
    'la façade tient encore. pour combien de temps ?',
    'intranet : 0 utilisateur connecté. 1 intrus.',
    'freestyle cac40 : diffusion autorisée par personne.'
  ];
  var ordre = PENSEES.map(function (_, i) { return i; }).sort(function () { return Math.random() - 0.5; });
  var iPensee = 0, penseeEnCours = false;
  function pensee() {
    if (!visible) { penseeEnCours = false; return; }
    penseeEnCours = true;
    var texte = PENSEES[ordre[iPensee++ % ordre.length]];
    var d = document.createElement('div');
    var alerte = texte.charAt(0) === '!';
    if (alerte) { d.className = 'r'; texte = texte.slice(2); }
    log.appendChild(d);
    while (log.childNodes.length > 15) log.removeChild(log.firstChild);
    var prefixe = alerte ? '[alerte] ' : '> ';
    if (reduit) { d.textContent = prefixe + texte; setTimeout(pensee, 1600); return; }
    var j = 0;
    (function frappe() {
      j += 2;
      d.textContent = prefixe + texte.slice(0, j);
      if (j < texte.length) setTimeout(frappe, 22);
      else setTimeout(pensee, 700 + Math.random() * 1400);
    })();
  }

  /* ---------- Téléscripteur ---------- */
  var cours = 7015.15;
  function format(v) {
    var s = v.toFixed(2).split('.');
    return s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ',' + s[1];
  }
  function bourse() {
    if (!visible) return;
    cours = Math.max(15, cours + (Math.random() - 0.62) * 22);
    var t = format(cours);
    Array.prototype.forEach.call(tab.querySelectorAll('[data-cours]'), function (el) { el.textContent = t; });
  }
  setInterval(bourse, 2200);

  /* ---------- Parasites ---------- */
  var victimes = Array.prototype.filter.call(tab.querySelectorAll('.obj'), function (el) { return !el.classList.contains('tampon-libre'); });
  var parasiteEnCours = false;
  function parasite() {
    if (!visible || reduit) { parasiteEnCours = false; return; }
    parasiteEnCours = true;
    var el = victimes[Math.floor(Math.random() * victimes.length)];
    el.classList.add('parasite');
    setTimeout(function () { el.classList.remove('parasite'); }, 90 + Math.random() * 120);
    setTimeout(parasite, 1400 + Math.random() * 2600);
  }

  /* ---------- Moniteurs ---------- */
  var videos = Array.prototype.slice.call(tab.querySelectorAll('video[data-src]'));
  function moniteurs(lecture) {
    videos.forEach(function (v) {
      if (lecture) {
        if (!v.getAttribute('src')) v.src = v.getAttribute('data-src');
        var p = v.play(); if (p && p.catch) p.catch(function () {});
      } else v.pause();
    });
    if (!lecture) couperStudio();
  }

  /* ---------- Moniteur du studio : un clic pour entendre la session ---------- */
  var studio = tab.querySelector('.moniteur-son');
  var studioVideo = studio && studio.querySelector('video');
  var studioEtat = studio && studio.querySelector('.moniteur-etat');
  var studioOuvert = false;
  function couperStudio() {
    if (!studioOuvert) return;
    studioOuvert = false;
    studioVideo.muted = true;
    studio.setAttribute('aria-pressed', 'false');
    studioEtat.textContent = 'écouter';
    if (window.DBV && DBV.son) DBV.son.reprendre();
  }
  if (studio) studio.addEventListener('click', function () {
    if (studioOuvert) { couperStudio(); return; }
    studioOuvert = true;
    if (!studioVideo.getAttribute('src')) studioVideo.src = studioVideo.getAttribute('data-src');
    if (window.DBV && DBV.son) DBV.son.suspendre();
    studioVideo.muted = false;
    studioVideo.currentTime = 0;
    var p = studioVideo.play(); if (p && p.catch) p.catch(function () {});
    studio.setAttribute('aria-pressed', 'true');
    studioEtat.textContent = 'son du studio';
  });

  /* ---------- Visibilité ---------- */
  function devenirVisible(oui) {
    if (oui === visible) return;
    visible = oui;
    moniteurs(oui);
    if (!oui) return;
    if (!vu) { vu = true; setTimeout(tendreFils, 150); }
    if (!rafId) rafId = requestAnimationFrame(boucle);
    if (!penseeEnCours) pensee();
    if (!parasiteEnCours) { parasiteEnCours = true; setTimeout(parasite, 1200); }
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (e) { devenirVisible(e[0].isIntersecting); }, { threshold: 0.04 }).observe(fen);
  } else devenirVisible(true);

  /* ---------- Démarrage ---------- */
  mesurer();
  dessinerFils();
  majLumiere();
  window.addEventListener('resize', function () { clearTimeout(mesurer._t); mesurer._t = setTimeout(mesurer, 100); });
  // la hauteur du mur vient de changer : on prévient le reste du site
  setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 0);
})();
