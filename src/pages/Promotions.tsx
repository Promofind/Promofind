import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchActivePromotions, fetchVerifiedDeals } from '../lib/queries';
import { EmptyState, ErrorState, ProductCard, SkeletonGrid, useDocumentMeta } from '../components/ui';
import { formatDate } from '../lib/format';

export default function Promotions() {
  useDocumentMeta('Promotions vérifiées', 'Uniquement des réductions vérifiées et datées, chez les marques indépendantes et les grandes enseignes.');
  const deals = useQuery({ queryKey: ['deals', 'all'], queryFn: () => fetchVerifiedDeals(48) });
  const promos = useQuery({ queryKey: ['promotions', 'all'], queryFn: () => fetchActivePromotions(48) });
  const [copied, setCopied] = useState<string | null>(null);
  const empty = !deals.isLoading && !promos.isLoading && (deals.data ?? []).length === 0 && (promos.data ?? []).length === 0;

  return (
    <div className="container-pf py-12 sm:py-16">
      <p className="eyebrow">Réductions vérifiées</p>
      <h1 className="mt-2 font-display text-5xl">Promotions</h1>
      <p className="mt-3 max-w-2xl text-ink-soft">Une réduction n'apparaît ici que si elle est confirmée par la source du vendeur ou par notre historique de prix sur 30 jours. <Link to="/a-propos" className="underline">Notre méthode</Link></p>
      {empty && <div className="mt-10"><EmptyState title="Aucune promotion vérifiée en ce moment">Nous préférons n'afficher aucune promotion plutôt qu'une réduction non justifiée.</EmptyState></div>}
      {promos.error && <div className="mt-10"><ErrorState message={(promos.error as Error).message} /></div>}
      {promos.data && promos.data.length > 0 && (
        <section className="mt-10">
          <h2 className="section-title mb-5 text-2xl sm:text-3xl">Offres et codes des marques</h2>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {promos.data.map((pr) => (
              <div key={pr.id} className="card p-5">
                <p className="eyebrow">{pr.brand_name}</p>
                <p className="mt-1 font-display text-xl">{pr.title}</p>
                {pr.description && <p className="mt-1 text-sm text-ink-soft">{pr.description}</p>}
                {pr.ends_at && <p className="mt-2 text-sm text-ink-muted">Jusqu'au {formatDate(pr.ends_at)}</p>}
                {pr.conditions && <p className="mt-1 text-xs text-ink-muted">Conditions : {pr.conditions}</p>}
                {pr.promo_code && (
                  <div className="mt-3 flex gap-2">
                    <span className="flex-1 rounded-lg bg-pearl-200 px-3 py-2.5 text-center font-mono">{pr.promo_code}</span>
                    <button className="btn-primary" onClick={async () => { try { await navigator.clipboard.writeText(pr.promo_code!); setCopied(pr.id); setTimeout(() => setCopied(null), 2000); } catch { /* */ } }}>{copied === pr.id ? 'Copié' : 'Copier'}</button>
                  </div>
                )}
                <div className="mt-3 flex flex-wrap gap-3 text-xs text-ink-muted">
                  {pr.verified_at && <span>Vérifiée le {formatDate(pr.verified_at)}</span>}
                  {pr.source_url && <a href={pr.source_url} target="_blank" rel="noopener" className="underline">Source officielle</a>}
                  {pr.brand_kind === 'independent' && <Link to={`/marques/${pr.brand_slug}`} className="underline">Voir la vitrine</Link>}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      {(deals.isLoading || (deals.data && deals.data.length > 0)) && (
        <section className="mt-14">
          <h2 className="section-title mb-5 text-2xl sm:text-3xl">Produits à prix réduit</h2>
          {deals.isLoading ? <SkeletonGrid /> : <div className="grid grid-cols-2 gap-4 md:grid-cols-4">{deals.data!.map((p) => <ProductCard key={p.id} p={p} />)}</div>}
        </section>
      )}
    </div>
  );
}
