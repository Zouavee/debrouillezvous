/* Le direct de la régie, côté auditeurs. Le son arrive en tranches de quatre secondes (voir netlify/lib/direct.mjs).
   Trois façons de le lire, de la plus sûre à la plus universelle, et on passe à la suivante si l'une échoue :
     hls      Safari et iPhone lisent la liste tout seuls, même écran verrouillé
     mse      Chrome, Edge, Android : les tranches s'ajoutent bout à bout dans le lecteur, sans couture
     tampons  Firefox et le reste : chaque tranche est décodée puis posée à l'échantillon près
   radio.js interroge le serveur et transmet ici ce qu'il répond (maj). Quand la régie rend l'antenne,
   on finit ce qui est déjà arrivé avant de prévenir (fini). */
(function () {
  'use strict';
  var DBV = window.DBV = window.DBV || {};
  var AVANCE = 4;      // tranches prises d'avance au départ : seize secondes pour encaisser les trous du réseau
  var RAPPEL = 4;      // trames de la tranche précédente redonnées au décodeur (le MP3 emprunte aux trames d'avant)

  function methodes() {
    var a = document.createElement('audio'), l = [];
    var webkit = 'WebKitPlaybackTargetAvailabilityEvent' in window || /iP(hone|ad|od)/.test(navigator.userAgent);
    var hls = a.canPlayType('application/vnd.apple.mpegurl') !== '';
    var mse = 'MediaSource' in window && MediaSource.isTypeSupported('audio/mpeg');
    if (webkit && hls) l.push('hls');
    if (mse) l.push('mse');
    if (window.AudioContext || window.webkitAudioContext) l.push('tampons');
    if (!webkit && hls) l.push('hls');
    return l;
  }
  // les tranches portent une étiquette ID3 pour les lecteurs HLS : ici, on ne garde que les trames
  function trames(b) {
    var o = new Uint8Array(b);
    if (o[0] === 0x49 && o[1] === 0x44 && o[2] === 0x33) return o.subarray(10 + ((o[6] << 21) | (o[7] << 14) | (o[8] << 7) | o[9]));
    return o;
  }
  // va chercher les tranches une par une, dans l'ordre, et les donne à « pousser »
  function alimenter(info, pousser) {
    var n = Math.max(0, info.dernier - AVANCE + 1), encours = false, arrete = false, echecs = 0;
    function suite() {
      if (encours || arrete || n > info.dernier) return;
      encours = true;
      if (info.dernier - n > 12) n = info.dernier - AVANCE + 1; // onglet resté en veille : on revient au présent
      var c = n;
      fetch('/api/radio/direct/' + info.session + '/' + c + '.mp3').then(function (r) {
        if (r.status === 404 || r.status === 410) return null; // effacée entre-temps
        if (!r.ok) throw new Error(r.status);
        return r.arrayBuffer();
      }).then(function (b) {
        if (arrete) return;
        echecs = 0; n = c + 1; encours = false;
        if (b) pousser(trames(b), c);
        suite();
      }).catch(function () { encours = false; if (!arrete) setTimeout(suite, Math.min(8000, 700 * ++echecs)); });
    }
    return { maj: function (i) { info = i; suite(); }, arreter: function () { arrete = true; }, aJour: function () { return !encours && n > info.dernier; } };
  }

  var LECTEURS = {
    hls: function (audio, info) {
      audio.src = '/api/radio/direct/' + info.session + '/liste.m3u8';
      return { maj: function () {}, arreter: function () {} };
    },
    mse: function (audio, info, r) {
      var ms = new MediaSource(), url = URL.createObjectURL(ms), sb = null, file = [], clos = false, alim = null, fin = false;
      function vider() {
        if (!sb || sb.updating || clos || ms.readyState !== 'open') return;
        try {
          if (file.length) { sb.appendBuffer(file.shift()); return; }
          if (sb.buffered.length && audio.currentTime - sb.buffered.start(0) > 90) { sb.remove(0, audio.currentTime - 60); return; }
          if (fin && alim.aJour()) { clos = true; ms.endOfStream(); }
        } catch (e) { r.echec(e); }
      }
      ms.addEventListener('sourceopen', function () {
        if (sb) return;
        try { sb = ms.addSourceBuffer('audio/mpeg'); } catch (e) { r.echec(e); return; }
        try { if (sb.mode !== 'sequence') sb.mode = 'sequence'; } catch (e) {}
        sb.addEventListener('updateend', vider);
        sb.addEventListener('error', function () { r.echec(new Error('tranche refusée')); });
        alim = alimenter(info, function (o) { file.push(o); vider(); });
        alim.maj(info);
      });
      audio.src = url;
      return {
        maj: function (i) {
          info = i; fin = !i.actif;
          if (alim) { alim.maj(i); vider(); }
          // après une longue veille, on ne rattrape pas une minute de retard : on saute au présent
          if (sb && sb.buffered.length && !audio.paused) { var bout = sb.buffered.end(sb.buffered.length - 1); if (bout - audio.currentTime > 45) try { audio.currentTime = bout - 14; } catch (e) {} }
        },
        arreter: function () { clos = true; if (alim) alim.arreter(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000); }
      };
    },
    tampons: function (audio, info, r) {
      var C = window.AudioContext || window.webkitAudioContext, ctx;
      try { ctx = new C({ sampleRate: info.sr }); } catch (e) { ctx = new C(); }
      var sortie = ctx.createMediaStreamDestination(), quand = 0, queue = null, fin = false, chaine = Promise.resolve(), attente = 0, dt = info.tranche;
      ctx.resume().catch(function () {});
      audio.srcObject = sortie.stream;
      var alim = alimenter(info, function (o, n) {
        var taille = Math.floor(o.length / info.trames), avant = queue && queue.n === n - 1 ? queue.o : new Uint8Array(0), b = new Uint8Array(avant.length + o.length);
        b.set(avant, 0); b.set(o, avant.length);
        queue = { n: n, o: o.slice(o.length - taille * RAPPEL) };
        attente++;
        chaine = chaine.then(function () { return new Promise(function (ok, ko) { ctx.decodeAudioData(b.buffer, ok, ko); }); }).then(function (t) {
          attente--;
          var s = ctx.createBufferSource(), saut = Math.max(0, t.duration - dt);
          s.buffer = t; s.connect(sortie);
          if (quand < ctx.currentTime + 0.02) quand = ctx.currentTime + 0.25; // premier départ, ou le réseau a fait un trou
          s.start(quand, saut, dt);
          quand += dt;
        }, function (e) { attente--; if (!quand) r.echec(e); });
      });
      alim.maj(info);
      var garde = setInterval(function () { if (fin && !attente && alim.aJour() && ctx.currentTime > quand + 0.1) { clearInterval(garde); r.fini(); } }, 250);
      return {
        maj: function (i) { info = i; fin = !i.actif; alim.maj(i); },
        arreter: function () { clearInterval(garde); alim.arreter(); audio.srcObject = null; ctx.close().catch(function () {}); }
      };
    }
  };

  // rappels : fini() quand tout est joué, impossible() si aucune façon ne marche, refus() si le navigateur attend un geste
  DBV.direct = {
    methode: '',
    ecouter: function (audio, info, rappels) {
      var liste = DBV.direct.force ? [DBV.direct.force] : methodes(), i = -1, l = null, mort = false, vu = -1, fige = 0;
      function finir(quoi) { if (mort) return; arreter(); rappels[quoi](); }
      function essayer() {
        if (mort) return;
        if (l) { l.arreter(); l = null; }
        if (++i >= liste.length) { finir('impossible'); return; }
        DBV.direct.methode = liste[i];
        var moi = i, r = { echec: function () { if (moi === i && !mort) setTimeout(essayer, 0); }, fini: function () { if (moi === i) finir('fini'); } };
        audio.srcObject = null;
        try { l = LECTEURS[liste[i]](audio, info, r); } catch (e) { r.echec(e); return; }
        var p = audio.play();
        if (p && p.catch) p.catch(function (e) { if (moi !== i || mort || !e || e.name === 'AbortError') return; if (e.name === 'NotAllowedError') finir('refus'); else r.echec(e); });
      }
      function surErreur() { if (l && !mort && liste[i] !== 'tampons') setTimeout(essayer, 0); }
      function surFin() { finir('fini'); }
      audio.addEventListener('error', surErreur);
      audio.addEventListener('ended', surFin);
      function arreter() {
        mort = true;
        audio.removeEventListener('error', surErreur); audio.removeEventListener('ended', surFin);
        if (l) { l.arreter(); l = null; }
      }
      essayer();
      return {
        session: info.session,
        maj: function (n) {
          // la session a disparu, ou une autre l'a remplacée : on finit ce qu'on a
          if (n.session !== info.session) { var o = {}; for (var k in info) o[k] = info[k]; o.actif = false; n = o; }
          info = n;
          if (l) l.maj(n);
          // la régie s'est tue et plus rien n'avance : on rend la main au programme
          if (!n.actif && !audio.paused) { if (audio.currentTime === vu) { if (++fige >= 3) finir('fini'); } else fige = 0; vu = audio.currentTime; }
        },
        arreter: arreter
      };
    }
  };
})();
