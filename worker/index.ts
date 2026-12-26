// Worker PromoFind : sert le site, génère le plan du site pour Google
// et donne à chaque vitrine son propre titre, sa description et son aperçu de partage.
interface Env { ASSETS: { fetch: (r: Request | string) => Promise<Response> }; SUPABASE_URL: string; SUPABASE_ANON_KEY: string }
type Brand = { id: string; slug: string; name: string; tagline: string | null; description: string | null; banner_url: string | null; logo_url: string | null; updated_at: string };

const SITE = 'https://promofind.fr';
type Prod = { id: string; brand_id: string; name: string; slug: string; brand_name: string; brand_slug: string; brand_kind: string; description: string | null; image_url: string | null; image_path: string | null; brand_universes: string[] | null; current_price: number | null; currency: string; verification_status: string; availability: string };
const SYM: Record<string, string> = { EUR: '€', GBP: '£', USD: '$', JPY: '¥' };
const eur = (n: number | null, cur?: string | null) => (n === null ? '' : `${(cur === 'JPY' ? Math.round(Number(n)).toLocaleString('fr-FR') : Number(n).toFixed(2).replace('.', ',').replace(',00', ''))} ${SYM[(cur || 'EUR').toUpperCase()] ?? cur}`);
const media = (env: { SUPABASE_URL: string }, path: string | null | undefined, url: string | null | undefined) => url || (path ? (path.startsWith('https://') ? path : `${env.SUPABASE_URL}/storage/v1/object/public/media/${path}`) : null);
const crumbs = (items: [string, string][]) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) });
// Ordre stable mais propre à chaque fiche (pas de hasard : Google doit voir la même page à chaque passage)
const hash = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; };
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

async function rest<T>(env: Env, path: string): Promise<T[]> {
  try {
    const r = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${env.SUPABASE_ANON_KEY}` }, cf: { cacheTtl: 300 } } as RequestInit);
    return r.ok ? ((await r.json()) as T[]) : [];
  } catch { return []; }
}

async function sitemap(env: Env): Promise<Response> {
  const fixed = ['/', '/explorer', '/marques', '/pepites', '/classiques', '/promotions', '/partenaires', '/univers', '/vu-sur-tiktok', ...UNIS.map((u) => `/univers/${u.slug}`)];
  const [brands, storefronts, products] = await Promise.all([
    rest<Brand>(env, 'brands?select=id,slug,updated_at&kind=eq.independent&status=eq.published'),
    rest<{ brand_id: string }>(env, 'storefronts?select=brand_id&status=eq.published'),
    rest<{ brand_id: string; brand_slug: string; slug: string; name: string; brand_kind: string; last_checked_at: string | null; image_url: string | null; image_path: string | null }>(env, 'public_products?select=brand_id,brand_slug,slug,name,brand_kind,last_checked_at,image_url,image_path&limit=45000'),
  ]);
  const live = new Set(storefronts.map((s) => s.brand_id));
  const withProducts = new Set(products.map((p) => p.brand_id));
  const urls = [
    ...fixed.map((p) => `<url><loc>${SITE}${p}</loc></url>`),
    // Une vitrine sans aucun article est une page vide pour Google : elle reste hors du plan du site
    ...brands.filter((b) => live.has(b.id) && withProducts.has(b.id)).map((b) => `<url><loc>${SITE}/marques/${b.slug}</loc><lastmod>${b.updated_at.slice(0, 10)}</lastmod></url>`),
    ...products.map((p) => {
      const img = media(env, p.image_path, p.image_url);
      return `<url><loc>${SITE}/${p.brand_kind === 'independent' ? 'marques' : 'classiques'}/${p.brand_slug}/${p.slug}</loc>${p.last_checked_at ? `<lastmod>${p.last_checked_at.slice(0, 10)}</lastmod>` : ''}${img ? `<image:image><image:loc>${esc(img)}</image:loc></image:image>` : ''}</url>`;
    }),
  ];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">${urls.join('')}</urlset>`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}

/** Remplace le titre, la description et l'aperçu de partage dans la page */
// Les univers (même liste que src/lib/universes.ts)
const UNIS = [
  { slug: 'workwear-et-denim', label: 'Workwear et denim', blurb: 'Denim brut, toiles solides, coupes de travail' },
  { slug: 'maille', label: 'Maille', blurb: 'Tricots, textures et pulls qui ont du caractère' },
  { slug: 'techwear', label: 'Techwear', blurb: 'Matières techniques, détails fonctionnels' },
  { slug: 'minimal', label: 'Minimal', blurb: 'Peu de choses, mais les bonnes' },
  { slug: 'graphique', label: 'Graphique', blurb: 'Dessins, imprimés et pièces qui se remarquent' },
  { slug: 'retro', label: 'Rétro', blurb: 'Clubs imaginaires, western et inspirations d’époque' },
  { slug: 'avant-garde', label: 'Avant-garde', blurb: 'Formes uniques, volumes et pièces qui ne ressemblent à rien d’autre' },
  { slug: 'y2k', label: 'Y2K', blurb: 'Rubans, strass, dentelle et clins d’œil aux années 2000' },
  { slug: 'camo', label: 'Camo', blurb: 'Camouflages revisités, délavés, upcyclés ou dessinés maison' },
  { slug: 'reliefs-et-textures', label: 'Reliefs et textures', blurb: 'Matières en relief, gaufrées, matelassées ou superposées' },
  { slug: 'streetwear', label: 'Streetwear', blurb: 'Culture de rue, drops et pièces du quotidien' },
  { slug: 'basiques', label: 'Basiques', blurb: 'Les essentiels bien faits' },
];
function withMeta(res: Response, m: { title: string; description: string; url: string; image?: string | null; jsonld?: object | object[]; body?: string }): Response {
  const tags = [
    `<link rel="canonical" href="${esc(m.url)}" />`,
    `<meta property="og:url" content="${esc(m.url)}" />`,
    `<meta property="og:site_name" content="PromoFind" />`,
    `<meta name="twitter:card" content="${m.image ? 'summary_large_image' : 'summary'}" />`,
    m.image ? `<meta property="og:image" content="${esc(m.image)}" /><meta name="twitter:image" content="${esc(m.image)}" />` : '',
    ...(m.jsonld ? (Array.isArray(m.jsonld) ? m.jsonld : [m.jsonld]) : []).map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`),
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
    if (url.protocol === 'http:' && url.hostname.endsWith('promofind.fr')) return Response.redirect(`${SITE}${url.pathname}${url.search}`, 301);
    if (url.hostname === 'www.promofind.fr') return Response.redirect(`${SITE}${url.pathname}${url.search}`, 301);
    if (url.pathname === '/sitemap.xml') return sitemap(env);

    const page = await env.ASSETS.fetch(new Request(new URL('/', url), request));
    // Page produit : titre, description, canonical et texte propres à chaque article (sinon Google les prend pour des doublons)
    const noindex404 = () => new HTMLRewriter().on('head', { element(e) { e.append('<meta name="robots" content="noindex, follow" />', { html: true }); } }).transform(new Response(page.body, { status: 404, headers: page.headers }));
    const pm = url.pathname.match(/^\/(marques|classiques)\/([a-z0-9-]+)\/([a-z0-9-]+)\/?$/);
    if (pm) {
      const kind = pm[1] === 'marques' ? 'independent' : 'retailer';
      const [p] = await rest<Prod>(env, `public_products?select=id,brand_id,name,slug,brand_name,brand_slug,brand_kind,description,image_url,image_path,brand_universes,current_price,currency,verification_status,availability&brand_slug=eq.${pm[2]}&slug=eq.${pm[3]}&brand_kind=eq.${kind}&limit=1`);
      if (p) {
        const priced = p.verification_status === 'verified' && p.current_price !== null;
        const price = priced ? eur(p.current_price, p.currency) : '';
        const description = (p.description?.trim() || `${p.name} de ${p.brand_name}${priced ? `, ${price}` : ''}. Prix vérifié et daté sur PromoFind.`).slice(0, 160);
        const canon = `${SITE}/${pm[1]}/${p.brand_slug}/${p.slug}`;
        const img = media(env, p.image_path, p.image_url);
        const unis = (p.brand_universes ?? []).map((l) => UNIS.find((u) => u.label === l)).filter((u): u is typeof UNIS[number] => !!u && u.slug !== 'basiques');
        const alt = `${p.name}, ${p.brand_name}${unis[0] ? `, univers ${unis[0].label.toLowerCase()}` : ''}`;
        const more = await rest<{ name: string; slug: string }>(env, `public_products?select=name,slug&brand_id=eq.${p.brand_id}&slug=neq.${p.slug}&limit=8`);
        // Pièces d'autres marques du même univers : liens propres à chaque fiche, pour que Google voie qu'elles ne se ressemblent pas
        const near = unis[0] && kind === 'independent' ? (await rest<{ name: string; slug: string; brand_slug: string; brand_name: string }>(env, `public_products?select=name,slug,brand_slug,brand_name&brand_kind=eq.independent&is_basic=eq.false&brand_id=neq.${p.brand_id}&brand_slug=neq.rufus-paris&brand_universes=cs.${encodeURIComponent(`{"${unis[0].label}"}`)}&order=created_at.desc&limit=40`))
          .sort((x, y) => (hash(x.slug + p.slug) - hash(y.slug + p.slug))).slice(0, 6) : [];
        const brandHref = pm[1] === 'marques' ? `/marques/${esc(p.brand_slug)}` : '/classiques';
        const body = `<main><nav><a href="/">PromoFind</a> / <a href="${pm[1] === 'marques' ? '/marques' : '/classiques'}">${pm[1] === 'marques' ? 'Vitrines' : 'Classiques'}</a> / <a href="${brandHref}">${esc(p.brand_name)}</a></nav>`
          + `<h1>${esc(p.name)}</h1>${img ? `<img src="${esc(img)}" alt="${esc(alt)}" />` : ''}`
          + `<p>Marque : <a href="${brandHref}">${esc(p.brand_name)}</a></p>${priced ? `<p>Prix vérifié : ${esc(price)}</p>` : ''}${p.description ? `<p>${esc(p.description)}</p>` : ''}`
          + (unis.length ? `<p>Univers : ${unis.map((u) => `<a href="/univers/${u.slug}">${esc(u.label)}</a>`).join(' · ')}</p>` : '')
          + (more.length ? `<h2>Plus de ${esc(p.brand_name)}</h2><ul>${more.map((x) => `<li><a href="/${pm[1]}/${esc(p.brand_slug)}/${esc(x.slug)}">${esc(x.name)}</a></li>`).join('')}</ul>` : '')
          + (near.length ? `<h2>Dans l'univers ${esc(unis[0].label.toLowerCase())}, chez d'autres marques</h2><ul>${near.map((x) => `<li><a href="/marques/${esc(x.brand_slug)}/${esc(x.slug)}">${esc(x.name)}</a> (${esc(x.brand_name)})</li>`).join('')}</ul>` : '')
          + `</main>`;
        const offers = { '@type': 'Offer', url: canon, price: p.current_price, priceCurrency: p.currency || 'EUR', availability: p.availability === 'in_stock' ? 'https://schema.org/InStock' : p.availability === 'out_of_stock' ? 'https://schema.org/OutOfStock' : undefined };
        // Fiche produit Google seulement avec un prix vérifié : sans offre, Google la signale comme invalide
        const jsonld: object[] = [crumbs([['PromoFind', `${SITE}/`], [pm[1] === 'marques' ? 'Vitrines' : 'Classiques', `${SITE}/${pm[1]}`], ...(pm[1] === 'marques' ? [[p.brand_name, `${SITE}/marques/${p.brand_slug}`] as [string, string]] : []), [p.name, canon]])];
        if (priced) jsonld.unshift({ '@context': 'https://schema.org', '@type': 'Product', name: p.name, brand: { '@type': 'Brand', name: p.brand_name }, image: img ?? undefined, description, url: canon, offers });
        return withMeta(page, { title: `${p.name} - ${p.brand_name} | PromoFind`, description, url: canon, image: img, jsonld, body });
      }
      return noindex404();
    }
    const m = url.pathname.match(/^\/marques\/([a-z0-9-]+)\/?$/);
    if (m) {
      // Mêmes conditions que la page du site : marque indépendante publiée avec une vitrine publiée
      const [b] = await rest<Brand>(env, `brands?select=id,slug,name,tagline,description,banner_url,banner_path,logo_url,updated_at&slug=eq.${m[1]}&kind=eq.independent&status=eq.published&limit=1`);
      const [sf] = b ? await rest<{ id: string }>(env, `storefronts?select=id&brand_id=eq.${b.id}&status=eq.published&limit=1`) : [];
      if (b && sf) {
        const description = (b.description || b.tagline || `Découvrez la vitrine de ${b.name} sur PromoFind.`).slice(0, 160);
        const prods = await rest<{ name: string; slug: string; current_price: number | null; currency: string; verification_status: string }>(env, `public_products?select=name,slug,current_price,currency,verification_status&brand_slug=eq.${b.slug}&brand_kind=eq.independent&limit=80`);
        const list = prods.map((x) => `<li><a href="/marques/${esc(b.slug)}/${esc(x.slug)}">${esc(x.name)}</a>${x.verification_status === 'verified' && x.current_price !== null ? ` : ${esc(eur(x.current_price, x.currency))}` : ''}</li>`).join('');
        const banner = media(env, (b as { banner_path?: string | null }).banner_path, b.banner_url);
        const body = `<main><nav><a href="/">PromoFind</a> / <a href="/marques">Vitrines</a></nav><h1>${esc(b.name)}, marque indépendante</h1>${banner ? `<img src="${esc(banner)}" alt="${esc(`${b.name}, photo officielle de la marque`)}" />` : ''}<p>${esc(description)}</p>${list ? `<h2>Les articles ${esc(b.name)} sur PromoFind</h2><ul>${list}</ul>` : ''}<p><a href="/marques">Toutes les marques indépendantes</a></p></main>`;
        const res = withMeta(page, { title: `${b.name} : la vitrine sur PromoFind`, description, url: `${SITE}/marques/${b.slug}`, image: banner || b.logo_url, body,
          jsonld: crumbs([['PromoFind', `${SITE}/`], ['Vitrines', `${SITE}/marques`], [b.name, `${SITE}/marques/${b.slug}`]]) });
        // Vitrine encore vide (marque annoncée) : visible pour les visiteurs, mais pas proposée à Google
        return prods.length ? res : new HTMLRewriter().on('head', { element(e) { e.append('<meta name="robots" content="noindex, follow" />', { html: true }); } }).transform(res);
      }
      return noindex404();
    }
    if (['/mentions-legales', '/confidentialite', '/cookies', '/cgu'].includes(url.pathname)) {
      // Pages juridiques : utiles aux visiteurs, mais on ne veut pas qu'elles prennent la place des vitrines dans Google
      return new HTMLRewriter().on('head', { element(e) { e.append('<meta name="robots" content="noindex, follow" />', { html: true }); } }).transform(page);
    }
    // Pages de rubrique : chacune son titre, sa description et sa liste d'articles (sinon Google les confond avec l'accueil)
    const path = url.pathname.replace(/\/+$/, '') || '/';
    if (path === '/recherche') {
      return new HTMLRewriter().on('head', { element(e) { e.append('<meta name="robots" content="noindex, follow" />', { html: true }); } }).transform(page);
    }
    const SECTIONS: Record<string, { title: string; description: string; h1: string; query?: string }> = {
      '/pepites': { title: 'Les pépites du moment | PromoFind', description: 'Une sélection de pièces de marques indépendantes, avec leur prix vérifié et daté.', h1: 'Les pépites du moment', query: 'public_products?select=name,slug,brand_slug,brand_name,current_price,currency,verification_status&brand_kind=eq.independent&verification_status=eq.verified&order=created_at.desc&limit=40' },
      '/boutique': { title: 'La boutique PromoFind : pièces de marques indépendantes | PromoFind', description: 'Les pièces sélectionnées chez les marques indépendantes, par rayon, univers et pays. Prix vérifiés.', h1: 'La boutique PromoFind', query: 'public_products?select=name,slug,brand_slug,brand_name,current_price,currency,verification_status&brand_kind=eq.independent&verification_status=eq.verified&is_basic=eq.false&order=current_price.asc&limit=150' },
      '/classiques': { title: 'Les classiques des grandes enseignes, prix vérifiés | PromoFind', description: 'Les pièces incontournables des grandes enseignes, avec un prix relevé et daté.', h1: 'Les classiques', query: 'public_products?select=name,slug,brand_slug,brand_name,current_price,currency,verification_status&brand_kind=eq.retailer&limit=60' },
      '/promotions': { title: 'Promotions vérifiées chez les marques indépendantes | PromoFind', description: 'Les promotions en cours chez les marques indépendantes, vérifiées avant publication.', h1: 'Les promotions vérifiées' },
      '/partenaires': { title: 'Marques : rejoindre PromoFind | PromoFind', description: 'Vous êtes une marque indépendante ? Découvrez comment apparaître sur PromoFind avec votre vitrine.', h1: 'Vous êtes une marque ?' },
    };
    const sec = SECTIONS[path];
    if (sec) {
      let list = '';
      if (sec.query) {
        const rows = await rest<{ name: string; slug: string; brand_slug: string; brand_name: string; current_price: number | null; verification_status: string }>(env, sec.query);
        const base = path === '/classiques' ? 'classiques' : 'marques';
        list = rows.map((x) => `<li><a href="/${base}/${esc(x.brand_slug)}/${esc(x.slug)}">${esc(x.name)}</a> (${esc(x.brand_name)})${x.verification_status === 'verified' && x.current_price !== null ? ` : ${esc(eur(x.current_price, (x as { currency?: string }).currency))}` : ''}</li>`).join('');
      }
      const body = `<main><h1>${esc(sec.h1)}</h1><p>${esc(sec.description)}</p>${list ? `<ul>${list}</ul>` : ''}<p><a href="/marques">Toutes les marques indépendantes</a></p></main>`;
      return withMeta(page, { title: sec.title, description: sec.description, url: `${SITE}${path}`, image: `${SITE}/og-accueil.jpg`, body });
    }
    // Ancienne adresse d'article ou de vitrine qui n'existe plus : on ne la laisse pas passer pour un doublon de l'accueil
    if (/^\/(marques|classiques)\/[^/]+/.test(path)) {
      return new HTMLRewriter().on('head', { element(e) { e.append('<meta name="robots" content="noindex, follow" />', { html: true }); } }).transform(new Response(page.body, { status: 404, headers: page.headers }));
    }
    // Accueil et liste des marques : le contenu est aussi écrit en HTML, pour Google et les assistants IA qui ne lancent pas le JavaScript
    type B2 = { slug: string; name: string; tagline: string | null; universes: string[] | null; origin_country: string | null };
    const brandList = async () => {
      const bs = await rest<B2>(env, 'brands?select=slug,name,tagline,universes,origin_country&kind=eq.independent&status=eq.published&coming_soon=eq.false&order=name.asc');
      return bs.map((b) => `<li><a href="/marques/${esc(b.slug)}">${esc(b.name)}</a>${b.tagline ? ` : ${esc(b.tagline)}` : ''}${b.universes?.length ? ` (univers : ${esc(b.universes.join(', '))})` : ''}${b.origin_country ? ` (pays : ${esc(b.origin_country)})` : ''}</li>`).join('');
    };
    if (path === '/marques') {
      const d = 'Toutes les marques indépendantes de PromoFind, de tous les styles et de tous les pays, avec des prix vérifiés.';
      const body = `<main><h1>Les marques indépendantes</h1><p>${esc(d)}</p><ul>${await brandList()}</ul></main>`;
      return withMeta(page, { title: 'Les vitrines des marques indépendantes | PromoFind', description: d, url: `${SITE}/marques`, image: `${SITE}/og-accueil.jpg`, body });
    }
    if (path === '/univers') {
      const d = 'Workwear, maille, techwear, minimal, graphique, rétro, streetwear : des styles à explorer sur PromoFind, sans avoir à choisir le sien d’abord.';
      const body = `<main><h1>Les univers</h1><p>${esc(d)}</p><ul>${UNIS.map((x) => `<li><a href="/univers/${x.slug}">${esc(x.label)}</a> : ${esc(x.blurb)}</li>`).join('')}</ul></main>`;
      return withMeta(page, { title: 'Les univers de mode | PromoFind', description: d.slice(0, 160), url: `${SITE}/univers`, image: `${SITE}/og-accueil.jpg`, body });
    }
    if (path === '/explorer') {
      // Mêmes règles que la page : marques indépendantes avec accord photo, pièces en stock avec photo, hors Rufus Paris
      const d = 'Une mosaïque de vraies pièces de marques indépendantes, tous styles mélangés : hauts, bas et accessoires, dans un ordre différent à chaque visite.';
      const ok = await rest<{ id: string }>(env, 'brands?select=id&kind=eq.independent&status=eq.published&photo_consent_at=not.is.null&slug=neq.rufus-paris');
      const ps = ok.length ? await rest<{ name: string; slug: string; brand_slug: string; brand_name: string }>(env, `public_products?select=name,slug,brand_slug,brand_name&brand_id=in.(${ok.map((b) => b.id).join(',')})&brand_kind=eq.independent&availability=eq.in_stock&or=(image_url.not.is.null,image_path.not.is.null)&order=created_at.desc&limit=150`) : [];
      const li = ps.map((x) => `<li><a href="/marques/${esc(x.brand_slug)}/${esc(x.slug)}">${esc(x.name)}</a> (${esc(x.brand_name)})</li>`).join('');
      return withMeta(page, { title: 'Explorer : des pièces de marques indépendantes, tous styles mélangés | PromoFind', description: d, url: `${SITE}/explorer`, image: `${SITE}/og-accueil.jpg`, body: `<main><h1>Explorer</h1><p>${esc(d)}</p>${li ? `<ul>${li}</ul>` : ''}</main>` });
    }
    if (path === '/favoris') {
      // Page personnelle, propre à chaque navigateur : jamais dans Google
      return new HTMLRewriter().on('title', { element(e) { e.setInnerContent('Mes favoris | PromoFind'); } }).on('head', { element(e) { e.append('<meta name="robots" content="noindex, follow" />', { html: true }); } }).transform(page);
    }
    if (path === '/vu-sur-tiktok') {
      const feats = await rest<{ title: string; product_id: string }>(env, 'tiktok_features?select=title,product_id&status=eq.published&order=position.asc');
      const ids = feats.map((f) => f.product_id);
      const ps = ids.length ? await rest<{ id: string; name: string; slug: string; brand_slug: string; brand_name: string; current_price: number | null; verification_status: string }>(env, `public_products?select=id,name,slug,brand_slug,brand_name,current_price,currency,verification_status&id=in.(${ids.join(',')})`) : [];
      const li = feats.map((f) => { const x = ps.find((p) => p.id === f.product_id); return x ? `<li>${esc(f.title)} : <a href="/marques/${esc(x.brand_slug)}/${esc(x.slug)}">${esc(x.name)}</a> (${esc(x.brand_name)})${x.verification_status === 'verified' && x.current_price !== null ? ` : ${esc(eur(x.current_price, (x as { currency?: string }).currency))}` : ''}</li>` : ''; }).join('');
      const d = 'Les pièces présentées dans les vidéos TikTok de PromoFind, avec leur prix vérifié et le lien vers la marque.';
      return withMeta(page, { title: 'Vu sur TikTok | PromoFind', description: d, url: `${SITE}/vu-sur-tiktok`, image: `${SITE}/og-accueil.jpg`, body: `<main><h1>Vu sur TikTok</h1><p>${esc(d)}</p>${li ? `<ul>${li}</ul>` : ''}</main>` });
    }
    const um = path.match(/^\/univers\/([a-z0-9-]+)$/);
    if (um) {
      const u = UNIS.find((x) => x.slug === um[1]);
      if (u) {
        const enc = encodeURIComponent(`{"${u.label}"}`);
        const items = await rest<{ name: string; slug: string; brand_slug: string; brand_name: string; current_price: number | null; verification_status: string }>(env, `public_products?select=name,slug,brand_slug,brand_name,current_price,currency,verification_status&brand_kind=eq.independent&is_basic=eq.false&brand_universes=cs.${enc}&limit=120`);
        const bs = await rest<{ slug: string; name: string; tagline: string | null }>(env, `brands?select=slug,name,tagline&kind=eq.independent&status=eq.published&universes=cs.${enc}&order=name.asc`);
        const d = `${u.blurb}. Les pièces et les marques de l’univers ${u.label} sur PromoFind, avec des prix vérifiés.`;
        const il = items.map((x) => `<li><a href="/marques/${esc(x.brand_slug)}/${esc(x.slug)}">${esc(x.name)}</a> (${esc(x.brand_name)})${x.verification_status === 'verified' && x.current_price !== null ? ` : ${esc(eur(x.current_price, (x as { currency?: string }).currency))}` : ''}</li>`).join('');
        const bl = bs.map((b) => `<li><a href="/marques/${esc(b.slug)}">${esc(b.name)}</a>${b.tagline ? ` : ${esc(b.tagline)}` : ''}</li>`).join('');
        const nav = UNIS.filter((x) => x.slug !== u.slug).map((x) => `<a href="/univers/${x.slug}">${esc(x.label)}</a>`).join(' · ');
        const body = `<main><h1>Univers ${esc(u.label)}</h1><p>${esc(d)}</p>${il ? `<h2>Les pièces</h2><ul>${il}</ul>` : ''}${bl ? `<h2>Les marques</h2><ul>${bl}</ul>` : ''}<p>Autres univers : ${nav}</p></main>`;
        return withMeta(page, { title: `Univers ${u.label} : pièces et marques indépendantes | PromoFind`, description: d.slice(0, 160), url: `${SITE}/univers/${u.slug}`, image: `${SITE}/og-accueil.jpg`, body });
      }
      return new HTMLRewriter().on('head', { element(e) { e.append('<meta name="robots" content="noindex, follow" />', { html: true }); } }).transform(new Response(page.body, { status: 404, headers: page.headers }));
    }
    if (path === '/') {
      const d = 'La mode ne s’arrête pas aux marques que tu connais. PromoFind sélectionne des pièces qu’on ne voit pas partout, de tous les styles et de tous les pays, avec des prix vérifiés et datés.';
      const picks = await rest<{ name: string; slug: string; brand_slug: string; brand_name: string; current_price: number | null }>(env, 'public_products?select=name,slug,brand_slug,brand_name,current_price,currency&is_highlight=eq.true&verification_status=eq.verified&limit=24');
      const pl = picks.map((x) => `<li><a href="/marques/${esc(x.brand_slug)}/${esc(x.slug)}">${esc(x.name)}</a> (${esc(x.brand_name)})${x.current_price !== null ? ` : ${esc(eur(x.current_price, (x as { currency?: string }).currency))}` : ''}</li>`).join('');
      const body = `<main><h1>La mode ne s’arrête pas aux marques que tu connais</h1><p>${esc(d)}</p>`
        + `<h2>Comment PromoFind sélectionne</h2><p>Une pièce entre sur PromoFind si elle a une vraie raison d’être montrée : un savoir-faire visible, une coupe ou une forme rare, une matière ou une couleur inattendue, ou un détail qu’on ne trouve pas ailleurs. Les prix sont relevés sur les boutiques officielles et datés ; PromoFind ne vend rien directement.</p>`
        + (pl ? `<h2>Pièces à part</h2><ul>${pl}</ul>` : '')
        + `<h2>Les univers</h2><p>${UNIS.map((x) => `<a href="/univers/${x.slug}">${esc(x.label)}</a>`).join(' · ')}</p>`
        + `<h2>Les marques</h2><ul>${await brandList()}</ul>`
        + `<p><a href="/boutique">La boutique</a> · <a href="/pepites">Les pépites</a> · <a href="/classiques">Les classiques</a> · <a href="/partenaires">Vous êtes une marque ?</a></p></main>`;
      return withMeta(page, { title: 'PromoFind : des pièces qu’on ne voit pas partout, prix vérifiés', description: d.slice(0, 160), url: `${SITE}/`, image: `${SITE}/og-accueil.jpg`, body,
        jsonld: [{ '@context': 'https://schema.org', '@type': 'WebSite', name: 'PromoFind', url: `${SITE}/`, inLanguage: 'fr-FR' }, { '@context': 'https://schema.org', '@type': 'Organization', name: 'PromoFind', url: `${SITE}/`, logo: `${SITE}/icon-512.png` }] });
    }
    return withMeta(page, { title: 'PromoFind : marques indépendantes et prix vérifiés', description: 'Des pièces de marques indépendantes, de tous les styles et de tous les pays, avec des prix vérifiés et datés.', url: `${SITE}${url.pathname.replace(/\/+$/, '')}`, image: `${SITE}/og-accueil.jpg` });
  },
};
