import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchUniverse } from '../lib/queries';
import { EmptyState, ErrorState, ProductCard, SkeletonGrid, useDocumentMeta } from '../components/ui';
import { BrandTile } from '../components/BrandCard';
import { useFonts } from '../lib/fonts';
import { UNIVERSES, universeBySlug } from '../lib/universes';
import NotFound from './NotFound';

/** Page d'un univers : on y arrive en explorant, jamais en devant choisir son style d'abord */
export default function Universe() {
  const { slug = '' } = useParams();
  const u = universeBySlug(slug);
  const q = useQuery({ queryKey: ['universe', slug], queryFn: () => fetchUniverse(u!.label), enabled: !!u });
  useDocumentMeta(u ? `Univers ${u.label}` : '', u ? `${u.blurb}. Les pièces et les marques de l’univers ${u.label} sur PromoFind, prix vérifiés.` : undefined);
  useFonts([...new Set((q.data?.brands ?? []).map((b) => b.storefronts?.font_heading).filter((x): x is string => !!x))]);
  if (!u) return <NotFound />;
  const picks = (q.data?.items ?? []).filter((p) => p.is_highlight);
  const rest = (q.data?.items ?? []).filter((p) => !p.is_highlight);
  const others = UNIVERSES.filter((x) => x.slug !== u.slug && x.slug !== 'basiques');

  return (
    <div>
      <header className="relative overflow-hidden" style={{ background: u.bg, color: u.fg }}>
        <div className="container-pf pb-12 pt-12 sm:pb-16 sm:pt-20">
          <Link to="/" className="text-[11px] font-semibold uppercase tracking-[0.28em] opacity-70 hover:opacity-100">PromoFind · Univers</Link>
          <h1 className="mt-4 font-display text-[3.2rem] font-extrabold leading-[0.9] sm:text-8xl">{u.label}</h1>
          <p className="mt-4 max-w-md text-base opacity-85">{u.blurb}.</p>
          {q.data && <p className="mt-6 text-xs uppercase tracking-[0.2em] opacity-60">{q.data.items.length} pièces · {q.data.brands.length} marques</p>}
        </div>
        <div aria-hidden="true" className="absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-30 blur-3xl" style={{ background: u.accent }} />
      </header>

      <div className="container-pf py-12 sm:py-16">
        {q.isLoading ? <SkeletonGrid count={8} /> : q.error ? <ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /> :
          !q.data || q.data.items.length === 0 ? <EmptyState title="Cet univers se remplit bientôt">On sélectionne les pièces une par une.</EmptyState> : (
          <>
            {picks.length > 0 && (
              <section className="mb-14" aria-labelledby="u-picks">
                <h2 id="u-picks" className="mb-6 font-display text-2xl font-extrabold sm:text-4xl">Pièces à part</h2>
                <div className="grid grid-cols-2 gap-x-3 gap-y-9 md:grid-cols-4 md:gap-x-5">{picks.map((p) => <ProductCard key={p.id} p={p} />)}</div>
              </section>
            )}
            {rest.length > 0 && (
              <section className="mb-14" aria-labelledby="u-all">
                <h2 id="u-all" className="mb-6 font-display text-2xl font-extrabold sm:text-4xl">Toutes les pièces</h2>
                <div className="grid grid-cols-2 gap-x-3 gap-y-9 md:grid-cols-4 md:gap-x-5">{rest.map((p) => <ProductCard key={p.id} p={p} />)}</div>
              </section>
            )}
          </>
        )}
        {q.data && q.data.brands.length > 0 && (
          <section className="mb-14" aria-labelledby="u-brands">
            <h2 id="u-brands" className="mb-6 font-display text-2xl font-extrabold sm:text-4xl">Les marques de cet univers</h2>
            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">{q.data.brands.map((b) => <BrandTile key={b.id} b={b} colors={b.storefronts} />)}</div>
          </section>
        )}
        <section aria-labelledby="u-next" className="mt-12">
          <h2 id="u-next" className="mb-4 text-[11px] font-semibold uppercase tracking-[0.28em] text-ink-muted">Changer complètement d’univers</h2>
          <div className="flex flex-wrap gap-2">
            {others.map((o) => (
              <Link key={o.slug} to={`/univers/${o.slug}`} className="rounded-full px-4 py-2 text-sm font-semibold transition hover:-translate-y-0.5" style={{ background: o.bg, color: o.fg }}>{o.label}</Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
