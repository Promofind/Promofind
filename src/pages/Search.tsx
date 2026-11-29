import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { EmptyState, ErrorState, ProductCard, Spinner, useDocumentMeta } from '../components/ui';
import { BrandCardSmall } from '../components/BrandCard';
import type { Brand, PublicProduct } from '../lib/types';

async function search(term: string) {
  const t = term.replace(/[%,()]/g, ' ').trim();
  const [brands, products] = await Promise.all([
    supabase.from('brands').select('*, storefronts(status, color_primary, color_background)').eq('kind', 'independent').eq('status', 'published').ilike('name', `%${t}%`).limit(12),
    supabase.from('public_products').select('*').or(`name.ilike.%${t}%,brand_name.ilike.%${t}%`).limit(48),
  ]);
  if (brands.error) throw brands.error;
  if (products.error) throw products.error;
  const b = ((brands.data ?? []) as (Brand & { storefronts: { status: string; color_primary: string; color_background: string } | null })[]).filter((x) => x.storefronts?.status === 'published');
  const p = (products.data ?? []) as PublicProduct[];
  return { brands: b, independent: p.filter((x) => x.brand_kind === 'independent'), classics: p.filter((x) => x.brand_kind === 'retailer') };
}

export default function Search() {
  const [params] = useSearchParams();
  const term = params.get('q') ?? '';
  useDocumentMeta(term ? `Recherche : ${term}` : 'Recherche');
  const q = useQuery({ queryKey: ['search', term], queryFn: () => search(term), enabled: term.length > 1 });
  return (
    <div className="container-pf py-12 sm:py-16">
      <p className="eyebrow">Recherche</p>
      <h1 className="mt-2 font-display text-4xl sm:text-5xl">{term ? `« ${term} »` : 'Que cherchez-vous ?'}</h1>
      {term.length < 2 ? <p className="mt-6 text-ink-muted">Saisissez au moins deux caractères dans la barre de recherche.</p> :
        q.isLoading ? <Spinner /> : q.error ? <div className="mt-8"><ErrorState message={(q.error as Error).message} /></div> :
          q.data!.brands.length + q.data!.independent.length + q.data!.classics.length === 0 ? <div className="mt-8"><EmptyState title="Aucun résultat">Essayez un autre mot, ou parcourez les vitrines et les classiques.</EmptyState></div> : (
            <div className="mt-10 space-y-14">
              {q.data!.brands.length > 0 && <section><h2 className="section-title mb-5 text-2xl">Marques indépendantes</h2><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{q.data!.brands.map((b) => <BrandCardSmall key={b.id} b={b} colors={b.storefronts} />)}</div></section>}
              {q.data!.independent.length > 0 && <section><h2 className="section-title mb-5 text-2xl">Produits des vitrines</h2><div className="grid grid-cols-2 gap-4 md:grid-cols-4">{q.data!.independent.map((p) => <ProductCard key={p.id} p={p} />)}</div></section>}
              {q.data!.classics.length > 0 && <section><h2 className="section-title mb-5 text-2xl">Classiques des grandes enseignes</h2><div className="grid grid-cols-2 gap-4 md:grid-cols-4">{q.data!.classics.map((p) => <ProductCard key={p.id} p={p} />)}</div></section>}
            </div>
          )}
    </div>
  );
}
