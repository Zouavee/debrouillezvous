/* Les clips de Mercure B101 (section « Pièces à conviction » du site), gérés depuis le studio.
   Même magasin que DBV Radio :
     clips                    la liste, dans l'ordre d'affichage
     clips-corbeille          les clips retirés depuis moins de 30 jours
     clip-image/<id>/<v>      la vignette ; <v> change avec l'image (l'adresse reste un an en cache)
   Tant que personne n'a rien changé, la liste est celle d'origine (DEFAUTS, la même que dans index.html).
   Un clip = une vidéo YouTube : seul son identifiant est gardé, jamais une adresse libre.
   Routes du studio (mot de passe vérifié avant, dans studio.mjs) :
     GET  clips/liste                         la liste et la corbeille
     POST clips/apercu    { lien }            ce que YouTube dit de la vidéo, avant de l'ajouter
     POST clips/ajouter   { lien, titre, info }
     POST clips/modifier  { id, titre, info }
     PUT  clips/image/<id>                    une vignette choisie à la main (déjà réduite par la page)
     POST clips/ordre     { ids }             tous les identifiants, dans le nouvel ordre
     POST clips/retirer   { id }              à la corbeille
     POST clips/remettre  { id }              hors de la corbeille */
import { lireCatalogue, modifierCatalogue, json, texte, typeImage, POCHETTE_MAX, CORBEILLE_JOURS } from './radio.mjs';

export const VIDEO = /^[A-Za-z0-9_-]{11}$/;
export const VERSION_IMAGE = /^[a-z0-9]{4,16}$/;
const CLIPS_MAX = 40;

export const DEFAUTS = [
  { id: '4r2LNTQellc', titre: 'Shino', info: 'clip', image: 'site' },
  { id: 'Dozl2iaK0Zs', titre: 'T2TE', info: 'clip', image: 'site' },
  { id: 'VbpcnKoKmqM', titre: 'Intranet', info: 'film d\'Adjao', image: 'site' },
  { id: '8G1TDkxDGBM', titre: 'Freestyle CAC40', info: 'freestyle', image: 'site' }
];

export async function lireClips(s) {
  const { liste, existe } = await lireCatalogue(s, 'clips');
  return existe ? liste : DEFAUTS;
}
const modifierClips = (s, f) => modifierCatalogue(s, f, 'clips', DEFAUTS);

export function clipPublic(e) {
  return {
    id: e.id, titre: e.titre, info: e.info || '',
    image: e.image === 'site' ? `/assets/img/pieces/${e.id}.webp` : e.image ? `/api/clips/image/${e.id}/${e.image}` : ''
  };
}

// L'identifiant de la vidéo, quelle que soit la forme du lien (partage, shorts, live, embed) ou tapé seul.
export function identifiantVideo(v) {
  const t = String(v || '').trim();
  if (VIDEO.test(t)) return t;
  let u;
  try { u = new URL(/^https?:\/\//i.test(t) ? t : 'https://' + t); } catch { return ''; }
  const hote = u.hostname.replace(/^(www|m|music)\./, '').toLowerCase();
  let id = '';
  if (hote === 'youtu.be') id = u.pathname.split('/')[1] || '';
  else if (hote === 'youtube.com' || hote === 'youtube-nocookie.com') {
    id = u.searchParams.get('v') || (/^\/(?:shorts|live|embed|v)\/([^/?]+)/.exec(u.pathname) || [])[1] || '';
  }
  return VIDEO.test(id) ? id : '';
}

// « MERCUREB101 - SHINO (Clip officiel) » donne « Shino »
export function titrePropre(brut) {
  let t = String(brut || '').replace(/\s*[([][^)\]]*(officiel|official|clip|video|vidéo|visualizer|prod)[^)\]]*[)\]]/gi, '').replace(/\s+/g, ' ').trim();
  const m = /^mercure\s*b\s*101\s*(?:[-–—:|]|\s)\s*(.+)$/i.exec(t);
  if (m) t = m[1].trim();
  if (t && t === t.toUpperCase()) t = t.toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
  return texte(t, 60);
}

async function chez(adresse) {
  return fetch(adresse, { signal: AbortSignal.timeout(7000), redirect: 'error' });
}
// ce que YouTube dit de la vidéo ; { erreur } si elle n'est pas lisible sur un autre site
async function interroger(id) {
  let r;
  try { r = await chez('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id)); }
  catch { return { injoignable: true }; }
  if (r.status === 401 || r.status === 403) return { erreur: 'Cette vidéo est privée, ou son intégration sur d\'autres sites est coupée dans YouTube.' };
  if (r.status === 400 || r.status === 404) return { erreur: 'Aucune vidéo à cette adresse.' };
  if (!r.ok) return { injoignable: true };
  const d = await r.json().catch(() => null);
  return d ? { titre: texte(d.title, 120), chaine: texte(d.author_name, 80) } : { injoignable: true };
}
// la vignette est recopiée ici : le site n'appelle YouTube qu'au moment où on lance un clip
async function copierVignette(s, id) {
  for (const nom of ['maxresdefault', 'sddefault', 'hqdefault']) {
    try {
      const r = await chez(`https://i.ytimg.com/vi/${id}/${nom}.jpg`);
      if (!r.ok) continue;
      const corps = await r.arrayBuffer(), octets = new Uint8Array(corps);
      const type = typeImage(octets);
      if (!type || octets.length > POCHETTE_MAX) continue;
      return await rangerImage(s, id, corps, type);
    } catch { /* on essaie la taille suivante */ }
  }
  return '';
}
async function rangerImage(s, id, corps, type) {
  const v = Date.now().toString(36);
  await s.set(`clip-image/${id}/${v}`, corps, { metadata: { type } });
  return v;
}
async function effacerImages(s, id, sauf) {
  const { blobs } = await s.list({ prefix: `clip-image/${id}/` });
  await Promise.all(blobs.filter((b) => b.key !== `clip-image/${id}/${sauf}`).map((b) => s.delete(b.key)));
}

export async function studioClips(req, s, [action, id]) {
  const lire = async () => (await req.json().catch(() => null)) || {};

  if (req.method === 'GET' && action === 'liste') {
    const limite = Date.now() - CORBEILLE_JOURS * 86400000;
    const { liste: corbeille } = await lireCatalogue(s, 'clips-corbeille');
    const perimes = corbeille.filter((e) => Date.parse(e.retire) < limite);
    if (perimes.length) {
      const ids = new Set(perimes.map((e) => e.id));
      await modifierCatalogue(s, (l) => l.filter((e) => !ids.has(e.id)), 'clips-corbeille');
      const enLigne = await lireClips(s);
      for (const e of perimes) if (!enLigne.some((x) => x.id === e.id)) await effacerImages(s, e.id);
    }
    return json({
      clips: (await lireClips(s)).map(clipPublic),
      corbeille: corbeille.filter((e) => !perimes.includes(e)).map((e) => ({
        ...clipPublic(e), retire: e.retire, efface: new Date(Date.parse(e.retire) + CORBEILLE_JOURS * 86400000).toISOString()
      }))
    });
  }

  if (req.method === 'POST' && (action === 'apercu' || action === 'ajouter')) {
    const d = await lire();
    const video = identifiantVideo(d.lien);
    if (!video) return json({ erreur: 'Ce lien n\'est pas une vidéo YouTube. Colle l\'adresse de la vidéo, ou le lien de « Partager ».' }, 400);
    const clips = await lireClips(s);
    if (clips.some((e) => e.id === video)) return json({ erreur: 'Ce clip est déjà sur le site.' }, 409);
    const yt = await interroger(video);
    if (yt.erreur) return json({ erreur: yt.erreur }, 422);
    if (action === 'apercu') return json({ id: video, titre: titrePropre(yt.titre), titreYoutube: yt.titre || '', chaine: yt.chaine || '', vignette: `https://i.ytimg.com/vi/${video}/hqdefault.jpg` });

    if (clips.length >= CLIPS_MAX) return json({ erreur: `${CLIPS_MAX} clips au plus : retires-en un d'abord.` }, 409);
    const titre = texte(d.titre, 60) || titrePropre(yt.titre);
    if (!titre) return json({ erreur: 'Il manque le titre.' }, 400);
    const image = await copierVignette(s, video);
    const entree = { id: video, titre, info: texte(d.info, 40), image, ajoute: new Date().toISOString() };
    await modifierClips(s, (l) => l.filter((e) => e.id !== video).concat([entree]));
    await modifierCatalogue(s, (l) => l.filter((e) => e.id !== video), 'clips-corbeille');
    return json({ ok: true, clip: clipPublic(entree) });
  }

  if (req.method === 'PUT' && action === 'image') {
    if (!VIDEO.test(id || '')) return json({ erreur: 'Clip invalide.' }, 400);
    if (!(await lireClips(s)).some((e) => e.id === id)) return json({ erreur: 'Clip introuvable.' }, 404);
    const corps = await req.arrayBuffer(), octets = new Uint8Array(corps);
    if (!octets.length || octets.length > POCHETTE_MAX) return json({ erreur: 'Image vide ou trop lourde.' }, 413);
    const type = typeImage(octets);
    if (!type) return json({ erreur: 'L\'image doit être un JPG, un PNG ou un WebP.' }, 415);
    const v = await rangerImage(s, id, corps, type);
    await modifierClips(s, (l) => l.map((e) => (e.id === id ? { ...e, image: v } : e)));
    await effacerImages(s, id, v);
    return json({ ok: true, image: `/api/clips/image/${id}/${v}` });
  }

  if (req.method === 'POST' && action === 'modifier') {
    const d = await lire(), titre = texte(d.titre, 60);
    if (!VIDEO.test(d.id || '')) return json({ erreur: 'Clip invalide.' }, 400);
    if (!titre) return json({ erreur: 'Il manque le titre.' }, 400);
    let trouve = false;
    await modifierClips(s, (l) => l.map((e) => { if (e.id !== d.id) return e; trouve = true; return { ...e, titre, info: texte(d.info, 40) }; }));
    return trouve ? json({ ok: true }) : json({ erreur: 'Clip introuvable : déjà retiré ?' }, 404);
  }

  if (req.method === 'POST' && action === 'ordre') {
    const d = await lire(), ids = Array.isArray(d.ids) ? d.ids.map(String) : [];
    // un clip ajouté ailleurs entre-temps n'est pas dans la liste envoyée : il garde sa place, à la fin
    const liste = await modifierClips(s, (l) => {
      const rang = (e) => { const i = ids.indexOf(e.id); return i < 0 ? ids.length : i; };
      return l.map((e, i) => [rang(e), i, e]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
    });
    return json({ ok: true, clips: liste.map(clipPublic) });
  }

  if (req.method === 'POST' && action === 'retirer') {
    const d = await lire();
    const e = (await lireClips(s)).find((x) => x.id === d.id);
    if (!e) return json({ erreur: 'Introuvable : déjà retiré ?' }, 404);
    // d'abord dans la corbeille, ensuite hors du site : en cas d'accroc, rien ne se perd
    await modifierCatalogue(s, (l) => l.filter((x) => x.id !== e.id).concat([{ ...e, retire: new Date().toISOString() }]), 'clips-corbeille');
    await modifierClips(s, (l) => l.filter((x) => x.id !== e.id));
    return json({ ok: true });
  }

  if (req.method === 'POST' && action === 'remettre') {
    const d = await lire();
    const { liste } = await lireCatalogue(s, 'clips-corbeille');
    const e = liste.find((x) => x.id === d.id);
    if (!e) return json({ erreur: 'Plus dans la corbeille.' }, 404);
    const { retire, ...propre } = e;
    await modifierClips(s, (l) => l.filter((x) => x.id !== e.id).concat([propre]));
    await modifierCatalogue(s, (l) => l.filter((x) => x.id !== e.id), 'clips-corbeille');
    return json({ ok: true });
  }

  return json({ erreur: 'Action inconnue.' }, 404);
}
