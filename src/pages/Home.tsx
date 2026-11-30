import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchActivePromotions, fetchFeatured, fetchFeaturedBrands, fetchHomeBlocks, fetchIndependentBrands, fetchNewProducts, fetchSmallPrices, fetchVerifiedDeals } from '../lib/queries';
import { EmptyState, ErrorState, ProductCard, ProductRail, SectionHeader, SkeletonGrid, useDocumentMeta } from '../components/ui';
import { BrandCardLarge, BrandCardSmall } from '../components/BrandCard';
import Sponsored from '../components/Sponsored';
import { trackEvent } from '../lib/track';
import { formatDate } from '../lib/format';

const CATEGORIES: [string, string][] = [
  ['Hoodies', 'hoodie'], ['Sweats', 'sweat'], ['T-shirts', 't-shirt'], ['Pantalons', 'pant'], ['Vestes', 'veste'], ['Mailles', 'knit'], ['Casquettes', 'casquette'],
];

function ShopSearch() {
  const [q, setQ] = useState('');
  const navigate = useNavigate();
  return (
    <form role="search" className="mx-auto mt-8 flex max-w-xl gap-2" onSubmit={(e) => { e.preventDefault(); if (q.trim()) navigate(`/recherche?q=${encodeURIComponent(q.trim())}`); }}>
      <label htmlFor="home-search" className="sr-only">Rechercher une pièce ou une marque</label>
      <input id="home-search" className="input h-14 rounded-full px-6 text-base" placeholder="Un hoodie, une marque, un style…" value={q} onChange={(e) => setQ(e.target.value)} />
      <button className="btn-primary h-14 px-6">Chercher</button>
    </form>
  );
}

export default function Home() {
  useDocumentMeta('', 'Découvrez des marques indépendantes à travers leurs vitrines, et les classiques des grandes enseignes avec des prix vérifiés.');
  const blocks = useQuery({ queryKey: ['home_blocks'], queryFn: fetchHomeBlocks });
  const featuredBrands = useQuery({ queryKey: ['featured_brands'], queryFn: fetchFeaturedBrands });
  const pepites = useQuery({ queryKey: ['featured', 'home'], queryFn: () => fetchFeatured(true, 8) });
  const deals = useQuery({ queryKey: ['deals'], queryFn: () => fetchVerifiedDeals(8) });
  const promos = useQuery({ queryKey: ['promotions', 'home'], queryFn: () => fetchActivePromotions(4) });
  const brands = useQuery({ queryKey: ['brands', 'discover'], queryFn: () => fetchIndependentBrands({ limit: 12 }) });
  const newProducts = useQuery({ queryKey: ['products', 'new'], queryFn: () => fetchNewProducts(14) });
  const small = useQuery({ queryKey: ['products', 'small'], queryFn: () => fetchSmallPrices(50, 14) });

  useEffect(() => { pepites.data?.forEach((p) => trackEvent('featured_view', { featured_id: p.featured_id })); }, [pepites.data]);

  const hero = blocks.data?.find((b) => b.key === 'hero');
  const cta = blocks.data?.find((b) => b.key === 'brands_cta');
  const featuredIds = new Set((featuredBrands.data ?? []).map((b) => b.id));
  const discover = (brands.data ?? []).filter((b) => !featuredIds.has(b.id)).slice(0, 8);

  return (
    <div>
      {/* 2. Accueil boutique : recherche + rayons */}
      <section className="container-pf animate-rise pb-10 pt-12 text-center sm:pt-20">
        <p className="mb-5 inline-flex rounded-full bg-pearl-50 px-4 py-1.5 text-sm font-medium text-ink-soft">Streetwear indépendant · Prix vérifiés</p>
        <h1 className="mx-auto max-w-3xl font-display text-[2.6rem] font-extrabold leading-[1.02] sm:text-7xl">{hero?.title ?? 'Trouve ta prochaine pièce'}</h1>
        <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-ink-soft sm:text-lg">
          {hero?.body ?? 'Des marques françaises indépendantes à découvrir, vitrine par vitrine, avec des prix vérifiés et datés.'}
        </p>
        <ShopSearch />
        <nav aria-label="Rayons" className="no-scrollbar -mx-5 mt-6 flex gap-2 overflow-x-auto px-5 sm:mx-0 sm:flex-wrap sm:justify-center sm:px-0">
          {CATEGORIES.map(([label, q]) => <Link key={q} to={`/recherche?q=${encodeURIComponent(q)}`} className="chip shrink-0 px-4 py-2 text-sm">{label}</Link>)}
          <a href="#petits-prix" className="chip shrink-0 border-ink bg-ink px-4 py-2 text-sm text-onink">Moins de 50 €</a>
        </nav>
      </section>

      {/* Toutes les marques, en un coup d'œil */}
      {brands.data && brands.data.length > 0 && (
        <section className="container-pf pb-14" aria-label="Les marques">
          <div className="no-scrollbar -mx-5 flex gap-3 overflow-x-auto px-5 sm:-mx-8 sm:px-8">
            {brands.data.map((b) => (
              <Link key={b.id} to={`/marques/${b.slug}`} className="flex shrink-0 items-center gap-2 rounded-full border border-white/15 bg-white/5 py-2 pl-2 pr-5 text-sm font-semibold transition hover:bg-white/10">
                <span className="h-7 w-7 rounded-full" style={{ background: b.storefronts?.color_primary ?? '#555' }} aria-hidden="true" />{b.name}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 3. Grandes vitrines */}
      <section className="container-pf pb-20" aria-labelledby="vitrines">
        <div id="vitrines"><SectionHeader eyebrow="Marques indépendantes" title="Vitrines sélectionnées" link="/marques" linkLabel="Toutes les vitrines" /></div>
        {featuredBrands.isLoading ? <SkeletonGrid count={3} /> : featuredBrands.error ? <ErrorState message={(featuredBrands.error as Error).message} onRetry={() => featuredBrands.refetch()} /> :
          featuredBrands.data && featuredBrands.data.length > 0 ? (
            <div className="grid gap-8 md:grid-cols-2">
              {featuredBrands.data.map((b, i) => <BrandCardLarge key={b.id} b={b} colors={b.storefronts} wide={i === 0} />)}
            </div>
          ) : <EmptyState title="Les premières vitrines arrivent bientôt">Chaque marque est sélectionnée et sa vitrine validée avant publication.</EmptyState>}
      </section>

      {/* Nouveautés, façon rayon */}
      {newProducts.data && newProducts.data.length > 0 && (
        <section className="container-pf pb-20">
          <SectionHeader eyebrow="Fraîchement ajoutées" title="Nouveautés" link="/marques" linkLabel="Toutes les vitrines" />
          <ProductRail items={newProducts.data} />
        </section>
      )}

      {/* 4. Les pépites */}
      {(pepites.isLoading || (pepites.data && pepites.data.length > 0)) && (
        <section className="bg-black/20 py-20">
          <div className="container-pf">
            <SectionHeader eyebrow="Sélection éditoriale" title="Les pépites" link="/pepites" linkLabel="Toutes les pépites" />
            <p className="-mt-3 mb-6 max-w-2xl text-sm text-ink-muted">Des pièces choisies pour leur qualité, leur style ou leur prix. Une pépite n'est pas forcément en promotion : seules les réductions vérifiées sont affichées comme telles.</p>
            {pepites.isLoading ? <SkeletonGrid /> : (
              <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                {pepites.data!.map((p) => <ProductCard key={p.featured_id} p={p} label={p.highlight_label ?? 'Pépite'} />)}
              </div>
            )}
          </div>
        </section>
      )}

      {/* 5. Promotions intéressantes */}
      {((deals.data && deals.data.length > 0) || (promos.data && promos.data.length > 0)) && (
        <section className="container-pf py-20">
          <SectionHeader eyebrow="Réductions vérifiées" title="Promotions du moment" link="/promotions" linkLabel="Toutes les promotions" />
          {deals.data && deals.data.length > 0 && (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">{deals.data.map((p) => <ProductCard key={p.id} p={p} />)}</div>
          )}
          {promos.data && promos.data.length > 0 && (
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {promos.data.map((pr) => (
                <Link key={pr.id} to={pr.brand_kind === 'independent' ? `/marques/${pr.brand_slug}` : '/promotions'} className="card block p-5">
                  <p className="eyebrow">{pr.brand_name}{pr.verified_at ? ` · vérifiée le ${formatDate(pr.verified_at)}` : ''}</p>
                  <p className="mt-1 font-display text-xl">{pr.title}</p>
                  {pr.ends_at && <p className="mt-1 text-sm text-ink-muted">Jusqu'au {formatDate(pr.ends_at)}</p>}
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Petits prix */}
      {small.data && small.data.length > 0 && (
        <section id="petits-prix" className="container-pf scroll-mt-24 py-20">
          <SectionHeader eyebrow="Pour se faire plaisir" title="Moins de 50 €" />
          <ProductRail items={small.data} />
        </section>
      )}

      <div className="container-pf"><Sponsored placement="home_inline" /></div>

      {/* 6. Marques à découvrir */}
      {discover.length > 0 && (
        <section className="container-pf py-20">
          <SectionHeader eyebrow="Indépendantes" title="Marques à découvrir" link="/marques" linkLabel="Toutes les marques" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{discover.map((b) => <BrandCardSmall key={b.id} b={b} colors={b.storefronts} />)}</div>
        </section>
      )}

      <section className="container-pf">
        <div className="card flex flex-col items-start justify-between gap-6 p-8 sm:flex-row sm:items-center sm:p-12">
          <div className="max-w-xl">
            <h2 className="font-display text-3xl sm:text-4xl">{cta?.title ?? 'Votre marque mérite une vitrine'}</h2>
            <p className="mt-3 text-ink-soft">{cta?.body ?? 'PromoFind met en valeur les marques indépendantes. Présentez-nous la vôtre.'}</p>
          </div>
          <Link to={cta?.cta_url ?? '/partenaires'} className="btn-primary px-7">{cta?.cta_label ?? 'Proposer ma marque'}</Link>
        </div>
      </section>
    </div>
  );
}
