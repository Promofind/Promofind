import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchActivePromotions, fetchFeatured, fetchFeaturedBrands, fetchHomeBlocks, fetchIndependentBrands, fetchVerifiedDeals } from '../lib/queries';
import { EmptyState, ErrorState, ProductCard, SectionHeader, SkeletonGrid, useDocumentMeta } from '../components/ui';
import { BrandCardLarge, BrandCardSmall } from '../components/BrandCard';
import Sponsored from '../components/Sponsored';
import { trackEvent } from '../lib/track';
import { formatDate } from '../lib/format';

export default function Home() {
  useDocumentMeta('', 'Découvrez des marques indépendantes à travers leurs vitrines, et les classiques des grandes enseignes avec des prix vérifiés.');
  const blocks = useQuery({ queryKey: ['home_blocks'], queryFn: fetchHomeBlocks });
  const featuredBrands = useQuery({ queryKey: ['featured_brands'], queryFn: fetchFeaturedBrands });
  const pepites = useQuery({ queryKey: ['featured', 'home'], queryFn: () => fetchFeatured(true, 8) });
  const deals = useQuery({ queryKey: ['deals'], queryFn: () => fetchVerifiedDeals(8) });
  const promos = useQuery({ queryKey: ['promotions', 'home'], queryFn: () => fetchActivePromotions(4) });
  const brands = useQuery({ queryKey: ['brands', 'discover'], queryFn: () => fetchIndependentBrands({ limit: 12 }) });
  const fresh = useQuery({ queryKey: ['brands', 'new'], queryFn: () => fetchIndependentBrands({ newOnly: true, limit: 6 }) });

  useEffect(() => { pepites.data?.forEach((p) => trackEvent('featured_view', { featured_id: p.featured_id })); }, [pepites.data]);

  const hero = blocks.data?.find((b) => b.key === 'hero');
  const cta = blocks.data?.find((b) => b.key === 'brands_cta');
  const featuredIds = new Set((featuredBrands.data ?? []).map((b) => b.id));
  const discover = (brands.data ?? []).filter((b) => !featuredIds.has(b.id)).slice(0, 8);

  return (
    <div>
      {/* 2. Présentation */}
      <section className="container-pf animate-rise py-16 text-center sm:py-24">
        <p className="mb-5 inline-flex rounded-full bg-pearl-50 px-4 py-1.5 text-sm font-medium text-ink-soft">Marques indépendantes · Classiques · Prix vérifiés</p>
        <h1 className="mx-auto max-w-3xl font-display text-4xl font-extrabold leading-[1.08] sm:text-6xl">{hero?.title ?? 'Les pépites au meilleur prix'}</h1>
        <p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-ink-soft sm:text-lg">
          {hero?.body ?? 'Des marques indépendantes à découvrir, des classiques à retrouver, et des prix vérifiés avec leur date.'}
        </p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Link to={hero?.cta_url ?? '/marques'} className="btn-primary px-7">{hero?.cta_label ?? 'Découvrir les vitrines'}</Link>
          <Link to="/pepites" className="btn-outline px-7">Voir les pépites</Link>
        </div>
      </section>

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

      <div className="container-pf"><Sponsored placement="home_inline" /></div>

      {/* 6. Marques à découvrir */}
      {discover.length > 0 && (
        <section className="container-pf py-20">
          <SectionHeader eyebrow="Indépendantes" title="Marques à découvrir" link="/marques" linkLabel="Toutes les marques" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{discover.map((b) => <BrandCardSmall key={b.id} b={b} colors={b.storefronts} />)}</div>
        </section>
      )}

      {/* 7. Nouvelles vitrines */}
      {fresh.data && fresh.data.length > 0 && (
        <section className="container-pf pb-20">
          <SectionHeader eyebrow="Nouveautés" title="Nouvelles vitrines" />
          <div className="grid gap-8 md:grid-cols-2">{fresh.data.slice(0, 4).map((b) => <BrandCardLarge key={b.id} b={b} colors={b.storefronts} />)}</div>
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
