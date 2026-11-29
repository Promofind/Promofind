import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchIndependentBrands, fetchSectors } from '../lib/queries';
import { EmptyState, ErrorState, SkeletonGrid, useDocumentMeta } from '../components/ui';
import { BrandCardLarge } from '../components/BrandCard';

export default function Brands() {
  useDocumentMeta('Vitrines des marques indépendantes', 'Toutes les vitrines des marques indépendantes sélectionnées par PromoFind.');
  const [search, setSearch] = useState('');
  const [sector, setSector] = useState('');
  const brands = useQuery({ queryKey: ['brands', 'all', search], queryFn: () => fetchIndependentBrands({ search: search || undefined }) });
  const sectors = useQuery({ queryKey: ['sectors'], queryFn: fetchSectors });
  const list = (brands.data ?? []).filter((b) => !sector || b.brand_sectors?.some((s) => s.sector_id === sector));

  return (
    <div className="container-pf py-12 sm:py-16">
      <p className="eyebrow">Marques indépendantes</p>
      <h1 className="mt-2 font-display text-5xl">Les vitrines</h1>
      <p className="mt-3 max-w-2xl text-ink-soft">Chaque marque garde son univers : ses couleurs, ses photos, son histoire. Toutes les vitrines sont validées avant publication.</p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <label className="sr-only" htmlFor="brand-search">Rechercher une marque</label>
        <input id="brand-search" className="input sm:max-w-xs" placeholder="Rechercher une marque" value={search} onChange={(e) => setSearch(e.target.value)} />
        {sectors.data && sectors.data.length > 1 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrer par secteur">
            <button className={`btn ${!sector ? 'bg-ink text-pearl-50' : 'border border-pearl-300'}`} onClick={() => setSector('')}>Tous</button>
            {sectors.data.map((s) => <button key={s.id} className={`btn ${sector === s.id ? 'bg-ink text-pearl-50' : 'border border-pearl-300'}`} onClick={() => setSector(s.id)}>{s.name}</button>)}
          </div>
        )}
      </div>
      <div className="mt-10">
        {brands.isLoading ? <SkeletonGrid count={3} /> : brands.error ? <ErrorState message={(brands.error as Error).message} onRetry={() => brands.refetch()} /> :
          list.length === 0 ? <EmptyState title={search || sector ? 'Aucune vitrine ne correspond' : 'Les premières vitrines arrivent bientôt'} /> :
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">{list.map((b) => <BrandCardLarge key={b.id} b={b} colors={b.storefronts} />)}</div>}
      </div>
    </div>
  );
}
