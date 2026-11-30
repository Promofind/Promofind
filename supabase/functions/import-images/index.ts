// Import des photos d'une marque depuis sa boutique Shopify, UNIQUEMENT après accord écrit de la marque.
// L'accord (date + note) est enregistré sur la marque et dans le journal d'audit.
import { corsHeaders, fetchWithTimeout, identify, json, serviceClient, sleep } from '../_shared/common.ts';

const https = (u: unknown) => {
  if (typeof u !== 'string' || !u) return null;
  const url = u.startsWith('//') ? `https:${u}` : u;
  return url.startsWith('https://') ? url : null;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const db = serviceClient();
  const caller = await identify(req, db);
  if (!caller || caller.kind !== 'user' || !caller.isAdmin) return json({ error: 'Réservé aux administrateurs' }, 401);
  const body = await req.json().catch(() => ({}));
  const brandId = String(body.brand_id ?? '');
  const note = String(body.consent_note ?? '').trim();
  if (!brandId) return json({ error: 'Marque manquante' }, 400);
  if (note.length < 5) return json({ error: 'Indiquez comment la marque a donné son accord (ex. « E-mail du 02/12 »).' }, 400);

  const { data: brand } = await db.from('brands').select('id, name').eq('id', brandId).single();
  if (!brand) return json({ error: 'Marque introuvable' }, 404);
  const { data: products } = await db.from('products').select('id, external_id, source_config').eq('brand_id', brandId).eq('source_kind', 'shopify');

  let updated = 0; let banner: string | null = null; const errors: string[] = [];
  for (const p of products ?? []) {
    const store = String(p.source_config?.store ?? '').replace(/\/$/, '');
    if (!store.startsWith('https://') || !p.external_id) continue;
    try {
      const res = await fetchWithTimeout(`${store}/products/${encodeURIComponent(p.external_id)}.js`, { headers: { Accept: 'application/json' } });
      if (!res.ok) { errors.push(`${p.external_id} : HTTP ${res.status}`); continue; }
      const prod = await res.json();
      const imgs = ((prod.images ?? []) as unknown[]).map(https).filter(Boolean) as string[];
      const main = https(prod.featured_image) ?? imgs[0];
      if (!main) continue;
      await db.from('products').update({ image_url: main, image_credit: `© ${brand.name}, avec autorisation` }).eq('id', p.id);
      updated++;
      // Bannière : de préférence une photo portée (souvent la 2e image), sinon la principale
      if (!banner) banner = imgs[1] ?? main;
    } catch (e) { errors.push(`${p.external_id} : ${String(e)}`); }
    await sleep(400);
  }

  const today = new Date().toISOString().slice(0, 10);
  await db.from('brands').update({ photo_consent_at: today, photo_consent_note: note, ...(banner ? { banner_url: banner } : {}) }).eq('id', brandId);
  await db.from('audit_logs').insert({ actor: caller.userId, action: 'photo_import', table_name: 'brands', record_id: brandId, details: { note, updated, errors: errors.slice(0, 10) } });
  return json({ ok: true, updated, banner: !!banner, errors });
});
