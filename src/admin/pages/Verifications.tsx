/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase, errorMessage } from '../../lib/supabase';
import { EmptyState, Spinner } from '../../components/ui';
import { useToast } from '../../components/toast';
import { formatDateTime, formatPrice, verifLabels } from '../../lib/format';
import { Badge, type Row } from '../Crud';
import { ManualCheck, PriceHistory, runCheck } from './ProductsAdmin';

export default function Verifications() {
  const toast = useToast();
  const [tab, setTab] = useState<'queue' | 'log'>('queue');
  const [manual, setManual] = useState<Row | null>(null);
  const [history, setHistory] = useState<Row | null>(null);
  const [running, setRunning] = useState(false);
  const queue = useQuery({
    queryKey: ['verif-queue'],
    queryFn: async () => (await supabase.from('products').select('*, brands(name)').in('verification_status', ['to_verify', 'source_error', 'price_unavailable']).order('last_checked_at', { ascending: true, nullsFirst: true }).limit(200)).data ?? [],
  });
  const log = useQuery({
    queryKey: ['verif-log'], enabled: tab === 'log',
    queryFn: async () => (await supabase.from('price_checks').select('*, products(name)').order('checked_at', { ascending: false }).limit(200)).data ?? [],
  });

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl">Vérification des prix</h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-muted">Les vérifications automatiques tournent selon la fréquence de chaque produit. Les produits en contrôle manuel repassent « à vérifier » quand leur délai est dépassé. Après 3 échecs d'une source, la réduction est masquée.</p>
        </div>
        <button className="btn-primary" disabled={running} onClick={async () => {
          setRunning(true);
          try { const r = await runCheck(); toast('success', `${r.checked} produit(s) vérifié(s) : ${r.ok} réussi(s), ${r.failed} échec(s)${r.skipped ? `, ${r.skipped} ignoré(s)` : ''}`); void queue.refetch(); }
          catch (e) { toast('error', errorMessage(e)); } finally { setRunning(false); }
        }}>{running ? 'Vérification en cours…' : 'Lancer les vérifications dues'}</button>
      </div>
      <div className="mb-4 flex gap-2">
        <button className={`btn ${tab === 'queue' ? 'bg-ink text-pearl-50' : 'border border-pearl-300'}`} onClick={() => setTab('queue')}>À traiter ({queue.data?.length ?? 0})</button>
        <button className={`btn ${tab === 'log' ? 'bg-ink text-pearl-50' : 'border border-pearl-300'}`} onClick={() => setTab('log')}>Dernières vérifications</button>
      </div>
      {tab === 'queue' && (queue.isLoading ? <Spinner /> : queue.data!.length === 0 ? <EmptyState title="Tous les prix sont à jour" /> : (
        <div className="space-y-2">
          {queue.data!.map((p: any) => (
            <div key={p.id} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
              <div className="flex-1">
                <p className="font-medium">{p.name} <span className="text-sm text-ink-muted">· {p.brands?.name}</span></p>
                <p className="text-sm text-ink-muted">{formatPrice(p.current_price, p.currency)} · dernière vérification : {formatDateTime(p.last_checked_at) || 'jamais'} · source : {p.source_kind}</p>
                {p.last_error && <p className="text-sm text-red-700">{p.last_error}</p>}
              </div>
              <Badge tone={p.verification_status === 'to_verify' ? 'warn' : 'bad'}>{verifLabels[p.verification_status]}</Badge>
              <div className="flex gap-2">
                <button className="btn-outline px-3" onClick={() => setManual(p)}>Vérifier à la main</button>
                {p.source_kind !== 'manual' && <button className="btn-ghost px-3" onClick={async () => { try { const r = await runCheck(p.id); toast(r.ok ? 'success' : 'error', r.ok ? 'Prix vérifié' : 'Nouvel échec, voir l’historique'); void queue.refetch(); } catch (e) { toast('error', errorMessage(e)); } }}>Relancer la source</button>}
                <button className="btn-ghost px-3" onClick={() => setHistory(p)}>Historique</button>
              </div>
            </div>
          ))}
        </div>
      ))}
      {tab === 'log' && (log.isLoading ? <Spinner /> : (
        <div className="overflow-x-auto rounded-card border border-pearl-200 bg-pearl-50">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-ink-muted"><th className="px-4 py-2 font-medium">Date</th><th className="px-4 py-2 font-medium">Produit</th><th className="px-4 py-2 font-medium">Résultat</th><th className="px-4 py-2 font-medium">Prix</th><th className="px-4 py-2 font-medium">Origine</th></tr></thead>
            <tbody>{log.data!.map((c: any) => (
              <tr key={c.id} className="border-t border-pearl-200"><td className="px-4 py-2">{formatDateTime(c.checked_at)}</td><td className="px-4 py-2">{c.products?.name}</td>
                <td className="px-4 py-2">{c.ok ? <Badge tone="good">{verifLabels[c.status_after] ?? 'OK'}</Badge> : <Badge tone="bad">{c.error ?? 'Échec'}</Badge>}</td>
                <td className="px-4 py-2">{c.price ? formatPrice(c.price) : ''}</td><td className="px-4 py-2">{c.triggered_by === 'manual' ? 'Manuelle' : 'Automatique'} · {c.source}</td></tr>
            ))}</tbody>
          </table>
        </div>
      ))}
      {manual && <ManualCheck product={manual} onClose={() => setManual(null)} onDone={() => { setManual(null); void queue.refetch(); }} />}
      {history && <PriceHistory product={history} onClose={() => setHistory(null)} />}
    </div>
  );
}
