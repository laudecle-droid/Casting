// Petites fonctions partagées par tout le site.
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const para = (t) => esc(t).replace(/\n/g, '<br>');
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export const stock = {
  lire(k, d = null) { try { const v = localStorage.getItem('casting-' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  mettre(k, v) { try { v === null ? localStorage.removeItem('casting-' + k) : localStorage.setItem('casting-' + k, JSON.stringify(v)); } catch { /* stockage indisponible */ } },
};

// ---------- Dates (toujours en heure locale) ----------
const p2 = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const jourDe = (s) => { const [a, m, j] = s.split('-').map(Number); return new Date(a, m - 1, j); };
export const aujourdhui = () => iso(new Date());
const f = (o) => new Intl.DateTimeFormat('fr-FR', o);
const F = { long: f({ weekday: 'long', day: 'numeric', month: 'long' }), court: f({ weekday: 'short', day: 'numeric', month: 'short' }), jm: f({ day: 'numeric', month: 'short' }), mois: f({ month: 'long', year: 'numeric' }), quand: f({ day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) };
const maj = (t) => t.charAt(0).toUpperCase() + t.slice(1);
export const dLong = (s) => (s ? maj(F.long.format(jourDe(s))) : 'Date à fixer');
export const dCourt = (s) => F.court.format(jourDe(s));
export const dJM = (s) => F.jm.format(jourDe(s));
export const dMois = (s) => maj(F.mois.format(jourDe(s)));
export const quand = (t) => F.quand.format(new Date(t));

// Mercredis, samedis et dimanches, de demain à la date de fin
export function datesPossibles(fin) {
  const r = [], d = new Date(), stop = jourDe(fin);
  d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + 1);
  for (; iso(d) <= iso(stop); d.setDate(d.getDate() + 1)) if ([0, 3, 6].includes(d.getDay())) r.push(iso(d));
  return r;
}
// Calendrier d'un mois : les semaines commencent le lundi, null hors du mois
export function semaines(mois) {
  const [a, m] = mois.split('-').map(Number), n = new Date(a, m, 0).getDate(), vide = (new Date(a, m - 1, 1).getDay() + 6) % 7;
  const c = [...Array(vide).fill(null), ...Array.from({ length: n }, (_, i) => `${mois}-${p2(i + 1)}`)];
  while (c.length % 7) c.push(null);
  return Array.from({ length: c.length / 7 }, (_, i) => c.slice(i * 7, i * 7 + 7));
}
export const moisVoisin = (mois, n) => { const [a, m] = mois.split('-').map(Number); return iso(new Date(a, m - 1 + n, 1)).slice(0, 7); };
export const nbOui = (d) => Object.values(d || {}).filter((v) => v === 'oui').length;

// ---------- Réglages de départ, modifiables dans l'administration ----------
export const DEFAUTS = {
  titre: 'Projet sur le racisme',
  accroche: 'Un court métrage réalisé par des lycéens. Les candidatures concernent les rôles à l’écran et les postes de l’équipe technique.',
  mention: 'Inspiré de faits réels',
  auteur: '',
  etablissement: '',
  ouvert: false,
  minDispos: 6,
  maxVoeux: 3,
  questions: [], // [{ id, texte, choix: [] }] : questions qui mettent en avant certains rôles
  fin: '2027-03-31',
  effacement: '2027-09-30',
  regles: [
    'Identité : je m’inscris sous mon vrai prénom et mon vrai nom.',
    'Présence : je viens à chaque jour de tournage prévu pour mon rôle, à l’heure et avec les costumes et accessoires demandés.',
    'Empêchement : je préviens le réalisateur dès que j’en ai connaissance.',
    'Engagement : une fois le rôle accepté, je vais au bout du projet. Un retrait doit avoir un motif sérieux et se discute d’abord de vive voix.',
    'Confidentialité : je ne copie, ne photographie et ne diffuse aucune partie du scénario.',
    'Images : je ne publie aucune image du tournage sans l’accord des personnes concernées.',
    'Scènes sensibles : le film montre du racisme et de la violence. Ces scènes sont répétées et encadrées, et je peux demander une pause à tout moment.',
  ],
};
export const reglagesDe = (v) => ({ ...DEFAUTS, ...(v || {}) });

export const GENRES = { acteur: 'Rôle à l’écran', technique: 'Équipe technique' };
export const POIDS = { principal: 'Rôle principal', secondaire: 'Rôle secondaire', figurant: 'Figurant' };
// État de chaque rôle, choisi par le réalisateur. « Masqué » : pas encore visible sur le site. « Réservé » : quelqu'un est pressenti, on peut encore postuler.
export const DISPO = { cache: 'Masqué', disponible: 'Disponible', reserve: 'Réservé', attribue: 'Attribué' };
export const TOURNAGE = { faire: 'À tourner', faite: 'Tournée', refaire: 'À refaire' };
export const CATS = { costume: 'Costume', accessoire: 'Accessoire', decor: 'Décor', maquillage: 'Maquillage', materiel: 'Image, son et lumière' };
export const ETATS = { trouver: 'À trouver', reserve: 'Réservé', pret: 'Prêt' };
export const STATUTS = { attente: 'À l’étude', accepte: 'Acceptée', refuse: 'Non retenue' };

export const nomScene = (s) => `Scène ${s.num}${s.titre ? ' : ' + s.titre : ''}`;
export const ouScene = (s) => [s.lieu !== s.titre && s.lieu, s.moment].filter(Boolean).join(', ');

// ---------- Logique du planning, commune aux deux espaces ----------
export const rolesDuJour = (j, scenes) => new Set([...(j.roles || []), ...scenes.filter((s) => (j.scenes || []).includes(s.id)).flatMap((s) => s.roles || [])]);
export const materielDuJour = (j, scenes, materiel) => {
  const rs = rolesDuJour(j, scenes);
  return materiel.filter((m) => {
    if ((m.jours || []).includes(j.id) || (m.scenes || []).some((s) => (j.scenes || []).includes(s))) return true;
    return !(m.jours || []).length && !(m.scenes || []).length && (m.roles || []).some((r) => rs.has(r));
  });
};

// ---------- Fichier agenda (.ics) ----------
export function ics(jours, titre) {
  const t = (s) => String(s || '').replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
  const d = (j, h) => j.date.replace(/-/g, '') + 'T' + (h || '09:00').replace(':', '') + '00';
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Casting//FR', ...jours.flatMap((j) => ['BEGIN:VEVENT', 'UID:' + j.id + '@casting',
    'DTSTAMP:' + new Date().toISOString().replace(/[-:]|\.\d+/g, ''), 'DTSTART:' + d(j, j.debut), 'DTEND:' + d(j, j.fin || '18:00'),
    'SUMMARY:' + t('Tournage : ' + titre), 'LOCATION:' + t([j.lieu, j.adresse].filter(Boolean).join(', ')), 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n');
}
export function telecharger(nom, contenu, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([contenu], { type })); a.download = nom;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export const ERREURS = {
  acces_refuse: 'Ce lien n’est pas le bon. Redemande-le.',
  code_inconnu: 'Ce code personnel n’existe pas. Vérifie-le, lettre par lettre.',
  ferme: 'Les candidatures ne sont pas ouvertes.',
  trop: 'Trop d’envois d’un coup. Réessaie un peu plus tard.',
  nom_incomplet: 'Il manque ton prénom ou ton nom.',
  age: 'Choisis ta tranche d’âge.',
  accord: 'Tu dois accepter les règles de l’équipe pour envoyer ta candidature.',
  deja_candidat: 'Une candidature existe déjà à ce nom. Utilise ton code personnel, ou demande-en un nouveau de vive voix.',
  role: 'Choisis au moins un rôle ou un poste encore ouvert.',
  dispos: 'Il manque des dates : ajoutes-en jusqu’au minimum demandé.',
  reserve_membres: 'Cette page est réservée à l’équipe du film.',
  pas_publie: 'Le scénario n’est pas encore en ligne.',
  identite: 'Vérifie d’abord l’identité en personne : la case est dans la fiche du candidat.',
  signature: 'La signature doit reprendre exactement le prénom et le nom de ta candidature.',
  connexion: 'E-mail ou mot de passe incorrect.',
  admin: 'Ta session a expiré, ou ce compte n’a pas accès à l’espace réalisateur.',
  reseau: 'Pas de connexion. Rien n’a été envoyé, réessaie.',
};
export class Erreur extends Error { constructor(c) { super(c); this.code = c; } }
export const message = (e) => ERREURS[e?.code] || 'Quelque chose a échoué. Réessaie, et préviens le réalisateur si ça continue.';
