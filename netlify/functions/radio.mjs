/* Côté public de DBV Radio : ce que le studio a mis en ligne.
     GET /api/radio/sons            { sons, emissions }, lu par js/radio.js au chargement
     GET /api/radio/son/<id>        le son, servi par plages (le lecteur saute au bon endroit)
     GET /api/radio/pochette/<id>   la cover */
import { stock, lireCatalogue, json, publique, TRANCHE, ID } from '../lib/radio.mjs';

export const config = { path: '/api/radio/*' };

// Les plages varient d'une requête à l'autre sur la même adresse : le CDN ne garde pas le son.
const PAS_DE_CDN = { 'netlify-cdn-cache-control': 'no-store' };

function plage(entete, total) {
  const m = /^bytes=(\d*)-(\d*)$/.exec((entete || '').trim());
  if (!m || (m[1] === '' && m[2] === '')) return null;
  let debut, fin;
  if (m[1] === '') { debut = Math.max(0, total - Number(m[2])); fin = total - 1; }
  else { debut = Number(m[1]); fin = m[2] === '' ? total - 1 : Math.min(Number(m[2]), total - 1); }
  return { debut, fin };
}

export default async (req) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return json({ erreur: 'Méthode refusée.' }, 405);
  const s = stock();
  const [action, id] = new URL(req.url).pathname.replace(/^\/api\/radio\/?/, '').split('/').filter(Boolean);

  try {
    if (action === 'sons') {
      const { liste } = await lireCatalogue(s);
      return json({
        sons: liste.filter((e) => e.genre !== 'emission').map(publique),
        emissions: liste.filter((e) => e.genre === 'emission').map(publique)
      }, 200, {
        'cache-control': 'public, max-age=30',
        'netlify-cdn-cache-control': 'public, max-age=30, stale-while-revalidate=60'
      });
    }

    if (!ID.test(id || '')) return json({ erreur: 'Introuvable.' }, 404);

    if (action === 'pochette') {
      const r = await s.getWithMetadata(`pochette/${id}`, { type: 'arrayBuffer' });
      if (!r) return json({ erreur: 'Introuvable.' }, 404);
      return new Response(req.method === 'HEAD' ? null : r.data, {
        headers: {
          'content-type': r.metadata.type || 'image/jpeg',
          'cache-control': 'public, max-age=31536000, immutable',
          'x-content-type-options': 'nosniff'
        }
      });
    }

    if (action === 'son') {
      const { liste } = await lireCatalogue(s);
      const e = liste.find((x) => x.id === id);
      if (!e) return json({ erreur: 'Introuvable.' }, 404);
      const total = e.taille, type = e.type || 'audio/mpeg';
      const base = { 'content-type': type, 'accept-ranges': 'bytes', 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff', ...PAS_DE_CDN };
      const p = plage(req.headers.get('range'), total);

      if (!p) {
        // sans plage (téléchargement direct) : on enchaîne les tranches
        const tranches = e.tranches;
        let i = 0;
        const flux = new ReadableStream({
          async pull(ctrl) {
            if (i >= tranches) { ctrl.close(); return; }
            const morceau = await s.get(`son/${id}/${i++}`, { type: 'arrayBuffer' });
            if (!morceau) { ctrl.error(new Error('tranche manquante')); return; }
            ctrl.enqueue(new Uint8Array(morceau));
          }
        });
        return new Response(req.method === 'HEAD' ? null : flux, { status: 200, headers: { ...base, 'content-length': String(total) } });
      }

      if (p.debut >= total || p.debut > p.fin) {
        return new Response(null, { status: 416, headers: { ...base, 'content-range': `bytes */${total}` } });
      }
      // une seule tranche par réponse : le lecteur redemande la suite tout seul
      const k = Math.floor(p.debut / TRANCHE), departTranche = k * TRANCHE;
      const morceau = await s.get(`son/${id}/${k}`, { type: 'arrayBuffer' });
      if (!morceau) return json({ erreur: 'Introuvable.' }, 404);
      const fin = Math.min(p.fin, departTranche + morceau.byteLength - 1);
      const corps = morceau.slice(p.debut - departTranche, fin - departTranche + 1);
      return new Response(req.method === 'HEAD' ? null : corps, {
        status: 206,
        headers: { ...base, 'content-range': `bytes ${p.debut}-${fin}/${total}`, 'content-length': String(fin - p.debut + 1) }
      });
    }

    return json({ erreur: 'Introuvable.' }, 404);
  } catch (err) {
    console.error('radio', action, err);
    return json({ erreur: 'Problème côté serveur.' }, 500);
  }
};
