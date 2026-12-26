import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchBrandRank, fetchHighlights, fetchHomeBlocks, fetchIndependentBrands, fetchNewArrivals, fetchSelection } from '../lib/queries';
import { UNIVERSES, universeByLabel } from '../lib/universes';
import type { PublicProduct } from '../lib/types';
import { formatDate } from '../lib/format';
import { EmptyState, ErrorState, ProductCard, SkeletonGrid, useDocumentMeta } from '../components/ui';
import { BrandTile } from '../components/BrandCard';
import { GRAIN, useFonts } from '../lib/fonts';
import { deep } from '../lib/tint';
import { ExploreGrid } from '../components/ExploreGrid';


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

function Rail({ items, withUniverse = false, showAdded = false }: { items: PublicProduct[]; withUniverse?: boolean; showAdded?: boolean }) {
  return (
    <div className="flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-2 sm:px-8 md:px-12 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {items.map((p) => {
        const u = withUniverse ? (p.brand_universes ?? []).map(universeByLabel).find((x) => x && x.slug !== 'basiques' && x.slug !== 'streetwear') ?? (p.brand_universes ?? []).map(universeByLabel).find(Boolean) : undefined;
        return (
          <div key={p.id} className="w-[62%] shrink-0 snap-start sm:w-[30%] lg:w-[22%]">
            <ProductCard p={p} />
            {u && <Link to={`/univers/${u.slug}`} className="mt-2 inline-block rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em]" style={{ background: u.bg, color: u.fg }}>Univers {u.label}</Link>}
            {showAdded && <p className="mt-1 px-0.5 text-[11px] text-ink-muted">Ajoutée le {formatDate(p.created_at)}</p>}
          </div>
        );
      })}
    </div>
  );
}

export default function Home() {
  useDocumentMeta('', 'Découvrez des marques indépendantes à travers leurs vitrines, et les classiques des grandes enseignes avec des prix vérifiés.');
  const blocks = useQuery({ queryKey: ['home_blocks'], queryFn: fetchHomeBlocks });
  const brands = useQuery({ queryKey: ['brands', 'ranked'], queryFn: () => fetchIndependentBrands() });
  const rank = useQuery({ queryKey: ['brand_rank'], queryFn: fetchBrandRank });
  const picks = useQuery({ queryKey: ['highlights'], queryFn: () => fetchHighlights(16) });
  const fresh = useQuery({ queryKey: ['new-arrivals'], queryFn: () => fetchNewArrivals(12) });
  const sel = useQuery({ queryKey: ['selection'], queryFn: fetchSelection });
  // Pour chaque univers : nombre de pièces et une vraie photo de pièce pour l'illustrer (une pièce à part en priorité)
  const usedCovers = new Set<string>();
  const uniCards = UNIVERSES.filter((u) => u.slug !== 'basiques').map((u) => {
    const items = (sel.data ?? []).filter((p) => (p.brand_universes ?? []).includes(u.label));
    const free = items.filter((p) => p.image_url && !usedCovers.has(p.id));
    const cover = free.find((p) => p.is_highlight) ?? free[0];
    if (cover) usedCovers.add(cover.id);
    return { u, count: items.length, cover };
  }).filter((c) => c.count > 0);


  const hero = blocks.data?.find((b) => b.key === 'hero');
  const cta = blocks.data?.find((b) => b.key === 'brands_cta');
  // La marque la plus vue cette semaine passe tout en haut des vitrines, même si elle n'est pas mise en avant
  const top = (brands.data ?? []).find((b) => !b.coming_soon);
  const topIsTrending = !!top && (rank.data?.get(top.id)?.pinned || (rank.data?.get(top.id)?.v7 ?? 0) > 0);
  // toutes les vitrines publiées, dans l'ordre du classement (la plus vue en tête)
  const vitrines = brands.data;
  useFonts([...new Set((vitrines ?? []).map((b) => b.storefronts?.font_heading).filter((x): x is string => !!x))]);
  // Le fond de la page prend la couleur de la vitrine qu'on regarde
  const [tone, setTone] = useState('#2C2C2E');
  const grid = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (vitrines?.[0]) setTone(deep(vitrines[0].storefronts));
    const el = grid.current; if (!el) return;
    const tiles = Array.from(el.querySelectorAll<HTMLElement>('.brand-tile'));
    const vis = new Map<HTMLElement, number>();
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => vis.set(e.target as HTMLElement, e.intersectionRatio));
      let best: HTMLElement | null = null; let r = 0.35;
      vis.forEach((v, t) => { if (v > r) { r = v; best = t; } });
      if (best) setTone((best as HTMLElement).dataset.tone ?? '#2C2C2E');
    }, { threshold: [0, 0.35, 0.6, 0.9], rootMargin: '-20% 0px -25% 0px' });
    tiles.forEach((t) => io.observe(t));
    return () => io.disconnect();
  }, [vitrines]);

  return (
    <div className="relative isolate">
      <div className="pointer-events-none fixed inset-0 -z-10" aria-hidden="true">
        <div className="absolute inset-0 transition-colors duration-1000 ease-out" style={{ backgroundColor: tone }} />
        <div className="absolute inset-0" style={{ background: 'radial-gradient(140% 80% at 50% 0%, transparent 0%, rgba(20,20,22,.55) 55%, rgba(20,20,22,.85) 100%)' }} />
        <div className="absolute inset-0 mix-blend-overlay" style={{ backgroundImage: GRAIN, opacity: 0.28 }} />
      </div>
      {/* Accueil : la phrase, puis directement des vêtements. On ne demande jamais de choisir un style d'abord. */}
      <section className="container-pf animate-rise pb-6 pt-8 sm:pb-10 sm:pt-14">
        <h1 className="max-w-3xl font-display text-[2.4rem] font-extrabold leading-[1.0] sm:text-7xl">{hero?.title ?? 'La mode ne s’arrête pas aux marques que tu connais'}</h1>
        <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-ink-soft sm:text-lg">
          {hero?.body ?? 'Des pièces qu’on ne voit pas partout, de tous les styles et de tous les pays. Chaque prix est vérifié et daté.'}
        </p>
        <a href="#explorer" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-white/90 hover:text-white">Fais défiler, découvre <span aria-hidden="true">↓</span></a>
      </section>

      {/* Explorer : la mosaïque de photos, dès l'arrivée. Les autres rubriques suivent. */}
      <section id="explorer" className="container-pf scroll-mt-20 pb-14" aria-labelledby="explorer-t">
        <h2 id="explorer-t" className="sr-only">Explorer</h2>
        <ExploreGrid limit={30} />
        <div className="mt-4 text-center">
          <Link to="/explorer" className="btn-primary inline-flex px-7">Continuer à explorer</Link>
        </div>
      </section>

      {/* Pièces à part : la sélection éditoriale, avec un lien vers l'univers de chaque pièce */}
      {picks.data && picks.data.length > 0 && (
        <section id="a-part" className="scroll-mt-20 pb-14" aria-labelledby="a-part-t">
          <div className="container-pf mb-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-ink-muted">La sélection PromoFind</p>
            <h2 id="a-part-t" className="mt-2 font-display text-3xl font-extrabold leading-none sm:text-5xl">Pièces à part</h2>
            <p className="mt-2 max-w-md text-sm text-ink-soft">Une matière, une coupe, un savoir-faire : des vêtements qui sortent de l’ordinaire.</p>
          </div>
          <Rail items={picks.data} withUniverse />
        </section>
      )}

      {/* Les univers : des portes d'entrée visuelles, chacune illustrée par une vraie pièce */}
      {uniCards.length > 0 && (
        <section className="container-pf pb-14" aria-labelledby="univers-t">
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-ink-muted">Des styles que tu ne connais peut-être pas</p>
          <h2 id="univers-t" className="mb-5 mt-2 font-display text-3xl font-extrabold leading-none sm:text-5xl">Les univers</h2>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {uniCards.map(({ u, count, cover }, i) => (
              <Link key={u.slug} to={`/univers/${u.slug}`} className={`group flex flex-col overflow-hidden rounded-2xl p-3 transition hover:-translate-y-0.5 ${i === uniCards.length - 1 && uniCards.length % 2 === 1 ? 'col-span-2 lg:col-span-1' : ''}`} style={{ background: u.bg, color: u.fg }}>
                {cover?.image_url && (
                  <div className={`overflow-hidden rounded-xl bg-white ${i === uniCards.length - 1 && uniCards.length % 2 === 1 ? 'aspect-[2/1] lg:aspect-square' : 'aspect-square'}`}>
                    <img src={cover.image_url} alt="" loading="lazy" className={`h-full w-full transition duration-700 group-hover:scale-105 ${/\.png(\?|$)/i.test(cover.image_url) ? 'object-contain p-3' : 'object-cover'}`} />
                  </div>
                )}
                <div className="px-1 pb-1 pt-3">
                  <p className="font-display text-xl font-extrabold leading-none sm:text-2xl">{u.label}</p>
                  <p className="mt-1.5 line-clamp-2 text-xs opacity-80">{u.blurb}</p>
                  <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.2em] opacity-60">{count} pièce{count > 1 ? 's' : ''}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Nouveautés : les vraies dernières pièces ajoutées */}
      {fresh.data && fresh.data.length > 0 && (
        <section className="pb-14" aria-labelledby="new-t">
          <div className="container-pf mb-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-ink-muted">Ajoutées récemment</p>
            <h2 id="new-t" className="mt-2 font-display text-3xl font-extrabold leading-none sm:text-5xl">Nouveautés</h2>
          </div>
          <Rail items={fresh.data} showAdded />
        </section>
      )}

      <section className="container-pf pb-4"><h2 className="font-display text-3xl font-extrabold leading-none sm:text-5xl">Les vitrines</h2><p className="mt-2 text-sm text-ink-soft">Chaque marque dans son propre univers.</p></section>
      {/* Les vitrines, et rien d'autre */}
      <section className="container-pf pb-16" aria-labelledby="vitrines">
        <h2 id="vitrines" className="sr-only">Les vitrines</h2>
        {brands.isLoading ? <SkeletonGrid count={4} /> : brands.error ? <ErrorState message={(brands.error as Error).message} onRetry={() => brands.refetch()} /> :
          vitrines && vitrines.length > 0 ? (
            <div ref={grid} className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
              {vitrines.map((b, i) => (
                <div key={b.id} className={`animate-rise ${i === 0 ? 'col-span-2' : ''}`} style={{ animationDelay: `${Math.min(i, 10) * 60}ms` }}>
                  <BrandTile b={b} colors={b.storefronts} wide={i === 0} badge={i === 0 && topIsTrending ? 'Tendance' : undefined} />
                </div>
              ))}
            </div>
          ) : <EmptyState title="Les premières vitrines arrivent bientôt">Chaque marque est sélectionnée et sa vitrine validée avant publication.</EmptyState>}
      </section>

      <section className="container-pf pb-12 text-center">
        <h2 className="font-display text-2xl font-extrabold sm:text-4xl">Tu cherches quelque chose de précis ?</h2>
        <ShopSearch />
      </section>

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
