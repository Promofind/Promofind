// Redirection des liens sortants : enregistre le clic, puis envoie vers le lien affilié s'il existe, sinon vers la boutique.
// Fonction publique (sans connexion). Les adresses de destination viennent uniquement de la base : aucune redirection ouverte.
import { serviceClient } from '../_shared/common.ts';

const isUuid = (v: string | null) => !!v && /^[0-9a-f-]{36}$/i.test(v);

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const site = Deno.env.get('SITE_URL') ?? '/';
  const productId = url.searchParams.get('product');
  const brandId = url.searchParams.get('brand');
  const featuredId = url.searchParams.get('featured');
  const campaignId = url.searchParams.get('campaign');
  const from = (url.searchParams.get('from') ?? '').slice(0, 200);
  const db = serviceClient();
  const redirect = (to: string) => new Response(null, { status: 302, headers: { Location: to, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer-when-downgrade' } });

  try {
    let target: string | null = null;
    let link: { id: string; url: string; program_id: string | null } | null = null;
    let resolvedBrand: string | null = isUuid(brandId) ? brandId : null;

    if (isUuid(campaignId)) {
      const { data: c } = await db.from('advertising_campaigns').select('id, target_url, status, starts_at, ends_at').eq('id', campaignId!).single();
      const now = Date.now();
      if (c && c.status === 'active' && new Date(c.starts_at).getTime() <= now && new Date(c.ends_at).getTime() > now) target = c.target_url;
    } else if (isUuid(productId)) {
      const { data: p } = await db.from('products').select('id, brand_id, product_url, status').eq('id', productId!).single();
      if (p && p.status === 'published') {
        resolvedBrand = p.brand_id;
        target = p.product_url;
        const { data: l } = await db.from('affiliate_links').select('id, url, program_id').eq('product_id', p.id).eq('is_active', true).maybeSingle();
        link = l ?? (await db.from('affiliate_links').select('id, url, program_id').eq('brand_id', p.brand_id).is('product_id', null).eq('is_active', true).maybeSingle()).data;
      }
    } else if (resolvedBrand) {
      const { data: b } = await db.from('brands').select('id, website_url, status').eq('id', resolvedBrand).single();
      if (b && b.status === 'published') {
        target = b.website_url;
        link = (await db.from('affiliate_links').select('id, url, program_id').eq('brand_id', b.id).is('product_id', null).eq('is_active', true).maybeSingle()).data;
      }
    }

    if (link) target = link.url;
    if (!target || !target.startsWith('https://')) return redirect(site);

    const { data: click } = await db.from('affiliate_clicks').insert({
      link_id: link?.id ?? null, program_id: link?.program_id ?? null,
      product_id: isUuid(productId) ? productId : null, brand_id: resolvedBrand,
      featured_id: isUuid(featuredId) ? featuredId : null, campaign_id: isUuid(campaignId) ? campaignId : null,
      is_affiliate: !!link, page_path: from || null,
    }).select('tracking_id').single();

    // Identifiant de suivi transmis au réseau, pour relier plus tard la vente à ce clic
    if (link?.program_id && click?.tracking_id) {
      const { data: prog } = await db.from('affiliate_programs').select('subid_param').eq('id', link.program_id).single();
      if (prog?.subid_param) {
        const t = new URL(target);
        t.searchParams.set(prog.subid_param, click.tracking_id);
        target = t.toString();
      }
    }
    return redirect(target);
  } catch (e) {
    try { await db.from('error_logs').insert({ source: 'edge_function', message: `go : ${String(e)}`.slice(0, 2000), context: { productId, brandId, campaignId } }); } catch { /* */ }
    return redirect(site);
  }
});
