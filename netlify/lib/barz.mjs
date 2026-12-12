/* BARZ GEGNUS : les paroles, expliquées passage par passage, avec des renvois d'un passage à l'autre.
   Même magasin que DBV Radio :
     barz-index                 l'index : un résumé de chaque texte, brouillons compris
     barz-corbeille             les textes supprimés depuis moins de 30 jours
     barz/texte/<id>            le texte complet : paroles, explications, calage sur le son
     barz/son/<id>/<v>/<n>      le MP3 en tranches de 4 Mo ; <v> change à chaque nouveau fichier,
                                l'ancien n'est effacé qu'une fois le nouveau en place
     barz/pochette/<id>/<v>     la cover ; <v> change avec l'image (l'adresse reste un an en cache)
   Routes du studio (mot de passe vérifié avant, dans studio.mjs) :
     GET  barz/liste                 l'index et la corbeille
     GET  barz/lire/<id>             un texte complet, brouillon compris
     PUT  barz/son/<id>/<v>/<n>      une tranche du MP3
     PUT  barz/pochette/<id>/<v>     la cover (déjà réduite par la page)
     POST barz/enregistrer           le texte entier (voir enregistrer plus bas)
     POST barz/retirer  { id }       à la corbeille
     POST barz/remettre { id }       hors de la corbeille */
import { lireCatalogue, modifierCatalogue, json, typeAudio, typeImage, texte, TRANCHE, SON_MAX, POCHETTE_MAX, ID, CORBEILLE_JOURS } from './radio.mjs';

export const PAROLES_MAX = 20000;
export const EXPLICATION_MAX = 3000;
export const INTRO_MAX = 1200;
export const NOTES_MAX = 400;
export const RENVOIS_MAX = 8;
export const TRANCHES_BARZ = Math.ceil(SON_MAX / TRANCHE); // 48 Mo
export const VERSION = /^[a-z0-9]{4,16}$/;
export const NOTE = /^n[a-z0-9]{4,16}$/;
const ORPHELIN_MS = 24 * 3600000; // un envoi jamais enregistré est effacé au bout d'un jour

// Le même nettoyage côté studio (barz/commun.js) : les positions des explications en dépendent.
export function nettoyerParoles(t) {
  return String(t == null ? '' : t).replace(/\r\n?/g, '\n').replace(/\t/g, ' ').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u2028\u2029]/g, '');
}

function extrait(paroles, a, max = 90) {
  const s = paroles.slice(a.debut, a.fin).replace(/\s+/g, ' ').trim();
  return s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s;
}

// Ce que l'index garde d'un texte : de quoi lister, et de quoi résoudre les renvois sans tout relire.
export function resume(t) {
  return {
    id: t.id, titre: t.titre, artiste: t.artiste, publie: !!t.publie,
    pochette: t.pochette || '',
    son: t.son ? { v: t.son.v, duree: t.son.duree, taille: t.son.taille, tranches: t.son.tranches, type: t.son.type } : null,
    notes: t.notes.map((a) => ({ id: a.id, extrait: extrait(t.paroles, a) })),
    liens: t.notes.flatMap((a) => a.renvois.map((r) => [a.id, r.texte, r.note])),
    cale: t.temps.length > 0,
    cree: t.cree, maj: t.maj
  };
}

function urlSon(id, son) { return son ? `/api/barz/son/${id}/${son.v}` : ''; }
function urlPochette(id, v) { return v ? `/api/barz/pochette/${id}/${v}` : ''; }

// La carte d'un texte dans la liste publique.
export function carte(e) {
  return {
    id: e.id, titre: e.titre, artiste: e.artiste,
    pochette: urlPochette(e.id, e.pochette),
    duree: e.son ? e.son.duree : 0,
    nb: e.notes.length, cale: !!e.cale, cree: e.cree, maj: e.maj
  };
}

// Le texte tel que la page publique le reçoit : renvois et « cité dans » résolus vers les seuls textes publiés.
export function textePublic(t, index) {
  const publies = new Map(index.filter((e) => e.publie).map((e) => [e.id, e]));
  function cible(texteId, noteId) {
    const e = publies.get(texteId);
    if (!e) return null;
    if (!noteId) return { texte: e.id, note: '', titre: e.titre, artiste: e.artiste, extrait: '' };
    const n = e.notes.find((x) => x.id === noteId);
    return n ? { texte: e.id, note: n.id, titre: e.titre, artiste: e.artiste, extrait: n.extrait } : null;
  }
  function citant(noteId) {
    const sortie = [];
    for (const e of publies.values()) {
      for (const [de, versTexte, versNote] of e.liens) {
        if (versTexte === t.id && (versNote || '') === noteId) {
          const c = cible(e.id, de);
          if (c && !(c.texte === t.id && c.note === noteId)) sortie.push(c);
        }
      }
    }
    return sortie;
  }
  return {
    id: t.id, titre: t.titre, artiste: t.artiste, intro: t.intro, paroles: t.paroles, temps: t.temps,
    son: t.son ? { url: urlSon(t.id, t.son), duree: t.son.duree } : null,
    pochette: urlPochette(t.id, t.pochette),
    notes: t.notes.map((a) => ({
      id: a.id, debut: a.debut, fin: a.fin, explication: a.explication,
      renvois: a.renvois.map((r) => cible(r.texte, r.note)).filter(Boolean),
      citePar: citant(a.id)
    })),
    citePar: citant(''),
    cree: t.cree, maj: t.maj
  };
}

// Pour le studio : le texte complet, avec les adresses de lecture.
function texteStudio(t) {
  return { ...t, sonUrl: urlSon(t.id, t.son), pochetteUrl: urlPochette(t.id, t.pochette) };
}

/* ---------- Validation ---------- */
function lireRenvois(liste, texteId, noteId) {
  if (!Array.isArray(liste)) return [];
  const vus = new Set(), sortie = [];
  for (const r of liste) {
    if (!r || !ID.test(r.texte || '')) continue;
    const note = r.note ? String(r.note) : '';
    if (note && !NOTE.test(note)) continue;
    if (r.texte === texteId && note === noteId) continue; // pas de renvoi vers soi-même
    const cle = r.texte + '/' + note;
    if (vus.has(cle)) continue;
    vus.add(cle);
    sortie.push({ texte: r.texte, note });
    if (sortie.length >= RENVOIS_MAX) break;
  }
  return sortie;
}

function lireNotes(liste, paroles, texteId) {
  if (liste == null) return { notes: [] };
  if (!Array.isArray(liste)) return { erreur: 'Explications illisibles.' };
  if (liste.length > NOTES_MAX) return { erreur: `${NOTES_MAX} explications au plus par texte.` };
  const vues = new Set(), notes = [];
  for (const a of liste) {
    if (!a || !NOTE.test(a.id || '') || vues.has(a.id)) return { erreur: 'Une explication est mal formée, recharge la page.' };
    vues.add(a.id);
    const debut = Number(a.debut), fin = Number(a.fin);
    if (!Number.isInteger(debut) || !Number.isInteger(fin) || debut < 0 || fin > paroles.length || fin <= debut || !paroles.slice(debut, fin).trim()) {
      return { erreur: 'Une explication ne tombe plus sur le texte. Replace-la ou supprime-la.' };
    }
    const explication = texte(a.explication, EXPLICATION_MAX);
    if (!explication) return { erreur: `L'explication de « ${extrait(paroles, { debut, fin }, 40)} » est vide.` };
    notes.push({ id: a.id, debut, fin, explication, renvois: lireRenvois(a.renvois, texteId, a.id) });
  }
  notes.sort((x, y) => x.debut - y.debut);
  for (let i = 1; i < notes.length; i++) {
    if (notes[i].debut < notes[i - 1].fin) return { erreur: `Deux explications se chevauchent (« ${extrait(paroles, notes[i], 40)} »).` };
  }
  return { notes };
}

// Le calage : pour chaque ligne des paroles, le moment où elle commence dans le son (ou null).
function lireTemps(t, paroles, duree) {
  if (!Array.isArray(t) || !duree) return [];
  if (t.length !== paroles.split('\n').length) return [];
  const sortie = t.map((v) => (v === null || v === undefined || v === '' ? null : Number(v)));
  if (sortie.some((v) => v !== null && !(Number.isFinite(v) && v >= 0 && v <= duree + 5))) return [];
  if (sortie.every((v) => v === null)) return [];
  return sortie.map((v) => (v === null ? null : Math.round(v * 100) / 100));
}

/* ---------- Fichiers ---------- */
async function effacerPrefixe(s, prefixe) {
  const { blobs } = await s.list({ prefix: prefixe });
  await Promise.all(blobs.map((b) => s.delete(b.key)));
}
async function effacerTexte(s, id) {
  await s.delete(`barz/texte/${id}`);
  await effacerPrefixe(s, `barz/son/${id}/`);
  await effacerPrefixe(s, `barz/pochette/${id}/`);
}

// Les envois qu'aucun texte n'utilise (fichier remplacé puis abandonné, enregistrement jamais fait)
async function purgerOrphelins(s, entrees) {
  const sons = new Set(entrees.filter((e) => e.son).map((e) => `${e.id}/${e.son.v}`));
  const pochettes = new Set(entrees.filter((e) => e.pochette).map((e) => `${e.id}/${e.pochette}`));
  const limite = Date.now() - ORPHELIN_MS;
  const { blobs: morceaux } = await s.list({ prefix: 'barz/son/' });
  const versions = new Map();
  for (const b of morceaux) {
    const [, , id, v] = b.key.split('/');
    const cle = `${id}/${v}`;
    if (sons.has(cle)) continue;
    if (!versions.has(cle)) versions.set(cle, []);
    versions.get(cle).push(b.key);
  }
  for (const cles of versions.values()) {
    const m = await s.getMetadata(cles[0]);
    if (m && Number(m.metadata.envoye) > limite) continue; // envoi peut-être en cours
    await Promise.all(cles.map((k) => s.delete(k)));
  }
  const { blobs: images } = await s.list({ prefix: 'barz/pochette/' });
  for (const b of images) {
    const [, , id, v] = b.key.split('/');
    if (pochettes.has(`${id}/${v}`)) continue;
    const m = await s.getMetadata(b.key);
    if (m && Number(m.metadata.envoye) > limite) continue;
    await s.delete(b.key);
  }
}

/* ---------- Routes du studio ---------- */
export async function studioBarz(req, s, parts) {
  const [action, id, v, n] = parts;

  if (req.method === 'GET' && action === 'liste') {
    const limite = Date.now() - CORBEILLE_JOURS * 86400000;
    const { liste: vieux } = await lireCatalogue(s, 'barz-corbeille');
    const perimes = vieux.filter((e) => Date.parse(e.retire) < limite);
    if (perimes.length) {
      const ids = new Set(perimes.map((e) => e.id));
      await modifierCatalogue(s, (l) => l.filter((e) => !ids.has(e.id)), 'barz-corbeille');
      const { liste: vivants } = await lireCatalogue(s, 'barz-index');
      for (const e of perimes) if (!vivants.some((x) => x.id === e.id)) await effacerTexte(s, e.id);
    }
    const { liste: index } = await lireCatalogue(s, 'barz-index');
    const { liste: corbeille } = await lireCatalogue(s, 'barz-corbeille');
    try { await purgerOrphelins(s, index.concat(corbeille)); } catch (e) { console.error('barz purge', e); }
    return json({
      textes: index.map((e) => ({ ...e, pochetteUrl: urlPochette(e.id, e.pochette) })),
      corbeille: corbeille.map((e) => ({
        id: e.id, titre: e.titre, artiste: e.artiste, nb: e.notes.length, retire: e.retire,
        pochetteUrl: urlPochette(e.id, e.pochette),
        efface: new Date(Date.parse(e.retire) + CORBEILLE_JOURS * 86400000).toISOString()
      }))
    });
  }

  if (req.method === 'GET' && action === 'lire') {
    if (!ID.test(id || '')) return json({ erreur: 'Identifiant invalide.' }, 400);
    const t = await s.get(`barz/texte/${id}`, { type: 'json' });
    if (!t) return json({ erreur: 'Ce texte n\'existe plus.' }, 404);
    return json({ texte: texteStudio(t) });
  }

  if (req.method === 'PUT' && action === 'son') {
    if (!ID.test(id || '') || !VERSION.test(v || '')) return json({ erreur: 'Identifiant invalide.' }, 400);
    const i = Number(n);
    if (!Number.isInteger(i) || i < 0 || i >= TRANCHES_BARZ) return json({ erreur: 'Fichier trop lourd : 48 Mo au plus.' }, 413);
    const corps = await req.arrayBuffer();
    const octets = new Uint8Array(corps);
    if (!octets.length || octets.length > TRANCHE) return json({ erreur: 'Morceau de fichier invalide.' }, 400);
    const type = i === 0 ? typeAudio(octets) : '';
    if (i === 0 && !type) return json({ erreur: 'Ce fichier n\'est pas un MP3.' }, 415);
    await s.set(`barz/son/${id}/${v}/${i}`, corps, { metadata: { taille: octets.length, type, envoye: Date.now() } });
    return json({ ok: true });
  }

  if (req.method === 'PUT' && action === 'pochette') {
    if (!ID.test(id || '') || !VERSION.test(v || '')) return json({ erreur: 'Identifiant invalide.' }, 400);
    const corps = await req.arrayBuffer();
    const octets = new Uint8Array(corps);
    if (!octets.length || octets.length > POCHETTE_MAX) return json({ erreur: 'Cover trop lourde.' }, 413);
    const type = typeImage(octets);
    if (!type) return json({ erreur: 'La cover doit être un JPG, un PNG ou un WebP.' }, 415);
    await s.set(`barz/pochette/${id}/${v}`, corps, { metadata: { type, envoye: Date.now() } });
    return json({ ok: true });
  }

  /* enregistrer : { id, base, titre, artiste, intro, paroles, notes, temps, publie, son, pochette }
       base      la date de mise à jour du texte tel qu'il a été ouvert (absente pour un nouveau texte) :
                 si quelqu'un l'a modifié entre-temps ailleurs, on refuse plutôt que d'écraser
       son       « garder », null (pas de son), ou { v, taille, tranches, duree } pour un fichier qui vient d'arriver
       pochette  « garder », null, ou { v } */
  if (req.method === 'POST' && action === 'enregistrer') {
    const d = await req.json().catch(() => null);
    if (!d || !ID.test(d.id || '')) return json({ erreur: 'Identifiant invalide.' }, 400);
    const ancien = await s.get(`barz/texte/${d.id}`, { type: 'json' });
    if (ancien ? d.base !== ancien.maj : !!d.base) {
      return json({ erreur: 'Ce texte a été modifié ailleurs entre-temps (autre onglet ou autre appareil). Recharge-le avant d\'enregistrer : tes changements restent gardés sur cet appareil.' }, 409);
    }
    const titre = texte(d.titre, 90);
    if (!titre) return json({ erreur: 'Il manque le titre.' }, 400);
    const paroles = nettoyerParoles(d.paroles);
    if (paroles !== d.paroles) return json({ erreur: 'Les paroles contiennent des caractères invisibles, recharge la page.' }, 400);
    if (paroles.length > PAROLES_MAX) return json({ erreur: `Paroles trop longues : ${PAROLES_MAX} caractères au plus.` }, 413);
    const publie = !!d.publie;
    if (publie && !paroles.trim()) return json({ erreur: 'Un texte sans paroles ne peut pas être publié.' }, 400);

    let son = null;
    if (d.son === 'garder') son = ancien ? ancien.son : null;
    else if (d.son && typeof d.son === 'object') {
      const tranches = Number(d.son.tranches), taille = Number(d.son.taille), duree = Number(d.son.duree);
      if (!VERSION.test(d.son.v || '')) return json({ erreur: 'Son invalide.' }, 400);
      if (!Number.isInteger(tranches) || tranches < 1 || tranches > TRANCHES_BARZ) return json({ erreur: 'Fichier trop lourd : 48 Mo au plus.' }, 413);
      if (!(duree > 1 && duree < 2 * 3600)) return json({ erreur: 'Durée du son illisible.' }, 400);
      let total = 0, type = '';
      for (let i = 0; i < tranches; i++) {
        const m = await s.getMetadata(`barz/son/${d.id}/${d.son.v}/${i}`);
        if (!m) return json({ erreur: 'Envoi du son incomplet, recommence.' }, 409);
        total += Number(m.metadata.taille) || 0;
        if (i === 0) type = m.metadata.type || 'audio/mpeg';
      }
      if (total !== taille) return json({ erreur: 'Envoi du son incomplet, recommence.' }, 409);
      son = { v: d.son.v, taille, tranches, type, duree: Math.round(duree * 1000) / 1000 };
    }

    let pochette = '';
    if (d.pochette === 'garder') pochette = ancien ? ancien.pochette : '';
    else if (d.pochette && typeof d.pochette === 'object') {
      if (!VERSION.test(d.pochette.v || '')) return json({ erreur: 'Cover invalide.' }, 400);
      if (!(await s.getMetadata(`barz/pochette/${d.id}/${d.pochette.v}`))) return json({ erreur: 'Envoi de la cover incomplet, recommence.' }, 409);
      pochette = d.pochette.v;
    }

    const lues = lireNotes(d.notes, paroles, d.id);
    if (lues.erreur) return json({ erreur: lues.erreur }, 400);

    const maintenant = new Date().toISOString();
    const t = {
      id: d.id, titre,
      artiste: texte(d.artiste, 60) || 'Mercure B101',
      intro: texte(d.intro, INTRO_MAX),
      paroles, notes: lues.notes,
      temps: lireTemps(d.temps, paroles, son ? son.duree : 0),
      son, pochette, publie,
      cree: ancien ? ancien.cree : maintenant,
      maj: maintenant
    };
    await s.setJSON(`barz/texte/${t.id}`, t);
    await modifierCatalogue(s, (l) => l.filter((e) => e.id !== t.id).concat([resume(t)]), 'barz-index');
    // l'ancien fichier ne part qu'une fois le nouveau en place
    if (ancien && ancien.son && (!son || son.v !== ancien.son.v)) await effacerPrefixe(s, `barz/son/${t.id}/${ancien.son.v}/`);
    if (ancien && ancien.pochette && pochette !== ancien.pochette) await s.delete(`barz/pochette/${t.id}/${ancien.pochette}`);
    return json({ ok: true, texte: texteStudio(t) });
  }

  if (req.method === 'POST' && action === 'retirer') {
    const d = await req.json().catch(() => null);
    if (!d || !ID.test(d.id || '')) return json({ erreur: 'Identifiant invalide.' }, 400);
    const { liste } = await lireCatalogue(s, 'barz-index');
    const e = liste.find((x) => x.id === d.id);
    if (!e) return json({ erreur: 'Introuvable : déjà supprimé ?' }, 404);
    await modifierCatalogue(s, (l) => l.filter((x) => x.id !== e.id).concat([{ ...e, retire: new Date().toISOString() }]), 'barz-corbeille');
    await modifierCatalogue(s, (l) => l.filter((x) => x.id !== e.id), 'barz-index');
    return json({ ok: true });
  }

  if (req.method === 'POST' && action === 'remettre') {
    const d = await req.json().catch(() => null);
    if (!d || !ID.test(d.id || '')) return json({ erreur: 'Identifiant invalide.' }, 400);
    const { liste: corbeille } = await lireCatalogue(s, 'barz-corbeille');
    const e = corbeille.find((x) => x.id === d.id);
    if (!e) return json({ erreur: 'Plus dans la corbeille.' }, 404);
    const { retire, ...propre } = e;
    await modifierCatalogue(s, (l) => l.filter((x) => x.id !== e.id).concat([propre]), 'barz-index');
    await modifierCatalogue(s, (l) => l.filter((x) => x.id !== e.id), 'barz-corbeille');
    return json({ ok: true });
  }

  return json({ erreur: 'Action inconnue.' }, 404);
}
