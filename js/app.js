// Le site vu par les participants. L'administration est dans admin.js.
import { CONFIG } from '../config.js';
import * as o from './outils.js';
import { actions, envois, changements, lire, avis, ouvrir, fermer, confirmer, copier, I, outilsDispos, D, calendrierMois, legende, ligneReglage, interrupteur } from './ui.js';
import { decouper } from './scenario.js';
import qrcode from './qrcode.js';
import { ouvrirAdmin, dessinerAdmin, fermerAdmin, changerMois } from './admin.js';

const { $, esc, para, stock, CATS, ETATS } = o;
export const { api } = await import(CONFIG.url && CONFIG.cle ? './serveur.js' : './demo.js');

export const S = { acces: stock.lire('acces'), code: stock.lire('code'), pub: null, moi: null, vue: 'accueil', diapos: null, admin: false, panne: null, type: null, tri: {}, ouvert: null, mois: null };
const reg = () => o.reglagesDe(S.moi?.reglages || S.pub?.reglages);
const roles = () => S.moi?.roles || S.pub?.roles || [];
const nomRole = (id) => [...roles(), ...(S.moi?.mesRoles || [])].find((r) => r.id === id)?.nom || 'Rôle non publié';
const nonLus = () => (S.moi?.messages || []).filter((m) => m.de === 'admin' && !m.lu).length;

// ---------- Préférences de l'appareil ----------
const pref = () => stock.lire('pref', {});
function appliquerPref() {
  const p = pref(), h = document.documentElement;
  h.dataset.theme = p.theme || 'light';
  p.taille ? h.dataset.taille = p.taille : delete h.dataset.taille;
}

// ---------- Liens : le code de la classe est dans l'adresse, après le # ----------
function lireAdresse() {
  const h = location.hash.slice(1), m = h.match(/^c=([\w-]+)$/);
  if (m) { S.acces = m[1]; stock.mettre('acces', S.acces); history.replaceState(null, '', location.pathname + location.search); return; }
  if (/^[a-z]+$/.test(h)) S.vue = h;
}
export const lienPartage = (acces) => location.origin + location.pathname.replace(/index\.html$/, '') + '#c=' + acces;
export const dessinQR = (t) => { const q = qrcode(0, 'M'); q.addData(t); q.make(); return `<div class="qr" role="img" aria-label="QR code du site">${q.createSvgTag({ cellSize: 4, margin: 0, scalable: true })}</div>`; };

// ---------- Données ----------
async function charger() {
  S.panne = null;
  try {
    if (S.code) { try { S.moi = await api.espace(S.code); } catch (e) { if (e.code !== 'code_inconnu') throw e; S.code = null; S.moi = null; stock.mettre('code', null); avis('Cet espace n’existe plus.'); } }
    if (api.demo && !S.acces) S.acces = 'ESSAI';
    if (S.acces) { try { S.pub = await api.accueil(S.acces); } catch (e) { if (e.code !== 'acces_refuse') throw e; S.pub = null; S.acces = null; stock.mettre('acces', null); if (!S.moi) avis(o.message(e)); } }
  } catch (e) { S.panne = e; }
}
export async function recharger() { await charger(); dessiner(); }

async function veiller() {
  if (document.hidden || S.admin || !S.code || !S.moi) return;
  const avant = JSON.stringify(S.moi), n = nonLus();
  try { S.moi = await api.espace(S.code); } catch { return; }
  if (JSON.stringify(S.moi) === avant) return;
  if (nonLus() > n) prevenir();
  const a = document.activeElement;
  if (a?.matches?.('input,textarea,select') || $('#boite').open || S.vue === 'candidature' || S.vue === 'scenario') onglets(); else dessiner();
}
function prevenir() {
  avis('Tu as un nouveau message.');
  if (pref().notif && window.Notification?.permission === 'granted') navigator.serviceWorker?.ready.then((r) => r.showNotification(reg().titre, { body: 'Tu as un nouveau message.', icon: 'icones/icone-192.png', tag: 'message' })).catch(() => {});
}

// ---------- Navigation ----------
const ongletsDispo = () => {
  if (!S.pub && !S.moi) return [];
  const m = S.moi, r = [['accueil', m ? 'Mon espace' : 'Accueil', m ? I.moi : I.accueil]];
  if (m?.membre) r.push(['role', m.technique ? 'Mon poste' : 'Mon rôle', I.roles], ['calendrier', 'Calendrier', I.calendrier], ...(m.technique ? [['technique', 'Technique', I.technique]] : []), ['scenario', 'Scénario', I.scenario]);
  else r.push(...(m ? [['candidature', 'Candidature', I.scenario]] : []), ['calendrier', 'Calendrier', I.calendrier]);
  if (m) r.push(['messages', 'Messages', I.messages]);
  return r;
};
function onglets() {
  const n = nonLus();
  $('#onglets').innerHTML = S.vue === 'presentation' ? '' : ongletsDispo().map(([k, t, i]) => `<button data-a="aller" data-v="${k}" ${(['postuler', ...(S.moi ? [] : ['candidature'])].includes(S.vue) ? 'accueil' : S.vue) === k ? 'aria-current="page"' : ''}>${i}<span>${t}</span>${k === 'messages' && n ? `<span class="pastille" aria-label="${n} non lus">${n}</span>` : ''}</button>`).join('');
  try { n ? navigator.setAppBadge?.(n) : navigator.clearAppBadge?.(); } catch { /* non géré */ }
}
export function aller(v) {
  S.vue = v; S.admin = false; S.mois = null; fermer();
  try { history.pushState(null, '', '#' + v); } catch { /* cadre fermé */ }
  dessiner(); scrollTo(0, 0); $('#page').focus({ preventScroll: true });
}
actions.aller = async (el) => { if (S.admin) { fermerAdmin(); await charger(); } if (S.vue === 'accueil') S.type = null; aller(el.dataset.v); };
addEventListener('popstate', () => { if (S.admin) return; lireAdresse(); dessiner(); });
addEventListener('hashchange', () => { if (/^#c=/.test(location.hash)) { lireAdresse(); recharger(); } });

function entete() {
  const r = reg(), e = $('#entete');
  document.title = S.pub || S.moi || S.admin ? r.titre : 'Casting du court métrage';
  e.innerHTML = S.vue === 'presentation' && !S.admin ? '' : `<button class="nom" data-a="aller" data-v="accueil">${esc(S.pub || S.moi || S.admin ? r.titre : 'Casting')}</button><button class="rond" data-a="aller" data-v="reglages" aria-label="Réglages">${I.reglages}</button>`;
  const d = $('#essai'); d.hidden = !api.demo;
  if (api.demo) d.innerHTML = `<div class="rang"><span><b>Version d’essai,</b> avec des exemples fictifs.</span><span>Voir le site comme :</span>${[['candidat', 'Candidat'], ['acteur', 'Acteur retenu'], ['admin', 'Réalisateur']].map(([k, t]) => `<button data-a="vueEssai" data-v="${k}" aria-pressed="${(S.admin ? 'admin' : S.code && S.code === api.codeActeur() ? 'acteur' : 'candidat') === k}">${t}</button>`).join('')}<button data-a="exemples">Remettre les exemples</button><button data-a="vider">Tout vider</button></div>`;
}

export function dessiner() {
  entete();
  if (S.admin) { $('#onglets').innerHTML = ''; return dessinerAdmin(); }
  const p = $('#page');
  if (S.panne) { onglets(); p.innerHTML = `<section class="bande pile"><h1>Le site ne répond pas</h1><p>${esc(o.message(S.panne))}</p><button class="bouton fort" data-a="reessayer">Réessayer</button></section>`; return; }
  if (!S.pub && !S.moi && S.vue !== 'reglages') { onglets(); p.innerHTML = porte(); return; }
  if (!vues[S.vue] || (['role', 'scenario', 'technique'].includes(S.vue) && !S.moi?.membre) || (S.vue === 'messages' && !S.moi) || (S.vue === 'technique' && !S.moi.technique)) S.vue = 'accueil';
  p.innerHTML = vues[S.vue](); onglets(); apres[S.vue]?.();
}
actions.reessayer = recharger;
actions.exemples = async () => { api.exemples(); S.code = S.moi = S.diapos = null; await charger(); avis('Les exemples sont en place.'); if (S.admin) await ouvrirAdmin(); else aller('accueil'); };
actions.vider = async () => { api.vider(); S.code = S.moi = S.diapos = null; await charger(); if (S.admin) await ouvrirAdmin(); else aller('accueil'); };
actions.admin = () => ouvrirAdmin();
actions.vueEssai = async (el) => {
  const v = el.dataset.v; if (v === 'admin') return ouvrirAdmin();
  const c = v === 'acteur' ? api.codeActeur() : stock.lire('monCode');
  if (v === 'acteur' && !c) return avis('Aucun acteur n’est encore retenu. Accepte une candidature, ou remets les exemples.');
  fermerAdmin(); S.code = c; S.moi = null; stock.mettre('code', c); await charger(); aller('accueil');
};

const porte = () => `<section class="bande affiche pile"><h1>Accès sur invitation</h1><p>Ouvre le lien ou scanne le QR code transmis par le réalisateur. Si tu as déjà déposé une candidature, saisis ton code personnel.</p>
<button class="bouton fort" data-a="retrouver">Saisir mon code personnel</button></section>`;

// ---------- Pages ----------
const etat = () => {
  const m = S.moi?.moi;
  if (!m) return 0;
  return S.moi.membre ? 4 : m.statut === 'accepte' ? 3 : m.statut === 'refuse' ? -1 : 2;
};
const etapes = () => {
  const n = etat(), ici = { 0: 0, 2: 1, '-1': 2, 3: 3, 4: 4 }[n];
  return `<ol class="etapes">${[['Candidature', 'Tu choisis un rôle ou un poste technique, puis tu indiques ton identité et tes disponibilités.'], ['Audition', 'Tu passes une audition en présence du réalisateur, qui vérifie aussi ton identité.'], ['Réponse', 'La décision t’est envoyée dans la messagerie du site.'], ['Engagement', 'Si ta candidature est retenue, tu lis et tu signes les règles de l’équipe.'], ['Tournage', 'Tu accèdes au scénario complet, à ta fiche et aux dates de tournage.']]
    .map(([t, d], i) => `<li class="${n && i < ici ? 'fait' : i === ici ? 'ici' : ''}"><b>${t}</b><span class="doux">${d}</span></li>`).join('')}</ol>`;
};
const boutonAccueil = () => ({ 0: reg().ouvert ? ['postuler', 'Postuler'] : null, 2: ['candidature', 'Consulter ma candidature'], '-1': ['messages', 'Lire la réponse'], 3: ['candidature', 'Signer mon engagement'], 4: ['calendrier', 'Consulter le calendrier'] }[etat()]);

// Texte d'une page de présentation : un tiret en début de ligne fait une liste, « Intitulé : suite » met l'intitulé en valeur
const prose = (t) => String(t || '').split(/\n{2,}/).map((b) => {
  const l = b.split('\n');
  if (!l.every((x) => /^- /.test(x))) return `<p>${para(b)}</p>`;
  return `<ul class="points">${l.map((x) => { const m = x.slice(2).match(/^(.{1,40}?) : (.+)$/); return `<li>${m ? `<b>${esc(m[1])}</b><span>${esc(m[2].charAt(0).toUpperCase() + m[2].slice(1))}</span>` : `<span>${esc(x.slice(2))}</span>`}</li>`; }).join('')}</ul>`;
}).join('');
const pageTexte = (d) => `<div class="${d.image ? 'avecphoto' : ''}"><div class="dit"><h1>${esc(d.nom)}</h1>${d.titre ? `<h2>${esc(d.titre)}</h2>` : ''}${prose(d.texte)}</div>${d.image ? `<figure><img src="${esc(d.image)}" alt="${esc(d.alt || d.nom)}">${d.credit ? `<figcaption>Photo : ${esc(d.credit)}</figcaption>` : ''}</figure>` : ''}</div>`;

const vues = {
  presentation() {
    const r = reg(), l = S.diapos || [];
    return `<section class="projection"><div class="tete"><b>${esc(r.titre)}</b><button class="bouton petit" data-a="finPresentation">Passer</button></div><div class="avance"><i></i></div>
<div class="bobine" tabindex="0" aria-label="Présentation du projet">
<div><h1>${esc(r.titre)}</h1><p>${esc(r.accroche)}</p>${r.mention ? `<p class="fait">${esc(r.mention)}</p>` : ''}</div>
${l.map((d, i) => (d.src ? `<div class="image"><button data-a="agrandir" data-i="${i}" aria-label="Agrandir la diapositive ${i + 1}"><img src="${esc(d.src)}" alt="${esc(d.alt || 'Diapositive ' + (i + 1))}" loading="lazy"></button></div>` : pageTexte(d))).join('')}
<div><h1>Comment participer</h1>${etapes()}<button class="bouton fort" data-a="finPresentation">Entrer sur le site</button></div></div>
<div class="pied"><button class="bouton petit" data-a="diapo" data-s="-1">Précédent</button><span id="compteur" class="doux" aria-live="polite"></span><button class="bouton petit" data-a="diapo" data-s="1">Suivant</button></div></section>`;
  },
  accueil() {
    const r = reg(), b = boutonAccueil(), m = S.moi?.moi, j = S.moi?.membre && S.moi.jours.find((x) => x.date >= o.aujourdhui());
    return `<section class="bande affiche pile"><h1>${m ? 'Bonjour ' + esc(m.prenom) : esc(r.titre)}</h1>${!m && r.mention ? `<p class="fait">${esc(r.mention)}</p>` : ''}<p>${m ? { 2: 'Ta candidature est enregistrée. La réponse te sera envoyée ici, après l’audition.', '-1': 'Le réalisateur a répondu à ta candidature.', 3: 'Ta candidature est retenue. Il te reste à signer les règles de l’équipe.', 4: j ? `Prochain tournage : ${o.dLong(j.date).toLowerCase()}${j.debut ? ' à ' + j.debut : ''}.` : 'Tu fais partie de l’équipe. Les dates de tournage seront bientôt fixées.' }[etat()] : esc(r.accroche)}</p>
<div class="rang">${b ? `<button class="bouton fort grand" data-a="aller" data-v="${b[0]}">${b[1]}</button>` : '<p><b>Les candidatures ne sont pas encore ouvertes.</b></p>'}<button class="bouton grand" data-a="aller" data-v="presentation">Voir la présentation</button></div>${m ? '' : '<button class="lien" data-a="retrouver">J’ai déjà déposé une candidature</button>'}</section>
${m ? resumeEspace() : ''}<section class="bande plan"><h2>${m ? 'Mon parcours' : 'Comment participer'}</h2>${etapes()}</section>
<section class="bande"><div class="grille2"><div><h2>Un engagement réel</h2><p>Chaque absence bloque le tournage de toute l’équipe. Ne dépose une candidature que si tu peux aller au bout du projet.</p><button class="lien" data-a="aller" data-v="infos">Lire les règles de l’équipe</button></div><div><h2>Tes informations</h2><p>${infosCourtes(r)}</p></div></div></section>`;
  },
  postuler() {
    const r = reg(), n = (g) => roles().filter((x) => (x.genre || 'acteur') === g && x.dispo !== 'attribue').length, dit = (k, un_) => (k ? `${k} ${un_}${k > 1 ? 's' : ''} encore ouvert${k > 1 ? 's' : ''}` : 'Liste à venir');
    if (S.moi) return `<section class="bande pile"><h1>Candidature déjà déposée</h1><button class="bouton fort" data-a="aller" data-v="candidature">La consulter</button></section>`;
    if (!r.ouvert) return ferme();
    if (!S.type) return `<section class="bande pile"><h1>Postuler</h1><p>Quel type de candidature veux-tu déposer ?</p><div class="grille2 portes"><button data-a="type" data-v="acteur"><b>Un rôle</b><span>Jouer à l’écran : rôle principal, rôle secondaire ou figurant.</span><small>${dit(n('acteur'), 'rôle')}</small></button><button data-a="type" data-v="technique"><b>Un poste technique</b><span>Travailler sur le tournage : image, son, lumière, costumes, maquillage ou décor.</span><small>${dit(n('technique'), 'poste')}</small></button></div></section>`;
    return choixRoles(r);
  },
  candidature() {
    if (S.moi) return dossier();
    const r = reg(), b = brouillon();
    if (!r.ouvert) return ferme();
    if (!b.voeux.length) return vues.postuler();
    return `<section class="bande"><form data-f="postuler" class="pile" style="max-width:760px" novalidate><h1>Ma candidature</h1>
<h2>Mes choix, par ordre de préférence</h2><ul class="liste">${b.voeux.map((v, i) => `<li><div class="rang entre"><span><b>${i + 1}.</b> ${esc(nomRole(v))}</span><span class="rang">${i ? `<button type="button" class="lien" data-a="monter" data-i="${i}">Monter</button>` : ''}<button type="button" class="lien" data-a="choisir" data-id="${esc(v)}">Retirer</button></span></div></li>`).join('')}</ul>
<button type="button" class="lien" data-a="aller" data-v="postuler">Ajouter ou modifier un choix</button>
<h2>Identité</h2><p>Indique ton vrai prénom et ton vrai nom : ils sont vérifiés à l’audition.</p>
<div class="duo"><label>Prénom<input id="prenom" name="prenom" autocomplete="given-name" maxlength="60" value="${esc(b.prenom)}" data-c="brouillon"></label><label>Nom<input id="nom" name="nom" autocomplete="family-name" maxlength="60" value="${esc(b.nom)}" data-c="brouillon"></label><label>Classe<input id="classe" name="classe" maxlength="40" value="${esc(b.classe)}" data-c="brouillon"></label></div>
<fieldset><legend>Âge</legend><div class="puces">${[['-15', 'Moins de 15 ans'], ['15-17', '15 à 17 ans'], ['18+', '18 ans ou plus']].map(([v, t]) => `<label><input type="radio" name="age" value="${v}" ${b.age === v ? 'checked' : ''} data-c="brouillon" data-quand="change">${t}</label>`).join('')}</div></fieldset>
<p id="jeune" class="encart vif" ${b.age === '-15' ? '' : 'hidden'}>Avant 15 ans, un parent doit donner son accord avant toute inscription en ligne. N’envoie rien ici et parles-en directement au réalisateur.</p>
<label>Motivation <small>(facultatif)</small><textarea id="motivation" name="motivation" maxlength="1500" data-c="brouillon">${esc(b.motivation)}</textarea></label>
<h2>Disponibilités</h2><p>Les tournages auront lieu les mercredis, samedis et dimanches, jusqu’au ${o.dJM(r.fin)}. Un rôle principal demande plus de dates qu’une figuration.</p>${outilsDispos(b.dispos, r)}
<h2>Règles de l’équipe</h2><ul>${r.regles.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
<label class="coche"><input type="checkbox" id="accord" name="accord"><span>J’ai lu et j’accepte ces règles. Si ma candidature est retenue, je m’engage à aller au bout du projet.</span></label>
<p class="doux">${infosCourtes(r)}</p><button class="bouton fort">Envoyer ma candidature</button></form></section>`;
  },
  messages() {
    const l = S.moi.messages;
    return `<section class="bande" style="max-width:900px"><h1>Messages</h1><p class="doux">Conversation privée avec le réalisateur.</p>${l.length ? fil(l, 'candidat') : `<div class="vide"><p>Aucun message. La réponse à ta candidature arrivera ici.</p></div><br>`}
<form data-f="ecrire" class="pile"><label>Ton message<textarea id="texte" name="texte" maxlength="2000" required></textarea></label><button class="bouton fort">Envoyer</button></form></section>`;
  },
  role() {
    const m = S.moi, mat = m.materiel.filter((x) => x.par === 'role' && (x.roles || []).some((r) => m.moi.roles.includes(r)));
    return `<section class="bande pile">${m.mesRoles.map((r) => `<h1>${esc(r.nom)}</h1><p><span class="etiq fort">${o.GENRES[r.genre] || ''}</span> <span class="etiq">${o.POIDS[r.poids] || ''}</span></p><p>${para(r.resume)}</p>${r.fiche ? `<h2>La fiche</h2><p>${para(r.fiche)}</p>` : ''}`).join('') || '<h1>Mon rôle</h1><p>Il sera précisé prochainement.</p>'}</section>
<section class="bande plan"><div class="grille2"><div><h2>${m.technique ? 'Scènes du film' : 'Mes scènes'}</h2>${m.scenes.length ? `<ul class="liste">${m.scenes.map((s) => `<li><b>${esc(o.nomScene(s))}</b><br><small>${esc(o.ouScene(s))}</small> <span class="etiq ${s.etat === 'faite' ? 'ok' : ''}">${o.TOURNAGE[s.etat] || 'À tourner'}</span></li>`).join('')}</ul>` : '<p>Le découpage sera publié avec le scénario.</p>'}</div>
<div><h2>À apporter</h2>${mat.length ? `<ul class="liste">${mat.map((x) => `<li>${esc(x.nom)}</li>`).join('')}</ul>` : '<p>Rien à prévoir pour l’instant.</p>'}<h2>Autorisation à l’image</h2><p>${m.moi.autorisation ? '<span class="etiq ok">Reçue</span>' : 'Le réalisateur te remettra un document à faire signer avant le premier jour de tournage.'}</p></div></div></section>`;
  },
  calendrier() {
    if (!S.moi?.membre) return calendrierCandidat();
    const m = S.moi, t = o.aujourdhui(), a = m.jours.filter((j) => j.date >= t), p = m.jours.filter((j) => j.date < t);
    const ligne = (j) => { const rep = m.moi.presences[j.id], mat = o.materielDuJour(j, m.scenes, m.materiel).filter((x) => x.par === 'role'), sc = m.scenes.filter((s) => (j.scenes || []).includes(s.id));
      return `<li id="jour-${esc(j.date)}"><div class="rang entre"><div class="corps"><h3>${o.dLong(j.date)}</h3><p>${esc([j.debut, j.fin].filter(Boolean).join(' à '))}${j.lieu ? ', ' + esc(j.lieu) : ''}${j.adresse ? `<br>${esc(j.adresse)}` : ''}</p><span class="etiq ${j.statut === 'confirme' ? 'ok' : ''}">${j.statut === 'confirme' ? 'Confirmé' : 'Date proposée'}</span>
${sc.length ? `<p>Scènes : ${sc.map((s) => esc([s.num, s.titre].filter(Boolean).join(' '))).join(', ')}</p>` : ''}${mat.length ? `<p><b>À apporter :</b> ${mat.map((x) => esc(x.nom)).join(', ')}</p>` : ''}${j.info ? `<p>${para(j.info)}</p>` : ''}</div>
${j.date >= t ? `<div class="puces" role="group" aria-label="Ta présence">${[['oui', 'Présence confirmée'], ['non', 'Indisponible']].map(([v, x]) => `<button data-a="presence" data-id="${esc(j.id)}" data-v="${v}" aria-pressed="${rep === v}">${x}</button>`).join('')}</div>` : ''}</div></li>`; };
    return `<section class="bande pile"><div class="rang entre"><h1>Calendrier de tournage</h1>${a.length ? '<button class="bouton petit" data-a="agenda">Ajouter à mon agenda</button>' : ''}</div>
${cal(Object.fromEntries(m.jours.map((j) => [j.date, { type: j.statut === 'confirme' ? 'tournage' : 'propose', texte: [j.debut, j.lieu].filter(Boolean).join(' ') || 'Tournage', action: 'voirJour' }])), m.jours.at(-1)?.date)}${legende([['tournage', 'Tournage confirmé'], ['propose', 'Date proposée']])}
${a.length ? `<h2>Prochains jours</h2><ul class="liste">${a.map(ligne).join('')}</ul>` : '<p>Aucune date n’est encore fixée.</p>'}${p.length ? `<details><summary>Jours passés (${p.length})</summary><ul class="liste">${p.map(ligne).join('')}</ul></details>` : ''}</section>
<section class="bande plan pile"><h2>Mes disponibilités</h2><p>Signale tout changement sans attendre : les dates de tournage en dépendent.</p><button class="bouton" data-a="modifierDispos">Modifier mes dates</button></section>`;
  },
  technique() {
    const m = S.moi, t = o.aujourdhui(), l = m.jours.filter((j) => j.date >= t);
    return `<section class="bande pile"><h1>Technique</h1>${l.length ? l.map((j) => `<h2>${o.dLong(j.date)}</h2><p class="doux">${esc([j.lieu, j.debut].filter(Boolean).join(', '))}</p>${listeMat(o.materielDuJour(j, m.scenes, m.materiel))}`).join('') : `<div class="vide"><h2>Rien à préparer pour l’instant</h2><p>Costumes, accessoires et matériel apparaîtront ici, jour par jour.</p></div>`}</section>`;
  },
  scenario: () => `<section class="bande pile"><h1>Le scénario</h1><p class="doux">Document confidentiel, marqué à ton nom. Toute copie ou diffusion est interdite.</p>${S.moi.scenarioPret && !S.moi.technique && S.moi.scenes.length ? `<div class="puces" role="group" aria-label="Affichage">${[['', 'Scénario complet'], ['1', 'Mes scènes seulement']].map(([k, t]) => `<button data-a="mesScenes" data-v="${k}" aria-pressed="${(S.mesScenes || '') === k}">${t}</button>`).join('')}</div>` : ''}<div id="texteScenario"><p class="attente">Chargement…</p></div></section>`,
  infos: () => `<section class="bande pile" style="max-width:900px"><h1>Règles de l’équipe</h1>${texteInfos()}</section>`,
  reglages() {
    const p = pref(), L = ligneReglage, bt = (a, t, x = '') => `<button class="bouton petit" data-a="${a}" ${x}>${t}</button>`, install = matchMedia('(display-mode: standalone)').matches;
    const choix = (n, v, l, nom) => `<select data-c="pref" data-quand="change" name="${n}" aria-label="${nom}">${l.map(([k, t]) => `<option value="${k}" ${(v || '') === k ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
    return `<section class="bande pile etroit"><h1>Réglages</h1>
<h2>Affichage</h2><ul class="reglages">${L('Apparence', 'Fond blanc ou fond sombre.', choix('theme', p.theme, [['', 'Claire'], ['dark', 'Sombre']], 'Apparence'))}${L('Taille du texte', 'Agrandit tous les textes du site.', choix('taille', p.taille, [['', 'Normale'], ['grand', 'Grande']], 'Taille du texte'))}</ul>
<h2>Notifications</h2><ul class="reglages">${L('Nouveau message', 'Affiche une alerte quand le réalisateur t’écrit. Le site doit rester ouvert, même en arrière-plan.', interrupteur('Nouveau message', p.notif, `data-a="pref" data-n="notif" data-v="${p.notif ? '' : '1'}"`))}</ul>
<h2>Mon accès</h2><ul class="reglages">${S.code ? L('Code personnel', 'Il ouvre ton espace sur un autre appareil. Garde-le secret.', bt('voirCode', 'Afficher')) + L('Déconnexion', 'Ferme ton espace sur cet appareil. Ta candidature est conservée.', bt('quitter', 'Me déconnecter')) + L('Retirer ma candidature', 'Efface définitivement tes informations.', bt('retirer', 'Retirer')) : L('Déjà une candidature ?', 'Saisis ton code personnel pour retrouver ton espace.', bt('retrouver', 'Saisir mon code'))}</ul>
<h2>Le site</h2><ul class="reglages">${S.acces ? L('Partager le site', 'QR code et lien à transmettre à un camarade.', bt('ouvrirPartage', 'Partager')) : ''}${install ? '' : L('Ajouter à l’écran d’accueil', 'Le site s’ouvre alors comme une application.', bt('installer', invite ? 'Installer' : 'Voir comment'))}${S.pub ? L('Présentation du projet', 'Revoir les pages affichées à l’arrivée.', bt('aller', 'Revoir', 'data-v="presentation"')) : ''}${L('Règles de l’équipe', 'Les engagements demandés à chaque participant.', bt('aller', 'Lire', 'data-v="infos"'))}${L('Espace réalisateur', 'Accès protégé par un mot de passe.', bt('admin', 'Ouvrir'))}</ul></section>`;
  },
};

// L'espace personnel : l'essentiel de chaque page, avec un lien pour l'ouvrir
function resumeEspace() {
  const m = S.moi, n = nonLus(), t = o.aujourdhui(), L = (titre, texte, v, bouton = 'Ouvrir') => ligneReglage(titre, texte, `<button class="bouton petit" data-a="aller" data-v="${v}">${bouton}</button>`);
  const dispo = o.nbOui(m.moi.dispos), dates = `${dispo} date${dispo > 1 ? 's' : ''} disponible${dispo > 1 ? 's' : ''}`, msg = L('Messages', n ? `${n} message${n > 1 ? 's' : ''} non lu${n > 1 ? 's' : ''}.` : 'Aucun nouveau message.', 'messages');
  if (!m.membre) return `<section class="bande"><ul class="reglages">${L('Ma candidature', `${o.STATUTS[m.moi.statut]} : ${m.moi.voeux.map((x) => esc(nomRole(x))).join(', ')}.`, 'candidature')}${L('Mes disponibilités', dates + '.', 'calendrier')}${msg}</ul></section>`;
  const j = m.jours.filter((x) => x.date >= t), attente = j.filter((x) => !m.moi.presences[x.id]).length, mat = m.materiel.filter((x) => x.par === 'role' && (x.roles || []).some((r) => m.moi.roles.includes(r)));
  return `<section class="bande"><ul class="reglages">${L(m.technique ? 'Mon poste' : 'Mon rôle', `${m.mesRoles.map((r) => esc(r.nom)).join(', ') || 'À préciser'}${m.scenes.length ? `, ${m.scenes.length} scène${m.scenes.length > 1 ? 's' : ''}` : ''}.`, 'role')}${L('Mes jours de tournage', j.length ? `${j.map((x) => o.dJM(x.date)).join(', ')}${attente ? `, dont ${attente} à confirmer` : ''}` : 'Aucune date fixée.', 'calendrier')}${m.technique ? L('À préparer', 'Costumes, accessoires et matériel, jour par jour.', 'technique') : L('À apporter', mat.length ? mat.map((x) => esc(x.nom)).join(', ') + '.' : 'Rien à prévoir pour l’instant.', 'role')}${L('Scénario', m.scenarioPret ? 'Le texte complet ou tes scènes seulement.' : 'Pas encore publié.', 'scenario', 'Lire')}${msg}</ul></section>`;
}

const ferme = () => `<section class="bande pile"><h1>Candidatures fermées</h1><p>Les candidatures ne sont pas ouvertes actuellement.</p><button class="bouton" data-a="retrouver">J’ai déjà déposé une candidature</button></section>`;

// ---------- Calendrier ----------
function cal(marques, dernier) {
  const min = o.aujourdhui().slice(0, 7), fin = [reg().fin, dernier || ''].sort().at(-1).slice(0, 7), max = fin < min ? min : fin;
  const premier = Object.keys(marques).sort().find((d) => d >= o.aujourdhui());
  S.mois ||= (premier || min).slice(0, 7);
  return calendrierMois(S.mois, marques, { min, max });
}
actions.mois = (el) => { if (S.admin) return changerMois(+el.dataset.n); S.mois = o.moisVoisin(S.mois, +el.dataset.n); dessiner(); $(`[data-a=mois][data-n="${el.dataset.n}"]`)?.focus({ preventScroll: true }); };
actions.voirJour = (el) => $('#jour-' + el.dataset.d)?.scrollIntoView({ block: 'center' });
function calendrierCandidat() {
  const r = reg(), d = S.moi ? S.moi.moi.dispos : brouillon().dispos, M = {};
  for (const x of o.datesPossibles(r.fin)) M[x] = d[x] ? { type: d[x], texte: d[x] === 'oui' ? 'Disponible' : 'À confirmer' } : { type: 'possible' };
  return `<section class="bande pile"><h1>Calendrier</h1><p>Les tournages auront lieu les mercredis, samedis et dimanches, jusqu’au ${o.dJM(r.fin)}. Les dates exactes s’affichent ici une fois ta candidature retenue et ton engagement signé.</p>${cal(M)}${legende([['possible', 'Jour de tournage possible'], ['oui', 'Tu es disponible'], ['peutetre', 'À confirmer']])}
${S.moi ? '<button class="bouton" data-a="modifierDispos">Modifier mes disponibilités</button>' : ''}</section>`;
}

export const listeMat = (l) => (l.length ? `<ul class="liste">${l.map((x) => `<li class="rang entre"><span class="corps">${esc(x.nom)}<br><small>${esc([CATS[x.cat], x.par === 'role' ? 'apporté par : ' + (x.roles || []).map(nomRole).join(', ') : 'à fournir par l’équipe', x.ou].filter(Boolean).join(' · '))}</small></span><span class="etiq ${x.etat === 'pret' ? 'ok' : 'non'}">${ETATS[x.etat] || ETATS.trouver}</span></li>`).join('')}</ul>` : '<p>Rien de noté pour ce jour.</p>');
export const fil = (l, moi) => `<ul class="fil">${l.map((m) => `<li class="${m.de === moi ? 'moi' : ''}">${para(m.texte)}<small>${o.quand(m.le)}</small></li>`).join('')}</ul>`;

// ---------- Choix des rôles : questions, puis liste à déplier ----------
const questions = () => [{ id: 'poids', texte: 'Quelle place veux-tu occuper à l’écran ?', choix: Object.entries(o.POIDS) }, ...(reg().questions || []).map((q) => ({ ...q, choix: q.choix.map((c) => [c, c]) }))];
// Un critère laissé vide sur la fiche du rôle n'écarte pas le rôle
const convient = (r, q, v) => (q === 'poids' ? (r.poids || 'principal') === v : !r.criteres?.[q]?.length || r.criteres[q].includes(v));
function choixRoles(r) {
  const tech = S.type === 'technique', l = roles().filter((x) => (x.genre || 'acteur') === S.type), v = brouillon().voeux;
  const rep = tech ? [] : questions().filter((q) => S.tri[q.id]), note = (x) => rep.filter((q) => convient(x, q.id, S.tri[q.id])).length;
  const tri = l.map((x) => [x, note(x)]).sort((a, b) => b[1] - a[1]), oui = tri.filter(([, n]) => n === rep.length).map(([x]) => x), non = tri.filter(([, n]) => n < rep.length).map(([x]) => x);
  const bloc = (x) => { const i = v.indexOf(x.id), d = x.dispo || 'disponible';
    return `<li><details name="roles" data-role="${esc(x.id)}" ${S.ouvert === x.id ? 'open' : ''}><summary><span class="corps"><b>${esc(x.nom)}</b>${tech ? '' : `<small>${o.POIDS[x.poids] || ''}</small>`}</span>${i >= 0 ? `<span class="etiq fort">Choix ${i + 1}</span>` : ''}<span class="etiq ${{ disponible: 'ok', attribue: 'non' }[d] || ''}">${o.DISPO[d]}</span></summary><div class="pile"><p>${para(x.resume) || 'Description à venir.'}</p>${x.profil ? `<p class="doux">Profil recherché : ${esc(x.profil)}</p>` : ''}${d === 'reserve' ? '<p class="doux">Une personne est pressentie, mais les candidatures restent ouvertes.</p>' : ''}${d === 'attribue' ? '<p class="doux">Les candidatures sont closes.</p>' : `<button class="bouton ${i >= 0 ? '' : 'fort'}" data-a="choisir" data-id="${esc(x.id)}">${i >= 0 ? 'Retirer de mes choix' : tech ? 'Choisir ce poste' : 'Choisir ce rôle'}</button>`}</div></details></li>`; };
  const liste = (a) => `<ul class="liste deplier">${a.map(bloc).join('')}</ul>`;
  return `<section class="bande pile"><h1>${tech ? 'Postes techniques' : 'Rôles'}</h1><div class="puces" role="group" aria-label="Type de candidature">${[['acteur', 'Rôles'], ['technique', 'Postes techniques']].map(([k, t]) => `<button data-a="type" data-v="${k}" aria-pressed="${S.type === k}">${t}</button>`).join('')}</div>
${!l.length ? '<div class="vide"><h2>Liste à venir</h2><p>Elle sera publiée quand le scénario sera terminé.</p></div>' : `${tech ? '' : `<div class="encart"><h2>Quel rôle te correspond ?</h2><div class="duo">${questions().map((q) => `<label>${esc(q.texte)}<select data-c="tri" data-quand="change" name="${esc(q.id)}"><option value="">Sans préférence</option>${q.choix.map(([k, t]) => `<option value="${esc(k)}" ${S.tri[q.id] === k ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`).join('')}</div></div>`}
<p>Ouvre ${tech ? 'un poste' : 'un rôle'} pour lire sa description. Tu peux faire un seul choix, ou en classer jusqu’à ${r.maxVoeux}.</p>
${rep.length ? `<h2>Correspond à tes réponses</h2>${oui.length ? liste(oui) : '<p>Aucun rôle ne correspond à toutes tes réponses.</p>'}${non.length ? `<h2>Autres rôles</h2>${liste(non)}` : ''}` : liste(l)}`}
</section>${v.length ? `<div class="panier"><div class="rang entre"><span><b>Mes choix :</b> ${v.map((x, i) => `${i + 1}. ${esc(nomRole(x))}`).join(', ')}</span><button class="bouton fort" data-a="aller" data-v="candidature">Remplir le formulaire</button></div></div>` : ''}`;
}
actions.type = (el) => { S.type = el.dataset.v; dessiner(); scrollTo(0, 0); };
changements.tri = (el) => { S.tri[el.name] = el.value; const n = el.name; dessiner(); $(`select[name="${CSS.escape(n)}"]`)?.focus({ preventScroll: true }); };
document.addEventListener('toggle', (e) => { const id = e.target.dataset?.role; if (id) { if (e.target.open) S.ouvert = id; else if (S.ouvert === id) S.ouvert = null; } }, true);
function dossier() {
  const { moi: m } = S.moi, r = reg();
  const tete = `<section class="bande pile"><h1>Ma candidature</h1>`;
  if (m.statut === 'accepte' && !m.engage) return `${tete}<div class="encart vif pile"><h2>Candidature retenue : ${m.roles.map((x) => esc(nomRole(x))).join(', ')}</h2><p>Lis les règles, puis signe avec ton prénom et ton nom. Le scénario et le calendrier de tournage s’ouvrent ensuite.</p><ul>${r.regles.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
<form data-f="engager" class="pile"><label>Signature : prénom et nom<input id="signature" name="nom" autocomplete="off" placeholder="${esc(m.prenom + ' ' + m.nom)}" required></label><label class="coche"><input type="checkbox" id="promis" name="promis" required><span>Je m’engage à respecter ces règles et à participer à tous les tournages prévus.</span></label><button class="bouton fort">Je m’engage</button></form><p class="doux">En cas de doute, écris au réalisateur avant de signer.</p></div></section>`;
  return `${tete}<div class="grille2"><div class="pile"><p><span class="etiq ${m.statut === 'accepte' ? 'ok' : m.statut === 'refuse' ? 'non' : 'fort'}">${o.STATUTS[m.statut]}</span></p><dl><dt>Nom</dt><dd>${esc(m.prenom + ' ' + m.nom)}</dd><dt>Classe</dt><dd>${esc(m.classe) || 'Non précisée'}</dd><dt>Choix</dt><dd>${m.voeux.map((x) => esc(nomRole(x))).join(', ')}</dd><dt>Dates confirmées</dt><dd>${o.nbOui(m.dispos)}</dd><dt>Envoyée</dt><dd>${o.quand(m.le)}</dd></dl><button class="bouton" data-a="modifierDispos">Modifier mes disponibilités</button></div>
<div class="encart pile"><h2>À l’audition</h2><p>Présente ce numéro au réalisateur : il confirme que cette candidature est bien la tienne.</p><p class="code">${esc(m.controle)}</p></div></div></section>`;
}

const mention = (r) => `© ${r.auteur || 'Le réalisateur'}, 2026. Reproduction interdite.`;
// La loi oblige à dire, là où on les demande, à quoi servent les données : c'est le minimum
const infosCourtes = (r) => `Seul le réalisateur consulte ta candidature, uniquement pour organiser le film. Tes données sont effacées au plus tard le ${o.dJM(r.effacement)} ${r.effacement.slice(0, 4)}, et tu peux la retirer toi-même dans les réglages.`;
const texteInfos = () => `<ul>${reg().regles.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><h2>Tes informations</h2><p>${infosCourtes(reg())}</p>`;

export const papier = (m, r, rs) => {
  const min = m.age !== '18+', l = '<div class="ligne"></div>', nom = esc(m.prenom + ' ' + m.nom);
  return `<article class="papier pile"><h1>Autorisation d’utiliser l’image et la voix</h1><p><b>Film :</b> ${esc(r.titre)}, court métrage bénévole et sans but commercial.<br><b>Responsable du projet :</b> ${esc(r.auteur || '______________________________')}${r.etablissement ? ', ' + esc(r.etablissement) : ''}<br><b>Personne filmée :</b> ${nom}${m.classe ? ', ' + esc(m.classe) : ''}${rs ? `<br><b>Rôle :</b> ${esc(rs)}` : ''}</p>
${min ? `<p>Nous, titulaires de l’autorité parentale, autorisons gratuitement que ${nom} soit filmé·e et enregistré·e pour ce court métrage, et que son image et sa voix soient montées et montrées :</p>` : '<p>J’autorise gratuitement que je sois filmé·e et enregistré·e pour ce court métrage, et que mon image et ma voix soient montées et montrées :</p>'}
<p>☐ en classe et dans l’établissement<br>☐ dans des concours et festivals scolaires ou de courts métrages<br>☐ sur internet, à l’adresse suivante : ______________________________</p>
<p>Nous avons été informés que le film parle du racisme, qu’il s’inspire d’une affaire réelle, et qu’il contient des scènes jouées de violence et d’insultes racistes.</p>
<p>L’autorisation vaut 5 ans à partir de la signature, dans le monde entier, uniquement pour ce film et sa présentation. L’image ne sera pas utilisée d’une façon qui porte atteinte à la dignité ou à la vie privée. Le retrait d’une diffusion peut être demandé à tout moment au responsable du projet.</p>
${min ? `<div class="duo"><div><p>Parent 1 : nom, date, « lu et approuvé », signature</p>${l}${l}${l}</div><div><p>Parent 2 : nom, date, « lu et approuvé », signature</p>${l}${l}${l}</div></div><p>${nom} : j’ai lu ce document et je suis d’accord. Date et signature</p>${l}${l}` : `<p>Date, « lu et approuvé », signature</p>${l}${l}${l}`}<p><small>Document préparé pour ce projet à partir des modèles de l’Éducation nationale. À faire relire par l’établissement avant de le distribuer.</small></p></article>`;
};

const apres = {
  presentation() {
    const b = $('.bobine'), n = b.children.length, c = () => { const i = Math.round(b.scrollLeft / b.clientWidth) + 1; $('#compteur').textContent = `${Math.min(i, n)} / ${n}`; $('.avance i').style.width = (i / n) * 100 + '%'; $('.pied [data-s="1"]').textContent = i >= n ? 'Entrer' : 'Suivant'; };
    $('.projection').style.setProperty('--haut', $('.projection').offsetTop + 'px');
    b.addEventListener('scroll', c, { passive: true }); c();
    if (S.diapos === null && S.acces) api.diapos(S.acces).then((d) => { S.diapos = d; if (S.vue === 'presentation' && !S.admin) dessiner(); }, () => { S.diapos = []; });
  },
  candidature() { if (!S.moi) { const b = brouillon(); Object.assign(D, { v: b.dispos, r: reg(), apres: garderBrouillon }); } },
  messages() { const n = nonLus(); $('.fil')?.lastElementChild?.scrollIntoView({ block: 'nearest' }); if (n) api.lu(S.code).then(() => { S.moi.messages.forEach((m) => { m.lu = true; }); onglets(); }, () => {}); },
  async scenario() {
    const z = $('#texteScenario');
    if (!S.moi.scenarioPret) { z.innerHTML = `<div class="vide"><h2>Pas encore publié</h2><p>Tu pourras le lire ici dès qu’il sera publié.</p></div>`; return; }
    try {
      const tout = await api.scenario(S.code), m = S.moi.moi; if (!z.isConnected) return;
      const nums = S.moi.scenes.map((s) => String(s.num).toLowerCase()), t = S.mesScenes ? decouper(tout).filter((s) => nums.includes(s.num)).map((s) => [s.titre, ...s.lignes].join('\n')).join('\n') || 'Aucune de tes scènes n’est encore dans le texte publié.' : tout;
      const nom = esc(`${m.prenom} ${m.nom}`), f = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="170"><text x="10" y="120" transform="rotate(-24 150 85)" font-family="sans-serif" font-size="19" font-weight="700" fill="#8d7f76">${nom}</text><text x="10" y="142" transform="rotate(-24 150 85)" font-family="sans-serif" font-size="13" fill="#8d7f76">${o.aujourdhui()} · reproduction interdite</text></svg>`;
      z.innerHTML = `<div class="scenario">${t.split(/\n/).map((l) => (/^\s*(sc[eè]ne\s+\d|partie\s+\w)/i.test(l) ? `<h3>${esc(l)}</h3>` : `<p>${esc(l)}</p>`)).join('')}<p><small>${esc(mention(reg()))}</small></p><div class="filigrane"></div></div>`;
      $('.filigrane').style.backgroundImage = `url("data:image/svg+xml,${encodeURIComponent(f)}")`;
    } catch (e) { z.innerHTML = `<p>${esc(o.message(e))}</p>`; }
  },
};
actions.mesScenes = (el) => { S.mesScenes = el.dataset.v; dessiner(); };
for (const t of ['copy', 'cut', 'contextmenu', 'dragstart', 'selectstart']) document.addEventListener(t, (e) => { const n = e.target.nodeType === 1 ? e.target : e.target.parentElement; if (n?.closest?.('.scenario')) e.preventDefault(); });

// ---------- Candidature : le brouillon reste sur l'appareil ----------
let br = null;
const brouillon = () => { br ||= { prenom: '', nom: '', classe: '', age: '', motivation: '', voeux: [], dispos: {}, ...stock.lire('brouillon', {}) }; if (S.pub) br.voeux = br.voeux.filter((v) => roles().some((r) => r.id === v && r.dispo !== 'attribue')); return br; };
const garderBrouillon = () => stock.mettre('brouillon', br);
changements.brouillon = (el) => { brouillon()[el.name] = el.value; garderBrouillon(); if (el.name === 'age') $('#jeune').hidden = el.value !== '-15'; };
actions.choisir = (el) => {
  const b = brouillon(), id = el.dataset.id, max = +reg().maxVoeux;
  if (b.voeux.includes(id)) b.voeux = b.voeux.filter((x) => x !== id); else if (b.voeux.length >= max) return avis(`${max} choix au maximum. Retires-en un pour en ajouter un autre.`); else b.voeux.push(id);
  garderBrouillon(); dessiner();
};
actions.monter = (el) => { const v = brouillon().voeux, i = +el.dataset.i; [v[i - 1], v[i]] = [v[i], v[i - 1]]; garderBrouillon(); dessiner(); };
envois.postuler = async (f) => {
  const b = brouillon(), l = lire(f), r = reg();
  const faute = !l.prenom || !l.nom ? ['nom_incomplet', l.prenom ? '#nom' : '#prenom'] : l.age === '-15' ? ['', '#jeune'] : !l.age ? ['age', '[name=age]'] : o.nbOui(b.dispos) < r.minDispos ? ['dispos', '#compte'] : !l.accord ? ['accord', '#accord'] : null;
  if (faute) { avis(faute[0] ? o.ERREURS[faute[0]] : 'Avant 15 ans, adresse-toi directement au réalisateur.'); const e = $(faute[1]); e.scrollIntoView({ block: 'center' }); e.focus?.({ preventScroll: true }); return; }
  S.code = await api.postuler(S.acces, { ...l, voeux: b.voeux, dispos: b.dispos });
  stock.mettre('code', S.code); if (api.demo) stock.mettre('monCode', S.code); br = null; stock.mettre('brouillon', null);
  await charger(); aller('candidature'); montrerCode('Candidature envoyée', 'Conserve ce code : il ouvre ton espace sur un autre appareil.');
};
const montrerCode = (t, d) => ouvrir(t, `<p>${esc(d)} Il fonctionne comme un mot de passe : ne le transmets à personne.</p><p class="code">${esc(S.code)}</p><div class="rang"><button class="bouton fort" data-a="copierCode">Copier le code</button><button class="bouton" data-a="fermer">Fermer</button></div>`);
actions.voirCode = () => montrerCode('Ton code personnel', 'Il ouvre ton espace sur un autre appareil.');
actions.copierCode = () => copier(S.code);
actions.retrouver = () => ouvrir('Retrouver mon espace', '<form data-f="retrouver" class="pile"><label>Ton code personnel<input id="code" name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX" required></label><button class="bouton fort">Ouvrir mon espace</button></form><p class="doux">Code perdu : demande-en un nouveau au réalisateur, en personne.</p>');
envois.retrouver = async (f) => { const { code } = lire(f); S.moi = await api.espace(code); S.code = code; stock.mettre('code', code); stock.mettre('vu', 1); await charger(); aller('accueil'); };
actions.quitter = () => confirmer('Te déconnecter ?', 'Il faudra ton code personnel pour revenir. Vérifie que tu l’as noté.', 'Me déconnecter', () => { S.code = S.moi = null; stock.mettre('code', null); aller('accueil'); });
actions.retirer = () => confirmer('Retirer ta candidature ?', S.moi?.membre ? 'Tu fais partie de l’équipe et des scènes dépendent de ta présence. Parles-en d’abord au réalisateur. Si tu continues, toutes tes données sont effacées immédiatement et définitivement.' : 'Ta candidature, tes dates et tes messages sont effacés immédiatement et définitivement.', 'Tout effacer', async () => { await api.retirer(S.code); S.code = S.moi = null; stock.mettre('code', null); await charger(); aller('accueil'); avis('Ta candidature est effacée.'); });
envois.engager = async (f) => { const l = lire(f); if (!l.promis) return avis('Coche la case pour t’engager.'); await api.engager(S.code, l.nom); await charger(); aller('role'); avis('Bienvenue dans l’équipe.'); };
envois.ecrire = async (f) => { const { texte } = lire(f); if (!texte) return; await api.ecrire(S.code, texte); await charger(); dessiner(); };
actions.presence = async (el) => { await api.presence(S.code, el.dataset.id, el.dataset.v); await charger(); dessiner(); avis(el.dataset.v === 'oui' ? 'Présence confirmée.' : 'Indisponibilité enregistrée. Précise le motif par message.'); };
actions.modifierDispos = () => { const v = { ...S.moi.moi.dispos }; Object.assign(D, { v, r: reg(), apres: null }); ouvrir('Mes disponibilités', outilsDispos(v, reg()) + '<button class="bouton fort" data-a="garderDispos">Enregistrer</button>'); };
actions.garderDispos = async () => { await api.dispos(S.code, D.v); fermer(); await charger(); dessiner(); avis('Tes dates sont à jour.'); };
actions.agenda = () => { if (api.demo) return avis('L’export vers l’agenda marchera une fois le site en ligne.'); o.telecharger('tournage.ics', o.ics(S.moi.jours.filter((j) => j.date >= o.aujourdhui()), reg().titre), 'text/calendar'); };
export const imprimer = () => { if (api.demo) avis('L’impression marchera une fois le site en ligne.'); print(); };
actions.imprimer = imprimer;

// ---------- Présentation ----------
actions.finPresentation = () => { stock.mettre('vu', 1); aller('accueil'); };
actions.diapo = (el) => { const b = $('.bobine'), i = Math.round(b.scrollLeft / b.clientWidth); if (+el.dataset.s > 0 && i >= b.children.length - 1) return actions.finPresentation(); b.scrollTo({ left: (i + +el.dataset.s) * b.clientWidth }); };
actions.agrandir = (el) => ouvrir('Diapositive', `<div class="agrandi"><img src="${esc(S.diapos[+el.dataset.i].src)}" alt=""></div>`, true);
document.addEventListener('keydown', (e) => { if (S.vue !== 'presentation' || S.admin || $('#boite').open) return; const s = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (s) { e.preventDefault(); actions.diapo({ dataset: { s } }); } if (e.key === 'Escape') actions.finPresentation(); });

// ---------- Réglages ----------
let invite = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); invite = e; });
actions.ouvrirPartage = () => ouvrir('Partager le site', `${api.demo ? '<p>Le QR code et le lien seront actifs quand le site sera en ligne.</p>' : ''}${dessinQR(lienPartage(S.acces))}<div class="rang"><button class="bouton fort" data-a="copierLien">Copier le lien</button>${navigator.share ? '<button class="bouton" data-a="partager">Envoyer</button>' : ''}</div>`);
actions.installer = async () => {
  if (!invite) return ouvrir('Ajouter à l’écran d’accueil', '<h3>iPhone</h3><p>Dans Safari, touche Partager, puis « Sur l’écran d’accueil ».</p><h3>Android</h3><p>Dans Chrome, ouvre le menu, puis « Ajouter à l’écran d’accueil ».</p>');
  invite.prompt(); await invite?.userChoice; invite = null; dessiner(); };
changements.pref = (el) => { const p = pref(); p[el.name] = el.value; stock.mettre('pref', p); appliquerPref(); };
actions.pref = async (el) => {
  const p = pref(), { n, v } = el.dataset;
  if (n === 'notif' && v) { if (!window.Notification) return avis('Cet appareil ne gère pas les notifications ici. Sur iPhone, ajoute d’abord le site à l’écran d’accueil.'); if (await Notification.requestPermission() !== 'granted') return avis('Les notifications sont bloquées dans les réglages de ton navigateur.'); }
  p[n] = v; stock.mettre('pref', p); appliquerPref(); dessiner();
};
actions.copierLien = () => (api.demo ? avis('Le lien à partager existera une fois le site en ligne.') : copier(lienPartage(S.acces), 'Lien copié.'));
actions.partager = () => (api.demo ? avis('Le lien à partager existera une fois le site en ligne.') : navigator.share({ title: reg().titre, url: lienPartage(S.acces) }).catch(() => {}));

// ---------- Démarrage ----------
appliquerPref(); lireAdresse(); await charger();
if (S.pub && !S.code && !stock.lire('vu') && S.vue === 'accueil') S.vue = 'presentation';
if (S.vue === 'admin') { S.vue = 'accueil'; ouvrirAdmin(); } else dessiner();
setInterval(veiller, 25000);
document.addEventListener('visibilitychange', veiller);
if (!api.demo && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
