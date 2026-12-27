// Interface commune : actions, boîtes de dialogue, avis, dessins.
import { $, esc, message, datesPossibles, dJM, dMois, dLong, nbOui, jourDe, iso, aujourdhui, semaines } from './outils.js';

export const actions = {};      // data-a="nom"  : clic
export const envois = {};       // data-f="nom"  : formulaire
export const changements = {};  // data-c="nom"  : champ modifié

async function lancer(f, el, ev) {
  if (!f || el.dataset.occupe) return;
  el.dataset.occupe = '1';
  try { await f(el, ev); } catch (e) { if (!e?.code) console.error(e); avis(message(e)); } finally { delete el.dataset.occupe; }
}
document.addEventListener('click', (e) => { const el = e.target.closest('[data-a]'); if (el && !el.disabled) lancer(actions[el.dataset.a], el, e); });
document.addEventListener('submit', (e) => { e.preventDefault(); lancer(envois[e.target.dataset.f], e.target, e); });
for (const t of ['input', 'change']) document.addEventListener(t, (e) => { const el = e.target.closest('[data-c]'); if (el && (el.dataset.quand || 'input') === t) changements[el.dataset.c]?.(el, e); });

// Lit un formulaire : cases à cocher multiples en liste, seules en vrai/faux
export function lire(form) {
  const r = {};
  for (const e of form.elements) {
    if (!e.name || e.disabled) continue;
    if (e.type === 'checkbox') { if (e.dataset.liste !== undefined) { r[e.name] ||= []; if (e.checked) r[e.name].push(e.value); } else r[e.name] = e.checked; }
    else if (e.type === 'radio') { if (e.checked) r[e.name] = e.value; else r[e.name] ??= ''; }
    else r[e.name] = e.value.trim();
  }
  return r;
}

export function avis(t) {
  const z = $('#avis'), p = document.createElement('p');
  p.textContent = t; z.append(p); while (z.children.length > 2) z.firstChild.remove();
  // Au-dessus des boîtes de dialogue ouvertes
  if (z.showPopover) { z.popover = 'manual'; try { z.hidePopover(); } catch { /* fermé */ } z.showPopover(); }
  setTimeout(() => { p.remove(); if (!z.children.length && z.hidePopover) try { z.hidePopover(); } catch { /* fermé */ } }, 5000);
}
const boite = $('#boite');
export function ouvrir(titre, html, large) {
  boite.className = large ? 'large' : '';
  boite.innerHTML = `<div class="haut"><h2>${esc(titre)}</h2><button data-a="fermer">Fermer</button></div><div class="contenu pile">${html}</div>`;
  if (!boite.open) boite.showModal();
  boite.scrollTop = 0;
}
export const fermer = () => { if (boite.open) boite.close(); };
actions.fermer = fermer;
boite.addEventListener('close', () => { if (!boite.open) boite.innerHTML = ''; });

let suite = null;
export function confirmer(titre, texte, bouton, f) {
  suite = f;
  ouvrir(titre, `<p>${esc(texte)}</p><div class="rang"><button class="bouton danger" data-a="oui">${esc(bouton)}</button><button class="bouton" data-a="fermer">Annuler</button></div>`);
}
actions.oui = async () => { const f = suite; suite = null; await f?.(); fermer(); };

export async function copier(t, dit = 'Copié.') {
  try { await navigator.clipboard.writeText(t); avis(dit); } catch { avis('La copie automatique est bloquée ici. Sélectionne le texte à la main.'); }
}

const trace = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const I = {
  accueil: trace('<path d="M3 11l9-7 9 7v9h-6v-6H9v6H3z"/>'), roles: trace('<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6M16 4a4 4 0 010 8M18 15c3 .6 4 3 4 6"/>'),
  moi: trace('<path d="M5 3h14v18H5zM9 8h6M9 12h6M9 16h3"/>'), messages: trace('<path d="M3 5h18v12H10l-5 4v-4H3z"/>'),
  calendrier: trace('<path d="M3 6h18v15H3zM3 11h18M8 3v5M16 3v5"/>'), scenario: trace('<path d="M4 3h11l5 5v13H4zM8 12h8M8 16h8"/>'),
  reglages: trace('<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'), technique: trace('<path d="M3 9h18v11H3zM3 9l2-5h14l2 5M8 4L7 9M14 4l-1 5"/>'),
};

// ---------- Calendrier d'un mois ----------
// marques : { '2027-01-06': { type: 'tournage' | 'propose' | 'oui' | 'peutetre' | 'possible', texte, action, id } }
export function calendrierMois(mois, marques, { min, max, vide } = {}) {
  const t = aujourdhui(), jours = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
  const cellule = (d) => {
    if (!d) return '<td></td>';
    const m = marques[d], n = `<b>${+d.slice(8)}</b>${m?.texte ? `<span>${esc(m.texte)}</span>` : ''}`, act = m?.action || (d >= t && vide);
    const cl = [m?.type, d === t && 'jourmeme', d < t && 'passe'].filter(Boolean).join(' ');
    return `<td class="${cl}">${act ? `<button data-a="${act}" data-d="${d}" ${m?.id ? `data-id="${esc(m.id)}"` : ''} aria-label="${esc(dLong(d) + (m?.texte ? ' : ' + m.texte : ''))}">${n}</button>` : `<div>${n}</div>`}</td>`;
  };
  return `<div class="mois"><div class="rang entre"><button class="bouton petit" data-a="mois" data-n="-1" ${min && mois <= min ? 'disabled' : ''}>Précédent</button><h2 aria-live="polite">${dMois(mois + '-01')}</h2><button class="bouton petit" data-a="mois" data-n="1" ${max && mois >= max ? 'disabled' : ''}>Suivant</button></div>
<table><thead><tr>${jours.map((j) => `<th scope="col" abbr="${j}"><span class="long">${j}</span><span class="bref" aria-hidden="true">${j[0]}</span></th>`).join('')}</tr></thead><tbody>${semaines(mois).map((s) => `<tr>${s.map(cellule).join('')}</tr>`).join('')}</tbody></table></div>`;
}
export const legende = (l) => `<ul class="legende">${l.map(([k, t]) => `<li><i class="${k}"></i>${t}</li>`).join('')}</ul>`;

// ---------- Grille des disponibilités : mercredi, samedi, dimanche ----------
const NOMV = { oui: 'disponible', peutetre: 'à confirmer', '': 'indisponible' };
export function grille(valeurs, r, lecture) {
  const D = datesPossibles(r.fin), sem = new Map();
  for (const d of D) { const x = jourDe(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); const k = iso(x); if (!sem.has(k)) sem.set(k, {}); sem.get(k)[jourDe(d).getDay()] = d; }
  let mois = '';
  const lignes = [...sem.values()].map((s) => {
    const m = dMois(s[3] || s[6] || s[0]), t = m !== mois ? `<tr class="mois"><th colspan="3">${m}</th></tr>` : ''; mois = m;
    return t + '<tr>' + [3, 6, 0].map((j) => { const d = s[j]; if (!d) return '<td></td>'; const v = valeurs[d] || '';
      return `<td><button type="button" ${lecture ? 'disabled' : 'data-a="dispo"'} data-d="${d}" data-v="${v}" aria-label="${dJM(d)} : ${NOMV[v]}">${dJM(d)}<span>${v === 'oui' ? 'disponible' : v ? 'à confirmer' : '–'}</span></button></td>`; }).join('') + '</tr>';
  }).join('');
  return `<table class="dispos"><thead><tr><th>Mercredi</th><th>Samedi</th><th>Dimanche</th></tr></thead><tbody>${lignes}</tbody></table>`;
}
export const compte = (v, r) => { const n = nbOui(v), m = +r.minDispos; return `<p><b>${n} date${n > 1 ? 's' : ''} confirmée${n > 1 ? 's' : ''}</b>${m ? `, minimum demandé : ${m}` : ''}</p><div class="jauge ${n >= m ? 'plein' : ''}"><i style="width:${m ? Math.min(100, (n / m) * 100) : 100}%"></i></div>`; };
export const outilsDispos = (v, r) => `<p>Un appui sur une date : disponible. Deux appuis : à confirmer. Trois appuis : indisponible.</p><div class="puces">${[[3, 'Tous les mercredis'], [6, 'Tous les samedis'], [0, 'Tous les dimanches'], [-1, 'Tout effacer']].map(([j, t]) => `<button type="button" data-a="dispoTout" data-j="${j}">${t}</button>`).join('')}</div>
<div id="grille">${grille(v, r)}</div><div id="compte">${compte(v, r)}</div>`;
// Les pages qui affichent la grille renseignent ici où ranger les choix
export const D = { v: {}, r: {}, apres: null };
const redessiner = (d) => { $('#grille').innerHTML = grille(D.v, D.r); $('#compte').innerHTML = compte(D.v, D.r); if (d) $(`#grille [data-d="${d}"]`)?.focus({ preventScroll: true }); D.apres?.(); };
actions.dispo = (el) => { const d = el.dataset.d, v = { '': 'oui', oui: 'peutetre', peutetre: '' }[D.v[d] || '']; if (v) D.v[d] = v; else delete D.v[d]; redessiner(d); };
actions.dispoTout = (el) => { const j = +el.dataset.j; if (j < 0) for (const k of Object.keys(D.v)) delete D.v[k]; else datesPossibles(D.r.fin).filter((d) => jourDe(d).getDay() === j).forEach((d) => { D.v[d] = 'oui'; }); redessiner(); };

// ---------- Ligne de réglage : un intitulé, une explication, une commande ----------
export const ligneReglage = (titre, texte, commande) => `<li><div><b>${titre}</b><p>${texte}</p></div><div class="commande">${commande}</div></li>`;
export const interrupteur = (nom, actif, attrs) => `<button class="inter" role="switch" aria-checked="${!!actif}" aria-label="${nom}" ${attrs}><i></i><span>${actif ? 'Activé' : 'Désactivé'}</span></button>`;

