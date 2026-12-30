/* Une prise part sur DBV Radio par le même chemin qu'un fichier envoyé depuis le studio :
   des tranches de 4 Mo, la cover, puis la publication. Une tranche qui échoue est renvoyée. */
const TRANCHE = 4 * 1024 * 1024;
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

export async function api(cle, chemin, options = {}) {
  let r;
  try { r = await fetch('/api/studio/' + chemin, { ...options, cache: 'no-store', headers: { 'x-studio-cle': cle, ...(options.headers || {}) } }); }
  catch { throw new Error('Pas de connexion. Vérifie le réseau et réessaie.'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.erreur || 'Le serveur a répondu ' + r.status + ', réessaie.'), { status: r.status });
  return d;
}
async function insister(f) {
  for (let i = 0; ; i++) {
    try { return await f(); } catch (e) {
      if ((e.status && e.status < 500 && e.status !== 429) || i >= 4) throw e;
      await attendre(1500 * (i + 1));
    }
  }
}
export function identifiant(titre) {
  const base = titre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'emission';
  return base + '-' + Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 6);
}
export function carre(f) { // la cover, recadrée en carré, 1200 px au plus
  return new Promise((ok, ko) => {
    const url = URL.createObjectURL(f), img = new Image();
    img.onload = () => {
      const c = Math.min(img.naturalWidth, img.naturalHeight), T = Math.min(1200, c), t = document.createElement('canvas');
      t.width = t.height = T;
      t.getContext('2d').drawImage(img, (img.naturalWidth - c) / 2, (img.naturalHeight - c) / 2, c, c, 0, 0, T, T);
      URL.revokeObjectURL(url);
      t.toBlob((b) => (b ? ok(b) : ko(new Error('cover'))), 'image/jpeg', 0.86);
    };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error('cover')); };
    img.src = url;
  });
}
// o : { fichier, genre, debut, titre, artiste, description, duree, cover } ; dire(texte, part)
export async function envoyer(cle, o, dire) {
  const f = o.fichier, n = Math.ceil(f.size / TRANCHE), id = identifiant(o.titre), etapes = n + (o.cover ? 1 : 0) + 1;
  let faites = 0;
  for (let i = 0; i < n; i++) {
    dire(n > 1 ? `envoi, partie ${i + 1} sur ${n} ...` : 'envoi ...', faites / etapes);
    await insister(() => api(cle, `son/${id}/${i}`, { method: 'PUT', headers: { 'content-type': 'application/octet-stream' }, body: f.slice(i * TRANCHE, Math.min(f.size, (i + 1) * TRANCHE)) }));
    faites++;
  }
  if (o.cover) { dire('envoi de la cover ...', faites / etapes); await insister(() => api(cle, 'pochette/' + id, { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: o.cover })); faites++; }
  dire('mise en ligne ...', faites / etapes);
  await insister(() => api(cle, 'publier', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, genre: o.genre, debut: o.debut, archive: !!o.archive, titre: o.titre, artiste: o.artiste, description: o.description, duree: o.duree, taille: f.size, tranches: n }) }));
  dire('', 1);
}
