import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchIndependentBrands, fetchSectors } from '../lib/queries';
import { EmptyState, ErrorState, PageHeader, SkeletonGrid, useDocumentMeta } from '../components/ui';
import { BrandTile } from '../components/BrandCard';

export default function Brands() {
  useDocumentMeta('Vitrines des marques indépendantes', 'Toutes les vitrines des marques indépendantes sélectionnées par PromoFind.');
  const [search, setSearch] = useState('');
  const [sector, setSector] = useState('');
  const brands = useQuery({ queryKey: ['brands', 'all', search], queryFn: () => fetchIndependentBrands({ search: search || undefined }) });
  const sectors = useQuery({ queryKey: ['sectors'], queryFn: fetchSectors });
  const list = (brands.data ?? []).filter((b) => !sector || b.brand_sectors?.some((s) => s.sector_id === sector));

  return (
    <div className="container-pf py-12 sm:py-16">
      <PageHeader title="Les vitrines">Chaque marque garde son univers : ses couleurs, ses photos, son histoire. Toutes les vitrines sont validées avant publication.</PageHeader>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <label className="sr-only" htmlFor="brand-search">Rechercher une marque</label>
        <input id="brand-search" className="input sm:max-w-xs" placeholder="Rechercher une marque" value={search} onChange={(e) => setSearch(e.target.value)} />
        {sectors.data && sectors.data.length > 1 && (
          <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 sm:mx-0 sm:px-0" role="group" aria-label="Filtrer par secteur">
            <button aria-pressed={!sector} className={`btn min-h-[40px] px-4 ${!sector ? 'bg-ink text-onink' : 'border border-white/20 text-ink-soft hover:border-white/40'}`} onClick={() => setSector('')}>Tous</button>
            {sectors.data.map((s) => <button key={s.id} aria-pressed={sector === s.id} className={`btn min-h-[40px] px-4 ${sector === s.id ? 'bg-ink text-onink' : 'border border-white/20 text-ink-soft hover:border-white/40'}`} onClick={() => setSector(s.id)}>{s.name}</button>)}
          </div>
        )}
      </div>
      <div className="mt-10">
        {brands.isLoading ? <SkeletonGrid count={3} /> : brands.error ? <ErrorState message={(brands.error as Error).message} onRetry={() => brands.refetch()} /> :
          list.length === 0 ? <EmptyState title={search || sector ? 'Aucune vitrine ne correspond' : 'Les premières vitrines arrivent bientôt'} /> :
            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">{list.map((b, i) => <BrandTile key={b.id} b={b} colors={b.storefronts} wide={i === 0 && !search && !sector} />)}</div>}
      </div>
    </div>
  );
}
