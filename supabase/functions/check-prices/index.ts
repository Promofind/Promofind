// Vérification réelle des prix. Appelée :
//  - par Supabase Cron (clé serveur), pour tous les produits dont la vérification est due ;
//  - par un membre de l'équipe depuis l'admin, pour un produit ou pour tous les produits dus.
// Sources autorisées uniquement : flux d'affiliation, flux fournis par les marques, boutiques Shopify des marques partenaires.
// Aucune lecture automatique des sites d'enseignes. Les produits en contrôle manuel ne sont jamais « vérifiés » ici.
import { corsHeaders, fetchWithTimeout, identify, json, logError, parsePrice, parseStock, serviceClient, sleep, streamCsv } from '../_shared/common.ts';

const BATCH = 200;
const TIME_BUDGET_MS = 120_000;

type Product = { id: string; name: string; source_kind: string; program_id: string | null; external_id: string | null; source_config: Record<string, string>; currency: string | null };
type Program = { id: string; feed_url: string | null; feed_mapping: Record<string, string> };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const db = serviceClient();
  const caller = await identify(req, db);
  if (!caller || (caller.kind === 'user' && !caller.isStaff)) return json({ error: 'Accès refusé' }, 401);
  const triggeredBy = caller.kind === 'cron' ? 'cron' : 'manual';
  const started = Date.now();
  const body = await req.json().catch(() => ({}));

  // Maintenance : promotions expirées, prix manuels périmés
  if (!body.product_id) {
    await refreshFxRates(db).catch((e) => logError(db, 'fx_rates', String(e?.message ?? e)));
    await db.rpc('expire_promotions');
    await db.rpc('mark_stale_prices');
  }

  let query = db.from('products').select('id, name, source_kind, program_id, external_id, source_config, currency').neq('status', 'archived');
  if (body.product_id) query = query.eq('id', body.product_id);
  else query = query.neq('source_kind', 'manual').or(`next_check_at.is.null,next_check_at.lte.${new Date().toISOString()}`).order('next_check_at', { ascending: true, nullsFirst: true }).limit(BATCH);
  const { data: products, error } = await query;
  if (error) return json({ error: error.message }, 500);
  const list = (products ?? []) as Product[];

  if (body.product_id && list[0]?.source_kind === 'manual') {
    return json({ checked: 0, ok: 0, failed: 0, skipped: 1, message: 'Ce produit est en contrôle manuel : utilisez la vérification manuelle avec preuve.' });
  }

  let ok = 0, failed = 0, skipped = 0;
  const fail = async (p: Product, msg: string) => { failed++; await db.rpc('record_price_failure', { _product: p.id, _source: p.source_kind, _triggered_by: triggeredBy, _error: msg }); };
  const success = async (p: Product, price: number | null, availability: string) => {
    const { error: e } = await db.rpc('record_price_check', { _product: p.id, _price: price, _availability: availability, _source: p.source_kind, _triggered_by: triggeredBy, _proof_url: null });
    if (e) await fail(p, `Enregistrement impossible : ${e.message}`); else ok++;
  };

  // 1. Flux (affiliation ou marque) : un seul téléchargement par flux, pour tous ses produits
  const feedProducts = list.filter((p) => (p.source_kind === 'affiliate_feed' || p.source_kind === 'brand_feed'));
  const byProgram = new Map<string, Product[]>();
  for (const p of feedProducts) {
    if (!p.program_id || !p.external_id) { await fail(p, 'Source incomplète : programme ou identifiant produit manquant'); continue; }
    byProgram.set(p.program_id, [...(byProgram.get(p.program_id) ?? []), p]);
  }
  for (const [programId, items] of byProgram) {
    if (Date.now() - started > TIME_BUDGET_MS) { skipped += items.length; continue; }
    const { data: prog } = await db.from('affiliate_programs').select('id, feed_url, feed_mapping').eq('id', programId).single<Program>();
    if (!prog?.feed_url) { for (const p of items) await fail(p, 'Aucun lien de flux pour ce programme'); continue; }
    const m: Record<string, string> = { id: 'id', price: 'price', stock: 'stock', ...(prog.feed_mapping ?? {}) };
    const wanted = new Map(items.map((p) => [String(p.external_id), p]));
    const found = new Map<string, Record<string, string>>();
    try {
      await streamCsv(prog.feed_url, m.delimiter, (row) => {
        const id = row[m.id];
        if (id && wanted.has(id)) found.set(id, row);
        return found.size === wanted.size; // arrêt dès que tout est trouvé
      });
    } catch (e) {
      await logError(db, 'price_check', `Flux illisible : ${String(e)}`, { program_id: programId });
      for (const p of items) await fail(p, `Flux illisible : ${String(e)}`);
      continue;
    }
    for (const [id, p] of wanted) {
      const row = found.get(id);
      if (!row) { await fail(p, 'Produit absent du flux (retiré ou identifiant modifié)'); continue; }
      const price = parsePrice(row[m.price]);
      await success(p, price, m.stock in row ? parseStock(row[m.stock]) : 'unknown');
    }
  }

  // 2. Boutiques Shopify des marques partenaires (données publiques de la boutique, avec l'accord de la marque)
  let lastHost = '';
  const currencies = new Map<string, string | null>(); // devise vue par le serveur de vérification, par boutique
  for (const p of list.filter((x) => x.source_kind === 'shopify')) {
    if (Date.now() - started > TIME_BUDGET_MS) { skipped++; continue; }
    const store = (p.source_config?.store ?? '').replace(/\/$/, '');
    if (!store.startsWith('https://') || !p.external_id) { await fail(p, 'Réglage Shopify incomplet : {"store": "https://..."} et identifiant (handle) requis'); continue; }
    const host = new URL(store).host;
    if (host === lastHost) await sleep(600); // limitation des requêtes par boutique
    lastHost = host;
    // Une boutique peut afficher une autre devise selon le pays du serveur (Shopify Markets) : on n'enregistre un prix que dans la devise prévue pour le produit (euro par défaut)
    if (!currencies.has(host)) {
      try { const c = await fetchWithTimeout(`${store}/cart.js`, { headers: { Accept: 'application/json' } }); currencies.set(host, c.ok ? ((await c.json()).currency ?? null) : null); }
      catch { currencies.set(host, null); }
    }
    const cur = currencies.get(host);
    const want = (p.currency || 'EUR').toUpperCase();
    if (cur && cur !== want) { await fail(p, `Boutique affichée en ${cur} (attendu : ${want}) depuis le serveur de vérification : prix non comparable`); continue; }
    try {
      const res = await fetchWithTimeout(`${store}/products/${encodeURIComponent(p.external_id)}.js`, { headers: { Accept: 'application/json' } });
      if (res.status === 404) { await success(p, null, 'out_of_stock'); continue; }
      if (res.status === 429) { await fail(p, 'Boutique saturée (429), nouvel essai plus tard'); await sleep(2000); continue; }
      if (!res.ok) { await fail(p, `Boutique : HTTP ${res.status}`); continue; }
      const prod = await res.json();
      const variants = (prod.variants ?? []) as { price: number; available: boolean }[];
      const cents = variants.length ? Math.min(...variants.map((v) => Number(v.price))) : Number(prod.price);
      const price = Number.isFinite(cents) ? Math.round(cents) / 100 : null;
      await success(p, price, prod.available ? 'in_stock' : 'out_of_stock');
    } catch (e) { await fail(p, `Boutique injoignable : ${String(e)}`); }
  }

  return json({ checked: ok + failed, ok, failed, skipped });
});

// Taux de change officiels de la Banque centrale européenne (publiés chaque jour ouvré), pour afficher une estimation en euros
// des prix affichés par les boutiques dans une autre devise. Le prix de référence reste toujours celui de la boutique.
async function refreshFxRates(db: ReturnType<typeof serviceClient>) {
  const { data: last } = await db.from('fx_rates').select('updated_at').order('updated_at', { ascending: false }).limit(1);
  if (last?.[0] && Date.now() - new Date(last[0].updated_at).getTime() < 6 * 3600_000) return;
  const res = await fetchWithTimeout('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml', {}, 15_000);
  if (!res.ok) throw new Error(`BCE ${res.status}`);
  const xml = await res.text();
  const day = xml.match(/time=['"](\d{4}-\d{2}-\d{2})['"]/)?.[1];
  const rows = [...xml.matchAll(/currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g)].map((m) => ({ currency: m[1], per_eur: Number(m[2]), as_of: day, source: 'BCE', updated_at: new Date().toISOString() }));
  if (!day || rows.length < 10) throw new Error('Réponse BCE inattendue');
  const { error } = await db.from('fx_rates').upsert(rows, { onConflict: 'currency' });
  if (error) throw new Error(error.message);
}
