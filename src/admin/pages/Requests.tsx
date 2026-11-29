/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase, errorMessage } from '../../lib/supabase';
import { EmptyState, Modal, Spinner } from '../../components/ui';
import { useToast } from '../../components/toast';
import { formatDateTime, slugify } from '../../lib/format';
import { useAuth } from '../auth';

export default function Requests() {
  const [tab, setTab] = useState<'pending' | 'accepted' | 'rejected'>('pending');
  const [open, setOpen] = useState<any | null>(null);
  const [notes, setNotes] = useState('');
  const toast = useToast();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { session } = useAuth();
  const q = useQuery({ queryKey: ['requests', tab], queryFn: async () => (await supabase.from('brand_requests').select('*').eq('status', tab).order('created_at', { ascending: false })).data ?? [] });

  async function decide(status: 'accepted' | 'rejected', createBrand = false) {
    const { error } = await supabase.from('brand_requests').update({ status, admin_notes: notes || null, reviewed_by: session?.user.id, reviewed_at: new Date().toISOString() }).eq('id', open.id);
    if (error) { toast('error', errorMessage(error)); return; }
    if (createBrand) {
      const site = String(open.website_url).startsWith('https://') ? open.website_url : null;
      const ig = open.instagram ? (String(open.instagram).startsWith('https://') ? open.instagram : `https://instagram.com/${String(open.instagram).replace(/^@/, '')}`) : null;
      const { data, error: e2 } = await supabase.from('brands').insert({
        kind: 'independent', name: open.brand_name, slug: slugify(open.brand_name), description: open.description, website_url: site, status: 'draft', social_links: ig ? { instagram: ig } : {},
      }).select('id').single();
      if (e2) { toast('error', `Demande acceptée, mais la marque n'a pas pu être créée : ${errorMessage(e2)}`); }
      else { toast('success', 'Marque créée en brouillon avec sa vitrine en préparation'); navigate(`/admin/vitrines/${data.id}`); }
    } else toast('success', status === 'accepted' ? 'Demande acceptée' : 'Demande refusée');
    setOpen(null); void qc.invalidateQueries({ queryKey: ['requests'] }); void qc.invalidateQueries({ queryKey: ['pending-requests'] });
  }

  return (
    <div>
      <h1 className="font-display text-4xl">Demandes des marques</h1>
      <p className="mt-1 text-sm text-ink-muted">Aucun e-mail n'est envoyé automatiquement : utilisez « Répondre par e-mail » pour écrire vous-même à la marque.</p>
      <div className="my-5 flex gap-2">
        {([['pending', 'En attente'], ['accepted', 'Acceptées'], ['rejected', 'Refusées']] as const).map(([k, l]) => <button key={k} className={`btn ${tab === k ? 'bg-ink text-pearl-50' : 'border border-pearl-300'}`} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {q.isLoading ? <Spinner /> : q.data!.length === 0 ? <EmptyState title="Aucune demande" /> : (
        <div className="space-y-2">
          {q.data!.map((r: any) => (
            <button key={r.id} className="card flex w-full flex-col p-4 text-left sm:flex-row sm:items-center sm:justify-between" onClick={() => { setOpen(r); setNotes(r.admin_notes ?? ''); }}>
              <span><span className="font-medium">{r.brand_name}</span> <span className="text-sm text-ink-muted">· {r.contact_name} · {r.sector_text ?? 'secteur non précisé'}</span></span>
              <span className="text-sm text-ink-muted">{formatDateTime(r.created_at)}</span>
            </button>
          ))}
        </div>
      )}
      {open && (
        <Modal open title={open.brand_name} onClose={() => setOpen(null)}>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-ink-muted">Site</dt><dd><a className="underline" href={open.website_url} target="_blank" rel="noopener">{open.website_url}</a></dd></div>
            <div><dt className="text-ink-muted">Instagram</dt><dd>{open.instagram ?? '-'}</dd></div>
            <div><dt className="text-ink-muted">Contact</dt><dd>{open.contact_name} · {open.contact_email}{open.contact_phone ? ` · ${open.contact_phone}` : ''}</dd></div>
            <div><dt className="text-ink-muted">Secteur</dt><dd>{open.sector_text ?? '-'}</dd></div>
            <div className="sm:col-span-2"><dt className="text-ink-muted">Présentation</dt><dd className="whitespace-pre-line">{open.description}</dd></div>
            {open.message && <div className="sm:col-span-2"><dt className="text-ink-muted">Attentes</dt><dd className="whitespace-pre-line">{open.message}</dd></div>}
          </dl>
          <label className="label mt-5" htmlFor="notes">Notes internes</label>
          <textarea id="notes" className="input py-3" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <a className="btn-ghost" href={`mailto:${open.contact_email}?subject=${encodeURIComponent(`Votre marque ${open.brand_name} sur PromoFind`)}`}>Répondre par e-mail</a>
            {open.status === 'pending' && <>
              <button className="btn-ghost text-red-700" onClick={() => decide('rejected')}>Refuser</button>
              <button className="btn-outline" onClick={() => decide('accepted')}>Accepter</button>
              <button className="btn-primary" onClick={() => decide('accepted', true)}>Accepter et créer la marque</button>
            </>}
          </div>
        </Modal>
      )}
    </div>
  );
}
