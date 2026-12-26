/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import CrudPage, { type Row } from '../Crud';
import { productsConfig } from '../configs';
import { supabase, errorMessage, functionsUrl } from '../../lib/supabase';
import { Modal, Spinner } from '../../components/ui';
import { useToast } from '../../components/toast';
import { formatDateTime, formatPrice, verifLabels } from '../../lib/format';
import { ProductPhotos } from '../ProductPhotos';

export async function runCheck(productId?: string): Promise<{ checked: number; ok: number; failed: number; skipped?: number; message?: string }> {
  const { data } = await supabase.auth.getSession();
  const res = await fetch(`${functionsUrl}/check-prices`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token}` },
    body: JSON.stringify(productId ? { product_id: productId } : {}),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `La vérification a échoué (code ${res.status}). La fonction check-prices est-elle déployée ?`);
  return body;
}

export function ManualCheck({ product, onClose, onDone }: { product: Row; onClose: () => void; onDone: () => void }) {
  const [price, setPrice] = useState(product.current_price ?? '');
  const [availability, setAvailability] = useState(product.availability ?? 'unknown');
  const [proof, setProof] = useState(product.product_url ?? '');
  const [unavailable, setUnavailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const toast = useToast();
  return (
    <Modal open title={`Vérification manuelle : ${product.name}`} onClose={onClose}>
      <form className="space-y-4" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setErr('');
        const { data, error } = await supabase.rpc('record_price_check', {
          _product: product.id, _price: unavailable ? null : Number(String(price).replace(',', '.')), _availability: availability,
          _source: 'manual', _triggered_by: 'manual', _proof_url: proof || null,
        });
        setBusy(false);
        if (error) { setErr(errorMessage(error)); return; }
        toast('success', `Vérification enregistrée : ${verifLabels[data as string] ?? data}`); onDone();
      }}>
        <p className="text-sm text-ink-muted">Ouvrez la page du produit chez le vendeur, relevez le prix affiché, puis indiquez le lien ou une capture comme preuve. La date et votre nom sont enregistrés.</p>
        <a href={product.product_url} target="_blank" rel="noopener" className="btn-outline">Ouvrir la page du vendeur</a>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={unavailable} onChange={(e) => setUnavailable(e.target.checked)} />Le prix n'est pas affiché ou le produit n'existe plus</label>
        {!unavailable && <div><label className="label" htmlFor="mc-price">Prix constaté ({product.currency})</label><input id="mc-price" className="input" inputMode="decimal" required value={price} onChange={(e) => setPrice(e.target.value)} /></div>}
        <div><label className="label" htmlFor="mc-av">Disponibilité</label>
          <select id="mc-av" className="input" value={availability} onChange={(e) => setAvailability(e.target.value)}><option value="in_stock">En stock</option><option value="out_of_stock">Épuisé</option><option value="unknown">Non vérifiable</option></select></div>
        <div><label className="label" htmlFor="mc-proof">Preuve (lien de la page ou de la capture) *</label><input id="mc-proof" className="input" required value={proof} onChange={(e) => setProof(e.target.value)} /></div>
        {err && <p className="text-sm text-red-700">{err}</p>}
        <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={onClose}>Annuler</button><button className="btn-primary" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer la vérification'}</button></div>
      </form>
    </Modal>
  );
}

export function PriceHistory({ product, onClose }: { product: Row; onClose: () => void }) {
  const q = useQuery({
    queryKey: ['history', product.id],
    queryFn: async () => {
      const [h, c] = await Promise.all([
        supabase.from('price_history').select('*').eq('product_id', product.id).order('observed_at', { ascending: false }).limit(100),
        supabase.from('price_checks').select('*').eq('product_id', product.id).order('checked_at', { ascending: false }).limit(50),
      ]);
      return { history: h.data ?? [], checks: c.data ?? [] };
    },
  });
  return (
    <Modal open title={`Historique : ${product.name}`} onClose={onClose}>
      {q.isLoading ? <Spinner /> : (
        <div className="space-y-6 text-sm">
          <div>
            <p className="font-semibold">Prix de référence actuel : {product.reference_price ? `${formatPrice(product.reference_price, product.currency)} (${product.reference_source === 'official' ? 'source officielle' : 'historique 30 jours'})` : 'aucun (pas de réduction affichée)'}</p>
          </div>
          <div><p className="eyebrow mb-2">Prix observés</p>
            {q.data!.history.length === 0 ? <p className="text-ink-muted">Aucun prix enregistré.</p> :
              <table className="w-full"><tbody>{q.data!.history.map((h: any) => <tr key={h.id} className="border-t border-pearl-200"><td className="py-1.5">{formatDateTime(h.observed_at)}</td><td>{formatPrice(h.price, product.currency)}</td><td className="text-ink-muted">{h.source}</td></tr>)}</tbody></table>}
          </div>
          <div><p className="eyebrow mb-2">Vérifications</p>
            {q.data!.checks.length === 0 ? <p className="text-ink-muted">Aucune vérification.</p> :
              <table className="w-full"><tbody>{q.data!.checks.map((c: any) => (
                <tr key={c.id} className="border-t border-pearl-200 align-top">
                  <td className="py-1.5">{formatDateTime(c.checked_at)}</td><td>{c.ok ? 'Réussie' : 'Échec'}</td><td>{c.triggered_by === 'manual' ? 'Manuelle' : 'Automatique'}</td>
                  <td className="text-ink-muted">{c.error ?? (c.proof_url ? <a className="underline" href={c.proof_url} target="_blank" rel="noopener">preuve</a> : '')}</td>
                </tr>))}</tbody></table>}
          </div>
        </div>
      )}
    </Modal>
  );
}

export default function ProductsAdmin() {
  const [manual, setManual] = useState<{ row: Row; reload: () => void } | null>(null);
  const [history, setHistory] = useState<Row | null>(null);
  const [photos, setPhotos] = useState<Row | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const toast = useToast();
  return (
    <>
      <CrudPage config={{
        ...productsConfig,
        rowActions: (row, reload) => (
          <>
            {row.source_kind === 'manual' ? (
              <button className="btn-outline px-3" onClick={() => setManual({ row, reload })}>Vérifier</button>
            ) : (
              <button className="btn-outline px-3" disabled={busyId === row.id} onClick={async () => {
                setBusyId(row.id);
                try { const r = await runCheck(row.id); toast(r.ok ? 'success' : 'error', r.ok ? 'Prix vérifié auprès de la source' : (r.message ?? 'Échec de la vérification, voir l’historique')); reload(); }
                catch (e) { toast('error', errorMessage(e)); } finally { setBusyId(null); }
              }}>{busyId === row.id ? 'Vérification…' : 'Vérifier maintenant'}</button>
            )}
            <button className="btn-ghost px-3" onClick={() => setPhotos(row)}>Photos</button>
            <button className="btn-ghost px-3" onClick={() => setHistory(row)}>Historique</button>
            <button className="btn-ghost px-3" onClick={async () => {
              const { error } = await supabase.from('featured_products').insert({ product_id: row.id, position: 999, is_active: false });
              toast(error ? 'error' : 'success', error ? errorMessage(error) : 'Ajouté aux pépites (inactif) : réglez-le dans « Pépites »');
            }}>+ Pépite</button>
          </>
        ),
      }} />
      {manual && <ManualCheck product={manual.row} onClose={() => setManual(null)} onDone={() => { manual.reload(); setManual(null); }} />}
      {history && <PriceHistory product={history} onClose={() => setHistory(null)} />}
      {photos && <ProductPhotos product={photos} onClose={() => setPhotos(null)} />}
    </>
  );
}
