// Invitation d'un membre de l'équipe (administrateurs uniquement). Nécessite la clé serveur, d'où cette fonction.
import { corsHeaders, identify, json, serviceClient } from '../_shared/common.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const db = serviceClient();
  const caller = await identify(req, db);
  if (!caller || caller.kind !== 'user' || !caller.isAdmin) return json({ error: 'Réservé aux administrateurs' }, 401);
  const body = await req.json().catch(() => ({}));
  if (body.action !== 'invite') return json({ error: 'Action inconnue' }, 400);
  const email = String(body.email ?? '').trim().toLowerCase();
  const role = body.role === 'admin' ? 'admin' : 'editor';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'Adresse e-mail invalide' }, 400);

  let userId: string | null = null;
  const { data: existing } = await db.from('profiles').select('id').eq('email', email).maybeSingle();
  if (existing) userId = existing.id;
  else {
    const { data, error } = await db.auth.admin.inviteUserByEmail(email, { redirectTo: typeof body.redirectTo === 'string' ? body.redirectTo : undefined });
    if (error) return json({ error: `Invitation impossible : ${error.message}` }, 400);
    userId = data.user?.id ?? null;
  }
  if (!userId) return json({ error: 'Compte introuvable après invitation' }, 500);
  await db.from('profiles').update({ is_active: true }).eq('id', userId);
  const { error: e2 } = await db.from('user_roles').upsert({ user_id: userId, role }, { onConflict: 'user_id,role' });
  if (e2) return json({ error: e2.message }, 500);
  await db.from('audit_logs').insert({ actor: caller.userId, action: 'invite', table_name: 'user_roles', record_id: userId, details: { email, role } });
  return json({ ok: true });
});
