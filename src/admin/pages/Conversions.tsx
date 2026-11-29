/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase, errorMessage, functionsUrl } from '../../lib/supabase';
import { EmptyState, Modal, Spinner } from '../../components/ui';
import { useToast } from '../../components/toast';
import { formatDateTime, formatPrice } from '../../lib/format';
import { Badge } from '../Crud';

const statusLabels: Record<string, string> = { pending: 'En attente', approved: 'Validée', declined: 'Refusée', paid: 'Payée' };

/** Lecture CSV simple (séparateur , ou ;, guillemets gérés) */
export function parseCsv(text: string): Record<string, string>[] {
  const sep = (text.split('\n')[0].match(/;/g)?.length ?? 0) > (text.split('\n')[0].match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = []; let cur: string[] = []; let field = ''; let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) { if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; } else if (ch === '"') quoted = false; else field += ch; }
    else if (ch === '"') quoted = true;
    else if (ch === sep) { cur.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; cur.push(field); rows.push(cur); cur = []; field = ''; }
    else field += ch;
  }
  if (field || cur.length) { cur.push(field); rows.push(cur); }
  const [head, ...body] = rows.filter((r) => r.some((c) => c.trim()));
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim().toLowerCase(), (r[i] ?? '').trim()])));
}

export default function Conversions() {
  const toast = useToast();
  const [importing, setImporting] = useState(false);
  const [programId, setProgramId] = useState('');
  const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ['conversions'], queryFn: async () => (await supabase.from('conversions').select('*, products(name), affiliate_programs(name)').order('transaction_at', { ascending: false }).limit(300)).data ?? [] });
  const programs = useQuery({ queryKey: ['programs-list'], queryFn: async () => (await supabase.from('affiliate_programs').select('id, name, network').order('name')).data ?? [] });

  async function importCsv(file: File) {
    if (!programId) { toast('error', 'Choisissez d’abord le programme concerné.'); return; }
    setBusy(true);
    try {
      const rows = parseCsv(await file.text());
      const mapped = rows.map((r) => {
        const status = (r.status ?? r.statut ?? 'pending').toLowerCase();
        return {
          program_id: programId,
          network_transaction_id: r.transaction_id ?? r.id ?? r['transaction id'],
          tracking_id: /^[0-9a-f-]{36}$/i.test(r.tracking_id ?? r.clickref ?? r.subid ?? '') ? (r.tracking_id ?? r.clickref ?? r.subid) : null,
          commission_amount: Number(String(r.commission ?? r.commission_amount ?? '0').replace(',', '.')),
          sale_amount: r.sale_amount || r.montant ? Number(String(r.sale_amount ?? r.montant).replace(',', '.')) : null,
          currency: (r.currency ?? r.devise ?? 'EUR').toUpperCase(),
          status: ['pending', 'approved', 'declined', 'paid'].includes(status) ? status : status.startsWith('valid') || status === 'approuvée' ? 'approved' : status.startsWith('refus') ? 'declined' : 'pending',
          transaction_at: r.date ? new Date(r.date).toISOString() : null,
          raw: r,
        };
      }).filter((r) => r.network_transaction_id);
      if (mapped.length === 0) throw new Error('Aucune ligne exploitable. Colonnes attendues : transaction_id, commission, status, date (et tracking_id si disponible).');
      const { error } = await supabase.from('conversions').upsert(mapped, { onConflict: 'program_id,network_transaction_id' });
      if (error) throw error;
      toast('success', `${mapped.length} conversion(s) importée(s) ou mises à jour`); setImporting(false); void q.refetch();
    } catch (e) { toast('error', errorMessage(e)); } finally { setBusy(false); }
  }

  async function importApi() {
    setBusy(true);
    try {
      const { data } = await supabase.auth.getSession();
      const res = await fetch(`${functionsUrl}/import-conversions`, { method: 'POST', headers: { Authorization: `Bearer ${data.session?.access_token}`, 'Content-Type': 'application/json' }, body: '{}' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? `Import impossible (code ${res.status})`);
      toast('success', `${body.imported ?? 0} conversion(s) importée(s) depuis les API des réseaux`); void q.refetch();
    } catch (e) { toast('error', errorMessage(e)); } finally { setBusy(false); }
  }

  async function setStatus(id: string, status: string) {
    const patch: Record<string, unknown> = { status };
    if (status === 'approved') patch.validated_at = new Date().toISOString();
    if (status === 'paid') patch.paid_at = new Date().toISOString();
    const { error } = await supabase.from('conversions').update(patch).eq('id', id);
    if (error) toast('error', errorMessage(error)); else void q.refetch();
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl">Conversions</h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-muted">Ventes déclarées par les réseaux d'affiliation. Une commission en attente ou validée n'est pas un revenu : elle le devient quand vous enregistrez le paiement reçu dans « Revenus encaissés ».</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-outline" disabled={busy} onClick={importApi}>Importer depuis les API (Awin)</button>
          <button className="btn-primary" onClick={() => setImporting(true)}>Importer un fichier CSV</button>
        </div>
      </div>
      {q.isLoading ? <Spinner /> : q.data!.length === 0 ? <EmptyState title="Aucune conversion importée">Les ventes apparaîtront ici après un import depuis un réseau.</EmptyState> : (
        <div className="overflow-x-auto rounded-card border border-pearl-200 bg-pearl-50">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-ink-muted">{['Date', 'Programme', 'Produit', 'Vente', 'Commission', 'Statut', ''].map((h) => <th key={h} className="px-4 py-2 font-medium">{h}</th>)}</tr></thead>
            <tbody>{q.data!.map((c: any) => (
              <tr key={c.id} className="border-t border-pearl-200">
                <td className="px-4 py-2">{formatDateTime(c.transaction_at)}</td><td className="px-4 py-2">{c.affiliate_programs?.name}</td>
                <td className="px-4 py-2">{c.products?.name ?? <span className="text-ink-muted">non rattaché</span>}</td>
                <td className="px-4 py-2">{formatPrice(c.sale_amount, c.currency)}</td><td className="px-4 py-2">{formatPrice(c.commission_amount, c.currency)}</td>
                <td className="px-4 py-2"><Badge tone={c.status === 'paid' || c.status === 'approved' ? 'good' : c.status === 'declined' ? 'bad' : 'warn'}>{statusLabels[c.status]}</Badge></td>
                <td className="px-4 py-2"><select className="input min-h-[36px] py-1" aria-label="Changer le statut" value={c.status} onChange={(e) => setStatus(c.id, e.target.value)}>{Object.entries(statusLabels).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {importing && (
        <Modal open title="Importer un export CSV" onClose={() => setImporting(false)}>
          <p className="text-sm text-ink-muted">Exportez les transactions depuis l'interface du réseau. Colonnes reconnues : transaction_id, tracking_id (ou clickref, subid), commission, sale_amount, currency, status, date. Une ligne déjà importée est mise à jour, jamais dupliquée.</p>
          <label className="label mt-4" htmlFor="prog">Programme</label>
          <select id="prog" className="input" value={programId} onChange={(e) => setProgramId(e.target.value)}><option value="">Choisir…</option>{(programs.data ?? []).map((p: any) => <option key={p.id} value={p.id}>{p.name} ({p.network})</option>)}</select>
          <input type="file" accept=".csv,text/csv" className="mt-4 block text-sm" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void importCsv(f); }} />
          {busy && <Spinner label="Import en cours" />}
        </Modal>
      )}
    </div>
  );
}
