// Worker PromoFind : sert le site, génère le plan du site pour Google
// et donne à chaque vitrine son propre titre, sa description et son aperçu de partage.
interface Env { ASSETS: { fetch: (r: Request | string) => Promise<Response> }; SUPABASE_URL: string; SUPABASE_ANON_KEY: string }
type Brand = { id: string; slug: string; name: string; tagline: string | null; description: string | null; banner_url: string | null; logo_url: string | null; updated_at: string };

const SITE = 'https://promofind.fr';
type Prod = { name: string; slug: string; brand_name: string; brand_slug: string; brand_kind: string; description: string | null; image_url: string | null; current_price: number | null; currency: string; verification_status: string; availability: string };
const eur = (n: number | null) => (n === null ? '' : `${Number(n).toFixed(2).replace('.', ',').replace(',00', '')} €`);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

async function rest<T>(env: Env, path: string): Promise<T[]> {
  try {
    const r = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${env.SUPABASE_ANON_KEY}` }, cf: { cacheTtl: 300 } } as RequestInit);
    return r.ok ? ((await r.json()) as T[]) : [];
  } catch { return []; }
}

async function sitemap(env: Env): Promise<Response> {
  const fixed = ['/', '/marques', '/pepites', '/classiques', '/promotions', '/partenaires'];
  const [brands, storefronts, products] = await Promise.all([
    rest<Brand>(env, 'brands?select=id,slug,updated_at&kind=eq.independent&status=eq.published'),
    rest<{ brand_id: string }>(env, 'storefronts?select=brand_id&status=eq.published'),
    rest<{ brand_slug: string; slug: string; brand_kind: string; last_checked_at: string | null }>(env, 'public_products?select=brand_slug,slug,brand_kind,last_checked_at&limit=45000'),
  ]);
  const live = new Set(storefronts.map((s) => s.brand_id));
  const urls = [
    ...fixed.map((p) => `<url><loc>${SITE}${p}</loc></url>`),
    ...brands.filter((b) => live.has(b.id)).map((b) => `<url><loc>${SITE}/marques/${b.slug}</loc><lastmod>${b.updated_at.slice(0, 10)}</lastmod></url>`),
    ...products.map((p) => `<url><loc>${SITE}/${p.brand_kind === 'independent' ? 'marques' : 'classiques'}/${p.brand_slug}/${p.slug}</loc>${p.last_checked_at ? `<lastmod>${p.last_checked_at.slice(0, 10)}</lastmod>` : ''}</url>`),
  ];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}

/** Remplace le titre, la description et l'aperçu de partage dans la page */
function withMeta(res: Response, m: { title: string; description: string; url: string; image?: string | null; jsonld?: object; body?: string }): Response {
  const tags = [
    `<link rel="canonical" href="${esc(m.url)}" />`,
    `<meta property="og:url" content="${esc(m.url)}" />`,
    `<meta property="og:site_name" content="PromoFind" />`,
    `<meta name="twitter:card" content="${m.image ? 'summary_large_image' : 'summary'}" />`,
    m.image ? `<meta property="og:image" content="${esc(m.image)}" /><meta name="twitter:image" content="${esc(m.image)}" />` : '',
    m.jsonld ? `<script type="application/ld+json">${JSON.stringify(m.jsonld).replace(/</g, '\\u003c')}</script>` : '',
  ].join('');
  return new HTMLRewriter()
    .on('title', { element(e) { e.setInnerContent(m.title); } })
    .on('meta[name="description"]', { element(e) { e.setAttribute('content', m.description); } })
    .on('meta[property="og:title"]', { element(e) { e.setAttribute('content', m.title); } })
    .on('meta[property="og:description"]', { element(e) { e.setAttribute('content', m.description); } })
    .on('head', { element(e) { e.append(tags, { html: true }); } })
    // Texte lisible par Google avant le chargement du site (React le remplace ensuite)
    .on('div#root', { element(e) { if (m.body) e.setInnerContent(m.body, { html: true }); } })
    .transform(res);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    // www.promofind.fr → promofind.fr (une seule adresse pour Google)
    if (url.hostname === 'www.promofind.fr') return Response.redirect(`${SITE}${url.pathname}${url.search}`, 301);
    if (url.pathname === '/sitemap.xml') return sitemap(env);

    const page = await env.ASSETS.fetch(new Request(new URL('/', url), request));
    // Page produit : titre, description, canonical et texte propres à chaque article (sinon Google les prend pour des doublons)
    const pm = url.pathname.match(/^\/(marques|classiques)\/([a-z0-9-]+)\/([a-z0-9-]+)\/?$/);
    if (pm) {
      const [p] = await rest<Prod>(env, `public_products?select=name,slug,brand_name,brand_slug,brand_kind,description,image_url,current_price,currency,verification_status,availability&brand_slug=eq.${pm[2]}&slug=eq.${pm[3]}&limit=1`);
      if (p) {
        const priced = p.verification_status === 'verified' && p.current_price !== null;
        const description = (p.description?.trim() || `${p.name} de ${p.brand_name}${priced ? `, ${eur(p.current_price)}` : ''}. Prix vérifié et daté sur PromoFind.`).slice(0, 160);
        const canon = `${SITE}/${pm[1]}/${p.brand_slug}/${p.slug}`;
        const body = `<main><h1>${esc(p.name)}</h1><p>Marque : <a href="/${pm[1]}/${esc(p.brand_slug)}">${esc(p.brand_name)}</a></p>${priced ? `<p>Prix vérifié : ${esc(eur(p.current_price))}</p>` : ''}${p.description ? `<p>${esc(p.description)}</p>` : ''}</main>`;
        const offers = priced ? { '@type': 'Offer', url: canon, price: p.current_price, priceCurrency: p.currency || 'EUR', availability: p.availability === 'in_stock' ? 'https://schema.org/InStock' : p.availability === 'out_of_stock' ? 'https://schema.org/OutOfStock' : undefined } : undefined;
        return withMeta(page, { title: `${p.name} - ${p.brand_name} | PromoFind`, description, url: canon, image: p.image_url,
          jsonld: { '@context': 'https://schema.org', '@type': 'Product', name: p.name, brand: { '@type': 'Brand', name: p.brand_name }, image: p.image_url ?? undefined, description, offers }, body });
      }
    }
    const m = url.pathname.match(/^\/(?:marques|classiques)\/([a-z0-9-]+)\/?$/);
    if (m) {
      const [b] = await rest<Brand>(env, `brands?select=id,slug,name,tagline,description,banner_url,logo_url,updated_at&slug=eq.${m[1]}&status=eq.published&limit=1`);
      if (b) {
        const description = (b.description || b.tagline || `Découvrez la vitrine de ${b.name} sur PromoFind.`).slice(0, 160);
        const prods = await rest<{ name: string; slug: string; current_price: number | null; verification_status: string }>(env, `public_products?select=name,slug,current_price,verification_status&brand_slug=eq.${b.slug}&limit=80`);
        const list = prods.map((x) => `<li><a href="/marques/${esc(b.slug)}/${esc(x.slug)}">${esc(x.name)}</a>${x.verification_status === 'verified' && x.current_price !== null ? ` : ${esc(eur(x.current_price))}` : ''}</li>`).join('');
        const body = `<main><h1>${esc(b.name)}, marque indépendante</h1><p>${esc(description)}</p>${list ? `<h2>Les articles ${esc(b.name)} sur PromoFind</h2><ul>${list}</ul>` : ''}<p><a href="/marques">Toutes les marques indépendantes</a></p></main>`;
        return withMeta(page, { title: `${b.name} : la vitrine sur PromoFind`, description, url: `${SITE}/marques/${b.slug}`, image: b.banner_url || b.logo_url, body });
      }
    }
    if (['/mentions-legales', '/confidentialite', '/cookies', '/cgu'].includes(url.pathname)) {
      // Pages juridiques : utiles aux visiteurs, mais on ne veut pas qu'elles prennent la place des vitrines dans Google
      return new HTMLRewriter().on('head', { element(e) { e.append('<meta name="robots" content="noindex, follow" />', { html: true }); } }).transform(page);
    }
    if (url.pathname === '/marques') {
      return withMeta(page, { title: 'Les vitrines des marques indépendantes | PromoFind', description: 'Streetwear et mode indépendante française : chaque marque dans son univers, avec des prix vérifiés.', url: `${SITE}/marques`, image: `${SITE}/og-accueil.jpg` });
    }
    return withMeta(page, { title: 'PromoFind : marques indépendantes et prix vérifiés', description: 'Découvrez des marques de streetwear indépendantes françaises, vitrine par vitrine, avec des prix vérifiés et datés.', url: `${SITE}${url.pathname === '/' ? '/' : url.pathname.replace(/\/+$/, '')}`, image: `${SITE}/og-accueil.jpg` });
  },
};
