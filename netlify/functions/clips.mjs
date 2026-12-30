/* Côté public des clips de Mercure B101.
     GET /api/clips                      la liste, dans l'ordre (lue par js/site.js)
     GET /api/clips/image/<id>/<v>       une vignette */
import { stock, json } from '../lib/radio.mjs';
import { lireClips, clipPublic, VIDEO, VERSION_IMAGE } from '../lib/clips.mjs';

export const config = { path: ['/api/clips', '/api/clips/*'] };

export default async (req) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return json({ erreur: 'Méthode refusée.' }, 405);
  const s = stock();
  const [action, id, v] = new URL(req.url).pathname.replace(/^\/api\/clips\/?/, '').split('/').filter(Boolean);
  try {
    if (!action) {
      return json({ clips: (await lireClips(s)).map(clipPublic) }, 200, {
        'cache-control': 'public, max-age=0, must-revalidate',
        'netlify-cdn-cache-control': 'public, durable, max-age=30, stale-while-revalidate=60'
      });
    }
    if (action === 'image' && VIDEO.test(id || '') && VERSION_IMAGE.test(v || '')) {
      const r = await s.getWithMetadata(`clip-image/${id}/${v}`, { type: 'arrayBuffer' });
      if (r) return new Response(req.method === 'HEAD' ? null : r.data, {
        headers: { 'content-type': r.metadata.type || 'image/jpeg', 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' }
      });
    }
    return json({ erreur: 'Introuvable.' }, 404);
  } catch (err) {
    console.error('clips', action, err);
    return json({ erreur: 'Problème côté serveur.' }, 500);
  }
};
