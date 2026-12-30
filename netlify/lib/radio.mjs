/* Ce que les deux fonctions de DBV Radio partagent : le stockage Netlify Blobs et le catalogue.
   Un son est rangé en tranches de 4 Mo (son/<id>/0, son/<id>/1...) : c'est la taille
   qu'une fonction Netlify accepte d'un coup, à l'envoi comme à la lecture. */
import { getStore } from '@netlify/blobs';

export const TRANCHE = 4 * 1024 * 1024;
export const TRANCHES_MAX = 50;               // 200 Mo : une émission de deux heures en MP3 passe
export const SON_MAX = 48 * 1024 * 1024;      // un son seul : 48 Mo
export const POCHETTE_MAX = 3 * 1024 * 1024;  // la page du studio réduit la cover avant envoi
export const ID = /^[a-z0-9][a-z0-9-]{2,70}$/;

export function stock() {
  return getStore({ name: 'dbv-radio', consistency: 'strong' });
}

export const CORBEILLE_JOURS = Number(process.env.STUDIO_CORBEILLE_JOURS) || 30; // réglable seulement pour les essais

// « catalogue » : ce qui est sur la radio ; « corbeille » : ce qui a été retiré depuis moins de 30 jours
export async function lireCatalogue(s, cle = 'catalogue') {
  const r = await s.getWithMetadata(cle, { type: 'json' });
  return { liste: r && Array.isArray(r.data) ? r.data : [], etag: r ? r.etag : undefined, existe: !!r };
}

// Écriture avec verrou optimiste : si deux envois se croisent, on relit et on recommence.
// (Le stockage simulé de « netlify dev » ne donne pas d'étiquette : on écrit alors sans condition.)
// defaut : la liste de départ tant que la clé n'existe pas.
export async function modifierCatalogue(s, transformer, cle = 'catalogue', defaut = []) {
  for (let essai = 0; essai < 6; essai++) {
    const { liste, etag, existe } = await lireCatalogue(s, cle);
    const nouvelle = transformer((existe ? liste : defaut).slice());
    const condition = etag ? { onlyIfMatch: etag } : existe ? {} : { onlyIfNew: true };
    const res = await s.setJSON(cle, nouvelle, condition);
    if (res.modified) return nouvelle;
  }
  throw new Error('Le catalogue est occupé, réessaie dans une seconde.');
}

export function json(donnees, statut = 200, entetes = {}) {
  return new Response(JSON.stringify(donnees), {
    status: statut,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...entetes }
  });
}

// Ce que la radio publique voit d'un son ou d'une émission.
export function publique(e) {
  return {
    id: e.id,
    genre: e.genre === 'emission' ? 'emission' : 'son',
    debut: e.genre === 'emission' ? e.debut : undefined,
    archive: e.archive ? true : undefined,
    titre: e.titre,
    artiste: e.artiste,
    description: e.description || '',
    duree: e.duree,
    fichier: '/api/radio/son/' + e.id,
    pochette: e.pochette ? '/api/radio/pochette/' + e.id : '',
    ajoute: e.ajoute
  };
}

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

// Sert un son rangé en tranches (<prefixe>0, <prefixe>1...), par plages : le lecteur saute au bon endroit.
// e : { taille, tranches, type }
export async function servirSon(req, s, prefixe, e) {
  const total = e.taille, type = e.type || 'audio/mpeg';
  const base = { 'content-type': type, 'accept-ranges': 'bytes', 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff', ...PAS_DE_CDN };
  const p = plage(req.headers.get('range'), total);

  if (!p) {
    // sans plage (téléchargement direct) : on enchaîne les tranches
    let i = 0;
    const flux = new ReadableStream({
      async pull(ctrl) {
        if (i >= e.tranches) { ctrl.close(); return; }
        const morceau = await s.get(prefixe + i++, { type: 'arrayBuffer' });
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
  const morceau = await s.get(prefixe + k, { type: 'arrayBuffer' });
  if (!morceau) return json({ erreur: 'Introuvable.' }, 404);
  const fin = Math.min(p.fin, departTranche + morceau.byteLength - 1);
  const corps = morceau.slice(p.debut - departTranche, fin - departTranche + 1);
  return new Response(req.method === 'HEAD' ? null : corps, {
    status: 206,
    headers: { ...base, 'content-range': `bytes ${p.debut}-${fin}/${total}`, 'content-length': String(fin - p.debut + 1) }
  });
}

// Reconnaître un fichier à ses premiers octets, pas à son nom.
export function typeAudio(b) {
  if (b.length < 12) return '';
  if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) return 'audio/mpeg';            // ID3
  if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return 'audio/mpeg';                   // trame MPEG
  if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return 'audio/mp4'; // m4a
  return '';
}
export function typeImage(b) {
  if (b.length < 12) return '';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  return '';
}

// Texte libre : sans caractères de contrôle, trois sauts de ligne au plus d'affilée.
export function texte(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
}
