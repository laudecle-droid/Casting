// Liaison avec Supabase. Aucune bibliothèque : de simples requêtes HTTPS.
import { CONFIG } from '../config.js';
import { stock, Erreur, ERREURS } from './outils.js';

const base = CONFIG.url.replace(/\/+$/, '');
let session = stock.lire('session');

async function appel(chemin, { methode = 'POST', corps, jeton, prefer } = {}) {
  let r;
  try {
    r = await fetch(base + chemin, {
      method: methode,
      headers: { apikey: CONFIG.cle, 'Content-Type': 'application/json', ...(jeton && { Authorization: 'Bearer ' + jeton }), ...(prefer && { Prefer: prefer }) },
      body: corps === undefined ? undefined : JSON.stringify(corps),
    });
  } catch { throw new Erreur('reseau'); }
  const t = await r.text();
  let j = null; try { j = t ? JSON.parse(t) : null; } catch { /* réponse vide */ }
  if (!r.ok) throw new Erreur(j && ERREURS[j.message] ? j.message : r.status === 401 || r.status === 403 ? 'admin' : 'inconnu');
  return j;
}
const rpc = (nom, corps, jeton) => appel('/rest/v1/rpc/' + nom, { corps, jeton });

// ---------- Administrateur ----------
function garder(j) {
  session = j && { jeton: j.access_token, relance: j.refresh_token, fin: Date.now() + (j.expires_in - 60) * 1000 };
  stock.mettre('session', session);
}
let relance = null;
async function jeton() {
  if (!session) throw new Erreur('admin');
  if (Date.now() > session.fin) {
    relance ||= appel('/auth/v1/token?grant_type=refresh_token', { corps: { refresh_token: session.relance } })
      .then(garder, (e) => { if (e.code !== 'reseau') garder(null); throw e.code === 'reseau' ? e : new Erreur('admin'); })
      .finally(() => { relance = null; });
    await relance;
  }
  return session.jeton;
}
const table = async (chemin, o = {}) => appel('/rest/v1/' + chemin, { methode: 'GET', ...o, jeton: await jeton() });
const eq = (id) => 'id=eq.' + encodeURIComponent(id);
const plat = (l) => l.map((c) => ({ ...c.data, id: c.id, type: c.type, ordre: c.ordre }));

export const api = {
  demo: false,
  accueil: (a) => rpc('accueil', { p_acces: a }),
  diapos: (a) => rpc('diapos', { p_acces: a }),
  postuler: (a, p) => rpc('postuler', { p_acces: a, p }),
  espace: (c) => rpc('espace', { p_code: c }),
  scenario: (c) => rpc('lire_scenario', { p_code: c }),
  dispos: (c, d) => rpc('maj_dispos', { p_code: c, p_dispos: d }),
  presence: (c, j, r) => rpc('repondre_jour', { p_code: c, p_jour: j, p_reponse: r }),
  ecrire: (c, t) => rpc('ecrire', { p_code: c, p_texte: t }),
  lu: (c) => rpc('tout_lu', { p_code: c }),
  engager: (c, n) => rpc('engager', { p_code: c, p_nom: n }),
  retirer: (c) => rpc('retirer', { p_code: c }),
  admin: {
    connecte: () => !!session,
    async entrer(email, mdp) {
      try { garder(await appel('/auth/v1/token?grant_type=password', { corps: { email, password: mdp } })); }
      catch (e) { throw e.code === 'reseau' ? e : new Erreur('connexion'); }
      const r = await table('reglages?select=id');
      if (!r.length) { garder(null); throw new Erreur('admin'); }
    },
    async sortir() { try { await appel('/auth/v1/logout', { jeton: await jeton() }); } catch { /* déjà déconnecté */ } garder(null); },
    async tout() {
      const [contenus, candidats, messages, reglages, scenario] = await Promise.all([
        table('contenus?type=neq.diapo&order=ordre,id'),
        table('candidats?order=cree_le&select=id,controle,prenom,nom,classe,age,voeux,motivation,dispos,presences,statut,roles,decision,decision_roles,decision_mot,engage_le,identite,autorisation,notes,lecture_le,cree_le'),
        table('messages?order=le,id'), table('reglages'), table('scenario')]);
      if (!reglages.length) throw new Erreur('admin');
      return { contenus: plat(contenus), candidats, messages, visible: reglages[0].visible, acces: reglages[0].code_acces, scenario: scenario[0] || { texte: '', publie: false } };
    },
    diapos: async () => plat(await table('contenus?type=eq.diapo&order=ordre,id')),
    contenu: (id, type, ordre, data) => table('contenus?on_conflict=id', { methode: 'POST', corps: { id, type, ordre, data }, prefer: 'resolution=merge-duplicates,return=minimal' }),
    lot: (l) => (l.length ? table('contenus?on_conflict=id', { methode: 'POST', corps: l.map(({ id, type, ordre, ...data }) => ({ id, type, ordre, data })), prefer: 'resolution=merge-duplicates,return=minimal' }) : null),
    effacerContenu: (id) => table('contenus?' + eq(id), { methode: 'DELETE' }),
    candidat: (id, p) => table('candidats?' + eq(id), { methode: 'PATCH', corps: p }),
    effacerCandidat: (id) => table('candidats?' + eq(id), { methode: 'DELETE' }),
    effacerTous: () => table('candidats?id=not.is.null', { methode: 'DELETE' }),
    publier: async (ids) => rpc('publier_decisions', { p_ids: ids }, await jeton()),
    nouveauCode: async (id) => rpc('changer_code', { p_id: id }, await jeton()),
    ecrire: (ids, texte) => table('messages', { methode: 'POST', corps: ids.map((c) => ({ candidat: c, de: 'admin', texte })) }),
    lu: (id) => table('messages?de=eq.candidat&lu=is.false&candidat=eq.' + encodeURIComponent(id), { methode: 'PATCH', corps: { lu: true } }),
    reglages: (visible, code_acces) => table('reglages?id=eq.1', { methode: 'PATCH', corps: { visible, code_acces } }),
    scenario: (texte, publie) => table('scenario?id=eq.1', { methode: 'PATCH', corps: { texte, publie } }),
  },
};
