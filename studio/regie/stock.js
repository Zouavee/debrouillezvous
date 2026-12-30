/* La mémoire de la régie, sur cet appareil (IndexedDB) : les prises, le conducteur, les fichiers ajoutés,
   les cartouches changées et les réglages. Chargé par la page et par l'encodeur (un Worker). */
(function (g) {
  'use strict';
  var MAGASINS = ['prises', 'morceaux', 'fichiers', 'cartouches', 'analyses', 'divers'];
  var base = null;
  function ouvrir() {
    if (!base) {
      base = new Promise(function (ok, ko) {
        var r = indexedDB.open('dbv-regie', 1);
        r.onupgradeneeded = function () { MAGASINS.forEach(function (m) { if (!r.result.objectStoreNames.contains(m)) r.result.createObjectStore(m); }); };
        r.onsuccess = function () { r.result.onversionchange = function () { r.result.close(); base = null; }; ok(r.result); };
        r.onerror = function () { base = null; ko(r.error); };
      });
    }
    return base;
  }
  function faire(magasin, mode, action) {
    return ouvrir().then(function (b) {
      return new Promise(function (ok, ko) {
        var t = b.transaction(magasin, mode), r = action(t.objectStore(magasin));
        t.oncomplete = function () { ok(r && 'result' in r ? r.result : undefined); };
        t.onerror = t.onabort = function () { ko(t.error || new Error('stockage')); };
      });
    });
  }
  // les morceaux d'une prise ont pour clé [prise, numéro] : ils sortent dans l'ordre
  function dePrise(id) { return IDBKeyRange.bound([id, 0], [id, Infinity]); }
  g.STOCK = {
    lire: function (m, k) { return faire(m, 'readonly', function (s) { return s.get(k); }); },
    ecrire: function (m, k, v) { return faire(m, 'readwrite', function (s) { return s.put(v, k); }); },
    effacer: function (m, k) { return faire(m, 'readwrite', function (s) { return s.delete(k); }); },
    tout: function (m) { return faire(m, 'readonly', function (s) { return s.getAll(); }); },
    cles: function (m) { return faire(m, 'readonly', function (s) { return s.getAllKeys(); }); },
    morceaux: function (id) { return faire('morceaux', 'readonly', function (s) { return s.getAll(dePrise(id)); }); },
    effacerPrise: function (id) {
      return faire('morceaux', 'readwrite', function (s) { return s.delete(dePrise(id)); }).then(function () { return g.STOCK.effacer('prises', id); });
    }
  };
})(self);
