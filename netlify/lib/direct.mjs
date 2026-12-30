/* Le direct de DBV Radio, sans serveur de diffusion : la régie (/studio/regie) découpe le son en
   tranches de quatre secondes et les dépose ici ; le site les enchaîne, avec une vingtaine de secondes de retard.
     direct-etat                 { session, titre, artiste, description, debut, dernier, maj, sr, trames, fini }
     direct-seg/<session>/<n>    une tranche : exactement <trames> trames MP3 de 1152 échantillons
   Une seule session à la fois. Sans nouvelle tranche pendant ABSENCE_MS, le direct est considéré comme coupé
   et la radio reprend sa programmation : une panne de la régie ne laisse jamais les auditeurs dans le vide.
   Routes du studio (mot de passe vérifié avant, dans studio.mjs) :
     POST direct/ouvrir  { titre, artiste, description, sr, trames, forcer }  renvoie { session }
     PUT  direct/<session>/<n>                                                une tranche
     POST direct/fermer  { session } */
import { purgeCache } from '@netlify/cache';
import { json, texte, ID } from './radio.mjs';

export const ABSENCE_MS = 30000;
const FENETRE = 6;            // tranches annoncées aux lecteurs
const GARDEES = 45;           // tranches gardées derrière la tête (trois minutes), les plus vieilles s'effacent
const TRANCHE_DIRECT_MAX = 300 * 1024;
const NUMERO_MAX = 12000;     // un peu plus de treize heures

export async function lireDirect(s) {
  return (await s.get('direct-etat', { type: 'json' })) || null;
}
export function enCours(d, maintenant = Date.now()) {
  return !!d && !d.fini && d.dernier >= 0 && maintenant - Date.parse(d.maj) < ABSENCE_MS;
}
// ni direct ouvert, ni direct fini à l'instant : la réponse peut rester longtemps dans le CDN
export function auRepos(d, maintenant = Date.now()) {
  return !d || maintenant - Date.parse(d.fin || d.maj) > 60000;
}
// Le CDN garde l'état et la liste de lecture ; il les oublie à chaque tranche reçue (0,3 s). Netlify accepte deux purges
// par étiquette toutes les cinq secondes : au-delà (rattrapage après une coupure), la tranche suivante s'en charge.
export const ETIQUETTE = 'dbv-direct';
async function prevenir() {
  try { await purgeCache({ tags: [ETIQUETTE] }); } catch (e) { console.warn('purge du direct', e && e.message); }
}
export const dureeTranche = (d) => d.trames * 1152 / d.sr;

async function nettoyer(s, sauf) {
  const { blobs } = await s.list({ prefix: 'direct-seg/' });
  const vieux = blobs.filter((b) => !sauf || !b.key.startsWith(`direct-seg/${sauf}/`));
  for (let i = 0; i < vieux.length; i += 20) await Promise.all(vieux.slice(i, i + 20).map((b) => s.delete(b.key)));
}

export async function studioDirect(req, s, [action, n]) {
  if (req.method === 'POST' && action === 'ouvrir') {
    const d = (await req.json().catch(() => null)) || {};
    const avant = await lireDirect(s);
    if (enCours(avant) && !d.forcer) return json({ erreur: `« ${avant.titre} » est déjà à l'antenne depuis une autre régie.`, occupe: true }, 409);
    const sr = Number(d.sr), trames = Number(d.trames);
    if (![44100, 48000].includes(sr) || !Number.isInteger(trames) || trames < 60 || trames > 400) return json({ erreur: 'Format du direct invalide.' }, 400);
    const maintenant = new Date().toISOString();
    const etat = {
      session: 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      titre: texte(d.titre, 90) || 'En direct de la régie', artiste: texte(d.artiste, 60) || 'Mercure B101', description: texte(d.description, 400),
      debut: maintenant, dernier: -1, maj: maintenant, sr, trames, fini: false
    };
    await s.setJSON('direct-etat', etat);
    await Promise.all([prevenir(), nettoyer(s, etat.session)]);
    return json({ ok: true, session: etat.session });
  }

  if (req.method === 'POST' && action === 'fermer') {
    const d = (await req.json().catch(() => null)) || {};
    const etat = await lireDirect(s);
    if (!etat || etat.session !== d.session) return json({ ok: true });
    await s.setJSON('direct-etat', { ...etat, fini: true, fin: new Date().toISOString() });
    await prevenir();
    return json({ ok: true });
  }

  if (req.method === 'PUT') {
    const i = Number(n);
    if (!ID.test(action || '') || !Number.isInteger(i) || i < 0 || i > NUMERO_MAX) return json({ erreur: 'Tranche invalide.' }, 400);
    const etat = await lireDirect(s);
    if (!etat || etat.session !== action || etat.fini) return json({ erreur: 'Ce direct est terminé, ou une autre régie a pris l\'antenne.', perdu: true }, 409);
    const corps = await req.arrayBuffer(), o = new Uint8Array(corps);
    if (o.length < 1000 || o.length > TRANCHE_DIRECT_MAX || o[0] !== 0xff || (o[1] & 0xe0) !== 0xe0) return json({ erreur: 'Tranche illisible.' }, 400);
    await s.set(`direct-seg/${action}/${i}`, corps);
    await s.setJSON('direct-etat', { ...etat, dernier: Math.max(etat.dernier, i), maj: new Date().toISOString() });
    await Promise.all([prevenir(), i >= GARDEES ? s.delete(`direct-seg/${action}/${i - GARDEES}`) : null]);
    return json({ ok: true });
  }
  return json({ erreur: 'Action inconnue.' }, 404);
}

/* ---------- Côté auditeurs (appelé par functions/radio.mjs) ---------- */
export function etatPublic(d) {
  const maintenant = Date.now();
  if (!d || (!enCours(d, maintenant) && !(d.fini && maintenant - Date.parse(d.fin) < 60000))) return { actif: false };
  return {
    actif: enCours(d, maintenant), fini: !!d.fini, session: d.session,
    titre: d.titre, artiste: d.artiste, description: d.description,
    debut: d.debut, dernier: d.dernier, tranche: dureeTranche(d), trames: d.trames, sr: d.sr
  };
}

// la liste de lecture HLS, pour les lecteurs qui savent la lire seuls (Safari, iPhone, Android)
export function listeHls(d) {
  const dt = dureeTranche(d), premier = Math.max(0, d.dernier - FENETRE + 1);
  const l = ['#EXTM3U', '#EXT-X-VERSION:3', `#EXT-X-TARGETDURATION:${Math.ceil(dt)}`, `#EXT-X-MEDIA-SEQUENCE:${premier}`];
  for (let i = premier; i <= d.dernier; i++) l.push(`#EXTINF:${dt.toFixed(5)},`, `${i}.mp3`);
  if (!enCours(d)) l.push('#EXT-X-ENDLIST');
  return l.join('\n') + '\n';
}

// une tranche audio en HLS commence par une étiquette ID3 qui donne son heure dans le flux (horloge à 90 kHz)
export function avecHorodatage(corps, n, d) {
  const proprietaire = 'com.apple.streaming.transportStreamTimestamp\0';
  const donnees = new Uint8Array(proprietaire.length + 8);
  for (let i = 0; i < proprietaire.length; i++) donnees[i] = proprietaire.charCodeAt(i);
  new DataView(donnees.buffer).setBigUint64(proprietaire.length, BigInt(Math.round(n * dureeTranche(d) * 90000)) & 0x1ffffffffn);
  const t = donnees.length, total = t + 10;
  const tete = [0x49, 0x44, 0x33, 4, 0, 0, (total >> 21) & 127, (total >> 14) & 127, (total >> 7) & 127, total & 127,
    0x50, 0x52, 0x49, 0x56, (t >> 21) & 127, (t >> 14) & 127, (t >> 7) & 127, t & 127, 0, 0];
  const r = new Uint8Array(tete.length + t + corps.byteLength);
  r.set(tete, 0); r.set(donnees, tete.length); r.set(new Uint8Array(corps), tete.length + t);
  return r;
}
