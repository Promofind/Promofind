/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase, errorMessage } from '../../lib/supabase';
import { ConfirmDialog, EmptyState, Modal, Spinner } from '../../components/ui';
import { useToast } from '../../components/toast';
import { formatDateTime } from '../../lib/format';
import { Badge } from '../Crud';

type F = { id: string; product_id: string; position: number; highlight_label: string | null; editorial_note: string | null; starts_at: string | null; ends_at: string | null; is_active: boolean; show_on_home: boolean; products: { name: string; status: string; brands: { name: string } | null } | null };

function status(f: F) {
  const now = new Date();
  if (!f.is_active) return ['Inactive', 'neutral'] as const;
  if (f.starts_at && new Date(f.starts_at) > now) return ['Programmée', 'warn'] as const;
  if (f.ends_at && new Date(f.ends_at) <= now) return ['Terminée', 'neutral'] as const;
  if (f.products?.status !== 'published') return ['Produit non publié', 'bad'] as const;
  return ['En ligne', 'good'] as const;
}

export default function FeaturedAdmin() {
  const toast = useToast();
  const [edit, setEdit] = useState<F | null>(null);
  const [adding, setAdding] = useState(false);
  const [del, setDel] = useState<F | null>(null);
  const [search, setSearch] = useState('');
  const q = useQuery({ queryKey: ['featured-admin'], queryFn: async () => (await supabase.from('featured_products').select('*, products(name, status, brands(name))').order('position')).data as F[] ?? [] });
  const stats = useQuery({ queryKey: ['featured-stats'], queryFn: async () => (await supabase.from('stats_featured').select('*')).data ?? [] });
  const candidates = useQuery({ queryKey: ['featured-candidates', search], enabled: adding && search.length > 1, queryFn: async () => (await supabase.from('products').select('id, name, brands(name)').ilike('name', `%${search}%`).limit(20)).data ?? [] });
  const list = q.data ?? [];

  async function reorder(i: number, dir: -1 | 1) {
    const n = [...list]; const j = i + dir; if (j < 0 || j >= n.length) return;
    [n[i], n[j]] = [n[j], n[i]];
    const { error } = await supabase.from('featured_products').upsert(n.map((f, k) => ({ id: f.id, product_id: f.product_id, position: k + 1 })));
    if (error) toast('error', errorMessage(error)); else void q.refetch();
  }
  async function saveEdit(f: F) {
    const { error } = await supabase.from('featured_products').update({
      highlight_label: f.highlight_label || null, editorial_note: f.editorial_note || null, is_active: f.is_active, show_on_home: f.show_on_home,
      starts_at: f.starts_at ? new Date(f.starts_at).toISOString() : null, ends_at: f.ends_at ? new Date(f.ends_at).toISOString() : null,
    }).eq('id', f.id);
    if (error) { toast('error', errorMessage(error)); return; }
    toast('success', 'Pépite enregistrée'); setEdit(null); void q.refetch();
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl">Pépites</h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-muted">Sélection éditoriale, indépendante des promotions. Une pépite peut venir d'une vitrine ou du catalogue des classiques, et n'a pas besoin d'être en promotion.</p>
        </div>
        <button className="btn-primary" onClick={() => setAdding(true)}>Ajouter une pépite</button>
      </div>
      {q.isLoading ? <Spinner /> : list.length === 0 ? <EmptyState title="Aucune pépite sélectionnée" /> : (
        <div className="space-y-2">
          {list.map((f, i) => {
            const [label, tone] = status(f);
            const s = (stats.data ?? []).find((x: any) => x.featured_id === f.id) as any;
            return (
              <div key={f.id} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <div className="flex gap-1">
                  <button className="btn-ghost h-9 min-h-0 px-2" aria-label="Monter" disabled={i === 0} onClick={() => reorder(i, -1)}>↑</button>
                  <button className="btn-ghost h-9 min-h-0 px-2" aria-label="Descendre" disabled={i === list.length - 1} onClick={() => reorder(i, 1)}>↓</button>
                </div>
                <div className="flex-1">
                  <p className="font-medium">{f.products?.name} <span className="text-sm text-ink-muted">· {f.products?.brands?.name}</span></p>
                  <p className="text-sm text-ink-muted">{f.highlight_label ? `« ${f.highlight_label} » · ` : ''}{f.show_on_home ? 'Sur l’accueil' : 'Page Pépites seulement'}{f.starts_at || f.ends_at ? ` · ${formatDateTime(f.starts_at) || 'maintenant'} → ${formatDateTime(f.ends_at) || 'sans fin'}` : ''}</p>
                  {s && <p className="text-xs text-ink-muted">{s.views} affichages · {s.clicks} clics</p>}
                </div>
                <Badge tone={tone}>{label}</Badge>
                <div className="flex gap-2">
                  <button className="btn-outline px-3" onClick={() => setEdit({ ...f, starts_at: f.starts_at?.slice(0, 16) ?? null, ends_at: f.ends_at?.slice(0, 16) ?? null })}>Régler</button>
                  <button className="btn-ghost px-3 text-red-700" onClick={() => setDel(f)}>Retirer</button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {adding && (
        <Modal open title="Ajouter une pépite" onClose={() => setAdding(false)}>
          <input className="input" autoFocus placeholder="Rechercher un produit" value={search} onChange={(e) => setSearch(e.target.value)} />
          <div className="mt-3 space-y-1">
            {(candidates.data ?? []).map((p: any) => (
              <button key={p.id} className="flex w-full min-h-[44px] items-center justify-between rounded-xl px-3 text-left hover:bg-pearl-200" onClick={async () => {
                const { error } = await supabase.from('featured_products').insert({ product_id: p.id, position: list.length + 1, is_active: true });
                if (error) toast('error', errorMessage(error)); else { toast('success', 'Pépite ajoutée'); setAdding(false); setSearch(''); void q.refetch(); }
              }}>{p.name}<span className="text-sm text-ink-muted">{p.brands?.name}</span></button>
            ))}
          </div>
        </Modal>
      )}
      {edit && (
        <Modal open title="Régler la pépite" onClose={() => setEdit(null)}>
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void saveEdit(edit); }}>
            <div className="sm:col-span-2"><label className="label" htmlFor="hl">Étiquette (facultatif)</label><input id="hl" className="input" placeholder="Coup de cœur, Intemporel…" value={edit.highlight_label ?? ''} onChange={(e) => setEdit({ ...edit, highlight_label: e.target.value })} /></div>
            <div className="sm:col-span-2"><label className="label" htmlFor="en">Note éditoriale</label><textarea id="en" className="input py-3" rows={3} value={edit.editorial_note ?? ''} onChange={(e) => setEdit({ ...edit, editorial_note: e.target.value })} /></div>
            <div><label className="label" htmlFor="sa">Début de mise en avant</label><input id="sa" type="datetime-local" className="input" value={edit.starts_at ?? ''} onChange={(e) => setEdit({ ...edit, starts_at: e.target.value })} /></div>
            <div><label className="label" htmlFor="ea">Fin de mise en avant</label><input id="ea" type="datetime-local" className="input" value={edit.ends_at ?? ''} onChange={(e) => setEdit({ ...edit, ends_at: e.target.value })} /></div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={edit.is_active} onChange={(e) => setEdit({ ...edit, is_active: e.target.checked })} />Active</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={edit.show_on_home} onChange={(e) => setEdit({ ...edit, show_on_home: e.target.checked })} />Afficher sur l'accueil</label>
            <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className="btn-ghost" onClick={() => setEdit(null)}>Annuler</button><button className="btn-primary">Enregistrer</button></div>
          </form>
        </Modal>
      )}
      <ConfirmDialog open={!!del} title="Retirer cette pépite ?" message="Le produit reste dans le catalogue, il n'est simplement plus mis en avant. Ses statistiques de pépite seront perdues." danger confirmLabel="Retirer"
        onCancel={() => setDel(null)} onConfirm={async () => { const { error } = await supabase.from('featured_products').delete().eq('id', del!.id); setDel(null); if (error) toast('error', errorMessage(error)); else void q.refetch(); }} />
    </div>
  );
}
