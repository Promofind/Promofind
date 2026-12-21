import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchBrandRank, fetchHighlights, fetchHomeBlocks, fetchIndependentBrands } from '../lib/queries';
import { EmptyState, ErrorState, ProductCard, SkeletonGrid, useDocumentMeta } from '../components/ui';
import { BrandTile } from '../components/BrandCard';
import { GRAIN, useFonts } from '../lib/fonts';
import { deep } from '../lib/tint';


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
  const brands = useQuery({ queryKey: ['brands', 'ranked'], queryFn: () => fetchIndependentBrands() });
  const rank = useQuery({ queryKey: ['brand_rank'], queryFn: fetchBrandRank });
  const picks = useQuery({ queryKey: ['highlights'], queryFn: () => fetchHighlights(16) });
  const universes = [...new Set((brands.data ?? []).flatMap((b) => ((b as unknown as { universes?: string[] }).universes ?? [])))].sort((a, b) => a.localeCompare(b, 'fr'));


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
      {/* 2. Accueil boutique : recherche + rayons */}
      <section className="container-pf animate-rise pb-10 pt-12 text-center sm:pt-20">
        <h1 className="mx-auto max-w-3xl font-display text-[2.6rem] font-extrabold leading-[1.02] sm:text-7xl">{hero?.title ?? 'La mode ne s’arrête pas aux marques que tu connais'}</h1>
        <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-ink-soft sm:text-lg">
          {hero?.body ?? 'Des pièces qu’on ne voit pas partout, de tous les styles et de tous les pays. Chaque prix est vérifié et daté.'}
        </p>
        <ShopSearch />
      </section>

      {/* Les pièces introuvables : la sélection PromoFind */}
      {picks.data && picks.data.length > 0 && (
        <section className="pb-14" aria-labelledby="introuvables">
          <div className="container-pf mb-5 flex items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-ink-muted">La sélection PromoFind</p>
              <h2 id="introuvables" className="mt-2 font-display text-3xl font-extrabold leading-none sm:text-5xl">Pièces introuvables</h2>
              <p className="mt-2 max-w-md text-sm text-ink-soft">Des vêtements qu’on ne croise pas à chaque coin de rue : un savoir-faire, une matière, un détail.</p>
            </div>
          </div>
          <div className="flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-2 sm:px-8 md:px-12 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {picks.data.map((p) => (
              <div key={p.id} className="w-[62%] shrink-0 snap-start sm:w-[30%] lg:w-[22%]"><ProductCard p={p} /></div>
            ))}
          </div>
          {universes.length > 1 && (
            <div className="container-pf mt-8">
              <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.28em] text-ink-muted">Explorer par univers</p>
              <div className="flex flex-wrap gap-2">
                {universes.map((u) => (
                  <Link key={u} to={`/boutique?univers=${encodeURIComponent(u)}`} className="rounded-full border border-white/40 bg-white/10 px-4 py-2 text-sm font-medium text-white transition hover:border-white hover:bg-white hover:text-[#161616]">{u}</Link>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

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
