import { EXPLORE_EXCLUDED_BRANDS, type ExploreItem } from './explore';
import { supabase } from './supabase';
import type { Brand, Campaign, FeaturedProduct, HomeBlock, PublicProduct, Promotion, Sector } from './types';

async function run<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return (data ?? ([] as unknown)) as T;
}

/** Classement unique des marques : les plus vues ces 7 jours d'abord (la 1re = tendance), puis sur 30 jours */
type Rank = Map<string, { rank: number; v7: number; pinned: boolean }>;
let rankCache: { at: number; p: Promise<Rank> } | null = null;
export const fetchBrandRank = (): Promise<Rank> => {
  if (!rankCache || Date.now() - rankCache.at > 5 * 60_000) {
    rankCache = { at: Date.now(), p: Promise.resolve(supabase.rpc('brand_popularity')).then(({ data, error }) => {
      if (error || !data) return new Map() as Rank;
      return new Map((data as { brand_id: string; views_7d: number; rank: number; pinned: boolean }[]).map((r) => [r.brand_id, { rank: Number(r.rank), v7: Number(r.views_7d), pinned: !!r.pinned }]));
    }).catch(() => new Map() as Rank) };
  }
  return rankCache.p;
};
const rankOf = (r: Rank, id: string) => r.get(id)?.rank ?? 9999;
async function byRank<T extends { id: string }>(list: T[]): Promise<T[]> {
  const r = await fetchBrandRank();
  return [...list].sort((a, b) => rankOf(r, a.id) - rankOf(r, b.id));
}

export const fetchHomeBlocks = () => run<HomeBlock[]>(supabase.from('home_blocks').select('*').eq('is_active', true).order('position'));

export const fetchFeaturedBrands = async () => byRank(await run<(Brand & { storefronts: { status: string; color_primary: string; color_background: string } | null })[]>(
    supabase.from('brands').select('*, storefronts!inner(status, color_primary, color_background)')
      .eq('kind', 'independent').eq('status', 'published').eq('is_featured', true).eq('storefronts.status', 'published')
      .order('featured_order', { ascending: true, nullsFirst: false }).limit(8),
  ));

export const fetchIndependentBrands = async (opts: { newOnly?: boolean; limit?: number; sector?: string; search?: string } = {}) => {
  let q = supabase.from('brands').select('*, storefronts!inner(status, color_primary, color_background, color_accent, color_secondary, font_heading), brand_sectors(sector_id)')
    .eq('kind', 'independent').eq('status', 'published').eq('storefronts.status', 'published');
  if (opts.newOnly) q = q.eq('is_new', true);
  if (opts.search) q = q.ilike('name', `%${opts.search}%`);
  q = q.order('published_at', { ascending: false, nullsFirst: false });
  if (opts.limit) q = q.limit(opts.limit);
  return byRank(await run<(Brand & { storefronts: { color_primary: string; color_background: string; color_accent?: string; color_secondary?: string; font_heading?: string } | null; brand_sectors: { sector_id: string }[] })[]>(q));
};

export const fetchFeatured = (homeOnly = false, limit = 24) => {
  let q = supabase.from('active_featured').select('*').order('position');
  if (homeOnly) q = q.eq('show_on_home', true);
  return run<FeaturedProduct[]>(q.limit(limit));
};

export const fetchActivePromotions = (limit = 12, brandId?: string) => {
  let q = supabase.from('active_promotions').select('*').order('ends_at', { ascending: true, nullsFirst: false });
  if (brandId) q = q.eq('brand_id', brandId);
  return run<Promotion[]>(q.limit(limit));
};

export const fetchVerifiedDeals = (limit = 8) =>
  run<PublicProduct[]>(supabase.from('public_products').select('*').not('discount_percent', 'is', null).order('discount_percent', { ascending: false }).limit(limit));

export const fetchSectors = () => run<Sector[]>(supabase.from('sectors').select('*').eq('is_active', true).order('position'));

export const fetchCampaigns = (placement: string) =>
  run<Campaign[]>(supabase.from('active_campaigns').select('*').eq('placement', placement).limit(1));

/** Alterne les marques pour qu'une rangée ne montre pas dix fois la même */
async function mixBrands(list: PublicProduct[], limit: number): Promise<PublicProduct[]> {
  const r = await fetchBrandRank();
  const groups = new Map<string, PublicProduct[]>();
  for (const p of list) groups.set(p.brand_id, [...(groups.get(p.brand_id) ?? []), p]);
  const out: PublicProduct[] = [];
  const queues = [...groups.entries()].sort((a, b) => rankOf(r, a[0]) - rankOf(r, b[0])).map(([, q]) => q);
  while (out.length < limit && queues.some((q) => q.length)) for (const q of queues) { const p = q.shift(); if (p && out.length < limit) out.push(p); }
  return out;
}

export const fetchNewProducts = async (limit = 12) =>
  mixBrands(await run<PublicProduct[]>(supabase.from('public_products').select('*').eq('brand_kind', 'independent').order('created_at', { ascending: false }).limit(limit * 4)), limit);

export const fetchSmallPrices = async (max = 50, limit = 12) =>
  mixBrands(await run<PublicProduct[]>(supabase.from('public_products').select('*').lte('current_price', max).not('current_price', 'is', null).order('current_price', { ascending: true }).limit(limit * 4)), limit);

/** Tout le catalogue des marques indépendantes (page Boutique), mélangé pour alterner les marques */
export const fetchShop = async () => {
  const rows = await run<PublicProduct[]>(supabase.from('public_products').select('*').eq('brand_kind', 'independent').eq('is_basic', false).order('created_at', { ascending: false }).limit(600));
  return mixBrands(rows, rows.length);
};

/** Les pièces introuvables : sélection éditoriale PromoFind (prix vérifiés uniquement) */
export const fetchHighlights = async (limit = 16) =>
  mixBrands(await run<PublicProduct[]>(supabase.from('public_products').select('*').eq('is_highlight', true).eq('verification_status', 'verified').limit(limit * 2)), limit);

/** Les vraies nouveautés : dernières pièces ajoutées (date d'ajout réelle), hors sélection « Pièces à part » */
export const fetchNewArrivals = async (limit = 12) =>
  mixBrands(await run<PublicProduct[]>(supabase.from('public_products').select('*').eq('brand_kind', 'independent').eq('is_highlight', false).eq('is_basic', false)
    .order('created_at', { ascending: false }).limit(limit * 3)), limit);

/** Tout le catalogue indépendant sélectionné (hors basiques), pour composer les univers */
export const fetchSelection = () =>
  run<PublicProduct[]>(supabase.from('public_products').select('*').eq('brand_kind', 'independent').eq('is_basic', false).order('created_at', { ascending: false }).limit(400));

/** Un univers : ses pièces sélectionnées et ses marques */
export const fetchUniverse = async (label: string) => {
  const [items, brands] = await Promise.all([
    run<PublicProduct[]>(supabase.from('public_products').select('*').eq('brand_kind', 'independent').eq('is_basic', false).contains('brand_universes', [label]).order('is_highlight', { ascending: false }).order('created_at', { ascending: false }).limit(120)),
    run<(Brand & { universes?: string[]; origin_country?: string | null; storefronts: { status: string; color_primary: string; color_background: string; color_accent?: string; color_secondary?: string; font_heading?: string } | null })[]>(
      supabase.from('brands').select('*, storefronts!inner(status, color_primary, color_background, color_accent, color_secondary, font_heading)').eq('kind', 'independent').eq('status', 'published').eq('storefronts.status', 'published').contains('universes', [label])),
  ]);
  return { items: await mixBrands(items, items.length), brands: await byRank(brands) };
};

/**
 * Explorer : pièces en stock, avec photo, des marques indépendantes qui ont donné leur accord photo.
 * L'accord (photo_consent_at) n'est pas dans la vue public_products : on lit d'abord les marques autorisées.
 */
export const fetchExplore = async (): Promise<ExploreItem[]> => {
  // Vue explore_feed : mêmes règles, avec la plus belle photo autorisée de chaque pièce (campagne, portée, détail ; sinon la photo de la fiche)
  const feed = await supabase.from('explore_feed').select('id, brand_id, brand_slug, brand_name, brand_kind, slug, name, image_url, image_path, brand_universes').limit(5000);
  if (!feed.error && feed.data?.length) return feed.data as ExploreItem[];
  const brands = await run<{ id: string; slug: string }[]>(supabase.from('brands').select('id, slug').eq('kind', 'independent').eq('status', 'published').not('photo_consent_at', 'is', null));
  const ids = brands.filter((b) => !EXPLORE_EXCLUDED_BRANDS.includes(b.slug)).map((b) => b.id);
  if (!ids.length) return [];
  const out: ExploreItem[] = [];
  // Supabase renvoie 1000 lignes au plus par requête
  for (let from = 0; ; from += 1000) {
    const rows = await run<ExploreItem[]>(supabase.from('public_products').select('id, brand_id, brand_slug, brand_name, brand_kind, slug, name, image_url, image_path, brand_universes')
      .in('brand_id', ids).eq('brand_kind', 'independent').eq('availability', 'in_stock').or('image_url.not.is.null,image_path.not.is.null').order('id').range(from, from + 999));
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
};

/** Les pièces mises en favori, dans l'état actuel du site (une pièce retirée du site n'est pas renvoyée) */
export const fetchByIds = (ids: string[]) =>
  ids.length ? run<PublicProduct[]>(supabase.from('public_products').select('*').in('id', ids)) : Promise.resolve([]);

/** Les pièces présentées dans les vidéos TikTok (publiées par l'équipe) */
export const fetchTikTok = async () => {
  const feats = await run<{ id: string; product_id: string; title: string; video_url: string | null; posted_on: string | null; position: number }[]>(
    supabase.from('tiktok_features').select('id, product_id, title, video_url, posted_on, position').eq('status', 'published').order('position', { ascending: true }));
  if (!feats.length) return [];
  const prods = await run<PublicProduct[]>(supabase.from('public_products').select('*').in('id', feats.map((f) => f.product_id)));
  return feats.map((f) => ({ ...f, p: prods.find((x) => x.id === f.product_id) })).filter((f) => !!f.p) as (typeof feats[number] & { p: PublicProduct })[];
};
