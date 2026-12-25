import type { PublicProduct } from './types';

/**
 * Explorer : règles de la mosaïque (types de pièces, mélange, placement).
 * Tout est en lecture seule et sans dépendance : testable avec `npm test`.
 */

/** Marques à ne jamais montrer dans Explorer, en plus des enseignes et des marques sans accord photo */
export const EXPLORE_EXCLUDED_BRANDS = ['rufus-paris'];
/** Nombre de pièces chargées à la fois */
export const EXPLORE_BATCH = 24;
/** Une marque ne revient pas avant 4 autres tuiles (il en reste au moins 3 si une photo ne charge pas) */
export const BRAND_GAP = 4;

export type ExploreItem = Pick<PublicProduct, 'id' | 'brand_id' | 'brand_slug' | 'brand_name' | 'brand_kind' | 'slug' | 'name' | 'image_url' | 'image_path' | 'brand_universes'>;
export type PieceType = 'haut' | 'bas' | 'accessoire';

// L'ordre compte : « Denim Bomber » est un haut, « Selvedge Jeans » un bas, « Scarf Flannel » une chemise.
const ACCESSORY = /\b(casquette|cap|bob|beanie|bonnet|sac|bag|pouch|trousse|tote|belt|ceinture|chaussettes?|socks?|sandales?|sneakers?|doubletongue|boots?|dog tag|collier|necklace|bracelet|bague|lunettes|gants?|gloves?|écharpe|foulard|cravate|scarf(?! flannel)|mousqueton|carabiner)\b/i;
const TOP = /\b(bomber|jacket|veste|puffer|doudoune|windbreaker|sherpa|parka|manteau|coat|blouson|hoodie|sweat|crewneck|zip|t-shirt|tee|maillot|chemise|shirt|flannel|polo|pull|knit|longsleeves?|débardeur)\b/i;
const BOTTOM = /\b(pants?|pantalon|trackpants?|sweatpants?|jogging|jogger|jeans?|denim|bootcut|cargo|shorts?|jorts?|jupe|skirt|legging)\b/i;

/** Le type n'existe pas dans la base : il est déduit du nom (haut par défaut). */
export function pieceType(name: string): PieceType {
  if (ACCESSORY.test(name)) return 'accessoire';
  if (TOP.test(name)) return 'haut';
  return BOTTOM.test(name) ? 'bas' : 'haut';
}

const count = <T, K>(list: T[], key: (x: T) => K) => {
  const m = new Map<K, number>();
  for (const x of list) m.set(key(x), (m.get(key(x)) ?? 0) + 1);
  return m;
};

function attempt(items: ExploreItem[], tail: ExploreItem[], rng: () => number, gap: number): ExploreItem[] | null {
  const types = new Map(items.map((p) => [p.id, pieceType(p.name)]));
  const share = count(items, (p) => types.get(p.id)!);
  const size = count(items, (p) => p.brand_id);
  const maxSize = Math.max(...size.values());
  const recent = new Set(tail.slice(-EXPLORE_BATCH).map((p) => p.id));
  const left = [...items];
  const remaining = new Map(size);
  const placed = new Map<PieceType, number>();
  const out: ExploreItem[] = [];

  while (left.length) {
    const before = gap ? [...tail.slice(-gap), ...out].slice(-gap) : [];
    const blocked = new Set(before.map((p) => p.brand_id));
    const last = before[before.length - 1];
    let best = -1; let bestScore = -Infinity;
    for (let i = 0; i < left.length; i++) {
      const p = left[i];
      if (blocked.has(p.brand_id)) continue;
      const type = types.get(p.id)!;
      let s = rng() * 1.6;
      // Types : chacun revient au rythme de sa part dans le catalogue
      s += ((share.get(type)! * (out.length + 1)) / items.length - (placed.get(type) ?? 0)) * 1.2;
      if (last) {
        if (pieceType(last.name) === type) s -= 0.3;
        const common = (p.brand_universes ?? []).filter((u) => (last.brand_universes ?? []).includes(u)).length;
        s -= common * 0.7;
      }
      // Coup de pouce aux marques qui ont peu de pièces : elles passent plus tôt
      s += (1 - size.get(p.brand_id)! / maxSize) * 0.9;
      // Une marque qui a encore beaucoup de pièces à placer devient prioritaire, sinon elle finirait en bloc
      const pressure = (remaining.get(p.brand_id)! * (gap + 1)) / (left.length + gap);
      if (pressure > 0.6) s += (pressure - 0.6) * 12;
      // Nouveau tour : ce qu'on vient de voir ne revient pas tout de suite
      if (recent.has(p.id) && out.length < EXPLORE_BATCH) s -= 6;
      if (s > bestScore) { bestScore = s; best = i; }
    }
    if (best < 0) return null;
    const [p] = left.splice(best, 1);
    const t = types.get(p.id)!;
    placed.set(t, (placed.get(t) ?? 0) + 1);
    remaining.set(p.brand_id, remaining.get(p.brand_id)! - 1);
    out.push(p);
  }
  return out;
}

/**
 * Un tour complet : chaque pièce une seule fois, dans un ordre tiré au hasard.
 * `tail` = la fin du tour précédent, pour que les règles tiennent aussi au passage d'un tour à l'autre.
 */
export function buildRound(items: ExploreItem[], tail: ExploreItem[] = [], rng: () => number = Math.random): ExploreItem[] {
  if (!items.length) return [];
  for (let gap = BRAND_GAP; gap > 0; gap--) {
    for (let i = 0; i < 12; i++) {
      const r = attempt(items, tail, rng, gap);
      if (r) return r;
    }
  }
  // Une seule marque au catalogue : l'écart est impossible à tenir
  return attempt(items, [], rng, 0)!;
}

/** Photo Shopify en petite taille : remplace la largeur si elle est déjà dans l'adresse. Autres images : inchangées. */
export function thumbUrl(url: string, width = 600): string {
  try {
    const u = new URL(url);
    if (u.hostname !== 'cdn.shopify.com' && !u.pathname.startsWith('/cdn/shop/')) return url;
    u.searchParams.set('width', String(width));
    return u.toString();
  } catch { return url; }
}

export interface MasonryTile { key: string; brand: string; ratio: number; round: number }
export interface Placed { x: number; y: number; w: number; h: number; col: number }
export interface MasonryLayout { tiles: Placed[]; marks: { round: number; y: number }[]; height: number }

/**
 * Place les tuiles dans la colonne la moins remplie. Une position ne dépend que des tuiles précédentes :
 * ajouter des pièces à la fin ne déplace jamais celles qui sont déjà affichées.
 */
export function layoutMasonry(tiles: MasonryTile[], o: { width: number; cols: number; gap: number; caption: number; mark: number }): MasonryLayout {
  const w = (o.width - o.gap * (o.cols - 1)) / o.cols;
  const bottoms = new Array<number>(o.cols).fill(0);
  const placed: Placed[] = [];
  const marks: MasonryLayout['marks'] = [];
  tiles.forEach((t, i) => {
    if (i > 0 && t.round !== tiles[i - 1].round) {
      const y = Math.max(...bottoms);
      marks.push({ round: t.round, y });
      bottoms.fill(y + o.mark);
    }
    const h = w / t.ratio + o.caption;
    const order = bottoms.map((_, c) => c).sort((a, b) => bottoms[a] - bottoms[b] || a - b);
    const touches = (c: number) => {
      const y = bottoms[c];
      for (let j = Math.max(0, i - o.cols * 4); j < i; j++) {
        const p = placed[j];
        if (tiles[j].brand === t.brand && Math.abs(p.col - c) <= 1 && p.y < y + h + o.gap && p.y + p.h + o.gap >= y) return true;
      }
      return false;
    };
    const near = order.filter((c) => bottoms[c] - bottoms[order[0]] <= w);
    const col = near.find((c) => !touches(c)) ?? order[0];
    placed.push({ x: col * (w + o.gap), y: bottoms[col], w, h, col });
    bottoms[col] += h + o.gap;
  });
  return { tiles: placed, marks, height: tiles.length ? Math.max(...bottoms) : 0 };
}
