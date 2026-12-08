/* DBV Radio : un seul canal affiché, jour et nuit, à la manière d'une radio en direct.
   Canal 1 (le seul à l'écran) : les émissions de la grille (heure de Paris) quand il y en a,
   et sinon les morceaux en boucle, entrecoupés de jingles.
   Canal 2 : la boucle seule, toujours dans le code, sans bouton tant qu'il n'y a pas d'émissions.
   Personne ne « lance » un son : la position est calculée à partir de l'heure, donc tout
   le monde entend la même chose au même moment, sans serveur de diffusion.
   Les données viennent de radio/programme.json (fabriqué par outils/radio.py), plus les sons
   que Mercure envoie depuis le studio (/studio, servis par /api/radio/sons). */
(function () {
  'use strict';
  var DBV = window.DBV = window.DBV || {};
  var EPOQUE = Date.UTC(2026, 0, 5) / 1000; // un lundi, point zéro de la boucle
  var CANAUX = { 1: 'canal 1', 2: 'canal 2' };
  var prog = null, boucle = [], totalBoucle = 0;
  var audio = new Audio();
  audio.preload = 'none';
  var mode = null;            // null, 1, 2 ou 'archive'
  var courant = null;         // ce qui passe dans le lecteur
  var archive = null;
  var silences = 0;           // un autre son demande le silence (jeu, vidéo, studio)
  var demandeTemps = null;

  function $(s, c) { return (c || document).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }
  function deux(n) { return (n < 10 ? '0' : '') + n; }
  function duree(s) {
    s = Math.max(0, Math.floor(s));
    var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
    return h ? h + ':' + deux(m) + ':' + deux(x) : m + ':' + deux(x);
  }
  function hm(min) { return deux(Math.floor(min / 60) % 24) + ':' + deux(min % 60); }

  /* ---------- La boucle du canal 2 : morceaux mélangés, un jingle tous les trois ---------- */
  function hasard(graine) {
    return function () {
      graine |= 0; graine = graine + 0x6D2B79F5 | 0;
      var t = Math.imul(graine ^ graine >>> 15, 1 | graine);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function construireBoucle(d) {
    var seq = [], n = Math.min(3, d.morceaux.length), compte = 0, ji = 0;
    var tours = Math.max(1, d.jingles.length);
    for (var r = 0; r < tours; r++) {
      var alea = hasard(15 + r), liste = d.morceaux.slice();
      for (var i = liste.length - 1; i > 0; i--) { var k = Math.floor(alea() * (i + 1)); var tmp = liste[i]; liste[i] = liste[k]; liste[k] = tmp; }
      liste.forEach(function (m) {
        seq.push({ type: 'morceau', ref: m, duree: m.duree });
        compte++;
        if (d.jingles.length && compte % n === 0) { var j = d.jingles[ji++ % d.jingles.length]; seq.push({ type: 'jingle', ref: j, duree: j.duree }); }
      });
    }
    return seq;
  }
  function dansBoucle(secondes, canal) {
    var t = ((secondes % totalBoucle) + totalBoucle) % totalBoucle;
    var cycle = Math.floor(secondes / totalBoucle);
    for (var i = 0; i < boucle.length; i++) {
      if (t < boucle[i].duree) return elementBoucle(boucle[i], t, 'b' + canal + ':' + cycle + ':' + i);
      t -= boucle[i].duree;
    }
    return elementBoucle(boucle[0], 0, 'b' + canal + ':' + cycle + ':0');
  }
  function elementBoucle(el, offset, cle) {
    if (el.type === 'jingle') {
      return { cle: cle, fichier: el.ref.fichier, offset: offset, duree: el.duree, titre: 'DBV Radio', sous: 'transmission interceptée', image: '', type: 'jingle' };
    }
    var m = el.ref, credits = [m.artiste];
    if (m.beat) credits.push('beat ' + m.beat);
    if (m.annee) credits.push(m.annee);
    return { cle: cle, fichier: m.fichier, offset: offset, duree: el.duree, titre: m.titre, sous: credits.join(', '), description: m.description || '', image: m.pochette, type: 'morceau' };
  }

  /* ---------- Heure de Paris et grille du canal 1 ---------- */
  var formatParis = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  var JOURS = { lun: 1, mar: 2, mer: 3, jeu: 4, ven: 5, sam: 6, dim: 7 };
  var NOMS_JOURS = ['', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
  function paris(ms) {
    var o = {};
    formatParis.formatToParts(new Date(ms)).forEach(function (p) { o[p.type] = p.value; });
    return { jour: JOURS[o.weekday.replace('.', '').slice(0, 3)] || 1, sec: (+o.hour) * 3600 + (+o.minute) * 60 + (+o.second) };
  }
  function emission(id) { for (var i = 0; i < prog.emissions.length; i++) if (prog.emissions[i].id === id) return prog.emissions[i]; return null; }
  function surJour(c, jour) { return c.jour === 0 || c.jour === jour; }
  // créneau en cours, y compris ceux qui passent minuit ; renvoie aussi les secondes écoulées
  function creneauEnCours(p) {
    for (var i = 0; i < prog.grille.length; i++) {
      var c = prog.grille[i], d = c.debut * 60, f = c.fin * 60;
      if (f > d) { if (surJour(c, p.jour) && p.sec >= d && p.sec < f) return { c: c, depuis: p.sec - d }; }
      else {
        var veille = p.jour === 1 ? 7 : p.jour - 1;
        if (surJour(c, p.jour) && p.sec >= d) return { c: c, depuis: p.sec - d };
        if (surJour(c, veille) && p.sec < f) return { c: c, depuis: p.sec + 86400 - d };
      }
    }
    return null;
  }
  function etat(canal, ms) {
    var s = ms / 1000 - EPOQUE;
    if (canal === 2) return dansBoucle(s, 2);
    var cr = creneauEnCours(paris(ms));
    if (cr) {
      var e = emission(cr.c.emission);
      if (e && cr.depuis < e.duree) {
        var qui = [e.animateur ? 'avec ' + e.animateur : '', e.invites ? 'invité : ' + e.invites : ''].filter(Boolean).join(', ');
        return { cle: 'e:' + e.id + ':' + cr.c.jour + ':' + cr.c.debut, fichier: e.fichier, offset: cr.depuis, duree: e.duree, titre: e.nom, sous: qui || 'émission', image: e.image, type: 'emission', emission: e };
      }
    }
    return dansBoucle(s + totalBoucle / 2, 1);
  }
  // les prochains créneaux sur sept jours, dans l'ordre
  function aVenir(ms, combien) {
    var p = paris(ms), liste = [];
    for (var dj = 0; dj < 8; dj++) {
      var jour = ((p.jour - 1 + dj) % 7) + 1;
      prog.grille.forEach(function (c) {
        if (!surJour(c, jour)) return;
        var debutAbs = dj * 1440 + c.debut, maintenant = p.sec / 60;
        var finAbs = dj * 1440 + (c.fin > c.debut ? c.fin : c.fin + 1440);
        if (finAbs <= maintenant) return;
        liste.push({ c: c, dj: dj, jour: jour, debutAbs: debutAbs, enCours: debutAbs <= maintenant });
      });
    }
    liste.sort(function (a, b) { return a.debutAbs - b.debutAbs; });
    return liste.slice(0, combien);
  }

  /* ---------- Lecteur ---------- */
  function charger(el) {
    courant = el;
    var t0 = performance.now(), cible = el.offset;
    audio.src = el.fichier;
    audio.addEventListener('loadedmetadata', function placer() {
      audio.removeEventListener('loadedmetadata', placer);
      var ou = cible + (performance.now() - t0) / 1000;
      try { if (ou > 0.5 && isFinite(audio.duration)) audio.currentTime = Math.min(ou, audio.duration - 0.3); } catch (e) {}
    });
    var p = audio.play();
    if (p && p.catch) p.catch(function () { arreter(); });
    majSession();
  }
  function synchroniser(forcer) {
    if ((mode !== 1 && mode !== 2) || silences) return;
    var el = etat(mode, Date.now());
    if (forcer || !courant || courant.cle !== el.cle) { charger(el); return; }
    // recalage si le lecteur a pris du retard (réseau, onglet en veille)
    if (!audio.paused && audio.readyState > 1 && Math.abs(audio.currentTime - el.offset) > 5) {
      try { audio.currentTime = el.offset; } catch (e) {}
    }
  }
  function jouer(canal) {
    if (mode === canal && !audio.paused) { arreter(); return; }
    var avant = mode;
    mode = canal; archive = null;
    if (!avant && DBV.son) DBV.son.suspendre('radio');
    courant = null;
    synchroniser(true);
    majTout();
  }
  function jouerArchive(e) {
    if (mode === 'archive' && archive === e && !audio.paused) { arreter(); return; }
    var avant = mode;
    mode = 'archive'; archive = e;
    if (!avant && DBV.son) DBV.son.suspendre('radio');
    charger({ cle: 'a:' + e.id, fichier: e.fichier, offset: 0, duree: e.duree, titre: e.nom, sous: e.animateur ? 'avec ' + e.animateur : 'archive', image: e.image, type: 'archive' });
    majTout();
  }
  function arreter() {
    if (!mode) return;
    audio.pause();
    mode = null; archive = null; courant = null;
    if (DBV.son) DBV.son.reprendre('radio');
    majTout();
  }
  audio.addEventListener('ended', function () {
    if (mode === 'archive') arreter(); else synchroniser(true);
  });
  // un autre son prend la place : jeu, lecteur vidéo, moniteur du studio
  document.addEventListener('dbv:silence', function (e) {
    if (e.detail) { silences++; if (mode) audio.pause(); }
    else {
      silences = Math.max(0, silences - 1);
      if (!silences && mode) { if (mode === 'archive') { var p = audio.play(); if (p && p.catch) p.catch(function () {}); } else synchroniser(true); }
    }
  });

  // écran verrouillé de l'iPhone et touches multimédia
  function majSession() {
    if (!('mediaSession' in navigator) || !courant) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: courant.titre, artist: (mode === 'archive' ? 'DBV Radio, archive' : 'DBV Radio') + (courant.sous ? ' : ' + courant.sous : ''),
        album: 'Débrouillez-vous, article 15',
        artwork: [{ src: courant.image || 'assets/icones/dbv-512.png', sizes: '512x512' }]
      });
      navigator.mediaSession.setActionHandler('pause', arreter);
      navigator.mediaSession.setActionHandler('stop', arreter);
      navigator.mediaSession.setActionHandler('play', function () { if (courant) { var p = audio.play(); if (p && p.catch) p.catch(function () {}); } });
    } catch (e) {}
  }

  /* ---------- Affichage ---------- */
  function majCanal(canal, el, enCours) {
    $$('[data-titre="' + canal + '"]').forEach(function (n) { if (n.textContent !== el.titre) n.textContent = el.titre; });
    $$('[data-sous="' + canal + '"]').forEach(function (n) { if (n.textContent !== el.sous) n.textContent = el.sous; });
    $$('[data-desc="' + canal + '"]').forEach(function (n) { var d = el.description || ''; if (n.textContent !== d) n.textContent = d; });
    $$('[data-image="' + canal + '"]').forEach(function (img) {
      var src = el.image || '';
      if (img.getAttribute('data-src') !== src) {
        img.setAttribute('data-src', src);
        if (src) { img.src = src; img.hidden = false; } else { img.removeAttribute('src'); img.hidden = true; }
      }
    });
    var ecoule = enCours && !audio.paused && courant ? audio.currentTime : el.offset;
    var part = Math.min(1, ecoule / Math.max(1, el.duree));
    $$('[data-progres="' + canal + '"]').forEach(function (n) { n.style.transform = 'scaleX(' + part.toFixed(4) + ')'; });
    $$('[data-ecoule="' + canal + '"]').forEach(function (n) { n.textContent = duree(ecoule); });
    $$('[data-reste="' + canal + '"]').forEach(function (n) { n.textContent = '-' + duree(el.duree - ecoule); });
    $$('[data-type="' + canal + '"]').forEach(function (n) { n.textContent = el.type === 'emission' ? 'émission' : el.type === 'jingle' ? 'jingle' : 'morceau'; });
  }
  function majBoutons() {
    $$('[data-canal]').forEach(function (b) {
      var c = b.getAttribute('data-canal');
      var actif = String(mode) === c && !audio.paused;
      b.setAttribute('aria-pressed', actif ? 'true' : 'false');
      var lib = b.querySelector('.bouton-texte');
      if (lib) lib.textContent = actif ? 'arrêter' : 'écouter';
    });
    $$('[data-archive]').forEach(function (b) {
      var actif = mode === 'archive' && archive && archive.id === b.getAttribute('data-archive') && !audio.paused;
      b.setAttribute('aria-pressed', actif ? 'true' : 'false');
    });
    document.documentElement.classList.toggle('radio-active', !!mode && !audio.paused);
    var barre = $('#radioBarre');
    if (barre) barre.classList.toggle('archive', mode === 'archive');
    var archTitre = $('#radioArchiveTitre');
    if (archTitre) archTitre.textContent = mode === 'archive' && archive ? archive.nom : '';
  }
  function majGrille() {
    var ol = $('#radioGrille');
    if (!ol) return;
    var maintenant = Date.now(), liste = aVenir(maintenant, 8);
    var bloc = ol.closest ? ol.closest('.radio-bloc') : null;
    if (bloc) bloc.hidden = !liste.length;
    ol.textContent = '';
    if (!liste.length) {
      var li = document.createElement('li');
      li.className = 'grille-vide';
      li.innerHTML = '<span class="grille-heure">jour et nuit</span><span class="grille-nom">DBV en continu</span><span class="grille-qui">les morceaux et les jingles, en attendant les émissions</span>';
      ol.appendChild(li);
      return;
    }
    liste.forEach(function (x) {
      var e = emission(x.c.emission), li = document.createElement('li');
      if (x.enCours) li.className = 'en-cours';
      var quand = x.dj === 0 ? 'aujourd\'hui' : x.dj === 1 ? 'demain' : NOMS_JOURS[x.jour];
      var h = document.createElement('span'); h.className = 'grille-heure'; h.textContent = quand + ', ' + hm(x.c.debut) + ' à ' + hm(x.c.fin);
      var n = document.createElement('span'); n.className = 'grille-nom'; n.textContent = e ? e.nom : '';
      var q = document.createElement('span'); q.className = 'grille-qui'; q.textContent = x.enCours ? 'en direct sur le canal 1' : (e && e.animateur ? 'avec ' + e.animateur : '');
      li.appendChild(h); li.appendChild(n); li.appendChild(q);
      ol.appendChild(li);
    });
  }
  function majListes() {
    var sons = $('#radioSons');
    if (sons) {
      sons.textContent = '';
      prog.morceaux.forEach(function (m) {
        var li = document.createElement('li');
        var t = document.createElement('span'); t.className = 'son-titre'; t.textContent = m.titre;
        var a = document.createElement('span'); a.className = 'son-artiste'; a.textContent = m.artiste + (m.beat ? ', beat ' + m.beat : '');
        var dd = document.createElement('span'); dd.className = 'son-duree'; dd.textContent = duree(m.duree);
        li.appendChild(t); li.appendChild(a); li.appendChild(dd);
        if (m.description) { var ds = document.createElement('span'); ds.className = 'son-desc'; ds.textContent = m.description; li.appendChild(ds); }
        sons.appendChild(li);
      });
    }
    var bloc = $('#radioArchivesBloc'), ul = $('#radioArchives');
    if (bloc && ul) {
      bloc.hidden = !prog.emissions.length;
      ul.textContent = '';
      prog.emissions.slice().reverse().forEach(function (e) {
        var li = document.createElement('li'), b = document.createElement('button');
        b.type = 'button'; b.className = 'archive'; b.setAttribute('data-archive', e.id); b.setAttribute('aria-pressed', 'false');
        var vis = document.createElement('span'); vis.className = 'archive-visuel';
        if (e.image) { var img = document.createElement('img'); img.src = e.image; img.alt = ''; img.loading = 'lazy'; vis.appendChild(img); }
        var date = document.createElement('span'); date.className = 'archive-date'; date.textContent = (e.date || '') + '  /  ' + duree(e.duree);
        var nom = document.createElement('span'); nom.className = 'archive-nom'; nom.textContent = e.nom;
        var qui = document.createElement('span'); qui.className = 'archive-qui'; qui.textContent = [e.animateur, e.invites].filter(Boolean).join(', ');
        var tags = document.createElement('span'); tags.className = 'archive-tags'; tags.textContent = e.etiquettes.join('  /  ');
        b.appendChild(vis); b.appendChild(date); b.appendChild(nom); b.appendChild(qui); b.appendChild(tags);
        b.addEventListener('click', function () { jouerArchive(e); });
        li.appendChild(b);
        if (e.tracklist.length) {
          var det = document.createElement('details'), sm = document.createElement('summary'), ol = document.createElement('ol');
          sm.textContent = 'tracklist (' + e.tracklist.length + ')';
          e.tracklist.forEach(function (x) { var l = document.createElement('li'); l.textContent = x; ol.appendChild(l); });
          det.appendChild(sm); det.appendChild(ol); li.appendChild(det);
        }
        ul.appendChild(li);
      });
    }
  }
  function majHeure() {
    var n = $('#radioHeure');
    if (!n) return;
    n.textContent = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
  }
  function majTout() {
    if (!prog) return;
    var ms = Date.now();
    [1, 2].forEach(function (c) { majCanal(c, etat(c, ms), mode === c); });
    if (mode === 'archive' && courant) majCanal('archive', courant, true);
    majBoutons();
  }
  function tic() {
    if (!prog) return;
    synchroniser(false);
    majTout();
    majHeure();
    var minute = Math.floor(Date.now() / 60000);
    if (minute !== tic.minute) { tic.minute = minute; majGrille(); }
  }

  /* ---------- Démarrage ---------- */
  function brancher() {
    $$('[data-canal]').forEach(function (b) { b.addEventListener('click', function () { jouer(+b.getAttribute('data-canal')); }); });
    var stop = $('#radioArchiveStop');
    if (stop) stop.addEventListener('click', arreter);
    audio.addEventListener('play', majBoutons);
    audio.addEventListener('pause', majBoutons);
  }
  function demarrer(d) {
    if (!d || !Array.isArray(d.morceaux) || !d.morceaux.length) return;
    ['emissions', 'jingles', 'grille'].forEach(function (k) { if (!Array.isArray(d[k])) d[k] = []; });
    prog = d;
    boucle = construireBoucle(d);
    totalBoucle = boucle.reduce(function (a, x) { return a + x.duree; }, 0);
    if (!totalBoucle) return;
    document.documentElement.classList.add('radio-prete');
    majListes();
    tic.minute = null;
    majGrille();
    tic();
    if (demarrer.fait) return;
    demarrer.fait = true;
    brancher();
    setInterval(tic, 1000);
    // la barre de progression du canal écouté avance en douceur
    (function fluide() {
      demandeTemps = requestAnimationFrame(fluide);
      if (mode && !audio.paused && courant) majCanal(mode === 'archive' ? 'archive' : mode, courant.type === 'archive' ? courant : etat(mode, Date.now()), true);
    })();
  }
  DBV.radio = {
    jouer: jouer, arreter: arreter,
    // pour le jeu : ce qui passe, et un seul bouton qui fait éteinte, canal 1, canal 2
    etat: function () { return { pret: !!prog, mode: mode, titre: courant ? courant.titre : '', joue: !!mode && !audio.paused }; },
    suivant: function () { if (!prog) return; if (mode) arreter(); else jouer(1); },
    // pour essayer avec d'autres données sans toucher au fichier
    charger: function (d) { prog = null; demarrer(d); }
  };
  // le programme fixe, puis les sons du studio à la suite (dans l'ordre où ils ont été ajoutés)
  var fixe = fetch('radio/programme.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .catch(function () { return null; });
  var studio = fetch('/api/radio/sons')
    .then(function (r) { return r.ok ? r.json() : null; })
    .catch(function () { return null; });
  Promise.all([fixe, studio]).then(function (res) {
    var d = res[0] || { morceaux: [], emissions: [], jingles: [], grille: [] };
    if (!Array.isArray(d.morceaux)) d.morceaux = [];
    var deja = {};
    d.morceaux.forEach(function (m) { deja[m.id] = true; });
    var sons = res[1] && Array.isArray(res[1].sons) ? res[1].sons : [];
    sons.forEach(function (s) {
      if (!s || !s.id || deja[s.id] || !s.fichier || !(s.duree > 0)) return;
      d.morceaux.push({ id: s.id, titre: s.titre, artiste: s.artiste, beat: '', annee: '', description: s.description || '', fichier: s.fichier, pochette: s.pochette || '', duree: s.duree });
    });
    if (!d.morceaux.length) throw new Error('vide');
    demarrer(d);
  }).catch(function () { document.documentElement.classList.remove('radio-prete'); });
})();
