// Ajout automatique des nouveautés des marques publiées (boutiques Shopify), chaque jour.
// Appelée par Supabase Cron (clé serveur) ou par un membre de l'équipe : { brand?: slug, since?: ISO, max?: n, dry_run?: bool }.
// Ne garde que les vrais articles : en stock, avec photo, prix lisible en euros, hors cartes cadeaux, échantillons, posters, etc.
// Les produits ajoutés sont publiés, marqués source_config.auto_import, et leur prix est enregistré comme vérifié.
// Rien n'est supprimé ni modifié dans les produits existants.
import { corsHeaders, fetchWithTimeout, identify, json, logError, serviceClient, sleep } from '../_shared/common.ts';

const EXCLUDE = /gift|cadeau|carte|e-card|sample|[ée]chantillon|wallpaper|fond d'[ée]cran|poster|affiche|canvas|toile|dust ?bag|surprise|tattoo|sticker|autocollant|notebook|carnet|membership|abonnement|precommande|pr[ée]-?commande|acompte|deposit|insurance|assurance|shipping|livraison/i;
const ACCESSORY = /accessoire|casquette|cap\b|caps\b|hat\b|bonnet|beanie|sac\b|bag|tote|ceinture|belt|chaussette|sock|bijou|jewel|bracelet|bague|ring\b|collier|necklace|cha[iî]ne|chain|wallet|portefeuille|card ?holder|porte-?cartes|lunettes|sunglass|[ée]charpe|scarf|gant|glove|boxer|cale[cç]on|keychain|porte-?cl[ée]/i;

type ShopProduct = { id: number; title: string; handle: string; product_type: string; tags: string[] | string; published_at: string; images: { src: string }[]; variants: { price: string; available: boolean }[] };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const db = serviceClient();
  const caller = await identify(req, db);
  if (!caller || (caller.kind === 'user' && !caller.isStaff)) return json({ error: 'Accès refusé' }, 401);
  const body = await req.json().catch(() => ({}));
  const max = Math.min(Number(body.max) || 10, 30);
  const started = Date.now();

  let bq = db.from('brands').select('id, slug, name, last_import_at').eq('status', 'published').not('photo_consent_at', 'is', null);
  if (body.brand) bq = bq.eq('slug', body.brand);
  const { data: brands, error } = await bq;
  if (error) return json({ error: error.message }, 500);
  const { data: sectors } = await db.from('sectors').select('id, slug');
  const sector = (s: string) => sectors?.find((x: { slug: string }) => x.slug === s)?.id ?? null;

  const report: { brand: string; added: string[]; skipped?: string }[] = [];
  for (const b of brands ?? []) {
    if (Date.now() - started > 110_000) { report.push({ brand: b.slug, added: [], skipped: 'temps écoulé, au prochain passage' }); continue; }
    const { data: existing } = await db.from('products').select('external_id, product_url, source_config, source_kind').eq('brand_id', b.id);
    const store = (existing ?? []).map((p: { source_kind: string; source_config: Record<string, string> }) => p.source_kind === 'shopify' ? p.source_config?.store : null).find((s: string | null) => s?.startsWith('https://'))?.replace(/\/$/, '');
    if (!store) { report.push({ brand: b.slug, added: [], skipped: 'pas de boutique Shopify connue' }); continue; }
    const known = new Set((existing ?? []).flatMap((p: { external_id: string | null; product_url: string | null }) => [p.external_id, (p.product_url ?? '').split('?')[0].split('/products/')[1]]).filter(Boolean));
    const since = new Date(body.since ?? b.last_import_at ?? Date.now() - 14 * 86400_000).getTime();

    try {
      const cart = await fetchWithTimeout(`${store}/cart.js`, { headers: { Accept: 'application/json' } });
      const cur = cart.ok ? (await cart.json()).currency : null;
      if (cur && cur !== 'EUR') { report.push({ brand: b.slug, added: [], skipped: `boutique en ${cur} depuis le serveur` }); continue; }
      const res = await fetchWithTimeout(`${store}/products.json?limit=250`, { headers: { Accept: 'application/json' } });
      if (!res.ok) { report.push({ brand: b.slug, added: [], skipped: `boutique : HTTP ${res.status}` }); continue; }
      const list = ((await res.json()).products ?? []) as ShopProduct[];
      const fresh = list
        .filter((p) => new Date(p.published_at).getTime() > since && !known.has(p.handle))
        .sort((x, y) => new Date(y.published_at).getTime() - new Date(x.published_at).getTime());
      const added: string[] = [];
      for (const p of fresh) {
        if (added.length >= max) break;
        const text = `${p.title} ${p.product_type} ${Array.isArray(p.tags) ? p.tags.join(' ') : p.tags}`;
        if (EXCLUDE.test(text) || !p.images?.length) continue;
        const avail = p.variants.filter((v) => v.available);
        if (!avail.length) continue;
        const price = Math.min(...avail.map((v) => Number(v.price)));
        if (!Number.isFinite(price) || price < 5) continue;
        const accessory = ACCESSORY.test(`${p.product_type} ${p.title}`);
        const row = {
          name: p.title.trim(), slug: `${b.slug}-${p.handle}`.slice(0, 120), brand_id: b.id, status: 'published', currency: 'EUR', is_new: true,
          image_url: p.images[0].src.replace(/^\/\//, 'https://'), image_credit: b.name, sector_id: sector(accessory ? 'accessoires' : 'vetements'),
          external_id: p.handle, product_url: `${store}/products/${p.handle}`, source_kind: 'shopify',
          source_config: { store, auto_import: 'true', imported_at: new Date().toISOString().slice(0, 10) },
          availability: 'in_stock', check_interval_minutes: 1440,
        };
        if (body.dry_run) { added.push(`${row.name} (${price} €)`); continue; }
        const { data: ins, error: e } = await db.from('products').insert(row).select('id').single();
        if (e) { await logError(db, 'import_new', `Ajout impossible : ${e.message}`, { brand: b.slug, handle: p.handle }); continue; }
        await db.rpc('record_price_check', { _product: ins.id, _price: price, _availability: 'in_stock', _source: 'shopify', _triggered_by: caller.kind === 'cron' ? 'cron' : 'manual', _proof_url: null });
        added.push(`${row.name} (${price} €)`);
      }
      if (!body.dry_run && !body.since) await db.from('brands').update({ last_import_at: new Date().toISOString() }).eq('id', b.id);
      report.push({ brand: b.slug, added });
    } catch (e) {
      report.push({ brand: b.slug, added: [], skipped: `boutique injoignable : ${String(e)}` });
    }
    await sleep(500);
  }
  return json({ report });
});
