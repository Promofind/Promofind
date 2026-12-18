import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { fetchActivePromotions } from '../lib/queries';
import { ErrorState, PriceBlock, ProductCard, SmartImage, Spinner, useDocumentMeta } from '../components/ui';
import { ShareButton } from '../components/Social';
import NotFound from './NotFound';
import { formatDate, formatPrice } from '../lib/format';
import { outboundUrl, trackEvent } from '../lib/track';
import type { PublicProduct } from '../lib/types';

async function load(brandSlug: string, slug: string, kind: 'independent' | 'retailer') {
  const { data, error } = await supabase.from('public_products').select('*').eq('brand_slug', brandSlug).eq('slug', slug).eq('brand_kind', kind).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const p = data as PublicProduct;
  const [related, history, promos] = await Promise.all([
    supabase.from('public_products').select('*').eq('brand_id', p.brand_id).neq('id', p.id).limit(4),
    supabase.rpc('public_price_history', { _product: p.id }),
    fetchActivePromotions(5, p.brand_id),
  ]);
  return { p, related: (related.data ?? []) as PublicProduct[], history: (history.data ?? []) as { observed_at: string; price: number }[], promos };
}

export default function Product({ kind }: { kind: 'independent' | 'retailer' }) {
  const { brandSlug = '', slug = '' } = useParams();
  const q = useQuery({ queryKey: ['product', kind, brandSlug, slug], queryFn: () => load(brandSlug, slug, kind) });
  useDocumentMeta(q.data ? `${q.data.p.name}, ${q.data.p.brand_name}` : '', q.data?.p.description ?? undefined);
  useEffect(() => { if (q.data) trackEvent('product_view', { product_id: q.data.p.id, brand_id: q.data.p.brand_id }); }, [q.data]);
  if (q.isLoading) return <Spinner />;
  if (q.error) return <div className="container-pf py-16"><ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /></div>;
  if (!q.data) return <NotFound />;
  const { p, related, history, promos } = q.data;
  const linkedPromos = promos.filter((pr) => !pr.product_id || pr.product_id === p.id);

  return (
    <div className="container-pf pb-28 pt-10 sm:py-14">
      <nav className="mb-6 text-sm text-ink-muted" aria-label="Fil d'Ariane">
        <Link to={kind === 'independent' ? '/marques' : '/classiques'} className="hover:underline">{kind === 'independent' ? 'Vitrines' : 'Classiques'}</Link>
        {' / '}
        {kind === 'independent' ? <Link to={`/marques/${p.brand_slug}`} className="hover:underline">{p.brand_name}</Link> : <span>{p.brand_name}</span>}
      </nav>
      <div className="grid gap-10 md:grid-cols-2">
        <figure>
          <div className="overflow-hidden rounded-3xl bg-white">
            <SmartImage path={p.image_path} url={p.image_url} alt={p.name} className={`aspect-[4/5] w-full ${/\.png(\?|$)/i.test(p.image_url ?? '') ? '!object-contain p-[8%]' : ''}`} />
          </div>
          {p.image_credit && <figcaption className="mt-2 px-1 text-[11px] text-ink-muted">Photo : {p.image_credit}</figcaption>}
        </figure>
        <div>
          {kind === 'independent'
            ? <Link to={`/marques/${p.brand_slug}`} className="text-xs font-semibold uppercase tracking-[0.16em] text-ink-muted underline-offset-4 hover:text-ink hover:underline">{p.brand_name}</Link>
            : <p className="text-xs font-semibold uppercase tracking-[0.16em] text-ink-muted">{p.brand_name}</p>}
          <h1 className="mt-2 font-display text-4xl font-extrabold leading-[1.05] sm:text-5xl">{p.name}</h1>
          <div className="mt-6"><PriceBlock p={p} /></div>
          <p className="mt-2 text-sm text-ink-muted">
            Disponibilité : {p.availability === 'in_stock' ? 'en stock chez le vendeur' : p.availability === 'out_of_stock' ? 'épuisé chez le vendeur' : 'non vérifiable'}
          </p>
          <a href={outboundUrl({ product_id: p.id, brand_id: p.brand_id })} target="_blank" rel="noopener sponsored" className="btn-primary mt-8 w-full sm:w-auto sm:px-10">
            Voir chez {p.brand_name}
          </a>
          <ShareButton title={`${p.name}, ${p.brand_name}`} className="btn-ghost mt-3 inline-flex h-11 w-full items-center justify-center gap-2 sm:ml-3 sm:w-auto sm:px-6" />
          <p className="mt-2 text-xs text-ink-muted">Vous serez redirigé vers le site du vendeur. Ce lien peut être affilié.</p>
          {p.description && <div className="mt-8 space-y-3 leading-relaxed text-ink-soft">{p.description.split(/\n{2,}/).map((t, i) => <p key={i}>{t}</p>)}</div>}

          {linkedPromos.length > 0 && (
            <div className="mt-8 space-y-3">
              <h2 className="font-display text-lg">Promotions vérifiées</h2>
              {linkedPromos.map((pr) => (
                <div key={pr.id} className="card p-4">
                  <p className="font-medium">{pr.title}</p>
                  {pr.promo_code && <p className="mt-1 font-mono text-sm">Code : {pr.promo_code}</p>}
                  {pr.ends_at && <p className="text-sm text-ink-muted">Jusqu'au {formatDate(pr.ends_at)}</p>}
                </div>
              ))}
            </div>
          )}

          {history.length > 1 && (
            <details className="mt-8">
              <summary className="cursor-pointer text-sm font-medium">Historique des prix relevés</summary>
              <table className="mt-3 w-full text-sm">
                <thead><tr className="text-left text-ink-muted"><th className="py-1 font-normal">Date</th><th className="py-1 font-normal">Prix relevé</th></tr></thead>
                <tbody>{history.map((h, i) => <tr key={i} className="border-t border-pearl-200"><td className="py-1.5">{formatDate(h.observed_at)}</td><td>{formatPrice(h.price, p.currency)}</td></tr>)}</tbody>
              </table>
            </details>
          )}
        </div>
      </div>
      {/* Sur mobile, le prix et le bouton restent sous le pouce */}
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-white/10 bg-[#1E1E20]/95 px-4 py-3 backdrop-blur-xl md:hidden">
        <div className="mx-auto flex max-w-md items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs text-ink-muted">{p.name}</p>
            {p.current_price !== null && p.verification_status !== 'price_unavailable' && <p className="text-base font-semibold tabular-nums">{formatPrice(p.current_price, p.currency)}</p>}
          </div>
          <a href={outboundUrl({ product_id: p.id, brand_id: p.brand_id })} target="_blank" rel="noopener sponsored" className="btn-primary shrink-0 px-5">Voir chez {p.brand_name}</a>
        </div>
      </div>
      {related.length > 0 && (
        <section className="mt-20">
          <h2 className="section-title mb-6">Du même univers</h2>
          <div className="grid grid-cols-2 gap-x-3 gap-y-9 md:grid-cols-4 md:gap-x-5 md:gap-y-12">{related.map((r) => <ProductCard key={r.id} p={r} />)}</div>
        </section>
      )}
    </div>
  );
}
