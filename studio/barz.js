/* Studio, onglet BARZ GEGNUS : écrire les paroles, expliquer des passages (une phrase, plusieurs lignes,
   quelques mots), relier les passages par des renvois, joindre le MP3 et caler les lignes sur le son.
   Une copie de secours du texte en cours reste sur l'appareil tant qu'il n'est pas enregistré. */
(function () {
  'use strict';
  var S = window.STUDIO, B = window.BARZ;
  if (!S || !B) return;
  function $(s) { return document.querySelector(s); }
  var MAX_SON = 48 * 1024 * 1024, SECOURS = 'dbv-barz-secours';
  var MOT = (function () { try { return new RegExp('[\\p{L}\\p{N}\'’-]', 'u'); } catch (e) { return /[A-Za-zÀ-ÖØ-öø-ÿ0-9'’-]/; } })();

  function aleatoire(n) {
    var a = new Uint8Array(n), s = '';
    crypto.getRandomValues(a);
    for (var i = 0; i < n; i++) s += 'abcdefghijklmnopqrstuvwxyz0123456789'[a[i] % 36];
    return s;
  }
  function etat(texte, classe) { S.etat($('#barzEtat'), texte, classe); }
  function el(tag, classe, texte) { return S.element(tag, classe, texte); }
  function jour(iso) { return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }); }
  function plusieurs(n, mot) { return n + ' ' + mot + (n > 1 ? 's' : ''); }

  /* ---------- Onglets du studio ---------- */
  var onglets = {
    radio: { tab: $('#tabRadio'), panneau: $('#ongletRadio'), nom: 'DBV Radio', note: $('#noteOnglet').textContent },
    clips: { tab: $('#tabClips'), panneau: $('#ongletClips'), nom: 'Les clips', note: 'Colle un lien YouTube, le clip arrive sur le site. Range-les dans l\'ordre que tu veux.' },
    barz: { tab: $('#tabBarz'), panneau: $('#ongletBarz'), nom: 'BARZ GEGNUS', note: 'Tes paroles, expliquées passage par passage. Les renvois relient les phrases entre elles, d\'un son à l\'autre.' }
  };
  var index = [], indexCharge = false;
  function montrerOnglet(nom) {
    Object.keys(onglets).forEach(function (k) {
      var o = onglets[k], actif = k === nom;
      o.tab.setAttribute('aria-selected', actif ? 'true' : 'false');
      o.tab.tabIndex = actif ? 0 : -1;
      o.panneau.hidden = !actif;
    });
    $('#nomOnglet').textContent = onglets[nom].nom;
    $('#noteOnglet').textContent = onglets[nom].note;
    document.title = 'Studio | ' + onglets[nom].nom;
    try { history.replaceState(null, '', nom === 'radio' ? location.pathname : '#' + nom); } catch (e) {}
    document.dispatchEvent(new CustomEvent('studio:onglet', { detail: nom }));
    if (nom === 'barz' && !indexCharge) chargerIndex();
  }
  // flèches gauche et droite dans une rangée d'onglets
  function clavierOnglets(rangee, activer) {
    rangee.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      var tabs = Array.prototype.slice.call(rangee.querySelectorAll('[role="tab"]'));
      var i = tabs.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      var j = (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      tabs[j].focus();
      activer(tabs[j]);
    });
  }
  function ongletDe(b) { return Object.keys(onglets).filter(function (k) { return onglets[k].tab === b; })[0]; }
  Object.keys(onglets).forEach(function (k) { onglets[k].tab.addEventListener('click', function () { montrerOnglet(k); }); });
  clavierOnglets($('.onglets'), function (b) { montrerOnglet(ongletDe(b)); });

  function auDemarrage() {
    indexCharge = false;
    var voulu = location.hash.slice(1);
    if (voulu !== 'radio' && onglets[voulu]) montrerOnglet(voulu);
    else if (!onglets.barz.panneau.hidden) chargerIndex();
  }
  document.addEventListener('studio:entre', auDemarrage);
  document.addEventListener('studio:sorti', function () { indexCharge = false; });
  if (!$('#poste').hidden) auDemarrage();

  /* ---------- La liste des textes ---------- */
  async function chargerIndex() {
    try {
      var d = await S.api('barz/liste');
      index = d.textes || [];
      indexCharge = true;
      afficherIndex();
      afficherCorbeille(d.corbeille || []);
      if (t && noteOuverte) optionsRenvois(trouver(noteOuverte));
    } catch (err) {
      if (err.status === 401) S.sortir('Mot de passe refusé, entre-le à nouveau.');
      else { $('#barzVide').hidden = false; $('#barzVide').textContent = err.message; }
    }
  }
  function vignette(url) {
    if (!url) return el('span', 'vignette vignette-vide', 'DBV');
    var i = el('img', 'vignette'); i.src = url; i.alt = ''; i.loading = 'lazy';
    return i;
  }
  function afficherIndex() {
    var ol = $('#barzListe');
    ol.textContent = '';
    $('#barzVide').hidden = index.length > 0;
    $('#barzVide').textContent = 'Aucun texte pour l\'instant. Colle les paroles d\'un son, sélectionne une phrase, explique-la.';
    index.slice().sort(function (a, b) { return a.maj < b.maj ? 1 : -1; }).forEach(function (e) {
      var li = document.createElement('li');
      li.appendChild(vignette(e.pochetteUrl));
      var titre = el('button', 'titre barz-ouvrir', e.titre);
      titre.type = 'button';
      titre.addEventListener('click', function () { ouvrir(e.id); });
      li.appendChild(titre);
      var infos = el('span', 'infos');
      infos.appendChild(el('span', 'statut' + (e.publie ? '' : ' passee'), e.publie ? 'publié' : 'brouillon'));
      infos.appendChild(document.createTextNode(', ' + [plusieurs(e.notes.length, 'explication'), e.son ? 'son ' + S.minutes(e.son.duree) + (e.cale ? ', calé' : '') : 'sans son', 'modifié le ' + jour(e.maj)].join(', ')));
      li.appendChild(infos);
      var sup = el('button', 'retirer', 'supprimer');
      sup.type = 'button';
      sup.addEventListener('click', function () { supprimer(e, sup); });
      li.appendChild(sup);
      ol.appendChild(li);
    });
  }
  async function supprimer(e, bouton) {
    if (!window.confirm('Supprimer « ' + e.titre + ' » ?\nIl reste 30 jours dans la corbeille : tu pourras le remettre.')) return false;
    if (bouton) { bouton.disabled = true; bouton.textContent = '...'; }
    try {
      await S.api('barz/retirer', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: e.id }) });
      await chargerIndex();
      return true;
    } catch (err) {
      if (bouton) { bouton.disabled = false; bouton.textContent = 'supprimer'; }
      window.alert(err.message);
      return false;
    }
  }
  function afficherCorbeille(liste) {
    var ol = $('#barzCorbeille');
    $('#barzBlocCorbeille').hidden = !liste.length;
    ol.textContent = '';
    liste.slice().sort(function (a, b) { return a.retire < b.retire ? 1 : -1; }).forEach(function (e) {
      var li = document.createElement('li');
      li.appendChild(vignette(e.pochetteUrl));
      li.appendChild(el('span', 'titre', e.titre));
      li.appendChild(el('span', 'infos', plusieurs(e.nb, 'explication') + ', supprimé le ' + jour(e.retire) + ', effacé pour de bon le ' + jour(e.efface)));
      var b = el('button', 'remettre', 'remettre');
      b.type = 'button';
      b.addEventListener('click', async function () {
        b.disabled = true; b.textContent = '...';
        try { await S.api('barz/remettre', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: e.id }) }); chargerIndex(); }
        catch (err) { b.disabled = false; b.textContent = 'remettre'; window.alert(err.message); }
      });
      li.appendChild(b);
      ol.appendChild(li);
    });
  }

  /* ---------- Le texte ouvert ---------- */
  var t = null, modifie = false, enCours = false, mode = 'ecrire';
  var noteOuverte = null, attente = null, deplacement = null;
  var urlLocale = '', urlCover = '', jetonSon = 0, jetonCover = 0;

  function vide() {
    return {
      id: null, base: null, titre: '', artiste: 'Mercure B101', intro: '', paroles: '', notes: [], temps: [], publie: false,
      son: { serveur: null, nouveau: null, envoye: null, enlever: false },
      pochette: { serveur: null, nouvelle: null, envoyee: null, enlever: false }
    };
  }
  function depuisServeur(x) {
    return {
      id: x.id, base: x.maj, titre: x.titre, artiste: x.artiste, intro: x.intro || '', paroles: x.paroles,
      notes: x.notes.map(function (n) {
        return { id: n.id, debut: n.debut, fin: n.fin, extrait: x.paroles.slice(n.debut, n.fin), explication: n.explication, renvois: n.renvois.slice(), perdue: false };
      }),
      temps: x.temps || [], publie: !!x.publie,
      son: { serveur: x.son ? { v: x.son.v, duree: x.son.duree, taille: x.son.taille, url: x.sonUrl } : null, nouveau: null, envoye: null, enlever: false },
      pochette: { serveur: x.pochette ? { v: x.pochette, url: x.pochetteUrl } : null, nouvelle: null, envoyee: null, enlever: false }
    };
  }
  function trouver(id) { for (var i = 0; t && i < t.notes.length; i++) if (t.notes[i].id === id) return t.notes[i]; return null; }

  // copie de secours : ce qui n'est pas enregistré survit à un onglet fermé ou à une coupure
  var minuteurSecours = 0;
  function marquerModifie() {
    modifie = true;
    clearTimeout(minuteurSecours);
    minuteurSecours = setTimeout(ecrireSecours, 500);
    majFin();
  }
  function ecrireSecours() {
    if (!t) return;
    try {
      localStorage.setItem(SECOURS, JSON.stringify({
        id: t.id, base: t.base, titre: t.titre, artiste: t.artiste, intro: t.intro, publie: t.publie,
        paroles: t.paroles, enCours: $('#barzParoles').value, temps: t.temps, quand: Date.now(),
        notes: t.notes.map(function (n) { return { id: n.id, debut: n.debut, fin: n.fin, extrait: n.extrait, explication: n.explication, renvois: n.renvois, perdue: n.perdue }; })
      }));
    } catch (e) {}
  }
  function lireSecours() { try { return JSON.parse(localStorage.getItem(SECOURS) || 'null'); } catch (e) { return null; } }
  function effacerSecours() { clearTimeout(minuteurSecours); try { localStorage.removeItem(SECOURS); } catch (e) {} }
  function appliquerSecours(sec, base) {
    ['titre', 'artiste', 'intro', 'publie', 'paroles', 'temps'].forEach(function (k) { if (sec[k] !== undefined) t[k] = sec[k]; });
    t.notes = (sec.notes || []).map(function (n) { return Object.assign({ renvois: [] }, n); });
    t.base = base;
    if (!base && sec.id) t.id = sec.id; // jamais enregistré : on garde l'identifiant (et le son déjà envoyé, s'il y en a un)
    return sec.enCours;
  }
  function differe(sec, x) {
    return sec.titre !== x.titre || sec.artiste !== x.artiste || sec.intro !== x.intro || sec.publie !== x.publie ||
      (sec.enCours || sec.paroles) !== x.paroles || JSON.stringify(sec.temps) !== JSON.stringify(x.temps) ||
      JSON.stringify((sec.notes || []).map(function (n) { return [n.id, n.debut, n.fin, n.explication, n.renvois]; })) !==
      JSON.stringify(x.notes.map(function (n) { return [n.id, n.debut, n.fin, n.explication, n.renvois]; }));
  }
  function quitterSiModifie() {
    if (!t || !modifie) return true;
    return window.confirm('Des changements ne sont pas enregistrés.\nQuitter quand même ? Une copie reste sur cet appareil, elle te sera proposée à la réouverture.');
  }

  $('#barzNouveau').addEventListener('click', function () {
    if (!quitterSiModifie()) return;
    t = vide();
    var sec = lireSecours(), enCoursTexte = null;
    if (sec && !sec.base && (sec.paroles || sec.enCours || sec.titre) &&
        window.confirm('Un texte commencé et jamais enregistré est gardé sur cet appareil' + (sec.titre ? ' (« ' + sec.titre + ' »)' : '') + '.\nLe reprendre ?')) {
      enCoursTexte = appliquerSecours(sec, null);
    }
    afficherEditeur(enCoursTexte);
    if (enCoursTexte !== null) marquerModifie();
  });

  async function ouvrir(id) {
    if (!quitterSiModifie()) return;
    etat('');
    var x;
    try { x = (await S.api('barz/lire/' + id)).texte; }
    catch (err) {
      if (err.status === 401) { S.sortir('Mot de passe refusé, entre-le à nouveau.'); return; }
      window.alert(err.message); chargerIndex(); return;
    }
    t = depuisServeur(x);
    var sec = lireSecours(), enCoursTexte = null;
    if (sec && sec.id === id && differe(sec, x)) {
      var q = sec.base === x.maj
        ? 'Une version non enregistrée de ce texte est gardée sur cet appareil (' + new Date(sec.quand).toLocaleString('fr-FR') + ').\nLa reprendre ?'
        : 'Une version non enregistrée de ce texte est gardée sur cet appareil (' + new Date(sec.quand).toLocaleString('fr-FR') + '), mais le texte a été modifié ailleurs depuis.\nReprendre quand même ta version ? Elle remplacera l\'autre à l\'enregistrement.';
      if (window.confirm(q)) enCoursTexte = appliquerSecours(sec, x.maj);
    }
    afficherEditeur(enCoursTexte);
    if (enCoursTexte !== null) marquerModifie();
  }

  function afficherEditeur(enCoursTexte) {
    $('#barzAccueil').hidden = true;
    $('#barzEditeur').hidden = false;
    $('#barzTitre').value = t.titre;
    $('#barzArtiste').value = t.artiste;
    $('#barzIntro').value = t.intro;
    $('#barzParoles').value = enCoursTexte != null ? enCoursTexte : t.paroles;
    $('#barzCompteur').textContent = $('#barzParoles').value.length + ' / 20000';
    $('#barzPublie').checked = t.publie;
    noteOuverte = null; attente = null; deplacement = null;
    $('#barzNote').hidden = true;
    if (urlLocale) { URL.revokeObjectURL(urlLocale); urlLocale = ''; }
    if (urlCover) { URL.revokeObjectURL(urlCover); urlCover = ''; }
    audio.pause(); audio.removeAttribute('src'); audio.load();
    majDepotSon(); majDepotCover();
    modifie = false;
    etat('');
    choisirMode(t.paroles.trim() ? 'annoter' : 'ecrire');
    majFin();
    $('#barzEditeur').scrollIntoView({ block: 'start' });
    if (!t.titre) $('#barzTitre').focus();
  }

  $('#barzRetour').addEventListener('click', function () {
    if (!quitterSiModifie()) return;
    fermerEditeur();
  });
  function fermerEditeur() {
    audio.pause();
    t = null; modifie = false;
    $('#barzEditeur').hidden = true;
    $('#barzAccueil').hidden = false;
    etat('');
    chargerIndex();
  }

  $('#barzTitre').addEventListener('input', function () { t.titre = this.value.trim(); marquerModifie(); });
  $('#barzArtiste').addEventListener('input', function () { t.artiste = this.value.trim(); marquerModifie(); });
  $('#barzIntro').addEventListener('input', function () { t.intro = this.value; marquerModifie(); });
  $('#barzPublie').addEventListener('change', function () { t.publie = this.checked; marquerModifie(); });
  $('#barzParoles').addEventListener('input', function () {
    $('#barzCompteur').textContent = this.value.length + ' / 20000';
    marquerModifie();
  });

  /* ---------- Les paroles changent : les explications et le calage suivent ---------- */
  function chercher(n, texte, pres) {
    if (!n.extrait) { n.perdue = true; return; }
    var i = texte.indexOf(n.extrait), meilleur = -1, ecart = Infinity;
    while (i !== -1) {
      if (Math.abs(i - pres) < ecart) { ecart = Math.abs(i - pres); meilleur = i; }
      i = texte.indexOf(n.extrait, i + 1);
    }
    if (meilleur >= 0) { n.debut = meilleur; n.fin = meilleur + n.extrait.length; n.perdue = false; }
    else n.perdue = true;
  }
  function replacerNotes(ancien, nouveau) {
    // la zone modifiée : avant et après, le texte est identique
    var p = 0, max = Math.min(ancien.length, nouveau.length);
    while (p < max && ancien.charCodeAt(p) === nouveau.charCodeAt(p)) p++;
    var s = 0;
    while (s < max - p && ancien.charCodeAt(ancien.length - 1 - s) === nouveau.charCodeAt(nouveau.length - 1 - s)) s++;
    var finAncien = ancien.length - s, delta = nouveau.length - ancien.length;
    t.notes.forEach(function (n) {
      if (n.perdue) { chercher(n, nouveau, n.debut); return; }
      if (n.fin <= p) return;
      if (n.debut >= finAncien) { n.debut += delta; n.fin += delta; return; }
      chercher(n, nouveau, n.debut);
    });
    // deux passages qui se retrouvent l'un sur l'autre : le second est à replacer à la main
    var derniere = -1;
    t.notes.filter(function (n) { return !n.perdue; }).sort(function (a, b) { return a.debut - b.debut; }).forEach(function (n) {
      if (n.debut < derniere) n.perdue = true; else derniere = n.fin;
    });
  }
  function recaler(ancien, nouveau, temps) {
    if (!temps.length) return [];
    var A = ancien.split('\n'), N = nouveau.split('\n'), pris = {};
    // lignes identiques au début et à la fin : elles gardent leur moment (décalé si besoin)
    var p = 0, s = 0;
    while (p < A.length && p < N.length && A[p] === N[p]) p++;
    while (s < A.length - p && s < N.length - p && A[A.length - 1 - s] === N[N.length - 1 - s]) s++;
    var memeNombre = A.length - p - s === N.length - p - s;
    var sortie = N.map(function (ligne, i) {
      if (!ligne.trim()) return null;
      var j = i < p ? i : i >= N.length - s ? i - N.length + A.length : memeNombre ? i : -1;
      // une ligne corrigée sur place (même nombre de lignes) garde aussi son moment
      if (j >= 0 && temps[j] != null && !pris[j]) { pris[j] = 1; return temps[j]; }
      var meilleur = -1, ecart = Infinity;
      for (var j = 0; j < A.length; j++) {
        if (A[j] === ligne && temps[j] != null && !pris[j] && Math.abs(j - i) < ecart) { ecart = Math.abs(j - i); meilleur = j; }
      }
      if (meilleur < 0) return null;
      pris[meilleur] = 1;
      return temps[meilleur];
    });
    return sortie.some(function (v) { return v != null; }) ? sortie : [];
  }
  function appliquerParoles() {
    var champ = $('#barzParoles'), nouveau = B.nettoyer(champ.value);
    if (champ.value !== nouveau) champ.value = nouveau;
    if (nouveau === t.paroles) return;
    var ancien = t.paroles;
    replacerNotes(ancien, nouveau);
    t.temps = recaler(ancien, nouveau, t.temps);
    t.paroles = nouveau;
  }

  /* ---------- Étapes : écrire, expliquer, caler ---------- */
  var boutonsMode = Array.prototype.slice.call(document.querySelectorAll('.barz-modes [role="tab"]'));
  function choisirMode(m) {
    if (mode === 'ecrire' || m !== 'ecrire') appliquerParoles();
    mode = m;
    boutonsMode.forEach(function (b) {
      var actif = b.getAttribute('data-mode') === m;
      b.setAttribute('aria-selected', actif ? 'true' : 'false');
      b.tabIndex = actif ? 0 : -1;
    });
    $('#barzEcrire').hidden = m !== 'ecrire';
    $('#barzAnnoter').hidden = m !== 'annoter';
    $('#barzCaler').hidden = m !== 'caler';
    if (m === 'annoter') { rendreTexte(); listeNotes(); montrerOutils(); }
    else { fermerNote(true); viderAttente(true); deplacement = null; $('#barzOutils').hidden = true; }
    if (m === 'caler') preparerCalage(); else audio.pause();
  }
  boutonsMode.forEach(function (b) { b.addEventListener('click', function () { choisirMode(b.getAttribute('data-mode')); }); });
  clavierOnglets($('.barz-modes'), function (b) { choisirMode(b.getAttribute('data-mode')); });

  /* ---------- Expliquer : choisir un passage ---------- */
  var racine = $('#barzTexte');
  function rendreTexte() {
    if (!t.paroles.trim()) {
      racine.textContent = '';
      racine.appendChild(el('p', 'vide', 'Pas encore de paroles : commence par l\'étape 1, « Écrire ».'));
      return;
    }
    B.rendre(racine, t.paroles, t.notes, { actif: noteOuverte });
    Array.prototype.forEach.call(racine.querySelectorAll('.barre'), function (b) {
      b.tabIndex = 0;
      b.setAttribute('role', 'button');
    });
    marquerLignes();
  }
  // un passage : jamais à cheval sur un mot, jamais d'espace au bord
  function ajuster(a, b) {
    var p = t.paroles;
    while (a > 0 && a < p.length && MOT.test(p[a - 1]) && MOT.test(p[a])) a--;
    while (b < p.length && b > 0 && MOT.test(p[b - 1]) && MOT.test(p[b])) b++;
    while (a < b && /\s/.test(p[a])) a++;
    while (b > a && /\s/.test(p[b - 1])) b--;
    return b > a ? { debut: a, fin: b } : null;
  }
  function ligneDe(pos) {
    var L = B.lignes(t.paroles);
    for (var i = 0; i < L.length; i++) if (pos <= L[i].fin) return i;
    return L.length - 1;
  }
  function chevauche(z, sauf) {
    for (var i = 0; i < t.notes.length; i++) {
      var n = t.notes[i];
      if (!n.perdue && n.id !== sauf && n.debut < z.fin && n.fin > z.debut) return n;
    }
    return null;
  }
  function marquerLignes() {
    Array.prototype.forEach.call(racine.querySelectorAll('.ligne.choisie'), function (l) { l.classList.remove('choisie'); });
    if (!attente || !attente.parLignes) return;
    for (var i = attente.l1; i <= attente.l2; i++) {
      var l = racine.querySelector('.ligne[data-l="' + i + '"]');
      if (l) l.classList.add('choisie');
    }
  }
  function viderAttente(sansRendu) {
    attente = null;
    var sel = window.getSelection();
    if (sel && sel.rangeCount && racine.contains(sel.anchorNode)) sel.removeAllRanges();
    if (!sansRendu) { marquerLignes(); montrerOutils(); }
  }

  // sélection au doigt ou à la souris
  var minuteurSel = 0;
  document.addEventListener('selectionchange', function () { clearTimeout(minuteurSel); minuteurSel = setTimeout(lireSelection, 140); });
  function lireSelection() {
    if (!t || mode !== 'annoter') return;
    var sel = window.getSelection();
    if (!sel || !sel.rangeCount || sel.isCollapsed) return;
    var r = sel.getRangeAt(0);
    if (!racine.contains(r.commonAncestorContainer)) return;
    var a = B.position(racine, r.startContainer, r.startOffset), b = B.position(racine, r.endContainer, r.endOffset);
    if (a == null || b == null) return;
    var z = ajuster(Math.min(a, b), Math.max(a, b));
    if (!z) return;
    attente = { debut: z.debut, fin: z.fin, parLignes: false };
    marquerLignes();
    montrerOutils();
  }
  // toucher une ligne la prend ; toucher une autre ligne étend jusqu'à elle ; toucher dedans annule
  racine.addEventListener('click', function (e) {
    var sel = window.getSelection();
    if (sel && !sel.isCollapsed && racine.contains(sel.anchorNode)) return;
    var barre = e.target.closest('.barre');
    if (barre && !deplacement) { ouvrirNote(barre.getAttribute('data-a')); return; }
    var ligne = e.target.closest('.ligne');
    if (!ligne || ligne.classList.contains('vide')) return;
    var i = Number(ligne.getAttribute('data-l')), l1 = i, l2 = i;
    if (attente && attente.parLignes) {
      if (i >= attente.l1 && i <= attente.l2) { viderAttente(); return; }
      l1 = Math.min(attente.l1, i); l2 = Math.max(attente.l2, i);
    }
    var L = B.lignes(t.paroles), z = ajuster(L[l1].debut, L[l2].fin);
    if (!z) return;
    attente = { debut: z.debut, fin: z.fin, parLignes: true, l1: l1, l2: l2 };
    marquerLignes();
    montrerOutils();
  });
  racine.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('barre')) { e.preventDefault(); ouvrirNote(e.target.getAttribute('data-a')); }
  });
  // survol : toutes les lignes d'un même passage s'éclairent ensemble
  racine.addEventListener('mouseover', function (e) { survol(e.target.closest('.barre')); });
  racine.addEventListener('mouseleave', function () { survol(null); });
  function survol(b) {
    Array.prototype.forEach.call(racine.querySelectorAll('.barre.survol'), function (x) { x.classList.remove('survol'); });
    if (b) Array.prototype.forEach.call(racine.querySelectorAll('.barre[data-a="' + b.getAttribute('data-a') + '"]'), function (x) { x.classList.add('survol'); });
  }

  function montrerOutils() {
    var o = $('#barzOutils'), texte = $('#barzOutilsTexte'), bouton = $('#barzExpliquer');
    if (!t || mode !== 'annoter' || (!attente && !deplacement)) { o.hidden = true; return; }
    o.hidden = false;
    var d = deplacement ? trouver(deplacement) : null;
    texte.classList.remove('erreur');
    if (!attente) {
      texte.textContent = 'Sélectionne le nouvel endroit de « ' + B.extrait(d.extrait, { debut: 0, fin: d.extrait.length }, 50) + ' ».';
      bouton.hidden = true; $('#barzLignes').hidden = true;
      return;
    }
    var c = chevauche(attente, deplacement);
    bouton.hidden = false;
    bouton.textContent = deplacement ? 'déplacer ici' : 'expliquer';
    bouton.disabled = !!c;
    $('#barzLignes').hidden = !!attente.parLignes;
    if (c) {
      texte.textContent = 'Ce passage touche une explication qui existe déjà (« ' + B.extrait(t.paroles, c, 40) + ' »). Ouvre-la pour la modifier, ou choisis un autre passage.';
      texte.classList.add('erreur');
    } else texte.textContent = '« ' + B.extrait(t.paroles, attente, 140) + ' »';
  }
  $('#barzLignes').addEventListener('click', function () {
    if (!attente) return;
    var l1 = ligneDe(attente.debut), l2 = ligneDe(Math.max(attente.debut, attente.fin - 1));
    var L = B.lignes(t.paroles), z = ajuster(L[l1].debut, L[l2].fin);
    if (!z) return;
    viderAttente(true);
    attente = { debut: z.debut, fin: z.fin, parLignes: true, l1: l1, l2: l2 };
    marquerLignes();
    montrerOutils();
  });
  $('#barzAnnuler').addEventListener('click', function () {
    var d = deplacement;
    deplacement = null;
    viderAttente();
    if (d) ouvrirNote(d);
  });
  $('#barzExpliquer').addEventListener('click', function () {
    if (!attente || chevauche(attente, deplacement)) return;
    var n;
    if (deplacement) {
      n = trouver(deplacement);
      deplacement = null;
      if (!n) { viderAttente(); return; }
      n.debut = attente.debut; n.fin = attente.fin; n.extrait = t.paroles.slice(n.debut, n.fin); n.perdue = false;
      marquerModifie();
    } else {
      n = { id: 'n' + aleatoire(9), debut: attente.debut, fin: attente.fin, extrait: t.paroles.slice(attente.debut, attente.fin), explication: '', renvois: [], perdue: false, neuve: true };
      t.notes.push(n);
    }
    viderAttente(true);
    ouvrirNote(n.id);
  });

  /* ---------- Une explication ---------- */
  var panneau = $('#barzNote'), champNote = $('#barzExplication');
  function ouvrirNote(id) {
    var n = trouver(id);
    if (!n) return;
    if (noteOuverte && noteOuverte !== id) nettoyerNeuve(noteOuverte);
    noteOuverte = id;
    viderAttente(true);
    deplacement = null;
    $('#barzNoteCitation').textContent = n.perdue ? n.extrait : t.paroles.slice(n.debut, n.fin);
    $('#barzNotePerdue').hidden = !n.perdue;
    panneau.classList.toggle('perdue', !!n.perdue);
    champNote.value = n.explication;
    $('#barzCompteurNote').textContent = n.explication.length + ' / 3000';
    puces(n);
    optionsRenvois(n);
    panneau.hidden = false;
    rendreTexte();
    listeNotes();
    montrerOutils();
    var morceau = racine.querySelector('.barre[data-a="' + id + '"]');
    if (morceau && window.matchMedia('(max-width: 860px)').matches) {
      window.scrollTo({ top: morceau.getBoundingClientRect().top + window.scrollY - 90, behavior: 'smooth' });
    }
    if (n.neuve) champNote.focus({ preventScroll: true });
    else $('#barzNoteTitre').focus({ preventScroll: true });
  }
  function nettoyerNeuve(id) {
    var n = trouver(id);
    if (!n || !n.neuve) return;
    if (!n.explication.trim()) t.notes = t.notes.filter(function (x) { return x !== n; });
    else delete n.neuve;
  }
  function fermerNote(sansRendu) {
    if (!noteOuverte) return;
    var id = noteOuverte;
    noteOuverte = null;
    nettoyerNeuve(id);
    panneau.hidden = true;
    if (!sansRendu) {
      rendreTexte(); listeNotes();
      var morceau = racine.querySelector('.barre[data-a="' + id + '"]');
      if (morceau) morceau.focus({ preventScroll: true });
    }
  }
  $('#barzNoteFermer').addEventListener('click', function () { fermerNote(); });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !t || mode !== 'annoter') return;
    if (deplacement || attente) { $('#barzAnnuler').click(); return; }
    if (noteOuverte) fermerNote();
  });
  champNote.addEventListener('input', function () {
    var n = trouver(noteOuverte);
    if (!n) return;
    n.explication = champNote.value;
    $('#barzCompteurNote').textContent = n.explication.length + ' / 3000';
    marquerModifie();
    listeNotes();
  });
  $('#barzDeplacer').addEventListener('click', function () {
    var n = trouver(noteOuverte);
    if (!n) return;
    deplacement = n.id;
    noteOuverte = null;
    panneau.hidden = true;
    rendreTexte(); listeNotes();
    montrerOutils();
  });
  $('#barzSupprimerNote').addEventListener('click', function () {
    var n = trouver(noteOuverte);
    if (!n) return;
    if (n.explication.trim() && !window.confirm('Supprimer cette explication ?')) return;
    t.notes = t.notes.filter(function (x) { return x !== n; });
    t.notes.forEach(function (x) { x.renvois = x.renvois.filter(function (r) { return !((r.texte === '@' || r.texte === t.id) && r.note === n.id); }); });
    noteOuverte = null;
    panneau.hidden = true;
    marquerModifie();
    rendreTexte(); listeNotes();
  });

  /* ---------- Renvois ---------- */
  function libelleRenvoi(r) {
    if (r.texte === '@' || r.texte === t.id) {
      if (!r.note) return { texte: 'ce texte en entier' };
      var x = trouver(r.note);
      return x ? { texte: 'ici, « ' + B.extrait(x.perdue ? x.extrait : t.paroles, x.perdue ? { debut: 0, fin: x.extrait.length } : x, 50) + ' »' } : { texte: 'passage supprimé', perdu: true };
    }
    var e = index.find(function (y) { return y.id === r.texte; });
    if (!e) return { texte: 'texte supprimé', perdu: true };
    if (!r.note) return { texte: e.titre + ', le texte entier' + (e.publie ? '' : ' (brouillon)') };
    var y = e.notes.find(function (z) { return z.id === r.note; });
    return y ? { texte: e.titre + ', « ' + y.extrait + ' »' + (e.publie ? '' : ' (brouillon)') } : { texte: e.titre + ', passage supprimé', perdu: true };
  }
  function puces(n) {
    var ul = $('#barzRenvois');
    ul.textContent = '';
    if (!n.renvois.length) {
      ul.appendChild(el('li', 'vide', 'Aucun. Un renvoi envoie le lecteur vers un autre passage, de ce son ou d\'un autre, ou vers un autre texte.'));
      return;
    }
    n.renvois.forEach(function (r) {
      var li = document.createElement('li'), lib = libelleRenvoi(r);
      li.appendChild(el('span', lib.perdu ? 'perdu' : '', lib.texte));
      var x = el('button', 'barz-puce-retirer', 'retirer');
      x.type = 'button';
      x.setAttribute('aria-label', 'retirer le renvoi : ' + lib.texte);
      x.addEventListener('click', function () {
        n.renvois = n.renvois.filter(function (y) { return y !== r; });
        puces(n); marquerModifie(); listeNotes();
      });
      li.appendChild(x);
      ul.appendChild(li);
    });
  }
  function optionsRenvois(n) {
    if (!n) return;
    var sel = $('#barzChoixRenvoi');
    sel.textContent = '';
    sel.appendChild(new Option('choisir un passage ou un texte', ''));
    var ici = document.createElement('optgroup');
    ici.label = 'Ce texte';
    t.notes.filter(function (x) { return x !== n && !x.perdue && x.explication.trim(); })
      .sort(function (a, b) { return a.debut - b.debut; })
      .forEach(function (x) { ici.appendChild(new Option('« ' + B.extrait(t.paroles, x, 60) + ' »', '@|' + x.id)); });
    if (ici.children.length) sel.appendChild(ici);
    index.filter(function (e) { return e.id !== t.id; })
      .sort(function (a, b) { return a.titre.localeCompare(b.titre, 'fr'); })
      .forEach(function (e) {
        var g = document.createElement('optgroup');
        g.label = e.titre + (e.publie ? '' : ' (brouillon)');
        g.appendChild(new Option('le texte entier', e.id + '|'));
        e.notes.forEach(function (x) { g.appendChild(new Option('« ' + x.extrait + ' »', e.id + '|' + x.id)); });
        sel.appendChild(g);
      });
  }
  $('#barzAjouterRenvoi').addEventListener('click', function () {
    var n = trouver(noteOuverte), v = $('#barzChoixRenvoi').value;
    if (!n || !v) return;
    var p = v.split('|'), r = { texte: p[0], note: p[1] || '' };
    var meme = function (y) { return (y.texte === r.texte || ((y.texte === '@' || y.texte === t.id) && (r.texte === '@' || r.texte === t.id))) && y.note === r.note; };
    if (n.renvois.some(meme)) { $('#barzChoixRenvoi').value = ''; return; }
    if (n.renvois.length >= 8) { window.alert('8 renvois au plus par explication.'); return; }
    n.renvois.push(r);
    $('#barzChoixRenvoi').value = '';
    puces(n); marquerModifie(); listeNotes();
  });

  /* ---------- La liste des explications du texte ---------- */
  function listeNotes() {
    var ol = $('#barzNotes');
    ol.textContent = '';
    $('#barzNb').textContent = t.notes.length;
    t.notes.slice().sort(function (a, b) { return (b.perdue ? 1 : 0) - (a.perdue ? 1 : 0) || a.debut - b.debut; }).forEach(function (n) {
      var li = el('li', (n.perdue ? 'perdue' : '') + (n.id === noteOuverte ? ' actif' : ''));
      var b = el('button');
      b.type = 'button';
      var source = n.perdue ? n.extrait : t.paroles, zone = n.perdue ? { debut: 0, fin: n.extrait.length } : n;
      b.appendChild(el('span', 'barz-n-extrait', '« ' + B.extrait(source, zone, 70) + ' »'));
      var resume = n.perdue ? 'passage perdu après une correction : à replacer' : n.explication.trim() ? B.extrait(n.explication, { debut: 0, fin: n.explication.length }, 120) : 'explication vide';
      if (!n.perdue && n.renvois.length) resume += ' (' + plusieurs(n.renvois.length, 'renvoi') + ')';
      b.appendChild(el('span', 'barz-n-texte', resume));
      b.addEventListener('click', function () {
        ouvrirNote(n.id);
        var m = racine.querySelector('.barre[data-a="' + n.id + '"]');
        if (m) window.scrollTo({ top: m.getBoundingClientRect().top + window.scrollY - 120, behavior: 'smooth' });
      });
      li.appendChild(b);
      ol.appendChild(li);
    });
  }

  /* ---------- Le son et la cover ---------- */
  var audio = $('#barzAudio');
  function majDepotSon() {
    var info = $('#barzInfoSon'), plein = true;
    if (t.son.nouveau) info.textContent = t.son.nouveau.fichier.name + '\n' + S.minutes(t.son.nouveau.duree) + ', ' + S.mo(t.son.nouveau.fichier.size) + '\nil part à l\'enregistrement';
    else if (t.son.serveur && !t.son.enlever) info.textContent = 'en ligne, ' + S.minutes(t.son.serveur.duree) + '\nappuie pour le remplacer';
    else { plein = false; info.textContent = t.son.enlever ? 'Le son sera enlevé à l\'enregistrement.\nAppuie pour en mettre un autre.' : 'MP3, 48 Mo au plus. Facultatif : on l\'écoute en lisant.'; }
    $('#barzDepotSon').classList.toggle('plein', plein);
    $('#barzEnleverSon').hidden = !plein;
  }
  async function choisirSon(f) {
    var info = $('#barzInfoSon'), jeton = ++jetonSon;
    if (!f) return;
    if (!/\.(mp3|m4a)$/i.test(f.name) && !/^audio\/(mpeg|mp3|mp4|x-m4a|aac)$/.test(f.type)) { info.textContent = 'Ce fichier n\'est pas un MP3.'; return; }
    if (f.size > MAX_SON) { info.textContent = 'Trop lourd (' + S.mo(f.size) + ') : 48 Mo au plus.'; return; }
    info.textContent = 'lecture du fichier ...';
    var duree = await S.dureeExacte(f) || await S.dureeAnnoncee(f);
    if (jeton !== jetonSon || !t) return;
    if (!duree) { info.textContent = 'Impossible de lire ce fichier. Exporte-le en MP3 et réessaie.'; return; }
    if (t.temps.length && !window.confirm('Les lignes sont calées sur l\'ancien son.\nGarder ce calage avec le nouveau fichier ? (Non : il est effacé, tu pourras recaler.)')) t.temps = [];
    t.son.nouveau = { fichier: f, duree: duree };
    t.son.envoye = null;
    t.son.enlever = false;
    if (urlLocale) { audio.pause(); URL.revokeObjectURL(urlLocale); urlLocale = ''; }
    majDepotSon();
    marquerModifie();
    if (mode === 'caler') preparerCalage();
  }
  $('#barzFichierSon').addEventListener('change', function () { var f = this.files[0]; this.value = ''; choisirSon(f); });
  $('#barzEnleverSon').addEventListener('click', function () {
    if (t.son.nouveau) { t.son.nouveau = null; t.son.envoye = null; if (urlLocale) { audio.pause(); URL.revokeObjectURL(urlLocale); urlLocale = ''; } }
    else if (t.son.serveur) {
      if (!window.confirm('Enlever le son de ce texte ?' + (t.temps.length ? '\nLe calage des lignes partira avec.' : ''))) return;
      t.son.enlever = true;
    }
    majDepotSon();
    marquerModifie();
    if (mode === 'caler') preparerCalage();
  });

  function majDepotCover() {
    var img = $('#barzApercuCover'), info = $('#barzInfoCover'), url = '';
    if (t.pochette.nouvelle) url = urlCover;
    else if (t.pochette.serveur && !t.pochette.enlever) url = t.pochette.serveur.url;
    if (url) { img.src = url; img.hidden = false; } else { img.hidden = true; img.removeAttribute('src'); }
    info.textContent = t.pochette.nouvelle ? 'prête, elle part à l\'enregistrement' : url ? 'appuie pour la changer' : t.pochette.enlever ? 'La cover sera enlevée à l\'enregistrement.' : 'JPG ou PNG, carrée si possible.';
    $('#barzDepotCover').classList.toggle('plein', !!url);
    $('#barzEnleverCover').hidden = !url;
  }
  $('#barzFichierCover').addEventListener('change', async function () {
    var f = this.files[0], jeton = ++jetonCover;
    this.value = '';
    if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { $('#barzInfoCover').textContent = 'JPG ou PNG seulement.'; return; }
    $('#barzInfoCover').textContent = 'préparation ...';
    try {
      var b = await S.reduire(f);
      if (jeton !== jetonCover || !t) return;
      if (urlCover) URL.revokeObjectURL(urlCover);
      urlCover = URL.createObjectURL(b);
      t.pochette.nouvelle = b; t.pochette.envoyee = null; t.pochette.enlever = false;
      majDepotCover();
      marquerModifie();
    } catch (e) { $('#barzInfoCover').textContent = 'Image illisible, essaie un JPG.'; }
  });
  $('#barzEnleverCover').addEventListener('click', function () {
    if (t.pochette.nouvelle) { t.pochette.nouvelle = null; t.pochette.envoyee = null; }
    else t.pochette.enlever = true;
    majDepotCover();
    marquerModifie();
  });
  ['#barzDepotSon', '#barzDepotCover'].forEach(function (sel) {
    var d = $(sel);
    d.addEventListener('dragenter', function () { d.classList.add('survol'); });
    ['dragleave', 'drop'].forEach(function (ev) { d.addEventListener(ev, function () { d.classList.remove('survol'); }); });
  });

  /* ---------- Caler les lignes sur le son ---------- */
  var prochaine = 0;
  function sourceAudio() {
    if (t.son.nouveau) { if (!urlLocale) urlLocale = URL.createObjectURL(t.son.nouveau.fichier); return urlLocale; }
    if (t.son.serveur && !t.son.enlever) return t.son.serveur.url;
    return '';
  }
  function lignesTexte() { return t.paroles.split('\n'); }
  function suivante(i) {
    var L = lignesTexte();
    for (var j = i + 1; j < L.length; j++) if (L[j].trim()) return j;
    return L.length;
  }
  function preparerCalage() {
    var src = sourceAudio();
    $('#barzSansSon').hidden = !!src;
    $('#barzCalage').hidden = !src;
    $('#barzAideCaler').hidden = !src;
    if (!src) { audio.pause(); return; }
    if (!t.paroles.trim()) { $('#barzSansSon').hidden = false; $('#barzSansSon').textContent = 'Écris d\'abord les paroles (étape 1).'; $('#barzCalage').hidden = true; return; }
    $('#barzSansSon').textContent = 'Ajoute d\'abord le MP3, plus haut.';
    if (audio.getAttribute('src') !== src) audio.src = src;
    // la première ligne pas encore calée
    var L = lignesTexte();
    prochaine = L.length;
    for (var i = 0; i < L.length; i++) if (L[i].trim() && (t.temps[i] == null)) { prochaine = i; break; }
    if (prochaine === L.length) prochaine = suivante(-1);
    listeCalage();
  }
  function tempsLibelle(v) { return v == null ? '--:--' : B.minutes(v) + ',' + Math.floor((v % 1) * 10 + 1e-6); }
  function listeCalage() {
    var ol = $('#barzLignesCalage');
    ol.textContent = '';
    lignesTexte().forEach(function (l, i) {
      if (!l.trim()) return;
      var li = el('li');
      li.setAttribute('data-l', i);
      var b = el('button');
      b.type = 'button';
      b.appendChild(el('span', 'barz-t', tempsLibelle(t.temps[i])));
      b.appendChild(el('span', 'barz-l', l));
      b.addEventListener('click', function () {
        prochaine = i;
        if (t.temps[i] != null) audio.currentTime = Math.max(0, t.temps[i] - 0.4);
        majCalage();
      });
      li.appendChild(b);
      ol.appendChild(li);
    });
    majCalage();
  }
  function ligneJouee(temps) {
    var meilleure = -1, tm = -1;
    t.temps.forEach(function (v, i) { if (v != null && v <= temps + 0.05 && v >= tm) { tm = v; meilleure = i; } });
    return meilleure;
  }
  function majCalage() {
    if (!t || mode !== 'caler') return;
    var joue = audio.currentTime > 0 || !audio.paused ? ligneJouee(audio.currentTime) : -1;
    Array.prototype.forEach.call($('#barzLignesCalage').children, function (li) {
      var i = Number(li.getAttribute('data-l'));
      li.classList.toggle('prochaine', i === prochaine);
      li.classList.toggle('en-cours', i === joue);
      li.classList.toggle('calee', t.temps[i] != null);
    });
    var L = lignesTexte();
    $('#barzProchaine').textContent = prochaine < L.length ? ' : ' + B.extrait(L[prochaine], { debut: 0, fin: L[prochaine].length }, 46) : '';
    $('#barzTop').disabled = prochaine >= L.length;
  }
  function top() {
    var L = lignesTexte();
    if (prochaine >= L.length) return;
    if (t.temps.length !== L.length) t.temps = L.map(function () { return null; });
    t.temps[prochaine] = Math.round(audio.currentTime * 100) / 100;
    var li = $('#barzLignesCalage').querySelector('li[data-l="' + prochaine + '"] .barz-t');
    if (li) li.textContent = tempsLibelle(t.temps[prochaine]);
    prochaine = suivante(prochaine);
    marquerModifie();
    majCalage();
    var p = $('#barzLignesCalage').querySelector('li.prochaine');
    if (p) p.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  $('#barzTop').addEventListener('click', top);
  $('#barzReculer').addEventListener('click', function () { audio.currentTime = Math.max(0, audio.currentTime - 3); });
  $('#barzEffacerCalage').addEventListener('click', function () {
    if (!t.temps.length || !window.confirm('Effacer tout le calage de ce texte ?')) return;
    t.temps = [];
    marquerModifie();
    preparerCalage();
  });
  audio.addEventListener('timeupdate', majCalage);
  audio.addEventListener('seeked', majCalage);
  // Entrée : la ligne suivante commence ; Espace : lecture ou pause (jamais un autre bouton par erreur)
  document.addEventListener('keydown', function (e) {
    if (!t || mode !== 'caler' || $('#barzCalage').hidden || e.metaKey || e.ctrlKey || e.altKey) return;
    var c = e.target;
    if (!(c === document.body || c === audio || $('#barzLignesCalage').contains(c))) return;
    if (e.key === 'Enter') { e.preventDefault(); top(); }
    else if (e.key === ' ' && c !== audio) { e.preventDefault(); if (audio.paused) audio.play(); else audio.pause(); }
  });
  ['#barzTop', '#barzReculer'].forEach(function (sel) { $(sel).addEventListener('mousedown', function (e) { e.preventDefault(); }); });

  /* ---------- Enregistrer ---------- */
  function barre(part) { $('#barzBarre').style.transform = 'scaleX(' + Math.max(0, Math.min(1, part)).toFixed(3) + ')'; }
  function majFin() {
    if (!t) return;
    var voir = $('#barzVoir');
    voir.hidden = !(t.base && t.publie);
    voir.href = '/barz/#' + (t.id || '');
    voir.textContent = modifie ? 'voir sur la page (version enregistrée)' : 'voir sur la page';
    $('#barzSupprimerTexte').hidden = !t.base;
    $('#barzEnregistrer').textContent = modifie || !t.base ? (t.publie ? 'Enregistrer et publier' : 'Enregistrer le brouillon') : 'Enregistré';
  }
  $('#barzEnregistrer').addEventListener('click', enregistrer);
  async function enregistrer() {
    if (enCours || !t) return;
    appliquerParoles();
    if (mode === 'annoter') { rendreTexte(); listeNotes(); }
    t.titre = $('#barzTitre').value.trim();
    t.artiste = $('#barzArtiste').value.trim();
    t.intro = $('#barzIntro').value;
    if (!t.titre) { etat('Il manque le titre.', 'erreur'); $('#barzTitre').focus(); return; }
    if (t.paroles.length > 20000) { etat('Paroles trop longues : 20000 caractères au plus.', 'erreur'); return; }
    if (t.publie && !t.paroles.trim()) { etat('Un texte sans paroles ne peut pas être publié. Décoche « publié » ou écris les paroles.', 'erreur'); return; }
    if (noteOuverte) nettoyerNeuve(noteOuverte);
    var perdues = t.notes.filter(function (n) { return n.perdue; });
    if (perdues.length) {
      etat(plusieurs(perdues.length, 'explication') + ' n\'' + (perdues.length > 1 ? 'ont' : 'a') + ' plus de passage après tes corrections. Replace-' + (perdues.length > 1 ? 'les' : 'la') + ' (bouton « déplacer le passage ») ou supprime-' + (perdues.length > 1 ? 'les' : 'la') + ' avant d\'enregistrer.', 'erreur');
      choisirMode('annoter'); ouvrirNote(perdues[0].id); return;
    }
    var vides = t.notes.filter(function (n) { return !n.explication.trim(); });
    if (vides.length) { etat('Une explication est vide : écris-la ou supprime-la.', 'erreur'); choisirMode('annoter'); ouvrirNote(vides[0].id); return; }

    if (!t.id) t.id = S.identifiant(t.titre); // fixé dès maintenant : un nouvel essai réutilise ce qui est déjà envoyé
    var id = t.id;
    var etapes = 1 + (t.son.nouveau && !(t.son.envoye && t.son.envoye.id === id) ? Math.ceil(t.son.nouveau.fichier.size / S.TRANCHE) : 0) + (t.pochette.nouvelle && !(t.pochette.envoyee && t.pochette.envoyee.id === id) ? 1 : 0);
    var faites = 0;
    enCours = true;
    $('#barzEnregistrer').disabled = true;
    $('#barzProgression').hidden = false;
    barre(0.02);
    try {
      var son = 'garder';
      if (t.son.nouveau) {
        if (!(t.son.envoye && t.son.envoye.id === id)) {
          var f = t.son.nouveau.fichier, n = Math.ceil(f.size / S.TRANCHE), v = aleatoire(10);
          for (let i = 0; i < n; i++) {
            etat(n > 1 ? 'envoi du son, partie ' + (i + 1) + ' sur ' + n + ' ...' : 'envoi du son ...');
            await S.avecReprise(function () {
              return S.api('barz/son/' + id + '/' + v + '/' + i, { method: 'PUT', headers: { 'content-type': 'application/octet-stream' }, body: f.slice(i * S.TRANCHE, Math.min(f.size, (i + 1) * S.TRANCHE)) });
            });
            barre(++faites / etapes);
          }
          t.son.envoye = { id: id, v: v, taille: f.size, tranches: n, duree: t.son.nouveau.duree };
        }
        son = { v: t.son.envoye.v, taille: t.son.envoye.taille, tranches: t.son.envoye.tranches, duree: t.son.envoye.duree };
      } else if (t.son.enlever) son = null;

      var pochette = 'garder';
      if (t.pochette.nouvelle) {
        if (!(t.pochette.envoyee && t.pochette.envoyee.id === id)) {
          etat('envoi de la cover ...');
          var vc = aleatoire(10), blob = t.pochette.nouvelle;
          await S.avecReprise(function () { return S.api('barz/pochette/' + id + '/' + vc, { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: blob }); });
          t.pochette.envoyee = { id: id, v: vc };
          barre(++faites / etapes);
        }
        pochette = { v: t.pochette.envoyee.v };
      } else if (t.pochette.enlever) pochette = null;

      etat('enregistrement ...');
      var corps = {
        id: id, base: t.base || undefined, titre: t.titre, artiste: t.artiste, intro: t.intro, paroles: t.paroles,
        publie: t.publie, son: son, pochette: pochette, temps: t.temps,
        notes: t.notes.map(function (n) {
          return { id: n.id, debut: n.debut, fin: n.fin, explication: n.explication, renvois: n.renvois.map(function (r) { return { texte: r.texte === '@' ? id : r.texte, note: r.note }; }) };
        })
      };
      var d = await S.api('barz/enregistrer', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corps) });
      barre(1);
      var x = d.texte;
      t.id = x.id; t.base = x.maj; t.temps = x.temps;
      t.notes.forEach(function (n) { n.renvois.forEach(function (r) { if (r.texte === '@') r.texte = x.id; }); });
      t.son = { serveur: x.son ? { v: x.son.v, duree: x.son.duree, taille: x.son.taille, url: x.sonUrl } : null, nouveau: null, envoye: null, enlever: false };
      t.pochette = { serveur: x.pochette ? { v: x.pochette, url: x.pochetteUrl } : null, nouvelle: null, envoyee: null, enlever: false };
      modifie = false;
      effacerSecours();
      majDepotSon(); majDepotCover(); majFin();
      etat(t.publie ? '« ' + t.titre + ' » est en ligne sur la page BARZ GEGNUS.' : '« ' + t.titre + ' » est enregistré en brouillon. Coche « publié » quand il est prêt.', 'ok');
      chargerIndex();
    } catch (err) {
      if (err.status === 401) { ecrireSecours(); S.sortir('Mot de passe refusé, entre-le à nouveau. Ton texte est gardé sur cet appareil.'); return; }
      etat(err.message + (err.status === 409 || err.status === 400 ? '' : '\nRien n\'est perdu : réessaie.'), 'erreur');
    } finally {
      enCours = false;
      $('#barzEnregistrer').disabled = false;
      setTimeout(function () { if (!enCours) $('#barzProgression').hidden = true; }, 1500);
    }
  }
  $('#barzSupprimerTexte').addEventListener('click', async function () {
    if (!t || !t.base) return;
    var e = index.find(function (y) { return y.id === t.id; }) || { id: t.id, titre: t.titre };
    if (await supprimer(e, null)) { modifie = false; effacerSecours(); fermerEditeur(); }
  });
  window.addEventListener('beforeunload', function (e) {
    if (t && (modifie || enCours)) { ecrireSecours(); e.preventDefault(); e.returnValue = ''; }
  });
})();
