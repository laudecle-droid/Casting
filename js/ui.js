// Interface commune : actions, boîtes de dialogue, avis, dessins.
import { $, $$, esc, message, datesPossibles, dJM, dMois, nbOui, jourDe, iso } from './outils.js';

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
export const marque = '<svg viewBox="0 0 100 74" aria-hidden="true"><path d="M14 14h72v9H14zM45.5 23h9v40h-9z" fill="none" stroke="var(--terre)" stroke-width="1.5"/></svg>';

// Le plateau vide, au trait : un projecteur éclaire la marque au sol qui attend son acteur
const T = (x, y, e, r, plein) => `<g transform="translate(${x} ${y}) scale(${e} ${e * .5}) rotate(${r})"><path d="M-60-8h120V8H8v66H-8V8h-52z" fill="${plein ? 'var(--terre)' : 'var(--fond)'}" stroke="${plein ? 'none' : 'var(--doux)'}" stroke-width="1.6" vector-effect="non-scaling-stroke"/></g>`;
export const plateau = `<svg viewBox="0 0 560 440" role="img" aria-label="Un plateau de tournage vide : un projecteur éclaire une marque au sol qui attend son acteur."><g fill="none" stroke="var(--encre)" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">
<path d="M389 113L112 338A168 46 0 00437 338L431 141z" fill="var(--terre)" fill-opacity=".07" stroke="none"/><ellipse cx="274" cy="338" rx="166" ry="46" fill="var(--terre)" fill-opacity=".1" stroke="none"/>
<path d="M20 262h520" stroke="var(--trait)"/>
<path d="M460 118v236M460 236l-44 128M460 236l46 128" /><circle cx="460" cy="236" r="4" fill="var(--fond)"/>
<path d="M404 66l62-22 26 52-61 45z" fill="var(--fond)"/><path d="M389 113l15-47 27 75z" fill="var(--fond)"/><path d="M389 113l42 28" stroke="var(--terre)"/><path d="M404 66l-24-12 58-26 28 16" fill="var(--fond)"/><path d="M431 141l4 22 52-38 5-29" fill="var(--fond)"/><path d="M430 74l40 6M437 88l40 5" stroke="var(--doux)"/></g>
${T(274, 326, 1, 0, 1)}${T(92, 296, .42, -16)}${T(70, 396, .66, -18)}${T(488, 398, .6, 14)}</svg>`;

// ---------- Grille des disponibilités : mercredi, samedi, dimanche ----------
const NOMV = { oui: 'disponible', peutetre: 'peut-être', '': 'pas disponible' };
export function grille(valeurs, r, lecture) {
  const D = datesPossibles(r.fin), sem = new Map();
  for (const d of D) { const x = jourDe(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); const k = iso(x); if (!sem.has(k)) sem.set(k, {}); sem.get(k)[jourDe(d).getDay()] = d; }
  let mois = '';
  const lignes = [...sem.values()].map((s) => {
    const m = dMois(s[3] || s[6] || s[0]), t = m !== mois ? `<tr class="mois"><th colspan="3">${m}</th></tr>` : ''; mois = m;
    return t + '<tr>' + [3, 6, 0].map((j) => { const d = s[j]; if (!d) return '<td></td>'; const v = valeurs[d] || '';
      return `<td><button type="button" ${lecture ? 'disabled' : 'data-a="dispo"'} data-d="${d}" data-v="${v}" aria-label="${dJM(d)} : ${NOMV[v]}">${dJM(d)}<span>${v === 'oui' ? 'oui' : v ? 'peut-être' : '–'}</span></button></td>`; }).join('') + '</tr>';
  }).join('');
  return `<table class="dispos"><thead><tr><th>Mercredi</th><th>Samedi</th><th>Dimanche</th></tr></thead><tbody>${lignes}</tbody></table>`;
}
export const compte = (v, r) => { const n = nbOui(v), m = +r.minDispos; return `<p><b>${n} date${n > 1 ? 's' : ''} sûre${n > 1 ? 's' : ''}</b>${m ? `, ${m} au minimum` : ''}</p><div class="jauge ${n >= m ? 'plein' : ''}"><i style="width:${m ? Math.min(100, (n / m) * 100) : 100}%"></i></div>`; };
export const outilsDispos = (v, r) => `<p>Touche une date une fois si tu es disponible, deux fois pour « peut-être ».</p><div class="puces">${[[3, 'Tous les mercredis'], [6, 'Tous les samedis'], [0, 'Tous les dimanches'], [-1, 'Tout effacer']].map(([j, t]) => `<button type="button" data-a="dispoTout" data-j="${j}">${t}</button>`).join('')}</div>
<div id="grille">${grille(v, r)}</div><div id="compte">${compte(v, r)}</div>`;
// Les pages qui affichent la grille renseignent ici où ranger les choix
export const D = { v: {}, r: {}, apres: null };
const redessiner = (d) => { $('#grille').innerHTML = grille(D.v, D.r); $('#compte').innerHTML = compte(D.v, D.r); if (d) $(`#grille [data-d="${d}"]`)?.focus({ preventScroll: true }); D.apres?.(); };
actions.dispo = (el) => { const d = el.dataset.d, v = { '': 'oui', oui: 'peutetre', peutetre: '' }[D.v[d] || '']; if (v) D.v[d] = v; else delete D.v[d]; redessiner(d); };
actions.dispoTout = (el) => { const j = +el.dataset.j; if (j < 0) for (const k of Object.keys(D.v)) delete D.v[k]; else datesPossibles(D.r.fin).filter((d) => jourDe(d).getDay() === j).forEach((d) => { D.v[d] = 'oui'; }); redessiner(); };

export const suivant = (racine) => $$('[autofocus]', racine)[0]?.focus();
