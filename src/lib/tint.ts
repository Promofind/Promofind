/** Couleurs de fond « premium » tirées de la charte d'une marque. */
const hexToRgb = (h: string) => { const m = h.replace('#', ''); const n = parseInt(m.length === 3 ? m.split('').map((c) => c + c).join('') : m, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const toHex = (r: number[]) => '#' + r.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const sat = (h: string) => { const [r, g, b] = hexToRgb(h).map((v) => v / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx === 0 ? 0 : (mx - mn) / mx; };
export const mix = (a: string, b: string, t: number) => { const x = hexToRgb(a), y = hexToRgb(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };

export type BrandColors = { color_primary?: string | null; color_background?: string | null; color_accent?: string | null; color_secondary?: string | null; font_heading?: string | null } | null | undefined;

/** La couleur la plus « vivante » de la marque, assombrie pour servir de fond derrière du texte blanc. */
export function brandTone(c: BrandColors, fallback = '#3A3A3D') {
  // La couleur principale de la marque d'abord (Neon et Orem = rose), l'accent seulement si la principale est noire, blanche ou grise
  const ok = (x?: string | null): x is string => !!x && /^#[0-9a-f]{3,6}$/i.test(x);
  for (const x of [c?.color_primary, c?.color_accent, c?.color_secondary]) if (ok(x) && sat(x) > 0.3) return x;
  const any = [c?.color_primary, c?.color_accent, c?.color_background].find(ok);
  return any ?? fallback;
}
export const deep = (c: BrandColors) => mix(brandTone(c), '#0B0B0C', sat(brandTone(c)) > 0.25 ? 0.5 : 0.72);
