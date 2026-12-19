import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchShop } from '../lib/queries';
import { ErrorState, ProductCard, SmartImage, productHref, useDocumentMeta } from '../components/ui';
import { GarmentIcon } from '../components/GarmentIcon';
import { formatPrice } from '../lib/format';
import type { PublicProduct } from '../lib/types';

/**
 * La boutique, rangée comme les anciennes boutiques d'objets des jeux :
 * chaque rayon montre 2 grandes pièces et 6 petites, puis « Tout voir ».
 * Look épuré inspiré des grands sites de sport : barre de rayons fixe, tri, filtre prix, recherche.
 */

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

type Shop = { key: string; title: string; hint: string; test: (p: PublicProduct, n: string) => boolean };
const SHOPS: Shop[] = [
  { key: 'tendance', title: 'Tendance', hint: 'Les nouveautés des marques les plus vues', test: () => true },
  { key: 'sport', title: 'Esprit sport', hint: 'Running, foot, club : le sport sans avoir l’air de sortir de la salle',
    test: (_p, n) => /\b(maillot|jersey|training|performance|run|running|track|tennis|sport|athletic|mesh|club|merino)\b/.test(n) },
  { key: 'joggings', title: 'Joggings', hint: 'Joggings, pantalons de survêtement et shorts',
    test: (_p, n) => /\b(jogging|jogger|joggers|sweatpants?|track pants?|survet\w*|short|shorts|run pant)\b/.test(n) },
  { key: 'pulls', title: 'Pulls & sweats', hint: 'Hoodies, zips, crewnecks et mailles',
    test: (_p, n) => /\b(hoodie|sweat|sweater|crewneck|pull|knit|maille|cardigan|zip|fullzip|quarter-zip|fleece)\b/.test(n) && !/\b(sweatpants?|jacket|veste)\b/.test(n) },
  { key: 'hiver', title: 'Vestes d’hiver', hint: 'Doudounes, blousons, vestes en laine et en jean',
    test: (_p, n) => /\b(veste|jacket|doudoune|puffer|parka|blouson|coat|manteau|wool|bomber|windbreaker)\b/.test(n) && !/\b(hoodie|zip-hoodie)\b/.test(n) },
  { key: 'hauts', title: 'T-shirts & chemises', hint: 'Les basiques et les pièces graphiques',
    test: (_p, n) => /\b(t-shirt|tshirt|tee|longsleeve|chemise|shirt|polo)\b/.test(n) && !/\b(sweat\w*)\b/.test(n) },
  { key: 'acc', title: 'Accessoires', hint: 'Casquettes, bonnets, sacs, ceintures et bijoux',
    test: (_p, n) => /\b(cap|casquette|hat|bonnet|beanie|bag|sac|belt|ceinture|chain|tag|wallet|scarf|echarpe|chaussettes?|socks?|bracelet|ring|bague|collier|pendant)\b/.test(n) },
];

type Sort = 'pertinence' | 'prix-asc' | 'prix-desc' | 'nouveautes';
type Band = 'all' | 'lt50' | '50-100' | 'gt100';
const BANDS: { key: Band; label: string }[] = [
  { key: 'all', label: 'Tous les prix' }, { key: 'lt50', label: 'Moins de 50' }, { key: '50-100', label: '50 à 100' }, { key: 'gt100', label: 'Plus de 100' },
];
const priceOf = (p: PublicProduct) => (p.verification_status === 'price_unavailable' ? null : p.current_price);
function inBand(p: PublicProduct, b: Band) {
  const v = priceOf(p);
  if (b === 'all') return true;
  if (v === null) return false;
  return b === 'lt50' ? v < 50 : b === '50-100' ? v >= 50 && v <= 100 : v > 100;
}
function sortItems(list: PublicProduct[], s: Sort) {
  if (s === 'pertinence') return list;
  const out = [...list];
  if (s === 'nouveautes') return out.sort((a, b) => b.created_at.localeCompare(a.created_at));
  const k = (p: PublicProduct) => priceOf(p) ?? (s === 'prix-asc' ? Infinity : -Infinity);
  return out.sort((a, b) => (s === 'prix-asc' ? k(a) - k(b) : k(b) - k(a)));
}
const hasImg = (p: PublicProduct) => !!(p.image_url || p.image_path);
const isCutout = (p: PublicProduct) => /\.png(\?|$)/i.test(p.image_url ?? '');

/* ---------- tuiles ---------- */
function Price({ p, className = '' }: { p: PublicProduct; className?: string }) {
  const v = priceOf(p);
  return v === null ? <span className={`text-ink-muted ${className}`}>Voir le prix</span> : <span className={className}>{formatPrice(v, p.currency)}</span>;
}

function Visual({ p, big }: { p: PublicProduct; big?: boolean }) {
  return hasImg(p) ? (
    <SmartImage path={p.image_path} url={p.image_url} alt={p.name}
      className={`absolute inset-0 h-full w-full transition duration-[900ms] ease-[cubic-bezier(.2,.7,.2,1)] group-hover:scale-[1.045] ${isCutout(p) ? `!object-contain ${big ? 'p-[9%]' : 'p-[10%]'}` : ''}`} />
  ) : (
    <div className="absolute inset-0 flex items-center justify-center" role="img" aria-label={p.name}>
      <GarmentIcon name={p.name} className="h-1/2 w-1/2 text-[#1a1a1a]/25" />
    </div>
  );
}

function BigTile({ p }: { p: PublicProduct }) {
  return (
    <Link to={productHref(p)} className="group relative flex h-full min-h-[300px] flex-col overflow-hidden rounded-[18px] bg-[#F3F2EF] outline-none ring-offset-2 ring-offset-[#2C2C2E] focus-visible:ring-2 focus-visible:ring-white">
      <div className="relative flex-1"><Visual p={p} big />
        {p.is_new && <span className="absolute left-3 top-3 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#161616] shadow-sm">Nouveau</span>}
      </div>
      <div className="bg-white px-3.5 pb-3.5 pt-3 text-[#161616] sm:px-4">
        <p className="truncate text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6b6b6b] sm:text-[11px]">{p.brand_name}</p>
        <p className="mt-0.5 line-clamp-2 min-h-[2.5em] font-display text-[14px] font-bold leading-[1.25] sm:text-base">{p.name}</p>
        <Price p={p} className="mt-1 block text-[14px] font-semibold sm:text-[15px]" />
      </div>
    </Link>
  );
}

function SmallTile({ p }: { p: PublicProduct }) {
  return (
    <Link to={productHref(p)} className="group block outline-none ring-offset-2 ring-offset-[#2C2C2E] focus-visible:ring-2 focus-visible:ring-[#fff] rounded-[14px]">
      <div className="relative aspect-square overflow-hidden rounded-[14px] bg-[#F3F2EF]"><Visual p={p} /></div>
      <div className="px-0.5 pt-2">
        <p className="truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">{p.brand_name}</p>
        <p className="truncate text-[13px] font-medium leading-snug text-ink">{p.name}</p>
        <Price p={p} className="text-[13px] font-semibold text-ink" />
      </div>
    </Link>
  );
}

/* ---------- un rayon : 2 grandes + 6 petites, puis tout voir ---------- */
function ShopSection({ shop, items, avoid }: { shop: Shop; items: PublicProduct[]; avoid: Set<string> }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { rootMargin: '0px 0px -10% 0px' });
    io.observe(el); return () => io.disconnect();
  }, []);
  if (items.length === 0) return null;
  const withImg = items.filter(hasImg);
  const fresh = withImg.filter((p) => !avoid.has(p.id));
  const big = (fresh.length >= 2 ? fresh : withImg.length >= 2 ? withImg : items).slice(0, 2);
  const rest = items.filter((p) => !big.includes(p));
  const nSmall = rest.length >= 6 ? 6 : rest.length >= 3 ? 3 : rest.length; // rangées pleines de 3
  const small = rest.slice(0, nSmall);
  const more = rest.slice(nSmall);
  return (
    <section ref={ref} id={`rayon-${shop.key}`} data-rayon={shop.key}
      className={`scroll-mt-36 border-t border-white/10 pt-8 transition duration-700 ease-out first:border-t-0 first:pt-2 md:scroll-mt-44 ${seen ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'}`}>
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-[1.7rem] font-extrabold leading-none tracking-tight sm:text-4xl">{shop.title}</h2>
          <p className="mt-2 text-sm text-ink-muted">{shop.hint}</p>
        </div>
        <span className="shrink-0 text-xs text-ink-muted">{items.length} pièce{items.length > 1 ? 's' : ''}</span>
      </div>

      {/* 2 grandes à gauche, 6 petites à droite (sur mobile : 2 grandes puis une grille 3 × 2) */}
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] md:gap-5">
        <div className="grid grid-cols-2 gap-3 md:gap-4">
          {big.map((p) => <div key={p.id} className="aspect-[3/4.6] md:aspect-auto"><BigTile p={p} /></div>)}
        </div>
        {small.length > 0 && (
          <div className="grid grid-cols-3 gap-x-3 gap-y-5 md:gap-x-4">
            {small.map((p) => <SmallTile key={p.id} p={p} />)}
          </div>
        )}
      </div>

      {more.length > 0 && (
        <>
          {open && (
            <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-9 sm:grid-cols-3 md:grid-cols-4 md:gap-x-5">
              {more.map((p) => <ProductCard key={p.id} p={p} />)}
            </div>
          )}
          <div className="mt-6 flex justify-center">
            <button onClick={() => setOpen((v) => !v)} className="min-h-[44px] rounded-full border border-white/25 px-6 text-sm font-semibold text-ink transition hover:border-[#fff] hover:bg-[#fff] hover:text-[#161616]" aria-expanded={open}>
              {open ? 'Réduire' : `Tout voir · ${items.length}`}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

/* ---------- page ---------- */
export default function Boutique() {
  useDocumentMeta('La boutique', 'Les pièces des marques indépendantes, rangées par rayons, avec des prix vérifiés.');
  const q = useQuery({ queryKey: ['shop'], queryFn: fetchShop });
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<Sort>('pertinence');
  const [band, setBand] = useState<Band>('all');
  const [active, setActive] = useState<string>(SHOPS[0].key);

  const all = useMemo(() => (q.data ?? []).filter((p) => inBand(p, band)), [q.data, band]);
  const brands = useMemo(() => new Set((q.data ?? []).map((p) => p.brand_id)).size, [q.data]);

  const rayons = useMemo(() => SHOPS.map((s) => {
    let items = all.filter((p) => s.test(p, norm(p.name)));
    if (s.key === 'tendance') items = [...all].sort((a, b) => Number(b.is_new) - Number(a.is_new)).slice(0, 24);
    return { shop: s, items: sortItems(items, sort) };
  }).filter((r) => r.items.length > 0), [all, sort]);

  const results = useMemo(() => {
    const t = norm(search.trim());
    if (!t) return null;
    const words = t.split(/\s+/);
    return sortItems(all.filter((p) => { const h = norm(`${p.name} ${p.brand_name}`); return words.every((w) => h.includes(w)); }), sort);
  }, [all, search, sort]);

  // rayon actif dans la barre, au fil du scroll
  useEffect(() => {
    if (results) return;
    const els = [...document.querySelectorAll<HTMLElement>('[data-rayon]')];
    const io = new IntersectionObserver((entries) => {
      const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (vis[0]) setActive((vis[0].target as HTMLElement).dataset.rayon!);
    }, { rootMargin: '-30% 0px -60% 0px' });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [rayons, results]);

  // la puce active reste visible dans la barre
  const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const b = barRef.current?.querySelector<HTMLElement>(`[data-chip="${active}"]`);
    b?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [active]);

  const go = (key: string) => {
    setSearch('');
    document.getElementById(`rayon-${key}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="pb-16">
      {/* en-tête */}
      <div className="container-pf pt-8 sm:pt-12">
        <h1 className="font-display text-[3rem] font-extrabold leading-[0.95] tracking-tight sm:text-7xl">Boutique</h1>
        <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-ink-soft">
          {q.data ? `${q.data.length} pièces de ${brands} marques indépendantes, ` : ''}avec leurs vrais prix relevés sur les boutiques officielles.
        </p>
        <label className="relative mt-5 block max-w-xl">
          <span className="sr-only">Rechercher une pièce ou une marque</span>
          <svg className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#6b6b6b]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input value={search} onChange={(e) => setSearch(e.target.value)} type="search" placeholder="Hoodie, jogging, Patta…"
            className="h-12 w-full rounded-full border-0 bg-white pl-12 pr-4 text-[15px] text-[#161616] placeholder:text-[#8a8a8a] focus:outline-none focus:ring-2 focus:ring-white/60" />
        </label>
      </div>

      {/* barre des rayons + tri, fixée sous l'en-tête du site */}
      <div className="sticky top-16 z-30 mt-6 border-y border-white/10 bg-[#2C2C2E]/90 backdrop-blur md:top-20">
        <div className="container-pf flex items-center gap-3 py-2.5">
          <div ref={barRef} className="no-scrollbar flex flex-1 gap-1.5 overflow-x-auto scroll-smooth" role="tablist" aria-label="Rayons">
            {rayons.map(({ shop }) => (
              <button key={shop.key} data-chip={shop.key} role="tab" aria-selected={!results && active === shop.key} onClick={() => go(shop.key)}
                className={`shrink-0 rounded-full px-4 py-2 text-[13px] font-semibold transition ${!results && active === shop.key ? 'bg-white text-[#161616]' : 'text-ink-soft hover:bg-[rgba(255,255,255,0.1)] hover:text-ink'}`}>
                {shop.title}
              </button>
            ))}
          </div>

        </div>
        <div className="container-pf flex items-center gap-2 pb-2.5">
        <div className="no-scrollbar flex flex-1 gap-1.5 overflow-x-auto" role="group" aria-label="Filtrer par prix">
          {BANDS.map((b) => (
            <button key={b.key} onClick={() => setBand(b.key)} aria-pressed={band === b.key}
              className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition ${band === b.key ? 'border-white bg-white text-[#161616]' : 'border-white/15 text-ink-muted hover:border-white/40 hover:text-ink'}`}>
              {b.label}{b.key !== 'all' ? ' €' : ''}
            </button>
          ))}
        </div>
          <label className="shrink-0">
            <span className="sr-only">Trier</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}
              className="h-8 rounded-full border border-white/20 bg-transparent pl-3 pr-7 text-xs font-medium text-ink focus:outline-none [&>option]:text-[#161616]">
              <option value="pertinence">Trier</option>
              <option value="nouveautes">Nouveautés</option>
              <option value="prix-asc">Prix croissant</option>
              <option value="prix-desc">Prix décroissant</option>
            </select>
          </label>
        </div>
      </div>

      <div className="container-pf mt-8 space-y-14">
        {q.isLoading ? (
          <div className="grid gap-3 md:grid-cols-[1fr_1.25fr]">
            <div className="grid grid-cols-2 gap-3">{[0, 1].map((i) => <div key={i} className="aspect-[3/4.2] animate-pulse rounded-[18px] bg-[rgba(255,255,255,0.1)]" />)}</div>
            <div className="grid grid-cols-3 gap-3">{Array.from({ length: 6 }, (_, i) => <div key={i} className="aspect-square animate-pulse rounded-[14px] bg-[rgba(255,255,255,0.1)]" />)}</div>
          </div>
        ) : q.error ? <div className="rounded-xl bg-white p-6"><ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /></div>
        : results ? (
          <section aria-live="polite">
            <p className="mb-5 text-sm text-ink-soft">{results.length} résultat{results.length > 1 ? 's' : ''} pour « {search.trim()} »</p>
            {results.length === 0 ? (
              <p className="py-10 text-center text-ink-muted">Aucune pièce ne correspond. Essaie un autre mot : « sweat », « casquette », le nom d'une marque…</p>
            ) : (
              <div className="grid grid-cols-2 gap-x-3 gap-y-9 sm:grid-cols-3 md:grid-cols-4 md:gap-x-5">{results.map((p) => <ProductCard key={p.id} p={p} />)}</div>
            )}
          </section>
        ) : (
          (() => { const used = new Set<string>(); return rayons.map(({ shop, items }) => { const avoid = new Set(used); items.filter(hasImg).filter((p) => !avoid.has(p.id)).slice(0, 2).forEach((p) => used.add(p.id)); return <ShopSection key={shop.key} shop={shop} items={items} avoid={avoid} />; }); })()
        )}
        <p className="text-xs text-ink-muted">Chaque prix est relevé sur la boutique officielle de la marque, dans sa devise. L'achat se fait chez la marque.</p>
      </div>
    </div>
  );
}
