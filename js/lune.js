/* Les petits détails qui se baladent sur la planète. Sur l'horizon visible : un astronaute DBV
   et son drapeau, un rover qui roule phares allumés, un relais qui clignote, un panneau
   « Tours ». Juste au-dessus : la sonde B101, la tête de Donald qui dérive, des débris du
   CAC 40. Sur la surface : un cratère n° 15 et quelqu'un qui émet « DBV » en morse.
   Au bord : un ovni qui passe la tête. Survolez un détail pour lire son nom.
   Tout suit la position, la rotation et l'éclairage calculés par cosmos.js. */
(function () {
  'use strict';
  var DBV = window.DBV = window.DBV || {};
  var toile = document.getElementById('lune');
  if (!toile) return;
  var ctx = toile.getContext('2d');
  var reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fin = window.matchMedia('(pointer: fine)');
  var TAU = Math.PI * 2;
  var dpr = 1, w = 0, h = 0;
  function dim() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth; h = window.innerHeight;
    toile.width = Math.round(w * dpr); toile.height = Math.round(h * dpr);
  }
  window.addEventListener('resize', dim);
  dim();

  var donald = new Image();
  donald.src = 'assets/img/tetes/donald.webp';

  var souris = { x: -999, y: -999, t: 0 };
  window.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse') { souris.x = e.clientX; souris.y = e.clientY; souris.t = performance.now(); } }, { passive: true });

  // « DBV » en morse : -.. -... ...-
  var MORSE = (function () {
    var lettres = ['-..', '-...', '...-'], seq = [];
    lettres.forEach(function (l, i) {
      l.split('').forEach(function (s, k) { seq.push([1, s === '-' ? 3 : 1]); if (k < l.length - 1) seq.push([0, 1]); });
      seq.push([0, i < lettres.length - 1 ? 3 : 8]);
    });
    return { seq: seq, total: seq.reduce(function (a, s) { return a + s[1]; }, 0) };
  })();
  function morseAllume(t) {
    var u = (t / 0.17) % MORSE.total, acc = 0;
    for (var i = 0; i < MORSE.seq.length; i++) { acc += MORSE.seq[i][1]; if (u < acc) return MORSE.seq[i][0] === 1; }
    return false;
  }

  // f : position le long de l'horizon visible (0 à 1) ; k : distance au centre en rayons
  var ITEMS = [
    { id: 'drapeau', place: 'horizon', f: 0.3, nom: 'drapeau DBV, planté le premier' },
    { id: 'astronaute', place: 'horizon', f: 0.34, va: 0.035, nom: 'premier pas DBV sur Mercure' },
    { id: 'rover', place: 'horizon', f: 0.62, va: 0.06, nom: 'rover article 15, en vadrouille' },
    { id: 'antenne', place: 'horizon', f: 0.84, nom: 'relais DBV : il capte le Freestyle CAC40' },
    { id: 'panneau', place: 'horizon', f: 0.12, nom: 'Tours : 91 700 000 km' },
    { id: 'sonde', place: 'ciel', f: 0.5, k: 1.13, va: 0.18, nom: 'sonde B101, toujours à l\'écoute' },
    { id: 'donald', place: 'ciel', f: 0.75, k: 1.34, va: 0.07, nom: 'il visait Tours' },
    { id: 'debris', place: 'ciel', f: 0.2, k: 1.22, va: 0.05, nom: 'débris du CAC 40' },
    { id: 'quinze', place: 'surface', lon: 1.55, lat: -0.5, nom: 'cratère n° 15' },
    { id: 'morse', place: 'surface', lon: -0.35, lat: 0.18, nom: 'quelqu\'un émet en morse : D B V' },
    { id: 'ovni', place: 'bord', nom: 'ils reviennent toujours' }
  ];
  var ovni = { etat: 0, t: 0, prochain: 5, angle: 0 };
  var filantes = [], prochaineFilante = 3;
  var etiquette = { item: null, t: 0, auto: false }, prochaineAuto = 6;
  var positions = [];
  var arc = null;

  function projeter(lon, lat, rot) {
    var cl = Math.cos(lat);
    var qx = cl * Math.sin(lon), qy = Math.sin(lat), qz = cl * Math.cos(lon);
    var c = Math.cos(rot), s = Math.sin(rot);
    return [c * qx - s * qz, qy, s * qx + c * qz];
  }

  // plus grand morceau du bord de la planète qui tient dans l'écran
  function arcVisible(cx, cy, R) {
    var N = 240, vu = [], k;
    for (k = 0; k < N; k++) {
      var a = k / N * TAU, x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
      vu.push(x > 24 && x < w - 24 && y > 76 && y < h - 30);
    }
    var debut = -1, long = 0, mDebut = -1, mLong = 0;
    for (k = 0; k < N * 2; k++) {
      if (vu[k % N]) { if (debut < 0) debut = k; long = k - debut + 1; if (long > mLong && long <= N) { mLong = long; mDebut = debut; } }
      else { debut = -1; long = 0; }
    }
    if (mLong < 6) return null;
    return [mDebut / N * TAU, (mDebut + mLong - 1) / N * TAU];
  }

  var avant = performance.now(), temps = 0;
  function image(t) {
    requestAnimationFrame(image);
    var dt = Math.min(0.05, (t - avant) / 1000); avant = t;
    var co = DBV.cosmos;
    // page cachée ou jeu ouvert : on garde la dernière image, comme le fond WebGL
    if (document.hidden || (co && co.pause)) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, toile.width, toile.height);
    if (!co || !co.pla || !document.documentElement.classList.contains('accede')) return;
    temps += reduit ? dt * 0.2 : dt;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var unite = h / 2;
    var cx = w / 2 + co.pla[0] * unite, cy = h / 2 - co.pla[1] * unite, R = co.pla[2] * unite;
    positions = [];
    if (R < 30) return;
    var nouvel = arcVisible(cx, cy, R);
    if (!nouvel) { arc = null; majFilantes(dt, cx, cy, R); return; }
    if (!arc) arc = nouvel.slice();
    else {
      // l'arc suit en douceur, en tenant compte du passage par zéro
      for (var q = 0; q < 2; q++) {
        var d = nouvel[q] - arc[q];
        if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU;
        arc[q] += d * Math.min(1, dt * 4);
      }
      if (arc[1] < arc[0]) arc[1] += TAU;
      if (arc[1] - arc[0] > TAU) arc[1] -= TAU;
    }
    var e = Math.max(0.75, Math.min(1.7, R / 260));
    var Lx = co.sol[0] - co.pla[0], Ly = co.sol[1] - co.pla[1], Lz = co.sol[2];
    var Ln = Math.hypot(Lx, Ly, Lz) || 1; Lx /= Ln; Ly /= Ln; Lz /= Ln;

    texteLimbe(cx, cy, R, e);

    var rot = co.rot || 0;
    for (var k = 0; k < ITEMS.length; k++) {
      var it = ITEMS[k], x, y, f, a;
      if (it.place === 'horizon' || it.place === 'ciel') {
        f = it.f;
        if (it.va && !reduit) f = it.f + Math.sin(temps * it.va * 2 + k) * (it.place === 'ciel' ? 0.2 : 0.05);
        f = Math.max(0.04, Math.min(0.96, f));
        a = arc[0] + (arc[1] - arc[0]) * f;
        var r = it.place === 'ciel' ? R * it.k : R - 0.5;
        x = cx + Math.cos(a) * r; y = cy + Math.sin(a) * r;
        // éclairage de ce point du limbe (repère du shader : y vers le haut)
        var eclaire = Math.max(0, Math.cos(a) * Lx - Math.sin(a) * Ly);
        ctx.save(); ctx.translate(x, y); ctx.rotate(a + Math.PI / 2);
        if (it.place === 'horizon') dessinerHorizon(it, e, eclaire, f);
        else dessinerCiel(it, e);
        ctx.restore();
      } else if (it.place === 'surface') {
        var n = projeter(it.lon, it.lat, rot);
        if (n[2] < 0.15) continue;
        x = cx + n[0] * R; y = cy - n[1] * R;
        if (x < 0 || x > w || y < 0 || y > h) continue;
        dessinerSurface(it, x, y, e, n, Math.max(0, n[0] * Lx + n[1] * Ly + n[2] * Lz));
      } else if (it.place === 'bord') {
        var pos = majOvni(dt, cx, cy, R, e);
        if (!pos) continue;
        x = pos[0]; y = pos[1];
      }
      if (x > -20 && x < w + 20 && y > -20 && y < h + 20) positions.push({ item: it, x: x, y: y });
    }
    majFilantes(dt, cx, cy, R);
    majEtiquette(dt);
  }

  function texteLimbe(cx, cy, R, e) {
    var txt = 'ARTICLE 15  /  DÉBROUILLEZ-VOUS POUR SURVIVRE  /  MERCURE B101  /  TRANSMISSION 015  /  ';
    ctx.save();
    ctx.font = '500 ' + Math.round(10 * Math.min(e, 1.3)) + 'px Plex, monospace';
    ctx.fillStyle = 'rgba(235,232,225,.4)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var rT = R + 30 * e, pas = (8.4 * Math.min(e, 1.3)) / rT, dep = -temps * 0.02;
    var n = Math.floor(TAU / pas);
    for (var i = 0; i < n; i++) {
      var an = dep + i * pas, tx = cx + Math.cos(an) * rT, ty = cy + Math.sin(an) * rT;
      if (tx < -10 || tx > w + 10 || ty < 60 || ty > h + 10) continue;
      ctx.save(); ctx.translate(tx, ty); ctx.rotate(an + Math.PI / 2);
      ctx.fillText(txt.charAt(i % txt.length), 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  // repère local : les pieds en (0, 0), le haut vers -y
  function dessinerHorizon(it, e, eclaire, f) {
    var os = 'rgba(235,232,225,' + (0.55 + 0.45 * Math.min(1, eclaire * 2)).toFixed(2) + ')';
    if (it.id === 'drapeau') {
      ctx.strokeStyle = os; ctx.lineWidth = 1.1 * e;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -24 * e); ctx.stroke();
      var ondule = reduit ? 0 : Math.sin(temps * 3) * 1.2 * e;
      ctx.fillStyle = '#ff3a1d';
      ctx.beginPath(); ctx.moveTo(0, -24 * e); ctx.lineTo(13 * e, -23 * e + ondule); ctx.lineTo(13 * e, -16 * e + ondule); ctx.lineTo(0, -17 * e); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '700 ' + Math.max(5, Math.round(4.4 * e)) + 'px Plex, monospace'; ctx.textBaseline = 'middle';
      ctx.fillText('DBV', 1.4 * e, -20.2 * e + ondule * 0.5);
    } else if (it.id === 'astronaute') {
      var pasA = reduit ? 0 : Math.sin(temps * 5);
      var saut = reduit ? 0 : Math.max(0, Math.sin(temps * 2.5)) * 3 * e;
      ctx.translate(0, -saut);
      ctx.strokeStyle = os; ctx.lineWidth = 1.6 * e; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-1.2 * e, -6 * e); ctx.lineTo(-1.2 * e + pasA * 2 * e, 0); ctx.moveTo(1.2 * e, -6 * e); ctx.lineTo(1.2 * e - pasA * 2 * e, 0); ctx.stroke();
      ctx.fillStyle = os;
      ctx.fillRect(-3 * e, -13 * e, 6 * e, 8 * e);
      ctx.fillRect(-5 * e, -12.5 * e, 2.2 * e, 6 * e);
      ctx.beginPath(); ctx.arc(0, -16.2 * e, 3.6 * e, 0, TAU); ctx.fill();
      ctx.fillStyle = '#0b1f12'; ctx.beginPath(); ctx.ellipse(1.2 * e, -16.2 * e, 2.2 * e, 1.7 * e, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#3dff6b'; ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.arc(1.8 * e, -16.8 * e, 0.7 * e, 0, TAU); ctx.fill();
    } else if (it.id === 'rover') {
      ctx.fillStyle = os;
      ctx.fillRect(-8 * e, -8.5 * e, 16 * e, 5 * e);
      ctx.fillRect(-3 * e, -11.5 * e, 6 * e, 3 * e);
      ctx.strokeStyle = os; ctx.lineWidth = 0.9 * e;
      ctx.beginPath(); ctx.moveTo(-5 * e, -11.5 * e); ctx.lineTo(-6 * e, -17 * e); ctx.stroke();
      if (Math.sin(temps * 4) > 0) { ctx.fillStyle = '#ff3a1d'; ctx.beginPath(); ctx.arc(-6 * e, -17.4 * e, 1 * e, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#141414'; ctx.strokeStyle = os; ctx.lineWidth = 0.8 * e;
      [-5.5, 0, 5.5].forEach(function (rx) { ctx.beginPath(); ctx.arc(rx * e, -2.2 * e, 2.2 * e, 0, TAU); ctx.fill(); ctx.stroke(); });
      ctx.globalCompositeOperation = 'lighter';
      var gp = ctx.createLinearGradient(8 * e, 0, 34 * e, 0);
      gp.addColorStop(0, 'rgba(255,240,200,.7)'); gp.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = gp;
      ctx.beginPath(); ctx.moveTo(8 * e, -7 * e); ctx.lineTo(34 * e, -13 * e); ctx.lineTo(34 * e, -2 * e); ctx.closePath(); ctx.fill();
    } else if (it.id === 'antenne') {
      ctx.strokeStyle = os; ctx.lineWidth = 1.2 * e;
      ctx.beginPath(); ctx.moveTo(-4 * e, 0); ctx.lineTo(0, -14 * e); ctx.lineTo(4 * e, 0); ctx.moveTo(0, -14 * e); ctx.lineTo(0, -18 * e); ctx.stroke();
      ctx.save(); ctx.translate(0, -19 * e); ctx.rotate(-0.6 + (reduit ? 0 : Math.sin(temps * 0.4) * 0.3));
      ctx.fillStyle = os; ctx.beginPath(); ctx.arc(0, 0, 7 * e, Math.PI * 0.05, Math.PI * 0.95); ctx.fill();
      ctx.strokeStyle = os; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 7 * e); ctx.stroke();
      ctx.restore();
      if (Math.sin(temps * 3.2) > 0.2) {
        ctx.globalCompositeOperation = 'lighter';
        var gr = ctx.createRadialGradient(0, -14 * e, 0, 0, -14 * e, 7 * e);
        gr.addColorStop(0, 'rgba(255,58,29,1)'); gr.addColorStop(1, 'rgba(255,58,29,0)');
        ctx.fillStyle = gr; ctx.fillRect(-7 * e, -21 * e, 14 * e, 14 * e);
      }
      // ondes radio
      if (!reduit) {
        ctx.globalCompositeOperation = 'source-over';
        for (var o = 0; o < 3; o++) {
          var ph = (temps * 0.8 + o / 3) % 1;
          ctx.strokeStyle = 'rgba(61,255,107,' + (0.5 * (1 - ph)).toFixed(2) + ')'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(0, -22 * e, (4 + ph * 18) * e, -Math.PI * 0.8, -Math.PI * 0.2); ctx.stroke();
        }
      }
    } else if (it.id === 'panneau') {
      ctx.strokeStyle = os; ctx.lineWidth = 1.2 * e;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -16 * e); ctx.stroke();
      ctx.fillStyle = '#ebe8e1'; ctx.fillRect(-1 * e, -24 * e, 22 * e, 9 * e);
      ctx.beginPath(); ctx.moveTo(21 * e, -24 * e); ctx.lineTo(25 * e, -19.5 * e); ctx.lineTo(21 * e, -15 * e); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#0d0d0f'; ctx.font = '700 ' + Math.max(4, Math.round(3.6 * e)) + 'px Plex, monospace'; ctx.textBaseline = 'middle';
      ctx.fillText('TOURS', 0.8 * e, -21.6 * e);
      ctx.font = '400 ' + Math.max(3, Math.round(2.6 * e)) + 'px Plex, monospace';
      ctx.fillText('91,7 M km', 0.8 * e, -17.4 * e);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  function dessinerCiel(it, e) {
    if (it.id === 'sonde') {
      ctx.rotate(-Math.PI / 2 + temps * 0.15);
      ctx.fillStyle = '#c9c5bc'; ctx.fillRect(-3.5 * e, -3 * e, 7 * e, 6 * e);
      ctx.fillStyle = '#1d3566'; ctx.strokeStyle = 'rgba(120,160,230,.7)'; ctx.lineWidth = 0.6;
      ctx.fillRect(-15 * e, -2.2 * e, 10 * e, 4.4 * e); ctx.strokeRect(-15 * e, -2.2 * e, 10 * e, 4.4 * e);
      ctx.fillRect(5 * e, -2.2 * e, 10 * e, 4.4 * e); ctx.strokeRect(5 * e, -2.2 * e, 10 * e, 4.4 * e);
      ctx.strokeStyle = 'rgba(235,232,225,.7)'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(0, -3 * e); ctx.lineTo(0, -8 * e); ctx.stroke();
      if (Math.sin(temps * 6) > 0.3) { ctx.fillStyle = '#3dff6b'; ctx.shadowColor = '#3dff6b'; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(0, -8.5 * e, 1.5 * e, 0, TAU); ctx.fill(); ctx.shadowBlur = 0; }
    } else if (it.id === 'donald') {
      if (donald.complete && donald.naturalWidth) {
        ctx.rotate(temps * 0.5);
        var hh = 26 * e, ww = hh * donald.naturalWidth / donald.naturalHeight;
        ctx.globalAlpha = 0.9; ctx.drawImage(donald, -ww / 2, -hh / 2, ww, hh); ctx.globalAlpha = 1;
      }
    } else if (it.id === 'debris') {
      ctx.rotate(temps * 1.2);
      ctx.fillStyle = '#2b2a28'; ctx.strokeStyle = 'rgba(235,232,225,.6)'; ctx.lineWidth = 0.8;
      ctx.fillRect(-9 * e, -3.5 * e, 18 * e, 7 * e); ctx.strokeRect(-9 * e, -3.5 * e, 18 * e, 7 * e);
      ctx.fillStyle = '#ff3a1d'; ctx.font = '700 ' + Math.max(4, Math.round(4.5 * e)) + 'px Plex, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('CAC ▼', 0, 0.4 * e);
      ctx.strokeStyle = 'rgba(235,232,225,.4)';
      ctx.beginPath(); ctx.moveTo(9 * e, 0); ctx.lineTo(14 * e, 3 * e); ctx.lineTo(12 * e, 6 * e); ctx.stroke();
    }
  }

  function dessinerSurface(it, x, y, e, n, clair) {
    var raccourci = Math.max(0.3, n[2]);
    ctx.save(); ctx.translate(x, y);
    if (it.id === 'morse') {
      if (morseAllume(temps)) {
        ctx.globalCompositeOperation = 'lighter';
        var gm = ctx.createRadialGradient(0, 0, 0, 0, 0, 12 * e);
        gm.addColorStop(0, 'rgba(61,255,107,1)'); gm.addColorStop(0.25, 'rgba(61,255,107,.6)'); gm.addColorStop(1, 'rgba(61,255,107,0)');
        ctx.fillStyle = gm; ctx.fillRect(-12 * e, -12 * e, 24 * e, 24 * e);
      } else { ctx.fillStyle = 'rgba(61,255,107,.35)'; ctx.fillRect(-1, -1, 2, 2); }
    } else if (it.id === 'quinze') {
      ctx.scale(raccourci, 1);
      ctx.globalAlpha = 0.3 + 0.55 * Math.min(1, clair * 1.5);
      ctx.font = '900 ' + Math.round(30 * e) + 'px Pochoir, Impact, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.lineWidth = 1.4; ctx.strokeText('15', 0, 0);
      ctx.fillStyle = 'rgba(150,146,138,.55)'; ctx.fillText('15', 0, 0);
    }
    ctx.restore();
  }

  function majOvni(dt, cx, cy, R, e) {
    if (reduit || !arc) return null;
    ovni.t += dt;
    if (ovni.etat === 0) {
      ovni.prochain -= dt;
      if (ovni.prochain <= 0) { ovni.angle = arc[0] + (arc[1] - arc[0]) * (0.15 + Math.random() * 0.7); ovni.etat = 1; ovni.t = 0; }
      return null;
    }
    var montee = ovni.t < 0.9 ? ovni.t / 0.9 : ovni.t < 3.6 ? 1 : Math.max(0, 1 - (ovni.t - 3.6) / 0.9);
    if (ovni.t > 4.5) { ovni.etat = 0; ovni.prochain = 8 + Math.random() * 8; return null; }
    var r = R - 8 * e + montee * 20 * e;
    var x0 = cx + Math.cos(ovni.angle) * r, y0 = cy + Math.sin(ovni.angle) * r;
    ctx.save(); ctx.translate(x0, y0); ctx.rotate(ovni.angle + Math.PI / 2 + Math.sin(ovni.t * 4) * 0.08);
    ctx.globalAlpha = Math.min(1, montee * 1.4);
    ctx.shadowColor = '#3dff6b'; ctx.shadowBlur = 10;
    ctx.fillStyle = 'rgba(8,36,16,.95)'; ctx.strokeStyle = '#3dff6b'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.ellipse(0, 0, 11 * e, 3.6 * e, 0, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, -2.4 * e, 5 * e, 4.2 * e, 0, Math.PI, 0); ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#e4ffe9'; [-6, 0, 6].forEach(function (lx, i) { if (Math.sin(ovni.t * 8 + i) > 0) { ctx.beginPath(); ctx.arc(lx * e, 0.8 * e, 0.9 * e, 0, TAU); ctx.fill(); } });
    if (ovni.t > 1.2 && ovni.t < 3.4) {
      ctx.globalCompositeOperation = 'lighter';
      var gb = ctx.createLinearGradient(0, 3 * e, 0, 26 * e);
      gb.addColorStop(0, 'rgba(61,255,107,.5)'); gb.addColorStop(1, 'rgba(61,255,107,0)');
      ctx.fillStyle = gb; ctx.beginPath(); ctx.moveTo(-3 * e, 3 * e); ctx.lineTo(3 * e, 3 * e); ctx.lineTo(9 * e, 26 * e); ctx.lineTo(-9 * e, 26 * e); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    return [x0, y0];
  }

  function majFilantes(dt, cx, cy, R) {
    if (reduit) return;
    prochaineFilante -= dt;
    if (prochaineFilante <= 0) {
      prochaineFilante = 4 + Math.random() * 7;
      filantes.push({ x: Math.random() * w, y: Math.random() * h * 0.5, vx: -320 - Math.random() * 220, vy: 140 + Math.random() * 120, t: 0 });
    }
    ctx.save(); ctx.lineCap = 'round';
    for (var k = filantes.length - 1; k >= 0; k--) {
      var f = filantes[k];
      f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt;
      if (f.t > 0.9) { filantes.splice(k, 1); continue; }
      var al = Math.sin(f.t / 0.9 * Math.PI);
      var g = ctx.createLinearGradient(f.x, f.y, f.x - f.vx * 0.14, f.y - f.vy * 0.14);
      g.addColorStop(0, 'rgba(255,255,255,' + (0.9 * al).toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = g; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x - f.vx * 0.14, f.y - f.vy * 0.14); ctx.stroke();
    }
    ctx.restore();
  }

  // les noms apparaissent au survol, et de temps en temps tout seuls
  function majEtiquette(dt) {
    var choisi = null;
    if (fin.matches && performance.now() - souris.t < 4000) {
      var mieux = 44;
      positions.forEach(function (p) { var d = Math.hypot(p.x - souris.x, p.y - souris.y); if (d < mieux) { mieux = d; choisi = p; } });
    }
    if (choisi) { etiquette.item = choisi.item; etiquette.t = 0; etiquette.auto = false; }
    else {
      prochaineAuto -= dt;
      if (prochaineAuto <= 0 && positions.length) {
        prochaineAuto = 8 + Math.random() * 6;
        var p = positions[Math.floor(Math.random() * positions.length)];
        etiquette.item = p.item; etiquette.t = 0; etiquette.auto = true;
      }
    }
    if (!etiquette.item) return;
    etiquette.t += dt;
    if (etiquette.t > (etiquette.auto ? 2.8 : 0.6) && !choisi) { etiquette.item = null; return; }
    var pos = null;
    positions.forEach(function (q) { if (q.item === etiquette.item) pos = q; });
    if (!pos) { etiquette.item = null; return; }
    var a = Math.min(1, etiquette.t * 5) * (etiquette.auto ? 1 - Math.max(0, etiquette.t - 2.3) / 0.5 : 1);
    var lx = pos.x + 18, ly = pos.y - 26;
    ctx.save();
    ctx.globalAlpha = Math.max(0, a);
    ctx.strokeStyle = 'rgba(61,255,107,.85)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(pos.x + 3, pos.y - 3); ctx.lineTo(lx, ly); ctx.lineTo(lx + 8, ly); ctx.stroke();
    ctx.font = '400 11px Plex, monospace'; ctx.textBaseline = 'middle';
    var tw = ctx.measureText(etiquette.item.nom).width;
    var bx = Math.max(8, Math.min(lx + 10, w - tw - 14));
    ctx.fillStyle = 'rgba(2,2,3,.8)'; ctx.fillRect(bx - 5, ly - 10, tw + 10, 20);
    ctx.fillStyle = '#3dff6b'; ctx.fillText(etiquette.item.nom, bx, ly);
    ctx.restore();
  }

  requestAnimationFrame(image);
})();
