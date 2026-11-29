// Import des ventes (conversions) depuis l'API des réseaux d'affiliation.
// Réseau branché : Awin (API éditeur, transactions des 30 derniers jours).
// Secrets requis dans Supabase : AWIN_API_TOKEN et AWIN_PUBLISHER_ID.
// Pour les autres réseaux : import CSV depuis l'admin (rubrique Conversions).
// Une conversion importée n'est jamais comptée comme revenu : seul un paiement saisi dans « Revenus encaissés » l'est.
import { corsHeaders, fetchWithTimeout, identify, json, logError, serviceClient } from '../_shared/common.ts';

const day = (d: Date) => d.toISOString().slice(0, 10);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const db = serviceClient();
  const caller = await identify(req, db);
  if (!caller || (caller.kind === 'user' && !caller.isAdmin)) return json({ error: 'Réservé aux administrateurs' }, 401);

  const token = Deno.env.get('AWIN_API_TOKEN');
  const publisher = Deno.env.get('AWIN_PUBLISHER_ID');
  if (!token || !publisher) return json({ error: 'Awin n’est pas encore configuré : ajoutez les secrets AWIN_API_TOKEN et AWIN_PUBLISHER_ID dans Supabase.' }, 400);

  const { data: programs } = await db.from('affiliate_programs').select('id, advertiser_id').eq('network', 'awin').eq('status', 'accepted');
  const byAdvertiser = new Map((programs ?? []).filter((p: { advertiser_id: string | null }) => p.advertiser_id).map((p: { id: string; advertiser_id: string }) => [String(p.advertiser_id), p.id]));
  if (byAdvertiser.size === 0) return json({ imported: 0, message: 'Aucun programme Awin accepté avec identifiant annonceur.' });

  const end = new Date(); const start = new Date(Date.now() - 30 * 86400_000);
  const url = `https://api.awin.com/publishers/${publisher}/transactions/?startDate=${day(start)}T00:00:00&endDate=${day(end)}T23:59:59&timezone=Europe/Paris`;
  try {
    const res = await fetchWithTimeout(url, { headers: { Authorization: `Bearer ${token}` } }, 30000);
    if (!res.ok) { const t = await res.text(); await logError(db, 'conversions', `Awin HTTP ${res.status}`, { body: t.slice(0, 500) }); return json({ error: `Awin a répondu ${res.status}` }, 502); }
    const tx = (await res.json()) as Record<string, any>[]; // eslint-disable-line @typescript-eslint/no-explicit-any
    const rows = tx.filter((t) => byAdvertiser.has(String(t.advertiserId))).map((t) => {
      const ref = String(t.clickRefs?.clickRef ?? '');
      const st = String(t.commissionStatus ?? 'pending').toLowerCase();
      return {
        program_id: byAdvertiser.get(String(t.advertiserId)),
        network_transaction_id: String(t.id),
        tracking_id: /^[0-9a-f-]{36}$/i.test(ref) ? ref : null,
        sale_amount: t.saleAmount?.amount ?? null,
        commission_amount: t.commissionAmount?.amount ?? 0,
        currency: t.commissionAmount?.currency ?? 'EUR',
        status: t.paidToPublisher ? 'paid' : st === 'approved' ? 'approved' : st === 'declined' || st === 'deleted' ? 'declined' : 'pending',
        transaction_at: t.transactionDate ?? null,
        validated_at: t.validationDate ?? null,
        raw: t,
      };
    });
    if (rows.length) {
      const { error } = await db.from('conversions').upsert(rows, { onConflict: 'program_id,network_transaction_id' });
      if (error) { await logError(db, 'conversions', error.message); return json({ error: error.message }, 500); }
    }
    return json({ imported: rows.length });
  } catch (e) {
    await logError(db, 'conversions', String(e));
    return json({ error: String(e) }, 500);
  }
});
