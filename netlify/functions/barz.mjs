/* Côté public de BARZ GEGNUS (la page /barz/).
     GET /api/barz/textes               les textes publiés
     GET /api/barz/texte/<id>           un texte publié : paroles, explications, renvois, calage
     GET /api/barz/son/<id>/<v>         le MP3, servi par plages
     GET /api/barz/pochette/<id>/<v>    la cover
   Le son d'un brouillon reste lisible à son adresse (le studio s'en sert pour caler les paroles) :
   cette adresse n'est donnée nulle part tant que le texte n'est pas publié. */
import { stock, lireCatalogue, json, servirSon, ID } from '../lib/radio.mjs';
import { carte, textePublic, VERSION } from '../lib/barz.mjs';

export const config = { path: '/api/barz/*' };

export default async (req) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return json({ erreur: 'Méthode refusée.' }, 405);
  const s = stock();
  const [action, id, v] = new URL(req.url).pathname.replace(/^\/api\/barz\/?/, '').split('/').filter(Boolean);

  try {
    if (action === 'textes') {
      const { liste } = await lireCatalogue(s, 'barz-index');
      return json({ textes: liste.filter((e) => e.publie).map(carte) });
    }

    if (!ID.test(id || '')) return json({ erreur: 'Introuvable.' }, 404);
    const { liste: index } = await lireCatalogue(s, 'barz-index');
    const e = index.find((x) => x.id === id);
    if (!e) return json({ erreur: 'Introuvable.' }, 404);

    if (action === 'texte') {
      if (!e.publie) return json({ erreur: 'Introuvable.' }, 404);
      const t = await s.get(`barz/texte/${id}`, { type: 'json' });
      if (!t) return json({ erreur: 'Introuvable.' }, 404);
      return json(textePublic(t, index));
    }

    if (action === 'son') {
      if (!e.son || !VERSION.test(v || '') || v !== e.son.v) return json({ erreur: 'Introuvable.' }, 404);
      return servirSon(req, s, `barz/son/${id}/${v}/`, e.son);
    }

    if (action === 'pochette') {
      if (!e.pochette || v !== e.pochette) return json({ erreur: 'Introuvable.' }, 404);
      const r = await s.getWithMetadata(`barz/pochette/${id}/${v}`, { type: 'arrayBuffer' });
      if (!r) return json({ erreur: 'Introuvable.' }, 404);
      return new Response(req.method === 'HEAD' ? null : r.data, {
        headers: {
          'content-type': r.metadata.type || 'image/jpeg',
          'cache-control': 'public, max-age=31536000, immutable',
          'x-content-type-options': 'nosniff'
        }
      });
    }

    return json({ erreur: 'Introuvable.' }, 404);
  } catch (err) {
    console.error('barz', action, err);
    return json({ erreur: 'Problème côté serveur.' }, 500);
  }
};
