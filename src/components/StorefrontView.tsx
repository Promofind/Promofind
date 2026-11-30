import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { SmartImage, PriceBlock } from './ui';
import { contrastRatio, formatDate, readableOn } from '../lib/format';
import { outboundUrl } from '../lib/track';
import type { Brand, Promotion, PublicProduct, Section, Storefront } from '../lib/types';

export const FONT_MAP: Record<string, { family: string; css: string }> = {
  cormorant: { family: "'Cormorant Garamond', serif", css: 'Cormorant+Garamond:wght@500;600' },
  playfair: { family: "'Playfair Display', serif", css: 'Playfair+Display:wght@500;600' },
  dm_serif: { family: "'DM Serif Display', serif", css: 'DM+Serif+Display' },
  fraunces: { family: "'Fraunces', serif", css: 'Fraunces:opsz,wght@9..144,500' },
  inter: { family: "'Inter', sans-serif", css: 'Inter:wght@400;500;600' },
  manrope: { family: "'Manrope', sans-serif", css: 'Manrope:wght@400;500;600' },
  space_grotesk: { family: "'Space Grotesk', sans-serif", css: 'Space+Grotesk:wght@400;500;600' },
  lora: { family: "'Lora', serif", css: 'Lora:wght@400;500' },
  dm_sans: { family: "'DM Sans', sans-serif", css: 'DM+Sans:wght@400;500' },
  work_sans: { family: "'Work Sans', sans-serif", css: 'Work+Sans:wght@400;500' },
};

function useFonts(keys: string[]) {
  useEffect(() => {
    const families = keys.map((k) => FONT_MAP[k]?.css).filter(Boolean).join('&family=');
    if (!families) return;
    const id = `sf-fonts-${families}`;
    if (document.getElementById(id)) return;
    const link = document.createElement('link');
    link.id = id; link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?family=${families}&display=swap`;
    document.head.appendChild(link);
  }, [keys.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
}

type Gallery = { images?: { path: string; alt: string; credit?: string }[] };
type Links = { items?: { label: string; url: string }[] };
type Text = { body?: string; heading?: string; subheading?: string; cta_label?: string };

export interface StorefrontData {
  brand: Brand; storefront: Storefront; sections: Section[]; products: PublicProduct[]; promotions: Promotion[];
}

function ProductTile({ p, sf, preview }: { p: PublicProduct; sf: Storefront; preview: boolean }) {
  const inner = (
    <>
      <div className="aspect-[4/5] overflow-hidden" style={{ background: sf.color_secondary }}>
        <SmartImage path={p.image_path} url={p.image_url} alt={p.name} className="h-full w-full" />
      </div>
      <div className="p-4">
        <p className="text-sm font-medium" style={{ color: sf.color_text }}>{p.name}</p>
        <div className="mt-2"><PriceBlock p={p} compact /></div>
      </div>
    </>
  );
  if (preview) return <div className="overflow-hidden rounded-2xl bg-white/70">{inner}</div>;
  return <Link to={`/marques/${p.brand_slug}/${p.slug}`} className="block overflow-hidden rounded-2xl bg-white/70 transition hover:-translate-y-0.5">{inner}</Link>;
}

export default function StorefrontView({ data, preview = false }: { data: StorefrontData; preview?: boolean }) {
  const { brand, storefront: sf, sections, products, promotions } = data;
  useFonts([sf.font_heading, sf.font_body]);
  const [copied, setCopied] = useState<string | null>(null);
  const heading = FONT_MAP[sf.font_heading]?.family ?? 'serif';
  const body = FONT_MAP[sf.font_body]?.family ?? 'sans-serif';
  const text = contrastRatio(sf.color_text, sf.color_background) >= 4.5 ? sf.color_text : readableOn(sf.color_background);
  const onPrimary = readableOn(sf.color_primary);
  const shopHref = preview ? '#' : outboundUrl({ brand_id: brand.id });
  const newProducts = products.filter((p) => p.is_new);
  const t = sf.template;

  const H = ({ children }: { children: React.ReactNode }) => (
    <h2 className={`mb-6 ${t === 'minimal' ? 'text-center text-2xl' : 'text-3xl sm:text-4xl'}`} style={{ fontFamily: heading, color: sf.color_primary }}>{children}</h2>
  );

  const grid = (list: PublicProduct[]) => (
    <div className={`grid gap-4 ${t === 'boutique' ? 'grid-cols-2 md:grid-cols-4' : t === 'magazine' ? 'grid-cols-2 md:grid-cols-3' : 'grid-cols-2 lg:grid-cols-3'}`}>
      {list.map((p) => <ProductTile key={p.id} p={p} sf={sf} preview={preview} />)}
    </div>
  );

  const render = (s: Section) => {
    const c = s.content as Text & Gallery & Links;
    switch (s.type) {
      case 'hero':
        return (
          <section key={s.id} className="relative">
            <div className={`relative overflow-hidden ${t === 'editorial' ? 'h-[78vh] min-h-[460px]' : t === 'minimal' ? 'h-64 sm:h-80' : 'h-[60vh] min-h-[400px]'}`} style={{ background: sf.color_primary }}>
              {brand.banner_path && t !== 'minimal' && <SmartImage path={brand.banner_path} alt={`Bannière ${brand.name}`} className="h-full w-full" />}
            </div>
            <div className={`mx-auto max-w-5xl px-5 ${t === 'magazine' ? 'text-left' : 'text-center'}`}>
              <div className="relative z-10 -mt-12 inline-block h-24 w-24 overflow-hidden rounded-full border-4 bg-white" style={{ borderColor: sf.color_background }}>
                <SmartImage path={brand.logo_path} alt={`Logo ${brand.name}`} fallbackName={brand.name} className="h-full w-full" />
              </div>
              <h1 className="mt-4 text-4xl sm:text-6xl" style={{ fontFamily: heading, color: sf.color_primary }}>{c.heading || brand.name}</h1>
              {(c.subheading || brand.tagline) && <p className="mx-auto mt-3 max-w-xl text-lg opacity-80">{c.subheading || brand.tagline}</p>}
              {brand.website_url && (
                <a href={shopHref} target="_blank" rel="noopener" className="mt-6 inline-flex min-h-[44px] items-center rounded-full px-6 text-sm font-medium" style={{ background: sf.color_primary, color: onPrimary }}>
                  {c.cta_label || 'Visiter la boutique officielle'}
                </a>
              )}
            </div>
          </section>
        );
      case 'story':
        if (!brand.story && !brand.description) return null;
        return (
          <section key={s.id} className={`mx-auto px-5 ${t === 'magazine' ? 'grid max-w-5xl gap-8 md:grid-cols-[1fr_2fr]' : 'max-w-3xl'}`}>
            <H>{s.title || 'Notre histoire'}</H>
            <div className="space-y-4 text-base leading-relaxed opacity-90">
              {(brand.story || brand.description || '').split(/\n{2,}/).map((para, i) => <p key={i}>{para}</p>)}
            </div>
          </section>
        );
      case 'text':
        if (!c.body) return null;
        return (
          <section key={s.id} className="mx-auto max-w-3xl px-5">
            {s.title && <H>{s.title}</H>}
            <div className="space-y-4 leading-relaxed opacity-90">{c.body.split(/\n{2,}/).map((para, i) => <p key={i}>{para}</p>)}</div>
          </section>
        );
      case 'products':
        if (products.length === 0) return null;
        return <section key={s.id} className="mx-auto max-w-6xl px-5"><H>{s.title || 'La sélection'}</H>{grid(products)}</section>;
      case 'new_arrivals':
        if (newProducts.length === 0) return null;
        return <section key={s.id} className="mx-auto max-w-6xl px-5"><H>{s.title || 'Nouveautés'}</H>{grid(newProducts)}</section>;
      case 'promotions':
        if (promotions.length === 0) return null;
        return (
          <section key={s.id} className="mx-auto max-w-4xl px-5">
            <H>{s.title || 'Promotions en cours'}</H>
            <div className="grid gap-4 md:grid-cols-2">
              {promotions.map((pr) => (
                <div key={pr.id} className="rounded-2xl border-2 border-dashed p-5" style={{ borderColor: sf.color_primary, background: '#ffffffb3' }}>
                  <p className="text-xs uppercase tracking-widest opacity-70">Vérifiée le {formatDate(pr.verified_at)}</p>
                  <p className="mt-2 text-xl" style={{ fontFamily: heading, color: sf.color_primary }}>{pr.title}</p>
                  {pr.description && <p className="mt-1 text-sm opacity-80">{pr.description}</p>}
                  {pr.ends_at && <p className="mt-1 text-sm opacity-80">Jusqu'au {formatDate(pr.ends_at)}</p>}
                  {pr.conditions && <p className="mt-1 text-xs opacity-70">Conditions : {pr.conditions}</p>}
                  {pr.promo_code && (
                    <div className="mt-4 flex gap-2">
                      <span className="flex-1 rounded-lg bg-white px-3 py-2.5 text-center font-mono tracking-wider">{pr.promo_code}</span>
                      <button type="button" className="min-h-[44px] rounded-lg px-4 text-sm font-medium" style={{ background: sf.color_primary, color: onPrimary }}
                        onClick={async () => { try { await navigator.clipboard.writeText(pr.promo_code!); setCopied(pr.id); setTimeout(() => setCopied(null), 2000); } catch { /* copie impossible */ } }}>
                        {copied === pr.id ? 'Copié' : 'Copier'}
                      </button>
                    </div>
                  )}
                  {pr.source_url && <a href={pr.source_url} target="_blank" rel="noopener" className="mt-3 inline-block text-xs underline opacity-80">Voir la source officielle</a>}
                </div>
              ))}
            </div>
          </section>
        );
      case 'gallery':
        if (!c.images || c.images.length === 0) return null;
        return (
          <section key={s.id} className="mx-auto max-w-6xl px-5">
            <H>{s.title || 'En images'}</H>
            <div className={`grid gap-3 ${t === 'magazine' ? 'grid-cols-2 md:grid-cols-3' : 'grid-cols-2 md:grid-cols-4'}`}>
              {c.images.map((img, i) => (
                <figure key={i} className={`overflow-hidden rounded-2xl ${t === 'magazine' && i % 3 === 0 ? 'row-span-2' : ''}`}>
                  <SmartImage path={img.path} alt={img.alt} className="h-full min-h-[160px] w-full" />
                  {img.credit && <figcaption className="px-1 pt-1 text-[11px] opacity-60">© {img.credit}</figcaption>}
                </figure>
              ))}
            </div>
          </section>
        );
      case 'links':
        if (!c.items || c.items.length === 0) return null;
        return (
          <section key={s.id} className="mx-auto max-w-xl px-5">
            {s.title && <H>{s.title}</H>}
            <div className="flex flex-col gap-2">
              {c.items.map((l, i) => <a key={i} href={preview ? '#' : l.url} target="_blank" rel="noopener" className="flex min-h-[48px] items-center justify-between rounded-xl bg-white/70 px-4">{l.label}<span aria-hidden="true">↗</span></a>)}
            </div>
          </section>
        );
      case 'social': {
        const entries = Object.entries(brand.social_links ?? {}).filter(([, v]) => typeof v === 'string' && v.startsWith('https://'));
        if (entries.length === 0) return null;
        return (
          <section key={s.id} className="mx-auto max-w-xl px-5 text-center">
            <H>{s.title || 'Nous suivre'}</H>
            <div className="flex flex-wrap justify-center gap-2">
              {entries.map(([k, v]) => <a key={k} href={preview ? '#' : v} target="_blank" rel="noopener" className="min-h-[44px] rounded-full border px-5 py-2.5 text-sm capitalize" style={{ borderColor: sf.color_primary }}>{k}</a>)}
            </div>
          </section>
        );
      }
      default:
        return null;
    }
  };

  return (
    <div style={{ background: sf.color_background, color: text, fontFamily: body }} className="pb-16">
      <div className="flex flex-col gap-16 sm:gap-24">{sections.filter((s) => s.is_visible).sort((a, b) => a.position - b.position).map(render)}</div>
      <p className="mx-auto mt-16 max-w-3xl px-5 text-center text-xs opacity-60">Vitrine présentée par PromoFind. Prix relevés auprès de la marque et datés. Certains liens peuvent être affiliés.</p>
    </div>
  );
}
