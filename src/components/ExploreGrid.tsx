import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchExplore, mixRound, thumb, visitSeed, type ExploreItem } from '../lib/explore';
import { toggleFavorite, useFavorites } from '../lib/favorites';
import { mediaUrl } from '../lib/supabase';
import { formatPrice } from '../lib/format';

const BATCH = 24;

function useColumns() {
  const get = () => (typeof window === 'undefined' ? 2 : window.innerWidth >= 1440 ? 5 : window.innerWidth >= 1024 ? 4 : window.innerWidth >= 640 ? 3 : 2);
  const [n, setN] = useState(get);
  useEffect(() => { const f = () => setN(get()); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  return n;
}

/** Proportion fixe par tuile, choisie d'avance : aucune tuile ne bouge pendant le chargement des photos. */
function ratioOf(it: ExploreItem, i: number): number {
  if (it.width && it.height) return Math.min(1.6, Math.max(0.75, it.height / it.width));
  if (it.image_kind === 'detail') return [1, 1.15][i % 2];
  if (it.image_kind === 'campagne' || it.image_kind === 'portee') return [1.5, 1.33, 1.25][i % 3];
  return [1.25, 1.33, 1, 1.25][i % 4];
}

export function Heart({ id, name, className = '' }: { id: string; name: string; className?: string }) {
  const fav = useFavorites().includes(id);
  return (
    <button type="button" aria-pressed={fav} aria-label={fav ? `Retirer ${name} des favoris` : `Ajouter ${name} aux favoris`}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleFavorite(id); }}
      className={`grid h-9 w-9 place-items-center rounded-full bg-black/35 text-white backdrop-blur-sm transition hover:bg-black/55 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${className}`}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill={fav ? '#FF3B3B' : 'none'} stroke={fav ? '#FF3B3B' : 'currentColor'} strokeWidth="1.8" aria-hidden="true">
        <path d="M12 20s-7-4.4-9.2-8.6C1.3 8.4 3.2 5 6.6 5c2 0 3.4 1.1 4.2 2.4.3.5 1 .5 1.3 0C12.9 6.1 14.4 5 16.4 5c3.4 0 5.3 3.4 3.8 6.4C19 15.6 12 20 12 20z" />
      </svg>
    </button>
  );
}

function Tile({ it, ratio, eager }: { it: ExploreItem; ratio: number; eager: boolean }) {
  const src = it.image_url ? thumb(it.image_url) : mediaUrl(it.image_path);
  const [loaded, setLoaded] = useState(false);
  // Seules les photos produit détourées (png) restent entières sur fond clair ; les photos portées remplissent la tuile
  const isPng = it.image_kind === 'produit' && /\.png(\?|$)/i.test(src ?? '');
  return (
    <div className="group relative mb-3 sm:mb-4">
      <Link to={`/marques/${it.brand_slug}/${it.slug}`} className="block focus-visible:outline-none" aria-label={`${it.name}, ${it.brand_name}`}>
        <div className={`relative overflow-hidden rounded-2xl ${isPng ? 'bg-[#F2F1EE]' : 'bg-white/5'}`} style={{ paddingBottom: `${ratio * 100}%` }}>
          {src && <img src={src} alt={`${it.name}, ${it.brand_name}`} loading={eager ? 'eager' : 'lazy'} decoding="async" onLoad={() => setLoaded(true)}
            className={`absolute inset-0 h-full w-full transition duration-700 group-hover:scale-[1.03] ${isPng ? 'object-contain p-4 mix-blend-multiply' : 'object-cover'} ${loaded ? 'opacity-100' : 'opacity-0'}`} />}
          {/* Au survol (ordinateur) : nom, marque, prix, sans carte commerciale */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 hidden translate-y-1 bg-gradient-to-t from-black/70 via-black/20 to-transparent px-3 pb-3 pt-10 opacity-0 transition duration-300 group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:opacity-100 md:block">
            <p className="line-clamp-1 text-[13px] font-semibold text-white">{it.name}</p>
            <p className="text-[11px] uppercase tracking-[0.14em] text-white/75">{it.brand_name}{it.current_price !== null ? ` · ${formatPrice(it.current_price, it.currency)}` : ''}</p>
          </div>
        </div>
        {/* Sur téléphone : une ligne discrète sous la photo */}
        <p className="mt-1.5 line-clamp-1 px-0.5 text-[11px] text-ink-muted md:hidden">{it.brand_name}</p>
      </Link>
      <Heart id={it.id} name={it.name} className="absolute right-2 top-2 opacity-90 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 [&[aria-pressed=true]]:opacity-100" />
    </div>
  );
}

function Masonry({ items, cols, eagerCount = 0, offset = 0 }: { items: ExploreItem[]; cols: number; eagerCount?: number; offset?: number }) {
  // Chaque tuile va dans la colonne la plus courte : l'ordre du mélange est respecté de gauche à droite
  const columns = useMemo(() => {
    const out: { it: ExploreItem; ratio: number; i: number }[][] = Array.from({ length: cols }, () => []);
    const h = new Array(cols).fill(0);
    items.forEach((it, i) => { const ratio = ratioOf(it, i + offset); const c = h.indexOf(Math.min(...h)); out[c].push({ it, ratio, i }); h[c] += ratio + 0.08; });
    return out;
  }, [items, cols, offset]);
  return (
    <div className="flex gap-3 sm:gap-4">
      {columns.map((col, c) => (
        <div key={c} className="min-w-0 flex-1">
          {col.map(({ it, ratio, i }) => <Tile key={it.id} it={it} ratio={ratio} eager={i < eagerCount} />)}
        </div>
      ))}
    </div>
  );
}

/**
 * La mosaïque Explorer. `limit` : nombre de tuiles affichées (accueil) ; sans limite, chargement progressif
 * puis nouveaux tours dans un autre ordre une fois toutes les pièces vues.
 */
export function ExploreGrid({ limit }: { limit?: number }) {
  const q = useQuery({ queryKey: ['explore'], queryFn: fetchExplore, staleTime: 10 * 60_000 });
  const cols = useColumns();
  const seed = useMemo(visitSeed, []);
  const [rounds, setRounds] = useState(1);
  const [shown, setShown] = useState(limit ?? BATCH);
  const sentinel = useRef<HTMLDivElement>(null);
  const all = q.data ?? [];
  // Écart minimal entre deux pièces d'une même marque : plus que le nombre de colonnes, pour qu'elles ne se touchent jamais
  const roundLists = useMemo(() => Array.from({ length: rounds }, (_, k) => mixRound(all, seed + k * 7919, Math.max(4, cols + 3))), [all, seed, rounds, cols]);
  const n = all.length;

  useEffect(() => {
    if (limit || !sentinel.current || !n) return;
    const io = new IntersectionObserver((es) => {
      if (!es[0].isIntersecting) return;
      setShown((s) => { const next = s + BATCH; if (next > rounds * n) setRounds((r) => r + 1); return next; });
    }, { rootMargin: '1200px 0px' });
    io.observe(sentinel.current);
    return () => io.disconnect();
  }, [limit, n, rounds]);

  if (q.isLoading) return (
    <div className="flex gap-3 sm:gap-4" aria-busy="true" aria-label="Chargement des photos">
      {Array.from({ length: cols }, (_, c) => <div key={c} className="flex-1 space-y-3">{[1.3, 1, 1.5].map((r, i) => <div key={i} className="animate-pulse rounded-2xl bg-white/5" style={{ paddingBottom: `${r * 100}%` }} />)}</div>)}
    </div>
  );
  if (q.error || !n) return null;

  if (limit) return <Masonry items={roundLists[0].slice(0, limit)} cols={cols} eagerCount={cols * 2} />;

  return (
    <div>
      {roundLists.map((list, k) => {
        const visible = list.slice(0, Math.max(0, Math.min(n, shown - k * n)));
        if (!visible.length) return null;
        return (
          <div key={k}>
            {k > 0 && <p className="my-8 text-center text-[11px] font-semibold uppercase tracking-[0.28em] text-ink-muted">Tu as tout vu une fois · nouveau tour, dans un autre ordre</p>}
            <Masonry items={visible} cols={cols} eagerCount={k === 0 ? cols * 2 : 0} offset={k * 3} />
          </div>
        );
      })}
      <div ref={sentinel} aria-hidden="true" className="h-px" />
    </div>
  );
}
