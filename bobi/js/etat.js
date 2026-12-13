/* L'état de la partie : ce qui survit d'une session à l'autre (sauvegarde locale).
   L'argent, les armes, les relations, les choix, les morts sur la conscience. Tout a un prix. */
// le bus seulement (monde.js ne dépend pas de l'état : pas d'import circulaire) ; « depense » sert aux commentaires
import { bus } from './monde.js';
// les essais automatiques (?essai) ont leur propre sauvegarde : ils n'écrasent jamais la partie d'un joueur
const CLE = /[?&]essai\b/.test(location.search) ? 'bobi-sauvegarde-essai' : 'bobi-sauvegarde';

export function etatNeuf() {
  return {
    version: 1,
    argent: 350, dette: 0,
    jour: 1, heure: 23.25,
    armes: { poing: { chargeur: 0, reserve: 0 } }, arme: 'poing', blindage: 0, pv: 100,
    vehicules: ['comete'], vehicule: 'comete',
    logement: 'garage', loyer: 0, loyerDu: 0,
    missions: [], enCours: null, chapitre: 1,
    choix: {},
    relations: { architecte: 55, ivanka: 0, courtier: 40, comptable: 40, fantome: 0, traitre: 0 },
    conscience: { civils: 0, agents: 0, ennemis: 0, cibles: 0, epargnes: 0, aumones: 0, arrestations: 0, morts: 0 },
    tampons: [], caisses: [], secrets: [], cartes: [],
    position: null, tempsJoue: 0, fin: null, record: {}
  };
}
export let ETAT = etatNeuf();

export function charger() {
  try {
    const d = JSON.parse(localStorage.getItem(CLE) || 'null');
    if (d && d.version === 1) {
      ETAT = Object.assign(etatNeuf(), d);
      // anciennes clés de choix (l'Architecte n'a plus de nom, même dans le code)
      const c = ETAT.choix;
      for (const a of Object.keys(c)) if (/^aveuB/.test(a)) { const b = /Avant$/.test(a) ? 'aveuArchiAvant' : 'aveuArchi'; if (!(b in c)) c[b] = c[a]; delete c[a]; }
      return true;
    }
  } catch (e) {}
  return false;
}
export function existe() { try { return !!localStorage.getItem(CLE); } catch (e) { return false; } }
export function sauver(e = ETAT) { try { localStorage.setItem(CLE, JSON.stringify(e)); return true; } catch (x) { return false; } }
export function nouvellePartie() { ETAT = etatNeuf(); }
export function effacer() { try { localStorage.removeItem(CLE); } catch (e) {} ETAT = etatNeuf(); }

export function payer(n) { ETAT.argent -= n; if (ETAT.argent < 0) { ETAT.dette += -ETAT.argent; ETAT.argent = 0; } bus.emit('depense', { n }); }
export function gagner(n) {
  // la dette se rembourse d'abord, avec les intérêts : la Banque du Sablier ne dort jamais
  if (ETAT.dette > 0) { const r = Math.min(ETAT.dette, n); ETAT.dette -= r; n -= r; }
  ETAT.argent += n;
}
export function relation(qui, delta) { ETAT.relations[qui] = Math.max(-100, Math.min(100, (ETAT.relations[qui] || 0) + delta)); }
export function choix(cle, valeur) { ETAT.choix[cle] = valeur; }
