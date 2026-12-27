// Version d'essai : même comportement que la vraie base, mais tout reste
// dans le navigateur de la personne qui essaie. Rien n'est envoyé.
import { stock, Erreur, datesPossibles, nbOui, DEFAUTS } from './outils.js';

const vide = () => ({ acces: 'ESSAI', visible: { ...DEFAUTS, ouvert: true }, contenus: [], diapos: null, candidats: [], messages: [], scenario: { texte: '', publie: false }, n: 1 });
let B = stock.lire('essai-2');
const garder = () => stock.mettre('essai-2', B);
const norm = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const copie = (x) => JSON.parse(JSON.stringify(x));
const non = (c) => { throw new Erreur(c); };
const qui = (code) => B.candidats.find((c) => norm(c.code) === norm(code)) || non('code_inconnu');
const de = (t) => B.contenus.filter((c) => c.type === t).sort((a, b) => a.ordre - b.ordre);
const ids = (n) => Array.from({ length: n }, () => '0123456789ABCDEFGHJKMNPQRSTVWXYZ'[Math.floor(Math.random() * 32)]).join('');
const code = () => `${ids(4)}-${ids(4)}-${ids(4)}`;
const roles = () => de('role').filter((r) => r.dispo !== 'cache').map(({ fiche, places, alias, type, ordre, ...r }) => r);
const msg = (candidat, de, texte) => B.messages.push({ id: B.n++, candidat, de, texte, lu: false, le: new Date().toISOString() });
const membre = (c) => c.statut === 'accepte' && c.engage_le;

async function diapos() {
  if (B.diapos) return B.diapos;
  try { const r = await fetch('essai/diapos.json'); return r.ok ? await r.json() : []; } catch { return []; }
}
function ajouter(p) {
  const c = { id: 'c' + B.n++, code: code(), controle: String(1000 + Math.floor(Math.random() * 9000)), classe: '', motivation: '', presences: {}, statut: 'attente', roles: [], decision: null, decision_roles: [], decision_mot: '', engage_le: null, identite: false, autorisation: false, notes: '', lecture_le: null, cree_le: new Date().toISOString(), ...p };
  B.candidats.push(c); return c;
}
const attendre = (o) => Object.fromEntries(Object.entries(o).map(([k, f]) => [k, async (...a) => { const r = await f(...a); garder(); return r === undefined ? null : copie(r); }]));

export const api = {
  demo: true,
  ...attendre({
    accueil: () => ({ reglages: B.visible, roles: roles() }),
    diapos: async () => (await diapos()).filter((d) => !d.masquee),
    postuler(a, p) {
      if (!B.visible.ouvert) non('ferme');
      const prenom = p.prenom.trim(), nom = p.nom.trim();
      if (!prenom || !nom) non('nom_incomplet');
      if (!['15-17', '18+'].includes(p.age)) non('age');
      if (p.accord !== true) non('accord');
      p.voeux = p.voeux.filter((v) => de('role').some((r) => r.id === v && !['attribue', 'cache'].includes(r.dispo))).slice(0, B.visible.maxVoeux);
      if (!p.voeux.length) non('role');
      if (nbOui(p.dispos) < B.visible.minDispos) non('dispos');
      if (B.candidats.some((c) => (c.prenom + ' ' + c.nom).toLowerCase() === (prenom + ' ' + nom).toLowerCase())) non('deja_candidat');
      return ajouter({ prenom, nom, classe: p.classe, age: p.age, voeux: p.voeux, motivation: p.motivation, dispos: p.dispos }).code;
    },
    espace(k) {
      const c = qui(k), m = membre(c);
      return {
        moi: { ...c, code: undefined, notes: undefined, decision: undefined, decision_roles: undefined, decision_mot: undefined, engage: c.engage_le, le: c.cree_le },
        reglages: B.visible, roles: roles(), membre: !!m,
        messages: B.messages.filter((x) => x.candidat === c.id),
        ...(m && {
          ...(() => {
            const mes = de('role').filter((r) => c.roles.includes(r.id)), technique = mes.some((r) => r.genre === 'technique');
            const touche = (l) => technique || (l || []).some((r) => c.roles.includes(r)), S = de('scene');
            return {
              mesRoles: mes, technique, scenes: S.filter((x) => touche(x.roles)).map((x) => ({ ...x, note: undefined })),
              jours: de('jour').filter((j) => touche(j.roles) || S.some((x) => (j.scenes || []).includes(x.id) && touche(x.roles)))
                .map((x) => ({ ...x, note: undefined, roles: technique ? x.roles : undefined })).sort((a, b) => (a.date < b.date ? -1 : 1)),
              materiel: de('materiel').filter((x) => technique || (x.par === 'role' && touche(x.roles))).map((x) => ({ ...x, note: undefined, cout: undefined })),
              scenarioPret: B.scenario.publie,
            };
          })(),
        }),
      };
    },
    scenario(k) { const c = qui(k); if (!membre(c)) non('reserve_membres'); if (!B.scenario.publie) non('pas_publie'); c.lecture_le = new Date().toISOString(); return B.scenario.texte; },
    dispos(k, d) { if (nbOui(d) < B.visible.minDispos) non('dispos'); qui(k).dispos = d; },
    presence(k, j, r) { qui(k).presences[j] = r; },
    ecrire(k, t) { if (t.trim()) msg(qui(k).id, 'candidat', t.trim()); },
    lu(k) { const c = qui(k); B.messages.forEach((m) => { if (m.candidat === c.id && m.de === 'admin') m.lu = true; }); },
    engager(k, n) { const c = qui(k); if (n.trim().replace(/\s+/g, ' ').toLowerCase() !== (c.prenom + ' ' + c.nom).toLowerCase()) non('signature'); c.engage_le ||= new Date().toISOString(); },
    retirer(k) { const c = qui(k); B.candidats = B.candidats.filter((x) => x !== c); B.messages = B.messages.filter((m) => m.candidat !== c.id); },
  }),
  admin: {
    connecte: () => true,
    ...attendre({
      entrer() {}, sortir() {},
      tout: () => ({ contenus: [...B.contenus].sort((a, b) => a.ordre - b.ordre), candidats: B.candidats, messages: B.messages, visible: B.visible, acces: B.acces, scenario: B.scenario }),
      diapos,
      async contenu(id, type, ordre, data) {
        const x = { ...data, id, type, ordre };
        if (type === 'diapo') { B.diapos = [...(await diapos()).filter((d) => d.id !== id), x].sort((a, b) => a.ordre - b.ordre); return; }
        B.contenus = [...B.contenus.filter((c) => c.id !== id), x];
      },
      async lot(l) { for (const x of l) { const { id, type, ordre, ...data } = x; await api.admin.contenu(id, type, ordre, data); } },
      async effacerContenu(id) { B.contenus = B.contenus.filter((c) => c.id !== id); if ((await diapos()).some((d) => d.id === id)) B.diapos = (await diapos()).filter((d) => d.id !== id); },
      candidat(id, p) { Object.assign(B.candidats.find((c) => c.id === id), p); },
      effacerCandidat(id) { B.candidats = B.candidats.filter((c) => c.id !== id); B.messages = B.messages.filter((m) => m.candidat !== id); },
      effacerTous() { B.candidats = []; B.messages = []; },
      publier(l) {
        if (B.candidats.some((x) => l.includes(x.id) && x.decision === 'accepte' && !x.identite)) non('identite');
        for (const c of B.candidats.filter((x) => l.includes(x.id) && x.decision)) {
          if (c.decision_mot.trim()) msg(c.id, 'admin', c.decision_mot);
          c.statut = c.decision; c.roles = c.decision === 'accepte' ? c.decision_roles : [];
          if (c.decision !== 'accepte') c.engage_le = null;
          c.decision = null; c.decision_mot = '';
        }
      },
      nouveauCode(id) { const c = B.candidats.find((x) => x.id === id); c.code = code(); return c.code; },
      ecrire(l, t) { l.forEach((id) => msg(id, 'admin', t)); },
      lu(id) { B.messages.forEach((m) => { if (m.candidat === id && m.de === 'candidat') m.lu = true; }); },
      reglages(v, a) { B.visible = v; B.acces = a; },
      scenario(texte, publie) { B.scenario = { texte, publie }; },
    }),
  },
  codeActeur: () => B.candidats.find(membre)?.code || null,
  vider() { B = vide(); for (const k of ['code', 'monCode', 'brouillon']) stock.mettre(k, null); garder(); },
  // Exemples neutres, sans rapport avec le vrai scénario
  exemples() {
    this.vider();
    const R = [['r1', 'Rôle A', 'acteur', 'principal'], ['r2', 'Rôle B', 'acteur', 'secondaire'], ['r3', 'Rôle C', 'acteur', 'figurant'], ['r4', 'Rôle D', 'acteur', 'figurant'], ['r5', 'Son', 'technique', 'secondaire'], ['r6', 'Costumes', 'technique', 'secondaire']];
    R.forEach(([id, nom, genre, poids], i) => B.contenus.push({ id, type: 'role', ordre: i, nom, genre, poids, dispo: ['attribue', 'reserve', 'disponible', 'disponible'][i] || 'disponible', places: 1, resume: 'Exemple de description courte, visible par tous les candidats.', fiche: 'Exemple de fiche détaillée, visible seulement par la personne retenue.',
      criteres: genre === 'acteur' ? { q1: [['Beaucoup'], ['Un peu', 'Beaucoup'], ['Aucun'], ['Un peu']][i], q2: [['Plus de 5 jours'], ['3 à 5 jours'], ['1 ou 2 jours'], ['1 ou 2 jours']][i] } : {} }));
    B.visible.questions = [{ id: 'q1', texte: 'Combien de texte veux-tu apprendre ? (exemple)', choix: ['Aucun', 'Un peu', 'Beaucoup'] }, { id: 'q2', texte: 'Combien de jours peux-tu tourner ? (exemple)', choix: ['1 ou 2 jours', '3 à 5 jours', 'Plus de 5 jours'] }];
    [['s1', '1', 'Exemple de scène', 'Un salon', ['r1', 'r2']], ['s2', '2', 'Autre exemple', 'Une rue', ['r1', 'r3']]].forEach(([id, num, titre, lieu, rs], i) => B.contenus.push({ id, type: 'scene', ordre: i, num, titre, lieu, moment: 'jour', roles: rs }));
    const D = datesPossibles(B.visible.fin);
    ['Camille', 'Sacha', 'Noa', 'Charlie'].forEach((prenom, i) => {
      const dispos = Object.fromEntries(D.filter((_, k) => (k * 7 + i * 3) % 5 < 3).map((d, k) => [d, k % 6 === 5 ? 'peutetre' : 'oui']));
      ajouter({ prenom, nom: 'Exemple', classe: '1re B', age: i === 3 ? '18+' : '15-17', voeux: [R[i][0], R[(i + 1) % 6][0]], motivation: 'Exemple de motivation.', dispos });
    });
    Object.assign(B.candidats[0], { identite: true, statut: 'accepte', roles: ['r1'], engage_le: new Date().toISOString() });
    msg(B.candidats[0].id, 'admin', 'Exemple de message : ta candidature est retenue pour le Rôle A.');
    [[4, 'confirme', 'Un salon', 's1'], [7, 'propose', 'Une rue', 's2']].forEach(([k, statut, lieu, s], i) => B.contenus.push({ id: 'j' + (i + 1), type: 'jour', ordre: i, date: D[k], debut: '14:00', fin: '18:00', lieu, adresse: '', statut, scenes: [s], roles: ['r5'] }));
    [['m1', 'Veste sombre', 'costume', 'role', ['r1'], 'pret'], ['m2', 'Lampe', 'decor', 'equipe', [], 'trouver']].forEach(([id, nom, cat, par, rs, etat], i) => B.contenus.push({ id, type: 'materiel', ordre: i, nom, cat, par, roles: rs, scenes: ['s1'], jours: [], etat, ou: '', cout: 0 }));
    B.scenario = { texte: 'SCÈNE 1 : EXEMPLE\n\nCeci est un texte d’exemple. Ton scénario viendra ici.\n\nSCÈNE 2 : EXEMPLE\n\nEncore un texte d’exemple.', publie: true };
    garder();
  },
};

// Première ouverture : le site est montré rempli, avec des exemples fictifs
if (!B) { stock.mettre('vu', null); api.exemples(); }
