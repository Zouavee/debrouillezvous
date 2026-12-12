/* BARZ GEGNUS, partagé entre la page publique (/barz/) et le studio :
   le nettoyage des paroles (le même que sur le serveur, les positions en dépendent),
   le découpage en lignes et le rendu des passages expliqués. */
(function () {
  'use strict';

  function nettoyer(t) {
    return String(t == null ? '' : t).replace(/\r\n?/g, '\n').replace(/\t/g, ' ').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u2028\u2029]/g, '');
  }

  // chaque ligne : sa position de début et de fin dans les paroles (le saut de ligne n'en fait pas partie)
  function lignes(paroles) {
    var sortie = [], debut = 0;
    paroles.split('\n').forEach(function (l) {
      sortie.push({ debut: debut, fin: debut + l.length });
      debut += l.length + 1;
    });
    return sortie;
  }

  function extrait(paroles, a, max) {
    max = max || 90;
    var s = paroles.slice(a.debut, a.fin).replace(/\s+/g, ' ').trim();
    return s.length > max ? s.slice(0, max - 1).trim() + '…' : s;
  }

  function minutes(s) {
    s = Math.max(0, Math.floor(s || 0));
    return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
  }

  // un texte libre, avec ses adresses web cliquables (rien d'autre n'est interprété)
  function avecLiens(texte) {
    var frag = document.createDocumentFragment();
    var re = /https?:\/\/[^\s<>"«»]+[^\s<>"«».,;:!?)\]]/g, m, i = 0;
    while ((m = re.exec(texte))) {
      if (m.index > i) frag.appendChild(document.createTextNode(texte.slice(i, m.index)));
      var a = document.createElement('a');
      a.href = m[0];
      a.textContent = m[0].replace(/^https?:\/\/(www\.)?/, '');
      a.target = '_blank';
      a.rel = 'noopener noreferrer nofollow';
      frag.appendChild(a);
      i = m.index + m[0].length;
    }
    if (i < texte.length) frag.appendChild(document.createTextNode(texte.slice(i)));
    return frag;
  }

  /* Rendu des paroles : une ligne par bloc, les passages expliqués en morceaux cliquables.
     Un passage sur plusieurs lignes donne un morceau par ligne, tous avec le même data-a.
     Chaque élément porte data-o (sa position dans les paroles) : le studio retrouve ainsi une sélection.
     o.lien(note)  adresse du passage (sinon un simple span)
     o.actif       id du passage ouvert
     o.attente     { debut, fin } : la sélection en cours dans le studio
     o.temps       calage : un bouton par ligne calée pour sauter à ce moment du son */
  function rendre(cible, paroles, notes, o) {
    o = o || {};
    var zones = notes.filter(function (n) { return !n.perdue; }).map(function (n) { return { debut: n.debut, fin: n.fin, note: n }; });
    if (o.attente) zones.push({ debut: o.attente.debut, fin: o.attente.fin, attente: true });
    zones.sort(function (a, b) { return a.debut - b.debut; });
    var frag = document.createDocumentFragment(), z = 0;

    function morceau(div, a, b, zone) {
      var el;
      if (!zone) el = document.createElement('span');
      else if (zone.attente) { el = document.createElement('mark'); el.className = 'attente'; }
      else {
        var href = o.lien ? o.lien(zone.note) : '';
        el = document.createElement(href ? 'a' : 'span');
        if (href) el.href = href;
        el.className = 'barre' + (zone.note.id === o.actif ? ' actif' : '');
        el.setAttribute('data-a', zone.note.id);
      }
      el.setAttribute('data-o', a);
      el.textContent = paroles.slice(a, b);
      div.appendChild(el);
    }

    lignes(paroles).forEach(function (l, i) {
      var div = document.createElement('div');
      div.className = 'ligne';
      div.setAttribute('data-l', i);
      div.setAttribute('data-o', l.debut);
      div.setAttribute('data-fin', l.fin);
      if (!paroles.slice(l.debut, l.fin).trim()) div.className += ' vide';
      if (o.temps && o.temps[i] != null) {
        var t = document.createElement('button');
        t.type = 'button';
        t.className = 'ligne-temps';
        t.setAttribute('data-t', o.temps[i]);
        t.setAttribute('data-libelle', minutes(o.temps[i]));
        t.setAttribute('aria-label', 'écouter à partir de ' + minutes(o.temps[i]));
        div.appendChild(t);
      }
      while (z < zones.length && zones[z].fin <= l.debut) z++;
      var k = z, pos = l.debut;
      while (pos < l.fin) {
        var zone = zones[k];
        if (!zone || zone.debut >= l.fin) { morceau(div, pos, l.fin, null); break; }
        if (zone.debut > pos) { morceau(div, pos, zone.debut, null); pos = zone.debut; }
        var fin = Math.min(zone.fin, l.fin);
        if (fin > pos) morceau(div, pos, fin, zone);
        pos = fin;
        if (zone.fin <= l.fin) k++;
      }
      frag.appendChild(div);
    });
    cible.textContent = '';
    cible.appendChild(frag);
  }

  // position dans les paroles d'un point du DOM (début ou fin d'une sélection)
  function finDe(el) {
    if (el.classList.contains('ligne')) return Number(el.getAttribute('data-fin'));
    return Number(el.getAttribute('data-o')) + el.textContent.length;
  }
  function position(racine, node, off) {
    if (!node || !racine.contains(node)) return null;
    if (node.nodeType === 3) {
      var el = node.parentNode;
      while (el && el !== racine && !el.hasAttribute('data-o')) el = el.parentNode;
      if (!el || el === racine) return null;
      return Number(el.getAttribute('data-o')) + off;
    }
    if (node.nodeType !== 1) return null;
    var enfant = node.childNodes[off];
    if (enfant) {
      if (enfant.nodeType === 3) return position(racine, enfant, 0);
      if (enfant.nodeType === 1 && enfant.hasAttribute('data-o')) return Number(enfant.getAttribute('data-o'));
    }
    if (node === racine) return node.lastChild ? finDe(node.lastChild) : 0;
    if (node.hasAttribute('data-o')) return finDe(node);
    return null;
  }

  window.BARZ = {
    nettoyer: nettoyer, lignes: lignes, extrait: extrait, minutes: minutes,
    avecLiens: avecLiens, rendre: rendre, position: position
  };
})();
