import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { useFavorites } from '../lib/favorites';
import type { PublicProduct } from '../lib/types';
import { EmptyState, ProductCard, SkeletonGrid, useDocumentMeta } from '../components/ui';
import { Heart } from '../components/ExploreGrid';

export default function Favorites() {
  useDocumentMeta('Mes favoris');
  // Page personnelle : jamais dans Google
  useEffect(() => {
    const m = document.createElement('meta'); m.name = 'robots'; m.content = 'noindex'; document.head.appendChild(m);
    return () => { m.remove(); };
  }, []);
  const ids = useFavorites();
  const q = useQuery({
    queryKey: ['favorites', ids.join(',')], enabled: ids.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from('public_products').select('*').in('id', ids);
      if (error) throw error;
      const by = new Map((data as PublicProduct[]).map((p) => [p.id, p]));
      return ids.map((id) => by.get(id)).filter((p): p is PublicProduct => !!p);
    },
  });
  return (
    <div className="container-pf pb-16 pt-8 sm:pt-12">
      <h1 className="font-display text-4xl font-extrabold leading-none sm:text-6xl">Mes favoris</h1>
      <p className="mt-3 max-w-lg text-sm text-ink-soft">Gardés sur cet appareil, sans compte. Ils disparaissent si tu vides ton navigateur.</p>
      <div className="mt-8">
        {ids.length === 0 ? (
          <EmptyState title="Aucun favori pour l’instant">Touche le cœur d’une photo dans <Link to="/explorer" className="underline">Explorer</Link> pour la retrouver ici.</EmptyState>
        ) : q.isLoading ? <SkeletonGrid count={4} /> : (
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {(q.data ?? []).map((p) => (
              <div key={p.id} className="relative">
                <ProductCard p={p} />
                <Heart id={p.id} name={p.name} className="absolute right-2 top-2" />
              </div>
            ))}
          </div>
        )}
        {ids.length > 0 && q.data && q.data.length < ids.length && <p className="mt-6 text-xs text-ink-muted">{ids.length - q.data.length} pièce(s) enregistrée(s) ne sont plus en ligne.</p>}
      </div>
    </div>
  );
}
