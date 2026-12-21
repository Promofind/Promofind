const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// Recherche tolérante : fautes de frappe (1 à 2 lettres), début de mot, et mots français ↔ anglais des fiches
const SYN: Record<string, string[]> = {
  pull: ['knit', 'sweater', 'pull', 'maille', 'crewneck'], jogging: ['jogging', 'jogger', 'pant', 'sweatpant', 'pantalon'], pantalon: ['pant', 'jean', 'pantalon', 'trouser'],
  veste: ['jacket', 'veste', 'zip', 'blouson'], casquette: ['cap', 'casquette', 'hat'], bonnet: ['beanie', 'bonnet'], sac: ['bag', 'sac', 'pouch', 'tote'],
  tshirt: ['tee', 't-shirt', 'tshirt'], hoodie: ['hoodie', 'hood', 'zipup', 'sweat'], sweat: ['sweat', 'hoodie', 'crewneck'], jean: ['jean', 'denim', 'selvedge'],
  peint: ['painted', 'paint', 'peint'], chaussettes: ['sock', 'chaussette'], doudoune: ['puffer', 'puff', 'doudoune'], short: ['short'],
};
function lev(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { let prev = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; } }
  return d[b.length];
}
function wordMatches(w: string, tokens: string[], hay: string) {
  const forms = SYN[w.replace(/s$/, '').replace('-', '')] ?? [w];
  return forms.some((f) => hay.includes(f) || tokens.some((t) => t.startsWith(f) || (f.length >= 4 && lev(f, t.slice(0, f.length + 1)) <= (f.length >= 7 ? 2 : 1))));
}
export function fuzzyMatch(query: string, text: string) {
  const words = norm(query).split(/[\s,]+/).filter(Boolean);
  const hay = norm(text); const tokens = hay.split(/[^a-z0-9]+/).filter(Boolean);
  return words.every((w) => wordMatches(w, tokens, hay));
}
