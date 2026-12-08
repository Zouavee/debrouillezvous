/* Le site une fois l'accès accordé : son, chorégraphie du cosmos, parallaxe, HUD, lecteur, formulaire. */
(function () {
  'use strict';
  var DBV = window.DBV = window.DBV || {};
  var doc = document.documentElement;
  var mqReduit = window.matchMedia('(prefers-reduced-motion: reduce)');
  var mqLarge = window.matchMedia('(min-width: 821px)');
  var mqFin = window.matchMedia('(pointer: fine)');
  function $(s, c) { return (c || document).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }
  function borne(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lisse(a, b, x) { var t = borne((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function lireLocal(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function ecrireLocal(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  /* ---------- Son ---------- */
  var musique = $('#musique');
  var boutonSon = $('#son');
  var texteSon = $('.hud-son-texte');
  var VOLUME = 0.5;
  var fonduId = 0;
  var suspendu = 0;
  var joue = false;

  function majBouton() {
    boutonSon.setAttribute('aria-pressed', joue ? 'true' : 'false');
    texteSon.textContent = joue ? 'Freestyle CAC40' : 'son coupé';
    boutonSon.title = joue ? 'Couper la musique' : 'Lancer Mercure B101, Freestyle CAC40';
  }
  function fondu(vers, ms, fin) {
    var id = ++fonduId, de = musique.volume, t0 = performance.now();
    (function pas(t) {
      if (id !== fonduId) return;
      var e = borne((t - t0) / ms, 0, 1);
      musique.volume = borne(de + (vers - de) * e, 0, 1);
      if (e < 1) requestAnimationFrame(pas); else if (fin) fin();
    })(t0);
  }
  function jouer() {
    if (!musique) return;
    joue = true; majBouton();
    if (suspendu) return;
    var p;
    try { p = musique.play(); } catch (e) { p = null; }
    if (p && p.then) p.then(function () { fondu(VOLUME, 1800); }).catch(function () { joue = false; majBouton(); });
    else fondu(VOLUME, 1800);
  }
  function couper() {
    joue = false; majBouton();
    fondu(0, 500, function () { musique.pause(); });
  }
  boutonSon.addEventListener('click', function () {
    if (joue) { couper(); ecrireLocal('dbv-son', 'non'); }
    else { jouer(); ecrireLocal('dbv-son', 'oui'); }
  });
  DBV.son = {
    // source : 'radio' quand c'est la radio qui prend la main ; sinon la radio se tait aussi
    suspendre: function (source) {
      suspendu++; if (joue) fondu(0, 350, function () { musique.pause(); });
      if (source !== 'radio') document.dispatchEvent(new CustomEvent('dbv:silence', { detail: true }));
    },
    reprendre: function (source) {
      suspendu = Math.max(0, suspendu - 1);
      if (!suspendu && joue) { var p = musique.play(); if (p && p.catch) p.catch(function () {}); fondu(VOLUME, 1200); }
      if (source !== 'radio') document.dispatchEvent(new CustomEvent('dbv:silence', { detail: false }));
    }
  };
  document.addEventListener('visibilitychange', function () {
    if (!joue) return;
    if (document.hidden) musique.pause();
    else if (!suspendu) { var p = musique.play(); if (p && p.catch) p.catch(function () {}); }
  });

  /* ---------- Chorégraphie du cosmos ---------- */
  var sectionsCosmos = $$('[data-cosmos]');
  function planete(px, py, pr, angle, k, sz) {
    var a = angle * Math.PI / 180;
    return { px: px, py: py, pr: pr, sx: px + Math.cos(a) * pr * k, sy: py + Math.sin(a) * pr * k, sz: sz };
  }
  function etats() {
    var a = window.innerWidth / window.innerHeight;
    if (a < 0.9) {
      return {
        signal: planete(0.28, -0.86, 0.8, 58, 1.12, -1.3),
        article: planete(-a * 0.95, 0.62, 0.42, -8, 4, 0.18),
        mercure: planete(0.05, 0.4, 0.55, 0, 0, -1),
        pieces: planete(0, -1.5, 0.9, 92, 1.5, -0.25),
        cerveau: planete(a * 0.9, 1.1, 0.2, 200, 10, 0.2),
        transmissions: planete(a * 0.8, 0.8, 0.13, 150, 16, 0.3),
        radio: planete(-a * 0.7, -1.2, 0.7, 40, 1.15, -0.9),
        simulation: planete(-a * 0.2, -1.32, 0.75, 70, 1.25, -0.6),
        contact: planete(a * 1.3, -1.4, 0.6, 45, 1.05, -0.8)
      };
    }
    return {
      signal: planete(a * 0.46, -0.8, 1.12, 52, 1.12, -1.5),
      article: planete(-a * 0.8, 0.2, 0.62, -10, 3.6, 0.15),
      mercure: planete(a * 0.32, 0.02, 0.78, 0, 0, -1),
      pieces: planete(a * 0.1, -1.6, 1.05, 95, 1.6, -0.25),
      cerveau: planete(a * 0.95, 1.15, 0.2, 200, 10, 0.2),
      transmissions: planete(a * 0.82, 0.64, 0.16, 150, 14, 0.3),
      radio: planete(-a * 0.75, -1.25, 0.85, 35, 1.15, -0.9),
      simulation: planete(-a * 0.62, -1.25, 0.95, 60, 1.22, -0.9),
      contact: planete(a * 1.3, -1.3, 0.7, 45, 1.05, -0.8)
    };
  }
  var ETATS = etats();
  var ancres = [];
  function mesurerAncres() {
    ancres = sectionsCosmos.map(function (s) { return { y: haut(s), nom: s.getAttribute('data-cosmos') }; });
    if (ancres.length) ancres[0].y = 0;
  }
  function haut(el) { var y = 0; while (el) { y += el.offsetTop; el = el.offsetParent; } return y; }
  function choregraphie(y) {
    if (!DBV.cosmos || !ancres.length) return;
    var pos = y + window.innerHeight * 0.4, i = 0;
    while (i < ancres.length - 1 && ancres[i + 1].y <= pos) i++;
    var A = ETATS[ancres[i].nom], B = A, t = 0;
    if (i < ancres.length - 1) {
      B = ETATS[ancres[i + 1].nom];
      t = lisse(0.4, 1, (pos - ancres[i].y) / Math.max(1, ancres[i + 1].y - ancres[i].y));
    }
    var c = DBV.cosmos.cible;
    for (var k in A) c[k] = A[k] + (B[k] - A[k]) * t;
  }

  /* ---------- Parallaxe ---------- */
  var mobiles = $$('[data-vitesse]').map(function (el) { return { el: el, v: parseFloat(el.getAttribute('data-vitesse')) || 0, y: 0 }; });
  function mesurerMobiles() { mobiles.forEach(function (m) { m.el.style.transform = ''; m.y = haut(m.el) + m.el.offsetHeight / 2; }); }
  function parallaxe(y) {
    if (mqReduit.matches) return;
    var centre = y + window.innerHeight / 2;
    mobiles.forEach(function (m) {
      var d = m.y - centre;
      if (Math.abs(d) > window.innerHeight * 2) return;
      m.el.style.transform = 'translate3d(0,' + (d * m.v).toFixed(1) + 'px,0)';
    });
  }

  /* ---------- Pièces à conviction (défilement horizontal) ---------- */
  var secPieces = $('#pieces'), piste = $('#piste'), compteur = $('#pieceCourante');
  var pieces = $$('.piece', piste);
  var course = 0;
  function mesurerPieces() {
    if (!secPieces) return;
    if (mqLarge.matches) {
      piste.style.transform = '';
      var marge = parseFloat(getComputedStyle(doc).getPropertyValue('--marge')) || 40;
      course = Math.max(0, piste.scrollWidth - window.innerWidth + marge * 2);
      secPieces.style.height = (course + window.innerHeight) + 'px';
    } else {
      course = 0;
      secPieces.style.height = '';
      piste.style.transform = '';
    }
  }
  function pistePieces(y) {
    if (!course) return;
    var p = borne((y - secPieces.offsetTop) / course, 0, 1);
    piste.style.transform = 'translate3d(' + (-p * course).toFixed(1) + 'px,0,0)';
    var n = Math.min(pieces.length, Math.round(p * (pieces.length - 1)) + 1);
    compteur.textContent = (n < 10 ? '0' : '') + n;
  }
  if (piste) piste.addEventListener('scroll', function () {
    if (course) return;
    var n = Math.round(piste.scrollLeft / Math.max(1, piste.scrollWidth - piste.clientWidth) * (pieces.length - 1)) + 1;
    compteur.textContent = '0' + n;
  }, { passive: true });

  /* ---------- HUD ---------- */
  var horloge = $('#horloge'), folio = $('#folio'), jauge = $('#jauge'), distance = $('#distance');
  var liensNav = $$('.hud-nav a');
  var FOLIOS = { signal: '015.0', 'article-15': '015.1', mercure: '015.2', pieces: '015.2', cerveau: '015.3', transmissions: '015.4', radio: '015.5', simulation: '015.6', contact: '015.7' };
  var NAV = { 'article-15': '#article-15', mercure: '#mercure', pieces: '#mercure', cerveau: '#cerveau', transmissions: '#transmissions', radio: '#radio', simulation: '#simulation', contact: '#contact' };
  function deux(n) { return (n < 10 ? '0' : '') + n; }
  function tic() {
    var d = new Date();
    horloge.textContent = deux(d.getUTCHours()) + ':' + deux(d.getUTCMinutes()) + ':' + deux(d.getUTCSeconds()) + ' utc';
  }
  function milliers(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
  function hud(y) {
    var max = Math.max(1, doc.scrollHeight - window.innerHeight);
    var p = borne(y / max, 0, 1);
    jauge.style.transform = 'scaleY(' + p.toFixed(4) + ')';
    distance.textContent = milliers(91700000 * Math.pow(1 - p, 3) + 2400) + ' km';
  }
  var sectionsVues = $$('main > section');
  var courante = null;
  function sectionCourante(y) {
    var milieu = y + window.innerHeight * 0.45, id = 'signal';
    for (var i = 0; i < sectionsVues.length; i++) if (haut(sectionsVues[i]) <= milieu) id = sectionsVues[i].id;
    if (id === courante) return;
    courante = id;
    folio.textContent = FOLIOS[id] || '015.0';
    liensNav.forEach(function (a) { if (a.getAttribute('href') === NAV[id]) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  }

  // menu mobile
  var boutonMenu = $('#menu');
  function menu(ouvert) {
    doc.classList.toggle('menu-ouvert', ouvert);
    boutonMenu.setAttribute('aria-expanded', ouvert ? 'true' : 'false');
    boutonMenu.textContent = ouvert ? 'fermer' : 'menu';
  }
  boutonMenu.addEventListener('click', function () { menu(!doc.classList.contains('menu-ouvert')); });

  // ancres internes
  function allerA(hash, douceur) {
    var cible = hash && hash.length > 1 ? document.getElementById(hash.slice(1)) : null;
    if (!cible) return false;
    var y = cible.id === 'signal' ? 0 : haut(cible) - (cible.id === 'mercure' ? 0 : 10);
    window.scrollTo({ top: y, behavior: douceur && !mqReduit.matches ? 'smooth' : 'auto' });
    if (DBV.cosmos) DBV.cosmos.flash = Math.max(DBV.cosmos.flash, 0.3);
    return true;
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    var h = a.getAttribute('href');
    if (allerA(h, true)) {
      e.preventDefault();
      menu(false);
      if (history.replaceState) history.replaceState(null, '', h === '#signal' ? location.pathname : h);
    }
  });

  /* ---------- Apparitions et déchiffrement ---------- */
  var REVELES = ['.signal-bas', '.signal-donnees', '.article-entete', '.alineas li', '.article-note', '.dossier', '.trans-entete', '.journal li', '.lien-fort', '.sim-texte', '.console'];
  var GLYPHES = '█▓▒░#%&@$*+=<>/\\01ABCDEFXZ';
  function preparerDechiffre(p) {
    var texte = p.textContent;
    p.textContent = '';
    var lu = document.createElement('span'); lu.className = 'cache'; lu.textContent = texte;
    var vu = document.createElement('span'); vu.className = 'dechiffre-vis'; vu.setAttribute('aria-hidden', 'true'); vu.textContent = texte.replace(/\S/g, '░');
    p.appendChild(lu); p.appendChild(vu);
    p._dechiffre = { texte: texte, vu: vu };
  }
  function dechiffrer(p) {
    var o = p._dechiffre;
    if (!o || o.fait) return;
    o.fait = true;
    if (mqReduit.matches) { o.vu.textContent = o.texte; return; }
    var n = o.texte.length, seuils = [], t0 = performance.now(), duree = 900 + n * 9;
    for (var i = 0; i < n; i++) seuils.push(i / n * 0.75 + Math.random() * 0.25);
    (function pas(t) {
      var e = (t - t0) / duree, s = '';
      for (var j = 0; j < n; j++) {
        var c = o.texte.charAt(j);
        s += (e >= seuils[j] || c === ' ') ? c : GLYPHES.charAt(Math.floor(Math.random() * GLYPHES.length));
      }
      o.vu.textContent = s;
      if (e < 1) requestAnimationFrame(pas); else o.vu.textContent = o.texte;
    })(t0);
  }

  /* ---------- Lecteur vidéo ---------- */
  var lecteur = $('#lecteur'), lecteurEcran = $('#lecteurEcran'), lecteurTitre = $('#lecteurTitre'), lecteurFermer = $('#lecteurFermer');
  var focusAvant = null;
  function ouvrirLecteur(id, titre) {
    lecteurTitre.textContent = 'lecture : ' + titre;
    lecteurEcran.textContent = '';
    var f = document.createElement('iframe');
    f.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(id) + '?autoplay=1&rel=0&playsinline=1';
    f.title = titre;
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.setAttribute('allowfullscreen', '');
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    lecteurEcran.appendChild(f);
    focusAvant = document.activeElement;
    lecteur.hidden = false;
    doc.classList.add('modal');
    lecteurFermer.focus();
    DBV.son.suspendre();
  }
  function fermerLecteur() {
    if (lecteur.hidden) return;
    lecteur.hidden = true;
    doc.classList.remove('modal');
    lecteurEcran.textContent = '';
    DBV.son.reprendre();
    if (focusAvant && focusAvant.focus) focusAvant.focus();
  }
  $$('[data-video]').forEach(function (b) {
    b.addEventListener('click', function () { ouvrirLecteur(b.getAttribute('data-video'), b.getAttribute('data-titre') || 'transmission'); });
  });
  lecteurFermer.addEventListener('click', fermerLecteur);
  lecteur.addEventListener('click', function (e) { if (e.target === lecteur) fermerLecteur(); });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (!lecteur.hidden) fermerLecteur();
    else if (doc.classList.contains('menu-ouvert')) menu(false);
  });

  /* ---------- Caviardage ---------- */
  $$('.caviar').forEach(function (c) {
    var masque = c.textContent;
    function lever(oui) { c.classList.toggle('leve', oui); c.textContent = oui ? c.getAttribute('data-vrai') : masque; }
    c.addEventListener('mouseenter', function () { lever(true); });
    c.addEventListener('mouseleave', function () { lever(false); });
    c.addEventListener('focus', function () { lever(true); });
    c.addEventListener('blur', function () { lever(false); });
    c.addEventListener('click', function () { lever(!c.classList.contains('leve')); });
  });

  /* ---------- Viseur et aperçus ---------- */
  var viseur = $('#viseur'), viseurXY = $('#viseurXY'), apercu = $('#transApercu');
  var apercuSrc = '';
  window.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse') return;
    var x = e.clientX, y = e.clientY;
    viseur.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
    viseurXY.textContent = 'x ' + ('000' + Math.round(x)).slice(-4) + ' y ' + ('000' + Math.round(y + window.scrollY)).slice(-4);
    var t = e.target;
    var interactif = t.closest && t.closest('a, button, .caviar, label');
    var saisie = t.closest && t.closest('input, textarea, iframe');
    viseur.classList.toggle('actif', !!interactif && !saisie);
    viseur.classList.toggle('texte', !!saisie);
    var trans = t.closest && t.closest('.trans');
    if (trans && mqLarge.matches) {
      var src = trans.getAttribute('data-apercu');
      if (src !== apercuSrc) { apercuSrc = src; apercu.src = src; }
      apercu.classList.add('visible');
      apercu.style.transform = 'translate3d(' + (x + 28) + 'px,' + (y - 90) + 'px,0) rotate(-2deg)';
    } else if (apercu.classList.contains('visible')) {
      apercu.classList.remove('visible');
    }
  }, { passive: true });
  document.addEventListener('mouseleave', function () { viseur.style.transform = 'translate3d(-100px,-100px,0)'; });

  /* ---------- Formulaire ---------- */
  var form = $('#formContact'), retourForm = $('#retourContact');
  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (form.reportValidity && !form.reportValidity()) return;
    var bouton = $('button[type="submit"]', form);
    bouton.disabled = true;
    retourForm.className = 'console-retour';
    retourForm.textContent = 'transmission en cours ...';
    fetch('/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(new FormData(form)).toString()
    }).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      form.reset();
      retourForm.className = 'console-retour ok';
      retourForm.textContent = 'Transmission reçue. Si le signal est bon, on vous répond.';
    }).catch(function () {
      retourForm.className = 'console-retour erreur';
      retourForm.textContent = 'Le signal n\'est pas passé. Réessayez, ou écrivez-nous sur Instagram : @debrouillezvous.';
    }).then(function () { bouton.disabled = false; });
  });

  /* ---------- Jeu ---------- */
  var record = $('#record');
  function majRecord() { record.textContent = lireLocal('dbv-record') || '0'; }
  majRecord();
  document.addEventListener('dbv:record', majRecord);
  $('#lancerJeu').addEventListener('click', function () { if (DBV.jeu) DBV.jeu.ouvrir(); });

  /* ---------- Boucle ---------- */
  var dernierY = -1, demande = false;
  function cadre() {
    demande = false;
    var y = window.scrollY;
    if (y === dernierY) return;
    dernierY = y;
    choregraphie(y);
    parallaxe(y);
    pistePieces(y);
    hud(y);
    sectionCourante(y);
  }
  function surDefilement() { if (!demande) { demande = true; requestAnimationFrame(cadre); } }
  function mesurer() {
    ETATS = etats();
    mesurerPieces();
    mesurerAncres();
    mesurerMobiles();
    dernierY = -1;
    cadre();
  }
  window.addEventListener('scroll', surDefilement, { passive: true });
  window.addEventListener('resize', function () { clearTimeout(mesurer._t); mesurer._t = setTimeout(mesurer, 120); });

  /* ---------- Démarrage ---------- */
  var demarre = false;
  function demarrer(detail) {
    if (demarre) return;
    demarre = true;
    var d = new Date();
    $('#signalDate').textContent = deux(d.getDate()) + '.' + deux(d.getMonth() + 1) + '.' + d.getFullYear();
    tic(); setInterval(tic, 1000);
    majBouton();
    if (detail && detail.son && lireLocal('dbv-son') !== 'non') jouer();

    REVELES.forEach(function (s) { $$(s).forEach(function (el) { el.setAttribute('data-revele', ''); }); });
    var dechiffres = $$('[data-dechiffre]');
    dechiffres.forEach(preparerDechiffre);
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entrees) {
        entrees.forEach(function (en) {
          if (!en.isIntersecting) return;
          en.target.classList.add('vu');
          $$('[data-dechiffre]', en.target).forEach(function (p) { setTimeout(function () { dechiffrer(p); }, 200); });
          io.unobserve(en.target);
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -4% 0px' });
      $$('[data-revele]').forEach(function (el) { io.observe(el); });
    } else {
      $$('[data-revele]').forEach(function (el) { el.classList.add('vu'); });
      dechiffres.forEach(dechiffrer);
    }

    mesurer();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(mesurer);
    window.addEventListener('load', mesurer);
    if (location.hash) setTimeout(function () { allerA(location.hash, false); }, 60);
  }
  document.addEventListener('dbv:acces', function (e) { demarrer(e.detail); });
  if (DBV.accede) demarrer(DBV.accede);
  if (!doc.classList.contains('js')) demarrer(null);
})();
