// Espace administrateur : candidatures, rôles, scènes, planning, technique…
import * as o from './outils.js';
import { actions, envois, changements, lire, avis, ouvrir, fermer, confirmer, copier, marque, grille } from './ui.js';
import { S, api, dessiner, recharger, lienPartage, dessinQR, listeMat, fil, papier, imprimer } from './app.js';

const { $, esc, para, CATS, ETATS } = o;
const A = { vue: 'candidatures', d: null, filtre: 'toutes', cherche: '', conv: null, diapos: null, choix: [], jourMat: '' };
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

const VUES = { candidatures: 'Candidatures', roles: 'Rôles', scenes: 'Scènes', planning: 'Planning', technique: 'Technique', messages: 'Messages', scenario: 'Scénario', diapos: 'Présentation', loi: 'Juridique', reglages: 'Réglages' };
actions.vueAdmin = (el) => { A.vue = el.dataset.v; A.conv = null; dessiner(); scrollTo(0, 0); };

export function dessinerAdmin() {
  const p = $('#page');
  if (!A.d) { p.innerHTML = `<section class="bande"><form data-f="connexion" class="pile" style="max-width:420px"><h1>Administration</h1><p>Réservé au responsable du film.</p><label>E-mail<input id="email" name="email" type="email" autocomplete="username" required></label><label>Mot de passe<input id="mdp" name="mdp" type="password" autocomplete="current-password" required></label><div class="rang"><button class="bouton fort">Me connecter</button><button type="button" class="bouton" data-a="aller" data-v="accueil">Retour au site</button></div></form></section>`; return; }
  const n = { candidatures: A.d.candidats.filter((c) => c.statut === 'attente' && !c.decision).length, messages: A.d.messages.filter((m) => m.de === 'candidat' && !m.lu).length };
  const barre = $('.sous')?.scrollLeft || 0;
  p.innerHTML = `<nav class="sous" aria-label="Administration">${Object.entries(VUES).map(([k, t]) => `<button data-a="vueAdmin" data-v="${k}" ${A.vue === k ? 'aria-current="page"' : ''}>${t}${n[k] ? `<span class="pastille">${n[k]}</span>` : ''}</button>`).join('')}</nav><section class="bande pile">${vues[A.vue]()}</section>`;
  $('.sous').scrollLeft = barre; $('.sous [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  if (A.vue === 'diapos' && !A.diapos) api.admin.diapos().then((d) => { A.diapos = d; if (S.admin && A.vue === 'diapos') dessiner(); }, (e) => avis(o.message(e)));
}
envois.connexion = async (f) => { const l = lire(f); await api.admin.entrer(l.email, l.mdp); await ouvrirAdmin(); };
actions.sortirAdmin = async () => { await api.admin.sortir(); A.d = null; fermerAdmin(); await recharger(); };

const vide = (t, d, b = '') => `<div class="vide">${marque}<h2>${t}</h2><p>${d}</p>${b}</div>`;
const tete = (t, b = '') => `<div class="rang entre"><h1>${t}</h1><div class="rang">${b}</div></div>`;
const plus = (t, x) => `<button class="bouton fort" data-a="editer" data-type="${t}">${x}</button>`;

const vues = {
  candidatures() {
    const C = A.d.candidats, F = { toutes: ['Toutes', () => true], etudier: ['À étudier', (c) => c.statut === 'attente' && !c.decision], pretes: ['Réponses prêtes', (c) => c.decision], accepte: ['Acceptés', (c) => c.statut === 'accepte'], refuse: ['Non retenus', (c) => c.statut === 'refuse'] };
    const q = A.cherche.toLowerCase(), l = C.filter(F[A.filtre][1]).filter((c) => (nom(c) + ' ' + c.classe + ' ' + c.voeux.map(nomRole).join(' ')).toLowerCase().includes(q)), pr = C.filter((c) => c.decision);
    return tete('Candidatures') + (reg().ouvert ? '' : '<p class="encart vif">Les candidatures sont fermées. Tu peux les ouvrir dans les réglages.</p>')
      + (pr.length ? `<div class="encart vif rang entre"><span><b>${pr.length} réponse${pr.length > 1 ? 's' : ''} prête${pr.length > 1 ? 's' : ''}.</b> Personne ne la voit tant que tu ne l’envoies pas.</span><button class="bouton fort" data-a="publier">Envoyer ${pr.length > 1 ? 'toutes les réponses' : 'la réponse'}</button></div>` : '')
      + (C.length ? `<div class="puces">${Object.entries(F).map(([k, [t, f]]) => `<button data-a="filtre" data-v="${k}" aria-pressed="${A.filtre === k}">${t} ${C.filter(f).length}</button>`).join('')}</div><label>Chercher<input id="cherche" type="search" placeholder="Nom, classe ou rôle" value="${esc(A.cherche)}" data-c="cherche"></label><ul class="liste" id="lesCandidats">${ligneCandidats(l)}</ul>`
        : vide('Personne n’a encore postulé', 'Partage le lien ou le QR code depuis les réglages.', '<button class="bouton" data-a="vueAdmin" data-v="reglages">Partager le site</button>'));
  },
  roles() {
    return tete('Rôles', plus('role', 'Ajouter un rôle')) + (de('role').length ? `<p>Réservé : quelqu’un est pressenti, on peut encore postuler. Attribué : on ne peut plus. Aucun nom n’est affiché.</p><ul class="liste">${de('role').map((r) => { const t = tenants(r.id), v = A.d.candidats.filter((c) => c.voeux.includes(r.id));
      return `<li><div class="rang entre"><div class="corps"><h3>${esc(r.nom)}</h3><p><span class="etiq">${o.GENRES[r.genre] || ''}</span> <span class="etiq">${o.POIDS[r.poids] || ''}</span></p><p>${t.length ? `<b>${t.map((c) => esc(nom(c))).join(', ')}</b>` : '<span class="doux">Pas encore distribué</span>'}</p>${v.length ? `<p><small>${v.length} candidat${v.length > 1 ? 's' : ''} : ${v.map((c) => `${esc(nom(c))} (choix ${c.voeux.indexOf(r.id) + 1})`).join(', ')}</small></p>` : ''}</div><div><label><small>Affiché sur le site</small><select data-c="etatRole" data-quand="change" data-id="${esc(r.id)}">${options(o.DISPO, r.dispo || 'disponible')}</select></label>${boutons(r, 1)}</div></div></li>`; }).join('')}</ul>` : vide('Aucun rôle', 'Ajoute-les un par un, ou importe-les tous d’un coup depuis les réglages.'));
  },
  scenes() {
    const S_ = de('scene'), f = S_.filter((s) => s.etat === 'faite').length;
    return tete('Scènes', plus('scene', 'Ajouter une scène')) + (S_.length ? `<p>${f} scène${f > 1 ? 's' : ''} tournée${f > 1 ? 's' : ''} sur ${S_.length}</p><div class="jauge"><i style="width:${(f / S_.length) * 100}%"></i></div><ul class="liste">${S_.map((s) => { const m = dates(s.roles || []).slice(0, 3), prevu = jours().filter((j) => (j.scenes || []).includes(s.id));
      return `<li><div class="rang entre"><div class="corps"><h3>Scène ${esc(s.num)} : ${esc(s.titre)}</h3><p class="doux">${esc([s.lieu, s.moment].filter(Boolean).join(', '))}</p><p>${(s.roles || []).map((r) => `<span class="etiq">${esc(nomRole(r))}</span>`).join(' ')}</p>${s.note ? `<p><small>Raccord : ${para(s.note)}</small></p>` : ''}
<p><small>${prevu.length ? 'Prévue le ' + prevu.map((j) => o.dCourt(j.date)).join(', ') : m.length ? 'Meilleures dates : ' + m.map((x) => `${o.dCourt(x.d)} (${x.oui}/${x.sur})`).join(', ') : 'Pas de date prévue'}</small></p></div><div><label><small>État</small><select data-c="etatScene" data-quand="change" data-id="${esc(s.id)}">${options(o.TOURNAGE, s.etat || 'faire')}</select></label>${boutons(s, 1)}</div></div></li>`; }).join('')}</ul>` : vide('Aucune scène', 'Le découpage viendra du scénario complet : numéro, lieu, rôles présents.'));
  },
  planning() {
    const l = jours(), sc = de('scene').filter((s) => s.etat !== 'faite');
    A.choix = A.choix.filter((x) => sc.some((s) => s.id === x));
    const rs = [...new Set(A.choix.flatMap((x) => un(x).roles || []))], D = A.choix.length ? dates(rs).slice(0, 8) : [];
    return tete('Planning', plus('jour', 'Ajouter un jour')) + `<div class="encart pile"><h2>Trouver une date</h2>${sc.length ? `<p>Coche les scènes à tourner le même jour. Les dates où le plus de monde est libre sortent en premier.</p><div class="puces">${sc.map((s) => `<button data-a="choixScene" data-id="${esc(s.id)}" aria-pressed="${A.choix.includes(s.id)}">${esc(s.num)} ${esc(s.titre)}</button>`).join('')}</div>
${A.choix.length ? (sansTenant(rs).length ? `<p>Rôles pas encore distribués : ${sansTenant(rs).map((r) => esc(nomRole(r))).join(', ')}</p>` : '') + (attendus(rs).length ? `<ul class="liste">${D.map((x) => `<li class="rang entre"><span class="corps"><b>${o.dLong(x.d)}</b><br><small>${x.oui === x.sur ? 'Tout le monde est libre' : [x.pe.length ? 'Peut-être : ' + x.pe.map((c) => esc(c.prenom)).join(', ') : '', x.non.length ? 'Absent : ' + x.non.map((c) => esc(c.prenom)).join(', ') : ''].filter(Boolean).join('. ')}</small></span><span class="etiq ${x.oui === x.sur ? 'ok' : ''}">${x.oui} sur ${x.sur}</span><button class="bouton petit" data-a="creerJour" data-d="${x.d}">Choisir</button></li>`).join('')}</ul>` : '<p>Distribue d’abord ces rôles : les dates se calculent avec les disponibilités de chacun.</p>') : ''}` : '<p>Cet outil croise les scènes et les disponibilités. Il servira dès que les scènes seront ajoutées.</p>'}</div>`
      + (l.length ? `<ul class="liste">${l.map((j) => { const p = attendus([...o.rolesDuJour(j, de('scene'))]), ok = p.filter((c) => c.presences[j.id] === 'oui'), non = p.filter((c) => c.presences[j.id] === 'non'), mat = o.materielDuJour(j, de('scene'), de('materiel'));
        return `<li><div class="rang entre"><div class="corps"><h3>${o.dLong(j.date)}</h3><p>${esc([[j.debut, j.fin].filter(Boolean).join(' à '), j.lieu].filter(Boolean).join(', '))}</p><p><span class="etiq ${j.statut === 'confirme' ? 'ok' : ''}">${j.statut === 'confirme' ? 'Confirmé' : 'Proposé'}</span> <span class="etiq ${p.length && ok.length === p.length ? 'ok' : ''}">${ok.length} présent${ok.length > 1 ? 's' : ''} sur ${p.length}</span> ${mat.length ? `<span class="etiq">${mat.filter((x) => x.etat === 'pret').length} affaire(s) prête(s) sur ${mat.length}</span>` : ''}</p>${non.length ? `<p class="etiq non">Absent : ${non.map((c) => esc(nom(c))).join(', ')}</p>` : ''}</div><div class="rang"><button class="bouton petit fort" data-a="feuille" data-id="${esc(j.id)}">Feuille du jour</button>${boutons(j)}</div></div></li>`; }).join('')}</ul>` : vide('Aucun jour de tournage', 'Ajoute une date à la main, ou laisse l’outil au-dessus te proposer les meilleures.'));
  },
  technique() {
    const M = de('materiel'), J = jours().filter((j) => j.date >= o.aujourdhui()), j = J.find((x) => x.id === A.jourMat), l = j ? o.materielDuJour(j, de('scene'), M) : M, c = l.reduce((s, m) => s + (+m.cout || 0), 0), pr = l.filter((m) => m.etat === 'pret').length;
    return tete('Technique', plus('materiel', 'Ajouter une affaire')) + (M.length ? `${J.length ? `<label>Afficher<select id="jourMat" data-c="jourMat" data-quand="change"><option value="">Tout le film</option>${J.map((x) => `<option value="${esc(x.id)}" ${x.id === A.jourMat ? 'selected' : ''}>${o.dLong(x.date)}</option>`).join('')}</select></label>` : ''}<p>${pr} sur ${l.length} prêt${pr > 1 ? 's' : ''}${c ? `, budget prévu : ${c.toLocaleString('fr-FR')} €` : ''}</p><div class="jauge"><i style="width:${l.length ? (pr / l.length) * 100 : 0}%"></i></div>
${Object.entries(CATS).map(([k, t]) => { const x = l.filter((m) => (m.cat || 'accessoire') === k); return x.length ? `<h2>${t}</h2><ul class="liste">${x.map((m) => { const prem = premierJour(m); return `<li><div class="rang entre"><div class="corps"><b>${esc(m.nom)}</b><br><small>${esc([m.par === 'role' ? 'Apporté par : ' + ((m.roles || []).map(nomRole).join(', ') || 'à préciser') : 'À fournir par l’équipe', m.ou && 'Où : ' + m.ou, +m.cout ? m.cout + ' €' : '', (m.scenes || []).length && 'Scènes ' + m.scenes.map((s) => un(s)?.num).filter(Boolean).join(', '), prem && 'pour le ' + o.dCourt(prem.date)].filter(Boolean).join(' · '))}</small>${m.note ? `<p><small>${para(m.note)}</small></p>` : ''}</div><div><select aria-label="État de ${esc(m.nom)}" data-c="etatMat" data-quand="change" data-id="${esc(m.id)}">${options(ETATS, m.etat || 'trouver')}</select>${boutons(m)}</div></div></li>`; }).join('')}</ul>` : ''; }).join('')}` : vide('Rien à préparer pour l’instant', 'Costumes, accessoires, décors et matériel : où les trouver, qui les apporte et pour quel jour.'));
  },
  messages() {
    const C = A.d.candidats, der = (c) => A.d.messages.filter((m) => m.candidat === c.id).at(-1), nl = (c) => A.d.messages.filter((m) => m.candidat === c.id && m.de === 'candidat' && !m.lu).length;
    if (A.conv && cand(A.conv)) { const c = cand(A.conv); if (nl(c)) api.admin.lu(c.id).then(() => A.d.messages.forEach((m) => { if (m.candidat === c.id && m.de === 'candidat') m.lu = true; }), () => {});
      return `<button class="lien" data-a="conv">Toutes les conversations</button><h1>${esc(nom(c))}</h1>${fil(A.d.messages.filter((m) => m.candidat === c.id), 'admin')}<form data-f="repondre" class="pile"><label>Ton message<textarea id="reponse" name="texte" maxlength="2000" required></textarea></label><button class="bouton fort">Envoyer</button></form>`; }
    return tete('Messages', C.length ? '<button class="bouton fort" data-a="groupe">Écrire à un groupe</button>' : '') + (C.length ? `<ul class="liste">${[...C].sort((a, b) => ((der(b)?.le || '') > (der(a)?.le || '') ? 1 : -1)).map((c) => `<li><button class="lien" data-a="conv" data-id="${esc(c.id)}"><b>${esc(nom(c))}</b></button> ${nl(c) ? `<span class="pastille">${nl(c)}</span>` : ''}<br><small>${esc((der(c)?.texte || 'Aucun message').slice(0, 90))}</small></li>`).join('')}</ul>` : vide('Aucune conversation', 'Tu pourras écrire à une personne ou à toute l’équipe.'));
  },
  scenario() {
    const s = A.d.scenario, lus = A.d.candidats.filter((c) => c.statut === 'accepte');
    return tete('Scénario') + `<p>Seules les personnes acceptées qui ont signé leur engagement peuvent le lire, avec leur nom en filigrane.</p><form data-f="scenario" class="pile"><label>Texte complet<textarea id="texteAdmin" name="texte" style="min-height:46vh">${esc(s.texte)}</textarea></label><p class="doux">Une ligne qui commence par « Scène 1 » devient un titre.</p><label class="coche"><input type="checkbox" id="publie" name="publie" ${s.publie ? 'checked' : ''}><span>Le rendre visible à l’équipe</span></label><button class="bouton fort">Enregistrer</button></form>${lus.length ? `<h2>Qui l’a ouvert</h2><ul class="liste">${lus.map((c) => `<li>${esc(nom(c))} : ${c.lecture_le ? o.quand(c.lecture_le) : c.engage_le ? 'pas encore' : 'engagement pas encore signé'}</li>`).join('')}</ul>` : ''}`;
  },
  diapos() {
    const l = A.diapos;
    return tete('Présentation', '<button class="bouton fort" data-a="page">Ajouter une page</button>') + `<p>C’est ce qu’on voit en arrivant sur le site. La première page (titre et phrase d’accueil) se change dans les réglages, la dernière explique comment ça se passe.</p>${!l ? '<p>Chargement…</p>' : l.length ? `<ul class="vignettes">${l.map((d, i) => `<li class="${d.masquee ? 'cachee' : ''}">${d.src ? `<img src="${esc(d.src)}" alt="${esc(d.alt || '')}" loading="lazy">` : `<div class="page"><b>${esc(d.nom)}</b><small>${esc(d.texte || 'À écrire')}</small></div>`}<div class="rang entre"><small>${i + 1}${d.masquee ? ', masquée' : ''}</small><span class="rang">${d.src ? '' : `<button class="lien" data-a="page" data-id="${esc(d.id)}">Modifier</button>`}<button class="lien" data-a="diapoMasquer" data-id="${esc(d.id)}">${d.masquee ? 'Montrer' : 'Masquer'}</button>${i ? `<button class="lien" data-a="diapoAvant" data-i="${i}">Avancer</button>` : ''}<button class="lien" data-a="diapoEffacer" data-id="${esc(d.id)}">Effacer</button></span></div></li>`).join('')}</ul>` : vide('Aucune page', 'Le site montre seulement le titre et le déroulé.')}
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
    const r = reg(), c = (n, t, x = '') => `<label>${t}<input id="r-${n}" name="${n}" value="${esc(r[n])}" ${x}></label>`;
    return tete('Réglages', '<button class="bouton petit" data-a="sortirAdmin">Me déconnecter</button>') + `<div class="grille2"><form data-f="reglages" class="pile"><label class="coche"><input type="checkbox" id="r-ouvert" name="ouvert" ${r.ouvert ? 'checked' : ''}><span><b>Candidatures ouvertes</b></span></label>${c('titre', 'Titre du projet', 'required')}<label>Phrase d’accueil<textarea id="r-accroche" name="accroche">${esc(r.accroche)}</textarea></label>${c('mention', 'Mention sous le titre')}${c('responsable', 'Responsable (affiché sur le site)', 'required')}${c('auteur', 'Auteur du scénario (pour la mention ©)')}${c('etablissement', 'Établissement')}
<div class="duo">${c('minDispos', 'Dates demandées au minimum', 'type="number" min="0" max="60"')}${c('maxVoeux', 'Rôles au choix, au maximum', 'type="number" min="1" max="10"')}${c('fin', 'Dernière date de tournage', 'type="date" required')}${c('effacement', 'Date d’effacement des données', 'type="date" required')}</div>
<label>Règles, une par ligne<textarea id="r-regles" name="regles" style="min-height:260px">${esc(r.regles.join('\n'))}</textarea></label><label>Code de la classe, contenu dans le lien<input id="r-acces" name="acces" value="${esc(A.d.acces)}" pattern="[A-Za-z0-9\\-]{5,40}" title="5 caractères ou plus : lettres sans accent, chiffres, tirets" required></label><p class="doux">Si tu le changes, l’ancien lien et l’ancien QR code ne marchent plus.</p><button class="bouton fort">Enregistrer</button></form>
<div class="pile"><h2>Partager</h2>${api.demo ? '<p>Le QR code et le lien seront actifs quand le site sera en ligne.</p>' : ''}${dessinQR(lienPartage(A.d.acces))}<button class="bouton" data-a="lienAdmin">Copier le lien</button><h2>Remplir d’un coup</h2><p>Colle ici un fichier préparé : pages de présentation, rôles, scènes, jours et matériel. Ce qui existe déjà est mis à jour, rien n’est effacé.</p><button class="bouton" data-a="importer">Importer</button><h2>Sauvegarde</h2><p>Une copie complète, à garder en lieu sûr : elle contient des noms.</p><button class="bouton" data-a="exporter">Exporter</button><h2>Fin du projet</h2><p>Efface les candidatures, les dates et les messages de tout le monde.</p><button class="bouton danger" data-a="effacerTout">Effacer toutes les personnes</button></div></div>`;
  },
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
const ligneCandidats = (l) => l.map((c) => `<li><div class="rang entre"><div class="corps"><h3>${esc(nom(c))}</h3><p><small>${esc([c.classe, c.age === '18+' ? 'majeur' : '15 à 17 ans', o.nbOui(c.dispos) + ' dates sûres'].filter(Boolean).join(' · '))}</small></p><p>${c.voeux.map((v, i) => `${i + 1}. ${esc(nomRole(v))}`).join(', ')}</p></div><div class="rang">${c.decision ? `<span class="etiq fort">Prêt : ${o.STATUTS[c.decision].toLowerCase()}</span>` : `<span class="etiq ${c.statut === 'accepte' ? 'ok' : c.statut === 'refuse' ? 'non' : ''}">${o.STATUTS[c.statut]}</span>`}${c.statut === 'accepte' && !c.engage_le ? '<span class="etiq non">Pas encore signé</span>' : ''}<button class="bouton petit" data-a="voir" data-id="${esc(c.id)}">Ouvrir</button></div></div></li>`).join('') || '<li>Personne ne correspond.</li>';
changements.cherche = (el) => { A.cherche = el.value; const v = document.createElement('div'); v.innerHTML = vues.candidatures(); $('#lesCandidats').innerHTML = $('#lesCandidats', v).innerHTML; };
actions.filtre = (el) => { A.filtre = el.dataset.v; dessiner(); };
actions.voir = (el) => {
  const c = cand(el.dataset.id), dec = c.decision || (c.statut === 'attente' ? '' : c.statut), rs = c.decision ? c.decision_roles : c.roles;
  ouvrir(nom(c), `<dl><dt>Contrôle</dt><dd><b>${esc(c.controle)}</b> <small>(le même numéro s’affiche sur son téléphone)</small></dd><dt>Classe</dt><dd>${esc(c.classe) || 'Non précisée'}</dd><dt>Âge</dt><dd>${c.age === '18+' ? '18 ans ou plus' : '15 à 17 ans'}</dd><dt>Choix</dt><dd>${c.voeux.map(nomRole).map(esc).join(', ')}</dd><dt>Motivation</dt><dd>${para(c.motivation) || 'Rien écrit'}</dd><dt>Engagement</dt><dd>${c.engage_le ? 'Signé le ' + o.quand(c.engage_le) : 'Pas signé'}</dd></dl>
<details><summary>Disponibilités : ${o.nbOui(c.dispos)} dates sûres</summary>${grille(c.dispos, reg(), true)}</details>
<form data-f="fiche" data-id="${esc(c.id)}" class="pile encart"><label class="coche"><input type="checkbox" name="identite" id="k-id" ${c.identite ? 'checked' : ''}><span>Identité vérifiée en présentiel</span></label><label class="coche"><input type="checkbox" name="autorisation" id="k-au" ${c.autorisation ? 'checked' : ''}><span>Autorisation à l’image reçue, signée${c.age === '18+' ? '' : ' par les parents'}</span></label><label>Notes du casting <small>(toi seul les vois)</small><textarea name="notes" id="k-no">${esc(c.notes)}</textarea></label><button class="bouton">Enregistrer</button></form>
<form data-f="decision" data-id="${esc(c.id)}" class="pile encart"><h2>Réponse</h2><div class="puces">${[['accepte', 'Accepter'], ['refuse', 'Ne pas retenir']].map(([v, t]) => `<label><input type="radio" name="decision" value="${v}" ${dec === v ? 'checked' : ''} data-c="decision" data-quand="change">${t}</label>`).join('')}</div>
<fieldset id="k-roles" ${dec === 'accepte' ? '' : 'hidden'}><legend>Pour quel rôle ?</legend>${de('role').map((r) => { const t = tenants(r.id).filter((x) => x.id !== c.id); return `<label class="coche"><input type="checkbox" data-liste name="roles" value="${esc(r.id)}" ${rs.includes(r.id) || (!rs.length && c.voeux[0] === r.id) ? 'checked' : ''}><span>${esc(r.nom)}${t.length ? ` <small>(déjà : ${t.map((x) => esc(nom(x))).join(', ')})</small>` : ''}</span></label>`; }).join('')}</fieldset>
<label>Message<textarea name="mot" id="k-mot" maxlength="2000">${esc(c.decision_mot)}</textarea></label><button class="bouton fort">Préparer la réponse</button><p class="doux">Elle ne part que quand tu cliques sur « Envoyer » en haut de la page.</p></form>
<div class="rang"><button class="lien" data-a="conv" data-id="${esc(c.id)}">Lui écrire</button>${c.statut === 'accepte' ? `<button class="lien" data-a="imprimerAuto" data-id="${esc(c.id)}">Imprimer l’autorisation</button>` : ''}<button class="lien" data-a="nouveauCode" data-id="${esc(c.id)}">Code perdu</button><button class="lien" data-a="effacerCand" data-id="${esc(c.id)}">Supprimer</button></div>`);
};
changements.decision = (el) => { $('#k-roles').hidden = el.value !== 'accepte'; const t = $('#k-mot'), mots = { accepte: 'Bonne nouvelle, le rôle est pour toi ! Ouvre l’onglet « Candidature » pour lire et signer les règles de l’équipe.', refuse: 'Merci pour ta candidature et pour ton passage au casting. Elle n’est pas retenue pour ce rôle.' }; if (!t.value || Object.values(mots).includes(t.value)) t.value = mots[el.value]; };
envois.fiche = async (f) => { const { identite, autorisation, notes } = lire(f); await api.admin.candidat(f.dataset.id, { identite, autorisation, notes }); Object.assign(cand(f.dataset.id), { identite, autorisation, notes }); avis('Enregistré.'); };
envois.decision = async (f) => {
  const l = lire(f), k = lire($('[data-f=fiche]')), c = cand(f.dataset.id);
  if (!l.decision) return avis('Choisis une réponse.');
  if (l.decision === 'accepte' && !k.identite) return avis('Coche d’abord « Identité vérifiée en présentiel ».');
  if (l.decision === 'accepte' && !l.roles?.length) return avis('Choisis le rôle à donner.');
  const trop = l.decision === 'accepte' ? l.roles.filter((r) => tenants(r).filter((x) => x.id !== c.id).length >= (+un(r).places || 1)) : [];
  const faire = async () => { await api.admin.candidat(c.id, { identite: k.identite, autorisation: k.autorisation, notes: k.notes, decision: l.decision, decision_roles: l.decision === 'accepte' ? l.roles : [], decision_mot: l.mot }); fermer(); await apres('Réponse prête.'); };
  if (trop.length) confirmer('Rôle déjà donné', `${trop.map(nomRole).join(', ')} : toutes les places sont prises. Donner quand même ce rôle à ${nom(c)} ?`, 'Donner quand même', faire); else await faire();
};
actions.publier = () => { const l = A.d.candidats.filter((c) => c.decision); confirmer('Envoyer les réponses ?', l.map((c) => `${nom(c)} : ${o.STATUTS[c.decision].toLowerCase()}`).join(', ') + '. Chacun verra sa réponse tout de suite.', 'Envoyer', async () => { await api.admin.publier(l.map((c) => c.id)); await apres('Réponses envoyées. Pense à passer les rôles donnés en « Attribué ».'); }); };
actions.nouveauCode = (el) => confirmer('Donner un nouveau code ?', 'L’ancien code ne marchera plus. Donne le nouveau en main propre, à la bonne personne.', 'Créer un code', async () => { const k = await api.admin.nouveauCode(el.dataset.id); setTimeout(() => ouvrir('Nouveau code', `<p>Pour ${esc(nom(cand(el.dataset.id)))}. Il ne sera plus affiché ensuite.</p><p class="code">${esc(k)}</p>`)); });
actions.effacerCand = (el) => confirmer('Supprimer cette personne ?', 'Sa candidature, ses dates et ses messages sont effacés définitivement.', 'Supprimer', async () => { await api.admin.effacerCandidat(el.dataset.id); await apres('Supprimé.'); });
actions.imprimerAuto = (el) => { const c = cand(el.dataset.id); ouvrir('Autorisation', `<button class="bouton fort pasimprimer" data-a="imprimer">Imprimer</button>${papier(c, reg(), c.roles.map(nomRole).join(', '))}`); };

// ---------- Rôles, scènes, jours, matériel : un même formulaire ----------
const CHAMPS = {
  role: { t: 'Rôle', c: [['nom', 'Nom du rôle', 'texte', 1], ['genre', 'Type', o.GENRES], ['poids', 'Importance', o.POIDS], ['dispo', 'État affiché sur le site', o.DISPO], ['places', 'Nombre de personnes', 'nombre'], ['resume', 'Description publique, sans dévoiler l’histoire', 'long'], ['profil', 'Profil recherché', 'texte'], ['fiche', 'Fiche complète, pour la personne choisie seulement', 'long']] },
  scene: { t: 'Scène', c: [['num', 'Numéro', 'texte', 1], ['titre', 'Titre', 'texte', 1], ['lieu', 'Lieu', 'texte'], ['moment', 'Moment (jour, nuit, année…)', 'texte'], ['etat', 'État', o.TOURNAGE], ['roles', 'Rôles présents', 'role'], ['note', 'Raccords et notes, pour toi seul', 'long']] },
  jour: { t: 'Jour de tournage', c: [['date', 'Date', 'date', 1], ['debut', 'Début', 'time'], ['fin', 'Fin', 'time'], ['lieu', 'Lieu', 'texte'], ['adresse', 'Adresse et accès', 'texte'], ['statut', 'Statut', { propose: 'Proposé', confirme: 'Confirmé' }], ['scenes', 'Scènes', 'scene'], ['roles', 'Personnes en plus (technique…)', 'role'], ['info', 'Consignes pour tout le monde', 'long'], ['note', 'Notes, pour toi seul', 'long']] },
  materiel: { t: 'Affaire', c: [['nom', 'Quoi', 'texte', 1], ['cat', 'Catégorie', CATS], ['par', 'Qui l’apporte', { equipe: 'L’équipe', role: 'La personne qui joue le rôle' }], ['roles', 'Pour quels rôles', 'role'], ['ou', 'Où le trouver', 'texte'], ['cout', 'Prix en euros', 'nombre'], ['etat', 'État', ETATS], ['scenes', 'Pour quelles scènes', 'scene'], ['jours', 'Pour quels jours, en plus des scènes', 'jour'], ['note', 'Notes', 'long']] },
};
const titreDe = (x) => (x.type === 'scene' ? `${x.num} ${x.titre}` : x.type === 'jour' ? o.dCourt(x.date) : x.nom);
function editer(type, x) {
  const s = CHAMPS[type];
  ouvrir((x.id ? 'Modifier : ' : 'Ajouter : ') + s.t.toLowerCase(), `<form data-f="contenu" data-type="${type}" data-id="${esc(x.id || '')}" class="pile">${s.c.map(([k, t, g, ob]) => { const v = x[k], a = `name="${k}" id="x-${k}" ${ob ? 'required' : ''}`;
    if (typeof g === 'object') return `<label>${t}<select ${a}>${options(g, v ?? Object.keys(g)[0])}</select></label>`;
    if (g === 'long') return `<label>${t}<textarea ${a}>${esc(v)}</textarea></label>`;
    if (['role', 'scene', 'jour'].includes(g)) { const l = de(g); return `<fieldset><legend>${t}</legend>${l.length ? `<div class="puces">${l.map((y) => `<label><input type="checkbox" data-liste name="${k}" value="${esc(y.id)}" ${(v || []).includes(y.id) ? 'checked' : ''}>${esc(titreDe(y))}</label>`).join('')}</div>` : '<p class="doux">Rien à choisir pour l’instant.</p>'}</fieldset>`; }
    return `<label>${t}<input ${a} type="${{ texte: 'text', nombre: 'number' }[g] || g}" ${g === 'nombre' ? 'min="0" step="any"' : ''} value="${esc(v ?? (k === 'places' ? 1 : ''))}"></label>`; }).join('')}<div class="rang"><button class="bouton fort">Enregistrer</button>${x.id ? `<button type="button" class="bouton danger" data-a="effacerContenu" data-id="${esc(x.id)}">Supprimer</button>` : ''}</div></form>`);
}
actions.editer = (el) => { const x = el.dataset.id ? un(el.dataset.id) : {}; editer(x.type || el.dataset.type, x); };
actions.creerJour = (el) => editer('jour', { date: el.dataset.d, scenes: A.choix, lieu: un(A.choix[0])?.lieu, debut: '14:00', fin: '18:00', roles: de('role').filter((r) => r.genre === 'technique').map((r) => r.id) });
const donnees = ({ id, type, ordre, ...d }) => d;
const poser = (x) => api.admin.contenu(x.id, x.type, x.ordre, donnees(x));
envois.contenu = async (f) => { const { type, id } = f.dataset, a = id ? un(id) : { id: nouvelId(), type, ordre: Math.max(-1, ...de(type).map((x) => x.ordre)) + 1 }; await poser({ ...a, ...lire(f) }); fermer(); await apres('Enregistré.'); };
actions.effacerContenu = (el) => { const x = un(el.dataset.id); confirmer('Supprimer ?', `« ${titreDe(x)} » sera effacé définitivement.`, 'Supprimer', async () => { await api.admin.effacerContenu(x.id); await apres('Supprimé.'); }); };
actions.avancer = async (el) => { const x = un(el.dataset.id), l = de(x.type), i = l.indexOf(x); if (!i) return; l.splice(i, 1); l.splice(i - 1, 0, x); for (const [n, y] of l.entries()) if (y.ordre !== n) await poser({ ...y, ordre: n }); await rafraichir(); };
changements.etatScene = changements.etatMat = async (el) => { try { await poser({ ...un(el.dataset.id), etat: el.value }); await apres(); } catch (e) { avis(o.message(e)); } };
changements.etatRole = async (el) => { try { await poser({ ...un(el.dataset.id), dispo: el.value }); await apres(); } catch (e) { avis(o.message(e)); } };
changements.jourMat = (el) => { A.jourMat = el.value; dessiner(); };
actions.choixScene = (el) => { const id = el.dataset.id; A.choix = A.choix.includes(id) ? A.choix.filter((x) => x !== id) : [...A.choix, id]; dessiner(); };
actions.feuille = (el) => {
  const j = un(el.dataset.id), rs = [...o.rolesDuJour(j, de('scene'))], sc = de('scene').filter((s) => (j.scenes || []).includes(s.id));
  ouvrir(o.dLong(j.date), `<div class="rang pasimprimer"><button class="bouton fort" data-a="imprimer">Imprimer</button><button class="bouton" data-a="rappel" data-id="${esc(j.id)}">Envoyer un rappel</button></div><h1>${esc(reg().titre)}</h1><p><b>${o.dLong(j.date)}</b>, ${esc([[j.debut, j.fin].filter(Boolean).join(' à '), j.lieu, j.adresse].filter(Boolean).join(', '))}</p>${j.info ? `<p>${para(j.info)}</p>` : ''}
<h2>Scènes</h2>${sc.length ? `<ul class="liste">${sc.map((s) => `<li><b>${esc(s.num)}</b> ${esc(s.titre)} <small>${esc([s.lieu, s.moment].filter(Boolean).join(', '))}</small>${s.note ? `<br><small>${para(s.note)}</small>` : ''}</li>`).join('')}</ul>` : '<p>Aucune scène choisie.</p>'}
<h2>Personnes</h2><table><thead><tr><th>Rôle</th><th>Qui</th><th>Présence</th></tr></thead><tbody>${rs.map((r) => { const t = tenants(r); return t.length ? t.map((c) => `<tr><td>${esc(nomRole(r))}</td><td>${esc(nom(c))}${c.autorisation ? '' : '<br><small>autorisation manquante</small>'}</td><td>${{ oui: 'Confirmée', non: 'Absent' }[c.presences[j.id]] || 'Sans réponse'}</td></tr>`).join('') : `<tr><td>${esc(nomRole(r))}</td><td>À distribuer</td><td></td></tr>`; }).join('')}</tbody></table>
<h2>À préparer</h2>${listeMat(o.materielDuJour(j, de('scene'), de('materiel')))}${j.note ? `<h2>Notes</h2><p>${para(j.note)}</p>` : ''}`);
};
actions.rappel = (el) => { const j = un(el.dataset.id), l = attendus([...o.rolesDuJour(j, de('scene'))]).filter((c) => c.statut === 'accepte'); if (!l.length) return avis('Personne n’est encore attendu ce jour-là.'); ecrireA(l.map((c) => c.id), `Rappel : tournage ${o.dLong(j.date).toLowerCase()}${j.debut ? ' à ' + j.debut : ''}${j.lieu ? ', ' + j.lieu : ''}. Confirme ta présence dans ton calendrier et regarde ce que tu dois apporter.`); };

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
actions.page = (el) => { const d = (A.diapos || []).find((x) => x.id === el.dataset.id) || {}; ouvrir(d.id ? 'Modifier la page' : 'Ajouter une page', `<form data-f="page" data-id="${esc(d.id || '')}" class="pile"><label>Grand titre<input id="p-nom" name="nom" value="${esc(d.nom)}" required></label><label>Sous-titre<input id="p-titre" name="titre" value="${esc(d.titre)}"></label><label>Texte<textarea id="p-texte" name="texte" style="min-height:220px">${esc(d.texte)}</textarea></label><label class="coche"><input type="checkbox" id="p-vu" name="visible" ${d.id && d.masquee ? '' : 'checked'}><span>Visible sur le site</span></label><button class="bouton fort">Enregistrer</button></form>`); };
envois.page = async (f) => { const { visible, ...l } = lire(f), d = A.diapos.find((x) => x.id === f.dataset.id) || { id: nouvelId(), ordre: Math.max(-1, ...A.diapos.map((x) => x.ordre)) + 1 }; await poserDiapo({ ...d, ...l, masquee: !visible }, d.ordre); fermer(); relireDiapos(); avis('Page enregistrée.'); };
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
actions.diapoEffacer = (el) => confirmer('Effacer cette diapositive ?', 'Tu pourras la remettre depuis ton PowerPoint.', 'Effacer', async () => { await api.admin.effacerContenu(el.dataset.id); relireDiapos(); });
envois.reglages = async (f) => { const { acces, regles, ...r } = lire(f); await api.admin.reglages({ ...A.d.visible, ...r, minDispos: +r.minDispos || 0, maxVoeux: +r.maxVoeux || 1, regles: regles.split('\n').map((x) => x.trim()).filter(Boolean) }, acces); await apres('Réglages enregistrés.'); };
actions.lienAdmin = () => (api.demo ? avis('Le lien à partager existera une fois le site en ligne.') : copier(lienPartage(A.d.acces), 'Lien copié.'));
actions.exporter = () => { const t = JSON.stringify({ format: 'casting-1', le: new Date().toISOString(), ...A.d }, null, 1); if (api.demo) ouvrir('Sauvegarde', `<textarea readonly style="min-height:50vh">${esc(t)}</textarea>`); else o.telecharger(`sauvegarde-casting-${o.aujourdhui()}.json`, t, 'application/json'); };
actions.importer = () => ouvrir('Importer', '<form data-f="importer" class="pile"><label>Choisir le fichier<input id="i-fichier" type="file" accept=".json,application/json" data-c="lireImport" data-quand="change"></label><label>Ou coller son contenu<textarea id="i-texte" name="texte" style="min-height:240px" spellcheck="false" required></textarea></label><button class="bouton fort">Importer</button></form>');
changements.lireImport = async (el) => { if (el.files[0]) $('#i-texte').value = await el.files[0].text(); };
envois.importer = async (f) => {
  let j; try { j = JSON.parse(lire(f).texte); } catch { return avis('Ce texte n’est pas un fichier d’import valable.'); }
  const l = (j.contenus || []).filter((x) => x && (CHAMPS[x.type] || x.type === 'diapo') && typeof x.id === 'string' && x.id);
  if (!l.length && typeof j.scenario?.texte !== 'string') return avis('Rien à importer dans ce fichier.');
  for (const [i, x] of l.entries()) await poser({ ...x, ordre: x.ordre ?? i });
  // L'import ne rend jamais visible un scénario caché : c'est l'administrateur qui publie
  if (typeof j.scenario?.texte === 'string') await api.admin.scenario(j.scenario.texte, A.d.scenario.publie);
  A.diapos = S.diapos = null; fermer(); await apres(`${l.length} élément${l.length > 1 ? 's' : ''} importé${l.length > 1 ? 's' : ''}.`);
};
actions.effacerTout = () => confirmer('Effacer toutes les personnes ?', 'Les candidatures, les dates, les engagements et les messages de tout le monde disparaissent définitivement. Les rôles, les scènes et le planning restent.', 'Tout effacer', async () => { await api.admin.effacerTous(); await apres('Toutes les données personnelles sont effacées.'); });
