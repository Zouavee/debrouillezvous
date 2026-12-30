/* Studio de DBV Radio : la page où Mercure met ses sons en ligne.
   Le MP3 part en tranches de 4 Mo (la limite d'une fonction Netlify), la cover est
   recadrée en carré et allégée ici avant l'envoi, la durée est lue dans le navigateur. */
(function () {
  'use strict';
  var TRANCHE = 4 * 1024 * 1024, MAX_SON = 48 * 1024 * 1024, MAX_EMISSION = 200 * 1024 * 1024;
  var genre = 'son';
  function max() { return genre === 'emission' ? MAX_EMISSION : MAX_SON; }
  function $(s) { return document.querySelector(s); }
  function attendre(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function lire(k) { try { return sessionStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function ecrire(k, v) { try { if (v) sessionStorage.setItem(k, v); else sessionStorage.removeItem(k); } catch (e) {} }

  var cle = lire('dbv-studio');
  var son = null, cover = null, apercuUrl = '', envoiEnCours = false;
  var etatPorte = $('#etatPorte'), etatEnvoi = $('#etatEnvoi'), bouton = $('#envoyer');

  function etat(n, texte, classe) { n.textContent = texte || ''; n.className = 'etat' + (classe ? ' ' + classe : ''); }
  function minutes(s) { s = Math.round(s); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function mo(o) { return (o / 1048576).toFixed(1).replace('.', ',') + ' Mo'; }

  /* ---------- Échanges avec le serveur ---------- */
  async function api(chemin, options) {
    options = options || {};
    var entetes = Object.assign({ 'x-studio-cle': cle }, options.headers || {});
    var r;
    try { r = await fetch('/api/studio/' + chemin, Object.assign({}, options, { headers: entetes, cache: 'no-store' })); }
    catch (e) { var hors = new Error('Pas de connexion. Vérifie le réseau et réessaie.'); hors.reseau = true; throw hors; }
    var d = {};
    try { d = await r.json(); } catch (e) {}
    if (!r.ok) {
      var err = new Error(d.erreur || (r.status === 404 || r.status === 501 ? 'Le studio ne répond pas ici.' : 'Erreur ' + r.status + ', réessaie.'));
      err.status = r.status;
      throw err;
    }
    return d;
  }
  // une tranche qui échoue (réseau, serveur) est renvoyée jusqu'à trois fois
  async function avecReprise(envoyer) {
    for (var essai = 0; ; essai++) {
      try { return await envoyer(); }
      catch (e) {
        var definitif = e.status && e.status < 500 && e.status !== 429;
        if (definitif || essai >= 2) throw e;
        await attendre(1500 * (essai + 1));
      }
    }
  }

  /* ---------- Porte ---------- */
  async function entrer(valeur) {
    cle = valeur;
    await api('entrer', { method: 'POST' });
    ecrire('dbv-studio', cle);
    $('#porte').hidden = true;
    $('#poste').hidden = false;
    chargerListe();
    document.dispatchEvent(new CustomEvent('studio:entre'));
  }
  function sortir(message) {
    cle = ''; ecrire('dbv-studio', '');
    document.dispatchEvent(new CustomEvent('studio:sorti'));
    $('#poste').hidden = true;
    $('#porte').hidden = false;
    $('#cle').value = '';
    etat(etatPorte, message || '', message ? 'erreur' : '');
    $('#cle').focus();
  }
  $('#porte').addEventListener('submit', async function (e) {
    e.preventDefault();
    var v = $('#cle').value;
    if (!v) return;
    etat(etatPorte, 'vérification ...');
    try { await entrer(v); etat(etatPorte, ''); }
    catch (err) { cle = ''; etat(etatPorte, err.message, 'erreur'); }
  });
  $('#sortir').addEventListener('click', function () { sortir(''); });
  if (cle) entrer(cle).catch(function () { sortir(''); });

  /* ---------- Le son ---------- */
  function marquer(sel, plein) { $(sel).classList.toggle('plein', !!plein); }
  // « MERCUREB101 - FREESTYLE CAC40.mp3 » donne « FREESTYLE CAC40 »
  function nomPropre(nom) {
    var n = nom.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
    var parts = n.split(' - ');
    if (parts.length === 2 && parts[1].trim()) n = parts[1].trim();
    return n.slice(0, 90);
  }

  // durée annoncée par le fichier, puis mesure exacte en le décodant quand il n'est pas trop lourd
  function dureeAnnoncee(f) {
    return new Promise(function (ok) {
      var url = URL.createObjectURL(f), a = new Audio(), fini = false;
      function fin(v) { if (fini) return; fini = true; URL.revokeObjectURL(url); a.removeAttribute('src'); ok(v || 0); }
      a.preload = 'metadata';
      a.addEventListener('loadedmetadata', function () {
        if (isFinite(a.duration) && a.duration > 0) { fin(a.duration); return; }
        a.addEventListener('durationchange', function () { if (isFinite(a.duration) && a.duration > 0) fin(a.duration); });
        try { a.currentTime = 1e7; } catch (e) { fin(0); }
      });
      a.addEventListener('error', function () { fin(0); });
      setTimeout(function () { fin(0); }, 15000);
      a.src = url;
    });
  }
  async function dureeExacte(f) {
    var C = window.AudioContext || window.webkitAudioContext;
    if (!C || f.size > 16 * 1024 * 1024) return 0;
    var ctx = new C();
    try {
      var tampon = await f.arrayBuffer();
      var decode = await new Promise(function (ok, ko) { var p = ctx.decodeAudioData(tampon, ok, ko); if (p && p.then) p.then(ok, ko); });
      return decode.duration;
    } catch (e) { return 0; }
    finally { if (ctx.close) ctx.close(); }
  }
  async function choisirSon(f) {
    var info = $('#infoSon');
    son = null; marquer('#depotSon', false);
    if (!f) { info.textContent = consigneSon(); majHoraire(); return; }
    if (!/\.(mp3|m4a)$/i.test(f.name) && !/^audio\/(mpeg|mp3|mp4|x-m4a|aac)$/.test(f.type)) { info.textContent = 'Ce fichier n\'est pas un MP3.'; return; }
    if (f.size > max()) {
      info.textContent = 'Trop lourd (' + mo(f.size) + ') : ' + (genre === 'emission' ? '200' : '48') + ' Mo au plus.' + (genre === 'son' ? '\nPour un long fichier, choisis « une émission ».' : '');
      return;
    }
    info.textContent = 'lecture du fichier ...';
    var duree = await dureeExacte(f) || await dureeAnnoncee(f);
    if ($('#fichierSon').files[0] !== f) return; // un autre fichier a été choisi entre-temps
    if (!duree) { info.textContent = 'Impossible de lire ce fichier. Exporte-le en MP3 et réessaie.'; return; }
    son = { fichier: f, duree: duree };
    marquer('#depotSon', true);
    info.textContent = f.name + '\n' + minutes(duree) + ', ' + mo(f.size);
    if (!$('#titre').value.trim()) $('#titre').value = nomPropre(f.name);
    majHoraire();
  }
  function consigneSon() { return (genre === 'emission' ? 'MP3, 200 Mo au plus.' : 'MP3, 48 Mo au plus.') + ' Glisse-le ici ou appuie.'; }

  /* ---------- Son ou émission ---------- */
  // heure de Paris, quel que soit le fuseau du téléphone
  var fmtParis = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  function murParis(ms) {
    var o = {};
    fmtParis.formatToParts(new Date(ms)).forEach(function (p) { o[p.type] = p.value; });
    return Date.UTC(+o.year, +o.month - 1, +o.day, +o.hour, +o.minute, +o.second);
  }
  function parisVersMs(date, heure) {
    var j = date.split('-').map(Number), h = heure.split(':').map(Number);
    if (j.length !== 3 || h.length < 2 || j.some(isNaN) || h.some(isNaN)) return NaN;
    var voulu = Date.UTC(j[0], j[1] - 1, j[2], h[0], h[1]);
    var t = voulu - (murParis(voulu) - voulu);
    return t + (voulu - murParis(t)); // second passage pour les jours de changement d'heure
  }
  function deux(n) { return ('0' + n).slice(-2); }
  var fmtJourBrut = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' });
  var fmtJour = { format: function (d) { return fmtJourBrut.format(d).replace(/ 1 /, ' 1er '); } };
  var fmtHeure = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  function quand(ms) { return fmtJour.format(new Date(ms)) + ' à ' + fmtHeure.format(new Date(ms)); }
  function debutChoisi() { return parisVersMs($('#date').value, $('#heure').value); }
  function horaireParDefaut() {
    // l'heure pleine suivante, à Paris
    var m = new Date(murParis(Date.now()) + 3600000);
    $('#date').value = m.getUTCFullYear() + '-' + deux(m.getUTCMonth() + 1) + '-' + deux(m.getUTCDate());
    $('#heure').value = deux(m.getUTCHours()) + ':00';
  }
  function majHoraire() {
    var info = $('#infoHoraire');
    if (genre !== 'emission') return;
    var t = debutChoisi();
    if (!isFinite(t)) { info.textContent = 'Choisis la date et l\'heure.'; info.className = 'horaire-info erreur'; return; }
    var texte = 'Passe le ' + quand(t);
    if (son) texte += ', jusqu\'à ' + fmtHeure.format(new Date(t + son.duree * 1000));
    texte += ' (heure de Paris).';
    if (t < Date.now()) texte += '\nCette date est passée : l\'émission ira directement dans les archives.';
    info.textContent = texte;
    info.className = 'horaire-info' + (t < Date.now() ? ' erreur' : '');
  }
  function majGenre() {
    var em = genre === 'emission';
    $('#horaire').hidden = !em;
    $('#titreDepot').textContent = em ? 'L\'émission' : 'Le son';
    $('#libTitre').textContent = em ? 'Nom de l\'émission' : 'Titre';
    $('#libArtiste').textContent = em ? 'Animée par' : 'Artiste';
    desc.placeholder = em ? 'De quoi ça parle, qui est invité, la tracklist si tu veux.' : 'Deux lignes sur le son : l\'histoire, le beat, qui est dessus.';
    $('#libEnvoyer').textContent = em ? 'Programmer l\'émission' : 'Envoyer sur la radio';
    if (em && !$('#date').value) horaireParDefaut();
    var f = $('#fichierSon').files[0];
    if (f) choisirSon(f); else $('#infoSon').textContent = consigneSon();
    majHoraire();
  }
  Array.prototype.forEach.call(document.querySelectorAll('input[name="genre"]'), function (r) {
    r.addEventListener('change', function () { if (r.checked) { genre = r.value; majGenre(); } });
  });
  ['#date', '#heure'].forEach(function (sel) { $(sel).addEventListener('input', majHoraire); $(sel).addEventListener('change', majHoraire); });

  /* ---------- La cover : recadrée en carré, 1200 px au plus, en JPG ---------- */
  function reduire(f) {
    return new Promise(function (ok, ko) {
      var url = URL.createObjectURL(f), img = new Image();
      img.onload = function () {
        var c = Math.min(img.naturalWidth, img.naturalHeight), T = Math.min(1200, c);
        var toile = document.createElement('canvas');
        toile.width = toile.height = T;
        toile.getContext('2d').drawImage(img, (img.naturalWidth - c) / 2, (img.naturalHeight - c) / 2, c, c, 0, 0, T, T);
        URL.revokeObjectURL(url);
        toile.toBlob(function (b) { if (b) ok(b); else ko(new Error('cover')); }, 'image/jpeg', 0.86);
      };
      img.onerror = function () { URL.revokeObjectURL(url); ko(new Error('cover')); };
      img.src = url;
    });
  }
  async function choisirCover(f) {
    var info = $('#infoCover'), img = $('#apercuCover');
    cover = null; marquer('#depotCover', false); img.hidden = true;
    if (apercuUrl) { URL.revokeObjectURL(apercuUrl); apercuUrl = ''; }
    if (!f) { info.textContent = 'JPG ou PNG, carrée si possible.'; return; }
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { info.textContent = 'JPG ou PNG seulement.'; return; }
    info.textContent = 'préparation ...';
    try {
      var b = await reduire(f);
      if ($('#fichierCover').files[0] !== f) return;
      cover = b;
      apercuUrl = URL.createObjectURL(b);
      img.src = apercuUrl; img.hidden = false;
      marquer('#depotCover', true);
      info.textContent = 'prête';
    } catch (e) { info.textContent = 'Image illisible, essaie un JPG.'; }
  }

  $('#fichierSon').addEventListener('change', function () { choisirSon(this.files[0]); });
  $('#fichierCover').addEventListener('change', function () { choisirCover(this.files[0]); });
  ['#depotSon', '#depotCover'].forEach(function (sel) {
    var d = $(sel);
    d.addEventListener('dragenter', function () { d.classList.add('survol'); });
    ['dragleave', 'drop'].forEach(function (ev) { d.addEventListener(ev, function () { d.classList.remove('survol'); }); });
  });
  var desc = $('#description');
  desc.addEventListener('input', function () { $('#compteur').textContent = desc.value.length + ' / 400'; });

  /* ---------- Envoi ---------- */
  function identifiant(titre) {
    var base = titre.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'son';
    return base + '-' + Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 6);
  }
  function barre(part) { $('#barre').style.transform = 'scaleX(' + Math.max(0, Math.min(1, part)).toFixed(3) + ')'; }
  function viderFormulaire() {
    $('#fichierSon').value = ''; $('#fichierCover').value = '';
    choisirSon(null); choisirCover(null);
    $('#titre').value = ''; desc.value = ''; $('#compteur').textContent = '0 / 400';
  }

  $('#envoi').addEventListener('submit', async function (e) {
    e.preventDefault();
    if (envoiEnCours) return;
    var titre = $('#titre').value.trim();
    if (!son) { etat(etatEnvoi, genre === 'emission' ? 'Choisis d\'abord le fichier de l\'émission.' : 'Choisis d\'abord le son.', 'erreur'); return; }
    if (!titre) { etat(etatEnvoi, genre === 'emission' ? 'Il manque le nom de l\'émission.' : 'Il manque le titre.', 'erreur'); $('#titre').focus(); return; }
    var debut = genre === 'emission' ? debutChoisi() : null;
    if (genre === 'emission') {
      if (!isFinite(debut)) { etat(etatEnvoi, 'Choisis la date et l\'heure de l\'émission.', 'erreur'); return; }
      if (debut < Date.now() && !window.confirm('Cette date est passée : l\'émission ira directement dans les archives. On continue ?')) return;
    }
    var genreEnvoi = genre;
    var f = son.fichier, n = Math.ceil(f.size / TRANCHE), id = identifiant(titre);
    var etapes = n + (cover ? 1 : 0) + 1, faites = 0;
    envoiEnCours = true; bouton.disabled = true;
    $('#progression').hidden = false; barre(0.02);
    try {
      for (let i = 0; i < n; i++) {
        etat(etatEnvoi, n > 1 ? 'envoi du son, partie ' + (i + 1) + ' sur ' + n + ' ...' : 'envoi du son ...');
        await avecReprise(function () {
          return api('son/' + id + '/' + i, { method: 'PUT', headers: { 'content-type': 'application/octet-stream' }, body: f.slice(i * TRANCHE, Math.min(f.size, (i + 1) * TRANCHE)) });
        });
        barre(++faites / etapes);
      }
      if (cover) {
        etat(etatEnvoi, 'envoi de la cover ...');
        await avecReprise(function () { return api('pochette/' + id, { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: cover }); });
        barre(++faites / etapes);
      }
      etat(etatEnvoi, 'mise en rotation ...');
      await avecReprise(function () {
        return api('publier', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ id: id, genre: genreEnvoi, debut: debut ? new Date(debut).toISOString() : undefined, archive: genreEnvoi === 'emission' && debut < Date.now(), titre: titre, artiste: $('#artiste').value.trim(), description: desc.value.trim(), duree: son.duree, taille: f.size, tranches: n })
        });
      });
      barre(1);
      etat(etatEnvoi, genreEnvoi === 'emission'
        ? debut < Date.now() ? '« ' + titre + ' » est dans les archives de DBV Radio.' : '« ' + titre + ' » est programmée le ' + quand(debut) + '.\nElle passera en direct sur DBV Radio, puis restera dans les archives.'
        : '« ' + titre + ' » est sur DBV Radio.\nIl entre dans la rotation dès qu\'on recharge le site.', 'ok');
      viderFormulaire();
      chargerListe();
    } catch (err) {
      if (err.status === 401) { sortir('Mot de passe refusé, entre-le à nouveau.'); return; }
      etat(etatEnvoi, err.message + '\nRien n\'a été publié.', 'erreur');
    } finally {
      envoiEnCours = false; bouton.disabled = false;
      setTimeout(function () { if (!envoiEnCours) $('#progression').hidden = true; }, 1500);
    }
  });
  window.addEventListener('beforeunload', function (e) { if (envoiEnCours) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- Ce qui est déjà sur la radio ---------- */
  function element(tag, classe, texte) {
    var n = document.createElement(tag);
    if (classe) n.className = classe;
    if (texte) n.textContent = texte;
    return n;
  }
  async function chargerListe() {
    var ol = $('#liste');
    try {
      var d = await api('liste');
      var sons = (d.sons || []).slice().sort(function (a, b) { return a.ajoute < b.ajoute ? 1 : -1; });
      var maintenant = Date.now();
      ol.textContent = '';
      $('#vide').hidden = sons.length > 0;
      sons.forEach(function (s) {
        var li = document.createElement('li'), vis;
        if (s.pochette) { vis = element('img', 'vignette'); vis.src = s.pochette; vis.alt = ''; vis.loading = 'lazy'; }
        else vis = element('span', 'vignette vignette-vide', 'DBV');
        var date = s.ajoute ? new Date(s.ajoute).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) : '';
        var retirer = element('button', 'retirer', 'retirer');
        retirer.type = 'button';
        retirer.addEventListener('click', async function () {
          if (!window.confirm('Retirer « ' + s.titre + ' » de la radio ?\nIl reste 30 jours dans la corbeille : tu pourras le remettre.')) return;
          retirer.disabled = true; retirer.textContent = '...';
          try { await api('retirer', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: s.id }) }); chargerListe(); }
          catch (err) { retirer.disabled = false; retirer.textContent = 'retirer'; window.alert(err.message); }
        });
        li.appendChild(vis);
        li.appendChild(element('span', 'titre', s.titre));
        if (s.genre === 'emission') {
          var t0 = Date.parse(s.debut), t1 = t0 + s.duree * 1000;
          var statut = s.archive ? 'dans les archives' : maintenant < t0 ? 'à venir' : maintenant < t1 ? 'en direct maintenant' : 'dans les archives';
          var ligne = element('span', 'infos', 'émission, ' + quand(t0) + ', ' + minutes(s.duree) + (s.artiste ? ', avec ' + s.artiste : '') + ', ');
          ligne.appendChild(element('span', 'statut' + (s.archive || maintenant >= t1 ? ' passee' : ''), statut));
          li.appendChild(ligne);
        } else {
          li.appendChild(element('span', 'infos', [s.artiste, minutes(s.duree), date ? 'ajouté le ' + date : ''].filter(Boolean).join(', ')));
        }
        li.appendChild(element('span', 'desc', s.description));
        li.appendChild(retirer);
        ol.appendChild(li);
      });
      afficherCorbeille(d.corbeille || []);
    } catch (err) {
      if (err.status === 401) sortir('Mot de passe refusé, entre-le à nouveau.');
    }
  }
  function afficherCorbeille(liste) {
    var ol = $('#corbeille');
    $('#blocCorbeille').hidden = !liste.length;
    ol.textContent = '';
    liste.slice().sort(function (a, b) { return a.retire < b.retire ? 1 : -1; }).forEach(function (s) {
      var li = document.createElement('li'), vis;
      if (s.pochette) { vis = element('img', 'vignette'); vis.src = s.pochette; vis.alt = ''; vis.loading = 'lazy'; }
      else vis = element('span', 'vignette vignette-vide', 'DBV');
      var jour = function (iso) { return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }); };
      var remettre = element('button', 'remettre', 'remettre');
      remettre.type = 'button';
      remettre.addEventListener('click', async function () {
        remettre.disabled = true; remettre.textContent = '...';
        try { await api('remettre', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: s.id }) }); chargerListe(); }
        catch (err) { remettre.disabled = false; remettre.textContent = 'remettre'; window.alert(err.message); }
      });
      li.appendChild(vis);
      li.appendChild(element('span', 'titre', s.titre));
      li.appendChild(element('span', 'infos', (s.genre === 'emission' ? 'émission, ' : '') + 'retiré le ' + jour(s.retire) + ', effacé pour de bon le ' + jour(s.efface)));
      li.appendChild(element('span', 'desc', s.description));
      li.appendChild(remettre);
      ol.appendChild(li);
    });
  }

  // ce que l'onglet BARZ GEGNUS (barz.js) reprend du studio
  window.STUDIO = {
    api: api, avecReprise: avecReprise, sortir: sortir, etat: etat, element: element,
    reduire: reduire, dureeExacte: dureeExacte, dureeAnnoncee: dureeAnnoncee,
    minutes: minutes, mo: mo, nomPropre: nomPropre, identifiant: identifiant, TRANCHE: TRANCHE
  };
})();
