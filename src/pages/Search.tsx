import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { EmptyState, ErrorState, PageHeader, ProductCard, Spinner, useDocumentMeta } from '../components/ui';
import { BrandCardSmall } from '../components/BrandCard';
import type { Brand, PublicProduct } from '../lib/types';
import { fuzzyMatch } from '../lib/search';

async function search(term: string) {
  const t = term.trim();
  // Le catalogue est petit : on charge tout et on filtre ici, pour accepter les fautes de frappe (« kasmire » → Kashmire)
  const [brands, products] = await Promise.all([
    supabase.from('brands').select('*, storefronts(status, color_primary, color_background)').eq('kind', 'independent').eq('status', 'published').limit(200),
    supabase.from('public_products').select('*').limit(1000),
  ]);
  if (brands.error) throw brands.error;
  if (products.error) throw products.error;
  const b = ((brands.data ?? []) as (Brand & { storefronts: { status: string; color_primary: string; color_background: string } | null })[]).filter((x) => x.storefronts?.status === 'published' && fuzzyMatch(t, x.name));
  const p = ((products.data ?? []) as PublicProduct[]).filter((x) => fuzzyMatch(t, `${x.name} ${x.brand_name}`)).slice(0, 60);
  return { brands: b, independent: p.filter((x) => x.brand_kind === 'independent'), classics: p.filter((x) => x.brand_kind === 'retailer') };
}

export default function Search() {
  const [params] = useSearchParams();
  const term = params.get('q') ?? '';
  useDocumentMeta(term ? `Recherche : ${term}` : 'Recherche');
  const q = useQuery({ queryKey: ['search', term], queryFn: () => search(term), enabled: term.length > 1 });
  return (
    <div className="container-pf py-12 sm:py-16">
      <PageHeader title={term ? `« ${term} »` : 'Que cherchez-vous ?'} />
      {term.length < 2 ? <p className="mt-6 text-ink-muted">Saisissez au moins deux caractères dans la barre de recherche.</p> :
        q.isLoading ? <Spinner /> : q.error ? <div className="mt-8"><ErrorState message={(q.error as Error).message} /></div> :
          q.data!.brands.length + q.data!.independent.length + q.data!.classics.length === 0 ? <div className="mt-8"><EmptyState title="Aucun résultat">Essayez un autre mot, ou parcourez les vitrines et les classiques.</EmptyState></div> : (
            <div className="mt-10 space-y-14">
              {q.data!.brands.length > 0 && <section><h2 className="section-title mb-5 text-2xl">Marques indépendantes</h2><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{q.data!.brands.map((b) => <BrandCardSmall key={b.id} b={b} colors={b.storefronts} />)}</div></section>}
              {q.data!.independent.length > 0 && <section><h2 className="section-title mb-5 text-2xl">Produits des vitrines</h2><div className="grid grid-cols-2 gap-x-3 gap-y-9 md:grid-cols-4 md:gap-x-5 md:gap-y-12">{q.data!.independent.map((p) => <ProductCard key={p.id} p={p} />)}</div></section>}
              {q.data!.classics.length > 0 && <section><h2 className="section-title mb-5 text-2xl">Classiques des grandes enseignes</h2><div className="grid grid-cols-2 gap-x-3 gap-y-9 md:grid-cols-4 md:gap-x-5 md:gap-y-12">{q.data!.classics.map((p) => <ProductCard key={p.id} p={p} />)}</div></section>}
            </div>
          )}
    </div>
  );
}
