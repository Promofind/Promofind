import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchBrandRank, fetchFeaturedBrands, fetchHomeBlocks, fetchIndependentBrands, fetchNewProducts, fetchSmallPrices } from '../lib/queries';
import { EmptyState, ErrorState, ProductRail, SectionHeader, SkeletonGrid, useDocumentMeta } from '../components/ui';
import { BrandCardLarge } from '../components/BrandCard';
import { BrandLogo } from '../components/BrandLogo';
import Sponsored from '../components/Sponsored';
import { FollowBand } from '../components/Social';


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
  const brands = useQuery({ queryKey: ['brands', 'ranked'], queryFn: () => fetchIndependentBrands() });
  const rank = useQuery({ queryKey: ['brand_rank'], queryFn: fetchBrandRank });
  const newProducts = useQuery({ queryKey: ['products', 'new'], queryFn: () => fetchNewProducts(14) });
  const small = useQuery({ queryKey: ['products', 'small'], queryFn: () => fetchSmallPrices(50, 14) });
  const { hash } = useLocation();
  useEffect(() => { if (hash === '#petits-prix' && small.data) setTimeout(() => document.getElementById('petits-prix')?.scrollIntoView({ behavior: 'smooth' }), 50); }, [hash, small.data]);


  const hero = blocks.data?.find((b) => b.key === 'hero');
  const cta = blocks.data?.find((b) => b.key === 'brands_cta');
  // La marque la plus vue cette semaine passe tout en haut des vitrines, même si elle n'est pas mise en avant
  const top = (brands.data ?? []).find((b) => !b.coming_soon);
  const topIsTrending = !!top && (rank.data?.get(top.id)?.pinned || (rank.data?.get(top.id)?.v7 ?? 0) > 0);
  const vitrines = featuredBrands.data
    ? [...(topIsTrending && top && !featuredBrands.data.some((b) => b.id === top.id) ? [top] : []), ...featuredBrands.data]
        .sort((a, b) => (a.id === top?.id && topIsTrending ? -1 : b.id === top?.id && topIsTrending ? 1 : 0))
    : undefined;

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
      </section>

      {/* Toutes les marques, en un coup d'œil */}
      {brands.data && brands.data.length > 0 && (
        <section className="container-pf pb-14" aria-label="Les marques">
          <div className="no-scrollbar -mx-5 flex gap-3 overflow-x-auto px-5 sm:-mx-8 sm:px-8">
            {brands.data.map((b) => (
              <Link key={b.id} to={`/marques/${b.slug}`} className="flex shrink-0 items-center gap-2 rounded-full border border-white/20 bg-[#3A3A3D] py-2 pl-2 pr-5 text-sm font-semibold text-white shadow-[0_6px_18px_rgba(0,0,0,0.35)] transition hover:bg-[#46464A]">
                <BrandLogo b={b} color={b.storefronts?.color_primary ?? '#555'} className="h-8 w-8 rounded-full" textClass="text-[11px]" />{b.name}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 3. Grandes vitrines */}
      <section className="container-pf pb-20" aria-labelledby="vitrines">
        <div id="vitrines"><SectionHeader eyebrow="Marques indépendantes" title="Vitrines sélectionnées" link="/marques" linkLabel="Toutes les vitrines" /></div>
        {featuredBrands.isLoading ? <SkeletonGrid count={3} /> : featuredBrands.error ? <ErrorState message={(featuredBrands.error as Error).message} onRetry={() => featuredBrands.refetch()} /> :
          vitrines && vitrines.length > 0 ? (
            <div className="grid gap-8 md:grid-cols-2">
              {vitrines.map((b, i) => <BrandCardLarge key={b.id} b={b} colors={b.storefronts} wide={i === 0} badge={i === 0 && topIsTrending && b.id === top?.id ? 'Tendance' : undefined} />)}
            </div>
          ) : <EmptyState title="Les premières vitrines arrivent bientôt">Chaque marque est sélectionnée et sa vitrine validée avant publication.</EmptyState>}
      </section>

      {/* Petits prix */}
      {small.data && small.data.length > 0 && (
        <section id="petits-prix" className="container-pf scroll-mt-24 py-20">
          <SectionHeader eyebrow="Pour se faire plaisir" title="Moins de 50 €" />
          <ProductRail items={small.data} />
        </section>
      )}

      {/* Nouveautés, façon rayon */}
      {newProducts.data && newProducts.data.length > 0 && (
        <section className="container-pf pb-20">
          <SectionHeader eyebrow="Fraîchement ajoutées" title="Nouveautés" link="/marques" linkLabel="Toutes les vitrines" />
          <ProductRail items={newProducts.data} />
        </section>
      )}

      <div className="container-pf"><Sponsored placement="home_inline" /></div>

      <FollowBand />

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
