import { supabase } from './supabase';

export type ImageKind = 'campagne' | 'portee' | 'detail' | 'produit';
export interface ExploreItem {
  id: string; slug: string; name: string; brand_slug: string; brand_name: string;
  current_price: number | null; currency: string; brand_universes: string[] | null;
  image_url: string | null; image_path: string | null; image_kind: ImageKind;
  width: number | null; height: number | null; image_credit: string | null;
}

/** Les tuiles d'Explorer : une par pièce en stock, avec sa plus belle photo autorisée (vue explore_feed). */
export async function fetchExplore(): Promise<ExploreItem[]> {
  const { data, error } = await supabase.from('explore_feed').select('*');
  if (!error) return (data ?? []) as ExploreItem[];
  // Vue pas encore installée : mêmes règles, avec la photo de la fiche
  const [{ data: ps, error: e1 }, { data: bs }] = await Promise.all([
    supabase.from('public_products').select('id, slug, name, brand_id, brand_slug, brand_name, brand_kind, current_price, currency, brand_universes, image_url, image_path, image_credit, availability'),
    supabase.from('brands').select('id, photo_consent_at'),
  ]);
  if (e1) throw e1;
  const ok = new Set((bs ?? []).filter((b: { photo_consent_at: string | null }) => b.photo_consent_at).map((b: { id: string }) => b.id));
  return (ps ?? [])
    .filter((p: Record<string, unknown>) => ok.has(p.brand_id as string) && p.brand_kind !== 'retailer' && p.brand_slug !== 'rufus-paris' && p.availability === 'in_stock' && (p.image_url || p.image_path))
    .map((p: Record<string, unknown>) => ({ ...(p as unknown as ExploreItem), image_kind: 'produit' as ImageKind, width: null, height: null }));
}

/** Type de pièce, pour alterner hauts, bas et accessoires dans la grille. */
export function pieceType(name: string): 'haut' | 'bas' | 'accessoire' | 'autre' {
  const n = name.toLowerCase();
  if (/pant|jean|denim pant|jogg|short|bootcut|trouser|cargo|sweatpant|track ?pant|trackpant|pantalon|jupe|skirt/.test(n)) return 'bas';
  if (/cap\b|casquette|beanie|bonnet|bag|sac|pouch|trousse|chaussette|sock|sandal|claquette|dog tag|carabiner|ring|bague|collier|necklace|bracelet|wallet|ceinture|belt/.test(n)) return 'accessoire';
  if (/tee|t-shirt|shirt|hoodie|zip|sweat|knit|pull|jacket|veste|puffer|windbreaker|longsleeve|maillot|chemise|polo|crewneck|sherpa|gilet|bomber|top/.test(n)) return 'haut';
  return 'autre';
}

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1_000_000) / 1_000_000; };
}
function shuffle<T>(a: T[], r: () => number): T[] {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}
const KIND_RANK: Record<ImageKind, number> = { campagne: 0, portee: 1, detail: 2, produit: 3 };

/**
 * Un « tour » de la grille : chaque pièce une seule fois.
 * Les marques passent à tour de rôle (les petites marques apparaissent donc aussi tôt que les grandes),
 * jamais la même marque à moins de GAP tuiles, et on évite deux types de pièce ou deux univers identiques à la suite.
 */
export function mixRound(items: ExploreItem[], seed: number, GAP = 4): ExploreItem[] {
  const r = rng(seed);
  const byBrand = new Map<string, ExploreItem[]>();
  for (const it of shuffle(items, r)) byBrand.set(it.brand_slug, [...(byBrand.get(it.brand_slug) ?? []), it]);
  // Dans chaque marque : les photos portées et de campagne d'abord, avec un peu de hasard
  for (const [k, list] of byBrand) byBrand.set(k, list.sort((a, b) => KIND_RANK[a.image_kind] - KIND_RANK[b.image_kind] + (r() - 0.5) * 1.6));
  const out: ExploreItem[] = [];
  const total = items.length;
  while (out.length < total) {
    const recent = out.slice(-GAP).map((x) => x.brand_slug);
    const last = out[out.length - 1];
    const cands = shuffle([...byBrand.entries()].filter(([, l]) => l.length > 0), r)
      // les marques qui ont encore le plus de pièces passent un peu plus souvent, sans écraser les petites
      .map(([b, l]) => ({ b, l, score: (recent.includes(b) ? 100 : 0)
        + (last && pieceType(l[0].name) === pieceType(last.name) ? 3 : 0)
        + (last && (l[0].brand_universes?.[0] ?? '') === (last.brand_universes?.[0] ?? '') ? 2 : 0)
        - Math.sqrt(l.length) + r() * 2 }))
      .sort((a, b) => a.score - b.score);
    const pick = cands[0];
    out.push(pick.l.shift()!);
  }
  return out;
}

/** Graine propre à la visite : un ordre différent à chaque visite, stable pendant la visite. */
export function visitSeed(): number {
  try {
    const k = 'pf:explore:seed'; const v = sessionStorage.getItem(k);
    if (v) return Number(v);
    const s = Math.floor(Math.random() * 1e9); sessionStorage.setItem(k, String(s)); return s;
  } catch { return Math.floor(Math.random() * 1e9); }
}

/** Image en petite taille pour la grille (les boutiques Shopify redimensionnent à la volée). */
export function thumb(url: string, w = 600): string {
  if (/cdn\.shopify\.com|\/cdn\/shop\//.test(url)) return url.replace(/([?&])width=\d+/, '$1').replace(/[?&]$/, '') + (url.includes('?') ? '&' : '?') + `width=${w}`;
  return url;
}
