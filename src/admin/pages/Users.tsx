/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase, errorMessage, functionsUrl } from '../../lib/supabase';
import { ConfirmDialog, Modal, Spinner } from '../../components/ui';
import { useToast } from '../../components/toast';
import { formatDate } from '../../lib/format';
import { useAuth } from '../auth';

export default function Users() {
  const toast = useToast();
  const { session } = useAuth();
  const [invite, setInvite] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'editor' | 'admin'>('editor');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<{ id: string; active: boolean } | null>(null);
  const q = useQuery({
    queryKey: ['users'],
    queryFn: async () => {
      const [p, r] = await Promise.all([supabase.from('profiles').select('*').order('created_at'), supabase.from('user_roles').select('*')]);
      return (p.data ?? []).map((u: any) => ({ ...u, roles: (r.data ?? []).filter((x: any) => x.user_id === u.id).map((x: any) => x.role) }));
    },
  });

  async function setUserRole(userId: string, newRole: string) {
    if (userId === session?.user.id) { toast('error', 'Vous ne pouvez pas modifier votre propre rôle.'); return; }
    const del = await supabase.from('user_roles').delete().eq('user_id', userId);
    if (del.error) { toast('error', errorMessage(del.error)); return; }
    if (newRole) { const ins = await supabase.from('user_roles').insert({ user_id: userId, role: newRole }); if (ins.error) { toast('error', errorMessage(ins.error)); return; } }
    toast('success', 'Rôle mis à jour'); void q.refetch();
  }

  async function sendInvite() {
    setBusy(true);
    try {
      const res = await fetch(`${functionsUrl}/admin-users`, { method: 'POST', headers: { Authorization: `Bearer ${session?.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'invite', email, role, redirectTo: `${window.location.origin}/admin/nouveau-mot-de-passe` }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? `Invitation impossible (code ${res.status}). La fonction admin-users est-elle déployée ?`);
      toast('success', `Invitation envoyée à ${email}`); setInvite(false); setEmail(''); void q.refetch();
    } catch (e) { toast('error', errorMessage(e)); } finally { setBusy(false); }
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="font-display text-4xl">Utilisateurs autorisés</h1><p className="mt-1 text-sm text-ink-muted">Administrateur : accès complet. Éditeur : contenus, vitrines (sans publication), produits et pépites, sans accès aux finances ni aux utilisateurs.</p></div>
        <button className="btn-primary" onClick={() => setInvite(true)}>Inviter une personne</button>
      </div>
      {q.isLoading ? <Spinner /> : (
        <div className="space-y-2">
          {q.data!.map((u: any) => (
            <div key={u.id} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
              <div className="flex-1"><p className="font-medium">{u.email}{u.id === session?.user.id ? ' (vous)' : ''}</p><p className="text-sm text-ink-muted">Depuis le {formatDate(u.created_at)}{!u.is_active ? ' · désactivé' : ''}</p></div>
              <select className="input sm:max-w-[200px]" aria-label="Rôle" value={u.roles[0] ?? ''} disabled={u.id === session?.user.id} onChange={(e) => setUserRole(u.id, e.target.value)}>
                <option value="">Aucun accès</option><option value="editor">Éditeur</option><option value="admin">Administrateur</option>
              </select>
              {u.id !== session?.user.id && <button className="btn-ghost" onClick={() => setConfirm({ id: u.id, active: !u.is_active })}>{u.is_active ? 'Désactiver' : 'Réactiver'}</button>}
            </div>
          ))}
        </div>
      )}
      {invite && (
        <Modal open title="Inviter une personne" onClose={() => setInvite(false)}>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void sendInvite(); }}>
            <div><label className="label" htmlFor="iv-email">E-mail</label><input id="iv-email" type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <div><label className="label" htmlFor="iv-role">Rôle</label><select id="iv-role" className="input" value={role} onChange={(e) => setRole(e.target.value as 'editor' | 'admin')}><option value="editor">Éditeur</option><option value="admin">Administrateur</option></select></div>
            <p className="text-xs text-ink-muted">La personne reçoit un e-mail pour choisir son mot de passe.</p>
            <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setInvite(false)}>Annuler</button><button className="btn-primary" disabled={busy}>{busy ? 'Envoi…' : 'Envoyer l’invitation'}</button></div>
          </form>
        </Modal>
      )}
      <ConfirmDialog open={!!confirm} title={confirm?.active ? 'Réactiver ce compte ?' : 'Désactiver ce compte ?'} message={confirm?.active ? 'La personne retrouvera les droits de son rôle.' : 'La personne perd immédiatement tout accès à l’administration.'}
        onCancel={() => setConfirm(null)} onConfirm={async () => { const { error } = await supabase.from('profiles').update({ is_active: confirm!.active }).eq('id', confirm!.id); setConfirm(null); if (error) toast('error', errorMessage(error)); else void q.refetch(); }} />
    </div>
  );
}
