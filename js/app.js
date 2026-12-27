// Le site vu par les participants. L'administration est dans admin.js.
import { CONFIG } from '../config.js';
import * as o from './outils.js';
import { actions, envois, changements, lire, avis, ouvrir, fermer, confirmer, copier, I, marque, plateau, outilsDispos, D } from './ui.js';
import qrcode from './qrcode.js';
import { ouvrirAdmin, dessinerAdmin, fermerAdmin } from './admin.js';

const { $, esc, para, stock, CATS, ETATS } = o;
export const { api } = await import(CONFIG.url && CONFIG.cle ? './serveur.js' : './demo.js');

export const S = { acces: stock.lire('acces'), code: stock.lire('code'), pub: null, moi: null, vue: 'accueil', diapos: null, admin: false, panne: null };
const reg = () => o.reglagesDe(S.moi?.reglages || S.pub?.reglages);
const roles = () => S.moi?.roles || S.pub?.roles || [];
const nomRole = (id) => roles().find((r) => r.id === id)?.nom || 'Rôle retiré';
const nonLus = () => (S.moi?.messages || []).filter((m) => m.de === 'admin' && !m.lu).length;

// ---------- Préférences de l'appareil ----------
const pref = () => stock.lire('pref', {});
function appliquerPref() {
  const p = pref(), h = document.documentElement;
  h.dataset.theme = p.theme || 'light';
  p.taille ? h.dataset.taille = p.taille : delete h.dataset.taille;
  p.calme ? h.dataset.calme = '1' : delete h.dataset.calme;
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
  const m = S.moi, r = [['accueil', 'Accueil', I.accueil]];
  if (m?.membre) r.push(['role', m.technique ? 'Mon poste' : 'Mon rôle', I.roles], ['calendrier', 'Calendrier', I.calendrier], ...(m.technique ? [['technique', 'Technique', I.technique]] : []), ['scenario', 'Scénario', I.scenario]);
  else r.push(['roles', 'Rôles', I.roles], ['equipe', 'Technique', I.technique], ['candidature', m ? 'Candidature' : 'Postuler', I.moi]);
  if (m) r.push(['messages', 'Messages', I.messages]);
  return r;
};
function onglets() {
  const n = nonLus();
  $('#onglets').innerHTML = S.vue === 'presentation' ? '' : ongletsDispo().map(([k, t, i]) => `<button data-a="aller" data-v="${k}" ${S.vue === k ? 'aria-current="page"' : ''}>${i}<span>${t}</span>${k === 'messages' && n ? `<span class="pastille" aria-label="${n} non lus">${n}</span>` : ''}</button>`).join('');
  try { n ? navigator.setAppBadge?.(n) : navigator.clearAppBadge?.(); } catch { /* non géré */ }
}
export function aller(v) {
  S.vue = v; S.admin = false; fermer();
  try { history.pushState(null, '', '#' + v); } catch { /* cadre fermé */ }
  dessiner(); scrollTo(0, 0); $('#page').focus({ preventScroll: true });
}
actions.aller = async (el) => { if (S.admin) { fermerAdmin(); await charger(); } aller(el.dataset.v); };
addEventListener('popstate', () => { if (S.admin) return; lireAdresse(); dessiner(); });
addEventListener('hashchange', () => { if (/^#c=/.test(location.hash)) { lireAdresse(); recharger(); } });

function entete() {
  const r = reg(), e = $('#entete');
  document.title = S.pub || S.moi || S.admin ? r.titre : 'Casting du court métrage';
  e.innerHTML = S.vue === 'presentation' && !S.admin ? '' : `<button class="nom" data-a="aller" data-v="accueil">${esc(S.pub || S.moi || S.admin ? r.titre : 'Casting')}</button><button class="rond" data-a="aller" data-v="reglages" aria-label="Réglages">${I.reglages}</button>`;
  const d = $('#essai'); d.hidden = !api.demo;
  if (api.demo) d.innerHTML = `<div class="rang"><span><b>Version d’essai.</b> Rien n’est envoyé, tout reste sur cet appareil.</span><button data-a="aller" data-v="accueil" aria-pressed="${!S.admin}">Vue participant</button><button data-a="admin" aria-pressed="${S.admin}">Vue administrateur</button><button data-a="exemples">Remplir d’exemples</button><button data-a="vider">Tout vider</button></div>`;
}

export function dessiner() {
  entete();
  if (S.admin) { $('#onglets').innerHTML = ''; return dessinerAdmin(); }
  const p = $('#page');
  if (S.panne) { onglets(); p.innerHTML = `<section class="bande pile"><h1>Le site ne répond pas</h1><p>${esc(o.message(S.panne))}</p><button class="bouton fort" data-a="reessayer">Réessayer</button></section>`; return; }
  if (!S.pub && !S.moi && S.vue !== 'reglages') { onglets(); p.innerHTML = porte(); return; }
  if (!vues[S.vue] || (['role', 'calendrier', 'scenario', 'technique'].includes(S.vue) && !S.moi?.membre) || (S.vue === 'messages' && !S.moi) || (S.vue === 'technique' && !S.moi.technique)) S.vue = 'accueil';
  p.innerHTML = vues[S.vue](); onglets(); apres[S.vue]?.();
}
actions.reessayer = recharger;
actions.exemples = async () => { api.exemples(); S.code = S.moi = S.diapos = null; await charger(); avis('Exemples ajoutés.'); if (S.admin) await ouvrirAdmin(); else aller('accueil'); };
actions.vider = async () => { api.vider(); S.code = S.moi = S.diapos = null; await charger(); if (S.admin) await ouvrirAdmin(); else aller('accueil'); };
actions.admin = () => ouvrirAdmin();

const porte = () => `<section class="affiche"><div class="dit pile"><h1>Le casting se fait sur invitation</h1><p>Ouvre le lien ou scanne le QR code donné en classe. Si tu as déjà postulé, entre ton code personnel.</p>
<button class="bouton fort" data-a="retrouver">J’ai un code personnel</button></div>${plateau}</section>`;

// ---------- Pages ----------
const etat = () => {
  const m = S.moi?.moi;
  if (!m) return 0;
  return S.moi.membre ? 4 : m.statut === 'accepte' ? 3 : m.statut === 'refuse' ? -1 : 2;
};
const etapes = () => {
  const n = etat();
  return `<ol class="etapes">${[['Choisis un rôle', 'Regarde les rôles proposés, devant et derrière la caméra.'], ['Envoie ta candidature', 'Ton vrai nom, tes dates disponibles et quelques mots.'], ['Passe le casting', 'En présentiel. La réponse arrive ensuite ici, dans tes messages.'], ['Engage-toi', 'Si tu as le rôle, tu lis et signes les règles de l’équipe.'], ['Prépare le tournage', 'Ton rôle, le scénario et ton calendrier s’ouvrent.']]
    .map(([t, d], i) => `<li class="${n > 0 && i < n ? 'fait' : i === Math.max(n, 0) ? 'ici' : ''}"><b>${t}</b><span class="doux">${d}</span></li>`).join('')}</ol>`;
};
const boutonAccueil = () => ({ 0: reg().ouvert ? ['roles', 'Voir les rôles'] : null, 2: ['candidature', 'Voir ma candidature'], '-1': ['messages', 'Lire la réponse'], 3: ['candidature', 'Signer mon engagement'], 4: ['calendrier', 'Voir mon calendrier'] }[etat()]);

const vues = {
  presentation() {
    const r = reg(), l = S.diapos || [];
    return `<section class="projection"><div class="tete"><b>${esc(r.titre)}</b><button class="bouton petit" data-a="finPresentation">Passer</button></div><div class="avance"><i></i></div>
<div class="bobine" tabindex="0" aria-label="Présentation du projet">
<div><h1>${esc(r.titre)}</h1><p>${esc(r.accroche)}</p>${r.mention ? `<p class="fait">${esc(r.mention)}</p>` : ''}</div>
${l.map((d, i) => (d.src ? `<div class="image"><button data-a="agrandir" data-i="${i}" aria-label="Agrandir la diapositive ${i + 1}"><img src="${esc(d.src)}" alt="${esc(d.alt || 'Diapositive ' + (i + 1))}" loading="lazy"></button></div>` : `<div><h1>${esc(d.nom)}</h1>${d.titre ? `<h2>${esc(d.titre)}</h2>` : ''}<p>${para(d.texte)}</p></div>`)).join('')}
<div><h1>Comment ça se passe</h1>${etapes()}<button class="bouton fort" data-a="finPresentation">Entrer sur le site</button></div></div>
<div class="pied"><button class="bouton petit" data-a="diapo" data-s="-1">Précédent</button><span id="compteur" class="doux" aria-live="polite"></span><button class="bouton petit" data-a="diapo" data-s="1">Suivant</button></div></section>`;
  },
  accueil() {
    const r = reg(), b = boutonAccueil(), m = S.moi?.moi;
    return `<section class="affiche"><div class="dit pile"><h1>${m ? 'Bonjour ' + esc(m.prenom) : esc(r.titre)}</h1>${!m && r.mention ? `<p class="fait">${esc(r.mention)}</p>` : ''}<p>${m ? { 2: 'Ta candidature est bien arrivée. La réponse viendra ici.', '-1': 'Ta réponse est arrivée dans tes messages.', 3: 'Tu as un rôle ! Il reste à lire et signer les règles de l’équipe.', 4: 'Bienvenue dans l’équipe. Tout ce qu’il te faut est dans les onglets.' }[etat()] : esc(r.accroche)}</p>
<div class="rang">${b ? `<button class="bouton fort" data-a="aller" data-v="${b[0]}">${b[1]}</button>` : '<p><b>Les candidatures ne sont pas ouvertes pour le moment.</b></p>'}<button class="bouton" data-a="aller" data-v="presentation">La présentation</button></div></div>${plateau}</section>
<section class="bande"><h2>Comment ça se passe</h2>${etapes()}</section>
<section class="bande plan pile"><h2>Bon à savoir</h2><div class="grille2"><div><h3>C’est un engagement</h3><p>Quand tu acceptes un rôle, toute l’équipe s’organise autour de tes dates. Ne postule que si tu peux aller au bout.</p></div><div><h3>Tes informations</h3><p>${infosCourtes(r)}</p></div></div>
<div class="rang"><button class="bouton" data-a="aller" data-v="infos">Les règles de l’équipe</button>${m ? '' : '<button class="bouton" data-a="retrouver">J’ai déjà postulé</button>'}</div></section>`;
  },
  roles: () => panneau('Les rôles', (g) => g !== 'technique'),
  equipe: () => panneau('L’équipe technique', (g) => g === 'technique'),
  candidature() {
    if (S.moi) return dossier();
    const r = reg(), b = brouillon();
    if (!r.ouvert) return `<section class="bande pile"><h1>Candidatures fermées</h1><p>Il n’est pas possible de postuler pour le moment.</p><button class="bouton" data-a="retrouver">J’ai déjà postulé</button></section>`;
    if (!b.voeux.length) return `<section class="bande pile"><h1>Postuler</h1><p>Commence par choisir un rôle.</p><div class="rang"><button class="bouton fort" data-a="aller" data-v="roles">Voir les rôles</button><button class="bouton" data-a="retrouver">J’ai déjà postulé</button></div></section>`;
    return `<section class="bande"><form data-f="postuler" class="pile" style="max-width:760px" novalidate><h1>Ta candidature</h1>
<h2>Tes choix</h2><ul class="liste">${b.voeux.map((v, i) => `<li><div class="rang entre"><span><b>${i ? `Choix ${i + 1}` : 'Choix 1, ton préféré'} :</b> ${esc(nomRole(v))}</span><span class="rang">${i ? `<button type="button" class="lien" data-a="monter" data-i="${i}">Mettre avant</button>` : ''}<button type="button" class="lien" data-a="choisir" data-id="${esc(v)}">Retirer</button></span></div></li>`).join('')}</ul>
<button type="button" class="lien" data-a="aller" data-v="roles">Modifier mes choix</button>
<h2>Toi</h2><p>Pas de pseudonyme : ton identité est vérifiée au casting.</p>
<div class="duo"><label>Prénom<input id="prenom" name="prenom" autocomplete="given-name" maxlength="60" value="${esc(b.prenom)}" data-c="brouillon"></label><label>Nom<input id="nom" name="nom" autocomplete="family-name" maxlength="60" value="${esc(b.nom)}" data-c="brouillon"></label><label>Classe<input id="classe" name="classe" maxlength="40" value="${esc(b.classe)}" data-c="brouillon"></label></div>
<fieldset><legend>Ton âge</legend><div class="puces">${[['-15', 'Moins de 15 ans'], ['15-17', '15 à 17 ans'], ['18+', '18 ans ou plus']].map(([v, t]) => `<label><input type="radio" name="age" value="${v}" ${b.age === v ? 'checked' : ''} data-c="brouillon" data-quand="change">${t}</label>`).join('')}</div></fieldset>
<p id="jeune" class="encart vif" ${b.age === '-15' ? '' : 'hidden'}>Avant 15 ans, un parent doit donner son accord avant toute inscription en ligne. N’envoie rien ici et parles-en directement à ${esc(r.responsable)}.</p>
<label>Pourquoi ce rôle ? <small>(facultatif)</small><textarea id="motivation" name="motivation" maxlength="1500" data-c="brouillon">${esc(b.motivation)}</textarea></label>
<h2>Tes disponibilités</h2><p>Les tournages ont lieu le mercredi, le samedi et le dimanche, jusqu’au ${o.dJM(r.fin)}. Plus ton rôle est important, plus il faudra de dates.</p>${outilsDispos(b.dispos, r)}
<h2>Les règles</h2><ul>${r.regles.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
<label class="coche"><input type="checkbox" id="accord" name="accord"><span>J’ai lu ces règles. Si j’obtiens un rôle, je m’engage à aller au bout.</span></label>
<p class="doux">${infosCourtes(r)}</p><button class="bouton fort">Envoyer ma candidature</button></form></section>`;
  },
  messages() {
    const l = S.moi.messages;
    return `<section class="bande" style="max-width:900px"><h1>Messages</h1><p class="doux">Cette conversation est entre toi et ${esc(reg().responsable)}.</p>${l.length ? fil(l, 'candidat') : `<div class="vide"><p>Aucun message pour l’instant. La réponse du casting arrivera ici.</p></div><br>`}
<form data-f="ecrire" class="pile"><label>Ton message<textarea id="texte" name="texte" maxlength="2000" required></textarea></label><button class="bouton fort">Envoyer</button></form></section>`;
  },
  role() {
    const m = S.moi, mat = m.materiel.filter((x) => x.par === 'role' && (x.roles || []).some((r) => m.moi.roles.includes(r)));
    return `<section class="bande pile">${m.mesRoles.map((r) => `<h1>${esc(r.nom)}</h1><p><span class="etiq fort">${o.GENRES[r.genre] || ''}</span> <span class="etiq">${o.POIDS[r.poids] || ''}</span></p><p>${para(r.resume)}</p>${r.fiche ? `<h2>La fiche</h2><p>${para(r.fiche)}</p>` : ''}`).join('') || '<h1>Ton rôle</h1><p>Ton rôle sera précisé bientôt.</p>'}</section>
<section class="bande plan"><div class="grille2"><div><h2>${m.technique ? 'Les scènes' : 'Tes scènes'}</h2>${m.scenes.length ? `<ul class="liste">${m.scenes.map((s) => `<li><b>Scène ${esc(s.num)}</b> : ${esc(s.titre)}<br><small>${esc([s.lieu, s.moment].filter(Boolean).join(', '))}</small> <span class="etiq ${s.etat === 'faite' ? 'ok' : ''}">${o.TOURNAGE[s.etat] || 'À tourner'}</span></li>`).join('')}</ul>` : '<p>Le découpage arrivera avec le scénario.</p>'}</div>
<div><h2>À apporter</h2>${mat.length ? `<ul class="liste">${mat.map((x) => `<li>${esc(x.nom)}</li>`).join('')}</ul>` : '<p>Rien à prévoir pour l’instant.</p>'}<h2>Autorisation à l’image</h2><p>${m.moi.autorisation ? '<span class="etiq ok">Reçue</span>' : `${esc(reg().responsable)} te donnera une feuille à faire signer avant le premier jour de tournage.`}</p></div></div></section>`;
  },
  calendrier() {
    const m = S.moi, t = o.aujourdhui(), a = m.jours.filter((j) => j.date >= t), p = m.jours.filter((j) => j.date < t);
    const ligne = (j) => { const rep = m.moi.presences[j.id], mat = o.materielDuJour(j, m.scenes, m.materiel).filter((x) => x.par === 'role'), sc = m.scenes.filter((s) => (j.scenes || []).includes(s.id));
      return `<li><div class="rang entre"><div class="corps"><h3>${o.dLong(j.date)}</h3><p>${esc([j.debut, j.fin].filter(Boolean).join(' à '))}${j.lieu ? ', ' + esc(j.lieu) : ''}${j.adresse ? `<br>${esc(j.adresse)}` : ''}</p><span class="etiq ${j.statut === 'confirme' ? 'ok' : ''}">${j.statut === 'confirme' ? 'Confirmé' : 'Date proposée'}</span>
${sc.length ? `<p>Scènes : ${sc.map((s) => esc(s.num + ' ' + s.titre)).join(', ')}</p>` : ''}${mat.length ? `<p><b>À apporter :</b> ${mat.map((x) => esc(x.nom)).join(', ')}</p>` : ''}${j.info ? `<p>${para(j.info)}</p>` : ''}</div>
${j.date >= t ? `<div class="puces" role="group" aria-label="Ta présence">${[['oui', 'Je serai là'], ['non', 'Impossible']].map(([v, x]) => `<button data-a="presence" data-id="${esc(j.id)}" data-v="${v}" aria-pressed="${rep === v}">${x}</button>`).join('')}</div>` : ''}</div></li>`; };
    return `<section class="bande pile"><div class="rang entre"><h1>Mon calendrier</h1>${a.length ? '<button class="bouton petit" data-a="agenda">Ajouter à mon agenda</button>' : ''}</div>
${a.length ? `<ul class="liste">${a.map(ligne).join('')}</ul>` : `<div class="vide">${marque}<h2>Aucun jour de tournage prévu</h2><p>Les dates apparaîtront ici dès qu’elles seront fixées.</p></div>`}${p.length ? `<details><summary>Jours passés (${p.length})</summary><ul class="liste">${p.map(ligne).join('')}</ul></details>` : ''}</section>
<section class="bande plan pile"><h2>Mes disponibilités</h2><p>Un changement ? Mets-les à jour tout de suite, le planning en dépend.</p><button class="bouton" data-a="modifierDispos">Modifier mes dates</button></section>`;
  },
  technique() {
    const m = S.moi, t = o.aujourdhui(), l = m.jours.filter((j) => j.date >= t);
    return `<section class="bande pile"><h1>Technique</h1>${l.length ? l.map((j) => `<h2>${o.dLong(j.date)}</h2><p class="doux">${esc([j.lieu, j.debut].filter(Boolean).join(', '))}</p>${listeMat(o.materielDuJour(j, m.scenes, m.materiel))}`).join('') : `<div class="vide">${marque}<h2>Rien à préparer pour l’instant</h2><p>Costumes, accessoires et matériel apparaîtront ici, jour par jour.</p></div>`}</section>`;
  },
  scenario: () => `<section class="bande pile"><h1>Le scénario</h1><p class="doux">Ton nom est inscrit sur chaque page. Ne le copie pas et ne le partage pas : c’est dans les règles que tu as signées.</p><div id="texteScenario"><p class="attente">Chargement…</p></div></section>`,
  infos: () => `<section class="bande pile" style="max-width:900px"><h1>Les règles de l’équipe</h1>${texteInfos()}</section>`,
  reglages() {
    const p = pref(), choix = (n, v, l) => `<div class="puces">${l.map(([k, t]) => `<button data-a="pref" data-n="${n}" data-v="${k}" aria-pressed="${(v || '') === k}">${t}</button>`).join('')}</div>`, install = matchMedia('(display-mode: standalone)').matches;
    return `<section class="bande pile"><h1>Réglages</h1><div class="grille2"><div class="pile"><h2>Affichage</h2>${choix('theme', p.theme, [['', 'Clair'], ['dark', 'Sombre']])}${choix('taille', p.taille, [['', 'Texte normal'], ['grand', 'Texte plus grand']])}${choix('calme', p.calme, [['', 'Animations'], ['1', 'Sans animation']])}</div>
<div class="pile"><h2>Notifications</h2><p>Une alerte s’affiche à chaque nouveau message tant que le site est ouvert, même en arrière-plan. Pense à passer de temps en temps.</p>${choix('notif', p.notif, [['', 'Désactivées'], ['1', 'Activées']])}</div>
${S.acces ? `<div class="pile"><h2>Partager le site</h2>${api.demo ? '<p>Le QR code sera actif quand le site sera en ligne.</p>' : dessinQR(lienPartage(S.acces))}<div class="rang"><button class="bouton" data-a="copierLien">Copier le lien</button>${navigator.share ? '<button class="bouton" data-a="partager">Partager</button>' : ''}</div></div>` : ''}
${install ? '' : `<div class="pile"><h2>Ajouter à l’écran d’accueil</h2>${invite ? '<button class="bouton fort" data-a="installer">Installer</button>' : '<p><b>iPhone :</b> dans Safari, touche Partager, puis « Sur l’écran d’accueil ».</p><p><b>Android :</b> dans Chrome, ouvre le menu, puis « Ajouter à l’écran d’accueil ».</p>'}</div>`}
<div class="pile"><h2>Mon espace</h2>${S.code ? `<p>Ton code personnel ouvre ton espace sur un autre appareil. Ne le donne à personne.</p><button class="bouton" data-a="voirCode">Voir mon code</button><div class="rang"><button class="lien" data-a="quitter">Me déconnecter de cet appareil</button><button class="lien" data-a="retirer">Retirer ma candidature</button></div>` : '<button class="bouton" data-a="retrouver">Entrer mon code personnel</button>'}</div>
<div class="pile"><h2>Le reste</h2><div class="rang"><button class="lien" data-a="aller" data-v="infos">Les règles de l’équipe</button>${S.pub ? '<button class="lien" data-a="aller" data-v="presentation">Revoir la présentation</button>' : ''}<button class="lien" data-a="admin">Espace administrateur</button></div></div></div></section>`;
  },
};

export const listeMat = (l) => (l.length ? `<ul class="liste">${l.map((x) => `<li class="rang entre"><span class="corps">${esc(x.nom)}<br><small>${esc([CATS[x.cat], x.par === 'role' ? 'apporté par : ' + (x.roles || []).map(nomRole).join(', ') : 'à fournir par l’équipe', x.ou].filter(Boolean).join(' · '))}</small></span><span class="etiq ${x.etat === 'pret' ? 'ok' : 'non'}">${ETATS[x.etat] || ETATS.trouver}</span></li>`).join('')}</ul>` : '<p>Rien de noté pour ce jour.</p>');
export const fil = (l, moi) => `<ul class="fil">${l.map((m) => `<li class="${m.de === moi ? 'moi' : ''}">${para(m.texte)}<small>${o.quand(m.le)}</small></li>`).join('')}</ul>`;

function panneau(titre, garde) {
  const l = roles().filter((x) => garde(x.genre || 'acteur')), r = reg(), peut = !S.moi && r.ouvert, v = brouillon().voeux;
  if (!l.length) return `<section class="bande pile"><h1>${titre}</h1><div class="vide">${marque}<h2>La liste arrive bientôt</h2><p>Rien n’est encore publié. Reviens un peu plus tard.</p>${api.demo ? '<button class="bouton" data-a="exemples">Essayer avec des exemples</button>' : ''}</div></section>`;
  return `<section class="bande pile"><h1>${titre}</h1><p>« Réservé » veut dire que quelqu’un est pressenti : tu peux encore postuler.</p>
${Object.entries(o.GENRES).map(([g, t]) => { const x = l.filter((y) => (y.genre || 'acteur') === g); return x.length ? `${g === 'technique' ? '' : `<h2>${t}</h2>`}<ul class="liste">${x.map((y) => { const ch = v.indexOf(y.id), d = y.dispo || 'disponible';
    return `<li><div class="rang entre"><div class="corps"><h3>${esc(y.nom)}</h3><p>${para(y.resume)}</p>${y.profil ? `<p class="doux">Profil recherché : ${esc(y.profil)}</p>` : ''}<span class="etiq ${{ disponible: 'ok', attribue: 'non' }[d] || ''}">${o.DISPO[d]}</span> ${g === 'technique' ? '' : `<span class="etiq">${o.POIDS[y.poids] || 'Rôle'}</span>`}</div>${peut && d !== 'attribue' ? `<button class="bouton ${ch >= 0 ? 'fort' : ''}" data-a="choisir" data-id="${esc(y.id)}" aria-pressed="${ch >= 0}">${ch >= 0 ? `Choix ${ch + 1}` : 'Choisir'}</button>` : ''}</div></li>`; }).join('')}</ul>` : ''; }).join('')}
${peut ? `<div class="encart rang entre"><span>${v.length ? `<b>Ton classement :</b> ${v.map((x, i) => `${i + 1}. ${esc(nomRole(x))}`).join(', ')}` : `Choisis ce que tu veux le plus en premier. Tu peux classer jusqu’à ${r.maxVoeux} choix, rôles et technique mélangés, ou n’en mettre qu’un.`}</span><button class="bouton fort" data-a="aller" data-v="candidature" ${v.length ? '' : 'disabled'}>Continuer</button></div>` : ''}</section>`;
}
function dossier() {
  const { moi: m } = S.moi, r = reg();
  const tete = `<section class="bande pile"><h1>Ma candidature</h1>`;
  if (m.statut === 'accepte' && !m.engage) return `${tete}<div class="encart vif pile"><h2>Tu as le rôle : ${m.roles.map((x) => esc(nomRole(x))).join(', ')}</h2><p>Avant d’ouvrir le scénario et le calendrier, lis les règles et signe avec ton nom.</p><ul>${r.regles.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
<form data-f="engager" class="pile"><label>Écris ton prénom et ton nom pour signer<input id="signature" name="nom" autocomplete="off" placeholder="${esc(m.prenom + ' ' + m.nom)}" required></label><label class="coche"><input type="checkbox" id="promis" name="promis" required><span>Je m’engage à suivre ces règles et à venir aux tournages.</span></label><button class="bouton fort">Je m’engage</button></form><p class="doux">Tu hésites ? Écris d’abord un message, avant de signer.</p></div></section>`;
  return `${tete}<div class="grille2"><div class="pile"><p><span class="etiq ${m.statut === 'accepte' ? 'ok' : m.statut === 'refuse' ? 'non' : 'fort'}">${o.STATUTS[m.statut]}</span></p><dl><dt>Nom</dt><dd>${esc(m.prenom + ' ' + m.nom)}</dd><dt>Classe</dt><dd>${esc(m.classe) || 'Non précisée'}</dd><dt>Tes choix</dt><dd>${m.voeux.map((x) => esc(nomRole(x))).join(', ')}</dd><dt>Dates sûres</dt><dd>${o.nbOui(m.dispos)}</dd><dt>Envoyée</dt><dd>${o.quand(m.le)}</dd></dl><button class="bouton" data-a="modifierDispos">Modifier mes dates</button></div>
<div class="encart pile"><h2>Au casting</h2><p>Montre ce numéro à ${esc(r.responsable)} : il vérifie que cette candidature est bien la tienne.</p><p class="code">${esc(m.controle)}</p></div></div></section>`;
}

const mention = (r) => `© ${r.auteur || r.responsable}, 2026. Reproduction interdite.`;
// La loi oblige à dire, là où on les demande, à quoi servent les données : c'est le minimum
const infosCourtes = (r) => `Seul ${esc(r.responsable)} lit ta candidature, pour organiser le film. Tout est effacé au plus tard le ${o.dJM(r.effacement)} ${r.effacement.slice(0, 4)}, et tu peux la retirer toi-même dans les réglages.`;
const texteInfos = () => `<ul>${reg().regles.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><h2>Tes informations</h2><p>${infosCourtes(reg())}</p>`;

export const papier = (m, r, rs) => {
  const min = m.age !== '18+', l = '<div class="ligne"></div>', nom = esc(m.prenom + ' ' + m.nom);
  return `<article class="papier pile"><h1>Autorisation d’utiliser l’image et la voix</h1><p><b>Film :</b> ${esc(r.titre)}, court métrage bénévole et sans but commercial.<br><b>Responsable du projet :</b> ${esc(r.auteur || r.responsable)}${r.etablissement ? ', ' + esc(r.etablissement) : ''}<br><b>Personne filmée :</b> ${nom}${m.classe ? ', ' + esc(m.classe) : ''}${rs ? `<br><b>Rôle :</b> ${esc(rs)}` : ''}</p>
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
    if (!S.moi.scenarioPret) { z.innerHTML = `<div class="vide">${marque}<h2>Pas encore en ligne</h2><p>Tu pourras le lire ici dès qu’il sera publié.</p></div>`; return; }
    try {
      const t = await api.scenario(S.code), m = S.moi.moi; if (!z.isConnected) return;
      const nom = esc(`${m.prenom} ${m.nom}`), f = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="170"><text x="10" y="120" transform="rotate(-24 150 85)" font-family="sans-serif" font-size="19" font-weight="700" fill="#8d7f76">${nom}</text><text x="10" y="142" transform="rotate(-24 150 85)" font-family="sans-serif" font-size="13" fill="#8d7f76">${o.aujourdhui()} · reproduction interdite</text></svg>`;
      z.innerHTML = `<div class="scenario">${t.split(/\n/).map((l) => (/^\s*(sc[eè]ne\s+\d|partie\s+\w)/i.test(l) ? `<h3>${esc(l)}</h3>` : `<p>${esc(l)}</p>`)).join('')}<p><small>${esc(mention(reg()))}</small></p><div class="filigrane"></div></div>`;
      $('.filigrane').style.backgroundImage = `url("data:image/svg+xml,${encodeURIComponent(f)}")`;
    } catch (e) { z.innerHTML = `<p>${esc(o.message(e))}</p>`; }
  },
};
for (const t of ['copy', 'cut', 'contextmenu', 'dragstart', 'selectstart']) document.addEventListener(t, (e) => { const n = e.target.nodeType === 1 ? e.target : e.target.parentElement; if (n?.closest?.('.scenario')) e.preventDefault(); });

// ---------- Candidature : le brouillon reste sur l'appareil ----------
let br = null;
const brouillon = () => { br ||= { prenom: '', nom: '', classe: '', age: '', motivation: '', voeux: [], dispos: {}, ...stock.lire('brouillon', {}) }; if (S.pub) br.voeux = br.voeux.filter((v) => roles().some((r) => r.id === v && r.dispo !== 'attribue')); return br; };
const garderBrouillon = () => stock.mettre('brouillon', br);
changements.brouillon = (el) => { brouillon()[el.name] = el.value; garderBrouillon(); if (el.name === 'age') $('#jeune').hidden = el.value !== '-15'; };
actions.choisir = (el) => {
  const b = brouillon(), id = el.dataset.id, max = +reg().maxVoeux;
  if (b.voeux.includes(id)) b.voeux = b.voeux.filter((x) => x !== id); else if (b.voeux.length >= max) return avis(`Tu peux choisir ${max} rôles au maximum.`); else b.voeux.push(id);
  garderBrouillon(); dessiner();
};
actions.monter = (el) => { const v = brouillon().voeux, i = +el.dataset.i; [v[i - 1], v[i]] = [v[i], v[i - 1]]; garderBrouillon(); dessiner(); };
envois.postuler = async (f) => {
  const b = brouillon(), l = lire(f), r = reg();
  const faute = !l.prenom || !l.nom ? ['nom_incomplet', l.prenom ? '#nom' : '#prenom'] : l.age === '-15' ? ['', '#jeune'] : !l.age ? ['age', '[name=age]'] : o.nbOui(b.dispos) < r.minDispos ? ['dispos', '#compte'] : !l.accord ? ['accord', '#accord'] : null;
  if (faute) { avis(faute[0] ? o.ERREURS[faute[0]] : 'Avant 15 ans, passe directement par ' + r.responsable + '.'); const e = $(faute[1]); e.scrollIntoView({ block: 'center' }); e.focus?.({ preventScroll: true }); return; }
  S.code = await api.postuler(S.acces, { ...l, voeux: b.voeux, dispos: b.dispos });
  stock.mettre('code', S.code); br = null; stock.mettre('brouillon', null);
  await charger(); aller('candidature'); montrerCode('Candidature envoyée', 'Garde ce code : il ouvre ton espace si tu changes de téléphone.');
};
const montrerCode = (t, d) => ouvrir(t, `<p>${esc(d)} C’est comme un mot de passe, ne le donne à personne.</p><p class="code">${esc(S.code)}</p><div class="rang"><button class="bouton fort" data-a="copierCode">Copier le code</button><button class="bouton" data-a="fermer">C’est noté</button></div>`);
actions.voirCode = () => montrerCode('Ton code personnel', 'Il ouvre ton espace sur un autre appareil.');
actions.copierCode = () => copier(S.code);
actions.retrouver = () => ouvrir('Retrouver mon espace', '<form data-f="retrouver" class="pile"><label>Ton code personnel<input id="code" name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX" required></label><button class="bouton fort">Ouvrir mon espace</button></form><p class="doux">Code perdu ? Demande-en un nouveau de vive voix.</p>');
envois.retrouver = async (f) => { const { code } = lire(f); S.moi = await api.espace(code); S.code = code; stock.mettre('code', code); stock.mettre('vu', 1); await charger(); aller('accueil'); };
actions.quitter = () => confirmer('Te déconnecter ?', 'Il faudra ton code personnel pour revenir. Vérifie que tu l’as noté.', 'Me déconnecter', () => { S.code = S.moi = null; stock.mettre('code', null); aller('accueil'); });
actions.retirer = () => confirmer('Retirer ta candidature ?', S.moi?.membre ? 'Tu fais partie de l’équipe et des scènes dépendent de toi. Parles-en d’abord de vive voix. Si tu continues, toutes tes données sont effacées tout de suite et définitivement.' : 'Ta candidature, tes dates et tes messages sont effacés tout de suite et définitivement.', 'Tout effacer', async () => { await api.retirer(S.code); S.code = S.moi = null; stock.mettre('code', null); await charger(); aller('accueil'); avis('Ta candidature est effacée.'); });
envois.engager = async (f) => { const l = lire(f); if (!l.promis) return avis('Coche la case pour t’engager.'); await api.engager(S.code, l.nom); await charger(); aller('role'); avis('Bienvenue dans l’équipe.'); };
envois.ecrire = async (f) => { const { texte } = lire(f); if (!texte) return; await api.ecrire(S.code, texte); await charger(); dessiner(); };
actions.presence = async (el) => { await api.presence(S.code, el.dataset.id, el.dataset.v); await charger(); dessiner(); avis(el.dataset.v === 'oui' ? 'Présence confirmée.' : 'C’est noté. Explique pourquoi par message.'); };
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
actions.installer = async () => { invite?.prompt(); await invite?.userChoice; invite = null; dessiner(); };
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
