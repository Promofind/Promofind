/* eslint-disable @typescript-eslint/no-explicit-any */
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase, errorMessage } from '../../lib/supabase';
import { Spinner } from '../../components/ui';
import { useToast } from '../../components/toast';
import { storefrontStatusLabels } from '../../lib/format';

export default function HomeAdmin() {
  const toast = useToast();
  const q = useQuery({
    queryKey: ['home-admin'],
    queryFn: async () => (await supabase.from('brands').select('id, name, status, is_featured, featured_order, is_new, storefronts(status)').eq('kind', 'independent').neq('status', 'archived').order('featured_order', { ascending: true, nullsFirst: false }).order('name')).data ?? [],
  });
  const all = (q.data ?? []) as any[];
  const featured = all.filter((b) => b.is_featured);
  const others = all.filter((b) => !b.is_featured);

  async function update(id: string, patch: Record<string, unknown>) {
    const { error } = await supabase.from('brands').update(patch).eq('id', id);
    if (error) toast('error', errorMessage(error)); else void q.refetch();
  }
  async function move(i: number, dir: -1 | 1) {
    const n = [...featured]; const j = i + dir; if (j < 0 || j >= n.length) return;
    [n[i], n[j]] = [n[j], n[i]];
    const results = await Promise.all(n.map((b, k) => supabase.from('brands').update({ featured_order: k + 1 }).eq('id', b.id)));
    const err = results.find((r) => r.error);
    if (err?.error) toast('error', errorMessage(err.error)); else void q.refetch();
  }
  const visible = (b: any) => b.status === 'published' && b.storefronts?.status === 'published';

  return (
    <div>
      <h1 className="font-display text-4xl">Page d'accueil</h1>
      <p className="mt-1 max-w-2xl text-sm text-ink-muted">Choisissez les vitrines mises en avant et leur ordre. Les pépites se règlent dans la rubrique Pépites, les textes ci-dessous.</p>
      <div className="mt-4 flex flex-wrap gap-2"><Link to="/admin/accueil/textes" className="btn-outline">Modifier les textes de l'accueil</Link><Link to="/admin/pepites" className="btn-outline">Gérer les pépites</Link><a href="/" target="_blank" className="btn-ghost">Voir l'accueil</a></div>
      {q.isLoading ? <Spinner /> : (
        <>
          <h2 className="mt-10 font-display text-2xl">Vitrines sélectionnées ({featured.length})</h2>
          <p className="text-sm text-ink-muted">Les 6 premières s'affichent sur l'accueil, si leur vitrine est publiée.</p>
          <div className="mt-3 space-y-2">
            {featured.map((b, i) => (
              <div key={b.id} className="card flex flex-wrap items-center gap-3 p-3">
                <span className="w-6 text-center font-semibold">{i + 1}</span>
                <button className="btn-ghost h-9 min-h-0 px-2" aria-label="Monter" disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                <button className="btn-ghost h-9 min-h-0 px-2" aria-label="Descendre" disabled={i === featured.length - 1} onClick={() => move(i, 1)}>↓</button>
                <span className="flex-1 font-medium">{b.name}</span>
                {!visible(b) && <span className="text-xs text-amber-800">Non visible : {b.status !== 'published' ? 'marque non publiée' : storefrontStatusLabels[b.storefronts?.status ?? 'preparing']}</span>}
                <button className="btn-ghost px-3" onClick={() => update(b.id, { is_featured: false, featured_order: null })}>Retirer</button>
              </div>
            ))}
          </div>
          <h2 className="mt-10 font-display text-2xl">Autres marques</h2>
          <div className="mt-3 space-y-2">
            {others.map((b) => (
              <div key={b.id} className="card flex flex-wrap items-center gap-3 p-3">
                <span className="flex-1">{b.name}</span>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={b.is_new} onChange={(e) => update(b.id, { is_new: e.target.checked })} />Nouvelle vitrine</label>
                <button className="btn-outline px-3" onClick={() => update(b.id, { is_featured: true, featured_order: featured.length + 1 })}>Mettre en avant</button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
