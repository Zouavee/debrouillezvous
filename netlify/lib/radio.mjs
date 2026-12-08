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
export async function modifierCatalogue(s, transformer, cle = 'catalogue') {
  for (let essai = 0; essai < 6; essai++) {
    const { liste, etag, existe } = await lireCatalogue(s, cle);
    const nouvelle = transformer(liste.slice());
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
    titre: e.titre,
    artiste: e.artiste,
    description: e.description || '',
    duree: e.duree,
    fichier: '/api/radio/son/' + e.id,
    pochette: e.pochette ? '/api/radio/pochette/' + e.id : '',
    ajoute: e.ajoute
  };
}
