import { supabase } from './supabase';
import type { Brand, Campaign, FeaturedProduct, HomeBlock, PublicProduct, Promotion, Sector } from './types';

async function run<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return (data ?? ([] as unknown)) as T;
}

export const fetchHomeBlocks = () => run<HomeBlock[]>(supabase.from('home_blocks').select('*').eq('is_active', true).order('position'));

export const fetchFeaturedBrands = () =>
  run<(Brand & { storefronts: { status: string; color_primary: string; color_background: string } | null })[]>(
    supabase.from('brands').select('*, storefronts!inner(status, color_primary, color_background)')
      .eq('kind', 'independent').eq('status', 'published').eq('is_featured', true).eq('storefronts.status', 'published')
      .order('featured_order', { ascending: true, nullsFirst: false }).limit(8),
  );

export const fetchIndependentBrands = (opts: { newOnly?: boolean; limit?: number; sector?: string; search?: string } = {}) => {
  let q = supabase.from('brands').select('*, storefronts!inner(status, color_primary, color_background), brand_sectors(sector_id)')
    .eq('kind', 'independent').eq('status', 'published').eq('storefronts.status', 'published');
  if (opts.newOnly) q = q.eq('is_new', true);
  if (opts.search) q = q.ilike('name', `%${opts.search}%`);
  q = q.order('published_at', { ascending: false, nullsFirst: false });
  if (opts.limit) q = q.limit(opts.limit);
  return run<(Brand & { storefronts: { color_primary: string; color_background: string } | null; brand_sectors: { sector_id: string }[] })[]>(q);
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
function mixBrands(list: PublicProduct[], limit: number): PublicProduct[] {
  const groups = new Map<string, PublicProduct[]>();
  for (const p of list) groups.set(p.brand_id, [...(groups.get(p.brand_id) ?? []), p]);
  const out: PublicProduct[] = []; const queues = [...groups.values()];
  while (out.length < limit && queues.some((q) => q.length)) for (const q of queues) { const p = q.shift(); if (p && out.length < limit) out.push(p); }
  return out;
}

export const fetchNewProducts = async (limit = 12) =>
  mixBrands(await run<PublicProduct[]>(supabase.from('public_products').select('*').eq('brand_kind', 'independent').order('created_at', { ascending: false }).limit(limit * 4)), limit);

export const fetchSmallPrices = async (max = 50, limit = 12) =>
  mixBrands(await run<PublicProduct[]>(supabase.from('public_products').select('*').lte('current_price', max).not('current_price', 'is', null).order('current_price', { ascending: true }).limit(limit * 4)), limit);

/** Tout le catalogue des marques indépendantes (page Boutique), mélangé pour alterner les marques */
export const fetchShop = async () => {
  const rows = await run<PublicProduct[]>(supabase.from('public_products').select('*').eq('brand_kind', 'independent').order('created_at', { ascending: false }).limit(600));
  return mixBrands(rows, rows.length);
};
