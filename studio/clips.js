/* Studio, onglet Clips : la section « Pièces à conviction » du site.
   On colle un lien YouTube, le titre et la vignette viennent tout seuls. */
(function () {
  'use strict';
  var S = window.STUDIO;
  if (!S || !document.getElementById('ongletClips')) return;
  function $(s) { return document.querySelector(s); }
  var el = S.element;
  var apercu = null, demande = 0, attente = null, charge = false, enEdition = false;
  function etat(texte, classe) { S.etat($('#clipEtat'), texte, classe); }
  function envoyer(chemin, corps) { return S.api('clips/' + chemin, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corps) }); }
  function jour(iso) { return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }); }
  function rate(err, dire) {
    if (err.status === 401) S.sortir('Mot de passe refusé, entre-le à nouveau.');
    else (dire || etat)(err.message, 'erreur');
  }

  /* ---------- Ajouter ---------- */
  function fermerApercu() { apercu = null; $('#clipFiche').hidden = true; }
  async function regarder() {
    var lien = $('#clipLien').value.trim(), moi = ++demande;
    fermerApercu();
    if (!lien) { etat(''); return; }
    etat('je regarde la vidéo ...');
    try {
      var d = await envoyer('apercu', { lien: lien });
      if (moi !== demande) return; // un autre lien a été collé entre-temps
      apercu = d;
      $('#clipVignette').src = d.vignette;
      $('#clipTitre').value = d.titre;
      $('#clipInfo').value = /freestyle/i.test(d.titreYoutube) ? 'freestyle' : 'clip';
      $('#clipSource').textContent = d.titreYoutube ? 'Sur YouTube : ' + d.titreYoutube + (d.chaine ? ', chaîne ' + d.chaine : '') : 'YouTube n\'a pas répondu : écris le titre toi-même.';
      $('#clipFiche').hidden = false;
      etat('');
    } catch (err) { if (moi === demande) rate(err); }
  }
  $('#clipLien').addEventListener('input', function () {
    clearTimeout(attente);
    attente = setTimeout(regarder, 450);
  });
  $('#clipAjout').addEventListener('submit', async function (e) {
    e.preventDefault();
    if (!apercu) { clearTimeout(attente); regarder(); return; }
    var titre = $('#clipTitre').value.trim(), b = $('#clipAjouter');
    if (!titre) { etat('Il manque le titre.', 'erreur'); $('#clipTitre').focus(); return; }
    b.disabled = true;
    etat('ajout sur le site ...');
    try {
      await envoyer('ajouter', { lien: apercu.id, titre: titre, info: $('#clipInfo').value.trim() });
      $('#clipLien').value = '';
      fermerApercu();
      etat('« ' + titre + ' » est sur le site, dans les pièces à conviction.', 'ok');
      charger();
    } catch (err) { rate(err); }
    finally { b.disabled = false; }
  });

  /* ---------- La liste ---------- */
  function vignette(c) {
    var v;
    if (c.image) { v = el('img', 'vignette'); v.src = c.image; v.alt = ''; v.loading = 'lazy'; } else v = el('span', 'vignette vignette-vide', 'DBV');
    return v;
  }
  function numeroter() {
    Array.prototype.forEach.call($('#clipListe').children, function (li, i) { li.querySelector('.numero').textContent = (i < 9 ? '0' : '') + (i + 1); });
  }
  function ligne(c) {
    var li = el('li');
    li.dataset.id = c.id;
    var p = el('button', 'poignee');
    p.type = 'button';
    p.setAttribute('aria-label', 'Déplacer « ' + c.titre + ' » : flèches haut et bas');
    p.appendChild(el('i')); p.appendChild(el('span', 'numero'));
    var infos = el('span', 'infos', c.info || 'clip');
    var lien = el('a', '', 'voir sur YouTube');
    lien.href = 'https://www.youtube.com/watch?v=' + c.id; lien.target = '_blank'; lien.rel = 'noopener';
    infos.appendChild(document.createTextNode(', ')); infos.appendChild(lien);
    var actes = el('span', 'actes'), mod = el('button', 'modifier', 'modifier'), ret = el('button', 'retirer', 'retirer');
    mod.type = ret.type = 'button';
    mod.addEventListener('click', function () { editer(li, c); });
    ret.addEventListener('click', async function () {
      if (!window.confirm('Retirer « ' + c.titre + ' » du site ?\nIl reste 30 jours dans la corbeille : tu pourras le remettre.')) return;
      ret.disabled = true; ret.textContent = '...';
      try { await envoyer('retirer', { id: c.id }); charger(); }
      catch (err) { ret.disabled = false; ret.textContent = 'retirer'; rate(err, window.alert); }
    });
    actes.appendChild(mod); actes.appendChild(ret);
    [p, vignette(c), el('span', 'titre', c.titre), infos, actes].forEach(function (n) { li.appendChild(n); });
    return li;
  }
  function editer(li, c) {
    if (enEdition) return;
    enEdition = true;
    var f = el('form', 'clip-edition'), image = null;
    function champ(nom, valeur, max) {
      var l = el('label', 'champ', nom), i = el('input');
      i.type = 'text'; i.value = valeur; i.maxLength = max; l.appendChild(i); f.appendChild(l);
      return i;
    }
    var t = champ('Titre', c.titre, 60), n = champ('Ce que c\'est', c.info, 40);
    n.setAttribute('list', 'clipGenres');
    var li2 = el('label', 'clip-image', 'changer l\'image'), fi = el('input');
    fi.type = 'file'; fi.accept = 'image/jpeg,image/png,image/webp';
    li2.appendChild(fi); f.appendChild(li2);
    var ok = el('button', 'bouton', 'Enregistrer'), non = el('button', 'annuler', 'annuler'), dit = el('p', 'etat');
    ok.type = 'submit'; non.type = 'button';
    f.appendChild(ok); f.appendChild(non); f.appendChild(dit);
    li.classList.add('ouverte');
    li.appendChild(f);
    t.focus();
    function fermer() { enEdition = false; f.remove(); li.classList.remove('ouverte'); }
    fi.addEventListener('change', async function () {
      image = null;
      if (!fi.files[0]) return;
      try { image = await panoramique(fi.files[0]); S.etat(dit, 'image prête', 'ok'); }
      catch (err) { S.etat(dit, 'Image illisible, essaie un JPG.', 'erreur'); }
    });
    non.addEventListener('click', fermer);
    f.addEventListener('keydown', function (e) { if (e.key === 'Escape') fermer(); });
    f.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (!t.value.trim()) { S.etat(dit, 'Il manque le titre.', 'erreur'); return; }
      ok.disabled = true; S.etat(dit, 'enregistrement ...');
      try {
        if (image) await S.api('clips/image/' + c.id, { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: image });
        await envoyer('modifier', { id: c.id, titre: t.value.trim(), info: n.value.trim() });
        fermer();
        charger();
      } catch (err) { ok.disabled = false; rate(err, function (m, k) { S.etat(dit, m, k); }); }
    });
  }
  // une vignette est en 16/9, 1280 px de large au plus
  function panoramique(f) {
    return new Promise(function (oui, non) {
      var url = URL.createObjectURL(f), img = new Image();
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight, lw = Math.min(w, h * 16 / 9), lh = lw * 9 / 16, L = Math.min(1280, Math.round(lw));
        var t = document.createElement('canvas');
        t.width = L; t.height = Math.round(L * 9 / 16);
        t.getContext('2d').drawImage(img, (w - lw) / 2, (h - lh) / 2, lw, lh, 0, 0, t.width, t.height);
        URL.revokeObjectURL(url);
        t.toBlob(function (b) { if (b) oui(b); else non(new Error('image')); }, 'image/jpeg', 0.86);
      };
      img.onerror = function () { URL.revokeObjectURL(url); non(new Error('image')); };
      img.src = url;
    });
  }
  async function charger() {
    try {
      var d = await S.api('clips/liste'), ol = $('#clipListe'), co = $('#clipCorbeille');
      charge = true; enEdition = false;
      ol.textContent = '';
      d.clips.forEach(function (c) { ol.appendChild(ligne(c)); });
      numeroter();
      $('#clipVide').hidden = d.clips.length > 0;
      $('#clipRanger').hidden = d.clips.length < 2;
      co.textContent = '';
      $('#clipBlocCorbeille').hidden = !d.corbeille.length;
      d.corbeille.slice().sort(function (a, b) { return a.retire < b.retire ? 1 : -1; }).forEach(function (c) {
        var li = el('li'), b = el('button', 'remettre', 'remettre');
        b.type = 'button';
        b.addEventListener('click', async function () {
          b.disabled = true; b.textContent = '...';
          try { await envoyer('remettre', { id: c.id }); charger(); }
          catch (err) { b.disabled = false; b.textContent = 'remettre'; rate(err, window.alert); }
        });
        [vignette(c), el('span', 'titre', c.titre), el('span', 'infos', 'retiré le ' + jour(c.retire) + ', effacé pour de bon le ' + jour(c.efface)), b].forEach(function (n) { li.appendChild(n); });
        co.appendChild(li);
      });
    } catch (err) { rate(err); }
  }
  window.GLISSER($('#clipListe'), {
    poignee: '.poignee',
    fini: async function (lis) {
      numeroter();
      try { await envoyer('ordre', { ids: lis.map(function (x) { return x.dataset.id; }) }); etat('Ordre enregistré.', 'ok'); }
      catch (err) { rate(err); charger(); }
    }
  });
  document.addEventListener('studio:onglet', function (e) { if (e.detail === 'clips' && !charge) charger(); });
  document.addEventListener('studio:entre', function () { charge = false; if (!$('#ongletClips').hidden) charger(); });
})();
