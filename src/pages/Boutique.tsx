import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchShop } from '../lib/queries';
import { ErrorState, SmartImage, useDocumentMeta } from '../components/ui';
import { GarmentIcon, garmentOf, type Garment } from '../components/GarmentIcon';
import type { PublicProduct } from '../lib/types';

/**
 * Le catalogue façon « boutique Fortnite » : grandes tuiles colorées par gamme de prix,
 * noms en gras italique, prix en badge, rayons en sections.
 * Les couleurs suivent uniquement le prix (pas de fausse rareté ni de compte à rebours).
 */
type Tier = { key: string; label: string; from: string; to: string; edge: string };
const TIERS: Tier[] = [
  { key: 'mini', label: 'Moins de 40 €', from: '#7BD94A', to: '#2F7A1E', edge: '#B6F27E' },
  { key: 'mid', label: '40 à 70 €', from: '#4FC3FF', to: '#1450B8', edge: '#9EDCFF' },
  { key: 'high', label: '70 à 120 €', from: '#C46BFF', to: '#5A1E9E', edge: '#E2B4FF' },
  { key: 'top', label: 'Plus de 120 €', from: '#FFB347', to: '#B4470F', edge: '#FFD79A' },
  { key: 'na', label: 'Prix sur la boutique', from: '#9AA3B2', to: '#3A4150', edge: '#CDD3DD' },
];
function tierOf(p: PublicProduct): Tier {
  const v = p.verification_status === 'price_unavailable' ? null : p.current_price;
  if (v === null) return TIERS[4];
  if (v < 40) return TIERS[0]; if (v < 70) return TIERS[1]; if (v < 120) return TIERS[2]; return TIERS[3];
}

const RAYONS: { key: string; title: string; match: Garment[] }[] = [
  { key: 'hauts', title: 'T-shirts & chemises', match: ['tee', 'shirt'] },
  { key: 'sweats', title: 'Sweats, mailles & ensembles', match: ['hoodie', 'knit', 'set'] },
  { key: 'vestes', title: 'Vestes & doudounes', match: ['jacket'] },
  { key: 'bas', title: 'Pantalons & joggings', match: ['pants'] },
  { key: 'acc', title: 'Accessoires', match: ['cap', 'beanie', 'bag', 'belt'] },
];

const fmt = (n: number) => new Intl.NumberFormat('fr-FR', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(n);

function Tile({ p, big = false }: { p: PublicProduct; big?: boolean }) {
  const t = tierOf(p);
  const hasImg = !!(p.image_url || p.image_path);
  const cutout = /\.png(\?|$)/i.test(p.image_url ?? '');
  const price = p.verification_status !== 'price_unavailable' && p.current_price !== null ? `${fmt(p.current_price)} €` : null;
  return (
    <Link to={`/marques/${p.brand_slug}/${p.slug}`} className="group relative block overflow-hidden rounded-[6px] shadow-[0_6px_0_rgba(0,0,0,0.35)] outline-none ring-white/80 transition duration-200 hover:-translate-y-1 hover:shadow-[0_10px_0_rgba(0,0,0,0.35)] focus-visible:ring-4">
      <div className={`relative ${big ? 'aspect-[4/5]' : 'aspect-[3/4]'}`}
        style={{ background: `radial-gradient(120% 90% at 50% 30%, ${t.from} 0%, ${t.to} 75%)`, boxShadow: `inset 0 0 0 3px ${t.edge}` }}>
        {/* rayures diagonales façon boutique */}
        <div className="pointer-events-none absolute inset-0 opacity-[0.14] mix-blend-overlay" style={{ backgroundImage: 'repeating-linear-gradient(135deg, #fff 0 2px, transparent 2px 14px)' }} />
        {hasImg ? (
          <SmartImage path={p.image_path} url={p.image_url} alt={p.name}
            className={`absolute inset-0 h-full w-full transition duration-500 group-hover:scale-[1.06] ${cutout ? '!object-contain p-[8%] drop-shadow-[0_14px_18px_rgba(0,0,0,0.45)]' : ''}`} />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center" role="img" aria-label={p.name}>
            <GarmentIcon name={p.name} className="h-[55%] w-[55%] text-white drop-shadow-[0_10px_16px_rgba(0,0,0,0.45)] transition duration-500 group-hover:scale-110" color="#FFFFFF" />
          </div>
        )}
        {/* bandeau du bas : nom + marque + prix */}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/65 to-transparent px-2.5 pb-2 pt-10">
          <p className={`font-['Anton'] tracking-[0.01em] uppercase italic leading-[0.95] text-white [text-shadow:0_2px_0_rgba(0,0,0,0.6)] ${big ? 'text-2xl sm:text-3xl' : 'text-lg sm:text-xl'} line-clamp-2`}>{p.name}</p>
          <div className="mt-1 flex items-end justify-between gap-2">
            <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-white/75">{p.brand_name}</span>
            {price
              ? <span className="shrink-0 -skew-x-6 rounded-[3px] bg-white px-2 py-0.5 font-['Anton'] tracking-[0.01em] text-base italic text-black">{price}</span>
              : <span className="shrink-0 text-[10px] uppercase tracking-wider text-white/70">Voir le prix</span>}
          </div>
        </div>
      </div>
    </Link>
  );
}

function Section({ title, items, big = false }: { title: string; items: PublicProduct[]; big?: boolean }) {
  if (items.length === 0) return null;
  return (
    <section className="mt-12">
      <h2 className="inline-block -skew-x-6 font-['Anton'] tracking-[0.01em] text-3xl uppercase italic text-white sm:text-4xl">
        {title}<span className="mt-1 block h-1.5 w-full bg-[#FDE64B]" />
      </h2>
      <div className={`mt-5 grid gap-3 sm:gap-4 ${big ? 'grid-cols-2 md:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'}`}>
        {items.map((p) => <Tile key={p.id} p={p} big={big} />)}
      </div>
    </section>
  );
}

export default function Boutique() {
  useDocumentMeta('La boutique', 'Toutes les pièces des marques indépendantes françaises, avec des prix vérifiés.');
  const q = useQuery({ queryKey: ['shop'], queryFn: fetchShop });
  const [tier, setTier] = useState<string>('all');

  const data = useMemo(() => {
    const all = (q.data ?? []).filter((p) => tier === 'all' || tierOf(p).key === tier);
    const vedette = all.filter((p) => p.image_url || p.image_path).slice(0, 6);
    const ids = new Set(vedette.map((p) => p.id));
    const rest = all.filter((p) => !ids.has(p.id));
    return { vedette, rayons: RAYONS.map((r) => ({ ...r, items: rest.filter((p) => r.match.includes(garmentOf(p.name))) })) };
  }, [q.data, tier]);

  return (
    <div className="relative overflow-hidden" style={{ background: 'linear-gradient(180deg, #2B3FA8 0%, #172170 40%, #0C1240 100%)' }}>
      <div className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'repeating-linear-gradient(135deg, #fff 0 2px, transparent 2px 22px)' }} />
      <div className="container-pf relative py-10 sm:py-14">
        <h1 className="-skew-x-6 font-['Anton'] tracking-[0.01em] text-6xl uppercase italic leading-none text-white [text-shadow:0_4px_0_rgba(0,0,0,0.35)] sm:text-8xl">Boutique</h1>
        <p className="mt-3 max-w-xl text-white/80">Toutes les pièces des marques indépendantes, avec leurs vrais prix, relevés directement sur leurs boutiques.</p>

        {/* filtres par gamme de prix, aux couleurs des tuiles */}
        <div className="no-scrollbar mt-6 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filtrer par prix">
          <button onClick={() => setTier('all')} className={`shrink-0 -skew-x-6 px-4 py-2 font-['Anton'] tracking-[0.01em] uppercase italic ${tier === 'all' ? 'bg-[#FDE64B] text-black' : 'bg-white/10 text-white'}`} aria-pressed={tier === 'all'}>Tout</button>
          {TIERS.slice(0, 4).map((t) => (
            <button key={t.key} onClick={() => setTier(t.key)} aria-pressed={tier === t.key}
              className="shrink-0 -skew-x-6 px-4 py-2 font-['Anton'] tracking-[0.01em] uppercase italic text-white"
              style={{ background: tier === t.key ? t.to : 'rgba(255,255,255,0.1)', boxShadow: `inset 0 -4px 0 ${t.from}` }}>{t.label}</button>
          ))}
        </div>

        {q.isLoading ? (
          <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">{Array.from({ length: 10 }, (_, i) => <div key={i} className="aspect-[3/4] animate-pulse rounded-[6px] bg-white/10" />)}</div>
        ) : q.error ? <div className="mt-10 rounded-xl bg-white p-6"><ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /></div> : (
          <>
            <Section title="En vedette" items={data.vedette} big />
            {data.rayons.map((r) => <Section key={r.key} title={r.title} items={r.items} />)}
            <p className="mt-12 text-xs text-white/60">Les couleurs des cases indiquent seulement la gamme de prix. Chaque prix est relevé sur la boutique officielle de la marque ; l'achat se fait chez la marque.</p>
          </>
        )}
      </div>
    </div>
  );
}
