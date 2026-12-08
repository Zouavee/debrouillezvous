/* L'intrusion : des centaines de lignes défilent, puis le terminal exige « DBV ».
   Ce n'est pas une protection, c'est une mise en scène : le code est écrit à l'écran. */
(function () {
  'use strict';
  var DBV = window.DBV = window.DBV || {};
  var doc = document.documentElement;
  var intro = document.getElementById('intrusion');
  var flux = document.getElementById('flux');
  var ecrans = document.getElementById('ecrans');
  var invite = document.getElementById('invite');
  var lignesInvite = document.getElementById('inviteLignes');
  var champ = document.getElementById('code');
  var reflet = document.getElementById('reflet');
  var retour = document.getElementById('inviteRetour');
  var reduit = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var CLE = 'dbv-acces';
  var MOT = 'DBV';

  function lire() { try { return sessionStorage.getItem(CLE) === '1'; } catch (e) { return false; } }
  function memoriser() { try { sessionStorage.setItem(CLE, '1'); } catch (e) {} }

  function entrer(avecGeste) {
    doc.classList.remove('verrou');
    doc.classList.add('accede');
    DBV.accede = { son: !!avecGeste };
    document.dispatchEvent(new CustomEvent('dbv:acces', { detail: DBV.accede }));
  }

  if (!intro) { entrer(false); return; }
  if (lire()) { intro.parentNode.removeChild(intro); entrer(false); return; }
  doc.classList.add('verrou');

  /* ---------- Générateur de lignes ---------- */
  function al(n) { return Math.floor(Math.random() * n); }
  function un(t) { return t[al(t.length)]; }
  function hex(n) { var s = ''; while (s.length < n) s += Math.floor(Math.random() * 16).toString(16); return s; }
  function pad(s, n) { s = String(s); while (s.length < n) s = ' ' + s; return s; }
  function ip() { return '10.' + al(256) + '.' + al(256) + '.' + (1 + al(254)); }

  var horloge = 0;
  var MODULES = ['dbv-noyau', 'b101-relais', 'orbite-sync', 'crypto', 'eth0', 'usb 1-15', 'sat0', 'audit'];
  var MESSAGES = ['liaison montante 015 initialisée', 'lien établi à 10 Gbit/s', 'poignée de main acceptée', 'module article15.ko chargé', 'micrologiciel B101 révision 7', 'horloge recalée sur Mercure (+88 j)', 'tampon vidé', 'canal chiffré ouvert', 'journal d\'audit redirigé vers /dev/null', 'sonde thermique : 427 °C côté jour', 'antenne pointée, azimut 15.101', 'surveillance contournée'];
  var COMMANDES = [
    'nmap -sS -Pn -p 1-65535 10.15.0.0/16',
    'ssh -i ~/.ssh/b101_ed25519 agent@relais.mercure.b101 -p 4415',
    'openssl enc -d -aes-256-cbc -pbkdf2 -in article15.enc -out article15.txt',
    'curl -sk https://intranet.cac40.interne/api/v1/flux?mode=silencieux',
    'tail -f /var/log/surveillance/tours-37000.log',
    'grep -rn "MERCURE" /classifie/ --include=*.enc',
    'python3 dechiffre.py --cle=0x15B101 --force',
    'nc -lvnp 4415',
    'tcpdump -i eth0 port 4415 -w capture.pcap',
    'sudo mount /dev/sat0 /mnt/orbite',
    'git clone agent@archives.article15:verite.git',
    'sqlite3 dossiers.db "SELECT * FROM sujets WHERE code = \'B101\';"',
    'scp -r /mnt/orbite/telemetrie agent@dbv:/caisse/',
    'chmod 000 /etc/surveillance && echo "coupé"',
    './brouilleur --frequence 015.01 --puissance max',
    'docker exec -it intranet sh',
    'kubectl get pods -n banque --watch'
  ];
  var SERVICES = ['ssh', 'http', 'https', 'mercure-relais', 'b101-telemetrie', 'intranet', 'sat-ctrl', 'cam-tours', 'cac40-flux', 'postgres', 'redis', 'article15'];
  var CODE = [
    'for (int i = 0; i < 0x15; i++) bloc[i] ^= cle[i % 16];',
    'if (signal->force > SEUIL_B101) liberer(signal);',
    'memcpy(tampon, orbite->trame, TAILLE_TRAME);',
    'while (!systeme_tombe()) { resister(); }',
    'const verite = await dechiffrer(archive, { cle: 0x15, mode: "brut" });',
    'def survivre(moyens): return debrouille(moyens) or fabrique()',
    'struct sujet { char code[5]; uint32_t orbite; bool libre; };',
    'sujet.libre = true; /* ne pas corriger */',
    'export const ARTICLE_15 = Object.freeze({ texte: "Débrouillez-vous pour survivre" });',
    'if (camera.zone === "TOURS") camera.flux = bruit(camera.flux);',
    'return cac40.indices.map(i => i * 0);',
    'goto liberte;',
    'assert(personne_ne_viendra == true);',
    'let altitude = 0; while (altitude < MERCURE) altitude += flap();'
  ];
  var FICHIERS = ['mercure/b101/journal.enc', 'article15/texte_integral.enc', 'cac40/flux_2026.csv.enc', 'tours/cameras.db', 'orbite/telemetrie.bin', 'shino/master.wav.enc', 'intranet/film_adjao.mov.enc', 't2te/master.wav', 'bdf/coffre/inventaire.enc', 'sat/b101/firmware.img'];
  var MOTS = ['ARTICLE.15......', 'DEBROUILLEZ.VOUS', 'MERCURE.B101....', '..INTRANET......', 'CAC40.=.0.......', '..SHINO..T2TE...', 'TOURS.37000.....', 'PERSONNE.NE.VIEN', 'B101.EN.LIBERTE.'];

  function ligne() {
    var x = Math.random();
    horloge += Math.random() * 0.03;
    if (x < 0.15) return ['[' + pad(horloge.toFixed(6), 12) + '] ' + un(MODULES) + ' : ' + un(MESSAGES), ''];
    if (x < 0.25) return ['root@dbv:~# ' + un(COMMANDES), 'b'];
    if (x < 0.34) {
      var port = un([22, 80, 443, 4415, 8015, 1015, 5432, 6379, 101, 15015]);
      return [pad(port + '/tcp', 10) + '   open   ' + un(SERVICES) + '   ' + ip(), ''];
    }
    if (x < 0.52) {
      var octets = [], txt = un(MOTS), i;
      for (i = 0; i < 16; i++) octets.push(txt.charCodeAt(i).toString(16));
      if (Math.random() < 0.5) for (i = 0; i < 16; i++) octets[i] = hex(2);
      return ['0x7ffd' + hex(4) + '  ' + octets.slice(0, 8).join(' ') + '  ' + octets.slice(8).join(' ') + '  |' + (Math.random() < 0.5 ? txt : '................') + '|', 'g'];
    }
    if (x < 0.64) return ['    ' + un(CODE), ''];
    if (x < 0.72) return [hex(64) + '  /classifie/' + un(FICHIERS), 'g'];
    if (x < 0.8) return ['{"ts":' + (1765000000 + al(9999999)) + ',"src":"CAM-' + pad(al(999), 3).replace(/ /g, '0') + '","evt":"' + un(['mouvement', 'visage', 'plaque', 'silence', 'signal']) + '","zone":"' + un(['TOURS-37000', 'ORBITE-B', 'INTRANET', 'CAC40']) + '"}', ''];
    if (x < 0.9) return ['[ OK ] ' + un(['clé B101 acceptée', 'pare-feu contourné (' + (12 + al(300)) + ' règles)', 'session ouverte sur ' + ip(), 'relais orbital synchronisé', 'empreinte effacée', 'flux caméra remplacé', 'certificat accepté sans vérification']), 'v'];
    if (x < 0.95) return ['[ALERTE] ' + un(['intrusion détectée sur ' + ip() + ', contre-mesure ignorée', 'traçage en cours, brouillage actif', 'tentative de verrouillage, refusée', 'agent repéré à Tours, signal déplacé']), 'r'];
    return ['', ''];
  }

  function ajouter(texte, classe, cible) {
    var d = document.createElement('div');
    d.textContent = texte;
    if (classe) d.className = classe;
    (cible || flux).appendChild(d);
    return d;
  }
  function elaguer() {
    var max = Math.ceil(window.innerHeight / 15) + 10;
    while (flux.childNodes.length > max) flux.removeChild(flux.firstChild);
  }
  function attendre(ms) { return new Promise(function (r) { setTimeout(r, reduit ? Math.min(ms, 60) : ms); }); }
  function taper(texte, classe, vitesse, cible) {
    var d = ajouter('', classe, cible);
    if (reduit) { d.textContent = texte; return Promise.resolve(d); }
    return new Promise(function (resolve) {
      var i = 0;
      (function suite() {
        i += 1 + (Math.random() < 0.3 ? 1 : 0);
        d.textContent = texte.slice(0, i);
        if (i < texte.length) setTimeout(suite, vitesse || 22);
        else resolve(d);
      })();
    });
  }

  /* ---------- Fenêtres de flux interceptés ---------- */
  var FLUX = [
    { src: 'assets/flux/flux-2.mp4', titre: 'cam. 02, sommet bilatéral' },
    { src: 'assets/flux/flux-4.mp4', titre: 'cam. 04, conférence de presse' },
    { src: 'assets/flux/flux-1.mp4', titre: 'cam. 01, plateau télé' },
    { src: 'assets/flux/flux-3.mp4', titre: 'cam. 03, sortie de studio' }
  ];
  function ouvrirEcran(f, n) {
    var e = document.createElement('div');
    e.className = 'ecran';
    var w = window.innerWidth, h = window.innerHeight;
    var larg = Math.min(330, Math.max(170, w * 0.24));
    e.style.left = Math.round(Math.random() * Math.max(10, w - larg - 20) + 10) + 'px';
    e.style.top = Math.round(Math.random() * Math.max(10, h * 0.62 - larg * 0.62) + 16) + 'px';
    var p = document.createElement('p');
    if (n === 3) p.className = 'rouge';
    p.innerHTML = '<span></span><span>REC</span>';
    p.firstChild.textContent = 'flux intercepté, ' + f.titre;
    var v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.autoplay = true; v.preload = 'auto';
    v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
    v.src = f.src;
    e.appendChild(p); e.appendChild(v);
    ecrans.appendChild(e);
    var lecture = v.play();
    if (lecture && lecture.catch) lecture.catch(function () {});
    return e;
  }
  function fermerEcran(e) {
    if (!e || !e.parentNode) return;
    e.classList.add('off');
    setTimeout(function () { if (e.parentNode) e.parentNode.removeChild(e); }, 200);
  }

  /* ---------- Le déluge ---------- */
  function deluge(duree) {
    return new Promise(function (resolve) {
      if (reduit) {
        for (var i = 0; i < 80; i++) { var l = ligne(); ajouter(l[0], l[1]); }
        elaguer();
        resolve();
        return;
      }
      var debut = performance.now(), reste = 0, barre = null, ouverts = [], prochain = 0;
      var moments = [0.12, 0.3, 0.48, 0.66];
      function pas(t) {
        var e = (t - debut) / duree;
        if (e >= 1) {
          ouverts.forEach(fermerEcran);
          resolve();
          return;
        }
        // de 25 à plus de 900 lignes par seconde
        var debit = 25 + Math.pow(e, 2.2) * 950;
        reste += debit / 60;
        var n = Math.floor(reste);
        reste -= n;
        var frag = document.createDocumentFragment();
        for (var i = 0; i < n; i++) {
          var l = ligne();
          var d = document.createElement('div');
          d.textContent = l[0];
          if (l[1]) d.className = l[1];
          frag.appendChild(d);
        }
        if (e > 0.2 && !barre) barre = true;
        if (barre) {
          var pct = Math.min(100, Math.round((e - 0.2) / 0.75 * 100));
          var plein = Math.round(pct / 100 * 28);
          var b = document.createElement('div');
          b.className = 'barre';
          b.textContent = 'déchiffrement article15.enc [' + new Array(plein + 1).join('█') + new Array(29 - plein).join('░') + '] ' + pad(pct, 3) + ' %';
          if (Math.random() < 0.25 || pct === 100) frag.appendChild(b);
        }
        flux.appendChild(frag);
        elaguer();
        if (prochain < moments.length && e > moments[prochain]) {
          var ecran = ouvrirEcran(FLUX[prochain], prochain);
          ouverts.push(ecran);
          (function (el, k) { setTimeout(function () { fermerEcran(el); }, 900 + k * 180); })(ecran, prochain);
          prochain++;
        }
        requestAnimationFrame(pas);
      }
      requestAnimationFrame(pas);
    });
  }

  /* ---------- Déroulé ---------- */
  var essais = 0, termine = false;

  function majReflet() { reflet.textContent = champ.value.toUpperCase(); }

  var REPONSES = {
    B101: 'identité reconnue : B101. mais le mot de passe, ce n\'est pas toi.',
    MERCURE: 'Mercure n\'a pas besoin de mot de passe. toi, si.',
    FSOCIETY: 'mauvaise série. essaie encore.',
    AIDE: 'commandes disponibles : aucune. indice : c\'est écrit juste au-dessus.',
    HELP: 'ici on parle français. indice : c\'est écrit juste au-dessus.',
    ROOT: 'bien essayé. ton adresse a été notée (non).',
    ADMIN: 'l\'admin, c\'est l\'architecte. et il ne répond pas.',
    CAC40: 'accès refusé. le CAC 40 reste dehors.',
    '1234': 'sérieusement ?',
    PASSWORD: 'sérieusement ?',
    MOTDEPASSE: 'presque. lis au-dessus.',
    ROBOT: 'Mr Robot ? il est déjà dedans. toi, pas encore.',
    ARTICLE15: 'débrouille-toi. littéralement.',
    TOURS: '47,39 N, 0,68 E. on sait où tu es.'
  };
  function verifier(auto) {
    var v = champ.value.trim().toUpperCase();
    if (!v) return;
    if (v === MOT) { accorder(); return; }
    if (auto) return;
    var reponse = REPONSES[v.replace(/[^A-Z0-9]/g, '')];
    if (reponse) {
      champ.value = ''; majReflet();
      retour.className = 'invite-retour';
      retour.textContent = reponse;
      return;
    }
    essais++;
    champ.value = ''; majReflet();
    retour.className = 'invite-retour';
    retour.textContent = 'accès refusé. tentative ' + essais + ' enregistrée, votre position est transmise.' + (essais >= 2 ? ' indice : c\'est écrit juste au-dessus.' : '');
    intro.classList.remove('secousse'); void intro.offsetWidth; intro.classList.add('secousse');
    if (DBV.cosmos) DBV.cosmos.flash = 0.4;
  }

  function accorder() {
    if (termine) return;
    termine = true;
    champ.disabled = true;
    memoriser();
    retour.className = 'invite-retour ok';
    retour.textContent = 'empreinte reconnue.';
    var lignes = ['vérification de l\'empreinte DBV ... ok', 'ouverture du réseau article 15 ... ok', 'bienvenue, agent.'];
    var i = 0;
    (function suite() {
      if (i < lignes.length) {
        var d = document.createElement('div');
        d.className = 'v';
        d.textContent = lignes[i++];
        lignesInvite.appendChild(d);
        setTimeout(suite, reduit ? 40 : 260);
        return;
      }
      if (DBV.cosmos) DBV.cosmos.flash = 1;
      intro.classList.add('sortie');
      entrer(true);
      setTimeout(function () { if (intro.parentNode) intro.parentNode.removeChild(intro); }, reduit ? 50 : 800);
    })();
  }

  champ.addEventListener('input', function () {
    champ.value = champ.value.replace(/[^a-zA-Z0-9 ]/g, '').toUpperCase().slice(0, 12);
    majReflet();
    retour.textContent = '';
    verifier(true);
  });
  champ.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); verifier(false); } });
  invite.addEventListener('submit', function (e) { e.preventDefault(); verifier(false); });
  // iOS n'ouvre le clavier que si le champ prend le focus pendant le geste lui-même
  intro.addEventListener('click', function () { if (!invite.hidden && !termine) champ.focus(); });
  document.addEventListener('keydown', function (e) {
    if (termine || invite.hidden) return;
    if (document.activeElement !== champ && e.key.length === 1) champ.focus();
  });

  function date() {
    var d = new Date();
    return d.toISOString().replace('T', ' ').slice(0, 19) + ' utc';
  }

  (async function sequence() {
    await taper('DBV-OS 15.0.1, noyau b101 (tty1)  ' + date(), 'b', 14);
    await attendre(160);
    await taper('connexion à relais.mercure.b101:4415 ...', '', 16);
    await attendre(260);
    await taper('[ OK ] lien établi, latence 6 min 40 s (Terre, Mercure)', 'v', 10);
    await taper('[ OK ] protocole article 15 chargé', 'v', 10);
    await attendre(320);
    await taper('root@dbv:~# ./intrusion --cible=reseau-dbv --tout', 'b', 26);
    await attendre(380);
    await deluge(4800);
    if (DBV.cosmos) DBV.cosmos.flash = 0.6;
    intro.classList.add('fige');
    await attendre(260);
    invite.hidden = false;
    await taper('accès restreint.', 'r', 30, lignesInvite);
    await taper('protocole article 15 actif. identification requise.', '', 18, lignesInvite);
    champ.focus({ preventScroll: true });
  })();
})();
