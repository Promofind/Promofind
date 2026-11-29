/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase, errorMessage } from '../../lib/supabase';
import { EmptyState, Modal, Spinner } from '../../components/ui';
import { useToast } from '../../components/toast';
import { formatDateTime } from '../../lib/format';
import { Badge } from '../Crud';

const actionLabels: Record<string, string> = { insert: 'Création', update: 'Modification', delete: 'Suppression' };

export default function Logs() {
  const [tab, setTab] = useState<'audit' | 'errors'>('audit');
  const [detail, setDetail] = useState<any | null>(null);
  const toast = useToast();
  const audit = useQuery({
    queryKey: ['audit'], enabled: tab === 'audit',
    queryFn: async () => {
      const [l, p] = await Promise.all([supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(300), supabase.from('profiles').select('id, email')]);
      const emails = new Map((p.data ?? []).map((x: any) => [x.id, x.email]));
      return (l.data ?? []).map((x: any) => ({ ...x, email: x.actor ? emails.get(x.actor) ?? 'compte supprimé' : 'système' }));
    },
  });
  const errors = useQuery({ queryKey: ['errors'], enabled: tab === 'errors', queryFn: async () => (await supabase.from('error_logs').select('*').order('created_at', { ascending: false }).limit(300)).data ?? [] });

  return (
    <div>
      <h1 className="font-display text-4xl">Journal et erreurs</h1>
      <div className="my-5 flex gap-2">
        <button className={`btn ${tab === 'audit' ? 'bg-ink text-pearl-50' : 'border border-pearl-300'}`} onClick={() => setTab('audit')}>Actions de l'équipe</button>
        <button className={`btn ${tab === 'errors' ? 'bg-ink text-pearl-50' : 'border border-pearl-300'}`} onClick={() => setTab('errors')}>Erreurs techniques</button>
      </div>
      {tab === 'audit' && (audit.isLoading ? <Spinner /> : audit.data!.length === 0 ? <EmptyState title="Aucune action enregistrée" /> : (
        <div className="space-y-1">
          {audit.data!.map((l: any) => (
            <button key={l.id} className="card flex w-full flex-col p-3 text-left text-sm sm:flex-row sm:items-center sm:gap-4" onClick={() => setDetail(l.details)}>
              <span className="w-36 shrink-0 text-ink-muted">{formatDateTime(l.created_at)}</span>
              <Badge tone={l.action === 'delete' ? 'bad' : 'neutral'}>{actionLabels[l.action] ?? l.action}</Badge>
              <span className="flex-1">{l.table_name}</span><span className="text-ink-muted">{l.email}</span>
            </button>
          ))}
        </div>
      ))}
      {tab === 'errors' && (errors.isLoading ? <Spinner /> : errors.data!.length === 0 ? <EmptyState title="Aucune erreur signalée" /> : (
        <div className="space-y-1">
          {errors.data!.map((e: any) => (
            <div key={e.id} className={`card flex flex-col gap-2 p-3 text-sm sm:flex-row sm:items-center ${e.resolved ? 'opacity-60' : ''}`}>
              <span className="w-36 shrink-0 text-ink-muted">{formatDateTime(e.created_at)}</span>
              <Badge tone={e.resolved ? 'good' : 'bad'}>{e.source}</Badge>
              <button className="flex-1 text-left" onClick={() => setDetail(e.context)}>{e.message}</button>
              {!e.resolved && <button className="btn-ghost px-3" onClick={async () => { const { error } = await supabase.from('error_logs').update({ resolved: true }).eq('id', e.id); if (error) toast('error', errorMessage(error)); else void errors.refetch(); }}>Marquer comme traitée</button>}
            </div>
          ))}
        </div>
      ))}
      {detail !== null && <Modal open title="Détail" onClose={() => setDetail(null)}><pre className="overflow-x-auto whitespace-pre-wrap rounded-xl bg-white p-3 text-xs">{JSON.stringify(detail, null, 2)}</pre></Modal>}
    </div>
  );
}
