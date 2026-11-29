/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase, errorMessage, functionsUrl } from '../../lib/supabase';
import { Spinner } from '../../components/ui';
import { useToast } from '../../components/toast';
import { formatPrice } from '../../lib/format';

type Item = { external_id: string; name: string; price: number | null; image: string | null; url: string | null; in_stock: boolean | null; already: boolean };

async function call(body: Record<string, unknown>) {
  const { data } = await supabase.auth.getSession();
  const res = await fetch(`${functionsUrl}/import-feed`, { method: 'POST', headers: { Authorization: `Bearer ${data.session?.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `Échec (code ${res.status}). La fonction import-feed est-elle déployée ?`);
  return json;
}

export default function FeedImport() {
  const toast = useToast();
  const [programId, setProgramId] = useState('');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const programs = useQuery({ queryKey: ['programs-feed'], queryFn: async () => (await supabase.from('affiliate_programs').select('id, name, network, brand_id, feed_url').not('feed_url', 'is', null).order('name')).data ?? [] });

  return (
    <div>
      <h1 className="font-display text-4xl">Import depuis un flux produits</h1>
      <p className="mt-1 max-w-2xl text-sm text-ink-muted">Recherchez des produits dans le flux d'un programme accepté, puis importez ceux à présenter dans les classiques. Le prix, la photo et le lien affilié viennent du flux. Les produits importés arrivent en brouillon : relisez-les avant de les publier.</p>
      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <select className="input sm:max-w-xs" aria-label="Programme" value={programId} onChange={(e) => setProgramId(e.target.value)}>
          <option value="">Choisir un programme…</option>{(programs.data ?? []).map((p: any) => <option key={p.id} value={p.id}>{p.name} ({p.network})</option>)}
        </select>
        <input className="input sm:max-w-xs" placeholder="Mot-clé (ex. jean, sweat)" value={search} onChange={(e) => setSearch(e.target.value)} />
        <button className="btn-primary" disabled={!programId || busy} onClick={async () => {
          setBusy(true);
          try { const r = await call({ action: 'preview', program_id: programId, search }); setItems(r.items); setSelected(new Set()); if (!r.items.length) toast('error', 'Aucun produit trouvé dans ce flux pour ce mot-clé.'); }
          catch (e) { toast('error', errorMessage(e)); } finally { setBusy(false); }
        }}>Chercher dans le flux</button>
      </div>
      {(programs.data ?? []).length === 0 && !programs.isLoading && <p className="mt-4 text-sm text-amber-800">Aucun programme n'a de lien de flux. Ajoutez-le dans « Programmes d'affiliation ».</p>}
      {busy && <Spinner />}
      {items.length > 0 && (
        <>
          <div className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {items.map((it) => (
              <label key={it.external_id} className={`card flex items-center gap-3 p-3 ${it.already ? 'opacity-50' : ''}`}>
                <input type="checkbox" className="h-5 w-5" disabled={it.already} checked={selected.has(it.external_id)} onChange={(e) => { const n = new Set(selected); if (e.target.checked) n.add(it.external_id); else n.delete(it.external_id); setSelected(n); }} />
                {it.image ? <img src={it.image} alt="" className="h-14 w-14 rounded-lg object-cover" loading="lazy" /> : <span className="h-14 w-14 rounded-lg bg-pearl-200" />}
                <span className="flex-1 text-sm"><span className="font-medium">{it.name}</span><br /><span className="text-ink-muted">{formatPrice(it.price)}{it.already ? ' · déjà importé' : ''}</span></span>
              </label>
            ))}
          </div>
          <button className="btn-primary mt-6" disabled={selected.size === 0 || busy} onClick={async () => {
            setBusy(true);
            try { const r = await call({ action: 'import', program_id: programId, external_ids: [...selected] }); toast('success', `${r.imported} produit(s) importé(s) en brouillon, prix enregistré et vérifié depuis le flux`); setItems(items.map((i) => (selected.has(i.external_id) ? { ...i, already: true } : i))); setSelected(new Set()); }
            catch (e) { toast('error', errorMessage(e)); } finally { setBusy(false); }
          }}>Importer {selected.size} produit(s)</button>
        </>
      )}
    </div>
  );
}
