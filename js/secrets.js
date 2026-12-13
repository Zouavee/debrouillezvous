/* Références cachées. Si tu lis ce fichier, tu es déjà dedans.
   La liste complète est dans le README, rubrique « Références cachées ». */
(function () {
  'use strict';
  var DBV = window.DBV = window.DBV || {};
  var doc = document.documentElement;
  var reduit = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- La console du navigateur ---------- */
  var ART = [
    ' ██████╗ ██████╗ ██╗   ██╗',
    ' ██╔══██╗██╔══██╗██║   ██║',
    ' ██║  ██║██████╔╝██║   ██║',
    ' ██║  ██║██╔══██╗╚██╗ ██╔╝',
    ' ██████╔╝██████╔╝ ╚████╔╝ ',
    ' ╚═════╝ ╚═════╝   ╚═══╝  '
  ].join('\n');
  try {
    console.log('%c' + ART, 'color:#3dff6b;font:11px/1.15 monospace');
    console.log('%cBonjour, l\'ami.', 'color:#ebe8e1;font:15px monospace');
    console.log('%cSi tu lis ça, tu es déjà dedans. Tape b101() pour la suite.', 'color:#74767b;font:12px monospace');
  } catch (e) {}

  window.b101 = function () {
    var lignes = [
      ['connexion au relais de Mercure ...', '#74767b'],
      ['déchiffrement du dossier 015 ...', '#74767b'],
      ['clé trouvée : celle qui était écrite au-dessus', '#74767b'],
      ['accès accordé.', '#3dff6b'],
      ['archives classées : ' + location.origin + '/archives/', '#ebe8e1'],
      ['ne le dis à personne. sauf aux proches.', '#ff3a1d']
    ];
    lignes.forEach(function (l, i) {
      setTimeout(function () { console.log('%c' + l[0], 'color:' + l[1] + ';font:13px monospace'); }, 500 * i);
    });
    if (DBV.cosmos) DBV.cosmos.flash = 0.8;
    return 'transmission en cours ...';
  };
  window.fsociety = function () { return 'mauvaise série. ici, c\'est DBV.'; };

  /* ---------- Murmures : petites lignes de terminal en bas à gauche ---------- */
  var zone = null;
  function murmure(texte, couleur) {
    if (!zone) {
      zone = document.createElement('div');
      zone.className = 'murmures';
      zone.setAttribute('aria-live', 'polite');
      document.body.appendChild(zone);
    }
    var p = document.createElement('p');
    p.textContent = '> ' + texte;
    if (couleur) p.style.color = couleur;
    zone.appendChild(p);
    setTimeout(function () { p.classList.add('part'); }, 4300);
    setTimeout(function () { if (p.parentNode) p.parentNode.removeChild(p); }, 5000);
  }
  DBV.murmure = murmure;

  /* ---------- Le mode robot (code Konami) ---------- */
  function modeRobot() {
    if (doc.classList.contains('mode-robot')) return;
    doc.classList.add('mode-robot');
    var voile = document.createElement('div');
    voile.className = 'voile-robot';
    voile.setAttribute('role', 'status');
    ['accès root accordé', 'Bonjour, l\'ami.', 'Mr Robot à la réal'].forEach(function (t, i) {
      var p = document.createElement('p');
      p.textContent = t;
      if (i === 1) p.className = 'grand';
      voile.appendChild(p);
    });
    document.body.appendChild(voile);
    if (DBV.cosmos) DBV.cosmos.flash = 1;
    setTimeout(function () { voile.classList.add('part'); }, 3600);
    setTimeout(function () {
      if (voile.parentNode) voile.parentNode.removeChild(voile);
      doc.classList.remove('mode-robot');
    }, 4400);
  }

  /* ---------- Mots secrets, tapés n'importe où (hors champs, hors jeu, hors intro) ---------- */
  function secoue() {
    if (reduit) return;
    doc.classList.remove('secousse-site'); void doc.offsetWidth; doc.classList.add('secousse-site');
    setTimeout(function () { doc.classList.remove('secousse-site'); }, 600);
  }
  var MOTS = {
    b101: function () { if (DBV.cosmos) DBV.cosmos.flash = 1; murmure('B101 en ligne. il te voit.', '#3dff6b'); },
    cac40: function () { secoue(); murmure('CAC 40 : moins 100 %. personne n\'a rien vu.', '#ff3a1d'); },
    tours: function () { murmure('47,39 N, 0,68 E. on te voit aussi.'); },
    mercure: function () { murmure('un an là-bas : 88 jours. une journée : 176. fais le calcul.'); },
    article15: function () { murmure('débrouillez-vous.', '#3dff6b'); },
    robot: function () { murmure('Mr Robot à la réal. il est déjà dans le code.'); },
    fsociety: function () { murmure('mauvaise série. ici, c\'est DBV.', '#ff3a1d'); },
    archives: function () { murmure('elles n\'existent pas. /archives/ non plus.'); },
    '0415': function () { murmure('trop tard. les logs sont effacés.', '#ff3a1d'); },
    bobi: function () { murmure('bientôt on braque internet. connexion...', '#3dff6b'); setTimeout(function () { location.href = '/bobi/'; }, 1700); }
  };
  var KONAMI = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown', 'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a'];
  var tampon = '', iKonami = 0;
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || !e.key) return;
    var c = e.target;
    if (c && (c.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(c.tagName))) return;
    if (doc.classList.contains('jeu-ouvert') || !doc.classList.contains('accede')) return;
    var k = e.key.toLowerCase();
    iKonami = k === KONAMI[iKonami] ? iKonami + 1 : (k === KONAMI[0] ? 1 : 0);
    if (iKonami === KONAMI.length) { iKonami = 0; modeRobot(); return; }
    if (k.length !== 1) return;
    tampon = (tampon + k).slice(-12);
    for (var mot in MOTS) {
      if (tampon.slice(-mot.length) === mot) { tampon = ''; MOTS[mot](); break; }
    }
  });

  /* ---------- L'onglet qu'on quitte ---------- */
  var titre = document.title, retour = 0;
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { titre = document.title; document.title = 'signal perdu | DBV'; }
    else {
      document.title = 'reconnexion ...';
      clearTimeout(retour);
      retour = setTimeout(function () { document.title = titre; }, 1400);
    }
  });
})();
