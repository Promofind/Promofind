// Cloudflare Pages Function : ajoute le bon titre, la description et l'image de partage
// pour les vitrines et les produits, afin que Google, WhatsApp ou LinkedIn affichent un aperçu correct.
// Variables à définir dans Cloudflare (Settings > Environment variables) : SUPABASE_URL, SUPABASE_ANON_KEY.
interface Env { SUPABASE_URL: string; SUPABASE_ANON_KEY: string; ASSETS: { fetch: (r: Request) => Promise<Response> } }
type Ctx = { request: Request; env: Env; next: () => Promise<Response> };

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function rest<T>(env: Env, path: string): Promise<T[]> {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${env.SUPABASE_ANON_KEY}` } });
  return r.ok ? ((await r.json()) as T[]) : [];
}
const media = (env: Env, p: string | null) => (!p ? null : p.startsWith('https://') ? p : `${env.SUPABASE_URL}/storage/v1/object/public/media/${p}`);

export const onRequest = async (ctx: Ctx): Promise<Response> => {
  const url = new URL(ctx.request.url);
  const res = await ctx.next();
  if (!ctx.env.SUPABASE_URL || !(res.headers.get('content-type') ?? '').includes('text/html')) return res;
  const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  let meta: { title: string; description: string; image: string | null; jsonld?: object } | null = null;
  try {
    if (parts[0] === 'marques' && parts.length === 2) {
      const [b] = await rest<{ id: string; name: string; tagline: string | null; banner_path: string | null; logo_path: string | null; website_url: string | null }>(ctx.env, `brands?select=id,name,tagline,banner_path,logo_path,website_url&slug=eq.${encodeURIComponent(parts[1])}&kind=eq.independent&status=eq.published`);
      if (b) {
        const [sf] = await rest<{ seo_title: string | null; seo_description: string | null }>(ctx.env, `storefronts?select=seo_title,seo_description&brand_id=eq.${b.id}&status=eq.published`);
        if (sf) meta = { title: sf.seo_title || `${b.name} · PromoFind`, description: sf.seo_description || b.tagline || `Découvrez la vitrine de ${b.name} sur PromoFind.`, image: media(ctx.env, b.banner_path ?? b.logo_path),
          jsonld: { '@context': 'https://schema.org', '@type': 'Organization', name: b.name, url: b.website_url ?? undefined, logo: media(ctx.env, b.logo_path) ?? undefined } };
      }
    } else if ((parts[0] === 'marques' || parts[0] === 'classiques') && parts.length === 3) {
      const [p] = await rest<{ name: string; brand_name: string; description: string | null; image_path: string | null; image_url: string | null; current_price: number | null; currency: string; verification_status: string; availability: string }>(ctx.env,
        `public_products?select=name,brand_name,description,image_path,image_url,current_price,currency,verification_status,availability&brand_slug=eq.${encodeURIComponent(parts[1])}&slug=eq.${encodeURIComponent(parts[2])}`);
      if (p) {
        const offer = p.verification_status === 'verified' && p.current_price !== null
          ? { '@type': 'Offer', price: p.current_price, priceCurrency: p.currency, availability: p.availability === 'in_stock' ? 'https://schema.org/InStock' : p.availability === 'out_of_stock' ? 'https://schema.org/OutOfStock' : undefined }
          : undefined;
        meta = { title: `${p.name}, ${p.brand_name} · PromoFind`, description: (p.description ?? `${p.name} de ${p.brand_name}, prix vérifié et daté sur PromoFind.`).slice(0, 160), image: p.image_url ?? media(ctx.env, p.image_path),
          jsonld: { '@context': 'https://schema.org', '@type': 'Product', name: p.name, brand: { '@type': 'Brand', name: p.brand_name }, image: p.image_url ?? media(ctx.env, p.image_path) ?? undefined, offers: offer } };
      }
    }
  } catch { return res; }
  if (!meta) return res;
  const m = meta;
  const tags = `<title>${esc(m.title)}</title><meta name="description" content="${esc(m.description)}" /><meta property="og:title" content="${esc(m.title)}" /><meta property="og:description" content="${esc(m.description)}" /><meta property="og:url" content="${esc(url.toString())}" /><link rel="canonical" href="${esc(url.origin + url.pathname)}" />${m.image ? `<meta property="og:image" content="${esc(m.image)}" /><meta name="twitter:card" content="summary_large_image" />` : ''}${m.jsonld ? `<script type="application/ld+json">${JSON.stringify(m.jsonld).replace(/</g, '\\u003c')}</script>` : ''}`;
  let html = await res.text();
  html = html.replace(/<title>[\s\S]*?<\/title>/, '').replace(/<meta name="description"[^>]*>/, '').replace(/<meta property="og:(title|description)"[^>]*>/g, '').replace('</head>', `${tags}</head>`);
  return new Response(html, { status: res.status, headers: res.headers });
};
