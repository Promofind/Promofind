import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchFeatured } from '../lib/queries';
import { EmptyState, ErrorState, PageHeader, ProductCard, SkeletonGrid, useDocumentMeta } from '../components/ui';
import { trackEvent } from '../lib/track';

export default function Pepites() {
  useDocumentMeta('Les pépites', 'Une sélection éditoriale de produits choisis pour leur qualité, leur style ou leur prix.');
  const q = useQuery({ queryKey: ['featured', 'all'], queryFn: () => fetchFeatured(false, 60) });
  useEffect(() => { q.data?.forEach((p) => trackEvent('featured_view', { featured_id: p.featured_id })); }, [q.data]);
  return (
    <div className="container-pf py-12 sm:py-16">
      <PageHeader title="Les pépites" count={q.data ? `${q.data.length} pièces` : undefined}>Nos coups de cœur pour leur rapport entre style, qualité et prix. Une pépite n’est pas forcément rare (pour ça, il y a les Pièces à part). Une réduction affichée est toujours vérifiée.</PageHeader>
      <div className="mt-10">
        {q.isLoading ? <SkeletonGrid count={8} /> : q.error ? <ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /> :
          q.data!.length === 0 ? <EmptyState title="La première sélection arrive bientôt" /> :
            <div className="grid grid-cols-2 gap-x-3 gap-y-9 md:grid-cols-4 md:gap-x-5 md:gap-y-12">{q.data!.map((p) => (
              <div key={p.featured_id}>
                <ProductCard p={p} label={(p.highlight_label ?? 'Pépite').replace(/ de la marque$/i, '')} />
                {p.editorial_note && <p className="mt-2 px-1 text-sm italic text-ink-muted">{p.editorial_note}</p>}
              </div>
            ))}</div>}
      </div>
    </div>
  );
}
