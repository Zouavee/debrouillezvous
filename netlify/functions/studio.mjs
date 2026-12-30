/* Studio de DBV Radio : Mercure envoie un son, une cover et une description.
   Tout passe par le mot de passe STUDIO_MOT_DE_PASSE (variable d'environnement Netlify).
   Routes :
     POST /api/studio/entrer                  vérifie le mot de passe
     GET  /api/studio/liste                   les sons déjà sur la radio
     PUT  /api/studio/son/<id>/<n>            une tranche du fichier audio (4 Mo au plus)
     PUT  /api/studio/pochette/<id>           la cover (déjà réduite par la page)
     POST /api/studio/publier                 { id, genre, titre, artiste, description, duree, taille, tranches, debut, archive }
                                              genre « son » (la rotation) ou « emission » (date et heure précises, ISO)
                                              archive : elle a déjà eu lieu, elle ne repasse pas à l'antenne
     POST /api/studio/retirer                 { id } : va dans la corbeille (30 jours), plus sur la radio
     POST /api/studio/remettre                { id } : sort de la corbeille, revient sur la radio
     /api/studio/barz/...                     BARZ GEGNUS (voir netlify/lib/barz.mjs)
     /api/studio/clips/...                    les clips de Mercure B101 (voir netlify/lib/clips.mjs)
     /api/studio/direct/...                   le direct de la régie (voir netlify/lib/direct.mjs)
   Les fichiers de la corbeille sont effacés pour de bon après 30 jours (à la consultation de la liste). */
import { createHash, timingSafeEqual } from 'node:crypto';
import { stock, lireCatalogue, modifierCatalogue, json, publique, typeAudio, typeImage, texte, TRANCHE, TRANCHES_MAX, SON_MAX, POCHETTE_MAX, ID, CORBEILLE_JOURS } from '../lib/radio.mjs';
import { studioBarz } from '../lib/barz.mjs';
import { studioClips } from '../lib/clips.mjs';
import { studioDirect } from '../lib/direct.mjs';

export const config = {
  path: '/api/studio/*',
  rateLimit: { windowLimit: 120, windowSize: 60, aggregateBy: ['ip', 'domain'] }
};

function empreinte(t) { return createHash('sha256').update(String(t)).digest(); }

// null : studio pas configuré ; true / false : mot de passe bon ou non
function autorise(req) {
  const attendu = process.env.STUDIO_MOT_DE_PASSE || '';
  if (attendu.length < 8) return null;
  const donne = req.headers.get('x-studio-cle') || '';
  return timingSafeEqual(empreinte(donne), empreinte(attendu));
}

async function effacerFichiers(s, id) {
  const { blobs } = await s.list({ prefix: `son/${id}/` });
  await Promise.all(blobs.map((b) => s.delete(b.key)));
  await s.delete(`pochette/${id}`);
}
// une émission ne peut pas revenir sur un créneau déjà pris
function creneauPris(liste, e) {
  if (e.genre !== 'emission' || e.archive) return null;
  const t = Date.parse(e.debut), fin = t + e.duree * 1000;
  return liste.find((x) => x.genre === 'emission' && !x.archive && x.id !== e.id && Date.parse(x.debut) < fin && Date.parse(x.debut) + x.duree * 1000 > t) || null;
}

export default async (req) => {
  const ok = autorise(req);
  if (ok === null) return json({ erreur: 'Le studio n\'est pas encore ouvert : il manque le mot de passe côté Netlify.' }, 503);
  if (!ok) {
    await new Promise((r) => setTimeout(r, 700));
    return json({ erreur: 'Mot de passe refusé.' }, 401);
  }

  const s = stock();
  const parts = new URL(req.url).pathname.replace(/^\/api\/studio\/?/, '').split('/').filter(Boolean);
  const [action, id, n] = parts;

  try {
    if (action === 'barz') return await studioBarz(req, s, parts.slice(1));
    if (action === 'clips') return await studioClips(req, s, parts.slice(1));
    if (action === 'direct') return await studioDirect(req, s, parts.slice(1));
    if (req.method === 'POST' && action === 'entrer') return json({ ok: true });

    if (req.method === 'GET' && action === 'liste') {
      // purge de la corbeille : au-delà de 30 jours, les fichiers sont effacés pour de bon
      const limite = Date.now() - CORBEILLE_JOURS * 86400000;
      const { liste: vieux } = await lireCatalogue(s, 'corbeille');
      const perimes = vieux.filter((e) => Date.parse(e.retire) < limite);
      if (perimes.length) {
        const ids = new Set(perimes.map((e) => e.id));
        await modifierCatalogue(s, (l) => l.filter((e) => !ids.has(e.id)), 'corbeille');
        const { liste: enLigne } = await lireCatalogue(s);
        for (const e of perimes) if (!enLigne.some((x) => x.id === e.id)) await effacerFichiers(s, e.id);
      }
      const { liste } = await lireCatalogue(s);
      const { liste: corbeille } = await lireCatalogue(s, 'corbeille');
      return json({
        sons: liste.map(publique),
        corbeille: corbeille.filter((e) => !perimes.some((p) => p.id === e.id)).map((e) => ({
          ...publique(e), retire: e.retire,
          efface: new Date(Date.parse(e.retire) + CORBEILLE_JOURS * 86400000).toISOString()
        }))
      });
    }

    if (req.method === 'PUT' && action === 'son') {
      if (!ID.test(id || '')) return json({ erreur: 'Identifiant invalide.' }, 400);
      const i = Number(n);
      if (!Number.isInteger(i) || i < 0 || i >= TRANCHES_MAX) return json({ erreur: 'Fichier trop lourd : 200 Mo au plus.' }, 413);
      const corps = await req.arrayBuffer();
      const octets = new Uint8Array(corps);
      if (!octets.length || octets.length > TRANCHE) return json({ erreur: 'Morceau de fichier invalide.' }, 400);
      const type = i === 0 ? typeAudio(octets) : '';
      if (i === 0 && !type) return json({ erreur: 'Ce fichier n\'est pas un MP3.' }, 415);
      await s.set(`son/${id}/${i}`, corps, { metadata: { taille: octets.length, type } });
      return json({ ok: true });
    }

    if (req.method === 'PUT' && action === 'pochette') {
      if (!ID.test(id || '')) return json({ erreur: 'Identifiant invalide.' }, 400);
      const corps = await req.arrayBuffer();
      const octets = new Uint8Array(corps);
      if (!octets.length || octets.length > POCHETTE_MAX) return json({ erreur: 'Cover trop lourde.' }, 413);
      const type = typeImage(octets);
      if (!type) return json({ erreur: 'La cover doit être un JPG, un PNG ou un WebP.' }, 415);
      await s.set(`pochette/${id}`, corps, { metadata: { type } });
      return json({ ok: true });
    }

    if (req.method === 'POST' && action === 'publier') {
      const d = await req.json().catch(() => null);
      if (!d || !ID.test(d.id || '')) return json({ erreur: 'Identifiant invalide.' }, 400);
      const tranches = Number(d.tranches), taille = Number(d.taille), duree = Number(d.duree);
      if (!Number.isInteger(tranches) || tranches < 1 || tranches > TRANCHES_MAX) return json({ erreur: 'Nombre de morceaux invalide.' }, 400);
      if (!(duree > 1 && duree < 4 * 3600)) return json({ erreur: 'Durée du son illisible.' }, 400);
      const genre = d.genre === 'emission' ? 'emission' : 'son';
      if (genre === 'son' && taille > SON_MAX) return json({ erreur: 'Un son fait 48 Mo au plus. Pour plus long, choisis « une émission ».' }, 413);
      const titre = texte(d.titre, 90);
      if (!titre) return json({ erreur: genre === 'emission' ? 'Il manque le nom de l\'émission.' : 'Il manque le titre.' }, 400);
      let debut;
      const archive = genre === 'emission' && d.archive === true;
      if (genre === 'emission') {
        const t = Date.parse(d.debut);
        if (!Number.isFinite(t)) return json({ erreur: 'Date ou heure de l\'émission illisible.' }, 400);
        if (Math.abs(t - Date.now()) > 400 * 86400000) return json({ erreur: 'Date trop lointaine.' }, 400);
        debut = new Date(t).toISOString();
        // deux émissions ne peuvent pas se chevaucher
        const { liste } = await lireCatalogue(s);
        const fin = t + duree * 1000;
        const prise = !archive && liste.find((e) => e.genre === 'emission' && !e.archive && e.id !== d.id && Date.parse(e.debut) < fin && Date.parse(e.debut) + e.duree * 1000 > t);
        if (prise) return json({ erreur: `Ce créneau est déjà pris par « ${prise.titre} ». Choisis une autre heure.` }, 409);
      }
      // toutes les tranches doivent être arrivées, et faire la taille annoncée
      let total = 0, type = '';
      for (let i = 0; i < tranches; i++) {
        const m = await s.getMetadata(`son/${d.id}/${i}`);
        if (!m) return json({ erreur: 'Envoi incomplet, recommence.' }, 409);
        total += Number(m.metadata.taille) || 0;
        if (i === 0) type = m.metadata.type || 'audio/mpeg';
      }
      if (total !== taille) return json({ erreur: 'Envoi incomplet, recommence.' }, 409);
      const pochette = !!(await s.getMetadata(`pochette/${d.id}`));
      const entree = {
        id: d.id, genre, titre,
        artiste: texte(d.artiste, 60) || 'Mercure B101',
        description: texte(d.description, 400),
        duree: Math.round(duree * 1000) / 1000,
        taille, tranches, type, pochette,
        ajoute: new Date().toISOString()
      };
      if (debut) entree.debut = debut;
      if (archive) entree.archive = true;
      await modifierCatalogue(s, (l) => l.filter((e) => e.id !== d.id).concat([entree]));
      return json({ ok: true, son: publique(entree) });
    }

    if (req.method === 'POST' && action === 'retirer') {
      const d = await req.json().catch(() => null);
      if (!d || !ID.test(d.id || '')) return json({ erreur: 'Identifiant invalide.' }, 400);
      const { liste } = await lireCatalogue(s);
      const e = liste.find((x) => x.id === d.id);
      if (!e) return json({ erreur: 'Introuvable : déjà retiré ?' }, 404);
      // d'abord dans la corbeille, ensuite hors de la radio : en cas d'accroc, rien ne se perd
      await modifierCatalogue(s, (l) => l.filter((x) => x.id !== e.id).concat([{ ...e, retire: new Date().toISOString() }]), 'corbeille');
      await modifierCatalogue(s, (l) => l.filter((x) => x.id !== e.id));
      return json({ ok: true });
    }

    if (req.method === 'POST' && action === 'remettre') {
      const d = await req.json().catch(() => null);
      if (!d || !ID.test(d.id || '')) return json({ erreur: 'Identifiant invalide.' }, 400);
      const { liste: corbeille } = await lireCatalogue(s, 'corbeille');
      const e = corbeille.find((x) => x.id === d.id);
      if (!e) return json({ erreur: 'Plus dans la corbeille.' }, 404);
      const { liste } = await lireCatalogue(s);
      const prise = creneauPris(liste, e);
      if (prise) return json({ erreur: `Impossible : le créneau est pris par « ${prise.titre} ». Retire-la d'abord, ou renvoie l'émission à une autre heure.` }, 409);
      const { retire, ...propre } = e;
      await modifierCatalogue(s, (l) => l.filter((x) => x.id !== e.id).concat([propre]));
      await modifierCatalogue(s, (l) => l.filter((x) => x.id !== e.id), 'corbeille');
      return json({ ok: true });
    }

    return json({ erreur: 'Action inconnue.' }, 404);
  } catch (e) {
    console.error('studio', action, e);
    return json({ erreur: e.message && e.message.startsWith('Le catalogue') ? e.message : 'Problème côté serveur, réessaie.' }, 500);
  }
};
