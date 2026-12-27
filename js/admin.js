// Espace administrateur : candidatures, rôles, scènes, planning, technique…
import * as o from './outils.js';
import { actions, envois, changements, lire, avis, ouvrir, fermer, confirmer, copier, grille, calendrierMois, legende, ligneReglage } from './ui.js';
import { analyser } from './scenario.js';
import { S, api, dessiner, recharger, lienPartage, dessinQR, listeMat, fil, papier, imprimer } from './app.js';

const { $, esc, para, CATS, ETATS } = o;
const A = { vue: 'afaire', mois: null, analyse: null, reglage: null, role: null, d: null, filtre: 'toutes', cherche: '', conv: null, diapos: null, choix: [], jourMat: '' };
let minuterie = null;

const de = (t) => A.d.contenus.filter((c) => c.type === t);
const un = (id) => A.d.contenus.find((c) => c.id === id);
const nomRole = (id) => un(id)?.nom || 'Rôle retiré';
const cand = (id) => A.d.candidats.find((c) => c.id === id);
const nom = (c) => c.prenom + ' ' + c.nom;
const reg = () => o.reglagesDe(A.d.visible);
const jours = () => de('jour').sort((a, b) => (a.date + (a.debut || '') < b.date + (b.debut || '') ? -1 : 1));
// Qui tient ce rôle ? Les réponses préparées comptent aussi, pour planifier avant l'annonce.
const tenants = (r) => A.d.candidats.filter((c) => (c.decision ? c.decision === 'accepte' && c.decision_roles.includes(r) : c.statut === 'accepte' && c.roles.includes(r)));
const attendus = (ids) => [...new Set(ids.flatMap(tenants))];
const nouvelId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2));

export async function ouvrirAdmin() {
  S.admin = true;
  if (!api.admin.connecte()) { A.d = null; dessiner(); return; }
  await rafraichir();
  clearInterval(minuterie); minuterie = setInterval(veiller, 30000);
}
export function fermerAdmin() { S.admin = false; clearInterval(minuterie); }
async function rafraichir() {
  try {
    A.d = await api.admin.tout();
    // Première connexion : on enregistre les règles de départ dans la base
    if (!A.d.visible.regles) { A.d.visible = { ...o.DEFAUTS, ...A.d.visible }; await api.admin.reglages(A.d.visible, A.d.acces); }
  } catch (e) { if (e.code === 'admin') { A.d = null; dessiner(); } throw e; }
  dessiner();
}
async function veiller() {
  if (document.hidden || !S.admin || !A.d) return;
  try { const d = await api.admin.tout(); if (JSON.stringify(d) === JSON.stringify(A.d)) return; A.d = d; } catch { return; }
  if (!document.activeElement?.matches?.('input,textarea,select') && !$('#boite').open && !['scenario', 'reglages'].includes(A.vue)) dessiner();
}
const apres = async (t) => { await rafraichir(); if (t) avis(t); };

// Le menu suit les étapes du projet : quatre rubriques, puis leurs pages
const MENU = {
  afaire: ['À faire', { afaire: 'À faire' }],
  equipe: ['Équipe', { candidatures: 'Candidatures', roles: 'Rôles et postes', messages: 'Messages' }],
  film: ['Tournage', { scenario: 'Scénario', scenes: 'Scènes', planning: 'Calendrier', technique: 'Costumes et matériel' }],
  site: ['Site', { diapos: 'Présentation', reglages: 'Réglages', loi: 'Juridique' }],
};
actions.vueAdmin = (el) => { A.vue = el.dataset.v; A.conv = null; A.analyse = null; fermer(); dessiner(); scrollTo(0, 0); };

export function dessinerAdmin() {
  const p = $('#page');
  if (!A.d) { p.innerHTML = `<section class="bande"><form data-f="connexion" class="pile" style="max-width:420px"><h1>Espace réalisateur</h1><p>Accès réservé.</p><label>E-mail<input id="email" name="email" type="email" autocomplete="username" required></label><label>Mot de passe<input id="mdp" name="mdp" type="password" autocomplete="current-password" required></label><div class="rang"><button class="bouton fort">Me connecter</button><button type="button" class="bouton" data-a="aller" data-v="accueil">Retour au site</button></div></form></section>`; return; }
  const n = { candidatures: A.d.candidats.filter((c) => c.statut === 'attente' && !c.decision).length, messages: A.d.messages.filter((m) => m.de === 'candidat' && !m.lu).length };
  const g = Object.keys(MENU).find((k) => A.vue in MENU[k][1]), pas = (l) => l.reduce((t, k) => t + (n[k] || 0), 0), badge = (x) => (x ? `<span class="pastille">${x}</span>` : ''), sous = Object.entries(MENU[g][1]);
  p.innerHTML = `<nav class="sous" aria-label="Espace réalisateur">${Object.entries(MENU).map(([k, [t, v]]) => `<button data-a="vueAdmin" data-g="${k}" data-v="${Object.keys(v)[0]}" ${k === g ? 'aria-current="true"' : ''}>${t}${badge(pas(Object.keys(v)))}</button>`).join('')}</nav>${sous.length > 1 ? `<nav class="sous fin" aria-label="${MENU[g][0]}">${sous.map(([k, t]) => `<button data-a="vueAdmin" data-v="${k}" ${A.vue === k ? 'aria-current="page"' : ''}>${t}${badge(n[k])}</button>`).join('')}</nav>` : ''}<section class="bande pile">${vues[A.vue]()}</section>`;
  if (A.vue === 'diapos' && !A.diapos) api.admin.diapos().then((d) => { A.diapos = d; if (S.admin && A.vue === 'diapos') dessiner(); }, (e) => avis(o.message(e)));
}
envois.connexion = async (f) => { const l = lire(f); await api.admin.entrer(l.email, l.mdp); await ouvrirAdmin(); };
actions.sortirAdmin = async () => { await api.admin.sortir(); A.d = null; fermerAdmin(); await recharger(); };

const vide = (t, d, b = '') => `<div class="vide"><h2>${t}</h2><p>${d}</p>${b}</div>`;
const tete = (t, b = '') => `<div class="rang entre"><h1>${t}</h1><div class="rang">${b}</div></div>`;
const plus = (t, x) => `<button class="bouton fort" data-a="editer" data-type="${t}">${x}</button>`;

const vues = {
  afaire() {
    const C = A.d.candidats, acc = C.filter((c) => c.statut === 'accepte'), roles = de('role'), sc = de('scene'), J = jours().filter((j) => j.date >= o.aujourdhui()), r = reg(), k = (l, un_, des) => `${l} ${l > 1 ? des : un_}`;
    const etude = C.filter((c) => c.statut === 'attente' && !c.decision).length, pretes = C.filter((c) => c.decision).length, nl = A.d.messages.filter((m) => m.de === 'candidat' && !m.lu).length;
    const sansSigne = acc.filter((c) => !c.engage_le).length, sansAuto = acc.filter((c) => !c.autorisation).length, libres = roles.filter((x) => !tenants(x.id).length).length, caches = roles.filter((x) => x.dispo === 'cache').length;
    const sansDate = sc.filter((s) => s.etat !== 'faite' && !jours().some((j) => (j.scenes || []).includes(s.id))).length;
    const prochain = J[0], aTrouver = prochain ? o.materielDuJour(prochain, sc, de('materiel')).filter((m) => m.etat !== 'pret').length : 0;
    const muets = prochain ? attendus([...o.rolesDuJour(prochain, sc)]).filter((c) => !c.presences[prochain.id]).length : 0;
    const T = [
      [!A.d.scenario.texte.trim(), 'Coller le scénario', 'Le site en tire la liste des scènes, des lieux et des rôles.', 'scenario'],
      [A.d.scenario.texte.trim() && !sc.length, 'Analyser le scénario', 'Le texte est enregistré, mais les scènes et les rôles ne sont pas encore créés.', 'scenario'],
      [caches, `Publier ${k(caches, 'rôle masqué', 'rôles masqués')}`, 'Les candidats ne les voient pas encore.', 'roles'],
      [roles.length && !r.ouvert, 'Ouvrir les candidatures', 'Personne ne peut postuler pour le moment.', 'reglages'],
      [etude, `Étudier ${k(etude, 'candidature', 'candidatures')}`, 'À compléter après l’audition.', 'candidatures'],
      [pretes, `Envoyer ${k(pretes, 'réponse prête', 'réponses prêtes')}`, 'Les candidats ne les voient pas encore.', 'candidatures'],
      [nl, `Lire ${k(nl, 'message', 'messages')}`, 'Reçus des candidats ou de l’équipe.', 'messages'],
      [sansSigne, `Relancer ${k(sansSigne, 'engagement non signé', 'engagements non signés')}`, 'Le scénario reste fermé pour ces personnes.', 'messages'],
      [sansAuto, `Récupérer ${k(sansAuto, 'autorisation à l’image', 'autorisations à l’image')}`, 'Nécessaire avant le premier jour de tournage.', 'loi'],
      [libres && !etude, `Distribuer ${k(libres, 'rôle ou poste', 'rôles ou postes')}`, 'Personne n’est encore retenu.', 'roles'],
      [sansDate, `Fixer une date pour ${k(sansDate, 'scène', 'scènes')}`, 'Le site propose des dates selon les disponibilités.', 'planning'],
      [muets, `Confirmer ${k(muets, 'présence', 'présences')} pour le ${prochain && o.dJM(prochain.date)}`, 'Un rappel peut être envoyé depuis la feuille du jour.', 'planning'],
      [aTrouver, `Préparer ${k(aTrouver, 'élément', 'éléments')} pour le ${prochain && o.dJM(prochain.date)}`, 'Costumes, accessoires, décors ou matériel.', 'technique'],
    ].filter((x) => x[0]);
    return tete('À faire') + `<p>${prochain ? `Prochain tournage : <b>${o.dLong(prochain.date).toLowerCase()}</b>${prochain.lieu ? ', ' + esc(prochain.lieu) : ''}.` : 'Aucun jour de tournage n’est fixé.'}</p>
<ul class="chiffres">${[[C.length, 'Candidatures'], [acc.length, 'Personnes retenues'], [roles.length, 'Rôles et postes'], [`${sc.filter((s) => s.etat === 'faite').length} / ${sc.length}`, 'Scènes tournées']].map(([a, b]) => `<li><b>${a}</b><span>${b}</span></li>`).join('')}</ul>
${T.length ? `<ul class="reglages">${T.map(([, t, d, v]) => ligneReglage(t, d, `<button class="bouton petit" data-a="vueAdmin" data-v="${v}">Ouvrir</button>`)).join('')}</ul>` : '<p>Tout est à jour.</p>'}`;
  },
  candidatures() {
    const C = A.d.candidats, F = { toutes: ['Toutes', () => true], etudier: ['À étudier', (c) => c.statut === 'attente' && !c.decision], pretes: ['Réponses prêtes', (c) => c.decision], accepte: ['Acceptés', (c) => c.statut === 'accepte'], refuse: ['Non retenus', (c) => c.statut === 'refuse'] };
    const q = A.cherche.toLowerCase(), l = C.filter(F[A.filtre][1]).filter((c) => (nom(c) + ' ' + c.classe + ' ' + c.voeux.map(nomRole).join(' ')).toLowerCase().includes(q)), pr = C.filter((c) => c.decision);
    return tete('Candidatures') + (reg().ouvert ? '' : '<p class="encart vif">Les candidatures sont fermées. Elles s’ouvrent dans les réglages.</p>')
      + (pr.length ? `<div class="encart vif rang entre"><span><b>${pr.length} réponse${pr.length > 1 ? 's' : ''} prête${pr.length > 1 ? 's' : ''}.</b> Personne ne la voit tant que tu ne l’envoies pas.</span><button class="bouton fort" data-a="publier">Envoyer ${pr.length > 1 ? 'toutes les réponses' : 'la réponse'}</button></div>` : '')
      + (C.length ? `<div class="puces">${Object.entries(F).map(([k, [t, f]]) => `<button data-a="filtre" data-v="${k}" aria-pressed="${A.filtre === k}">${t} ${C.filter(f).length}</button>`).join('')}</div><label>Chercher<input id="cherche" type="search" placeholder="Nom, classe ou rôle" value="${esc(A.cherche)}" data-c="cherche"></label><ul class="liste" id="lesCandidats">${ligneCandidats(l)}</ul>`
        : vide('Aucune candidature', 'Le lien et le QR code se trouvent dans les réglages.', '<button class="bouton" data-a="vueAdmin" data-v="reglages">Partager le site</button>'));
  },
  roles() {
    const l = de('role'), caches = l.filter((r) => r.dispo === 'cache').length;
    return tete('Rôles et postes', `<button class="bouton" data-a="questions">Questions de tri</button>${plus('role', 'Ajouter')}`) + (l.length ? `<p>Les candidats voient l’état de chaque rôle, jamais le nom de la personne retenue.</p>${caches ? `<div class="encart vif rang entre"><span><b>${caches} rôle${caches > 1 ? 's' : ''} masqué${caches > 1 ? 's' : ''}.</b> Relis les descriptions avant de publier.</span><button class="bouton fort" data-a="publierRoles">Tout publier</button></div>` : ''}
${Object.entries(o.GENRES).map(([g, t]) => { const x = l.filter((r) => (r.genre || 'acteur') === g); return x.length ? `<h2>${g === 'technique' ? 'Équipe technique' : 'Rôles à l’écran'}</h2><ul class="liste deplier">${x.map((r) => ligneRole(r)).join('')}</ul>` : ''; }).join('')}` : vide('Aucun rôle', 'Ils sont créés automatiquement à partir du scénario. Tu peux aussi les ajouter un par un.', '<button class="bouton" data-a="vueAdmin" data-v="scenario">Aller au scénario</button>'));
  },
  scenes() {
    const S_ = de('scene'), f = S_.filter((s) => s.etat === 'faite').length;
    return tete('Scènes', plus('scene', 'Ajouter une scène')) + (S_.length ? `<p>${f} scène${f > 1 ? 's' : ''} tournée${f > 1 ? 's' : ''} sur ${S_.length}</p><div class="jauge"><i style="width:${(f / S_.length) * 100}%"></i></div><ul class="liste">${S_.map((s) => { const m = dates(s.roles || []).slice(0, 3), prevu = jours().filter((j) => (j.scenes || []).includes(s.id));
      return `<li><div class="rang entre"><div class="corps"><h3>${esc(o.nomScene(s))}</h3><p class="doux">${esc(o.ouScene(s))}</p><p>${(s.roles || []).map((r) => `<span class="etiq">${esc(nomRole(r))}</span>`).join(' ')}</p>${s.note ? `<p><small>Raccord : ${para(s.note)}</small></p>` : ''}
<p><small>${prevu.length ? 'Prévue le ' + prevu.map((j) => o.dCourt(j.date)).join(', ') : m.length ? 'Meilleures dates : ' + m.map((x) => `${o.dCourt(x.d)} (${x.oui}/${x.sur})`).join(', ') : 'Pas de date prévue'}</small></p></div><div><label><small>État</small><select data-c="etatScene" data-quand="change" data-id="${esc(s.id)}">${options(o.TOURNAGE, s.etat || 'faire')}</select></label>${boutons(s, 1)}</div></div></li>`; }).join('')}</ul>` : vide('Aucune scène', 'Elles sont créées automatiquement à partir du scénario : numéro, lieu et rôles présents.', '<button class="bouton" data-a="vueAdmin" data-v="scenario">Aller au scénario</button>'));
  },
  planning() {
    const l = jours(), sc = de('scene').filter((s) => s.etat !== 'faite');
    A.choix = A.choix.filter((x) => sc.some((s) => s.id === x));
    const rs = [...new Set(A.choix.flatMap((x) => un(x).roles || []))], D = A.choix.length ? dates(rs).slice(0, 8) : [];
    const M = Object.fromEntries(l.map((j) => [j.date, { type: j.statut === 'confirme' ? 'tournage' : 'propose', texte: [j.debut, j.lieu].filter(Boolean).join(' ') || 'Tournage', action: 'editer', id: j.id }]));
    A.mois ||= (l.find((j) => j.date >= o.aujourdhui())?.date || o.aujourdhui()).slice(0, 7);
    return tete('Calendrier', plus('jour', 'Ajouter un jour')) + `<p>Clique sur une date vide pour ajouter un jour de tournage, ou sur un jour existant pour le modifier.</p>${calendrierMois(A.mois, M, { vide: 'jourNeuf' })}${legende([['tournage', 'Confirmé'], ['propose', 'Proposé']])}
<div class="encart rang entre"><div class="corps"><h2>Proposer un planning</h2><p>Regroupe les scènes sans date par lieu, puis cherche les jours où le plus de monde est disponible.</p></div><button class="bouton fort" data-a="proposer" ${sc.length ? '' : 'disabled'}>Proposer</button></div>
<details class="encart" ${A.choix.length ? 'open' : ''}><summary>Chercher une date pour des scènes précises</summary>${sc.length ? `<p>Coche les scènes à tourner le même jour. Les dates où le plus de monde est libre sortent en premier.</p><div class="puces">${sc.map((s) => `<button data-a="choixScene" data-id="${esc(s.id)}" aria-pressed="${A.choix.includes(s.id)}">${esc([s.num, s.titre || s.lieu].filter(Boolean).join(' '))}</button>`).join('')}</div>
${A.choix.length ? (sansTenant(rs).length ? `<p>Rôles pas encore distribués : ${sansTenant(rs).map((r) => esc(nomRole(r))).join(', ')}</p>` : '') + (attendus(rs).length ? `<ul class="liste">${D.map((x) => `<li class="rang entre"><span class="corps"><b>${o.dLong(x.d)}</b><br><small>${x.oui === x.sur ? 'Tout le monde est libre' : [x.pe.length ? 'Peut-être : ' + x.pe.map((c) => esc(c.prenom)).join(', ') : '', x.non.length ? 'Absent : ' + x.non.map((c) => esc(c.prenom)).join(', ') : ''].filter(Boolean).join('. ')}</small></span><span class="etiq ${x.oui === x.sur ? 'ok' : ''}">${x.oui} sur ${x.sur}</span><button class="bouton petit" data-a="creerJour" data-d="${x.d}">Choisir</button></li>`).join('')}</ul>` : '<p>Distribue d’abord ces rôles : les dates se calculent avec les disponibilités de chacun.</p>') : ''}` : '<p>Disponible dès que les scènes seront créées.</p>'}</details>`
      + (l.length ? `<ul class="liste">${l.map((j) => { const p = attendus([...o.rolesDuJour(j, de('scene'))]), ok = p.filter((c) => c.presences[j.id] === 'oui'), non = p.filter((c) => c.presences[j.id] === 'non'), mat = o.materielDuJour(j, de('scene'), de('materiel'));
        return `<li><div class="rang entre"><div class="corps"><h3>${o.dLong(j.date)}</h3><p>${esc([[j.debut, j.fin].filter(Boolean).join(' à '), j.lieu].filter(Boolean).join(', '))}</p><p><span class="etiq ${j.statut === 'confirme' ? 'ok' : ''}">${j.statut === 'confirme' ? 'Confirmé' : 'Proposé'}</span> <span class="etiq ${p.length && ok.length === p.length ? 'ok' : ''}">${ok.length} présent${ok.length > 1 ? 's' : ''} sur ${p.length}</span> ${mat.length ? `<span class="etiq">${mat.filter((x) => x.etat === 'pret').length} élément(s) prêt(s) sur ${mat.length}</span>` : ''}</p>${non.length ? `<p class="etiq non">Absent : ${non.map((c) => esc(nom(c))).join(', ')}</p>` : ''}</div><div class="rang"><button class="bouton petit fort" data-a="feuille" data-id="${esc(j.id)}">Feuille du jour</button>${boutons(j)}</div></div></li>`; }).join('')}</ul>` : '');
  },
  technique() {
    const M = de('materiel'), J = jours().filter((j) => j.date >= o.aujourdhui()), j = J.find((x) => x.id === A.jourMat), l = j ? o.materielDuJour(j, de('scene'), M) : M, c = l.reduce((s, m) => s + (+m.cout || 0), 0), pr = l.filter((m) => m.etat === 'pret').length;
    return tete('Costumes et matériel', plus('materiel', 'Ajouter un élément')) + (M.length ? `${J.length ? `<label>Afficher<select id="jourMat" data-c="jourMat" data-quand="change"><option value="">Tout le film</option>${J.map((x) => `<option value="${esc(x.id)}" ${x.id === A.jourMat ? 'selected' : ''}>${o.dLong(x.date)}</option>`).join('')}</select></label>` : ''}<p>${pr} sur ${l.length} prêt${pr > 1 ? 's' : ''}${c ? `, budget prévu : ${c.toLocaleString('fr-FR')} €` : ''}</p><div class="jauge"><i style="width:${l.length ? (pr / l.length) * 100 : 0}%"></i></div>
${Object.entries(CATS).map(([k, t]) => { const x = l.filter((m) => (m.cat || 'accessoire') === k); return x.length ? `<h2>${t}</h2><ul class="liste">${x.map((m) => { const prem = premierJour(m); return `<li><div class="rang entre"><div class="corps"><b>${esc(m.nom)}</b><br><small>${esc([m.par === 'role' ? 'Apporté par : ' + ((m.roles || []).map(nomRole).join(', ') || 'à préciser') : 'À fournir par l’équipe', m.ou && 'Où : ' + m.ou, +m.cout ? m.cout + ' €' : '', (m.scenes || []).length && 'Scènes ' + m.scenes.map((s) => un(s)?.num).filter(Boolean).join(', '), prem && 'pour le ' + o.dCourt(prem.date)].filter(Boolean).join(' · '))}</small>${m.note ? `<p><small>${para(m.note)}</small></p>` : ''}</div><div><select aria-label="État de ${esc(m.nom)}" data-c="etatMat" data-quand="change" data-id="${esc(m.id)}">${options(ETATS, m.etat || 'trouver')}</select>${boutons(m)}</div></div></li>`; }).join('')}</ul>` : ''; }).join('')}` : vide('Rien à préparer pour l’instant', 'Costumes, accessoires, décors et matériel : où se les procurer, qui les apporte et pour quel jour.'));
  },
  messages() {
    const C = A.d.candidats, der = (c) => A.d.messages.filter((m) => m.candidat === c.id).at(-1), nl = (c) => A.d.messages.filter((m) => m.candidat === c.id && m.de === 'candidat' && !m.lu).length;
    if (A.conv && cand(A.conv)) { const c = cand(A.conv); if (nl(c)) api.admin.lu(c.id).then(() => A.d.messages.forEach((m) => { if (m.candidat === c.id && m.de === 'candidat') m.lu = true; }), () => {});
      return `<button class="lien" data-a="conv">Toutes les conversations</button><h1>${esc(nom(c))}</h1>${fil(A.d.messages.filter((m) => m.candidat === c.id), 'admin')}<form data-f="repondre" class="pile"><label>Ton message<textarea id="reponse" name="texte" maxlength="2000" required></textarea></label><button class="bouton fort">Envoyer</button></form>`; }
    return tete('Messages', C.length ? '<button class="bouton fort" data-a="groupe">Écrire à un groupe</button>' : '') + (C.length ? `<ul class="liste">${[...C].sort((a, b) => ((der(b)?.le || '') > (der(a)?.le || '') ? 1 : -1)).map((c) => `<li><button class="lien" data-a="conv" data-id="${esc(c.id)}"><b>${esc(nom(c))}</b></button> ${nl(c) ? `<span class="pastille">${nl(c)}</span>` : ''}<br><small>${esc((der(c)?.texte || 'Aucun message').slice(0, 90))}</small></li>`).join('')}</ul>` : vide('Aucune conversation', 'Tu pourras écrire à une personne ou à toute l’équipe.'));
  },
  scenario() {
    if (A.analyse) return vueAnalyse();
    const s = A.d.scenario, lus = A.d.candidats.filter((c) => c.statut === 'accepte');
    return tete('Scénario') + `<form data-f="scenario" class="pile"><label>Texte complet, collé depuis Word<textarea id="texteAdmin" name="texte" style="min-height:42vh">${esc(s.texte)}</textarea></label><label class="coche"><input type="checkbox" id="publie" name="publie" ${s.publie ? 'checked' : ''}><span>Autoriser la lecture aux personnes retenues, une fois leur engagement signé</span></label><div class="rang"><button class="bouton fort">Enregistrer</button><button type="button" class="bouton" data-a="analyser">Préparer les scènes et les rôles</button></div></form>
<p class="doux">La préparation relève les titres « Scène 1 : INT.LIEU – JOUR » et les noms en capitales au-dessus des répliques. Elle ne modifie jamais ton texte, et tu vérifies tout avant l’enregistrement.</p>${lus.length ? `<h2>Consultations</h2><ul class="liste">${lus.map((c) => `<li>${esc(nom(c))} : ${c.lecture_le ? 'ouvert le ' + o.quand(c.lecture_le) : c.engage_le ? 'pas encore ouvert' : 'engagement non signé'}</li>`).join('')}</ul>` : ''}`;
  },
  diapos() {
    const l = A.diapos;
    return tete('Présentation', '<button class="bouton fort" data-a="page">Ajouter une page</button>') + `<p>Ces pages s’affichent à l’arrivée sur le site. La page de titre se modifie dans les réglages. La dernière page, « Comment participer », est automatique.</p>${!l ? '<p>Chargement…</p>' : l.length ? `<ul class="vignettes">${l.map((d, i) => `<li class="${d.masquee ? 'cachee' : ''}">${d.src ? `<img src="${esc(d.src)}" alt="${esc(d.alt || '')}" loading="lazy">` : `<div class="page ${d.image ? 'illustree' : ''}">${d.image ? `<img src="${esc(d.image)}" alt="">` : ''}<div><b>${esc(d.nom)}</b><small>${esc(d.texte || 'À écrire')}</small></div></div>`}<div class="rang entre"><small>${i + 1}${d.masquee ? ', masquée' : ''}</small><span class="rang">${d.src ? '' : `<button class="lien" data-a="page" data-id="${esc(d.id)}">Modifier</button>`}<button class="lien" data-a="diapoMasquer" data-id="${esc(d.id)}">${d.masquee ? 'Montrer' : 'Masquer'}</button>${i ? `<button class="lien" data-a="diapoAvant" data-i="${i}">Monter</button>` : ''}<button class="lien" data-a="diapoEffacer" data-id="${esc(d.id)}">Effacer</button></span></div></li>`).join('')}</ul>` : vide('Aucune page', 'Le site affiche seulement le titre et le déroulement.')}
<details><summary>Ajouter des diapositives PowerPoint</summary><p>Dans PowerPoint : Fichier, Exporter, format JPEG, puis choisis les images ici.</p><label>Images<input id="fichiers" type="file" accept="image/*" multiple data-c="diapos" data-quand="change"></label></details>`;
  },
  loi() {
    const C = A.d.candidats.filter((c) => c.statut === 'accepte'), m = C.filter((c) => !c.autorisation), L = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
    return tete('Juridique', C.length ? '<button class="bouton fort" data-a="toutesAuto">Imprimer les autorisations</button>' : '') + `<p>Toi seul vois cette page. Elle ne remplace pas l’avis d’un juriste : fais relire les documents par l’établissement.</p>
<h2>Autorisations à l’image</h2><p>${C.length ? (m.length ? `Il en manque ${m.length} sur ${C.length} : ${m.map((c) => esc(nom(c))).join(', ')}.` : 'Elles sont toutes reçues.') : 'La liste apparaîtra quand des personnes seront acceptées.'}</p><p>Avant 18 ans, fais signer les deux parents et l’élève. Avoir 15 ans permet de s’inscrire sur le site, pas de donner seul son image. Garde les originaux sur papier et coche « reçue » dans la fiche de la personne. ${L('https://www.vie-publique.fr/loi/288483-loi-droit-limage-des-enfants-sur-internet', 'Loi du 19 février 2024')}</p>
<div class="grille2"><div><h2>Engagement</h2><p>Personne ne peut être obligé de tourner : le projet est bénévole et un mineur ne s’engage pas seul par contrat. La signature sur le site est morale, mais elle est datée et conservée. Tourne tôt les scènes des rôles principaux.</p></div>
<div><h2>Données des élèves</h2><p>À partir de 15 ans, un élève peut s’inscrire seul si le service est clair et limité au nécessaire. Avant, il faut l’accord d’un parent : le site bloque et renvoie vers toi. Si quelqu’un ou ses parents demandent un effacement, fais-le. ${L('https://www.cnil.fr/fr/recommandation-1-encadrer-la-capacite-dagir-des-mineurs-en-ligne', 'CNIL')}</p></div>
<div><h2>Droit d’auteur</h2><p>Ton scénario est protégé dès son écriture. Pour prouver la date, l’e-Soleau coûte 15 € pour 5 ans. Les musiques et les photos du film doivent être libres ou autorisées. ${L('https://www.inpi.fr/realiser-demarches/propriete-intellectuelle/deposer-une-e-soleau-ou-un-entiercement', 'INPI')}</p></div>
<div><h2>Lieux de tournage</h2><p>Dans la rue, demande à la mairie ce qu’il faut déposer et dans quel délai. Dans un lieu privé ou au lycée, demande un accord écrit. Vérifie que l’assurance de l’établissement couvre les tournages hors des cours.</p></div>
<div><h2>Uniformes et fausses armes</h2><p>Pas dans la rue sans accord : une tenue qui ressemble à celle de la police peut tromper les passants et être punie. Préfère un lieu fermé.</p></div>
<div><h2>Personnes réelles</h2><p>« Inspiré de faits réels » n’est pas un label : c’est une phrase que tu choisis, à mettre au début ou au générique. Elle n’autorise pas à attribuer des faits inventés à une personne réelle. Des noms de fiction pour tous les personnages évitent ce risque.</p></div></div>`;
  },
  reglages() {
    const r = reg(), c = (n, t, x = '', d = '') => `<label>${t}<input id="r-${n}" name="${n}" value="${esc(r[n])}" ${x}>${d ? `<small>${d}</small>` : ''}</label>`, bt = (a, t, x = '') => `<button type="button" class="bouton petit" data-a="${a}">${t}</button>`;
    const S_ = (k, t, resume, corps, form = 1) => `<li><details name="reglages" data-reglage="${k}" ${A.reglage === k ? 'open' : ''}><summary><span class="corps"><b>${t}</b><small>${resume}</small></span></summary>${form ? `<form data-f="reglages" class="pile">${corps}<button class="bouton fort">Enregistrer</button></form>` : `<div class="pile">${corps}</div>`}</details></li>`;
    return tete('Réglages', '<button class="bouton petit" data-a="sortirAdmin">Me déconnecter</button>') + `<ul class="liste deplier etroit">
${S_('candidatures', 'Candidatures', `${r.ouvert ? 'Ouvertes' : 'Fermées'}, ${r.minDispos} dates demandées, ${r.maxVoeux} choix au maximum`, `<label class="coche"><input type="checkbox" id="r-ouvert" name="ouvert" ${r.ouvert ? 'checked' : ''}><span>Accepter les nouvelles candidatures</span></label><div class="duo">${c('minDispos', 'Nombre minimum de dates disponibles', 'type="number" min="0" max="60"')}${c('maxVoeux', 'Nombre maximum de choix', 'type="number" min="1" max="10"')}</div>`)}
${S_('dates', 'Dates du projet', `Tournage jusqu’au ${o.dJM(r.fin)}, effacement des données le ${o.dJM(r.effacement)} ${r.effacement.slice(0, 4)}`, `<div class="duo">${c('fin', 'Dernier jour de tournage possible', 'type="date" required', 'Les disponibilités sont demandées jusqu’à cette date.')}${c('effacement', 'Effacement des données', 'type="date" required', 'Date annoncée aux candidats. L’effacement se fait à la main, plus bas.')}</div>`)}
${S_('textes', 'Titre et textes d’accueil', esc(r.titre), `${c('titre', 'Titre du projet', 'required')}${c('mention', 'Mention sous le titre')}<label>Présentation en une phrase<textarea id="r-accroche" name="accroche">${esc(r.accroche)}</textarea></label>`)}
${S_('regles', 'Règles de l’équipe', `${r.regles.length} règles, à accepter pour postuler`, `<label>Une règle par ligne<textarea id="r-regles" name="regles" style="min-height:300px">${esc(r.regles.join('\n'))}</textarea></label>`)}
${S_('mentions', 'Mentions officielles', r.auteur ? '© ' + esc(r.auteur) : 'Nom de l’auteur à compléter', `<p>Ces noms figurent seulement sur le scénario et sur les autorisations à l’image. Le reste du site dit « le réalisateur ».</p>${c('auteur', 'Auteur du scénario')}${c('etablissement', 'Établissement')}`)}
${S_('partage', 'Partager le site', 'QR code et lien d’invitation', `${api.demo ? '<p>Le QR code et le lien seront actifs quand le site sera en ligne.</p>' : ''}${dessinQR(lienPartage(A.d.acces))}${bt('lienAdmin', 'Copier le lien')}<label>Code d’invitation, contenu dans le lien<input id="r-acces" name="acces" value="${esc(A.d.acces)}" pattern="[A-Za-z0-9\\-]{5,40}" title="5 caractères ou plus : lettres sans accent, chiffres, tirets" required><small>Si tu le changes, l’ancien lien et l’ancien QR code ne fonctionnent plus.</small></label>`)}
${S_('donnees', 'Import et sauvegarde', 'Remplir le site avec un fichier, ou en garder une copie', `<ul class="reglages">${ligneReglage('Importer un fichier', 'Pages, rôles, scènes, jours et matériel. Rien n’est effacé.', bt('importer', 'Importer'))}${ligneReglage('Sauvegarder', 'Copie complète, à conserver en lieu sûr : elle contient des noms.', bt('exporter', 'Exporter'))}</ul>`, 0)}
${S_('fin', 'Fin du projet', 'Effacer les données personnelles', '<p>Efface les candidatures, les disponibilités et les messages de tout le monde. Les rôles, les scènes et le calendrier sont conservés.</p><button type="button" class="bouton danger" data-a="effacerTout">Effacer toutes les personnes</button>', 0)}</ul>`;
  },
};
document.addEventListener('toggle', (e) => { const { reglage, roleAdmin } = e.target.dataset || {}; if (reglage) { if (e.target.open) A.reglage = reglage; else if (A.reglage === reglage) A.reglage = null; } if (roleAdmin) { if (e.target.open) A.role = roleAdmin; else if (A.role === roleAdmin) A.role = null; } }, true);
export const changerMois = (n) => { A.mois = o.moisVoisin(A.mois, n); dessiner(); };
actions.jourNeuf = (el) => editer('jour', { date: el.dataset.d });

function ligneRole(r) {
  const t = tenants(r.id), v = A.d.candidats.filter((c) => c.voeux.includes(r.id)), d = r.dispo || 'disponible', sc = de('scene').filter((s) => (s.roles || []).includes(r.id));
  return `<li><details data-role-admin="${esc(r.id)}" ${A.role === r.id ? 'open' : ''}><summary><span class="corps"><b>${esc(r.nom)}</b><small>${r.genre === 'technique' ? '' : (o.POIDS[r.poids] || '') + ' · '}${t.length ? t.map((c) => esc(nom(c))).join(', ') : 'Personne retenue : aucune'}</small></span><span class="etiq ${{ disponible: 'ok', attribue: 'non' }[d] || ''}">${o.DISPO[d]}</span></summary><div class="pile"><label>État affiché aux candidats<select data-c="etatRole" data-quand="change" data-id="${esc(r.id)}">${options(o.DISPO, d)}</select></label>
<p>${para(r.resume) || '<span class="doux">Description publique à écrire.</span>'}</p><p class="doux">${v.length ? `Candidatures : ${v.map((c) => `${esc(nom(c))} (choix ${c.voeux.indexOf(r.id) + 1})`).join(', ')}` : 'Aucune candidature.'}</p>${sc.length ? `<p class="doux">Scènes : ${sc.map((s) => esc(s.num)).join(', ')}</p>` : ''}${boutons(r, 1)}</div></details></li>`;
}
actions.publierRoles = () => confirmer('Publier les rôles masqués ?', 'Les candidats verront leur nom et leur description publique. Les fiches complètes restent réservées aux personnes retenues.', 'Publier', async () => { await api.admin.lot(de('role').filter((x) => x.dispo === 'cache').map((r) => ({ ...r, dispo: 'disponible' }))); await apres('Rôles publiés.'); });

// ---------- Questions qui mettent en avant certains rôles ----------
actions.questions = () => { const q = reg().questions || []; ouvrir('Questions de tri', `<p>Elles aident les candidats à trouver un rôle. La question sur la place à l’écran (principal, secondaire, figurant) est toujours présente. Les réponses qui correspondent à un rôle se cochent ensuite dans sa fiche.</p>${q.length ? `<ul class="reglages">${q.map((x) => ligneReglage(esc(x.texte), x.choix.map(esc).join(', '), `<button class="bouton petit" data-a="question" data-id="${esc(x.id)}">Modifier</button>`)).join('')}</ul>` : ''}<button class="bouton fort" data-a="question">Ajouter une question</button>`); };
actions.question = (el) => { const x = (reg().questions || []).find((q) => q.id === el.dataset.id) || {}; ouvrir(x.id ? 'Modifier la question' : 'Ajouter une question', `<form data-f="question" data-id="${esc(x.id || '')}" class="pile"><label>Question<input id="q-texte" name="texte" maxlength="140" value="${esc(x.texte)}" required></label><label>Réponses possibles, une par ligne<textarea id="q-choix" name="choix" required>${esc((x.choix || []).join('\n'))}</textarea></label><div class="rang"><button class="bouton fort">Enregistrer</button>${x.id ? `<button type="button" class="bouton danger" data-a="effacerQuestion" data-id="${esc(x.id)}">Supprimer</button>` : ''}</div></form>`); };
const garderQuestions = async (questions) => { await api.admin.reglages({ ...A.d.visible, questions }, A.d.acces); fermer(); await apres('Questions enregistrées.'); };
envois.question = async (f) => { const l = lire(f), x = { id: f.dataset.id || nouvelId(), texte: l.texte, choix: [...new Set(l.choix.split('\n').map((c) => c.trim()).filter(Boolean))] }, q = reg().questions || []; await garderQuestions(q.some((y) => y.id === x.id) ? q.map((y) => (y.id === x.id ? x : y)) : [...q, x]); };
actions.effacerQuestion = (el) => garderQuestions(reg().questions.filter((q) => q.id !== el.dataset.id));

// ---------- Du scénario aux scènes et aux rôles ----------
actions.analyser = async () => {
  const texte = $('#texteAdmin').value, p = $('#publie').checked;
  const a = analyser(texte, de('role')); if (!a.scenes.length) return avis('Aucun titre de scène reconnu. Chaque scène doit commencer par « Scène 1 : INT.LIEU – JOUR ».');
  await api.admin.scenario(texte, p); A.d.scenario = { texte, publie: p }; A.analyse = a; dessiner(); scrollTo(0, 0);
};
actions.quitterAnalyse = () => { A.analyse = null; dessiner(); };
function vueAnalyse() {
  const { scenes, personnages: P } = A.analyse, ign = o.stock.lire('ignores', []), nums = new Set(scenes.map((s) => s.num)), perdues = de('scene').filter((s) => !nums.has(String(s.num).toLowerCase()));
  return `<button class="lien" data-a="quitterAnalyse">Revenir au texte</button>` + tete('Scènes et rôles repérés') + `<p>${scenes.length} scènes et ${P.length} personnages. Corrige si besoin, puis enregistre. Les nouveaux rôles restent masqués aux candidats, et ce que tu as déjà rempli est conservé.</p>
${perdues.length ? `<p class="encart vif">Absentes du texte, mais conservées sur le site : ${perdues.map((s) => esc(o.nomScene(s))).join(', ')}. Tu peux les supprimer dans l’onglet Scènes.</p>` : ''}
<form data-f="analyse" class="pile"><h2>Personnages</h2><p>Décoche ceux qui ne sont pas des rôles. Réunis ceux qui désignent la même personne, ou qui sont joués par le même acteur.</p>
<div class="scroll"><table class="persos"><thead><tr><th>Garder</th><th>Nom du rôle</th><th>Importance</th><th>Réunir avec</th><th>Présence</th></tr></thead><tbody>${P.map((p, i) => `<tr><td><input type="checkbox" name="g${i}" aria-label="Garder ${esc(p.nom)}" ${ign.includes(p.cle) ? '' : 'checked'}></td><td><input name="n${i}" value="${esc(p.nom)}" aria-label="Nom du rôle" ${p.id ? 'readonly' : ''}>${p.id ? '<small>Déjà enregistré</small>' : ''}</td><td><select name="p${i}" aria-label="Importance de ${esc(p.nom)}">${options(o.POIDS, p.poids)}</select></td><td><select name="v${i}" aria-label="Réunir ${esc(p.nom)} avec"><option value="">Personne</option>${P.map((q, k) => (k === i ? '' : `<option value="${k}">${esc(q.nom)}</option>`)).join('')}</select></td><td><small>${p.presents.length} scène${p.presents.length > 1 ? 's' : ''}, ${p.repliques} réplique${p.repliques > 1 ? 's' : ''}</small></td></tr>`).join('')}</tbody></table></div>
<h2>Présents dans chaque scène</h2><p>Les noms cochés parlent ou agissent dans la scène. Les noms non cochés y sont seulement cités : coche-les s’ils sont à l’écran.</p>
<ul class="liste">${scenes.map((s) => { const deja = de('scene').find((x) => String(x.num).toLowerCase() === s.num); const L = P.map((p, i) => ({ p, i, oui: p.presents.includes(s.num), doute: p.doute.includes(s.num) })).filter((x) => x.oui || x.doute);
    return `<li><b>Scène ${esc(s.num)}</b> <span class="doux">${esc(s.lieu)}, ${esc(s.moment.toLowerCase())}${deja ? '' : ' · nouvelle'}</span><div class="puces">${L.map((x) => `<label><input type="checkbox" data-liste name="s-${esc(s.num)}" value="${x.i}" ${x.oui ? 'checked' : ''}>${esc(x.p.nom)}</label>`).join('') || '<small>Personne repéré : à compléter dans l’onglet Scènes.</small>'}</div></li>`; }).join('')}</ul>
<button class="bouton fort">Enregistrer les scènes et les rôles</button></form>`;
}
envois.analyse = async (f) => {
  const l = lire(f), { scenes, personnages: P } = A.analyse;
  // Suit les réunions de proche en proche, sans boucler
  const cible = (i, vus = []) => { const v = l['v' + i]; return v === '' || vus.includes(+v) ? i : cible(+v, [...vus, i]); };
  const lot = [], role = new Map(), pris = new Set(de('role').map((r) => r.id)); let n = Math.max(-1, ...de('role').map((r) => r.ordre)) + 1;
  const alias = (i) => P.filter((_, k) => l['g' + k] && cible(k) === i).flatMap((p) => p.alias);
  const connus = P.map((p) => p.cle).filter((_, i) => l['g' + i]);
  o.stock.mettre('ignores', [...o.stock.lire('ignores', []).filter((x) => !connus.includes(x)), ...P.filter((_, i) => !l['g' + i]).map((p) => p.cle)]);
  for (const [i, p] of P.entries()) {
    if (!l['g' + i] || cible(i) !== i) continue;
    const x = p.id && un(p.id), base = 'role-' + p.cle.toLowerCase().replace(/ /g, '-'); let id = x?.id || base;
    for (let k = 2; !x && pris.has(id); k++) id = base + '-' + k; pris.add(id);
    lot.push({ genre: 'acteur', dispo: 'cache', places: 1, resume: '', profil: '', fiche: '', ordre: n, ...x, id, type: 'role', nom: l['n' + i] || p.nom, poids: l['p' + i], alias: [...new Set([...(x?.alias || []), ...alias(i)])] });
    if (!x) n++; role.set(i, id);
  }
  for (const [ordre, s] of scenes.entries()) {
    const x = de('scene').find((y) => String(y.num).toLowerCase() === s.num), acteurs = (l['s-' + s.num] || []).map((i) => role.get(cible(+i))).filter(Boolean);
    const technique = (x?.roles || []).filter((r) => un(r)?.genre === 'technique');
    lot.push({ titre: '', etat: 'faire', note: '', ...x, id: x?.id || 'scene-' + s.num, type: 'scene', ordre, num: s.num, lieu: s.lieu, moment: s.moment, roles: [...new Set([...acteurs, ...technique])] });
  }
  await api.admin.lot(lot); A.analyse = null; A.vue = 'scenes'; await apres(`${scenes.length} scènes et ${role.size} rôles enregistrés.`); scrollTo(0, 0);
};

// ---------- Planning proposé : un lieu par jour, les équipes les plus nombreuses d'abord ----------
const PAR_JOUR = 8;
actions.proposer = () => {
  const prevues = new Set(jours().flatMap((j) => j.scenes || [])), L = new Map();
  for (const s of de('scene')) if (s.etat !== 'faite' && !prevues.has(s.id)) { const k = (s.lieu || 'Lieu à préciser').toLowerCase(); L.set(k, [...(L.get(k) || []), s]); }
  const G = [...L.values()].flatMap((l) => Array.from({ length: Math.ceil(l.length / PAR_JOUR) }, (_, i) => l.slice(i * PAR_JOUR, (i + 1) * PAR_JOUR))).map((l) => ({ l, rs: [...new Set(l.flatMap((s) => s.roles || []))] })).sort((a, b) => attendus(b.rs).length - attendus(a.rs).length);
  if (!G.length) return avis('Toutes les scènes ont déjà une date.');
  const pris = new Set();
  for (const g of G) { g.x = dates(g.rs).find((x) => !x.pris && !pris.has(x.d)); if (g.x) pris.add(g.x.d); }
  A.plan = G.filter((g) => g.x).sort((a, b) => (a.x.d < b.x.d ? -1 : 1)); const sans = G.filter((g) => !g.x), qui = (rs) => (sansTenant(rs).length ? `<br><small>Rôles sans acteur : ${sansTenant(rs).map((r) => esc(nomRole(r))).join(', ')}</small>` : '');
  const nums = (g) => `${g.l.length > 1 ? 'Scènes' : 'Scène'} ${g.l.map((s) => esc(s.num)).join(', ')}`;
  ouvrir('Planning proposé', `${A.plan.length ? `<p>Un lieu par jour, ${PAR_JOUR} scènes au maximum. Décoche ce qui ne convient pas : les dates resteront modifiables.</p><form data-f="planning" class="pile"><ul class="liste">${A.plan.map((g, i) => `<li><label class="coche"><input type="checkbox" name="j${i}" checked><span><b>${o.dLong(g.x.d)}</b> : ${esc(g.l[0].lieu)}<br><small>${nums(g)} · ${g.x.oui} disponible${g.x.oui > 1 ? 's' : ''} sur ${g.x.sur}${g.x.non.length ? ', absent : ' + g.x.non.map((c) => esc(nom(c))).join(', ') : ''}</small>${qui(g.rs)}</span></label></li>`).join('')}</ul><button class="bouton fort">Ajouter au calendrier</button></form>` : ''}
${sans.length ? `<h2>Sans date pour l’instant</h2><p>Il faut d’abord retenir au moins un acteur, ou trouver un jour libre de plus.</p><ul class="liste">${sans.map((g) => `<li>${esc(g.l[0].lieu || 'Lieu à préciser')} <small>${nums(g)}</small>${qui(g.rs)}</li>`).join('')}</ul>` : ''}`);
};
envois.planning = async (f) => {
  const l = lire(f), tech = de('role').filter((r) => r.genre === 'technique').map((r) => r.id); let n = Math.max(-1, ...de('jour').map((x) => x.ordre)) + 1;
  const choisis = A.plan.filter((_, i) => l['j' + i]); if (!choisis.length) return avis('Aucun jour coché.');
  await api.admin.lot(choisis.map((g) => ({ id: nouvelId(), type: 'jour', ordre: n++, date: g.x.d, debut: '14:00', fin: '18:00', lieu: g.l[0].lieu || '', adresse: '', statut: 'propose', scenes: g.l.map((s) => s.id), roles: tech, info: '', note: '' })));
  A.mois = choisis[0].x.d.slice(0, 7); fermer(); await apres('Jours ajoutés, avec le statut « Proposé ».');
};

const sansTenant = (rs) => rs.filter((r) => !tenants(r).length);
const premierJour = (m) => jours().find((j) => j.date >= o.aujourdhui() && o.materielDuJour(j, de('scene'), [m]).length);
const options = (l, v) => Object.entries(l).map(([k, t]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(t)}</option>`).join('');
const boutons = (x, ordre) => `<div class="rang">${ordre ? `<button class="lien" data-a="avancer" data-id="${esc(x.id)}">Monter</button>` : ''}<button class="lien" data-a="editer" data-id="${esc(x.id)}">Modifier</button></div>`;

// Classe les dates possibles selon les disponibilités des personnes concernées
function dates(rs) {
  const p = attendus(rs); if (!p.length) return [];
  const pris = new Set(jours().map((j) => j.date));
  return o.datesPossibles(reg().fin).map((d) => ({ d, sur: p.length, pris: pris.has(d), oui: p.filter((c) => c.dispos[d] === 'oui').length, pe: p.filter((c) => c.dispos[d] === 'peutetre'), non: p.filter((c) => !c.dispos[d]) }))
    .filter((x) => x.oui || x.pe.length).sort((a, b) => b.oui - a.oui || b.pe.length - a.pe.length || (a.d < b.d ? -1 : 1));
}

// ---------- Candidatures ----------
const ligneCandidats = (l) => l.map((c) => `<li><div class="rang entre"><div class="corps"><h3>${esc(nom(c))}</h3><p><small>${esc([c.classe, c.age === '18+' ? '18 ans ou plus' : '15 à 17 ans', o.nbOui(c.dispos) + ' dates disponibles'].filter(Boolean).join(' · '))}</small></p><p>${c.voeux.map((v, i) => `${i + 1}. ${esc(nomRole(v))}`).join(', ')}</p></div><div class="rang">${c.decision ? `<span class="etiq fort">Prêt : ${o.STATUTS[c.decision].toLowerCase()}</span>` : `<span class="etiq ${c.statut === 'accepte' ? 'ok' : c.statut === 'refuse' ? 'non' : ''}">${o.STATUTS[c.statut]}</span>`}${c.statut === 'accepte' && !c.engage_le ? '<span class="etiq non">Pas encore signé</span>' : ''}<button class="bouton petit" data-a="voir" data-id="${esc(c.id)}">Ouvrir</button></div></div></li>`).join('') || '<li>Personne ne correspond.</li>';
changements.cherche = (el) => { A.cherche = el.value; const v = document.createElement('div'); v.innerHTML = vues.candidatures(); $('#lesCandidats').innerHTML = $('#lesCandidats', v).innerHTML; };
actions.filtre = (el) => { A.filtre = el.dataset.v; dessiner(); };
actions.voir = (el) => {
  const c = cand(el.dataset.id), dec = c.decision || (c.statut === 'attente' ? '' : c.statut), rs = c.decision ? c.decision_roles : c.roles;
  ouvrir(nom(c), `<dl><dt>Contrôle</dt><dd><b>${esc(c.controle)}</b> <small>(le même numéro s’affiche sur son téléphone)</small></dd><dt>Classe</dt><dd>${esc(c.classe) || 'Non précisée'}</dd><dt>Âge</dt><dd>${c.age === '18+' ? '18 ans ou plus' : '15 à 17 ans'}</dd><dt>Choix</dt><dd>${c.voeux.map(nomRole).map(esc).join(', ')}</dd><dt>Motivation</dt><dd>${para(c.motivation) || 'Rien écrit'}</dd><dt>Engagement</dt><dd>${c.engage_le ? 'Signé le ' + o.quand(c.engage_le) : 'Pas signé'}</dd></dl>
<details><summary>Disponibilités : ${o.nbOui(c.dispos)} dates disponibles</summary>${grille(c.dispos, reg(), true)}</details>
<form data-f="fiche" data-id="${esc(c.id)}" class="pile encart"><label class="coche"><input type="checkbox" name="identite" id="k-id" ${c.identite ? 'checked' : ''}><span>Identité vérifiée en personne</span></label><label class="coche"><input type="checkbox" name="autorisation" id="k-au" ${c.autorisation ? 'checked' : ''}><span>Autorisation à l’image reçue, signée${c.age === '18+' ? '' : ' par les parents'}</span></label><label>Notes d’audition <small>(toi seul les vois)</small><textarea name="notes" id="k-no">${esc(c.notes)}</textarea></label><button class="bouton">Enregistrer</button></form>
<form data-f="decision" data-id="${esc(c.id)}" class="pile encart"><h2>Réponse</h2><div class="puces">${[['accepte', 'Accepter'], ['refuse', 'Ne pas retenir']].map(([v, t]) => `<label><input type="radio" name="decision" value="${v}" ${dec === v ? 'checked' : ''} data-c="decision" data-quand="change">${t}</label>`).join('')}</div>
<fieldset id="k-roles" ${dec === 'accepte' ? '' : 'hidden'}><legend>Pour quel rôle ?</legend>${de('role').map((r) => { const t = tenants(r.id).filter((x) => x.id !== c.id); return `<label class="coche"><input type="checkbox" data-liste name="roles" value="${esc(r.id)}" ${rs.includes(r.id) || (!rs.length && c.voeux[0] === r.id) ? 'checked' : ''}><span>${esc(r.nom)}${t.length ? ` <small>(déjà : ${t.map((x) => esc(nom(x))).join(', ')})</small>` : ''}</span></label>`; }).join('')}</fieldset>
<label>Message<textarea name="mot" id="k-mot" maxlength="2000">${esc(c.decision_mot)}</textarea></label><button class="bouton fort">Préparer la réponse</button><p class="doux">Elle sera envoyée depuis le haut de la page Candidatures.</p></form>
<div class="rang"><button class="lien" data-a="conv" data-id="${esc(c.id)}">Lui écrire</button>${c.statut === 'accepte' ? `<button class="lien" data-a="imprimerAuto" data-id="${esc(c.id)}">Imprimer l’autorisation</button>` : ''}<button class="lien" data-a="nouveauCode" data-id="${esc(c.id)}">Code perdu</button><button class="lien" data-a="effacerCand" data-id="${esc(c.id)}">Supprimer</button></div>`);
};
changements.decision = (el) => { $('#k-roles').hidden = el.value !== 'accepte'; const t = $('#k-mot'), mots = { accepte: 'Ta candidature est retenue. Ouvre l’onglet « Candidature » pour lire et signer les règles de l’équipe.', refuse: 'Merci pour ta candidature et pour ton audition. Elle n’a pas été retenue pour ce rôle.' }; if (!t.value || Object.values(mots).includes(t.value)) t.value = mots[el.value]; };
envois.fiche = async (f) => { const { identite, autorisation, notes } = lire(f); await api.admin.candidat(f.dataset.id, { identite, autorisation, notes }); Object.assign(cand(f.dataset.id), { identite, autorisation, notes }); avis('Enregistré.'); };
envois.decision = async (f) => {
  const l = lire(f), k = lire($('[data-f=fiche]')), c = cand(f.dataset.id);
  if (!l.decision) return avis('Choisis une réponse.');
  if (l.decision === 'accepte' && !k.identite) return avis('Coche d’abord « Identité vérifiée en personne ».');
  if (l.decision === 'accepte' && !l.roles?.length) return avis('Choisis le rôle à donner.');
  const trop = l.decision === 'accepte' ? l.roles.filter((r) => tenants(r).filter((x) => x.id !== c.id).length >= (+un(r).places || 1)) : [];
  const faire = async () => { await api.admin.candidat(c.id, { identite: k.identite, autorisation: k.autorisation, notes: k.notes, decision: l.decision, decision_roles: l.decision === 'accepte' ? l.roles : [], decision_mot: l.mot }); fermer(); await apres('Réponse prête.'); };
  if (trop.length) confirmer('Rôle déjà donné', `${trop.map(nomRole).join(', ')} : toutes les places sont prises. Donner quand même ce rôle à ${nom(c)} ?`, 'Donner quand même', faire); else await faire();
};
actions.publier = () => { const l = A.d.candidats.filter((c) => c.decision); confirmer('Envoyer les réponses ?', l.map((c) => `${nom(c)} : ${o.STATUTS[c.decision].toLowerCase()}`).join(', ') + '. Chacun verra sa réponse immédiatement.', 'Envoyer', async () => { await api.admin.publier(l.map((c) => c.id)); await apres('Réponses envoyées. Pense à passer les rôles donnés en « Attribué ».'); }); };
actions.nouveauCode = (el) => confirmer('Donner un nouveau code ?', 'L’ancien code ne marchera plus. Donne le nouveau en main propre, à la bonne personne.', 'Créer un code', async () => { const k = await api.admin.nouveauCode(el.dataset.id); setTimeout(() => ouvrir('Nouveau code', `<p>Pour ${esc(nom(cand(el.dataset.id)))}. Il ne sera plus affiché ensuite.</p><p class="code">${esc(k)}</p>`)); });
actions.effacerCand = (el) => confirmer('Supprimer cette personne ?', 'Sa candidature, ses dates et ses messages sont effacés définitivement.', 'Supprimer', async () => { await api.admin.effacerCandidat(el.dataset.id); await apres('Supprimé.'); });
actions.imprimerAuto = (el) => { const c = cand(el.dataset.id); ouvrir('Autorisation', `<button class="bouton fort pasimprimer" data-a="imprimer">Imprimer</button>${papier(c, reg(), c.roles.map(nomRole).join(', '))}`); };

// ---------- Rôles, scènes, jours, matériel : un même formulaire ----------
const CHAMPS = {
  role: { t: 'Rôle', c: [['nom', 'Nom du rôle', 'texte', 1], ['genre', 'Type', o.GENRES], ['poids', 'Importance', o.POIDS], ['dispo', 'État affiché sur le site', o.DISPO], ['places', 'Nombre de personnes', 'nombre'], ['resume', 'Description publique, sans dévoiler l’histoire', 'long'], ['profil', 'Profil recherché', 'texte'], ['fiche', 'Fiche complète, pour la personne choisie seulement', 'long']] },
  scene: { t: 'Scène', c: [['num', 'Numéro', 'texte', 1], ['titre', 'Titre, facultatif', 'texte'], ['lieu', 'Lieu', 'texte'], ['moment', 'Moment (jour, nuit, année…)', 'texte'], ['etat', 'État', o.TOURNAGE], ['roles', 'Rôles présents', 'role'], ['note', 'Raccords et notes, pour toi seul', 'long']] },
  jour: { t: 'Jour de tournage', c: [['date', 'Date', 'date', 1], ['debut', 'Début', 'time'], ['fin', 'Fin', 'time'], ['lieu', 'Lieu', 'texte'], ['adresse', 'Adresse et accès', 'texte'], ['statut', 'Statut', { propose: 'Proposé', confirme: 'Confirmé' }], ['scenes', 'Scènes', 'scene'], ['roles', 'Personnes en plus (technique…)', 'role'], ['info', 'Consignes pour tout le monde', 'long'], ['note', 'Notes, pour toi seul', 'long']] },
  materiel: { t: 'Élément', c: [['nom', 'Quoi', 'texte', 1], ['cat', 'Catégorie', CATS], ['par', 'Qui l’apporte', { equipe: 'L’équipe', role: 'La personne qui tient le rôle' }], ['roles', 'Pour quels rôles', 'role'], ['ou', 'Où se le procurer', 'texte'], ['cout', 'Prix en euros', 'nombre'], ['etat', 'État', ETATS], ['scenes', 'Pour quelles scènes', 'scene'], ['jours', 'Pour quels jours, en plus des scènes', 'jour'], ['note', 'Notes', 'long']] },
};
const titreDe = (x) => (x.type === 'scene' ? `${x.num} ${x.titre || x.lieu || ''}` : x.type === 'jour' ? o.dCourt(x.date) : x.nom);
function editer(type, x) {
  const s = CHAMPS[type], Q = type === 'role' ? reg().questions || [] : [];
  ouvrir((x.id ? 'Modifier : ' : 'Ajouter : ') + s.t.toLowerCase(), `<form data-f="contenu" data-type="${type}" data-id="${esc(x.id || '')}" class="pile">${s.c.map(([k, t, g, ob]) => { const v = x[k], a = `name="${k}" id="x-${k}" ${ob ? 'required' : ''}`;
    if (typeof g === 'object') return `<label>${t}<select ${a}>${options(g, v ?? Object.keys(g)[0])}</select></label>`;
    if (g === 'long') return `<label>${t}<textarea ${a}>${esc(v)}</textarea></label>`;
    if (['role', 'scene', 'jour'].includes(g)) { const l = de(g); return `<fieldset><legend>${t}</legend>${l.length ? `<div class="puces">${l.map((y) => `<label><input type="checkbox" data-liste name="${k}" value="${esc(y.id)}" ${(v || []).includes(y.id) ? 'checked' : ''}>${esc(titreDe(y))}</label>`).join('')}</div>` : '<p class="doux">Rien à choisir pour l’instant.</p>'}</fieldset>`; }
    return `<label>${t}<input ${a} type="${{ texte: 'text', nombre: 'number' }[g] || g}" ${g === 'nombre' ? 'min="0" step="any"' : ''} value="${esc(v ?? (k === 'places' ? 1 : ''))}"></label>`; }).join('')}${Q.map((q) => `<fieldset><legend>${esc(q.texte)}</legend><p class="doux">Coche les réponses qui correspondent à ce rôle. Rien de coché : il convient à tous.</p><div class="puces">${q.choix.map((c) => `<label><input type="checkbox" data-liste name="crit-${esc(q.id)}" value="${esc(c)}" ${(x.criteres?.[q.id] || []).includes(c) ? 'checked' : ''}>${esc(c)}</label>`).join('')}</div></fieldset>`).join('')}<div class="rang"><button class="bouton fort">Enregistrer</button>${x.id ? `<button type="button" class="bouton danger" data-a="effacerContenu" data-id="${esc(x.id)}">Supprimer</button>` : ''}</div></form>`);
}
actions.editer = (el) => { const x = el.dataset.id ? un(el.dataset.id) : {}; editer(x.type || el.dataset.type, x); };
actions.creerJour = (el) => editer('jour', { date: el.dataset.d, scenes: A.choix, lieu: un(A.choix[0])?.lieu, debut: '14:00', fin: '18:00', roles: de('role').filter((r) => r.genre === 'technique').map((r) => r.id) });
const donnees = ({ id, type, ordre, ...d }) => d;
const poser = (x) => api.admin.contenu(x.id, x.type, x.ordre, donnees(x));
envois.contenu = async (f) => { const { type, id } = f.dataset, a = id ? un(id) : { id: nouvelId(), type, ordre: Math.max(-1, ...de(type).map((x) => x.ordre)) + 1 }; const l = lire(f); if (type === 'role') { l.criteres = {}; for (const k of Object.keys(l)) if (k.startsWith('crit-')) { l.criteres[k.slice(5)] = l[k]; delete l[k]; } } await poser({ ...a, ...l }); fermer(); await apres('Enregistré.'); };
actions.effacerContenu = (el) => { const x = un(el.dataset.id); confirmer('Supprimer ?', `« ${titreDe(x)} » sera effacé définitivement.`, 'Supprimer', async () => { await api.admin.effacerContenu(x.id); await apres('Supprimé.'); }); };
actions.avancer = async (el) => { const x = un(el.dataset.id), l = de(x.type), i = l.indexOf(x); if (!i) return; l.splice(i, 1); l.splice(i - 1, 0, x); for (const [n, y] of l.entries()) if (y.ordre !== n) await poser({ ...y, ordre: n }); await rafraichir(); };
changements.etatScene = changements.etatMat = async (el) => { try { await poser({ ...un(el.dataset.id), etat: el.value }); await apres(); } catch (e) { avis(o.message(e)); } };
changements.etatRole = async (el) => { try { await poser({ ...un(el.dataset.id), dispo: el.value }); await apres(); } catch (e) { avis(o.message(e)); } };
changements.jourMat = (el) => { A.jourMat = el.value; dessiner(); };
actions.choixScene = (el) => { const id = el.dataset.id; A.choix = A.choix.includes(id) ? A.choix.filter((x) => x !== id) : [...A.choix, id]; dessiner(); };
actions.feuille = (el) => {
  const j = un(el.dataset.id), rs = [...o.rolesDuJour(j, de('scene'))], sc = de('scene').filter((s) => (j.scenes || []).includes(s.id));
  ouvrir(o.dLong(j.date), `<div class="rang pasimprimer"><button class="bouton fort" data-a="imprimer">Imprimer</button><button class="bouton" data-a="rappel" data-id="${esc(j.id)}">Envoyer un rappel</button></div><h1>${esc(reg().titre)}</h1><p><b>${o.dLong(j.date)}</b>, ${esc([[j.debut, j.fin].filter(Boolean).join(' à '), j.lieu, j.adresse].filter(Boolean).join(', '))}</p>${j.info ? `<p>${para(j.info)}</p>` : ''}
<h2>Scènes</h2>${sc.length ? `<ul class="liste">${sc.map((s) => `<li><b>${esc(o.nomScene(s))}</b> <small>${esc(o.ouScene(s))}</small>${s.note ? `<br><small>${para(s.note)}</small>` : ''}</li>`).join('')}</ul>` : '<p>Aucune scène choisie.</p>'}
<h2>Personnes</h2><table><thead><tr><th>Rôle</th><th>Qui</th><th>Présence</th></tr></thead><tbody>${rs.map((r) => { const t = tenants(r); return t.length ? t.map((c) => `<tr><td>${esc(nomRole(r))}</td><td>${esc(nom(c))}${c.autorisation ? '' : '<br><small>autorisation manquante</small>'}</td><td>${{ oui: 'Confirmée', non: 'Absent' }[c.presences[j.id]] || 'Sans réponse'}</td></tr>`).join('') : `<tr><td>${esc(nomRole(r))}</td><td>À distribuer</td><td></td></tr>`; }).join('')}</tbody></table>
<h2>À préparer</h2>${listeMat(o.materielDuJour(j, de('scene'), de('materiel')))}${j.note ? `<h2>Notes</h2><p>${para(j.note)}</p>` : ''}`);
};
actions.rappel = (el) => { const j = un(el.dataset.id), l = attendus([...o.rolesDuJour(j, de('scene'))]).filter((c) => c.statut === 'accepte'); if (!l.length) return avis('Personne n’est encore attendu ce jour-là.'); ecrireA(l.map((c) => c.id), `Rappel : tournage le ${o.dLong(j.date).toLowerCase()}${j.debut ? ' à ' + j.debut : ''}${j.lieu ? ', ' + j.lieu : ''}. Confirme ta présence dans ton calendrier et regarde ce que tu dois apporter.`); };

// ---------- Messages ----------
const ecrireA = (ids, t = '') => ouvrir(`Écrire à ${ids.length} personne${ids.length > 1 ? 's' : ''}`, `<form data-f="envoiGroupe" data-ids="${esc(ids.join(','))}" class="pile"><p>${ids.map((i) => esc(nom(cand(i)))).join(', ')}</p><label>Message<textarea id="g-texte" name="texte" maxlength="2000" required>${esc(t)}</textarea></label><button class="bouton fort">Envoyer</button></form>`);
actions.conv = (el) => { A.conv = el.dataset.id || null; A.vue = 'messages'; fermer(); dessiner(); scrollTo(0, 0); };
actions.groupe = () => { const C = A.d.candidats, tech = (c) => c.roles.some((r) => un(r)?.genre === 'technique'), G = [['Toute l’équipe', (c) => c.statut === 'accepte'], ['Les acteurs', (c) => c.statut === 'accepte' && c.roles.some((r) => un(r)?.genre !== 'technique')], ['La technique', (c) => c.statut === 'accepte' && tech(c)], ['En attente de réponse', (c) => c.statut === 'attente'], ['Autorisation manquante', (c) => c.statut === 'accepte' && !c.autorisation], ['Engagement pas signé', (c) => c.statut === 'accepte' && !c.engage_le]];
  ouvrir('Écrire à un groupe', `<p>Chacun reçoit le message dans sa propre conversation, sans voir les autres.</p><div class="puces">${G.map(([t, f]) => { const l = C.filter(f).map((c) => c.id); return `<button data-a="versGroupe" data-ids="${esc(l.join(','))}" ${l.length ? '' : 'disabled'}>${t} (${l.length})</button>`; }).join('')}</div>`); };
actions.versGroupe = (el) => ecrireA(el.dataset.ids.split(','));
envois.envoiGroupe = async (f) => { const { texte } = lire(f); if (!texte) return; await api.admin.ecrire(f.dataset.ids.split(','), texte); fermer(); await apres('Message envoyé.'); };
envois.repondre = async (f) => { const { texte } = lire(f); if (!texte) return; await api.admin.ecrire([A.conv], texte); await rafraichir(); };

// ---------- Scénario, présentation, réglages ----------
envois.scenario = async (f) => { const t = $('#texteAdmin').value, p = $('#publie').checked; await api.admin.scenario(t, p); await apres(p ? 'Enregistré et visible par l’équipe.' : 'Enregistré, encore caché.'); };
actions.page = (el) => { const d = (A.diapos || []).find((x) => x.id === el.dataset.id) || {}; ouvrir(d.id ? 'Modifier la page' : 'Ajouter une page', `<form data-f="page" data-id="${esc(d.id || '')}" class="pile"><label>Grand titre<input id="p-nom" name="nom" value="${esc(d.nom)}" required></label><label>Sous-titre<input id="p-titre" name="titre" value="${esc(d.titre)}"></label><label>Texte<textarea id="p-texte" name="texte" style="min-height:220px">${esc(d.texte)}</textarea></label> <p class="doux">Une ligne vide sépare les paragraphes. Une ligne qui commence par un tiret devient un élément de liste.</p><label>Photo, facultative<input id="p-photo" type="file" accept="image/*"></label>${d.image ? '<label class="coche"><input type="checkbox" id="p-sans" name="sansPhoto"><span>Retirer la photo actuelle</span></label>' : ''}<label>Crédit de la photo<input id="p-credit" name="credit" value="${esc(d.credit)}"></label><label class="coche"><input type="checkbox" id="p-vu" name="visible" ${d.id && d.masquee ? '' : 'checked'}><span>Visible sur le site</span></label><button class="bouton fort">Enregistrer</button></form>`); };
envois.page = async (f) => { const { visible, sansPhoto, ...l } = lire(f), photo = $('#p-photo').files[0], d = A.diapos.find((x) => x.id === f.dataset.id) || { id: nouvelId(), ordre: Math.max(-1, ...A.diapos.map((x) => x.ordre)) + 1 }; const image = photo ? await reduire(photo) : sansPhoto ? undefined : d.image; await poserDiapo({ ...d, ...l, image, masquee: !visible }, d.ordre); fermer(); relireDiapos(); avis('Page enregistrée.'); };
actions.toutesAuto = () => { const l = A.d.candidats.filter((c) => c.statut === 'accepte' && !c.autorisation); if (!l.length) return avis('Toutes les autorisations sont déjà reçues.'); ouvrir('Autorisations', `<button class="bouton fort pasimprimer" data-a="imprimer">Imprimer</button>${l.map((c) => papier(c, reg(), c.roles.map(nomRole).join(', '))).join('')}`); };
const reduire = async (f) => { const b = await createImageBitmap(f), e = Math.min(1, 1440 / b.width), c = document.createElement('canvas'); c.width = b.width * e; c.height = b.height * e; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .8); };
const poserDiapo = ({ id, type, ordre, ...d }, n) => api.admin.contenu(id, 'diapo', n, d);
const relireDiapos = async () => { A.diapos = null; S.diapos = null; dessiner(); };
changements.diapos = async (el) => {
  const l = [...el.files].sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true })); let n = Math.max(-1, ...(A.diapos || []).map((d) => d.ordre)) + 1;
  try { for (const f of l) { avis(`Ajout de ${f.name}`); await poserDiapo({ id: nouvelId(), src: await reduire(f) }, n++); } avis('Diapositives ajoutées.'); } catch (e) { avis(e.code ? o.message(e) : 'Une image n’a pas pu être lue.'); }
  relireDiapos();
};
actions.diapoMasquer = async (el) => { const d = A.diapos.find((x) => x.id === el.dataset.id); await poserDiapo({ ...d, masquee: !d.masquee }, d.ordre); relireDiapos(); };
actions.diapoAvant = async (el) => { const i = +el.dataset.i, a = A.diapos[i - 1], b = A.diapos[i]; await poserDiapo(b, a.ordre); await poserDiapo(a, b.ordre === a.ordre ? a.ordre + 1 : b.ordre); relireDiapos(); };
actions.diapoEffacer = (el) => confirmer('Effacer cette page ?', 'Son contenu sera définitivement perdu.', 'Effacer', async () => { await api.admin.effacerContenu(el.dataset.id); relireDiapos(); });
envois.reglages = async (f) => {
  const { acces = A.d.acces, regles, ...r } = lire(f);
  for (const [k, min] of [['minDispos', 0], ['maxVoeux', 1]]) if (k in r) r[k] = Math.max(min, +r[k] || 0);
  if (regles !== undefined) r.regles = regles.split('\n').map((x) => x.trim()).filter(Boolean);
  await api.admin.reglages({ ...A.d.visible, ...r }, acces); await apres('Réglages enregistrés.');
};
actions.lienAdmin = () => (api.demo ? avis('Le lien à partager existera une fois le site en ligne.') : copier(lienPartage(A.d.acces), 'Lien copié.'));
actions.exporter = () => { const t = JSON.stringify({ format: 'casting-1', le: new Date().toISOString(), ...A.d }, null, 1); if (api.demo) ouvrir('Sauvegarde', `<textarea readonly style="min-height:50vh">${esc(t)}</textarea>`); else o.telecharger(`sauvegarde-casting-${o.aujourdhui()}.json`, t, 'application/json'); };
actions.importer = () => ouvrir('Importer', '<form data-f="importer" class="pile"><label>Choisir le fichier<input id="i-fichier" type="file" accept=".json,application/json" data-c="lireImport" data-quand="change"></label><label>Ou coller son contenu<textarea id="i-texte" name="texte" style="min-height:240px" spellcheck="false" required></textarea></label><button class="bouton fort">Importer</button></form>');
changements.lireImport = async (el) => { if (el.files[0]) $('#i-texte').value = await el.files[0].text(); };
envois.importer = async (f) => {
  let j; try { j = JSON.parse(lire(f).texte); } catch { return avis('Ce texte n’est pas un fichier d’import valable.'); }
  if (Array.isArray(j.questions)) await api.admin.reglages({ ...A.d.visible, questions: j.questions.filter((q) => q?.id && q.texte && Array.isArray(q.choix)) }, A.d.acces);
  const l = (j.contenus || []).filter((x) => x && (CHAMPS[x.type] || x.type === 'diapo') && typeof x.id === 'string' && x.id);
  if (!l.length && typeof j.scenario?.texte !== 'string' && !j.questions) return avis('Rien à importer dans ce fichier.');
  await api.admin.lot(l.map((x, i) => ({ ...x, ordre: x.ordre ?? i })));
  // L'import ne rend jamais visible un scénario caché : c'est l'administrateur qui publie
  if (typeof j.scenario?.texte === 'string') await api.admin.scenario(j.scenario.texte, A.d.scenario.publie);
  A.diapos = S.diapos = null; fermer(); await apres(`${l.length} élément${l.length > 1 ? 's' : ''} importé${l.length > 1 ? 's' : ''}.`);
};
actions.effacerTout = () => confirmer('Effacer toutes les personnes ?', 'Les candidatures, les dates, les engagements et les messages de tout le monde disparaissent définitivement. Les rôles, les scènes et le planning restent.', 'Tout effacer', async () => { await api.admin.effacerTous(); await apres('Toutes les données personnelles sont effacées.'); });
