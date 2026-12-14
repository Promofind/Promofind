// Cloudflare Pages Function : ajoute le bon titre, la description et l'image de partage
// pour les vitrines et les produits, afin que Google, WhatsApp ou LinkedIn affichent un aperçu correct.
// Variables à définir dans Cloudflare (Settings > Environment variables) : SUPABASE_URL, SUPABASE_ANON_KEY.
interface Env { SUPABASE_URL: string; SUPABASE_ANON_KEY: string; ASSETS: { fetch: (r: Request) => Promise<Response> } }
type Ctx = { request: Request; env: Env; next: () => Promise<Response> };

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Clé publique (lecture seule, déjà utilisée par le site) : sert de secours si la variable Cloudflare est absente ou invalide.
const PUBLIC_URL = 'https://xwwlocbviicdahuqqjqp.supabase.co';
const PUBLIC_KEY = 'sb_publishable_m-52XapO61XNl8FRjddMBg_FmjOe2YD';
async function rest<T>(env: Env, path: string): Promise<T[]> {
  const tries: [string, string][] = [];
  if (env.SUPABASE_URL && env.SUPABASE_ANON_KEY) tries.push([env.SUPABASE_URL.replace(/\/+$/, ''), env.SUPABASE_ANON_KEY]);
  tries.push([PUBLIC_URL, PUBLIC_KEY]);
  for (const [base, key] of tries) {
    try {
      const r = await fetch(`${base}/rest/v1/${path}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
      if (r.ok) return (await r.json()) as T[];
    } catch { /* essai suivant */ }
  }
  return [];
}
const media = (env: Env, p: string | null) => (!p ? null : p.startsWith('https://') ? p : `${(env.SUPABASE_URL || PUBLIC_URL).replace(/\/+$/, '')}/storage/v1/object/public/media/${p}`);

export const onRequest = async (ctx: Ctx): Promise<Response> => {
  const url = new URL(ctx.request.url);
  const res = await ctx.next();
  if (!(res.headers.get('content-type') ?? '').includes('text/html')) return res;
  const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  let meta: { title: string; description: string; image: string | null; jsonld?: object; body?: string } | null = null;
  const eur = (n: number | null) => (n === null ? '' : `${String(n).replace('.', ',')} €`);
  try {
    if (parts[0] === 'marques' && parts.length === 2) {
      const [b] = await rest<{ id: string; name: string; tagline: string | null; banner_path: string | null; logo_path: string | null; website_url: string | null }>(ctx.env, `brands?select=id,name,tagline,banner_path,logo_path,website_url&slug=eq.${encodeURIComponent(parts[1])}&kind=eq.independent&status=eq.published`);
      if (b) {
        const [sf] = await rest<{ seo_title: string | null; seo_description: string | null }>(ctx.env, `storefronts?select=seo_title,seo_description&brand_id=eq.${b.id}&status=eq.published`);
        if (sf) {
          const prods = await rest<{ name: string; slug: string; current_price: number | null; verification_status: string }>(ctx.env, `public_products?select=name,slug,current_price,verification_status&brand_slug=eq.${encodeURIComponent(parts[1])}&limit=60`);
          const list = prods.map((x) => `<li><a href="/marques/${esc(parts[1])}/${esc(x.slug)}">${esc(x.name)}</a>${x.verification_status === 'verified' && x.current_price !== null ? ` · ${esc(eur(x.current_price))}` : ''}</li>`).join('');
          meta = { title: sf.seo_title || `${b.name} · PromoFind`, description: sf.seo_description || b.tagline || `Découvrez la vitrine de ${b.name} sur PromoFind.`, image: media(ctx.env, b.banner_path ?? b.logo_path),
            jsonld: { '@context': 'https://schema.org', '@type': 'Organization', name: b.name, url: b.website_url ?? undefined, logo: media(ctx.env, b.logo_path) ?? undefined },
            body: `<main><h1>${esc(b.name)}, marque indépendante sur PromoFind</h1>${b.tagline ? `<p>${esc(b.tagline)}</p>` : ''}${list ? `<h2>Articles de ${esc(b.name)}</h2><ul>${list}</ul>` : ''}<p><a href="/marques">Toutes les marques</a></p></main>` };
        }
      }
    } else if ((parts[0] === 'marques' || parts[0] === 'classiques') && parts.length === 3) {
      const [p] = await rest<{ name: string; brand_name: string; description: string | null; image_path: string | null; image_url: string | null; current_price: number | null; currency: string; verification_status: string; availability: string }>(ctx.env,
        `public_products?select=name,brand_name,description,image_path,image_url,current_price,currency,verification_status,availability&brand_slug=eq.${encodeURIComponent(parts[1])}&slug=eq.${encodeURIComponent(parts[2])}`);
      if (p) {
        const offer = p.verification_status === 'verified' && p.current_price !== null
          ? { '@type': 'Offer', price: p.current_price, priceCurrency: p.currency, availability: p.availability === 'in_stock' ? 'https://schema.org/InStock' : p.availability === 'out_of_stock' ? 'https://schema.org/OutOfStock' : undefined }
          : undefined;
        meta = { title: `${p.name}, ${p.brand_name} · PromoFind`, description: (p.description ?? `${p.name} de ${p.brand_name}, prix vérifié et daté sur PromoFind.`).slice(0, 160), image: p.image_url ?? media(ctx.env, p.image_path),
          jsonld: { '@context': 'https://schema.org', '@type': 'Product', name: p.name, brand: { '@type': 'Brand', name: p.brand_name }, image: p.image_url ?? media(ctx.env, p.image_path) ?? undefined, offers: offer },
          body: `<main><h1>${esc(p.name)}</h1><p>Marque : <a href="/${esc(parts[0])}/${esc(parts[1])}">${esc(p.brand_name)}</a></p>${offer ? `<p>Prix vérifié : ${esc(eur(p.current_price))}</p>` : ''}${p.description ? `<p>${esc(p.description)}</p>` : ''}</main>` };
      }
    }
  } catch { return res; }
  if (!meta) {
    if (url.pathname.startsWith('/admin')) return res;
    const h = await res.text();
    return new Response(h.includes('rel="canonical"') ? h : h.replace('</head>', `<link rel="canonical" href="${esc(url.origin + (url.pathname === '/' ? '/' : url.pathname.replace(/\/+$/, '')))}" /></head>`), { status: res.status, headers: res.headers });
  }
  const m = meta;
  const tags = `<title>${esc(m.title)}</title><meta name="description" content="${esc(m.description)}" /><meta property="og:title" content="${esc(m.title)}" /><meta property="og:description" content="${esc(m.description)}" /><meta property="og:url" content="${esc(url.toString())}" /><link rel="canonical" href="${esc(url.origin + url.pathname.replace(/\/+$/, ''))}" />${m.image ? `<meta property="og:image" content="${esc(m.image)}" /><meta name="twitter:card" content="summary_large_image" />` : ''}${m.jsonld ? `<script type="application/ld+json">${JSON.stringify(m.jsonld).replace(/</g, '\\u003c')}</script>` : ''}`;
  let html = await res.text();
  html = html.replace(/<title>[\s\S]*?<\/title>/, '').replace(/<meta name="description"[^>]*>/, '').replace(/<meta property="og:(title|description)"[^>]*>/g, '').replace('</head>', `${tags}</head>`);
  if (m.body) html = html.replace('<div id="root"></div>', `<div id="root">${m.body}</div>`);
  return new Response(html, { status: res.status, headers: res.headers });
};
