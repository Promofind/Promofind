// Import des photos officielles d'une marque dans la galerie des fiches (table product_images).
// Réservé à l'équipe. Lit la fiche publique de la boutique (Shopify « .js ») de chaque pièce, dans l'ordre de la boutique.
// Sans brand_id (tâche quotidienne) : toutes les marques publiées avec accord photo. N'importe que pour une marque qui a donné son accord photo. Ne supprime rien, ne touche ni aux produits ni à la photo principale.
// dry_run=true : compte seulement ce qui serait ajouté.
import { corsHeaders, identify, json, serviceClient } from '../_shared/common.ts';

const isUuid = (v: unknown) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);
const key = (u: string) => u.split('?')[0].replace(/^https?:/, '');

async function shopImages(productUrl: string): Promise<{ src: string; width: number | null; height: number | null }[]> {
  const u = new URL(productUrl); u.search = ''; u.hash = '';
  const r = await fetch(`${u.toString().replace(/\/$/, '')}.js`, { headers: { Accept: 'application/json' } });
  if (!r.ok) return [];
  const d = await r.json() as { images?: string[]; media?: { media_type: string; src?: string; width?: number; height?: number }[] };
  const list = d.media?.filter((m) => m.media_type === 'image' && m.src).map((m) => ({ src: m.src!, width: m.width ?? null, height: m.height ?? null }))
    ?? (d.images ?? []).map((s) => ({ src: s, width: null, height: null }));
  return list.map((m) => ({ ...m, src: m.src.startsWith('//') ? `https:${m.src}` : m.src })).filter((m) => m.src.startsWith('https://')).slice(0, 12);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée' }, 405);
  const db = serviceClient();
  const caller = await identify(req, db);
  if (!caller || (caller.kind === 'user' && !caller.isStaff)) return json({ error: 'Accès réservé à l’équipe' }, 401);
  const body = await req.json().catch(() => ({})) as { brand_id?: string; dry_run?: boolean; all?: boolean };
  // Sans marque précise (tâche quotidienne) : toutes les marques publiées qui ont donné leur accord photo
  let bq = db.from('brands').select('id, name, photo_consent_at').eq('status', 'published').not('photo_consent_at', 'is', null);
  if (body.brand_id) {
    if (!isUuid(body.brand_id)) return json({ error: 'Marque inconnue' }, 400);
    const { data: b } = await db.from('brands').select('id, name, photo_consent_at').eq('id', body.brand_id).single();
    if (!b) return json({ error: 'Marque inconnue' }, 404);
    if (!b.photo_consent_at) return json({ error: `Aucun accord photo enregistré pour ${b.name} : import refusé.` }, 403);
    bq = bq.eq('id', b.id);
  }
  const { data: brands } = await bq;
  const report: { brand: string; product: string; found: number; added: number; note?: string }[] = [];
  let total = 0;
  const started = Date.now();
  for (const brand of brands ?? []) {
    const { data: products } = await db.from('products').select('id, name, product_url, image_url').eq('brand_id', brand.id).eq('status', 'published');
    for (const p of products ?? []) {
      if (Date.now() - started > 120_000) { report.push({ brand: brand.name, product: p.name, found: 0, added: 0, note: 'temps écoulé, au prochain passage' }); continue; }
      if (!p.product_url?.startsWith('https://')) { report.push({ brand: brand.name, product: p.name, found: 0, added: 0, note: 'pas d’adresse boutique' }); continue; }
      let imgs: Awaited<ReturnType<typeof shopImages>> = [];
      try { imgs = await shopImages(p.product_url); } catch { report.push({ brand: brand.name, product: p.name, found: 0, added: 0, note: 'boutique illisible' }); continue; }
      const { data: existing } = await db.from('product_images').select('image_url, position').eq('product_id', p.id);
      const have = new Set([p.image_url, ...(existing ?? []).map((e) => e.image_url)].filter(Boolean).map((u) => key(u as string)));
      let pos = Math.max(0, ...(existing ?? []).map((e) => e.position as number));
      const rows = imgs.filter((m) => !have.has(key(m.src))).map((m) => ({ product_id: p.id, position: ++pos, image_url: m.src, width: m.width, height: m.height,
        alt_text: `${p.name}, ${brand.name}`, origin: 'boutique', credit: brand.name }));
      if (rows.length && !body.dry_run) {
        const { error } = await db.from('product_images').insert(rows);
        if (error) { report.push({ brand: brand.name, product: p.name, found: imgs.length, added: 0, note: error.message }); continue; }
      }
      total += rows.length; report.push({ brand: brand.name, product: p.name, found: imgs.length, added: rows.length });
    }
  }
  return json({ brand: brands?.length === 1 ? brands[0].name : `${brands?.length ?? 0} marques`, dry_run: !!body.dry_run, total, report });
});
