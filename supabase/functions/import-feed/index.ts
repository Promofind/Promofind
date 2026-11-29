// Recherche et import de produits depuis le flux d'un programme (administrateurs uniquement).
// Les produits importés arrivent en brouillon, avec un prix vérifié depuis le flux et leur lien affilié.
import { corsHeaders, identify, json, parsePrice, parseStock, serviceClient, streamCsv } from '../_shared/common.ts';

const slugify = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const db = serviceClient();
  const caller = await identify(req, db);
  if (!caller || caller.kind !== 'user' || !caller.isAdmin) return json({ error: 'Réservé aux administrateurs' }, 401);
  const body = await req.json().catch(() => ({}));
  const { data: prog } = await db.from('affiliate_programs').select('*').eq('id', body.program_id).single();
  if (!prog?.feed_url) return json({ error: 'Programme introuvable ou sans lien de flux' }, 400);
  const m: Record<string, string> = { id: 'id', price: 'price', stock: 'stock', name: 'name', image: 'image', url: 'url', product_url: '', ...(prog.feed_mapping ?? {}) };

  const toItem = (row: Record<string, string>) => {
    const image = row[m.image] ?? '';
    return {
      external_id: row[m.id], name: row[m.name] ?? '', price: parsePrice(row[m.price]),
      image: image.startsWith('https://') ? image : null, url: row[m.url] || null,
      product_url: (m.product_url && row[m.product_url]) || row[m.url] || null, in_stock: m.stock in row ? parseStock(row[m.stock]) : 'unknown',
    };
  };

  if (body.action === 'preview') {
    const term = String(body.search ?? '').toLowerCase().trim();
    const items: ReturnType<typeof toItem>[] = [];
    await streamCsv(prog.feed_url, m.delimiter, (row) => {
      if (!term || (row[m.name] ?? '').toLowerCase().includes(term)) items.push(toItem(row));
      return items.length >= 60;
    });
    const ids = items.map((i) => i.external_id).filter(Boolean);
    const { data: existing } = await db.from('products').select('external_id').eq('program_id', prog.id).in('external_id', ids.length ? ids : ['-']);
    const known = new Set((existing ?? []).map((e: { external_id: string }) => e.external_id));
    return json({ items: items.map((i) => ({ ...i, in_stock: i.in_stock === 'in_stock', already: known.has(i.external_id) })) });
  }

  if (body.action === 'import') {
    if (!prog.brand_id) return json({ error: 'Rattachez d’abord ce programme à une enseigne (champ « Enseigne ou marque »).' }, 400);
    const wanted = new Set<string>((body.external_ids ?? []).map(String));
    if (wanted.size === 0 || wanted.size > 200) return json({ error: 'Sélectionnez entre 1 et 200 produits' }, 400);
    const rows: ReturnType<typeof toItem>[] = [];
    await streamCsv(prog.feed_url, m.delimiter, (row) => { if (wanted.has(row[m.id])) rows.push(toItem(row)); return rows.length === wanted.size; });
    let imported = 0; const errors: string[] = [];
    for (const it of rows) {
      const productUrl = it.product_url?.startsWith('https://') ? it.product_url : it.url?.startsWith('https://') ? it.url : null;
      if (!productUrl || !it.name) { errors.push(`${it.external_id} : nom ou lien manquant`); continue; }
      const { data: p, error } = await db.from('products').insert({
        brand_id: prog.brand_id, name: it.name.slice(0, 200), slug: `${slugify(it.name)}-${String(it.external_id).slice(-6).toLowerCase().replace(/[^a-z0-9]/g, '')}`,
        product_url: productUrl, image_url: it.image, image_credit: `Photo fournie par le flux ${prog.name}`, source_kind: 'affiliate_feed',
        program_id: prog.id, external_id: it.external_id, status: 'draft', check_interval_minutes: 1440,
      }).select('id').single();
      if (error) { errors.push(`${it.name} : ${error.message}`); continue; }
      if (it.url?.startsWith('https://') && it.url !== productUrl) await db.from('affiliate_links').insert({ program_id: prog.id, product_id: p.id, url: it.url });
      await db.rpc('record_price_check', { _product: p.id, _price: it.price, _availability: it.in_stock, _source: 'affiliate_feed', _triggered_by: 'manual', _proof_url: null });
      imported++;
    }
    return json({ imported, errors });
  }
  return json({ error: 'Action inconnue' }, 400);
});
