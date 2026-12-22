import { useQuery } from '@tanstack/react-query';
import { fetchHighlights, fetchTikTok } from '../lib/queries';
import { EmptyState, ErrorState, PageHeader, ProductCard, SkeletonGrid, useDocumentMeta } from '../components/ui';
import { formatDate } from '../lib/format';

/** Vu sur TikTok : retrouver directement la pièce vue dans une vidéo */
export default function TikTok() {
  useDocumentMeta('Vu sur TikTok', 'Les pièces présentées dans les vidéos PromoFind, avec leur prix vérifié et le lien vers la marque.');
  const q = useQuery({ queryKey: ['tiktok'], queryFn: fetchTikTok });
  const empty = !!q.data && q.data.length === 0;
  const picks = useQuery({ queryKey: ['highlights'], queryFn: () => fetchHighlights(16), enabled: empty });
  return (
    <div className="container-pf py-12 sm:py-16">
      <PageHeader title="Vu sur TikTok" count={q.data && q.data.length > 0 ? `${q.data.length} pièce${q.data.length > 1 ? 's' : ''}` : undefined}>La pièce que tu as vue dans une vidéo, sans la chercher : prix vérifié et lien direct vers la marque.</PageHeader>
      <div className="mt-10">
        {q.isLoading ? <SkeletonGrid count={4} /> : q.error ? <ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /> :
          q.data!.length === 0 ? (
            <section aria-labelledby="tt-picks">
              <p className="text-sm text-ink-soft">Les pièces des prochaines vidéos arrivent ici. En attendant, voici la sélection du moment.</p>
              <h2 id="tt-picks" className="mb-5 mt-6 font-display text-2xl font-extrabold leading-none sm:text-4xl">Pièces à part</h2>
              {picks.isLoading ? <SkeletonGrid count={4} /> : picks.data && picks.data.length > 0
                ? <div className="grid grid-cols-2 gap-x-3 gap-y-10 md:grid-cols-4 md:gap-x-5">{picks.data.map((p) => <ProductCard key={p.id} p={p} />)}</div>
                : <EmptyState title="Les premières pièces arrivent bientôt">Chaque pièce montrée dans nos vidéos sera retrouvable ici.</EmptyState>}
            </section>
          ) :
            <div className="grid grid-cols-2 gap-x-3 gap-y-10 md:grid-cols-4 md:gap-x-5">{q.data!.map((f) => (
              <div key={f.id}>
                <ProductCard p={f.p} />
                <p className="mt-2 px-0.5 text-xs font-semibold text-ink-soft">{f.title}</p>
                <p className="px-0.5 text-[11px] text-ink-muted">
                  {f.posted_on ? `Vidéo du ${formatDate(f.posted_on)}` : ''}
                  {f.video_url && <>{f.posted_on ? ' · ' : ''}<a href={f.video_url} target="_blank" rel="noopener" className="underline underline-offset-2 hover:text-ink">Voir la vidéo ↗</a></>}
                </p>
              </div>
            ))}</div>}
      </div>
    </div>
  );
}
