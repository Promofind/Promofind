import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { fetchSectors } from '../lib/queries';
import { EmptyState, ErrorState, PageHeader, ProductCard, SkeletonGrid, useDocumentMeta } from '../components/ui';
import Sponsored from '../components/Sponsored';
import type { PublicProduct } from '../lib/types';

const PAGE = 24;
const sorts: Record<string, { label: string; col: string; asc: boolean }> = {
  pertinence: { label: 'Pertinence', col: 'last_checked_at', asc: false },
  nouveautes: { label: 'Nouveautés', col: 'created_at', asc: false },
  reduction: { label: 'Plus forte réduction', col: 'discount_percent', asc: false },
  'prix-croissant': { label: 'Prix croissant', col: 'current_price', asc: true },
  'prix-decroissant': { label: 'Prix décroissant', col: 'current_price', asc: false },
};

async function load(params: URLSearchParams) {
  const page = Math.max(1, Number(params.get('page') ?? 1));
  const sort = sorts[params.get('tri') ?? 'pertinence'] ?? sorts.pertinence;
  let q = supabase.from('public_products').select('*', { count: 'exact' }).eq('brand_kind', 'retailer');
  const text = params.get('q');
  if (text) q = q.or(`name.ilike.%${text.replace(/[%,()]/g, ' ')}%,brand_name.ilike.%${text.replace(/[%,()]/g, ' ')}%`);
  const brand = params.get('enseigne'); if (brand) q = q.eq('brand_slug', brand);
  const sector = params.get('secteur'); if (sector) q = q.eq('sector_id', sector);
  const min = params.get('min'); if (min) q = q.gte('current_price', Number(min));
  const max = params.get('max'); if (max) q = q.lte('current_price', Number(max));
  if (params.get('promo') === '1') q = q.not('discount_percent', 'is', null);
  if ((params.get('tri') ?? 'pertinence') === 'pertinence') {
    // Pertinence : prix vérifiés d'abord, puis réductions justifiées, puis vérifications récentes
    q = q.order('verification_status', { ascending: true }).order('discount_percent', { ascending: false, nullsFirst: false });
  }
  q = q.order(sort.col, { ascending: sort.asc, nullsFirst: false }).range((page - 1) * PAGE, page * PAGE - 1);
  const { data, error, count } = await q;
  if (error) throw error;
  return { items: (data ?? []) as PublicProduct[], count: count ?? 0, page };
}

export default function Classics() {
  useDocumentMeta('Les classiques des grandes enseignes', 'Retrouvez les produits classiques des grandes marques, avec leurs prix vérifiés et datés.');
  const [params, setParams] = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const q = useQuery({ queryKey: ['classics', params.toString()], queryFn: () => load(params) });
  const sectors = useQuery({ queryKey: ['sectors'], queryFn: fetchSectors });
  const retailers = useQuery({
    queryKey: ['retailers'],
    queryFn: async () => (await supabase.from('brands').select('slug, name').eq('kind', 'retailer').eq('status', 'published').order('name')).data ?? [],
  });
  const set = (k: string, v: string) => { const n = new URLSearchParams(params); if (v) n.set(k, v); else n.delete(k); if (k !== 'page') n.delete('page'); setParams(n); };
  const activeFilters = useMemo(() => ['enseigne', 'secteur', 'min', 'max', 'promo'].filter((k) => params.get(k)).length, [params]);
  const pages = Math.ceil((q.data?.count ?? 0) / PAGE);

  const filters = (
    <div className="flex flex-col gap-4">
      <div><label className="label" htmlFor="f-enseigne">Enseigne</label>
        <select id="f-enseigne" className="input" value={params.get('enseigne') ?? ''} onChange={(e) => set('enseigne', e.target.value)}>
          <option value="">Toutes</option>{retailers.data?.map((r) => <option key={r.slug} value={r.slug}>{r.name}</option>)}
        </select></div>
      {sectors.data && sectors.data.length > 0 && <div><label className="label" htmlFor="f-secteur">Secteur</label>
        <select id="f-secteur" className="input" value={params.get('secteur') ?? ''} onChange={(e) => set('secteur', e.target.value)}>
          <option value="">Tous</option>{sectors.data.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select></div>}
      <div className="grid grid-cols-2 gap-2">
        <div><label className="label" htmlFor="f-min">Prix min (€)</label><input id="f-min" type="number" min="0" inputMode="decimal" className="input" value={params.get('min') ?? ''} onChange={(e) => set('min', e.target.value)} /></div>
        <div><label className="label" htmlFor="f-max">Prix max (€)</label><input id="f-max" type="number" min="0" inputMode="decimal" className="input" value={params.get('max') ?? ''} onChange={(e) => set('max', e.target.value)} /></div>
      </div>
      <label className="flex min-h-[44px] items-center gap-3 text-sm"><input type="checkbox" className="h-5 w-5" checked={params.get('promo') === '1'} onChange={(e) => set('promo', e.target.checked ? '1' : '')} />Réductions vérifiées uniquement</label>
      {activeFilters > 0 && <button className="btn-ghost" onClick={() => { const n = new URLSearchParams(); if (params.get('q')) n.set('q', params.get('q')!); if (params.get('tri')) n.set('tri', params.get('tri')!); setParams(n); }}>Réinitialiser les filtres</button>}
    </div>
  );

  return (
    <div className="container-pf py-12 sm:py-16">
      <PageHeader title="Les classiques" count={q.data ? `${q.data.count} produits` : undefined}>Les incontournables des grandes enseignes, avec leur prix relevé et daté.</PageHeader>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-1 basis-full sm:basis-auto sm:max-w-sm">
          <span className="sr-only">Rechercher un classique</span>
          <svg className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6b6b6b]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input id="c-search" className="h-11 w-full rounded-full border-0 bg-white pl-11 pr-4 text-sm text-[#161616] placeholder:text-[#8a8a8a] focus:outline-none focus:ring-2 focus:ring-white/60" placeholder="Un produit, une enseigne…" defaultValue={params.get('q') ?? ''}
            onKeyDown={(e) => { if (e.key === 'Enter') set('q', (e.target as HTMLInputElement).value.trim()); }} onBlur={(e) => set('q', e.target.value.trim())} />
        </label>
        <label className="sr-only" htmlFor="c-sort">Trier</label>
        <select id="c-sort" className="h-9 rounded-full border border-white/20 bg-transparent pl-3 pr-8 text-xs font-medium text-ink focus:outline-none [&>option]:text-[#161616]" value={params.get('tri') ?? 'pertinence'} onChange={(e) => set('tri', e.target.value)}>
          {Object.entries(sorts).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
        </select>
        <button className="h-9 rounded-full border border-white/20 px-4 text-xs font-semibold text-ink transition hover:bg-white hover:text-[#161616] md:hidden" onClick={() => setFiltersOpen(true)}>Filtrer{activeFilters ? ` · ${activeFilters}` : ''}</button>
      </div>

      <div className="mt-8 grid gap-8 md:grid-cols-[240px_1fr]">
        <aside className="hidden md:block" aria-label="Filtres">{filters}</aside>
        <div>
          {q.isLoading ? <SkeletonGrid count={8} /> : q.error ? <ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /> :
            q.data!.items.length === 0 ? <EmptyState title={params.toString() ? 'Aucun résultat pour ces critères' : 'Le catalogue des classiques arrive bientôt'} /> : (
              <>
                                <div className="grid grid-cols-2 gap-x-3 gap-y-9 md:gap-x-5 md:gap-y-12 lg:grid-cols-3">{q.data!.items.map((p) => <ProductCard key={p.id} p={p} />)}</div>
                <div className="mt-8"><Sponsored placement="classics_inline" /></div>
                {pages > 1 && (
                  <nav className="mt-10 flex items-center justify-center gap-2" aria-label="Pagination">
                    <button className="btn-outline" disabled={q.data!.page <= 1} onClick={() => set('page', String(q.data!.page - 1))}>Précédent</button>
                    <span className="px-3 text-sm">Page {q.data!.page} sur {pages}</span>
                    <button className="btn-outline" disabled={q.data!.page >= pages} onClick={() => set('page', String(q.data!.page + 1))}>Suivant</button>
                  </nav>
                )}
              </>
            )}
        </div>
      </div>

      {filtersOpen && (
        <div className="fixed inset-0 z-50 flex items-end bg-ink/40 md:hidden" role="dialog" aria-modal="true" aria-label="Filtres" onClick={() => setFiltersOpen(false)}>
          <div className="max-h-[85vh] w-full overflow-y-auto rounded-t-card bg-pearl-50 p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between"><p className="font-display text-2xl">Filtres</p><button className="btn-ghost" onClick={() => setFiltersOpen(false)} aria-label="Fermer">✕</button></div>
            {filters}
            <button className="btn-primary mt-6 w-full" onClick={() => setFiltersOpen(false)}>Voir les résultats</button>
          </div>
        </div>
      )}
    </div>
  );
}
