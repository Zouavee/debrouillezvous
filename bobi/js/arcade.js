/* BOBI : la borne « BRAQUE INTERNET », au fond des bars de Tours.
   Tu es un paquet de données lancé dans la fibre de la Cote. Ramasse les euros et les cotes
   vertes, frôle les obstacles pour faire grimper le multiplicateur, évite les pare-feux, les
   cotes qui chutent et les scans antivirus. Une clé permet de se chiffrer un instant et de
   passer au travers. Trois paquets par partie ; tout accélère par paliers de vingt secondes.
   La borne s'ouvre par-dessus le jeu, puis se démonte et rend la main : fin({ score }). */
import { ecrire } from './pixel.js';

const LW = 320, LH = 180;
const HAUT = 13, BAS = 167;            // la zone de jeu, entre le bandeau du score et le téléscripteur
const PAS = 1 / 60;
const VJ = 120;                        // vitesse du paquet
const NOIR = '#020203', ENCRE = '#0d0e10', G3 = '#141518', G2 = '#2b2d31', GRIS = '#74767b', OS2 = '#b8b5ae', OS = '#ebe8e1', VERT = '#3dff6b', NUIT = '#0b2a15';

const PALIERS = {
  2: 'LA COTE S\'AFFOLE', 3: 'PARE-FEUX MOBILES', 4: 'KRACH EN COURS', 5: 'SCAN ANTIVIRUS',
  6: 'TRACAGE ACTIF', 7: 'VENTE A DECOUVERT', 8: 'APPEL DE MARGE', 9: 'DEFAUT DE PAIEMENT'
};
const SIGLES = ['CAC', 'LBO', 'OPA', 'SICAV', 'HOLDING', 'DIVIDENDE', 'FONDS', 'INDICE'];
const BANDEAU = ['SICAV DU SOIR', 'HOLDING DES HOLDINGS', 'INDICE DE LA PEUR', 'FONDS DE PENSION', 'DETTE DE MERCURE', 'TOUR INDICE', 'LOYERS DE TOURS', 'DIVIDENDE NET', 'BANQUE DU SABLIER', 'PREBENDES PATRIMOINE', 'GROUPE REBOND', 'RILLETTES DE TOURS', 'VOUVRAY BRUT', 'PARAPLUIES', 'PINTE A PLUMEREAU'];

/* ---------- Petits outils ---------- */
const hasard = (a, b) => a + Math.random() * (b - a);
const pioche = (l) => l[Math.floor(Math.random() * l.length)];
const borne = (v, a, b) => (v < a ? a : v > b ? b : v);
const milliers = (n) => String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const largeur = (t, n = 1) => (t.length * 4 - 1) * n;

/* ---------- Le son : bips de synthèse, un contexte créé au premier geste ---------- */
let ac = null, sortie = null, souffleBuf = null;
const muet = () => { try { return localStorage.getItem('bobi-son') === '0'; } catch (e) { return false; } };
function reveillerSon() {
  if (muet()) return;
  if (!ac) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    ac = new C();
    sortie = ac.createGain(); sortie.gain.value = 0.28; sortie.connect(ac.destination);
    souffleBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = souffleBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume();
}
function bip(freq, duree, vol, type = 'square', glisse = 0, retard = 0) {
  if (!ac || ac.state !== 'running' || muet()) return;
  const t = ac.currentTime + retard, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (glisse) o.frequency.exponentialRampToValueAtTime(glisse, t + duree);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + duree);
  o.connect(g); g.connect(sortie); o.start(t); o.stop(t + duree + 0.02);
}
function souffle(duree, freq, q, vol, type = 'bandpass', retard = 0) {
  if (!ac || ac.state !== 'running' || muet()) return;
  const t = ac.currentTime + retard, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = souffleBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + duree);
  s.connect(f); f.connect(g); g.connect(sortie); s.start(t, Math.random() * 0.5); s.stop(t + duree + 0.02);
}
function son(nom, x = 0) {
  if (!ac) return;
  switch (nom) {
    case 'piece': bip(988, 0.07, 0.07); bip(1318, 0.14, 0.07, 'square', 0, 0.07); break;
    case 'euro': bip(1200 + Math.min(600, x * 25), 0.035, 0.04); break;
    case 'verte': bip(880, 0.05, 0.06, 'triangle'); bip(1320, 0.09, 0.06, 'triangle', 0, 0.05); break;
    case 'frole': bip(2600, 0.02, 0.025, 'triangle'); break;
    case 'touche': souffle(0.35, 500, 0.7, 0.35, 'lowpass'); bip(120, 0.35, 0.16, 'sawtooth', 40); break;
    case 'casse': souffle(0.16, 1800, 0.6, 0.22); bip(220, 0.08, 0.06, 'square', 90); break;
    case 'cle': [660, 880, 1320].forEach((f, i) => bip(f, 0.08, 0.06, 'square', 0, i * 0.06)); break;
    case 'chiffre': bip(260, 0.45, 0.07, 'sawtooth', 1600); break;
    case 'vide': bip(160, 0.08, 0.06, 'square'); break;
    case 'alerte': bip(440, 0.05, 0.035, 'square'); break;
    case 'scan': souffle(0.3, 3200, 1, 0.1, 'highpass'); bip(1600, 0.25, 0.04, 'sawtooth', 200); break;
    case 'krach': souffle(0.2, 300, 0.8, 0.12, 'lowpass'); break;
    case 'palier': [523, 659, 784, 1046].forEach((f, i) => bip(f, 0.12, 0.05, 'square', 0, i * 0.07)); break;
    case 'perdu': bip(440, 1.1, 0.12, 'sawtooth', 50); souffle(0.9, 400, 0.6, 0.2, 'lowpass'); break;
    case 'record': [523, 659, 784, 1046, 1318].forEach((f, i) => bip(f, 0.18, 0.06, 'triangle', 0, i * 0.09)); break;
    case 'menu': bip(660, 0.04, 0.05); break;
  }
}

/* ---------- Le style de la borne, injecté une fois ---------- */
const CSS = `
.arc-calque{position:fixed;inset:0;z-index:2000;display:grid;place-items:center;background:radial-gradient(ellipse at 50% 40%,#0d0e10 0,#020203 70%);color:var(--os,#ebe8e1);font:400 13px/1.5 var(--mono,ui-monospace,monospace);user-select:none;outline:none;animation:arc-fondu .25s ease-out}
@keyframes arc-fondu{from{opacity:0}}
.arc-borne{display:grid;gap:10px;padding:12px 16px 10px;background:#0d0e10;border:2px solid var(--g2,#2b2d31);box-shadow:0 0 0 6px #020203,0 40px 90px rgba(0,0,0,.85)}
.arc-fronton{margin:0;text-align:center;font:900 30px/1 var(--pochoir,Impact,sans-serif);text-transform:uppercase;letter-spacing:.05em;color:var(--os,#ebe8e1);text-shadow:0 0 18px rgba(61,255,107,.35),3px 3px 0 #000}
.arc-fronton span{color:var(--vert,#3dff6b)}
.arc-ecran{position:relative;padding:9px;background:#020203;border:3px solid #141518;border-radius:10px;box-shadow:inset 0 0 30px rgba(0,0,0,.9)}
.arc-ecran canvas{display:block;image-rendering:pixelated;border-radius:3px;cursor:crosshair}
.arc-ecran::after{content:"";position:absolute;inset:9px;border-radius:3px;pointer-events:none;background:repeating-linear-gradient(0deg,rgba(255,255,255,.035) 0 1px,transparent 1px 3px),radial-gradient(ellipse at center,transparent 60%,rgba(0,0,0,.45) 100%)}
.arc-choix{position:absolute;left:0;right:0;bottom:13%;z-index:1;display:flex;justify-content:center;gap:12px}
.arc-choix[hidden]{display:none}
.arc-choix button{min-width:150px;padding:8px 18px;border:1px solid var(--g2,#2b2d31);background:rgba(2,2,3,.85);color:var(--os2,#b8b5ae);font:900 20px/1 var(--pochoir,Impact,sans-serif);text-transform:uppercase;cursor:pointer}
.arc-choix button.sel,.arc-choix button:hover{background:var(--vert,#3dff6b);border-color:var(--vert,#3dff6b);color:#000}
.arc-pied{display:flex;align-items:center;gap:16px;font-size:11px;color:var(--gris,#74767b)}
.arc-pied b{color:var(--vert,#3dff6b);font-weight:500}
.arc-pied .arc-aide{flex:1}
.arc-quitter{padding:5px 11px 4px;border:1px solid var(--g2,#2b2d31);background:none;color:var(--os2,#b8b5ae);font:900 14px/1 var(--pochoir,Impact,sans-serif);text-transform:uppercase;cursor:pointer}
.arc-quitter small{margin-left:8px;font:500 10px var(--mono,monospace);text-transform:none;color:var(--gris,#74767b)}
.arc-quitter:hover{background:var(--vert,#3dff6b);border-color:var(--vert,#3dff6b);color:#000}
.arc-quitter:hover small{color:#000}
`;
function poserStyle() {
  if (document.getElementById('bobi-arcade-style')) return;
  const s = document.createElement('style');
  s.id = 'bobi-arcade-style';
  s.textContent = CSS;
  document.head.appendChild(s);
}

/* ---------- Les sprites, dessinés à la main ---------- */
const PAQUET = ['#####..', '#vvv##.', '#vvv###', '#vvv##.', '#####..'];
const CLE = ['###....', '#.#####', '###.#.#'];
function sprite(ctx, motif, x, y, couleurs) {
  for (let j = 0; j < motif.length; j++)
    for (let i = 0; i < motif[j].length; i++) {
      const c = couleurs[motif[j][i]];
      if (c) { ctx.fillStyle = c; ctx.fillRect(x + i, y + j, 1, 1); }
    }
}

/* ---------- La borne ---------- */
let ouvert = false;

export function jouerArcade({ meilleur = 0, fin } = {}) {
  if (ouvert) return;
  ouvert = true;
  meilleur = Math.max(0, Math.floor(Number(meilleur) || 0));
  poserStyle();
  const az = /^fr/i.test(navigator.language || '');
  const DEPL = az ? 'ZQSD' : 'WASD';

  const calque = document.createElement('div');
  calque.className = 'arc-calque';
  calque.tabIndex = -1;
  calque.setAttribute('role', 'dialog');
  calque.setAttribute('aria-modal', 'true');
  calque.setAttribute('aria-label', 'Borne d\'arcade Braque Internet');
  calque.innerHTML = `
    <div class="arc-borne">
      <p class="arc-fronton">Braque <span>Internet</span></p>
      <div class="arc-ecran"><canvas width="${LW}" height="${LH}" aria-label="Écran de la borne"></canvas>
        <div class="arc-choix" hidden><button type="button" data-act="rejouer" class="sel">Rejouer</button><button type="button" data-act="quitter">Quitter</button></div></div>
      <div class="arc-pied"><span>une borne DBV</span>
        <span class="arc-aide"><b>Flèches</b> ou <b>${DEPL}</b> (ou la souris) bouger, <b>Espace</b> ou clic chiffrer, <b>P</b> pause</span>
        <button type="button" class="arc-quitter" data-act="quitter">Quitter<small>Échap</small></button></div>
    </div>`;
  const $ = (s) => calque.querySelector(s);
  document.body.appendChild(calque);
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  calque.focus({ preventScroll: true });
  const canvas = $('canvas'), ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const choix = $('.arc-choix'), boutons = [$('[data-act="rejouer"]'), $('.arc-choix [data-act="quitter"]')];

  function redimensionner() {
    const dpr = window.devicePixelRatio || 1;
    const autour = $('.arc-fronton').offsetHeight + $('.arc-pied').offsetHeight + 70;
    const smax = Math.max(0.5, Math.min((window.innerWidth - 70) / LW, (window.innerHeight - autour) / LH));
    let s = Math.floor(smax * dpr) / dpr;
    if (s < smax * 0.8 || s <= 0) s = smax;
    canvas.style.width = Math.round(LW * s) + 'px';
    canvas.style.height = Math.round(LH * s) + 'px';
  }
  redimensionner();

  /* état de la borne (B) et de la partie en cours (J) */
  const B = { etat: 'titre', t: 0, record: meilleur, meilleurSeance: 0, touches: new Set(), souris: null, pilote: 'clavier', sel: 0, nouveauRecord: false, finT: 0, pause: false };
  let J = null, phrase = '';
  const fondDecor = { poussiere: [], courbe: [], decal: 0, grille: 0, bandeau: 0, texteBandeau: '' };
  for (let i = 0; i < 40; i++) fondDecor.poussiere.push({ x: Math.random() * LW, y: hasard(HAUT, BAS), z: hasard(0.15, 0.8) });
  for (let i = 0; i < 60; i++) fondDecor.courbe.push(80 + Math.sin(i * 0.3) * 10 + hasard(-4, 4));

  function nouvellePartie() {
    J = {
      t: 0, niveau: 1, vitesse: 70, dist: 0, butin: 0, serie: 0, froles: 0, murs: 0, euros: 0,
      p: { x: 40, y: (HAUT + BAS) / 2, vx: 0, vy: 0, vies: 3, invul: 1.2, cles: 1, chiffre: 0, trace: [] },
      murs_: [], cotes: [], pieces: [], cles: [], scans: [], eclats: [], bulles: [],
      tMur: 1.2, tChute: 4, tVerte: 2.5, tScan: 3, tCle: 14, dernierTrou: (HAUT + BAS) / 2,
      secousse: 0, flash: 0, banniere: { texte: 'CONNEXION ETABLIE', t: 1.8 }, mort: 0
    };
    B.etat = 'jeu'; B.pause = false; B.nouveauRecord = false; B.mouvSouris = 0;
    phrase = '';
    choix.hidden = true;
    son('piece');
  }
  const mult = () => Math.min(8, 1 + Math.floor(J.serie / 8));
  function gagner(n, x, y, texte) {
    const v = n * (texte === null ? 1 : mult());
    J.butin += v;
    if (texte !== null && x != null) J.bulles.push({ x, y, texte: texte || '+' + v, t: 0.8, c: VERT });
  }
  function eclats(x, y, n, c, vit = 60) {
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = hasard(0.3, 1) * vit; J.eclats.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: hasard(0.3, 0.7), c }); }
  }

  /* les apparitions */
  const intervalleMur = (n) => Math.max(0.95, 2.3 - 0.17 * (n - 1));
  function poserMur() {
    const n = J.niveau, gh = Math.max(15, 30 - 2 * (n - 1));
    const amp = n >= 3 ? Math.min(30, (n - 2) * 6) * hasard(0.5, 1) : 0;
    const portee = VJ * intervalleMur(n) * 0.75;
    const gy = borne(J.dernierTrou + hasard(-portee, portee), HAUT + gh + amp + 3, BAS - gh - amp - 3);
    const m = { x: LW + 4, gy, gh, amp, freq: hasard(0.8, 1.6), phase: Math.random() * 6.28, trous: [], perce: false, frole: false, passe: false, touche: false };
    m.y = gy;
    J.murs_.push(m);
    // une traînée d'euros qui mène au trou
    const ecart = J.vitesse * intervalleMur(n), x0 = LW + 4 - ecart * 0.78, x1 = LW - 8, k = 5 + Math.floor(Math.random() * 3);
    const y0 = J.dernierTrou, ond = hasard(-10, 10);
    for (let i = 0; i < k; i++) {
      const u = i / (k - 1), y = borne(y0 + (gy - y0) * u + Math.sin(u * Math.PI) * ond, HAUT + 4, BAS - 4);
      J.pieces.push({ x: x0 + (x1 - x0) * u, y });
    }
    J.dernierTrou = gy;
  }
  function poserCote(verte) {
    const pct = verte ? '+' + Math.floor(hasard(2, 19)) + '%' : '-' + Math.floor(hasard(3, 41)) + '%';
    const texte = !verte && Math.random() < 0.4 ? pioche(SIGLES) + ' ' + pct : pct;
    const w = largeur(texte) + 4;
    if (verte) J.cotes.push({ texte, w, h: 9, verte, x: hasard(190, LW), y: BAS, vx: J.vitesse * 0.45, vy: -hasard(26, 44), ay: 0, frole: false });
    else J.cotes.push({ texte, w, h: 9, verte, x: hasard(130, LW + 20), y: HAUT - 9, vx: J.vitesse * hasard(0.3, 0.55), vy: hasard(8, 20), ay: 50 + J.niveau * 6, frole: false });
  }
  function poserScan() {
    const n = J.niveau, double = n >= 7 && Math.random() < 0.5;
    const alerte = Math.max(0.65, 1.1 - (n - 5) * 0.08);
    const y = borne(J.p.y + hasard(-18, 18), HAUT + 5, BAS - 5);
    J.scans.push({ y, alerte, t: 0, actif: 0, frole: false });
    if (double) J.scans.push({ y: borne(y + (Math.random() < 0.5 ? -1 : 1) * hasard(30, 50), HAUT + 5, BAS - 5), alerte: alerte + 0.25, t: 0, actif: 0, frole: false });
  }

  /* la partie, à pas fixe */
  function majJeu(dt) {
    const p = J.p;
    if (J.mort > 0) {
      J.mort -= dt;
      majEclats(dt, 0);
      if (J.mort <= 0) terminer();
      return;
    }
    J.t += dt;
    const n = Math.min(9, 1 + Math.floor(J.t / 20));
    if (n > J.niveau) { J.niveau = n; J.banniere = { texte: PALIERS[n] || 'PLUS VITE', t: 1.8 }; son('palier'); }
    J.vitesse = Math.min(210, 70 + J.t * 1.2);
    const dx = J.vitesse * dt;
    J.dist += dx;
    gagner(dx * 0.05, null, null, null);
    if (J.banniere) { J.banniere.t -= dt; if (J.banniere.t <= 0) J.banniere = null; }
    J.secousse = Math.max(0, J.secousse - dt); J.flash = Math.max(0, J.flash - dt);
    p.invul = Math.max(0, p.invul - dt); p.chiffre = Math.max(0, p.chiffre - dt);

    // le paquet : clavier, ou souris si elle a bougé en dernier
    const k = B.touches;
    let cx = (k.has('ArrowRight') || k.has('KeyD') ? 1 : 0) - (k.has('ArrowLeft') || k.has('KeyA') ? 1 : 0);
    let cy = (k.has('ArrowDown') || k.has('KeyS') ? 1 : 0) - (k.has('ArrowUp') || k.has('KeyW') ? 1 : 0);
    let tvx = cx * VJ * 0.8, tvy = cy * VJ;
    if (B.pilote === 'souris' && B.souris) {
      tvx = borne((B.souris.x - p.x) * 7, -VJ * 0.8, VJ * 0.8);
      tvy = borne((B.souris.y - p.y) * 7, -VJ, VJ);
    }
    p.vx += (tvx - p.vx) * Math.min(1, dt * 14);
    p.vy += (tvy - p.vy) * Math.min(1, dt * 14);
    p.x = borne(p.x + p.vx * dt, 8, 210);
    p.y = borne(p.y + p.vy * dt, HAUT + 2, BAS - 3);
    p.trace.unshift({ x: p.x, y: p.y });
    if (p.trace.length > 9) p.trace.pop();

    // les minuteries d'apparition
    if ((J.tMur -= dt) <= 0) { poserMur(); J.tMur = intervalleMur(n); }
    if ((J.tVerte -= dt) <= 0) { poserCote(true); J.tVerte = hasard(3.5, 6); }
    if (n >= 2 && (J.tChute -= dt) <= 0) { poserCote(false); J.tChute = Math.max(0.6, 3.2 - 0.33 * (n - 2)) * hasard(0.7, 1.2); }
    if (n >= 5 && (J.tScan -= dt) <= 0) { poserScan(); J.tScan = Math.max(2.6, 7 - 0.8 * (n - 5)) * hasard(0.8, 1.2); }
    if ((J.tCle -= dt) <= 0) { if (p.cles < 3) J.cles.push({ x: LW + 4, y: hasard(HAUT + 10, BAS - 10) }); J.tCle = hasard(15, 21); }

    // la boîte du paquet
    const bx0 = p.x - 2.5, bx1 = p.x + 2.5, by0 = p.y - 1.5, by1 = p.y + 1.5;
    const proteg = p.chiffre > 0 || p.invul > 0;

    // pare-feux
    for (const m of J.murs_) {
      m.x -= dx;
      m.y = m.gy + (m.amp ? Math.sin(J.t * m.freq + m.phase) * m.amp : 0);
      const haut = m.y - m.gh, bas = m.y + m.gh;
      if (!m.passe && m.x + 8 < bx0) { m.passe = true; if (!m.touche) J.murs++; }
      if (bx1 > m.x - 2 && bx0 < m.x + 10) {
        const dansTrou = by0 >= haut && by1 <= bas;
        const dansBreche = m.trous.some(([a, b]) => by0 >= a && by1 <= b);
        const chevauche = bx1 > m.x && bx0 < m.x + 8;
        if (chevauche && !dansTrou && !dansBreche) {
          if (p.chiffre > 0) {
            m.trous.push([p.y - 8, p.y + 8]);
            eclats(m.x + 4, p.y, 14, OS2, 70);
            if (!m.perce) { m.perce = true; gagner(25, p.x, p.y - 6, 'PERCE'); son('casse'); }
          } else if (!proteg) { touche(); m.touche = true; }
        } else if (!m.frole && !m.touche && dansTrou && (by0 - haut < 4 || bas - by1 < 4)) {
          m.frole = true; J.froles++; J.serie++; gagner(5, p.x, p.y - 6, 'FROLE'); son('frole');
        }
      }
    }
    J.murs_ = J.murs_.filter((m) => m.x > -12);

    // cotes : les vertes montent et se ramassent, les autres chutent et font mal
    for (const c of J.cotes) {
      c.x += c.vx * dt - dx; c.vy += c.ay * dt; c.y += c.vy * dt;
      if (c.verte) c.y += Math.sin(J.t * 4 + c.x * 0.05) * 0.2;
      const touche_ = bx1 > c.x && bx0 < c.x + c.w && by1 > c.y && by0 < c.y + c.h;
      if (c.verte) {
        if (touche_) { c.mort = true; J.serie += 2; gagner(50, c.x + c.w / 2, c.y - 4); eclats(c.x + c.w / 2, c.y + 4, 10, VERT, 50); son('verte'); }
        if (c.y < HAUT - 10) c.mort = true;
      } else {
        if (touche_) {
          if (p.chiffre > 0) { c.mort = true; gagner(30, c.x + c.w / 2, c.y - 4, 'SOLDE'); eclats(c.x + c.w / 2, c.y + 4, 16, OS, 70); son('casse'); }
          else if (!proteg) { touche(); c.mort = true; eclats(c.x + c.w / 2, c.y + 4, 16, OS, 70); }
        } else if (!c.frole && bx1 > c.x - 4 && bx0 < c.x + c.w + 4 && by1 > c.y - 4 && by0 < c.y + c.h + 4) {
          c.frole = true; J.froles++; J.serie++; gagner(5, p.x, p.y - 6, 'FROLE'); son('frole');
        }
        // la cote s'écrase en bas : krach
        if (c.y + c.h >= BAS) { c.mort = true; eclats(c.x + c.w / 2, BAS - 1, 12, GRIS, 45); J.secousse = Math.max(J.secousse, 0.08); son('krach'); }
      }
      if (c.x + c.w < -4) c.mort = true;
    }
    J.cotes = J.cotes.filter((c) => !c.mort);

    // euros et clés
    for (const e of J.pieces) {
      e.x -= dx;
      if (Math.abs(e.x - p.x) < 5 && Math.abs(e.y - p.y) < 5) { e.pris = true; J.euros++; J.serie++; gagner(10, null, null); son('euro', J.serie); eclats(e.x, e.y, 3, VERT, 30); }
    }
    J.pieces = J.pieces.filter((e) => !e.pris && e.x > -6);
    for (const c of J.cles) {
      c.x -= dx;
      if (Math.abs(c.x + 3 - p.x) < 6 && Math.abs(c.y + 1 - p.y) < 5) { c.pris = true; p.cles = Math.min(3, p.cles + 1); J.bulles.push({ x: p.x, y: p.y - 6, texte: 'CLE', t: 0.8, c: OS }); son('cle'); }
    }
    J.cles = J.cles.filter((c) => !c.pris && c.x > -10);

    // scans : une ligne annoncée, puis le faisceau
    for (const s of J.scans) {
      s.t += dt;
      if (s.t < s.alerte) { if (Math.floor(s.t * 8) !== Math.floor((s.t - dt) * 8) && Math.floor(s.t * 8) % 2 === 0) son('alerte'); continue; }
      if (!s.actif) { s.actif = 1; son('scan'); }
      if (s.t < s.alerte + 0.32) {
        const d = Math.abs(p.y - s.y);
        if (d < 3) { if (!proteg) touche(); }
        else if (d < 8 && !s.frole) { s.frole = true; J.froles++; J.serie++; gagner(5, p.x, p.y - 6, 'FROLE'); son('frole'); }
      } else s.fini = true;
    }
    J.scans = J.scans.filter((s) => !s.fini);

    majEclats(dt, dx);
    for (const b of J.bulles) { b.t -= dt; b.y -= 14 * dt; b.x -= dx * 0.3; }
    J.bulles = J.bulles.filter((b) => b.t > 0);
  }
  function majEclats(dt, dx) {
    for (const e of J.eclats) { e.t -= dt; e.x += e.vx * dt - dx; e.y += e.vy * dt; e.vx *= 0.96; e.vy *= 0.96; }
    J.eclats = J.eclats.filter((e) => e.t > 0);
  }
  function touche() {
    const p = J.p;
    p.vies--;
    p.invul = 1.5;
    J.serie = 0;
    J.secousse = 0.35; J.flash = 0.1;
    eclats(p.x, p.y, 22, VERT, 90);
    J.bulles.push({ x: p.x, y: p.y - 6, texte: 'INTERCEPTE', t: 0.9, c: OS });
    son('touche');
    if (p.vies <= 0) { J.mort = 1.4; son('perdu'); }
  }
  function chiffrer() {
    const p = J.p;
    if (p.chiffre > 0 || J.mort > 0) return;
    if (p.cles <= 0) { son('vide'); J.bulles.push({ x: p.x, y: p.y - 6, texte: 'PAS DE CLE', t: 0.6, c: GRIS }); return; }
    p.cles--;
    p.chiffre = 0.9;
    son('chiffre');
  }
  function terminer() {
    const score = Math.floor(J.butin);
    B.meilleurSeance = Math.max(B.meilleurSeance, score);
    B.nouveauRecord = score > B.record;
    if (B.nouveauRecord) { B.record = score; son('record'); }
    B.etat = 'fin'; B.finT = 0; B.sel = 0;
    majChoix();
    choix.hidden = false;
  }
  function majChoix() { boutons.forEach((b, i) => b.classList.toggle('sel', i === B.sel)); }

  /* le décor qui défile */
  function majDecor(dt, v) {
    const d = fondDecor;
    d.grille = (d.grille + v * 0.5 * dt) % 16;
    for (const s of d.poussiere) { s.x -= v * s.z * dt; if (s.x < 0) { s.x += LW; s.y = hasard(HAUT, BAS); } }
    d.decal += v * 0.4 * dt;
    while (d.decal >= 6) {
      d.decal -= 6;
      d.courbe.shift();
      const der = d.courbe[d.courbe.length - 1], chute = J && B.etat === 'jeu' ? 0.15 * J.niveau : 0;
      d.courbe.push(borne(der + hasard(-5, 5) + chute, HAUT + 20, BAS - 8));
      if (d.courbe[d.courbe.length - 1] >= BAS - 9) d.courbe[d.courbe.length - 1] = hasard(HAUT + 25, HAUT + 60);
    }
    d.bandeau += 26 * dt;
    if (!d.texteBandeau || d.bandeau > largeur(d.texteBandeau) + LW) { d.bandeau = 0; d.texteBandeau = texteBandeau(); }
  }
  function texteBandeau() {
    const cac = J ? -(J.butin / 4000) - 0.1 : -0.42;
    const pct = (v) => (v >= 0 ? '+' : '') + v.toFixed(2).replace('.', ',') + '%';
    const items = ['CAC 40 ' + pct(cac)];
    const l = BANDEAU.slice().sort(() => Math.random() - 0.5).slice(0, 4);
    for (const nom of l) items.push(nom + ' ' + pct(nom === 'DETTE DE MERCURE' ? hasard(1, 9) : hasard(-14, 3)));
    return items.join('     ');
  }

  /* dessin */
  function dessiner() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = NOIR; ctx.fillRect(0, 0, LW, LH);
    const sec = J && B.etat === 'jeu' && J.secousse > 0 ? 2 : 0;
    ctx.save();
    if (sec) ctx.translate(Math.round(hasard(-sec, sec)), Math.round(hasard(-sec, sec)));
    dessinerFond();
    if (J && (B.etat === 'jeu' || B.etat === 'fin')) dessinerPartie();
    ctx.restore();
    dessinerBandeaux();
    if (B.etat === 'titre') dessinerTitre();
    if (B.etat === 'jeu' && J.mort > 0) brouiller(1 - J.mort / 1.4);
    if (B.etat === 'jeu' && B.pause) voile('PAUSE', 'ESPACE OU P POUR REPRENDRE');
    if (B.etat === 'fin') dessinerFin();
    if (J && J.flash > 0 && B.etat === 'jeu') { ctx.fillStyle = 'rgba(235,232,225,.25)'; ctx.fillRect(0, 0, LW, LH); }
  }
  function dessinerFond() {
    const d = fondDecor;
    ctx.fillStyle = ENCRE;
    for (let x = -Math.round(d.grille); x < LW; x += 16) ctx.fillRect(x, HAUT, 1, BAS - HAUT);
    for (let y = HAUT + 6; y < BAS; y += 16) ctx.fillRect(0, y, LW, 1);
    // la courbe du CAC, qui ne fait que descendre quand tu joues bien
    for (let i = 0; i < d.courbe.length - 1; i++) {
      const x0 = i * 6 - d.decal, y0 = d.courbe[i], y1 = d.courbe[i + 1];
      for (let k = 0; k < 6; k++) {
        const x = Math.round(x0 + k), y = Math.round(y0 + (y1 - y0) * k / 6);
        if (x < 0 || x >= LW) continue;
        ctx.fillStyle = NUIT; ctx.fillRect(x, y, 1, 1);
        if (x % 3 === 0) { ctx.fillStyle = '#071d0e'; for (let yy = y + 3 + (x % 2) * 2; yy < BAS; yy += 4) ctx.fillRect(x, yy, 1, 1); }
      }
    }
    for (const s of d.poussiere) { ctx.fillStyle = s.z > 0.55 ? G2 : G3; ctx.fillRect(Math.round(s.x), Math.round(s.y), 1, 1); }
  }
  function dessinerPartie() {
    const p = J.p, t = J.t;
    // scans
    for (const s of J.scans) {
      const y = Math.round(s.y);
      if (s.t < s.alerte) {
        if (Math.floor(s.t * 8) % 2 === 0) { ctx.fillStyle = GRIS; for (let x = 0; x < LW; x += 4) ctx.fillRect(x, y, 2, 1); ctx.fillStyle = OS; ecrire(ctx, 'SCAN', LW - 20, y - 7, 1); }
      } else { ctx.fillStyle = VERT; ctx.fillRect(0, y - 1, LW, 3); ctx.fillStyle = OS; ctx.fillRect(0, y, LW, 1); }
    }
    // euros
    ctx.fillStyle = VERT;
    for (const e of J.pieces) ecrire(ctx, '€', Math.round(e.x) - 1, Math.round(e.y + Math.sin(t * 6 + e.x * 0.1) * 0.8) - 2, 1);
    // clés
    for (const c of J.cles) sprite(ctx, CLE, Math.round(c.x), Math.round(c.y), { '#': Math.floor(t * 4) % 2 ? VERT : OS });
    // pare-feux
    for (const m of J.murs_) {
      const x = Math.round(m.x), haut = Math.round(m.y - m.gh), bas = Math.round(m.y + m.gh);
      for (let y = HAUT; y < BAS; y++) {
        if (y >= haut && y < bas) continue;
        if (m.trous.some(([a, b]) => y >= a && y < b)) continue;
        const rang = Math.floor((y - HAUT) / 3), joint = (y - HAUT) % 3 === 2;
        ctx.fillStyle = joint ? G2 : GRIS; ctx.fillRect(x, y, 8, 1);
        if (!joint) { ctx.fillStyle = G2; ctx.fillRect(x + (rang % 2 ? 2 : 5), y, 1, 1); }
        if (y % 6 === 0) { ctx.fillStyle = (Math.floor(t * 3) + y) % 4 === 0 ? VERT : NUIT; ctx.fillRect(x + 3, y, 2, 1); }
      }
      ctx.fillStyle = OS; ctx.fillRect(x - 1, haut - 1, 10, 1); ctx.fillRect(x - 1, bas, 10, 1);
    }
    // cotes
    for (const c of J.cotes) {
      const x = Math.round(c.x), y = Math.round(c.y);
      ctx.fillStyle = c.verte ? VERT : OS; ctx.fillRect(x, y, c.w, c.h);
      ctx.fillStyle = c.verte ? NUIT : G2; ctx.fillRect(x, y + c.h - 1, c.w, 1);
      ctx.fillStyle = NOIR; ecrire(ctx, c.texte, x + 2, y + 2, 1);
    }
    // la traînée et le paquet
    if (J.mort <= 0) {
      for (let i = 1; i < p.trace.length; i++) { const q = p.trace[i]; ctx.fillStyle = i < 4 ? VERT : NUIT; ctx.fillRect(Math.round(q.x) - 4 - i, Math.round(q.y), 1, 1); }
      const clignote = p.invul > 0 && Math.floor(p.invul * 12) % 2 === 0;
      if (!clignote) {
        const ch = p.chiffre > 0;
        sprite(ctx, PAQUET, Math.round(p.x) - 3, Math.round(p.y) - 2, { '#': ch ? VERT : OS, v: ch ? (Math.random() < 0.5 ? NOIR : OS) : VERT });
        if (ch) { ctx.fillStyle = 'rgba(61,255,107,.35)'; ctx.fillRect(Math.round(p.x) - 5, Math.round(p.y) - 4, 11, 9); }
      }
    }
    // éclats et petites annonces
    for (const e of J.eclats) { ctx.fillStyle = e.c; ctx.fillRect(Math.round(e.x), Math.round(e.y), 1, 1); }
    for (const b of J.bulles) { ctx.fillStyle = b.c; ecrire(ctx, b.texte, Math.round(b.x - largeur(b.texte) / 2), Math.round(b.y), 1); }
    if (J.banniere && B.etat === 'jeu') {
      const tx = J.banniere.texte, w = largeur(tx, 2), x = Math.round(LW / 2 - w / 2), y = 70;
      if (Math.floor(J.banniere.t * 6) % 2 || J.banniere.t < 1.2) {
        ctx.fillStyle = 'rgba(2,2,3,.8)'; ctx.fillRect(x - 5, y - 4, w + 10, 18);
        ctx.fillStyle = VERT; ecrire(ctx, tx, x, y, 2);
      }
    }
  }
  function dessinerBandeaux() {
    // en haut : le score
    ctx.fillStyle = NOIR; ctx.fillRect(0, 0, LW, HAUT - 1);
    ctx.fillStyle = G2; ctx.fillRect(0, HAUT - 1, LW, 1);
    const enJeu = J && B.etat !== 'titre';
    const butin = enJeu ? J.butin : 0;
    ctx.fillStyle = GRIS; ecrire(ctx, 'BUTIN', 3, 4, 1);
    ctx.fillStyle = OS; ecrire(ctx, milliers(butin) + ' €', 25, 4, 1);
    let x = 25 + largeur(milliers(butin) + ' €') + 5;
    if (enJeu && mult() > 1) { ctx.fillStyle = VERT; ecrire(ctx, 'X' + mult(), x, 4, 1); }
    x = 112;
    if (enJeu) {
      for (let i = 0; i < 3; i++) sprite(ctx, ['###.', '#v##', '###.'], x + i * 6, 4, { '#': i < J.p.vies ? OS : G2, v: i < J.p.vies ? VERT : G2 });
      for (let i = 0; i < 3; i++) sprite(ctx, CLE, x + 22 + i * 9, 5, { '#': i < J.p.cles ? VERT : G2 });
      ctx.fillStyle = GRIS; ecrire(ctx, 'NIV ' + J.niveau, x + 52, 4, 1);
    }
    const rec = 'RECORD ' + milliers(Math.max(B.record, enJeu ? J.butin : 0)) + ' €';
    ctx.fillStyle = enJeu && J.butin > B.record ? VERT : GRIS; ecrire(ctx, rec, LW - largeur(rec) - 3, 4, 1);
    // en bas : le téléscripteur de la Cote
    ctx.fillStyle = ENCRE; ctx.fillRect(0, BAS + 1, LW, LH - BAS - 1);
    ctx.fillStyle = G2; ctx.fillRect(0, BAS + 1, LW, 1);
    ctx.fillStyle = OS2; ecrire(ctx, fondDecor.texteBandeau, Math.round(LW - fondDecor.bandeau), BAS + 5, 1);
  }
  function centre(t, y, n, c) { ctx.fillStyle = c; ecrire(ctx, t, Math.round(LW / 2 - largeur(t, n) / 2), y, n); }
  function dessinerTitre() {
    ctx.fillStyle = 'rgba(2,2,3,.55)'; ctx.fillRect(0, HAUT, LW, BAS - HAUT);
    const g = Math.random() < 0.04 ? Math.round(hasard(-3, 3)) : 0;
    centre('BRAQUE', 23, 4, NUIT); centre('BRAQUE', 22, 4, OS);
    ctx.fillStyle = VERT; ecrire(ctx, 'INTERNET', Math.round(LW / 2 - largeur('INTERNET', 4) / 2) + g, 48, 4);
    centre('UNE BORNE DBV. UN EURO LA PARTIE.', 74, 1, GRIS);
    centre('TU ES UN PAQUET. VOLE CE QUE TU PEUX.', 88, 1, OS);
    centre('€ ET COTES VERTES : BUTIN. FROLER : BONUS.', 98, 1, OS2);
    centre('PARE-FEUX, KRACHS ET SCANS : EVITE.', 106, 1, OS2);
    centre('ESPACE : CHIFFRER, PASSER AU TRAVERS. UNE CLE.', 114, 1, OS2);
    centre('FLECHES OU ' + DEPL + ', OU LA SOURIS', 122, 1, GRIS);
    if (Math.floor(B.t * 2) % 2 === 0) centre('ESPACE OU CLIC POUR JOUER', 138, 1, VERT);
    centre('RECORD ' + milliers(B.record) + ' €', 152, 1, GRIS);
    // le paquet de démonstration
    sprite(ctx, PAQUET, 60, Math.round(140 + Math.sin(B.t * 3) * 6), { '#': OS, v: VERT });
  }
  function voile(a, b) {
    ctx.fillStyle = 'rgba(2,2,3,.7)'; ctx.fillRect(0, HAUT, LW, BAS - HAUT);
    centre(a, 72, 3, OS);
    centre(b, 96, 1, VERT);
  }
  function dessinerFin() {
    ctx.fillStyle = 'rgba(2,2,3,.78)'; ctx.fillRect(0, HAUT, LW, BAS - HAUT);
    centre('CONNEXION PERDUE', 26, 2, OS);
    centre('BUTIN ' + milliers(J.butin) + ' €', 46, 2, VERT);
    if (B.nouveauRecord) { if (Math.floor(B.t * 3) % 2 === 0) centre('NOUVEAU RECORD', 66, 1, VERT); }
    else centre('RECORD ' + milliers(B.record) + ' €', 66, 1, GRIS);
    const min = Math.floor(J.t / 60), sec = Math.floor(J.t % 60);
    centre('TENU ' + (min ? min + ' MIN ' : '') + sec + ' S, NIVEAU ' + J.niveau, 80, 1, OS2);
    centre('PARE-FEUX PASSES ' + J.murs + ', FROLES ' + J.froles + ', € ' + J.euros, 89, 1, OS2);
    centre(phraseFin(), 103, 1, GRIS);
  }
  function phraseFin() {
    if (!phrase) {
      const s = J.butin;
      phrase = pioche(s < 1500 ? ['LA COTE NE T\'A MEME PAS REMARQUE.', 'PAS MEME UNE LIGNE DANS LE RAPPORT.', 'ILS ONT CRU A UN PIGEON SUR LE CABLE.']
        : s < 5000 ? ['UN PETIT RETRAIT. ILS ONT MIS CA SUR LES FRAIS.', 'DE QUOI PAYER UNE PINTE A PLUMEREAU. PRESQUE.']
        : s < 12000 ? ['ILS ONT SENTI PASSER LE COURANT D\'AIR.', 'UN STAGIAIRE VA SE FAIRE ENGUEULER DEMAIN.']
        : s < 25000 ? ['LE CAC A TOUSSE. UN TRADER A PLEURE.', 'REUNION DE CRISE A 8 H. CROISSANTS OFFERTS.']
        : ['BIENTOT ON BRAQUE INTERNET. POUR DE VRAI.', 'LA TOUR INDICE A CLIGNOTE. TOUT TOURS L\'A VU.']);
    }
    return phrase;
  }
  // l'écran qui se déchire quand la connexion tombe
  function brouiller(k) {
    const n = 4 + Math.floor(k * 14);
    for (let i = 0; i < n; i++) {
      const y = Math.floor(hasard(HAUT, BAS - 4)), h = Math.floor(hasard(1, 6)), d = Math.round(hasard(-12, 12) * k);
      ctx.drawImage(canvas, 0, y, LW, h, d, y, LW, h);
    }
    for (let i = 0; i < 120 * k; i++) { ctx.fillStyle = Math.random() < 0.5 ? OS : VERT; ctx.fillRect(Math.floor(Math.random() * LW), Math.floor(hasard(HAUT, BAS)), 1, 1); }
    if (k > 0.3) centre('CONNEXION PERDUE', 80, 2, OS);
  }

  /* entrées : tout passe par ici, en phase de capture, et le jeu derrière ne reçoit rien
     (sauf les relâchements, mouseup et keyup, pour qu'aucune touche ne reste coincée chez lui) */
  const versEcran = (e) => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * LW, y: (e.clientY - r.top) / r.height * LH, dedans: e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom }; };
  const DIRECTIONS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD']);
  function surTouche(e) {
    if (e.type === 'keyup') { B.touches.delete(e.code); return; }
    e.stopPropagation();
    if (e.type !== 'keydown' || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    reveillerSon();
    const c = e.code;
    B.touches.add(c);
    if (DIRECTIONS.has(c)) { B.pilote = 'clavier'; B.mouvSouris = 0; }
    if (e.repeat) return;
    if (c === 'Escape') { agir('quitter'); return; }
    const valider = c === 'Space' || c === 'Enter' || c === 'NumpadEnter';
    if (B.etat === 'titre') { if (valider) nouvellePartie(); }
    else if (B.etat === 'jeu') {
      if (c === 'KeyP' || (B.pause && valider)) { B.pause = !B.pause; son('menu'); }
      else if (c === 'Space' && !B.pause) chiffrer();
    } else if (B.etat === 'fin' && B.finT > 0.6) {
      if (c === 'ArrowLeft' || c === 'ArrowRight' || c === 'KeyA' || c === 'KeyD' || c === 'Tab') { B.sel = 1 - B.sel; majChoix(); son('menu'); }
      else if (c === 'KeyR') agir('rejouer');
      else if (valider) agir(B.sel === 0 ? 'rejouer' : 'quitter');
    }
  }
  function surSouris(e) {
    if (e.type !== 'mouseup' && e.type !== 'pointerup') e.stopPropagation();
    if (e.type.startsWith('pointer') || e.type === 'mouseup') return;
    const bouton = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (e.type === 'click') { if (bouton && calque.contains(bouton)) { e.preventDefault(); agir(bouton.dataset.act); } return; }
    if (e.type === 'contextmenu' || e.type === 'wheel' || e.type === 'dblclick' || e.type === 'auxclick') { e.preventDefault(); return; }
    if (e.type === 'mousemove') {
      const p = versEcran(e);
      // la souris ne prend la main qu'après un vrai mouvement : un effleurement ne gêne pas le clavier
      if (p.dedans && B.etat === 'jeu' && !B.pause && B.souris) {
        B.mouvSouris = (B.mouvSouris || 0) + Math.hypot(p.x - B.souris.x, p.y - B.souris.y);
        if (B.mouvSouris > 8) B.pilote = 'souris';
      }
      B.souris = { x: p.x, y: p.y };
      if (bouton && B.etat === 'fin') { const i = boutons.indexOf(bouton); if (i >= 0 && i !== B.sel) { B.sel = i; majChoix(); } }
      return;
    }
    if (e.type === 'mousedown') {
      reveillerSon();
      if (bouton) return;
      e.preventDefault();
      if (e.button !== 0) return;
      const p = versEcran(e);
      if (!p.dedans) return;
      if (B.etat === 'titre') nouvellePartie();
      else if (B.etat === 'jeu') { if (B.pause) B.pause = false; else chiffrer(); }
    }
  }
  function agir(act) {
    if (act === 'quitter') fermer();
    else if (act === 'rejouer' && B.etat === 'fin') nouvellePartie();
  }
  const opt = { capture: true, passive: false };
  const SOURIS = ['mousedown', 'mousemove', 'mouseup', 'click', 'dblclick', 'auxclick', 'contextmenu', 'wheel', 'pointerdown', 'pointermove', 'pointerup'];
  const surFlou = () => { B.touches.clear(); if (B.etat === 'jeu' && J && J.mort <= 0) B.pause = true; };
  for (const t of SOURIS) window.addEventListener(t, surSouris, opt);
  window.addEventListener('keydown', surTouche, opt);
  window.addEventListener('keypress', surTouche, opt);
  window.addEventListener('keyup', surTouche, opt);
  window.addEventListener('resize', redimensionner);
  window.addEventListener('blur', surFlou);
  function fermer() {
    if (!ouvert) return;
    ouvert = false;
    cancelAnimationFrame(raf);
    for (const t of SOURIS) window.removeEventListener(t, surSouris, opt);
    window.removeEventListener('keydown', surTouche, opt);
    window.removeEventListener('keypress', surTouche, opt);
    window.removeEventListener('keyup', surTouche, opt);
    window.removeEventListener('resize', redimensionner);
    window.removeEventListener('blur', surFlou);
    calque.remove();
    if (ac && ac.state === 'running') ac.suspend();
    // le meilleur butin de la séance, partie interrompue comprise
    const score = Math.max(B.meilleurSeance, J && B.etat === 'jeu' ? Math.floor(J.butin) : 0);
    if (typeof fin === 'function') fin({ score });
  }

  /* la boucle, à pas fixe */
  function maj(dt) {
    B.t += dt;
    const enCours = B.etat === 'jeu' && !B.pause;
    majDecor(dt, enCours ? J.vitesse : B.etat === 'titre' ? 45 : 12);
    if (enCours) majJeu(dt);
    if (B.etat === 'fin') B.finT += dt;
  }
  let raf = 0, dernier = 0, cumul = 0;
  function cadre(t) {
    if (!ouvert) return;
    raf = requestAnimationFrame(cadre);
    cumul += Math.min(0.25, Math.max(0, (t - dernier) / 1000));
    dernier = t;
    let n = 0;
    while (cumul >= PAS && n < 8) { maj(PAS); cumul -= PAS; n++; }
    if (n === 8) cumul = 0;
    dessiner();
  }
  fondDecor.texteBandeau = texteBandeau();
  raf = requestAnimationFrame((t) => { dernier = t; cadre(t); });
}
