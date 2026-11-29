import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchFeatured } from '../lib/queries';
import { EmptyState, ErrorState, ProductCard, SkeletonGrid, useDocumentMeta } from '../components/ui';
import { trackEvent } from '../lib/track';

export default function Pepites() {
  useDocumentMeta('Les pépites', 'Une sélection éditoriale de produits choisis pour leur qualité, leur style ou leur prix.');
  const q = useQuery({ queryKey: ['featured', 'all'], queryFn: () => fetchFeatured(false, 60) });
  useEffect(() => { q.data?.forEach((p) => trackEvent('featured_view', { featured_id: p.featured_id })); }, [q.data]);
  return (
    <div className="container-pf py-12 sm:py-16">
      <p className="eyebrow">Sélection éditoriale</p>
      <h1 className="mt-2 font-display text-5xl">Les pépites</h1>
      <p className="mt-3 max-w-2xl text-ink-soft">Des pièces repérées chez les marques indépendantes comme chez les grandes enseignes. Une pépite est un coup de cœur : elle n'est pas forcément en promotion. Quand une réduction est affichée, elle a été vérifiée.</p>
      <div className="mt-10">
        {q.isLoading ? <SkeletonGrid count={8} /> : q.error ? <ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /> :
          q.data!.length === 0 ? <EmptyState title="La première sélection arrive bientôt" /> :
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">{q.data!.map((p) => (
              <div key={p.featured_id}>
                <ProductCard p={p} label={p.highlight_label ?? 'Pépite'} />
                {p.editorial_note && <p className="mt-2 px-1 text-sm italic text-ink-muted">{p.editorial_note}</p>}
              </div>
            ))}</div>}
      </div>
    </div>
  );
}
