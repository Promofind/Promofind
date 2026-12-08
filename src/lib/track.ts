import { functionsUrl, supabase, supabaseConfigured } from './supabase';

type EventType = 'page_view' | 'storefront_view' | 'product_view' | 'featured_view' | 'campaign_impression';

const seen = new Set<string>();

/** Enregistre une vue (une seule fois par page et par session d'affichage). */
export function trackEvent(type: EventType, ids: { brand_id?: string; product_id?: string; featured_id?: string; campaign_id?: string } = {}) {
  if (!supabaseConfigured) return;
  const key = `${type}:${ids.brand_id ?? ''}:${ids.product_id ?? ''}:${ids.featured_id ?? ''}:${ids.campaign_id ?? ''}`;
  if (seen.has(key)) return;
  seen.add(key);
  // Le .then() est indispensable : sans lui, Supabase ne lance jamais la requête (aucune vue n'était enregistrée).
  supabase.from('analytics_events').insert({ event_type: type, ...ids, path: currentPath() }).then(() => {}, () => {});
}

/** Source d'arrivée (tiktok, instagram, partage…) lue dans ?src= ou ?utm_source=, gardée pour toute la visite */
export function visitSource(): string | null {
  try {
    const sp = new URLSearchParams(window.location.search);
    const s = (sp.get('src') || sp.get('utm_source') || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 30);
    if (s) sessionStorage.setItem('pf_src', s);
    return s || sessionStorage.getItem('pf_src');
  } catch { return null; }
}

function currentPath(): string {
  const src = visitSource();
  return (window.location.pathname + (src ? `?src=${src}` : '')).slice(0, 300);
}

/** Une vue de page par changement d'adresse */
export function trackPageView() {
  if (!supabaseConfigured) return;
  supabase.from('analytics_events').insert({ event_type: 'page_view', path: currentPath() }).then(() => {}, () => {});
}

/**
 * Lien sortant : passe toujours par l'Edge Function « go », qui enregistre le clic
 * puis redirige vers le lien affilié s'il existe, sinon vers la boutique.
 */
export function outboundUrl(target: { product_id?: string; brand_id?: string; featured_id?: string; campaign_id?: string }): string {
  const params = new URLSearchParams();
  if (target.product_id) params.set('product', target.product_id);
  if (target.brand_id) params.set('brand', target.brand_id);
  if (target.featured_id) params.set('featured', target.featured_id);
  if (target.campaign_id) params.set('campaign', target.campaign_id);
  params.set('from', window.location.pathname.slice(0, 200));
  return `${functionsUrl}/go?${params.toString()}`;
}
