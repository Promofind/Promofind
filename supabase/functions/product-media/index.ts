// Photos officielles d'un article : lit la fiche publique de la boutique de la marque (Shopify),
// en lecture seule, pour proposer d'autres photos (portées) dans l'outil d'épingles Pinterest.
// Réservé à l'équipe connectée. L'adresse lue vient uniquement de la base : aucune adresse libre.
import { corsHeaders, identify, json, serviceClient } from '../_shared/common.ts';

const isUuid = (v: string | null) => !!v && /^[0-9a-f-]{36}$/i.test(v);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const db = serviceClient();
  const caller = await identify(req, db);
  if (!caller || (caller.kind === 'user' && !caller.isStaff)) return json({ error: 'Accès réservé à l’équipe' }, 401);
  const id = new URL(req.url).searchParams.get('product');
  if (!isUuid(id)) return json({ error: 'Article inconnu' }, 400);
  const { data: p } = await db.from('products').select('id, product_url, image_url').eq('id', id!).single();
  if (!p?.product_url || !p.product_url.startsWith('https://')) return json({ images: [] });
  try {
    const u = new URL(p.product_url); u.search = ''; u.hash = '';
    const r = await fetch(`${u.toString().replace(/\/$/, '')}.js`, { headers: { Accept: 'application/json' } });
    if (!r.ok) return json({ images: [], note: 'La boutique ne publie pas la liste de ses photos.' });
    const d = await r.json() as { images?: string[]; media?: { media_type: string; src?: string; width?: number; height?: number }[] };
    const list = (d.media?.filter((m) => m.media_type === 'image' && m.src).map((m) => ({ src: m.src!, width: m.width ?? null, height: m.height ?? null })) ?? (d.images ?? []).map((s) => ({ src: s, width: null, height: null })))
      .map((m) => ({ ...m, src: m.src.startsWith('//') ? `https:${m.src}` : m.src }))
      .filter((m) => m.src.startsWith('https://'))
      .slice(0, 12);
    return json({ images: list });
  } catch {
    return json({ images: [], note: 'Photos supplémentaires indisponibles pour cette boutique.' });
  }
});
