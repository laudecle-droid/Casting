// Lecture automatique du scénario : scènes, décors, personnages présents.
// Rien n'est inventé ni réécrit : on relève seulement ce que le texte contient.
// Format attendu : « Scène 4b : EXT.RUE – JOUR », puis NOM EN CAPITALES au-dessus de chaque réplique.
const TITRE = /^\s*sc[eè]ne\s+(\d+\s?[a-z]?)\b\s*[:.–-]*\s*(.*)$/i;
const MAJ = 'A-ZÀ-ÖØ-ÞŒ';
const NOM = new RegExp(`^((?:L['’])?[${MAJ}][${MAJ}'’-]+(?:\\s+(?:[${MAJ}][${MAJ}'’-]*|\\d+))*)(?=$|[\\s,(:])(.*)$`);
const CAPITALES = new RegExp(`(?:[${MAJ}]['’])?[${MAJ}][${MAJ}-]{2,}(?:\\s+(?:[${MAJ}][${MAJ}'’-]+|\\d+)(?![a-zà-ÿ]))*`, 'g');
const PAS_UN_NOM = new Set(['AFP', 'GAV', 'INT', 'EXT', 'JOUR', 'NUIT', 'SMS', 'IGPN', 'BFM', 'LCI', 'FIN', 'NOIR', 'CARTON', 'FLASHBACK', 'FLASH-BACK', 'COUPE', 'CUT', 'SCENE', 'VOIX', 'OFF', 'TITRE', 'GENERIQUE', 'COVID', 'RTL', 'ADN', 'URL']);

export const sansAccent = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// Clé de comparaison : sans accents, sans article, sans ponctuation
export const cle = (t) => sansAccent(String(t)).toUpperCase().replace(/’/g, "'").replace(/^\s*(LES|LE|LA|L')\s*/, '').replace(/[^A-Z0-9]+/g, ' ').trim();
const joli = (t) => t.toLowerCase().replace(/(^|[\s'’-])([a-zà-ÿœ])/g, (_, a, b) => a + b.toUpperCase()).replace(/\b(De|Du|Des|Et|À)\b/g, (x) => x.toLowerCase()).replace(/^./, (x) => x.toUpperCase());
const phrase = (t) => { const x = t.trim().replace(/\s+/g, ' ').toLowerCase(); return x.charAt(0).toUpperCase() + x.slice(1); };

export function decouper(texte) {
  const S = []; let s = null;
  for (const l of String(texte || '').split(/\r?\n/)) {
    const m = l.match(TITRE);
    if (m) {
      const h = m[2].match(/^(INT\.?\s*\/\s*EXT|INT|EXT)?\s*\.?\s*(.*?)(?:\s*[–—-]\s*(JOUR|NUIT|MATIN|SOIR|AUBE|CR[EÉ]PUSCULE)\b.*)?$/i);
      const ou = { INT: 'intérieur', EXT: 'extérieur' }[(h[1] || '').toUpperCase().replace('.', '')] || (h[1] ? 'intérieur et extérieur' : '');
      s = { num: m[1].replace(/\s/g, '').toLowerCase(), lieu: phrase(h[2] || '') || 'Lieu à préciser', moment: phrase([ou, h[3]].filter(Boolean).join(', ')), lignes: [], titre: l.trim() };
      S.push(s);
    } else if (s && !/^\s*(•|partie\s+[\divx]+\b)/i.test(l)) s.lignes.push(l);
  }
  return S;
}

function ecart(a, b) { // distance entre deux noms, pour repérer une faute de frappe
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = q; }
  return p[b.length];
}

// connus : [{ id, nom, alias: [] }], les rôles déjà enregistrés
export function analyser(texte, connus = []) {
  const scenes = decouper(texte), P = new Map();
  const noter = (brut, s, parle) => {
    const k = cle(brut); if (k.length < 3 || PAS_UN_NOM.has(k) || /^\d/.test(k)) return;
    const p = P.get(k) || { cle: k, nom: joli(brut.replace(/^\s*(LES|LE|LA|L['’])\s*/, '')), repliques: 0, dits: new Set(), cites: new Set() };
    P.set(k, p); (parle ? p.dits : p.cites).add(s.num); if (parle) p.repliques++;
  };
  for (const s of scenes) {
    s.actions = []; let dialogue = false;
    s.lignes.forEach((l, i) => {
      const t = l.trim(); if (!t) { if (dialogue !== 'attend') dialogue = false; return; }
      if (/^https?:/.test(t)) return;
      const m = t.match(NOM), suite = s.lignes.slice(i + 1).find((x) => x.trim());
      if (m && t.length < 110 && suite && !/[.!?…]$/.test(t) && !/^[^a-zà-ÿ]*$/.test(m[2].trim() || 'x') && cle(m[1]).length > 2 && !PAS_UN_NOM.has(cle(m[1]))) { noter(m[1], s, true); dialogue = 'attend'; return; }
      if (dialogue) { dialogue = true; return; }
      s.actions.push(t); (t.match(CAPITALES) || []).forEach((x) => noter(x, s, false));
    });
  }
  // Regroupe ce qui désigne la même personne : alias déjà validés, fautes de frappe, prénom seul et nom complet
  const L = [...P.values()].sort((a, b) => b.repliques - a.repliques || b.cites.size - a.cites.size), vers = new Map();
  const surRole = (k) => connus.find((r) => cle(r.nom) === k || (r.alias || []).includes(k));
  const garde = [];
  for (const p of L) {
    const role = surRole(p.cle);
    const q = garde.find((g) => (role && g.role === role) || (!role && ((p.cle.length > 5 && g.cle.length > 5 && !/\d/.test(p.cle + g.cle) && ecart(p.cle, g.cle) <= 2)
      || (!/\s/.test(g.cle) && p.cle.startsWith(g.cle + ' ') && !/(JEUNE|\d)$/.test(p.cle)) || (!/\s/.test(p.cle) && g.cle.startsWith(p.cle + ' ') && !/(JEUNE|\d)$/.test(g.cle)))));
    if (!q) { garde.push({ ...p, role, alias: [p.cle] }); vers.set(p.cle, p.cle); continue; }
    q.repliques += p.repliques; p.dits.forEach((x) => q.dits.add(x)); p.cites.forEach((x) => q.cites.add(x)); q.alias.push(p.cle); vers.set(p.cle, q.cle);
    if (!q.role && p.nom.length > q.nom.length && p.cle.startsWith(q.cle)) q.nom = p.nom;
  }
  // Présences muettes : le nom est sujet d'une phrase d'action
  for (const p of garde) {
    const court = [...new Set(p.alias.flatMap((a) => (/\d/.test(a) ? [a] : [a, a.split(' ')[0]])))].filter((x) => x.length > 2 && !['TROIS', 'DEUX', 'AGENT'].includes(x));
    p.doute = new Set();
    for (const s of scenes) {
      if (p.dits.has(s.num) || p.cites.has(s.num)) continue;
      const t = ' ' + sansAccent(s.actions.join(' . ')).toUpperCase().replace(/\b(LES|LE|LA)\s+/g, '').replace(/L['’]/g, '');
      const cite = court.some((n) => new RegExp(`(?:^|[^A-Z])${n}(?:[^A-Z0-9]|$)`).test(t)); if (!cite) continue;
      const sujet = court.some((n) => new RegExp(`(?:[.!?…]\\s*|\\sET\\s|^\\s*)${n}(?:\\s|,)`).test(t));
      // Deux âges d'un même personnage : on ne retient que celui qui est déjà dans la scène
      const jumeau = garde.some((g) => g !== p && g.cle.split(' ')[0] === p.cle.split(' ')[0] && (g.dits.has(s.num) || g.cites.has(s.num)));
      if (!jumeau) (sujet ? p.cites : p.doute).add(s.num);
    }
  }
  const total = scenes.length || 1;
  // Les noms propres retrouvent leur majuscule dans les noms de lieux
  const propres = new Set(garde.filter((p) => p.repliques && !p.alias.some((a) => /\d/.test(a))).map((p) => p.cle.split(' ')[0]));
  const nomLieu = (l) => l.replace(/\b(de |d['’])([a-zà-ÿ]+)/g, (t, a, b) => (propres.has(cle(b)) && !/^(patron|juge|professeur|agent)$/.test(b) ? a + joli(b) : t));
  return {
    scenes: scenes.map(({ num, lieu, moment }) => ({ num, lieu: nomLieu(lieu), moment })),
    personnages: garde.map((p) => { const presents = [...new Set([...p.dits, ...p.cites])];
      return { cle: p.cle, nom: p.role?.nom || p.nom, id: p.role?.id, alias: p.alias, repliques: p.repliques, presents, doute: [...p.doute], poids: p.role?.poids || (p.repliques >= 15 || presents.length / total > .4 ? 'principal' : p.repliques >= 2 ? 'secondaire' : 'figurant') }; })
      .sort((a, b) => b.repliques - a.repliques || b.presents.length - a.presents.length),
  };
}
