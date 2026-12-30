/* Ranger une liste au doigt ou à la souris : on tient la poignée, les autres lignes s'écartent.
   Au clavier, la poignée se déplace avec les flèches haut et bas.
     GLISSER(liste, { poignee: '.poignee', fini: function (elements) { ... } })
   fini reçoit les lignes dans leur nouvel ordre, seulement si l'ordre a changé. */
(function () {
  'use strict';
  function lignes(liste) { return Array.prototype.slice.call(liste.children); }
  function defileur(el) {
    for (var p = el.parentElement; p; p = p.parentElement) {
      var s = getComputedStyle(p).overflowY;
      if ((s === 'auto' || s === 'scroll') && p.scrollHeight > p.clientHeight) return p;
    }
    return document.scrollingElement;
  }
  window.GLISSER = function (liste, o) {
    var prise = null;

    liste.addEventListener('pointerdown', function (e) {
      var h = e.target.closest && e.target.closest(o.poignee);
      if (!h || !liste.contains(h) || prise || (e.pointerType === 'mouse' && e.button !== 0)) return;
      var li = h;
      while (li.parentElement !== liste) li = li.parentElement;
      e.preventDefault();
      var tous = lignes(liste), cadre = defileur(liste);
      prise = {
        li: li, h: h, id: e.pointerId, y0: e.clientY, y: e.clientY, cadre: cadre, s0: cadre.scrollTop,
        tous: tous, depart: tous.indexOf(li), place: tous.indexOf(li),
        boites: tous.map(function (x) { return { haut: x.offsetTop, h: x.offsetHeight }; })
      };
      var suivant = prise.boites[prise.depart + 1], avant = prise.boites[prise.depart - 1], moi = prise.boites[prise.depart];
      prise.pas = suivant ? suivant.haut - moi.haut : avant ? moi.haut - avant.haut : moi.h;
      try { h.setPointerCapture(e.pointerId); } catch (x) {}
      li.classList.add('en-main');
      liste.classList.add('en-rangement');
      boucle();
    });
    function boucle() {
      if (!prise) return;
      // près du bord : la liste défile toute seule
      var racine = prise.cadre === document.scrollingElement;
      var r = racine ? { top: 0, bottom: window.innerHeight } : prise.cadre.getBoundingClientRect();
      var d = prise.y < r.top + 50 ? -(r.top + 50 - prise.y) : prise.y > r.bottom - 50 ? prise.y - (r.bottom - 50) : 0;
      if (d) prise.cadre.scrollTop += Math.max(-14, Math.min(14, d * 0.25));
      placer();
      requestAnimationFrame(boucle);
    }
    function placer() {
      var dy = prise.y - prise.y0 + prise.cadre.scrollTop - prise.s0;
      var moi = prise.boites[prise.depart], milieu = moi.haut + moi.h / 2 + dy, place = 0;
      prise.boites.forEach(function (b, i) { if (i !== prise.depart && milieu > b.haut + b.h / 2) place++; });
      prise.place = place;
      prise.li.style.transform = 'translateY(' + dy + 'px)';
      prise.tous.forEach(function (x, i) {
        if (i === prise.depart) return;
        var dec = i > prise.depart && i <= place ? -prise.pas : i < prise.depart && i >= place ? prise.pas : 0;
        x.style.transform = dec ? 'translateY(' + dec + 'px)' : '';
      });
    }
    liste.addEventListener('pointermove', function (e) { if (prise && e.pointerId === prise.id) prise.y = e.clientY; });
    function lacher(e, annule) {
      if (!prise || (e && e.pointerId !== prise.id)) return;
      var p = prise;
      prise = null;
      p.li.classList.remove('en-main');
      liste.classList.remove('en-rangement');
      p.tous.forEach(function (x) { x.style.transform = ''; });
      if (annule || p.place === p.depart) return;
      deplacer(p.li, p.place);
    }
    liste.addEventListener('pointerup', function (e) { lacher(e, false); });
    liste.addEventListener('pointercancel', function (e) { lacher(e, true); });

    function deplacer(li, place) {
      var autres = lignes(liste).filter(function (x) { return x !== li; });
      liste.insertBefore(li, autres[place] || null);
      o.fini(lignes(liste));
    }
    liste.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      var h = e.target.closest && e.target.closest(o.poignee);
      if (!h) return;
      var li = h;
      while (li.parentElement !== liste) li = li.parentElement;
      var i = lignes(liste).indexOf(li), j = i + (e.key === 'ArrowDown' ? 1 : -1);
      e.preventDefault();
      e.stopPropagation();
      if (j < 0 || j >= liste.children.length) return;
      deplacer(li, j);
      var encore = lignes(liste)[j] && lignes(liste)[j].querySelector(o.poignee);
      if (encore) encore.focus();
    });
  };
})();
