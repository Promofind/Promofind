import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { mediaUrl, supabase } from '../lib/supabase';
import { fetchActivePromotions } from '../lib/queries';
import { ErrorState, PageLoading, PriceBlock, ProductCard, SmartImage, useDocumentMeta } from '../components/ui';
import { FavoriteButton } from '../components/FavoriteButton';
import { ShareButton } from '../components/Social';
import { Gallery, type GalleryImage } from '../components/Gallery';
import NotFound from './NotFound';
import { formatDate, formatPrice } from '../lib/format';
import { toEur, useFx } from '../lib/fx';
import { outboundUrl, trackEvent } from '../lib/track';
import type { PublicProduct } from '../lib/types';
import { FONT_MAP, GRAIN, useFonts } from '../lib/fonts';
import { brandTone, deep, mix, type BrandColors } from '../lib/tint';
import { universeByLabel, type Universe } from '../lib/universes';

async function load(brandSlug: string, slug: string, kind: 'independent' | 'retailer') {
  const { data, error } = await supabase.from('public_products').select('*').eq('brand_slug', brandSlug).eq('slug', slug).eq('brand_kind', kind).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const p = data as PublicProduct;
  const [related, history, promos, sf, brand, photos] = await Promise.all([
    supabase.from('public_products').select('*').eq('brand_id', p.brand_id).neq('id', p.id).limit(8),
    supabase.rpc('public_price_history', { _product: p.id }),
    fetchActivePromotions(5, p.brand_id),
    supabase.from('storefronts').select('color_primary, color_background, color_accent, color_secondary, font_heading, status').eq('brand_id', p.brand_id).maybeSingle(),
    supabase.from('brands').select('name, slug, tagline, banner_url, banner_path').eq('id', p.brand_id).maybeSingle(),
    // Photos supplémentaires de CETTE pièce uniquement, dans leur ordre (table absente ou vide : la photo principale seule)
    supabase.from('product_images').select('image_url, image_path, position, alt_text, kind, credit, origin, is_page_cover').eq('product_id', p.id).order('position', { ascending: true }),
  ]);
  // Pièces similaires : même univers (le plus précis), autres marques, hors basiques
  const unis = (p.brand_universes ?? []).map(universeByLabel).filter((u): u is Universe => !!u);
  const main = unis.find((u) => u.slug !== 'streetwear' && u.slug !== 'basiques') ?? unis[0];
  let similar: PublicProduct[] = [];
  if (main && p.brand_kind === 'independent') {
    const r = await supabase.from('public_products').select('*').eq('brand_kind', 'independent').eq('is_basic', false).neq('brand_id', p.brand_id).contains('brand_universes', [main.label]).order('is_highlight', { ascending: false }).limit(8);
    similar = (r.data ?? []) as PublicProduct[];
  }
  const gallery = buildGallery(p, (photos.error ? [] : photos.data ?? []) as Extra[], main?.label);
  return { gallery, unis, main, similar, p, related: (related.data ?? []) as PublicProduct[], history: (history.data ?? []) as { observed_at: string; price: number }[], promos,
    sf: (sf.data ?? null) as BrandColors, brand: brand.data as { name: string; slug: string; tagline: string | null; banner_url: string | null; banner_path: string | null } | null };
}

type Extra = { image_url: string | null; image_path: string | null; alt_text: string | null; kind?: string; credit?: string | null; origin?: string; is_page_cover?: boolean };
const KIND_ORDER: Record<string, number> = { campagne: 0, portee: 1, detail: 2, produit: 3 };

/**
 * Image de la fiche d'abord (celle choisie dans l'admin, sinon la photo principale habituelle),
 * puis les photos portées et de campagne, les détails, les photos produit ; sans doublon ni adresse vide.
 */
function buildGallery(p: PublicProduct, extra: Extra[], universe?: string): GalleryImage[] {
  const base = `${p.name}, ${p.brand_name}`;
  const key = (u: string) => u.split('?')[0].replace(/^https?:/, '');
  const out: GalleryImage[] = []; const seen = new Set<string>();
  const add = (src: string | null, alt: string, credit?: string | null) => { if (!src) return; const k = key(src); if (seen.has(k)) return; seen.add(k); out.push({ src, alt, credit }); };
  const cover = extra.find((x) => x.is_page_cover);
  if (cover) add(cover.image_url ?? mediaUrl(cover.image_path), cover.alt_text || base, cover.origin !== 'boutique' ? cover.credit : null);
  add(p.image_url ?? mediaUrl(p.image_path), `${base}${universe ? `, univers ${universe.toLowerCase()}` : ''}`);
  extra.filter((x) => x !== cover).map((x, k) => ({ x, k })).sort((a, b) => (KIND_ORDER[a.x.kind ?? 'produit'] ?? 3) - (KIND_ORDER[b.x.kind ?? 'produit'] ?? 3) || a.k - b.k)
    .forEach(({ x, k }) => add(x.image_url ?? mediaUrl(x.image_path), x.alt_text || `${base}, photo ${k + 2}`, x.origin && x.origin !== 'boutique' ? x.credit : null));
  return out;
}

// Pays de l'Union européenne (noms tels qu'enregistrés dans les marques)
const EU = new Set(['France', 'Allemagne', 'Autriche', 'Belgique', 'Bulgarie', 'Chypre', 'Croatie', 'Danemark', 'Espagne', 'Estonie', 'Finlande', 'Grèce', 'Hongrie', 'Irlande', 'Italie', 'Lettonie', 'Lituanie', 'Luxembourg', 'Malte', 'Pays-Bas', 'Pologne', 'Portugal', 'République tchèque', 'Roumanie', 'Slovaquie', 'Slovénie', 'Suède']);

export default function Product({ kind }: { kind: 'independent' | 'retailer' }) {
  const { brandSlug = '', slug = '' } = useParams();
  const q = useQuery({ queryKey: ['product', kind, brandSlug, slug], queryFn: () => load(brandSlug, slug, kind) });
  const fx = useFx();
  useDocumentMeta(q.data ? `${q.data.p.name}, ${q.data.p.brand_name}` : '', q.data?.p.description ?? undefined);
  useEffect(() => { if (q.data) trackEvent('product_view', { product_id: q.data.p.id, brand_id: q.data.p.brand_id }); }, [q.data]);
  if (q.isLoading) return <PageLoading />;
  if (q.error) return <div className="container-pf py-16"><ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /></div>;
  if (!q.data) return <NotFound />;
  const { p, related, history, promos, sf, brand, unis, main, similar, gallery } = q.data;
  const tone = brandTone(sf, '#3A3A3D'); const bg = deep(sf);
  const font = sf?.font_heading ? FONT_MAP[sf.font_heading]?.family : undefined;
  const linkedPromos = promos.filter((pr) => !pr.product_id || pr.product_id === p.id);

  return (
    <div className="relative isolate">
      <FontLoader k={sf?.font_heading} />
      {/* Fond texturé aux couleurs de la marque */}
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[780px] sm:h-[860px]" aria-hidden="true">
        <div className="absolute inset-0" style={{ background: `radial-gradient(120% 80% at 20% 0%, ${mix(tone, '#0B0B0C', 0.2)} 0%, ${bg} 45%, transparent 100%)` }} />
        <div className="absolute inset-0 mix-blend-overlay" style={{ backgroundImage: GRAIN, opacity: 0.3 }} />
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-b from-transparent to-[#2C2C2E]" />
      </div>
    <div className="container-pf pb-32 pt-8 sm:pb-14 sm:pt-12">
      <nav className="mb-6 text-sm text-ink-muted" aria-label="Fil d'Ariane">
        <Link to={kind === 'independent' ? '/marques' : '/classiques'} className="hover:underline">{kind === 'independent' ? 'Vitrines' : 'Classiques'}</Link>
        {' / '}
        {kind === 'independent' ? <Link to={`/marques/${p.brand_slug}`} className="hover:underline">{p.brand_name}</Link> : <span>{p.brand_name}</span>}
      </nav>
      <div className="grid gap-10 md:grid-cols-2">
        {gallery.length > 0 ? <Gallery images={gallery} credit={p.image_credit} /> : (
          <figure>
            <div className="overflow-hidden rounded-3xl bg-[#F4F3F0] shadow-[0_30px_80px_-20px_rgba(0,0,0,.6)] ring-1 ring-white/10">
              <SmartImage priority path={p.image_path} url={p.image_url} alt={`${p.name}, ${p.brand_name}`} className="aspect-[4/5] w-full" />
            </div>
          </figure>
        )}
        <div>
          {kind === 'independent'
            ? <Link to={`/marques/${p.brand_slug}`} className="text-2xl leading-none text-white/90 underline-offset-4 hover:underline sm:text-3xl" style={{ fontFamily: font }}>{p.brand_name}</Link>
            : <p className="text-xs font-semibold uppercase tracking-[0.16em] text-ink-muted">{p.brand_name}</p>}
          <h1 className="mt-3 font-display text-4xl font-extrabold leading-[1.02] sm:text-6xl">{p.name}</h1>
          {unis.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {unis.filter((u) => u.slug !== 'basiques').map((u) => (
                <Link key={u.slug} to={`/univers/${u.slug}`} className="rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] transition hover:-translate-y-0.5" style={{ background: u.bg, color: u.fg }}>Univers {u.label}</Link>
              ))}
            </div>
          )}
          <div className="mt-6 inline-block rounded-2xl border border-white/10 bg-black/25 px-5 py-4 backdrop-blur"><PriceBlock p={p} /></div>
          {((p.currency && p.currency !== 'EUR') || (p.brand_origin && !EU.has(p.brand_origin))) && (
            <p className="mt-3 max-w-md rounded-xl border border-white/15 bg-white/[0.06] px-4 py-3 text-xs leading-relaxed !text-white/75">
              {p.currency && p.currency !== 'EUR'
                ? `La boutique affiche ses prix en ${({ JPY: 'yens', USD: 'dollars', GBP: 'livres sterling' } as Record<string, string>)[p.currency] ?? p.currency}. Le prix en euros est une estimation au taux officiel de la Banque centrale européenne${fx.data?.asOf ? ` du ${formatDate(fx.data.asOf)}` : ''} : le montant exact dépend de la conversion faite au paiement, par la boutique ou par ta banque. `
                : ''}
              {p.brand_origin && !EU.has(p.brand_origin) ? `Marque basée hors de l’Union européenne (${p.brand_origin}). ` : ''}Des frais de port, et selon le pays d’où part le colis des droits de douane, peuvent s’ajouter : les conditions exactes sont indiquées par la boutique.
            </p>
          )}
          <p className="mt-2 text-sm text-ink-muted">
            Disponibilité : {p.availability === 'in_stock' ? 'en stock chez le vendeur' : p.availability === 'out_of_stock' ? 'épuisé chez le vendeur' : 'non vérifiable'}
          </p>
          <a href={outboundUrl({ product_id: p.id, brand_id: p.brand_id })} target="_blank" rel="noopener sponsored" className="btn-primary mt-8 w-full sm:w-auto sm:px-10">
            Voir chez {p.brand_name}
          </a>
          <ShareButton title={`${p.name}, ${p.brand_name}`} className="btn-ghost mt-3 inline-flex h-11 w-full items-center justify-center gap-2 sm:ml-3 sm:w-auto sm:px-6" />
          <FavoriteButton p={p} className="btn-ghost mt-1 inline-flex h-11 w-full items-center justify-center gap-2 sm:mt-3 sm:w-auto sm:px-4" />
          <p className="mt-2 text-xs text-ink-muted">Vous serez redirigé vers le site du vendeur. Ce lien peut être affilié.</p>
          <ul className="mt-8 grid grid-cols-3 gap-2 text-center text-[11px] leading-tight text-[#D6D6D8] sm:text-xs">
            {[['✓', 'Prix vérifié et daté'], ['↗', 'Lien direct vers la marque'], ['◎', 'Aucun compte nécessaire']].map(([i, t]) => (
              <li key={t} className="rounded-xl border border-white/10 bg-white/[0.04] px-2 py-3 !text-[#D6D6D8]"><span className="mb-1 block text-base text-white">{i}</span>{t}</li>
            ))}
          </ul>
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
            {p.current_price !== null && p.verification_status !== 'price_unavailable' && <p className="text-base font-semibold tabular-nums">{p.currency && p.currency !== 'EUR' && toEur(p.current_price, p.currency, fx.data) !== null ? `≈ ${formatPrice(Math.round(toEur(p.current_price, p.currency, fx.data)!), 'EUR')}` : formatPrice(p.current_price, p.currency)}</p>}
          </div>
          <a href={outboundUrl({ product_id: p.id, brand_id: p.brand_id })} target="_blank" rel="noopener sponsored" className="btn-primary shrink-0 px-5">Voir chez {p.brand_name}</a>
        </div>
      </div>
      {brand && kind === 'independent' && (
        <Link to={`/marques/${brand.slug}`} className="group relative mt-16 block overflow-hidden rounded-3xl ring-1 ring-white/10 sm:mt-20" style={{ background: `radial-gradient(120% 120% at 80% 0%, ${mix(tone, '#0B0B0C', 0.2)} 0%, ${bg} 65%)` }}>
          {(brand.banner_url || brand.banner_path) && <SmartImage path={brand.banner_path} url={brand.banner_url} alt="" className="absolute inset-0 h-full w-full opacity-45 transition duration-700 group-hover:scale-[1.03]" />}
          <div className="pointer-events-none absolute inset-0 mix-blend-overlay" style={{ backgroundImage: GRAIN, opacity: 0.3 }} aria-hidden="true" />
          <div className="absolute inset-0" style={{ background: `linear-gradient(to right, ${bg} 10%, ${bg}99 55%, transparent)` }} aria-hidden="true" />
          <div className="relative flex min-h-[220px] flex-col justify-end gap-3 p-6 sm:min-h-[280px] sm:p-10">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/60">La vitrine</p>
            <p className="text-5xl leading-[0.9] text-white sm:text-7xl" style={{ fontFamily: font }}>{brand.name}</p>
            {brand.tagline && <p className="max-w-md text-sm text-white/75 sm:text-base">{brand.tagline}</p>}
            <span className="mt-2 inline-flex w-fit items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-[#161616] transition group-hover:gap-3">Découvrir la vitrine →</span>
          </div>
        </Link>
      )}
      {related.length > 0 && (
        <section className="mt-14 sm:mt-20">
          <div className="mb-6 flex items-end justify-between gap-4">
            <h2 className="text-3xl leading-none sm:text-5xl" style={{ fontFamily: font }}>Plus de {p.brand_name}</h2>
            {kind === 'independent' && <Link to={`/marques/${p.brand_slug}`} className="shrink-0 text-sm text-ink-muted underline-offset-4 hover:text-ink hover:underline">Tout voir</Link>}
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-9 md:grid-cols-4 md:gap-x-5 md:gap-y-12">{related.map((r) => <ProductCard key={r.id} p={r} />)}</div>
        </section>
      )}
      {main && similar.length > 0 && (
        <section className="mt-14 sm:mt-20">
          <div className="mb-6 flex items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-ink-muted">Dans le même univers, ailleurs</p>
              <h2 className="mt-2 font-display text-3xl font-extrabold leading-none sm:text-5xl">{main.label}</h2>
            </div>
            <Link to={`/univers/${main.slug}`} className="shrink-0 text-sm text-ink-muted underline-offset-4 hover:text-ink hover:underline">Explorer l’univers</Link>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-9 md:grid-cols-4 md:gap-x-5 md:gap-y-12">{similar.map((r) => <ProductCard key={r.id} p={r} />)}</div>
        </section>
      )}
    </div>
    </div>
  );
}

function FontLoader({ k }: { k?: string | null }) { useFonts(k ? [k] : []); return null; }
