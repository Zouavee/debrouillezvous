/* Côté public de DBV Radio : ce que le studio a mis en ligne.
     GET /api/radio/sons            { sons, emissions }, lu par js/radio.js au chargement
     GET /api/radio/son/<id>        le son, servi par plages (le lecteur saute au bon endroit)
     GET /api/radio/pochette/<id>   la cover
     GET /api/radio/direct                         y a-t-il un direct en ce moment ? (js/radio.js le demande régulièrement)
     GET /api/radio/direct/<session>/liste.m3u8    les dernières tranches, en HLS
     GET /api/radio/direct/<session>/<n>.mp3       une tranche */
import { stock, lireCatalogue, json, publique, servirSon, ID } from '../lib/radio.mjs';
import { lireDirect, etatPublic, auRepos, listeHls, avecHorodatage, ETIQUETTE } from '../lib/direct.mjs';

export const config = { path: '/api/radio/*' };

export default async (req) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return json({ erreur: 'Méthode refusée.' }, 405);
  const s = stock();
  const [action, id, piece] = new URL(req.url).pathname.replace(/^\/api\/radio\/?/, '').split('/').filter(Boolean);

  try {
    if (action === 'sons') {
      const { liste } = await lireCatalogue(s);
      return json({
        sons: liste.filter((e) => e.genre !== 'emission').map(publique),
        emissions: liste.filter((e) => e.genre === 'emission').map(publique)
      }, 200, {
        'cache-control': 'public, max-age=30',
        'netlify-cdn-cache-control': 'public, durable, max-age=30, stale-while-revalidate=60'
      });
    }

    // Le CDN répond à la place de la fonction, avec un cache commun à tous ses points de présence (durable),
    // purgé à chaque tranche reçue (prevenir, dans lib/direct.mjs) : mille auditeurs ne coûtent pas plus qu'un.
    // Pas moins de dix secondes : en dessous, Netlify ne partage plus, et chaque auditeur appellerait la fonction.
    if (action === 'direct' && !id) {
      const d = await lireDirect(s);
      return json(etatPublic(d), 200, { 'netlify-cdn-cache-control': `public, durable, max-age=${auRepos(d) ? 600 : 12}`, 'netlify-cache-tag': ETIQUETTE });
    }

    if (!ID.test(id || '')) return json({ erreur: 'Introuvable.' }, 404);

    if (action === 'direct') {
      const d = await lireDirect(s);
      if (!d || d.session !== id) return json({ erreur: 'Ce direct est terminé.' }, 404);
      if (piece === 'liste.m3u8') {
        return new Response(req.method === 'HEAD' ? null : listeHls(d), {
          headers: { 'content-type': 'application/vnd.apple.mpegurl', 'cache-control': 'no-cache', 'netlify-cdn-cache-control': 'public, durable, max-age=12', 'netlify-cache-tag': ETIQUETTE }
        });
      }
      const m = /^(\d{1,5})\.mp3$/.exec(piece || '');
      const morceau = m && await s.get(`direct-seg/${id}/${Number(m[1])}`, { type: 'arrayBuffer' });
      if (!morceau) return json({ erreur: 'Tranche introuvable.' }, 404);
      return new Response(req.method === 'HEAD' ? null : avecHorodatage(morceau, Number(m[1]), d), {
        headers: { 'content-type': 'audio/mpeg', 'cache-control': 'public, max-age=600', 'netlify-cdn-cache-control': 'public, durable, max-age=600', 'x-content-type-options': 'nosniff' }
      });
    }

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
      return servirSon(req, s, `son/${id}/`, e);
    }

    return json({ erreur: 'Introuvable.' }, 404);
  } catch (err) {
    console.error('radio', action, err);
    return json({ erreur: 'Problème côté serveur.' }, 500);
  }
};
