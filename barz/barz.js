/* BARZ GEGNUS, la page publique.
   #               la liste des textes
   #<id>           un texte : paroles, passages expliqués, lecteur
   #<id>/<note>    le même, explication ouverte (lien partageable, renvois) */
(function () {
  'use strict';
  var B = window.BARZ;
  function $(s) { return document.querySelector(s); }
  function el(tag, classe, texte) {
    var n = document.createElement(tag);
    if (classe) n.className = classe;
    if (texte != null) n.textContent = texte;
    return n;
  }
  function plusieurs(n, mot) { return n + ' ' + mot + (n > 1 ? 's' : ''); }
  var ID = /^[a-z0-9][a-z0-9-]{2,70}$/, NOTE = /^n[a-z0-9]{4,16}$/;
  var grand = window.matchMedia('(min-width: 981px)');

  var textes = null, courant = null, noteActive = null, chargement = null;
  var paroles = document.getElementById('paroles');

  async function lireJSON(url) {
    var r = await fetch(url, { cache: 'no-cache' });
    if (!r.ok) { var e = new Error('statut ' + r.status); e.status = r.status; throw e; }
    return r.json();
  }

  /* ---------- Navigation ---------- */
  function lireAdresse() {
    var h = decodeURIComponent(location.hash.replace(/^#/, '')).split('/');
    return { id: ID.test(h[0] || '') ? h[0] : '', note: NOTE.test(h[1] || '') ? h[1] : '' };
  }
  function aller(h, remplacer) {
    if (remplacer) { history.replaceState(null, '', h || location.pathname); route(); }
    else if (h === '#' || !h) { if (location.hash) location.hash = ''; else route(); }
    else location.hash = h;
  }
  async function route() {
    var a = lireAdresse();
    if (!a.id) { accueil(); return; }
    if (courant && courant.id === a.id) { montrerNote(a.note, true); return; }
    await ouvrirTexte(a.id, a.note);
  }
  window.addEventListener('hashchange', route);

  /* ---------- Accueil : la liste ---------- */
  async function accueil() {
    arreter();
    courant = null; noteActive = null;
    document.title = 'BARZ GEGNUS | Débrouillez-vous';
    $('#lecture').hidden = true;
    $('#accueil').hidden = false;
    $('#lecteur').hidden = true;
    majLecteurHauteur();
    var msg = $('#messageAccueil');
    if (!textes) {
      msg.className = 'message';
      msg.textContent = 'chargement ...';
      try { textes = (await lireJSON('/api/barz/textes')).textes || []; }
      catch (e) {
        msg.className = 'message erreur';
        msg.textContent = 'BARZ GEGNUS ne répond pas pour l\'instant. Réessaie dans un moment.';
        return;
      }
    }
    var ol = $('#textes');
    ol.textContent = '';
    msg.textContent = textes.length ? '' : 'Rien d\'expliqué pour l\'instant. Les premiers textes arrivent.';
    msg.className = 'message';
    textes.slice().sort(function (a, b) { return a.cree < b.cree ? 1 : -1; }).forEach(function (t) {
      var li = el('li'), a = el('a');
      a.href = '#' + t.id;
      var cover;
      if (t.pochette) { cover = el('img', 'carte-cover'); cover.src = t.pochette; cover.alt = ''; cover.loading = 'lazy'; cover.width = 96; cover.height = 96; }
      else cover = el('span', 'carte-cover vide', 'DBV');
      a.appendChild(cover);
      var txt = el('span', 'carte-texte');
      txt.appendChild(el('span', 'carte-titre', t.titre));
      txt.appendChild(el('span', 'carte-infos', t.artiste + ', ' + plusieurs(t.nb, 'explication')));
      a.appendChild(txt);
      if (t.duree) a.appendChild(el('span', 'carte-ecoute', 'à écouter, ' + B.minutes(t.duree)));
      li.appendChild(a);
      ol.appendChild(li);
    });
  }

  /* ---------- Un texte ---------- */
  async function ouvrirTexte(id, note) {
    var jeton = chargement = {};
    arreter();
    $('#accueil').hidden = true;
    $('#lecture').hidden = false;
    $('#paroles').textContent = '';
    $('#titreTexte').textContent = '';
    $('#artisteTexte').textContent = '';
    $('#compteTexte').textContent = 'chargement ...';
    $('#introTexte').textContent = '';
    $('#coverTexte').textContent = '';
    $('#citeTexte').hidden = true;
    $('#lireHaut').hidden = true;
    fermerPanneau(true);
    var t;
    try { t = await lireJSON('/api/barz/texte/' + id); }
    catch (e) {
      if (jeton !== chargement) return;
      $('#compteTexte').textContent = e.status === 404 ? 'Ce texte n\'existe pas, ou plus.' : 'BARZ GEGNUS ne répond pas pour l\'instant. Réessaie dans un moment.';
      return;
    }
    if (jeton !== chargement) return;
    courant = t;
    noteActive = null;
    document.title = t.titre + ' | BARZ GEGNUS';
    $('#titreTexte').textContent = t.titre;
    $('#artisteTexte').textContent = t.artiste;
    var n = t.notes.length, infos = [n + (n > 1 ? ' passages expliqués' : ' passage expliqué')];
    if (t.son) infos.push('son ' + B.minutes(t.son.duree) + (t.temps.length ? ', les lignes s\'allument pendant l\'écoute' : ''));
    $('#compteTexte').textContent = infos.join(', ');
    $('#introTexte').textContent = t.intro || '';
    var c = $('#coverTexte');
    if (t.pochette) { var img = el('img'); img.src = t.pochette; img.alt = 'Cover de ' + t.titre; c.appendChild(img); }
    else c.appendChild(el('div', 'vide', 'DBV'));
    if (t.citePar.length) {
      var cite = $('#citeTexte');
      cite.textContent = 'Ce texte est cité dans ';
      t.citePar.forEach(function (r, i) {
        if (i) cite.appendChild(document.createTextNode(i === t.citePar.length - 1 ? ' et ' : ', '));
        var a = el('a', '', r.titre + (r.extrait ? ' (« ' + r.extrait + ' »)' : ''));
        a.href = '#' + r.texte + (r.note ? '/' + r.note : '');
        cite.appendChild(a);
      });
      cite.appendChild(document.createTextNode('.'));
      cite.hidden = false;
    }
    rendre();
    preparerLecteur();
    if (note) montrerNote(note, true, true);
    else window.scrollTo(0, 0);
  }

  function rendre() {
    B.rendre($('#paroles'), courant.paroles, courant.notes, {
      lien: function (n) { return '#' + courant.id + '/' + n.id; },
      actif: noteActive,
      temps: courant.son && courant.temps.length ? courant.temps : null
    });
    paroles.classList.toggle('calee', !!(courant.son && courant.temps.length));
    chantee = -1;
  }

  /* ---------- Les passages ---------- */
  function morceaux(id) { return paroles.querySelectorAll('.barre[data-a="' + id + '"]'); }
  paroles.addEventListener('mouseover', function (e) { survol(e.target.closest('.barre')); });
  paroles.addEventListener('mouseleave', function () { survol(null); });
  paroles.addEventListener('focusin', function (e) { survol(e.target.closest('.barre')); });
  function survol(b) {
    Array.prototype.forEach.call(paroles.querySelectorAll('.barre.survol'), function (x) { x.classList.remove('survol'); });
    if (b) Array.prototype.forEach.call(morceaux(b.getAttribute('data-a')), function (x) { x.classList.add('survol'); });
  }
  paroles.addEventListener('click', function (e) {
    var t = e.target.closest('.ligne-temps');
    if (t) { lireDepuis(Number(t.getAttribute('data-t'))); return; }
    var b = e.target.closest('.barre');
    // retoucher le passage ouvert le referme
    if (b && b.getAttribute('data-a') === noteActive) { e.preventDefault(); aller('#' + courant.id, true); }
  });

  function trouverNote(id) {
    for (var i = 0; courant && i < courant.notes.length; i++) if (courant.notes[i].id === id) return courant.notes[i];
    return null;
  }

  // centrer un passage dans l'écran (au-dessus de la feuille d'explication sur téléphone)
  function viser(id, doux) {
    var m = morceaux(id)[0];
    if (!m) return;
    var r = m.getBoundingClientRect(), hautVoulu = grand.matches ? window.innerHeight * 0.3 : 90;
    window.scrollTo({ top: r.top + window.scrollY - hautVoulu, behavior: doux ? 'smooth' : 'auto' });
  }

  function montrerNote(id, depuisAdresse, arrivee) {
    var n = trouverNote(id);
    if (!n) { fermerPanneau(); return; }
    noteActive = id;
    Array.prototype.forEach.call(paroles.querySelectorAll('.barre.actif'), function (x) { x.classList.remove('actif'); });
    Array.prototype.forEach.call(morceaux(id), function (x) { x.classList.add('actif'); });
    remplirPanneau(n);
    placer();
    var m = morceaux(id)[0];
    if (arrivee) { viser(id, false); eclairer(id); }
    else if (m) {
      // un renvoi vers un passage hors de l'écran : on y va, et il s'éclaire
      var r = m.getBoundingClientRect();
      var bas = window.innerHeight - lecteurHauteur() - (grand.matches ? 0 : $('#explication').offsetHeight);
      if (r.top < 60 || r.bottom > bas - 10) { viser(id, true); eclairer(id); }
    }
    $('#explication').focus({ preventScroll: true });
  }

  function eclairer(id) {
    Array.prototype.forEach.call(morceaux(id), function (x) { x.classList.remove('vise'); void x.offsetWidth; x.classList.add('vise'); });
  }

  function remplirPanneau(n) {
    var p = $('#explication');
    p.hidden = false;
    $('#citation').textContent = courant.paroles.slice(n.debut, n.fin);
    var sens = $('#sens');
    sens.textContent = '';
    sens.appendChild(B.avecLiens(n.explication));
    var r = $('#renvois');
    r.textContent = '';
    liste(r, 'Voir aussi', n.renvois);
    liste(r, 'Cité dans', n.citePar);
    // écouter ce passage : la ligne calée la plus proche avant lui
    var b = $('#ecouterPassage'), t = tempsDe(n);
    b.hidden = t == null;
    if (t != null) { b.textContent = 'écouter ce passage (' + B.minutes(t) + ')'; b.setAttribute('data-t', t); }
    $('#copier').textContent = 'copier le lien';
    $('#copier').classList.remove('fait');
  }
  function liste(parent, titre, items) {
    if (!items.length) return;
    parent.appendChild(el('h3', '', titre));
    var ul = el('ul');
    items.forEach(function (r) {
      var li = el('li'), a = el('a');
      a.href = '#' + r.texte + (r.note ? '/' + r.note : '');
      var ailleurs = r.texte !== courant.id;
      if (ailleurs || !r.note) a.appendChild(el('span', 'r-titre', ailleurs ? r.titre + (r.artiste && r.artiste !== courant.artiste ? ', ' + r.artiste : '') : 'Tout le texte'));
      if (r.note) a.appendChild(el('span', 'r-extrait', '« ' + r.extrait + ' »'));
      else if (ailleurs) a.appendChild(el('span', 'r-extrait', 'le texte entier'));
      li.appendChild(a);
      ul.appendChild(li);
    });
    parent.appendChild(ul);
  }
  function tempsDe(n) {
    if (!courant.son || !courant.temps.length) return null;
    var L = B.lignes(courant.paroles), l = 0;
    for (var i = 0; i < L.length; i++) if (n.debut <= L[i].fin) { l = i; break; }
    for (var j = l; j >= 0; j--) if (courant.temps[j] != null) return courant.temps[j];
    return null;
  }

  // sur grand écran, le panneau se pose à hauteur du passage, dans la marge
  function placer() {
    var p = $('#explication'), marge = $('#marge');
    if (p.hidden || !noteActive) return;
    // sur téléphone, la page s'allonge de la hauteur de la feuille : le passage peut toujours remonter au-dessus
    if (!grand.matches) { p.style.top = ''; marge.style.minHeight = ''; $('#lecture').style.paddingBottom = (p.offsetHeight + 40) + 'px'; return; }
    $('#lecture').style.paddingBottom = '';
    var m = morceaux(noteActive)[0];
    if (!m) return;
    var y = Math.max(0, m.getBoundingClientRect().top - marge.getBoundingClientRect().top - 24);
    p.style.top = y + 'px';
    marge.style.minHeight = (y + p.offsetHeight + 20) + 'px';
  }
  window.addEventListener('resize', function () { placer(); majLecteurHauteur(); });
  grand.addEventListener && grand.addEventListener('change', placer);

  function fermerPanneau(sansAdresse) {
    var avant = noteActive;
    noteActive = null;
    $('#explication').hidden = true;
    $('#marge').style.minHeight = '';
    $('#lecture').style.paddingBottom = '';
    Array.prototype.forEach.call(paroles.querySelectorAll('.barre.actif'), function (x) { x.classList.remove('actif'); });
    if (!sansAdresse && courant && lireAdresse().note) history.replaceState(null, '', '#' + courant.id);
    if (!sansAdresse && avant) { var m = morceaux(avant)[0]; if (m) m.focus({ preventScroll: true }); }
  }
  $('#fermer').addEventListener('click', function () { fermerPanneau(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && noteActive) fermerPanneau(); });
  // toucher ailleurs referme l'explication
  document.addEventListener('click', function (e) {
    if (!noteActive) return;
    if (e.target.closest('#explication, .barre, #lecteur, .bouton-lire')) return;
    var sel = window.getSelection();
    if (sel && !sel.isCollapsed) return;
    fermerPanneau();
  });

  $('#copier').addEventListener('click', function () {
    var b = this, url = location.origin + '/barz/#' + courant.id + (noteActive ? '/' + noteActive : '');
    function fait() { b.textContent = 'lien copié'; b.classList.add('fait'); setTimeout(function () { b.textContent = 'copier le lien'; b.classList.remove('fait'); }, 2200); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(fait, function () { window.prompt('Copie ce lien :', url); });
    else window.prompt('Copie ce lien :', url);
  });
  $('#ecouterPassage').addEventListener('click', function () { lireDepuis(Number(this.getAttribute('data-t'))); });

  /* ---------- Le lecteur ---------- */
  var audio = new Audio(), chantee = -1, cales = [], dernierGeste = 0, boucle = 0;
  audio.preload = 'none';
  function lecteurHauteur() { return $('#lecteur').hidden ? 0 : $('#lecteur').offsetHeight; }
  function majLecteurHauteur() {
    document.documentElement.style.setProperty('--lecteur-h', lecteurHauteur() + 'px');
    document.body.classList.toggle('avec-lecteur', !$('#lecteur').hidden);
  }
  function preparerLecteur() {
    var son = courant.son;
    $('#lecteur').hidden = !son;
    $('#lireHaut').hidden = !son;
    majLecteurHauteur();
    if (!son) return;
    $('#lecteurTitre').textContent = courant.titre + ', ' + courant.artiste;
    $('#lecteurTemps').textContent = '0:00 / ' + B.minutes(son.duree);
    $('#avance').value = 0;
    $('#avance').style.setProperty('--p', '0%');
    cales = [];
    courant.temps.forEach(function (v, i) { if (v != null) cales.push({ t: v, l: i }); });
    cales.sort(function (a, b) { return a.t - b.t; });
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: courant.titre, artist: courant.artiste, album: 'BARZ GEGNUS',
          artwork: courant.pochette ? [{ src: courant.pochette, sizes: '1200x1200', type: 'image/jpeg' }] : []
        });
      } catch (e) {}
    }
  }
  function arreter() {
    audio.pause();
    if (audio.getAttribute('src')) { audio.removeAttribute('src'); audio.load(); }
    document.body.classList.remove('ecoute');
    etatBoutons(false);
    chantee = -1;
  }
  function etatBoutons(joue) {
    $('#lire').classList.toggle('joue', joue);
    $('#lire').setAttribute('aria-label', joue ? 'pause' : 'lecture');
    $('#lireHaut').classList.toggle('joue', joue);
    $('#lireHaut .lib').textContent = joue ? 'pause' : (audio.currentTime > 0 ? 'reprendre' : 'écouter en lisant');
  }
  function assurerSource() {
    if (courant && courant.son && audio.getAttribute('src') !== courant.son.url) { audio.src = courant.son.url; audio.preload = 'auto'; }
  }
  function basculer() {
    if (!courant || !courant.son) return;
    assurerSource();
    if (audio.paused) audio.play().catch(function () {}); else audio.pause();
  }
  // play() part tout de suite, dans le geste (sinon Safari sur iPhone refuse) ; le saut suit dès que possible
  function lireDepuis(t) {
    if (!courant || !courant.son || !isFinite(t)) return;
    assurerSource();
    dernierGeste = 0;
    var placerT = function () { audio.currentTime = Math.max(0, t - 0.15); };
    if (audio.readyState >= 1) placerT(); else audio.addEventListener('loadedmetadata', placerT, { once: true });
    audio.play().catch(function () {});
  }
  $('#lire').addEventListener('click', basculer);
  $('#lireHaut').addEventListener('click', basculer);
  $('#avance').addEventListener('input', function () {
    if (!courant || !courant.son) return;
    assurerSource();
    var d = audio.duration || courant.son.duree, t = this.value / 1000 * d;
    this.style.setProperty('--p', (this.value / 10) + '%');
    if (audio.readyState >= 1) audio.currentTime = t;
    else audio.addEventListener('loadedmetadata', function () { audio.currentTime = t; }, { once: true });
    dernierGeste = 0;
  });
  audio.addEventListener('play', function () {
    document.body.classList.toggle('ecoute', cales.length > 0);
    etatBoutons(true);
    cancelAnimationFrame(boucle);
    boucle = requestAnimationFrame(suivre);
  });
  audio.addEventListener('pause', function () { etatBoutons(false); });
  audio.addEventListener('ended', function () { etatBoutons(false); document.body.classList.remove('ecoute'); marquerChantee(-1); });
  audio.addEventListener('timeupdate', function () { majTemps(); majChant(); });
  audio.addEventListener('seeked', function () { majTemps(); majChant(); });
  function majTemps() {
    if (!courant || !courant.son) return;
    var d = audio.duration && isFinite(audio.duration) ? audio.duration : courant.son.duree;
    $('#lecteurTemps').textContent = B.minutes(audio.currentTime) + ' / ' + B.minutes(d);
    if (document.activeElement !== $('#avance')) {
      var v = Math.round(audio.currentTime / d * 1000);
      $('#avance').value = v;
      $('#avance').style.setProperty('--p', (v / 10) + '%');
    }
  }
  function suivre() {
    majChant();
    if (!audio.paused) boucle = requestAnimationFrame(suivre);
  }
  // la ligne chantée : la dernière ligne calée avant le moment présent (allumée un poil en avance, comme un prompteur)
  function majChant() {
    if (!cales.length) return;
    var t = audio.currentTime + 0.2, bas = 0, haut = cales.length - 1, l = -1;
    while (bas <= haut) { var m = (bas + haut) >> 1; if (cales[m].t <= t) { l = cales[m].l; bas = m + 1; } else haut = m - 1; }
    if (l !== chantee) marquerChantee(l);
  }
  function marquerChantee(l) {
    var avant = paroles.querySelector('.ligne.chantee');
    if (avant) avant.classList.remove('chantee');
    chantee = l;
    if (l < 0) return;
    var ligne = paroles.querySelector('.ligne[data-l="' + l + '"]');
    if (!ligne) return;
    ligne.classList.add('chantee');
    // on suit la lecture, sauf si le lecteur vient de faire défiler la page lui-même
    if (Date.now() - dernierGeste < 6000 || noteActive && !grand.matches) return;
    var r = ligne.getBoundingClientRect(), bas = window.innerHeight - lecteurHauteur();
    if (r.top < bas * 0.22 || r.bottom > bas * 0.72) window.scrollTo({ top: r.top + window.scrollY - bas * 0.38, behavior: 'smooth' });
  }
  ['wheel', 'touchmove'].forEach(function (ev) { window.addEventListener(ev, function () { dernierGeste = Date.now(); }, { passive: true }); });
  window.addEventListener('keydown', function (e) {
    if (/^(ArrowUp|ArrowDown|PageUp|PageDown|Home|End)$/.test(e.key)) dernierGeste = Date.now();
    if (e.key === ' ' && courant && courant.son && (e.target === document.body || e.target.id === 'contenu')) { e.preventDefault(); basculer(); }
  });
  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.setActionHandler('play', function () { audio.play(); });
      navigator.mediaSession.setActionHandler('pause', function () { audio.pause(); });
      navigator.mediaSession.setActionHandler('seekto', function (d) { if (d.seekTime != null) audio.currentTime = d.seekTime; });
    } catch (e) {}
  }

  route();
})();
