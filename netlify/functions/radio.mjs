/* Côté public de DBV Radio : ce que le studio a mis en ligne.
     GET /api/radio/sons            { sons, emissions }, lu par js/radio.js au chargement
     GET /api/radio/son/<id>        le son, servi par plages (le lecteur saute au bon endroit)
     GET /api/radio/pochette/<id>   la cover */
import { stock, lireCatalogue, json, publique, servirSon, ID } from '../lib/radio.mjs';

export const config = { path: '/api/radio/*' };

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
      return servirSon(req, s, `son/${id}/`, e);
    }

    return json({ erreur: 'Introuvable.' }, 404);
  } catch (err) {
    console.error('radio', action, err);
    return json({ erreur: 'Problème côté serveur.' }, 500);
  }
};
