import { functionsUrl, supabase, supabaseConfigured } from './supabase';

type EventType = 'page_view' | 'storefront_view' | 'product_view' | 'featured_view' | 'campaign_impression';

const seen = new Set<string>();

/** Enregistre une vue (une seule fois par page et par session d'affichage). */
export function trackEvent(type: EventType, ids: { brand_id?: string; product_id?: string; featured_id?: string; campaign_id?: string } = {}) {
  if (!supabaseConfigured) return;
  const key = `${type}:${ids.brand_id ?? ''}:${ids.product_id ?? ''}:${ids.featured_id ?? ''}:${ids.campaign_id ?? ''}`;
  if (seen.has(key)) return;
  seen.add(key);
  void supabase.from('analytics_events').insert({ event_type: type, ...ids, path: window.location.pathname.slice(0, 300) });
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
