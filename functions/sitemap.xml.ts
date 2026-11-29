// Cloudflare Pages Function : plan du site généré depuis la base (vitrines et produits publiés).
interface Env { SUPABASE_URL: string; SUPABASE_ANON_KEY: string }

async function rest<T>(env: Env, path: string): Promise<T[]> {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${env.SUPABASE_ANON_KEY}` } });
  return r.ok ? ((await r.json()) as T[]) : [];
}

export const onRequest = async ({ request, env }: { request: Request; env: Env }): Promise<Response> => {
  const origin = new URL(request.url).origin;
  const fixed = ['/', '/marques', '/pepites', '/classiques', '/promotions', '/partenaires', '/a-propos'];
  const [brands, storefronts, products] = await Promise.all([
    rest<{ id: string; slug: string; updated_at: string }>(env, 'brands?select=id,slug,updated_at&kind=eq.independent&status=eq.published'),
    rest<{ brand_id: string }>(env, 'storefronts?select=brand_id&status=eq.published'),
    rest<{ brand_slug: string; slug: string; brand_kind: string; last_checked_at: string | null }>(env, 'public_products?select=brand_slug,slug,brand_kind,last_checked_at&limit=45000'),
  ]);
  const live = new Set(storefronts.map((s) => s.brand_id));
  const urls = [
    ...fixed.map((p) => `<url><loc>${origin}${p}</loc></url>`),
    ...brands.filter((b) => live.has(b.id)).map((b) => `<url><loc>${origin}/marques/${b.slug}</loc><lastmod>${b.updated_at.slice(0, 10)}</lastmod></url>`),
    ...products.map((p) => `<url><loc>${origin}/${p.brand_kind === 'independent' ? 'marques' : 'classiques'}/${p.brand_slug}/${p.slug}</loc>${p.last_checked_at ? `<lastmod>${p.last_checked_at.slice(0, 10)}</lastmod>` : ''}</url>`),
  ];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
};
