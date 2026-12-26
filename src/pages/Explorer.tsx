import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Link, useNavigationType } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FavoriteButton } from '../components/FavoriteButton';
import { Masonry } from '../components/Masonry';
import { EmptyState, ErrorState, PageHeader, SkeletonGrid, Spinner, productHref, useDocumentMeta } from '../components/ui';
import { buildRound, EXPLORE_BATCH, thumbUrl, type ExploreItem, type MasonryTile } from '../lib/explore';
import { fetchExplore } from '../lib/queries';
import { mediaUrl } from '../lib/supabase';

/** Proportions (largeur / hauteur) des photos déjà chargées ; 0 = photo impossible à charger */
const ratios = new Map<string, number>();
const photoOf = (p: ExploreItem) => thumbUrl(p.image_url ?? mediaUrl(p.image_path) ?? '');

function measure(p: ExploreItem): Promise<void> {
  if (ratios.has(p.id)) return Promise.resolve();
  return new Promise((done) => {
    const img = new Image();
    const end = (r: number) => { clearTimeout(timer); ratios.set(p.id, r); done(); };
    const timer = setTimeout(() => end(0), 20_000);
    img.onload = () => end(img.naturalHeight ? img.naturalWidth / img.naturalHeight : 0);
    img.onerror = () => end(0);
    img.src = photoOf(p);
  });
}

/** Une visite : l'ordre tiré au hasard et l'endroit où on en est. Gardée en mémoire pour le retour depuis une fiche. */
interface Visit { items: ExploreItem[]; order: ExploreItem[]; wanted: number; scrollY: number }
let lastVisit: Visit | null = null;

const HOVER = '(hover: hover) and (min-width: 600px)';
const useCanHover = () => useSyncExternalStore((cb) => { const m = window.matchMedia(HOVER); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); }, () => window.matchMedia(HOVER).matches);

type Tile = MasonryTile & { p: ExploreItem };

function Feed({ visit, max }: { visit: Visit; max?: number }) {
  const total = visit.items.length;
  const [wanted, setWanted] = useState(visit.wanted);
  // `ready` = nombre de pièces, dans l'ordre, dont la photo est prête : on n'affiche jamais une tuile avant de connaître sa hauteur
  const [ready, setReady] = useState(() => { let n = 0; while (n < visit.wanted && ratios.has(visit.order[n]?.id)) n++; return n; });
  const sentinel = useRef<HTMLDivElement>(null);
  const hover = useCanHover();

  useEffect(() => {
    let on = true;
    while (visit.order.length < wanted) visit.order.push(...buildRound(visit.items, visit.order));
    visit.wanted = wanted;
    const advance = () => { if (!on) return; setReady((n) => { while (n < wanted && ratios.has(visit.order[n].id)) n++; return n; }); };
    visit.order.slice(0, wanted).forEach((p) => { void measure(p).then(advance); });
    return () => { on = false; };
  }, [visit, wanted]);

  // Suite : dès que tout le lot est affiché et qu'on approche du bas
  const none = ready >= total && visit.items.every((p) => !ratios.get(p.id));
  useEffect(() => {
    const el = sentinel.current;
    if (!el || ready < wanted || none || (max && wanted >= max)) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setWanted(wanted + EXPLORE_BATCH); }, { rootMargin: '1600px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [ready, wanted, none]);

  // Retour depuis une fiche : même ordre, même endroit (après la remontée automatique faite par Layout)
  useEffect(() => {
    const target = visit.scrollY;
    const save = () => { visit.scrollY = window.scrollY; };
    let id = requestAnimationFrame(() => { id = requestAnimationFrame(() => {
      if (target > 0) window.scrollTo({ top: target, behavior: 'instant' });
      window.addEventListener('scroll', save, { passive: true });
    }); });
    return () => { cancelAnimationFrame(id); window.removeEventListener('scroll', save); };
  }, [visit]);

  const tiles = useMemo<Tile[]>(() => visit.order.slice(0, ready).flatMap((p, i) => {
    const ratio = ratios.get(p.id);
    const round = Math.floor(i / total);
    return ratio ? [{ key: `${round}-${p.id}`, brand: p.brand_id, ratio, round, p }] : [];
  }), [visit, ready, total]);

  const renderTile = useCallback(({ p }: Tile, h: number) => (
    <>
      <Link to={productHref(p)} aria-label={`${p.name}, ${p.brand_name}`} className="group block h-full rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FF3B3B] sm:rounded-2xl">
        <span className="relative block animate-[fadein_.35s_ease-out] overflow-hidden rounded-xl bg-white sm:rounded-2xl" style={{ height: h }}>
          <img src={photoOf(p)} alt="" decoding="async" className="h-full w-full object-cover transition duration-700 ease-out group-hover:scale-[1.03]" />
          {hover && (
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-3 pb-3 pt-10 text-white opacity-0 transition duration-300 group-hover:opacity-100 group-focus-visible:opacity-100">
              <span className="line-clamp-2 block text-sm font-medium leading-snug">{p.name}</span>
              <span className="mt-0.5 block truncate text-[11px] font-semibold uppercase tracking-[0.14em] text-white/75">{p.brand_name}</span>
            </span>
          )}
        </span>
        {!hover && <span className="block truncate px-1 pt-1.5 text-[11px] leading-4 text-ink-muted"><span className="text-ink-soft">{p.name}</span> · {p.brand_name}</span>}
      </Link>
      <FavoriteButton p={p} />
    </>
  ), [hover]);

  if (none) return <EmptyState title="Les photos ne se chargent pas">Vérifie ta connexion, puis recharge la page.</EmptyState>;
  return (
    <>
      {tiles.length === 0 && <SkeletonGrid count={8} />}
      <Masonry tiles={tiles} caption={hover ? 0 : 30} renderTile={renderTile} renderMark={() => (
        <p className="flex w-full items-center gap-4 text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-muted">
          <span className="h-px flex-1 bg-white/10" aria-hidden="true" />Tu as tout vu, on remélange<span className="h-px flex-1 bg-white/10" aria-hidden="true" />
        </p>
      )} />
      {/* Un écran réservé : le pied de page ne saute pas quand le lot suivant arrive */}
      {/* overflow-anchor: none : sans ça, le navigateur garde ce bloc à l'écran quand des tuiles s'ajoutent au-dessus, et le chargement ne s'arrête plus */}
      <div ref={sentinel} style={{ overflowAnchor: 'none' }} className={max ? '' : 'min-h-[100svh]'}>{tiles.length > 0 && ready < wanted && <Spinner />}</div>
    </>
  );
}

/** Explorer : une mosaïque de vraies pièces, mélangées à chaque visite. Un clic ouvre la fiche PromoFind. */
export default function Explorer() {
  useDocumentMeta('Explorer', 'Une mosaïque de vraies pièces de marques indépendantes, tous styles mélangés. L’ordre change à chaque visite.');
  const back = useNavigationType() === 'POP';
  const [kept] = useState(() => (back ? lastVisit : null));
  const q = useQuery({ queryKey: ['explore'], queryFn: fetchExplore, enabled: !kept });
  const [visit, setVisit] = useState<Visit | null>(kept);
  if (!visit && q.data?.length) setVisit({ items: q.data, order: buildRound(q.data), wanted: EXPLORE_BATCH, scrollY: 0 });
  useEffect(() => { if (visit) lastVisit = visit; }, [visit]);
  return (
    <div className="mx-auto w-full max-w-[1560px] px-2 py-8 sm:px-8 sm:py-14">
      <div className="px-3 sm:px-0"><PageHeader title="Explorer">De vraies pièces, tous styles mélangés. L’ordre change à chaque visite.</PageHeader></div>
      <div className="mt-5 sm:mt-8">
        {visit ? <Feed visit={visit} /> : q.error ? <ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /> :
          q.data ? <EmptyState title="Les premières pièces arrivent bientôt" /> : <SkeletonGrid count={8} />}
      </div>
    </div>
  );
}

/** Aperçu d'Explorer en tête de l'accueil : les premières tuiles de la mosaïque, puis un lien vers la suite. */
export function ExplorePreview({ count = EXPLORE_BATCH }: { count?: number }) {
  const q = useQuery({ queryKey: ['explore'], queryFn: fetchExplore });
  const [visit, setVisit] = useState<Visit | null>(null);
  if (!visit && q.data?.length) setVisit({ items: q.data, order: buildRound(q.data), wanted: count, scrollY: 0 });
  // L'aperçu sert aussi de point de départ : on garde le même ordre si le visiteur continue dans Explorer
  useEffect(() => { if (visit) lastVisit = visit; }, [visit]);
  if (q.error || (q.data && !q.data.length)) return null;
  return (
    <div>
      {visit ? <Feed visit={visit} max={count} /> : <SkeletonGrid count={8} />}
      <div className="mt-6 text-center"><Link to="/explorer" className="btn-primary inline-flex px-7">Continuer à explorer</Link></div>
    </div>
  );
}
