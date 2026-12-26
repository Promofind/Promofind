// Galeries des fiches produits : import des photos officielles par marque (avec accord photo uniquement).
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { functionsUrl, supabase } from '../../lib/supabase';
import { Spinner } from '../../components/ui';
import { useToast } from '../../components/toast';

type Row = { id: string; name: string; photo_consent_at: string | null; products: number; photos: number };
type Report = { brand: string; dry_run: boolean; total: number; report: { product: string; found: number; added: number; note?: string }[] };

export default function GalleryImport() {
  const toast = useToast(); const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [last, setLast] = useState<Report | null>(null);
  const q = useQuery({
    queryKey: ['gallery-brands'],
    queryFn: async (): Promise<Row[]> => {
      const { data: brands } = await supabase.from('brands').select('id, name, photo_consent_at').eq('status', 'published').order('name');
      const { data: prods } = await supabase.from('products').select('id, brand_id').eq('status', 'published');
      const { data: imgs } = await supabase.from('product_images').select('product_id');
      const byProd = new Map<string, string>((prods ?? []).map((p: { id: string; brand_id: string }) => [p.id, p.brand_id]));
      return (brands ?? []).map((b: { id: string; name: string; photo_consent_at: string | null }) => ({
        ...b,
        products: (prods ?? []).filter((p: { brand_id: string }) => p.brand_id === b.id).length,
        photos: (imgs ?? []).filter((i: { product_id: string }) => byProd.get(i.product_id) === b.id).length,
      }));
    },
  });
  const run = async (b: Row, dry: boolean) => {
    setBusy(b.id + (dry ? 'd' : ''));
    try {
      const { data: s } = await supabase.auth.getSession();
      const r = await fetch(`${functionsUrl}/import-product-images`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.session?.access_token ?? ''}` }, body: JSON.stringify({ brand_id: b.id, dry_run: dry }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? 'Import impossible');
      setLast(d as Report);
      toast('success', dry ? `${d.total} photo(s) seraient ajoutées pour ${b.name}` : `${d.total} photo(s) ajoutées pour ${b.name}`);
      if (!dry) qc.invalidateQueries({ queryKey: ['gallery-brands'] });
    } catch (e) { toast('error', (e as Error).message); } finally { setBusy(null); }
  };
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-3xl font-extrabold">Galeries photo des fiches</h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-muted">Ajoute à la galerie de chaque fiche les autres photos officielles de la pièce, lues sur la boutique de la marque, dans leur ordre. La photo principale, les prix et les descriptions ne changent pas, et rien n’est supprimé. Réservé aux marques qui ont donné leur accord photo. « Vérifier » compte sans rien enregistrer.</p>
      </header>
      {q.isLoading ? <Spinner /> : (
        <div className="card divide-y divide-pearl-200">
          {(q.data ?? []).map((b) => (
            <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
              <div>
                <p className="font-medium">{b.name}</p>
                <p className="text-xs text-ink-muted">{b.products} pièce(s) publiée(s) · {b.photos} photo(s) en galerie · {b.photo_consent_at ? `accord photo du ${new Date(b.photo_consent_at).toLocaleDateString('fr-FR')}` : 'pas d’accord photo'}</p>
              </div>
              <div className="flex gap-2">
                <button type="button" className="btn-ghost" disabled={!b.photo_consent_at || !!busy} onClick={() => run(b, true)}>{busy === b.id + 'd' ? 'Vérification…' : 'Vérifier'}</button>
                <button type="button" className="btn-primary" disabled={!b.photo_consent_at || !!busy} onClick={() => run(b, false)}>{busy === b.id ? 'Import…' : 'Importer'}</button>
              </div>
            </div>
          ))}
        </div>
      )}
      {last && (
        <section className="card p-4 text-sm">
          <h2 className="font-semibold">{last.dry_run ? 'Vérification' : 'Import'} : {last.brand} ({last.total} photo(s))</h2>
          <ul className="mt-2 space-y-1 text-xs">
            {last.report.map((r) => <li key={r.product}>{r.product} : {r.found} photo(s) sur la boutique, {r.added} {last.dry_run ? 'à ajouter' : 'ajoutée(s)'}{r.note ? ` (${r.note})` : ''}</li>)}
          </ul>
        </section>
      )}
    </div>
  );
}
