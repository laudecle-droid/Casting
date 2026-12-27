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
export const nbOui = (d) => Object.values(d || {}).filter((v) => v === 'oui').length;

// ---------- Réglages de départ, modifiables dans l'administration ----------
export const DEFAUTS = {
  titre: 'Projet sur le racisme',
  accroche: 'Un court métrage tourné par des lycéens. Choisis un rôle, devant ou derrière la caméra, et envoie ta candidature.',
  mention: 'Inspiré de faits réels',
  responsable: 'Clément',
  auteur: '',
  etablissement: '',
  ouvert: false,
  minDispos: 6,
  maxVoeux: 3,
  fin: '2027-03-31',
  effacement: '2027-09-30',
  regles: [
    'Je donne mon vrai prénom et mon vrai nom.',
    'Je viens à tous les jours de tournage où l’on m’attend, à l’heure, avec les affaires demandées.',
    'Si j’ai un empêchement, je préviens dès que je le sais : toute l’équipe compte sur moi.',
    'Je ne quitte pas le projet sans raison sérieuse, et j’en parle d’abord de vive voix.',
    'Je garde le scénario pour moi : je ne le copie pas, je ne le photographie pas, je ne le partage pas.',
    'Je ne publie aucune image du tournage sans l’accord des personnes qu’on y voit.',
    'Le film montre du racisme et de la violence. Ces scènes sont préparées à l’avance et jamais improvisées. Je peux demander une pause à tout moment.',
  ],
};
export const reglagesDe = (v) => ({ ...DEFAUTS, ...(v || {}) });

export const GENRES = { acteur: 'Devant la caméra', technique: 'Équipe technique' };
export const POIDS = { principal: 'Rôle principal', secondaire: 'Rôle secondaire', figurant: 'Petit rôle' };
// L'administrateur choisit l'état de chaque rôle. « Réservé » : quelqu'un est pressenti, on peut encore postuler.
export const DISPO = { disponible: 'Disponible', reserve: 'Réservé', attribue: 'Attribué' };
export const TOURNAGE = { faire: 'À tourner', faite: 'Tournée', refaire: 'À refaire' };
export const CATS = { costume: 'Costume', accessoire: 'Accessoire', decor: 'Décor', maquillage: 'Maquillage', materiel: 'Matériel de tournage' };
export const ETATS = { trouver: 'À trouver', reserve: 'Réservé', pret: 'Prêt' };
export const STATUTS = { attente: 'À l’étude', accepte: 'Acceptée', refuse: 'Non retenue' };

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
  ferme: 'Les candidatures sont fermées pour le moment.',
  trop: 'Trop d’envois d’un coup. Réessaie un peu plus tard.',
  nom_incomplet: 'Il manque ton prénom ou ton nom.',
  age: 'Choisis ta tranche d’âge.',
  accord: 'Coche la case des règles pour envoyer ta candidature.',
  deja_candidat: 'Une candidature existe déjà à ce nom. Utilise ton code personnel, ou demande-en un nouveau de vive voix.',
  role: 'Choisis au moins un rôle encore ouvert.',
  dispos: 'Il manque des dates : ajoutes-en jusqu’au minimum demandé.',
  reserve_membres: 'Cette page est réservée à l’équipe du film.',
  pas_publie: 'Le scénario n’est pas encore en ligne.',
  identite: 'Vérifie d’abord l’identité en présentiel : la case est dans la fiche du candidat.',
  signature: 'Écris ton prénom et ton nom exactement comme dans ta candidature.',
  connexion: 'E-mail ou mot de passe incorrect.',
  admin: 'Ta session a expiré, ou ce compte n’est pas administrateur.',
  reseau: 'Pas de connexion. Rien n’a été envoyé, réessaie.',
};
export class Erreur extends Error { constructor(c) { super(c); this.code = c; } }
export const message = (e) => ERREURS[e?.code] || 'Quelque chose a échoué. Réessaie, et préviens l’administrateur si ça continue.';
