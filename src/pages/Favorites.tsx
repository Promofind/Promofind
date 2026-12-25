import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { FavoriteButton } from '../components/FavoriteButton';
import { GarmentIcon } from '../components/GarmentIcon';
import { EmptyState, ErrorState, PageHeader, ProductCard, SkeletonGrid, useDocumentMeta } from '../components/ui';
import { useFavorites } from '../lib/favorites';
import { fetchByIds } from '../lib/queries';

/** Mes favoris : gardés dans ce navigateur, jamais proposés à Google */
export default function Favorites() {
  useDocumentMeta('Mes favoris', 'Les pièces que tu as mises de côté sur PromoFind.');
  useEffect(() => {
    if (document.querySelector('meta[name="robots"]')) return; // déjà posé par le Worker
    const m = document.createElement('meta');
    m.name = 'robots'; m.content = 'noindex, follow';
    document.head.appendChild(m);
    return () => m.remove();
  }, []);
  const favs = useFavorites();
  const ids = favs.map((f) => f.id).sort();
  const q = useQuery({ queryKey: ['favorites', ids], queryFn: () => fetchByIds(ids), placeholderData: keepPreviousData });
  return (
    <div className="container-pf py-12 sm:py-16">
      <PageHeader title="Favoris" count={favs.length ? `${favs.length} pièce${favs.length > 1 ? 's' : ''}` : undefined}>Gardés dans ce navigateur, sans compte. Si tu effaces ses données, ils disparaissent.</PageHeader>
      <div className="mt-10">
        {favs.length === 0 ? (
          <EmptyState title="Rien ici pour l’instant">Touche le cœur d’une pièce pour la retrouver ici.<br /><Link to="/explorer" className="btn-primary mt-5">Explorer les pièces</Link></EmptyState>
        ) : q.error ? <ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /> : !q.data ? <SkeletonGrid count={Math.min(favs.length, 8)} /> : (
          <div className="grid grid-cols-2 gap-x-3 gap-y-9 md:grid-cols-4 md:gap-x-5 md:gap-y-12">
            {favs.map((f) => {
              const p = q.data.find((x) => x.id === f.id);
              if (!p && q.isPlaceholderData) return null;
              return (
                <div key={f.id} className="relative">
                  {p ? <ProductCard p={p} label={p.availability === 'out_of_stock' ? 'Indisponible' : null} /> : (
                    <div>
                      <div className="relative flex aspect-[4/5] items-center justify-center rounded-2xl bg-black/25">
                        <GarmentIcon name={f.product.name} className="h-1/2 w-1/2 text-white/30" />
                        <span className="absolute left-2.5 top-2.5 rounded-full bg-[#161616]/85 px-2.5 py-1 text-[11px] font-semibold text-white">Indisponible</span>
                      </div>
                      <p className="truncate px-0.5 pt-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">{f.product.brand_name}</p>
                      <p className="mt-1 line-clamp-2 px-0.5 text-sm font-medium leading-snug text-ink-soft">{f.product.name}</p>
                      <p className="mt-2 px-0.5 text-xs text-ink-muted">Cette pièce n’est plus sur PromoFind.</p>
                    </div>
                  )}
                  <FavoriteButton p={p ?? f.product} />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
