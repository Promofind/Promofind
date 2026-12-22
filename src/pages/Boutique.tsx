import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchShop } from '../lib/queries';
import { ErrorState, ProductCard, SmartImage, productHref, useDocumentMeta } from '../components/ui';
import { GarmentIcon } from '../components/GarmentIcon';
import { FONT_MAP, useFonts } from '../components/StorefrontView';
import { formatPrice } from '../lib/format';
import { toEur, useFx, type FxRates } from '../lib/fx';
import type { PublicProduct } from '../lib/types';

/**
 * La boutique, rangée comme les anciennes boutiques d'objets des jeux :
 * chaque rayon est une boutique plein écran (2 grandes pièces + 6 petites),
 * avec sa couleur et sa police. On passe d'une boutique à l'autre en scrollant, comme sur TikTok.
 */

import { fuzzyMatch } from '../lib/search';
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
// Prix en euros (estimation au taux BCE pour les boutiques qui affichent une autre devise), pour filtrer et trier
let FX: FxRates | undefined;
const priceOf = (p: PublicProduct) => (p.verification_status === 'price_unavailable' ? null : toEur(p.current_price, p.currency, FX));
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

/* ---------- identité de chaque boutique ---------- */
type Theme = { bg: string; fg: string; title: string; font: string; tile: string; light?: boolean };
const THEMES: Record<string, Theme> = {
  tendance: { bg: '#121212', fg: '#EDEDED', title: '#FF3B3B', font: 'anton', tile: '#F3F2EF' },
  sport:    { bg: '#0D1E16', fg: '#E7F0EA', title: '#C6F432', font: 'unbounded', tile: '#EEF2EC' },
  joggings: { bg: '#1C1C21', fg: '#ECEBE8', title: '#D9D6CF', font: 'bebas', tile: '#F1F0EC' },
  pulls:    { bg: '#2A1F18', fg: '#F4E9DD', title: '#F2C99A', font: 'fraunces', tile: '#F5EFE7' },
  hiver:    { bg: '#0D1824', fg: '#E3EEF8', title: '#A9D8FF', font: 'syne', tile: '#EEF3F8' },
  hauts:    { bg: '#EFEDE7', fg: '#161616', title: '#161616', font: 'archivo_black', tile: '#FFFFFF', light: true },
  acc:      { bg: '#26121F', fg: '#F7E6EF', title: '#FF9CCB', font: 'playfair', tile: '#F6EEF2' },
};
const fam = (k: string) => FONT_MAP[k]?.family ?? 'inherit';

/* ---------- tuiles ---------- */
function Price({ p, className = '' }: { p: PublicProduct; className?: string }) {
  const v = priceOf(p);
  return v === null ? <span className={`opacity-70 ${className}`}>Voir le prix</span> : <span className={className}>{formatPrice(v, p.currency)}</span>;
}
function Visual({ p, pad = '9%' }: { p: PublicProduct; pad?: string }) {
  return hasImg(p) ? (
    <SmartImage path={p.image_path} url={p.image_url} alt={p.name}
      className={`absolute inset-0 h-full w-full transition duration-[900ms] ease-[cubic-bezier(.2,.7,.2,1)] group-hover:scale-[1.05] ${isCutout(p) ? '!object-contain' : ''}`}
      {...(isCutout(p) ? {} : {})} />
  ) : (
    <div className="absolute inset-0 flex items-center justify-center" role="img" aria-label={p.name} style={{ padding: pad }}>
      <GarmentIcon name={p.name} className="h-1/2 w-1/2 text-[#1a1a1a]/25" />
    </div>
  );
}
function BigTile({ p, t, i, on }: { p: PublicProduct; t: Theme; i: number; on: boolean }) {
  return (
    <Link to={productHref(p)} style={{ transitionDelay: on ? `${120 + i * 90}ms` : '0ms', background: t.tile }}
      className={`group relative flex min-h-0 flex-col overflow-hidden rounded-[20px] text-[#161616] outline-none transition-[opacity,transform] duration-700 ease-[cubic-bezier(.2,.7,.2,1)] focus-visible:ring-2 focus-visible:ring-white ${on ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0'}`}>
      <div className={`relative min-h-0 flex-1 ${isCutout(p) ? 'm-[7%]' : ''}`}><Visual p={p} /></div>
      {p.is_new && <span className="absolute left-3 top-3 rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold shadow-sm">Nouveau</span>}
      <div className="shrink-0 bg-white/95 px-3 pb-3 pt-2.5 sm:px-4 sm:pb-4">
        <p className="truncate text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6b6b6b]">{p.brand_name}</p>
        <p className="truncate text-[13px] font-semibold leading-snug sm:text-[15px]">{p.name}</p>
        <Price p={p} className="text-[13px] font-semibold sm:text-[15px]" />
      </div>
    </Link>
  );
}
function SmallTile({ p, t, i, on }: { p: PublicProduct; t: Theme; i: number; on: boolean }) {
  return (
    <Link to={productHref(p)} style={{ transitionDelay: on ? `${300 + i * 55}ms` : '0ms' }}
      className={`group flex min-h-0 flex-col outline-none transition-[opacity,transform] duration-700 ease-[cubic-bezier(.2,.7,.2,1)] ${on ? 'translate-y-0 opacity-100' : 'translate-y-5 opacity-0'}`}>
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-[14px]" style={{ background: t.tile }}>
        <div className={`absolute inset-0 ${isCutout(p) ? 'm-[9%]' : ''}`}><Visual p={p} /></div>
      </div>
      <div className="shrink-0 pt-1.5" style={{ color: t.fg }}>
        <p className="truncate text-[11px] font-medium leading-tight opacity-80 sm:text-[12px]">{p.name}</p>
        <Price p={p} className="text-[12px] font-semibold sm:text-[13px]" />
      </div>
    </Link>
  );
}

/* ---------- une boutique plein écran ---------- */
function ShopScreen({ shop, items, avoid, index, total, onAll }: { shop: Shop; items: PublicProduct[]; avoid: Set<string>; index: number; total: number; onAll: () => void }) {
  const t = THEMES[shop.key] ?? THEMES.tendance;
  const ref = useRef<HTMLElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting), { threshold: 0.45 });
    io.observe(el); return () => io.disconnect();
  }, []);
  const withImg = items.filter(hasImg);
  const fresh = withImg.filter((p) => !avoid.has(p.id));
  const big = (fresh.length >= 2 ? fresh : withImg.length >= 2 ? withImg : items).slice(0, 2);
  const small = items.filter((p) => !big.includes(p)).slice(0, 6);
  return (
    <section ref={ref} id={`rayon-${shop.key}`} data-rayon={shop.key} aria-label={shop.title}
      className="shop-screen relative flex snap-start snap-always flex-col overflow-hidden px-5 pb-5 pt-5 sm:px-8 md:px-12 md:pb-8 md:pt-7"
      style={{ background: t.bg, color: t.fg }}>
      {/* lueur douce de la couleur de la boutique */}
      <div aria-hidden="true" className="pointer-events-none absolute -left-1/4 -top-1/3 h-[70%] w-[90%] rounded-full opacity-[0.16] blur-3xl" style={{ background: t.title }} />
      <header className={`relative flex shrink-0 items-end justify-between gap-4 pb-4 transition-[opacity,transform] duration-700 ease-[cubic-bezier(.2,.7,.2,1)] md:pb-6 ${on ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'}`}>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] opacity-60">{String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}</p>
          <h2 className={`mt-1 line-clamp-2 leading-[0.95] md:text-[5.5rem] ${shop.title.length > 10 || ['unbounded', 'syne', 'archivo_black'].includes(t.font) ? 'text-[1.9rem] sm:text-5xl' : 'text-[2.6rem] sm:text-6xl'}`} style={{ fontFamily: fam(t.font), color: t.title, fontWeight: t.font === 'fraunces' || t.font === 'playfair' ? 600 : undefined }}>{shop.title}</h2>
          <p className="mt-1.5 hidden max-w-md text-sm opacity-70 sm:block">{shop.hint}</p>
        </div>
        <button onClick={onAll} className="shrink-0 rounded-full border px-4 py-2 text-[12px] font-semibold transition hover:opacity-80" style={{ borderColor: t.light ? 'rgba(0,0,0,.25)' : 'rgba(255,255,255,.3)' }}>
          Tout voir · {items.length}
        </button>
      </header>
      {/* les tuiles gardent leurs proportions : la grille se dimensionne selon la hauteur dispo de l'écran */}
      <div className="shop-body relative">
        <div className="shop-grid">
          <div className="shop-big">{big.map((p, i) => <BigTile key={p.id} p={p} t={t} i={i} on={on} />)}</div>
          <div className="shop-small">{small.map((p, i) => <SmallTile key={p.id} p={p} t={t} i={i} on={on} />)}</div>
        </div>
      </div>
    </section>
  );
}

/* ---------- feuille « tout voir » ---------- */
function AllSheet({ shop, items, onClose }: { shop: Shop; items: PublicProduct[]; onClose: () => void }) {
  const t = THEMES[shop.key] ?? THEMES.tendance;
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k); document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-black/60 backdrop-blur-sm animate-[fadein_.25s_ease-out]" role="dialog" aria-modal="true" aria-label={shop.title} onClick={onClose}>
      <div className="mt-auto max-h-[92svh] overflow-y-auto rounded-t-[28px] bg-pearl pb-[calc(2rem+env(safe-area-inset-bottom))] animate-[sheetup_.45s_cubic-bezier(.2,.8,.2,1)]" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center justify-between bg-pearl/95 px-5 py-4 backdrop-blur sm:px-8">
          <h3 className="text-3xl sm:text-4xl" style={{ fontFamily: fam(t.font), color: t.light ? undefined : t.title }}>{shop.title}</h3>
          <button onClick={onClose} className="btn-ghost h-11 w-11 px-0" aria-label="Fermer">✕</button>
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-9 px-5 sm:grid-cols-3 sm:px-8 md:grid-cols-4 md:gap-x-5">
          {items.map((p) => <ProductCard key={p.id} p={p} />)}
        </div>
      </div>
    </div>
  );
}

/* ---------- page ---------- */
export default function Boutique() {
  useDocumentMeta('La boutique', 'Les pièces des marques indépendantes, rangées par boutiques, avec des prix vérifiés.');
  useFonts(Object.values(THEMES).map((t) => t.font));
  const q = useQuery({ queryKey: ['shop'], queryFn: fetchShop });
  const fx = useFx();
  FX = fx.data;
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<Sort>('pertinence');
  const [band, setBand] = useState<Band>('all');
  const [active, setActive] = useState<string>('intro');
  const [sheet, setSheet] = useState<string | null>(null);
  const [uni, setUni] = useState<string>(() => new URLSearchParams(location.search).get('univers') ?? '');
  const [orig, setOrig] = useState<string>(() => new URLSearchParams(location.search).get('pays') ?? '');
  const uniList = useMemo(() => [...new Set((q.data ?? []).flatMap((p) => p.brand_universes ?? []))].sort((a, b) => a.localeCompare(b, 'fr')), [q.data]);
  const origList = useMemo(() => [...new Set((q.data ?? []).map((p) => p.brand_origin).filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b, 'fr')), [q.data]);

  const all = useMemo(() => (q.data ?? []).filter((p) => inBand(p, band) && (!uni || (p.brand_universes ?? []).includes(uni)) && (!orig || p.brand_origin === orig)), [q.data, band, uni, orig, fx.data]);
  const brands = useMemo(() => new Set((q.data ?? []).map((p) => p.brand_id)).size, [q.data]);
  const rayons = useMemo(() => SHOPS.map((s) => {
    let items = all.filter((p) => s.test(p, norm(p.name)));
    if (s.key === 'tendance') items = [...all].sort((a, b) => Number(b.is_new) - Number(a.is_new)).slice(0, 24);
    return { shop: s, items: sortItems(items, sort) };
  }).filter((r) => r.items.length >= 3), [all, sort]);
  const avoidMap = useMemo(() => {
    const used = new Set<string>(); const m = new Map<string, Set<string>>();
    rayons.forEach(({ shop, items }) => { const av = new Set(used); m.set(shop.key, av); items.filter(hasImg).filter((p) => !av.has(p.id)).slice(0, 2).forEach((p) => used.add(p.id)); });
    return m;
  }, [rayons]);
  const results = useMemo(() => {
    const t = norm(search.trim());
    if (!t) return null;
    return sortItems(all.filter((p) => fuzzyMatch(t, `${p.name} ${p.brand_name}`)), sort);
  }, [all, search, sort]);

  // défilement « page par page » (comme TikTok) uniquement sur cette page, et pas pendant une recherche
  useEffect(() => {
    const el = document.documentElement;
    if (!results && q.data) el.classList.add('snap-shop'); else el.classList.remove('snap-shop');
    return () => el.classList.remove('snap-shop');
  }, [results, q.data]);

  // boutique visible → point actif à droite
  useEffect(() => {
    if (results) return;
    const els = [...document.querySelectorAll<HTMLElement>('[data-rayon]')];
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) setActive((e.target as HTMLElement).dataset.rayon!); });
    }, { threshold: 0.55 });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [rayons, results]);

  const go = (key: string) => { setSearch(''); requestAnimationFrame(() => document.getElementById(`rayon-${key}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })); };
  const sheetData = sheet ? rayons.find((r) => r.shop.key === sheet) : null;

  return (
    <div className="-mb-24">
      {/* écran d'entrée : titre, recherche, filtres, liste des boutiques */}
      <section data-rayon="intro" className="shop-screen relative flex snap-start snap-always flex-col justify-center overflow-hidden px-5 sm:px-8 md:px-12">
        <div aria-hidden="true" className="pointer-events-none absolute -right-1/4 top-0 h-[60%] w-[80%] rounded-full bg-[#FF3B3B] opacity-[0.10] blur-3xl" />
        <div className="relative mx-auto w-full max-w-5xl">
          <h1 className="font-display text-[3.4rem] font-extrabold leading-[0.9] tracking-tight sm:text-8xl">Boutique</h1>
          <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-ink-soft">
            {q.data ? `${all.length} pièces sélectionnées chez ${brands} marques indépendantes, ` : ''}prix relevés sur les boutiques officielles.
          </p>
          <label className="relative mt-6 block max-w-xl">
            <span className="sr-only">Rechercher une pièce ou une marque</span>
            <svg className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#6b6b6b]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <input value={search} onChange={(e) => setSearch(e.target.value)} type="search" placeholder="Hoodie, jogging, une marque…"
              className="h-13 h-[52px] w-full rounded-full border-0 bg-white pl-12 pr-4 text-[15px] text-[#161616] placeholder:text-[#8a8a8a] focus:outline-none focus:ring-2 focus:ring-white/60" />
          </label>
          {/* Filtres : une ligne par critère, qui défile à l'horizontale sur téléphone */}
          {(() => {
            const chip = (on: boolean) => `shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${on ? 'border-white bg-white text-[#161616]' : 'border-white/20 text-ink-soft hover:border-white/50'}`;
            const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
              <div className="-mx-5 mt-3 flex items-center gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden">
                <span className="w-14 shrink-0 text-[10px] font-semibold uppercase tracking-[0.2em] text-ink-muted">{label}</span>{children}
              </div>
            );
            const active = (band !== 'all' ? 1 : 0) + (uni ? 1 : 0) + (orig ? 1 : 0);
            return (
              <div className="mt-2">
                <Row label="Prix">
                  {BANDS.map((b) => <button key={b.key} onClick={() => setBand(b.key)} aria-pressed={band === b.key} className={chip(band === b.key)}>{b.key === 'all' ? 'Tous' : `${b.label} €`}</button>)}
                </Row>
                {uniList.length > 1 && <Row label="Univers">
                  {['', ...uniList].map((u) => <button key={u || 'tous'} onClick={() => setUni(u)} aria-pressed={uni === u} className={chip(uni === u)}>{u || 'Tous'}</button>)}
                </Row>}
                {origList.length > 1 && <Row label="Pays">
                  {['', ...origList].map((o) => <button key={o || 'tous-pays'} onClick={() => setOrig(o)} aria-pressed={orig === o} className={chip(orig === o)}>{o || 'Tous'}</button>)}
                </Row>}
                <div className="mt-3 flex items-center gap-3">
                  <label>
                    <span className="sr-only">Trier</span>
                    <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}
                      className="h-8 rounded-full border border-white/20 bg-transparent pl-3 pr-7 text-xs font-medium text-ink focus:outline-none [&>option]:text-[#161616]">
                      <option value="pertinence">Trier</option><option value="nouveautes">Nouveautés</option><option value="prix-asc">Prix croissant</option><option value="prix-desc">Prix décroissant</option>
                    </select>
                  </label>
                  {active > 0 && <button onClick={() => { setBand('all'); setUni(''); setOrig(''); }} className="text-xs font-semibold text-white underline underline-offset-4">Effacer les filtres ({active})</button>}
                </div>
                {!results && <p className="mt-6 text-[10px] font-semibold uppercase tracking-[0.2em] text-ink-muted">Par type de pièce</p>}
              </div>
            );
          })()}
          {!results && (
            <ul className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              {rayons.map(({ shop, items }) => {
                const t = THEMES[shop.key];
                return (
                  <li key={shop.key}>
                    <button onClick={() => go(shop.key)} className="group flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition hover:-translate-y-0.5 sm:w-auto" style={{ background: t.bg, color: t.title }}>
                      <span className="text-lg leading-none" style={{ fontFamily: fam(t.font) }}>{shop.title}</span>
                      <span className="text-[11px] opacity-70" style={{ color: t.fg }}>{items.length}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {!results && (
            <div className="mt-10 flex items-center gap-4" aria-hidden="true">
              {/* téléphone avec un doigt qui glisse vers le haut, comme sur TikTok */}
              <div className="relative h-16 w-10 shrink-0 rounded-[12px] border-2 border-white/70">
                <span className="absolute left-1/2 top-1.5 h-1 w-3 -translate-x-1/2 rounded-full bg-white/50" />
                <span className="swipe-dot absolute left-1/2 h-3.5 w-3.5 -translate-x-1/2 rounded-full bg-[#FF3B3B] shadow-[0_0_14px_rgba(255,59,59,.8)]" />
              </div>
              <div>
                <p className="text-[15px] font-semibold text-ink">Scrolle pour changer de boutique</p>
                <p className="text-xs text-ink-muted">Une boutique par écran, comme sur TikTok</p>
              </div>
            </div>
          )}
        </div>
      </section>

      {q.isLoading ? (
        <div className="shop-screen flex items-center justify-center"><div className="h-10 w-10 animate-spin rounded-full border-2 border-white/20 border-t-white" /></div>
      ) : q.error ? (
        <div className="container-pf py-10"><div className="rounded-xl bg-white p-6"><ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /></div></div>
      ) : results ? (
        <section aria-live="polite" className="container-pf min-h-[60svh] py-10">
          <p className="mb-5 text-sm text-white/75">{results.length} résultat{results.length > 1 ? 's' : ''} pour « {search.trim()} »</p>
          {results.length === 0 ? <p className="py-10 text-center text-white/75">Aucune pièce ne correspond. Essaie « sweat », « casquette » ou le nom d'une marque.</p>
            : <div className="grid grid-cols-2 gap-x-3 gap-y-9 sm:grid-cols-3 md:grid-cols-4 md:gap-x-5">{results.map((p) => <ProductCard key={p.id} p={p} />)}</div>}
        </section>
      ) : (
        <>
          {rayons.map(({ shop, items }, i) => (
            <ShopScreen key={shop.key} shop={shop} items={items} avoid={avoidMap.get(shop.key) ?? new Set()} index={i} total={rayons.length} onAll={() => setSheet(shop.key)} />
          ))}
          {/* repères à droite, comme une progression */}
          <nav aria-label="Boutiques" className="fixed right-2 top-1/2 z-30 hidden -translate-y-1/2 flex-col gap-2.5 sm:flex md:right-4">
            {rayons.map(({ shop }) => (
              <button key={shop.key} onClick={() => go(shop.key)} aria-label={shop.title} aria-current={active === shop.key}
                className={`h-2.5 rounded-full transition-all duration-300 ${active === shop.key ? 'w-2.5 scale-125 bg-white' : 'w-2.5 bg-white/35 hover:bg-white/70'}`} />
            ))}
          </nav>
          <section className="snap-start px-5 py-10 text-center text-xs text-ink-muted">Chaque prix est relevé sur la boutique officielle de la marque, dans sa devise. L'achat se fait chez la marque.</section>
        </>
      )}
      {sheetData && <AllSheet shop={sheetData.shop} items={sheetData.items} onClose={() => setSheet(null)} />}
    </div>
  );
}
