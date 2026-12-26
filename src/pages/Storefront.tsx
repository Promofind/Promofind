import { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { fetchActivePromotions } from '../lib/queries';
import StorefrontView, { type StorefrontData } from '../components/StorefrontView';
import { ErrorState, PageLoading, useDocumentMeta } from '../components/ui';
import NotFound from './NotFound';
import { trackEvent } from '../lib/track';
import { ShareButton } from '../components/Social';
import type { Brand, PublicProduct, Section, Storefront as SF } from '../lib/types';

async function loadStorefront(slug: string): Promise<StorefrontData | null> {
  const { data: brand, error } = await supabase.from('brands').select('*').eq('slug', slug).eq('kind', 'independent').eq('status', 'published').maybeSingle();
  if (error) throw error;
  if (!brand) return null;
  const { data: sf, error: e2 } = await supabase.from('storefronts').select('*').eq('brand_id', brand.id).eq('status', 'published').maybeSingle();
  if (e2) throw e2;
  if (!sf) return null;
  const [sections, products, promotions] = await Promise.all([
    supabase.from('storefront_sections').select('*').eq('storefront_id', sf.id).order('position'),
    supabase.from('public_products').select('*').eq('brand_id', brand.id).order('created_at', { ascending: false }).limit(60),
    fetchActivePromotions(20, brand.id),
  ]);
  if (sections.error) throw sections.error;
  if (products.error) throw products.error;
  return { brand: brand as Brand, storefront: sf as SF, sections: (sections.data ?? []) as Section[], products: (products.data ?? []) as PublicProduct[], promotions };
}

export default function Storefront() {
  const { slug = '' } = useParams();
  const q = useQuery({ queryKey: ['storefront', slug], queryFn: () => loadStorefront(slug) });
  useDocumentMeta(q.data?.storefront.seo_title || q.data?.brand.name || '', q.data?.storefront.seo_description || q.data?.brand.tagline || undefined);
  useEffect(() => { if (q.data) trackEvent('storefront_view', { brand_id: q.data.brand.id }); }, [q.data]);
  if (q.isLoading) return <PageLoading />;
  if (q.error) return <div className="container-pf py-16"><ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /></div>;
  if (!q.data) return <NotFound />;
  return (
    <>
      <StorefrontView data={q.data} />
      <ShareButton title={`${q.data.brand.name} sur PromoFind`} className="fixed bottom-5 right-4 z-40 inline-flex h-11 items-center gap-2 rounded-full bg-black/70 px-5 text-sm font-semibold text-white shadow-lg backdrop-blur-md transition hover:bg-black/85" />
    </>
  );
}
