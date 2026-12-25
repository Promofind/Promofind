// Import des photos officielles d'une marque dans la galerie des fiches (table product_images).
// Réservé à l'équipe. Lit la fiche publique de la boutique (Shopify « .js ») de chaque pièce, dans l'ordre de la boutique.
// N'importe que pour une marque qui a donné son accord photo. Ne supprime rien, ne touche ni aux produits ni à la photo principale.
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
  const body = await req.json().catch(() => ({})) as { brand_id?: string; dry_run?: boolean };
  if (!isUuid(body.brand_id)) return json({ error: 'Marque inconnue' }, 400);
  const { data: brand } = await db.from('brands').select('id, name, photo_consent_at').eq('id', body.brand_id!).single();
  if (!brand) return json({ error: 'Marque inconnue' }, 404);
  if (!brand.photo_consent_at) return json({ error: `Aucun accord photo enregistré pour ${brand.name} : import refusé.` }, 403);
  const { data: products } = await db.from('products').select('id, name, product_url, image_url').eq('brand_id', brand.id).eq('status', 'published');
  const report: { product: string; found: number; added: number; note?: string }[] = [];
  let total = 0;
  for (const p of products ?? []) {
    if (!p.product_url?.startsWith('https://')) { report.push({ product: p.name, found: 0, added: 0, note: 'pas d’adresse boutique' }); continue; }
    let imgs: Awaited<ReturnType<typeof shopImages>> = [];
    try { imgs = await shopImages(p.product_url); } catch { report.push({ product: p.name, found: 0, added: 0, note: 'boutique illisible' }); continue; }
    const { data: existing } = await db.from('product_images').select('image_url, position').eq('product_id', p.id);
    const have = new Set([p.image_url, ...(existing ?? []).map((e) => e.image_url)].filter(Boolean).map((u) => key(u as string)));
    let pos = Math.max(0, ...(existing ?? []).map((e) => e.position as number));
    const rows = imgs.filter((m) => !have.has(key(m.src))).map((m) => ({ product_id: p.id, position: ++pos, image_url: m.src, width: m.width, height: m.height }));
    if (rows.length && !body.dry_run) {
      const { error } = await db.from('product_images').insert(rows);
      if (error) { report.push({ product: p.name, found: imgs.length, added: 0, note: error.message }); continue; }
    }
    total += rows.length; report.push({ product: p.name, found: imgs.length, added: rows.length });
  }
  return json({ brand: brand.name, dry_run: !!body.dry_run, total, report });
});
