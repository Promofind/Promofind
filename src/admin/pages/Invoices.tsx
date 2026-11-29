/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase, errorMessage } from '../../lib/supabase';
import { ConfirmDialog, EmptyState, Modal, Spinner } from '../../components/ui';
import { useToast } from '../../components/toast';
import { formatDate, formatPrice } from '../../lib/format';
import { Badge } from '../Crud';

type Line = { label: string; quantity: number; unit_price: number };
const statusLabels: Record<string, string> = { draft: 'Brouillon', sent: 'Émise', paid: 'Payée', cancelled: 'Annulée' };
const sourceLabels: Record<string, string> = { partnership: 'Partenariat', advertising: 'Publicité', affiliate: 'Affiliation', other: 'Autre' };
const today = () => new Date().toISOString().slice(0, 10);
const in30 = () => new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

function InvoiceSheet({ inv, s }: { inv: any; s: any }) {
  const lines: Line[] = inv.lines ?? [];
  return (
    <div className="print-sheet mx-auto max-w-[800px] bg-white p-8 text-sm leading-relaxed shadow-soft sm:p-12">
      <div className="flex flex-wrap justify-between gap-6">
        <div>
          <p className="text-xl font-extrabold">{s?.trade_name || 'PromoFind'}</p>
          <p className="whitespace-pre-line">{s?.legal_name}{s?.legal_form ? ` · ${s.legal_form}` : ''}{'\n'}{s?.address}</p>
          <p>{s?.email}{s?.phone ? ` · ${s.phone}` : ''}</p>
          <p>SIRET : {s?.siret || '[à renseigner dans Paramètres]'}{s?.vat_number ? ` · TVA : ${s.vat_number}` : ''}</p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-extrabold">FACTURE</p>
          <p>N° {inv.number ?? '(brouillon, numéro attribué à l’émission)'}</p>
          <p>Date : {formatDate(inv.issue_date)}</p>
          {inv.due_date && <p>Échéance : {formatDate(inv.due_date)}</p>}
        </div>
      </div>
      <div className="mt-8 rounded-xl bg-[#F4F4F4] p-4">
        <p className="text-xs uppercase tracking-wider text-[#555]">Facturé à</p>
        <p className="font-semibold">{inv.client_name}</p>
        {inv.client_address && <p className="whitespace-pre-line">{inv.client_address}</p>}
        {(inv.client_siret || inv.client_vat) && <p>{inv.client_siret ? `SIRET : ${inv.client_siret}` : ''}{inv.client_vat ? ` · TVA : ${inv.client_vat}` : ''}</p>}
      </div>
      <table className="mt-8 w-full">
        <thead><tr className="border-b-2 border-black text-left"><th className="py-2">Désignation</th><th className="py-2 text-right">Qté</th><th className="py-2 text-right">Prix unitaire HT</th><th className="py-2 text-right">Total HT</th></tr></thead>
        <tbody>{lines.map((l, i) => (
          <tr key={i} className="border-b border-[#DDD]"><td className="py-2 pr-4">{l.label}</td><td className="py-2 text-right">{l.quantity}</td><td className="py-2 text-right">{formatPrice(l.unit_price, inv.currency)}</td><td className="py-2 text-right">{formatPrice(Math.round(l.quantity * l.unit_price * 100) / 100, inv.currency)}</td></tr>
        ))}</tbody>
      </table>
      <div className="ml-auto mt-6 w-64 space-y-1">
        <div className="flex justify-between"><span>Total HT</span><span>{formatPrice(inv.total_ht, inv.currency)}</span></div>
        <div className="flex justify-between"><span>TVA ({Number(inv.vat_rate)} %)</span><span>{formatPrice(inv.total_vat, inv.currency)}</span></div>
        <div className="flex justify-between border-t-2 border-black pt-1 text-base font-bold"><span>Total TTC</span><span>{formatPrice(inv.total_ttc, inv.currency)}</span></div>
      </div>
      {Number(inv.vat_rate) === 0 && s?.vat_mention && <p className="mt-4 text-xs">{s.vat_mention}</p>}
      {inv.notes && <p className="mt-6 whitespace-pre-line">{inv.notes}</p>}
      <div className="mt-8 space-y-1 border-t border-[#DDD] pt-4 text-xs text-[#444]">
        {s?.payment_terms && <p>{s.payment_terms}</p>}
        {s?.iban && <p>Règlement par virement : IBAN {s.iban}{s.bic ? ` · BIC ${s.bic}` : ''}</p>}
        {s?.late_penalty_mention && <p>{s.late_penalty_mention}</p>}
      </div>
    </div>
  );
}

function Editor({ inv, onClose, onSaved }: { inv: any | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [v, setV] = useState<any>(() => inv ?? { client_name: '', issue_date: today(), due_date: in30(), vat_rate: 0, revenue_source: 'partnership', currency: 'EUR', lines: [{ label: '', quantity: 1, unit_price: 0 }] });
  const [busy, setBusy] = useState(false);
  const partners = useQuery({ queryKey: ['inv-partners'], queryFn: async () => (await supabase.from('partnerships').select('id, company_name, contact_email').order('company_name')).data ?? [] });
  const lines: Line[] = v.lines ?? [];
  const setLine = (i: number, patch: Partial<Line>) => setV({ ...v, lines: lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) });
  const ht = lines.reduce((s, l) => s + Math.round((Number(l.quantity) || 0) * (Number(l.unit_price) || 0) * 100) / 100, 0);
  async function save(status?: 'sent') {
    if (!v.client_name?.trim()) { toast('error', 'Indiquez le client.'); return; }
    if (lines.length === 0 || lines.some((l) => !l.label.trim())) { toast('error', 'Chaque ligne doit avoir une désignation.'); return; }
    setBusy(true);
    const payload = { client_name: v.client_name, client_address: v.client_address || null, client_email: v.client_email || null, client_siret: v.client_siret || null, client_vat: v.client_vat || null,
      issue_date: v.issue_date, due_date: v.due_date || null, vat_rate: Number(v.vat_rate) || 0, revenue_source: v.revenue_source, partnership_id: v.partnership_id || null,
      currency: v.currency, notes: v.notes || null, lines: lines.map((l) => ({ label: l.label.trim(), quantity: Number(l.quantity) || 0, unit_price: Number(String(l.unit_price).replace(',', '.')) || 0 })),
      ...(status ? { status } : {}) };
    const res = inv?.id ? await supabase.from('invoices').update(payload).eq('id', inv.id) : await supabase.from('invoices').insert(payload);
    setBusy(false);
    if (res.error) { toast('error', errorMessage(res.error)); return; }
    toast('success', status === 'sent' ? 'Facture émise et numérotée' : 'Brouillon enregistré'); onSaved();
  }
  return (
    <Modal open title={inv?.id ? 'Modifier le brouillon' : 'Nouvelle facture'} onClose={onClose}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2"><label className="label" htmlFor="pp">Partenariat (préremplit le client)</label>
          <select id="pp" className="input" value={v.partnership_id ?? ''} onChange={(e) => { const p: any = (partners.data ?? []).find((x: any) => x.id === e.target.value); setV({ ...v, partnership_id: e.target.value, client_name: p?.company_name ?? v.client_name, client_email: p?.contact_email ?? v.client_email }); }}>
            <option value="">Aucun</option>{(partners.data ?? []).map((p: any) => <option key={p.id} value={p.id}>{p.company_name}</option>)}
          </select></div>
        <div><label className="label" htmlFor="cn">Client *</label><input id="cn" className="input" value={v.client_name} onChange={(e) => setV({ ...v, client_name: e.target.value })} /></div>
        <div><label className="label" htmlFor="ce">E-mail du client</label><input id="ce" className="input" value={v.client_email ?? ''} onChange={(e) => setV({ ...v, client_email: e.target.value })} /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="ca">Adresse du client</label><textarea id="ca" className="input py-2" rows={2} value={v.client_address ?? ''} onChange={(e) => setV({ ...v, client_address: e.target.value })} /></div>
        <div><label className="label" htmlFor="cs">SIRET du client</label><input id="cs" className="input" value={v.client_siret ?? ''} onChange={(e) => setV({ ...v, client_siret: e.target.value })} /></div>
        <div><label className="label" htmlFor="rs">Type de revenu</label><select id="rs" className="input" value={v.revenue_source} onChange={(e) => setV({ ...v, revenue_source: e.target.value })}>{Object.entries(sourceLabels).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
        <div><label className="label" htmlFor="id">Date de facture</label><input id="id" type="date" className="input" value={v.issue_date} onChange={(e) => setV({ ...v, issue_date: e.target.value })} /></div>
        <div><label className="label" htmlFor="dd">Échéance</label><input id="dd" type="date" className="input" value={v.due_date ?? ''} onChange={(e) => setV({ ...v, due_date: e.target.value })} /></div>
        <div><label className="label" htmlFor="vr">TVA (%)</label><input id="vr" type="number" min="0" max="30" step="0.1" className="input" value={v.vat_rate} onChange={(e) => setV({ ...v, vat_rate: e.target.value })} /><p className="mt-1 text-xs text-ink-muted">0 en franchise de TVA (micro-entreprise)</p></div>
      </div>
      <p className="label mt-5">Lignes</p>
      <div className="space-y-2">
        {lines.map((l, i) => (
          <div key={i} className="grid grid-cols-[1fr_70px_100px_36px] gap-2">
            <input className="input" placeholder="Désignation" aria-label="Désignation" value={l.label} onChange={(e) => setLine(i, { label: e.target.value })} />
            <input className="input" type="number" min="0" step="any" aria-label="Quantité" value={l.quantity} onChange={(e) => setLine(i, { quantity: e.target.value as unknown as number })} />
            <input className="input" inputMode="decimal" aria-label="Prix unitaire HT" placeholder="Prix HT" value={l.unit_price} onChange={(e) => setLine(i, { unit_price: e.target.value as unknown as number })} />
            <button type="button" className="btn-ghost px-2" aria-label="Retirer la ligne" onClick={() => setV({ ...v, lines: lines.filter((_, j) => j !== i) })}>✕</button>
          </div>
        ))}
        <button type="button" className="btn-outline" onClick={() => setV({ ...v, lines: [...lines, { label: '', quantity: 1, unit_price: 0 }] })}>Ajouter une ligne</button>
      </div>
      <p className="mt-4 text-right font-semibold">Total HT : {formatPrice(ht)} · TTC : {formatPrice(ht * (1 + (Number(v.vat_rate) || 0) / 100))}</p>
      <label className="label mt-3" htmlFor="nt">Note (facultatif)</label>
      <textarea id="nt" className="input py-2" rows={2} value={v.notes ?? ''} onChange={(e) => setV({ ...v, notes: e.target.value })} />
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button className="btn-ghost" onClick={onClose}>Annuler</button>
        <button className="btn-outline" disabled={busy} onClick={() => save()}>Enregistrer le brouillon</button>
        <button className="btn-primary" disabled={busy} onClick={() => save('sent')}>Émettre la facture</button>
      </div>
      <p className="mt-2 text-right text-xs text-ink-muted">Une fois émise, la facture reçoit son numéro définitif et ne peut plus être modifiée.</p>
    </Modal>
  );
}

export default function Invoices() {
  const toast = useToast();
  const qc = useQueryClient();
  const [edit, setEdit] = useState<any | null | undefined>(undefined);
  const [view, setView] = useState<any | null>(null);
  const [pay, setPay] = useState<any | null>(null);
  const [paidOn, setPaidOn] = useState(today());
  const [cancel, setCancel] = useState<any | null>(null);
  const q = useQuery({ queryKey: ['invoices'], queryFn: async () => (await supabase.from('invoices').select('*').order('created_at', { ascending: false })).data ?? [] });
  const settings = useQuery({ queryKey: ['business-settings'], queryFn: async () => (await supabase.from('business_settings').select('*').eq('id', 1).single()).data });
  const reload = () => { void qc.invalidateQueries({ queryKey: ['invoices'] }); };
  const missing = !settings.data?.legal_name || !settings.data?.siret || !settings.data?.address;

  if (view) return (
    <div>
      <div className="no-print mb-4 flex flex-wrap gap-2">
        <button className="btn-ghost" onClick={() => setView(null)}>← Retour aux factures</button>
        <button className="btn-primary" onClick={() => window.print()}>Imprimer / Enregistrer en PDF</button>
        {view.client_email && <a className="btn-outline" href={`mailto:${view.client_email}?subject=${encodeURIComponent(`Facture ${view.number ?? ''}`)}`}>Préparer l'e-mail</a>}
      </div>
      <p className="no-print mb-4 text-sm text-ink-muted">Pour l'envoyer : « Imprimer », puis choisissez « Enregistrer en PDF », et joignez le PDF à votre e-mail.</p>
      <InvoiceSheet inv={view} s={settings.data} />
    </div>
  );

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="font-display text-4xl">Factures</h1><p className="mt-1 max-w-2xl text-sm text-ink-muted">Numérotation automatique et continue. Quand vous marquez une facture « payée », le montant s'ajoute tout seul aux revenus encaissés.</p></div>
        <button className="btn-primary" onClick={() => setEdit(null)}>Nouvelle facture</button>
      </div>
      {missing && <div className="card mb-4 p-4 text-sm">Avant d'émettre une facture, renseignez votre nom, SIRET et adresse dans <a href="/admin/parametres" className="underline">Paramètres de l'entreprise</a>.</div>}
      {q.isLoading ? <Spinner /> : q.data!.length === 0 ? <EmptyState title="Aucune facture pour le moment" /> : (
        <div className="space-y-2">
          {q.data!.map((i: any) => (
            <div key={i.id} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
              <div className="flex-1">
                <p className="font-semibold">{i.number ?? 'Brouillon'} · {i.client_name}</p>
                <p className="text-sm text-ink-muted">{formatDate(i.issue_date)} · {sourceLabels[i.revenue_source]}{i.paid_on ? ` · payée le ${formatDate(i.paid_on)}` : ''}</p>
              </div>
              <p className="font-semibold">{formatPrice(i.total_ttc, i.currency)}</p>
              <Badge tone={i.status === 'paid' ? 'good' : i.status === 'sent' ? 'warn' : i.status === 'cancelled' ? 'bad' : 'neutral'}>{statusLabels[i.status]}</Badge>
              <div className="flex flex-wrap gap-2">
                <button className="btn-outline px-3" onClick={() => setView(i)}>Voir / PDF</button>
                {i.status === 'draft' && <button className="btn-ghost px-3" onClick={() => setEdit(i)}>Modifier</button>}
                {i.status === 'sent' && <button className="btn-ghost px-3" onClick={() => { setPay(i); setPaidOn(today()); }}>Marquer payée</button>}
                {(i.status === 'sent' || i.status === 'draft') && <button className="btn-ghost px-3" onClick={() => setCancel(i)}>Annuler</button>}
              </div>
            </div>
          ))}
        </div>
      )}
      {edit !== undefined && <Editor inv={edit} onClose={() => setEdit(undefined)} onSaved={() => { setEdit(undefined); reload(); }} />}
      {pay && (
        <Modal open title={`Paiement reçu : ${pay.number}`} onClose={() => setPay(null)}>
          <label className="label" htmlFor="po">Date de réception du paiement</label>
          <input id="po" type="date" className="input" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
          <p className="mt-2 text-sm text-ink-muted">{formatPrice(pay.total_ttc, pay.currency)} seront ajoutés aux revenus encaissés.</p>
          <div className="mt-4 flex justify-end gap-2">
            <button className="btn-ghost" onClick={() => setPay(null)}>Annuler</button>
            <button className="btn-primary" onClick={async () => {
              const { error } = await supabase.from('invoices').update({ status: 'paid', paid_on: paidOn }).eq('id', pay.id);
              setPay(null);
              if (error) toast('error', errorMessage(error)); else { toast('success', 'Paiement enregistré dans les revenus'); reload(); }
            }}>Confirmer le paiement</button>
          </div>
        </Modal>
      )}
      <ConfirmDialog open={!!cancel} title="Annuler cette facture ?" danger confirmLabel="Annuler la facture"
        message={cancel?.number ? 'La facture reste dans l’historique avec le statut « Annulée » (son numéro n’est jamais réutilisé). Si elle avait été envoyée, émettez un avoir.' : 'Le brouillon sera marqué comme annulé.'}
        onCancel={() => setCancel(null)} onConfirm={async () => { const { error } = await supabase.from('invoices').update({ status: 'cancelled' }).eq('id', cancel.id); setCancel(null); if (error) toast('error', errorMessage(error)); else reload(); }} />
    </div>
  );
}
