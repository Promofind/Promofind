export type BrandKind = 'independent' | 'retailer';
export type PubStatus = 'draft' | 'published' | 'archived';
export type StorefrontStatus = 'preparing' | 'pending_review' | 'published' | 'suspended' | 'archived';
export type VerifStatus = 'verified' | 'to_verify' | 'price_unavailable' | 'promo_expired' | 'source_error';
export type SectionType = 'hero' | 'story' | 'gallery' | 'products' | 'promotions' | 'new_arrivals' | 'text' | 'links' | 'social';
export type Template = 'editorial' | 'minimal' | 'boutique' | 'magazine';

export interface Brand {
  id: string; kind: BrandKind; slug: string; name: string; tagline: string | null; description: string | null; story: string | null;
  logo_path: string | null; banner_path: string | null; banner_url?: string | null; logo_url?: string | null; logo_bg?: string | null; photo_consent_at?: string | null; photo_consent_note?: string | null; website_url: string | null; social_links: Record<string, string>;
  status: PubStatus; is_featured: boolean; featured_order: number | null; is_new: boolean; coming_soon?: boolean; published_at: string | null; created_at: string;
}

export interface Storefront {
  id: string; brand_id: string; status: StorefrontStatus; template: Template;
  color_primary: string; color_secondary: string; color_accent: string; color_background: string; color_text: string;
  font_heading: string; font_body: string; seo_title: string | null; seo_description: string | null;
  submitted_at: string | null; reviewed_at: string | null; published_at: string | null;
}

export interface Section {
  id: string; storefront_id: string; type: SectionType; title: string | null; content: Record<string, unknown>; position: number; is_visible: boolean;
}

export interface PublicProduct {
  id: string; brand_id: string; brand_slug: string; brand_name: string; brand_kind: BrandKind; sector_id: string | null;
  slug: string; name: string; description: string | null; image_path: string | null; image_url: string | null; image_credit: string | null;
  currency: string; current_price: number | null; availability: 'in_stock' | 'out_of_stock' | 'unknown'; product_url: string;
  is_new: boolean; created_at: string; verification_status: VerifStatus; last_checked_at: string | null;
  reference_price: number | null; discount_percent: number | null;
  is_highlight?: boolean; is_basic?: boolean; brand_universes?: string[] | null; brand_origin?: string | null;
}

export interface FeaturedProduct extends PublicProduct {
  featured_id: string; position: number; highlight_label: string | null; editorial_note: string | null; show_on_home: boolean;
}

export interface Promotion {
  id: string; brand_id: string; product_id: string | null; title: string; description: string | null; promo_code: string | null;
  conditions: string | null; starts_at: string | null; ends_at: string | null; source_url: string | null; verified_at: string | null;
  brand_slug?: string; brand_name?: string; brand_kind?: BrandKind;
}

export interface Sector { id: string; slug: string; name: string; position: number; is_active: boolean }

export interface HomeBlock { id: string; key: string; title: string | null; body: string | null; cta_label: string | null; cta_url: string | null; is_active: boolean; position: number }

export interface Campaign { id: string; placement: string; title: string; body: string | null; image_path: string | null; target_url: string; advertiser_name: string }
