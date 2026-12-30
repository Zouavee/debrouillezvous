/* L'encodeur de la régie (un Worker) : il reçoit le son de la console et en fait du MP3.
   - la prise : 192 kb/s, rangée sur l'appareil toutes les deux secondes. Si l'onglet plante, rien n'est perdu ;
   - le direct : 128 kb/s, découpé en tranches de quatre secondes tout juste, envoyées une par une au serveur.
     Une coupure de réseau met les tranches en attente, elles repartent dès que ça revient. */
'use strict';
importScripts('lame/WasmMediaEncoder.min.js', 'stock.js');

const DEBIT_PRISE = 192, DEBIT_DIRECT = 128;
let sr = 48000, sortieSr = 48000, wasm = null, prise = null, direct = null;
const dire = (m) => postMessage(m);

async function charger() {
  if (wasm) return;
  const r = await fetch('lame/mp3.wasm');
  if (!r.ok) throw new Error('encodeur ' + r.status);
  wasm = await WebAssembly.compile(await r.arrayBuffer());
}
async function nouvelEncodeur(debit) {
  await charger();
  const e = await WasmMediaEncoder.createEncoder('audio/mpeg', wasm);
  const p = { sampleRate: sr, channels: 2, bitrate: debit };
  if (sortieSr !== sr) p.outputSampleRate = sortieSr;
  e.configure(p);
  return e;
}

/* ---------- La prise ---------- */
async function ranger(p, tout) {
  if (!p.octets || (!tout && p.octets < DEBIT_PRISE * 1000 / 8 * 2)) return;
  const morceaux = p.tampon;
  p.tampon = []; p.octets = 0;
  const n = p.n++;
  p.total += morceaux.reduce((a, x) => a + x.length, 0);
  const meta = { ...p.meta, duree: p.echantillons / sr, taille: p.total, morceaux: p.n };
  p.meta = meta;
  p.attente.push([n, new Blob(morceaux, { type: 'audio/mpeg' })]);
  p.ecriture = p.ecriture.then(async () => {
    // appareil plein : ce qui ne se range pas reste en mémoire, et on retente au morceau suivant
    while (p.attente.length) { await STOCK.ecrire('morceaux', [meta.id, p.attente[0][0]], p.attente[0][1]); p.attente.shift(); }
    await STOCK.ecrire('prises', meta.id, meta);
    p.pleine = false;
  }).catch((e) => { if (!p.pleine) { p.pleine = true; dire({ t: 'erreur', quoi: 'stockage', detail: String(e && e.name || e) }); } });
}
function empiler(p, octets) { if (octets.length) { p.tampon.push(octets.slice()); p.octets += octets.length; } }

/* ---------- Le direct ---------- */
const BR = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], FR = [44100, 48000, 32000];
function longueurTrame(b, i) {
  const br = BR[b[i + 2] >> 4], f = FR[(b[i + 2] >> 2) & 3];
  return b[i] === 0xff && (b[i + 1] & 0xe0) === 0xe0 && br && f ? Math.floor(144000 * br / f) + ((b[i + 2] >> 1) & 1) : 0;
}
class Decoupe {
  constructor(trames) { this.trames = trames; this.b = new Uint8Array(1 << 18); this.n = 0; this.lu = 0; this.compte = 0; }
  ajouter(o) {
    if (this.n + o.length > this.b.length) { const g = new Uint8Array(this.b.length * 2 + o.length); g.set(this.b.subarray(0, this.n)); this.b = g; }
    this.b.set(o, this.n); this.n += o.length;
    const pretes = [];
    for (;;) {
      if (this.lu + 4 > this.n) break;
      const l = longueurTrame(this.b, this.lu);
      if (!l) { this.lu++; continue; }
      if (this.lu + l > this.n) break;
      this.lu += l;
      if (++this.compte === this.trames) {
        pretes.push(this.b.slice(0, this.lu));
        this.b.copyWithin(0, this.lu, this.n);
        this.n -= this.lu; this.lu = 0; this.compte = 0;
      }
    }
    return pretes;
  }
}
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function requete(d, methode, chemin, corps) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 15000);
  try {
    const r = await fetch('/api/studio/direct/' + chemin, {
      method: methode, signal: c.signal, cache: 'no-store', body: corps,
      headers: { 'x-studio-cle': d.cle, 'content-type': corps instanceof Uint8Array ? 'application/octet-stream' : 'application/json' }
    });
    return { statut: r.status, d: await r.json().catch(() => ({})) };
  } catch { return { statut: 0, d: {} }; } finally { clearTimeout(t); }
}
function etatDirect(d) { dire({ t: 'direct', session: d.session, envoyees: d.envoyees, attente: d.file.length, enPanne: d.panne > 0, retard: d.file.length * d.tranche }); }
async function expedier(d) {
  if (d.enRoute) return;
  d.enRoute = true;
  while (d.file.length && !d.mort) {
    // le numéro est donné au départ : même si on jette du retard, la suite reste sans trou
    const r = await requete(d, 'PUT', d.session + '/' + d.envoyees, d.file[0]);
    if (r.statut === 200) { d.file.shift(); d.envoyees++; d.panne = 0; etatDirect(d); continue; }
    if (r.statut === 409 || r.statut === 401) { d.mort = true; dire({ t: 'direct-perdu', message: r.d.erreur || 'Le direct a été coupé.' }); break; }
    if (r.statut === 400) { d.file.shift(); continue; }
    d.panne++;
    // deux minutes de retard au plus : au-delà, on jette le plus vieux pour rester un direct
    while (d.file.length > 30) d.file.shift();
    etatDirect(d);
    await pause(Math.min(6000, 700 * d.panne));
  }
  d.enRoute = false;
  if (d.fin && !d.mort) {
    d.mort = true;
    for (let i = 0; i < 4; i++) { if ((await requete(d, 'POST', 'fermer', JSON.stringify({ session: d.session }))).statut === 200) break; await pause(1500); }
    dire({ t: 'direct-fini' });
  }
}
function pousser(d, octets) {
  for (const o of d.decoupe.ajouter(octets)) { d.file.push(o); d.n++; }
  if (d.file.length) expedier(d);
}

/* ---------- Le son qui arrive ---------- */
let compte = 0;
function son(l, r) {
  if (prise && !prise.pause && !prise.fin) {
    empiler(prise, prise.enc.encode([l, r]));
    prise.echantillons += l.length;
    ranger(prise, false);
    if ((compte = (compte + 1) % 5) === 0) dire({ t: 'prise', id: prise.meta.id, duree: prise.echantillons / sr, taille: prise.total + prise.octets });
  }
  if (direct && !direct.fin && !direct.mort) pousser(direct, direct.enc.encode([l, r]));
}

onmessage = async (ev) => {
  const m = ev.data;
  try {
    if (m.t === 'port') { sr = m.sr; sortieSr = [44100, 48000].includes(sr) ? sr : 48000; m.port.onmessage = (e) => son(e.data.l, e.data.r); dire({ t: 'pret' }); charger().catch(() => {}); }
    else if (m.t === 'prise-debut') {
      const enc = await nouvelEncodeur(DEBIT_PRISE);
      const meta = { id: m.id, titre: m.titre, debut: new Date().toISOString(), duree: 0, taille: 0, morceaux: 0, finie: false };
      await STOCK.ecrire('prises', m.id, meta);
      prise = { enc, meta, tampon: [], attente: [], octets: 0, total: 0, n: 0, echantillons: 0, pause: false, ecriture: Promise.resolve() };
      dire({ t: 'prise-lancee', id: m.id });
    }
    else if (m.t === 'prise-pause') { if (prise) prise.pause = m.oui; }
    else if (m.t === 'prise-fin' && prise) {
      const p = prise;
      p.fin = true; prise = null;
      empiler(p, p.enc.finalize());
      await ranger(p, true);
      await p.ecriture;
      const meta = { ...p.meta, titre: m.titre || p.meta.titre, duree: p.echantillons / sr, finie: true };
      if (p.attente.length) {
        // toujours plein : la bande entière part en fichier, rien n'est perdu
        const deja = await STOCK.morceaux(meta.id).catch(() => []);
        dire({ t: 'prise-secours', meta, blob: new Blob([...deja, ...p.attente.map((x) => x[1])], { type: 'audio/mpeg' }) });
        await STOCK.effacerPrise(meta.id).catch(() => {});
        return;
      }
      await STOCK.ecrire('prises', meta.id, meta);
      dire({ t: 'prise-finie', meta });
    }
    else if (m.t === 'direct-debut') {
      // 166 trames à 48 kHz, 153 à 44,1 : un peu moins de quatre secondes dans les deux cas
      const trames = sortieSr === 48000 ? 166 : 153;
      const d = { cle: m.cle, enc: await nouvelEncodeur(DEBIT_DIRECT), decoupe: new Decoupe(trames), tranche: trames * 1152 / sortieSr, file: [], n: 0, envoyees: 0, panne: 0 };
      const r = await requete(d, 'POST', 'ouvrir', JSON.stringify({ titre: m.titre, artiste: m.artiste, description: m.description, sr: sortieSr, trames, forcer: !!m.forcer }));
      if (r.statut !== 200) { dire({ t: 'direct-refuse', occupe: !!r.d.occupe, statut: r.statut, message: r.d.erreur || (r.statut ? 'Le serveur a répondu ' + r.statut + '.' : 'Pas de connexion.') }); return; }
      d.session = r.d.session;
      direct = d;
      dire({ t: 'direct-ouvert', session: d.session });
    }
    else if (m.t === 'direct-fin' && direct) {
      const d = direct;
      direct = null;
      // la dernière tranche est complétée par du silence : les derniers mots partent aussi
      const vide = new Float32Array(2048);
      for (let avant = d.n, i = 0; d.n === avant && i < 250; i++) pousser(d, d.enc.encode([vide, vide]));
      d.fin = true;
      expedier(d);
    }
  } catch (e) { dire({ t: 'erreur', quoi: m.t, detail: String(e && e.message || e) }); }
};
