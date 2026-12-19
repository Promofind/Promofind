import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { SmartImage, PriceBlock } from './ui';
import { GarmentIcon } from './GarmentIcon';
import { BrandLogo } from './BrandLogo';
import { contrastRatio, formatDate, readableOn } from '../lib/format';
import { outboundUrl } from '../lib/track';
import type { Brand, Promotion, PublicProduct, Section, Storefront } from '../lib/types';

export const FONT_MAP: Record<string, { family: string; css: string }> = {
  cormorant: { family: "'Cormorant Garamond', serif", css: 'Cormorant+Garamond:wght@500;600' },
  playfair: { family: "'Playfair Display', serif", css: 'Playfair+Display:wght@500;600' },
  dm_serif: { family: "'DM Serif Display', serif", css: 'DM+Serif+Display' },
  fraunces: { family: "'Fraunces', serif", css: 'Fraunces:opsz,wght@9..144,500' },
  anton: { family: "'Anton', sans-serif", css: 'Anton' },
  bebas: { family: "'Bebas Neue', sans-serif", css: 'Bebas+Neue' },
  archivo_black: { family: "'Archivo Black', sans-serif", css: 'Archivo+Black' },
  syne: { family: "'Syne', sans-serif", css: 'Syne:wght@600;800' },
  unbounded: { family: "'Unbounded', sans-serif", css: 'Unbounded:wght@500;700' },
  inter: { family: "'Inter', sans-serif", css: 'Inter:wght@400;500;600' },
  manrope: { family: "'Manrope', sans-serif", css: 'Manrope:wght@400;500;600' },
  space_grotesk: { family: "'Space Grotesk', sans-serif", css: 'Space+Grotesk:wght@400;500;600' },
  lora: { family: "'Lora', serif", css: 'Lora:wght@400;500' },
  dm_sans: { family: "'DM Sans', sans-serif", css: 'DM+Sans:wght@400;500' },
  work_sans: { family: "'Work Sans', sans-serif", css: 'Work+Sans:wght@400;500' },
};

export function useFonts(keys: string[]) {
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
/** Réglages de bannière propres à chaque marque (inspirés de son univers) */
type Preset = {
  variant?: 'stack' | 'center' | 'split' | 'poster'; upper?: boolean; wide?: boolean; italic?: boolean; outline?: boolean; double?: boolean;
  kicker?: string; slogan?: string; ticker?: string[]; sep?: string; watermark?: string; stamp?: string; stars?: number;
  grid?: boolean; grain?: boolean; tape?: string; specs?: string[];
};
const GRAIN = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.55'/%3E%3C/svg%3E\")";

function Stamp({ text, color }: { text: string; color: string }) {
  const t = `${text} · ${text} · `;
  return (
    <svg viewBox="0 0 200 200" className="h-28 w-28 animate-[spin_22s_linear_infinite] sm:h-36 sm:w-36" aria-hidden="true">
      <defs><path id="stamp-circle" d="M100,100 m-78,0 a78,78 0 1,1 156,0 a78,78 0 1,1 -156,0" /></defs>
      <circle cx="100" cy="100" r="96" fill="none" stroke={color} strokeWidth="2" />
      <text fill={color} fontSize="15" letterSpacing="3" fontWeight="700"><textPath href="#stamp-circle">{t.toUpperCase()}</textPath></text>
      <text x="100" y="112" textAnchor="middle" fill={color} fontSize="34">♥</text>
    </svg>
  );
}

export interface StorefrontData {
  brand: Brand; storefront: Storefront; sections: Section[]; products: PublicProduct[]; promotions: Promotion[];
}

function ProductTile({ p, sf, brand, heading, text, preview }: { p: PublicProduct; sf: Storefront; brand: Brand; heading: string; text: string; preview: boolean }) {
  const hasImg = !!(p.image_url || p.image_path);
  const inner = (
    <>
      <div className="relative aspect-[4/5] overflow-hidden rounded-2xl" style={{ background: sf.color_secondary }}>
        {hasImg ? <SmartImage path={p.image_path} url={p.image_url} alt={p.name} className="h-full w-full transition duration-700 group-hover:scale-[1.05]" /> : (
          <div className="flex h-full w-full flex-col items-center justify-between p-4 sm:p-5" role="img" aria-label={`${p.name}, ${brand.name}`}>
            <span className="h-6" aria-hidden="true" />
            <GarmentIcon name={p.name} className="h-[52%] w-[52%] transition duration-500 group-hover:scale-110" color={contrastRatio(sf.color_accent, sf.color_secondary) >= 2 ? sf.color_accent : readableOn(sf.color_secondary)} />
            <span className="w-full">
              <span className="block text-lg leading-[1.05] sm:text-xl" style={{ fontFamily: heading, color: contrastRatio(sf.color_primary, sf.color_secondary) >= 3 ? sf.color_primary : readableOn(sf.color_secondary) }}>{p.name}</span>
              <span className="mt-1.5 block text-[11px] font-medium uppercase tracking-wider opacity-60" style={{ color: readableOn(sf.color_secondary) }}>Photo bientôt disponible</span>
            </span>
          </div>
        )}
        {p.is_new && <span className="absolute left-3 top-3 rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider" style={{ background: sf.color_accent, color: readableOn(sf.color_accent) }}>Nouveau</span>}
      </div>
      <div className="px-1 pt-3" style={{ color: text }}>
        <p className="text-sm font-medium leading-snug">{p.name}</p>
        <div className="mt-1 [&_.text-ink-muted]:opacity-70 [&_.text-ink-muted]:!text-current"><PriceBlock p={p} compact /></div>
      </div>
    </>
  );
  if (preview) return <div className="group">{inner}</div>;
  return <Link to={`/marques/${p.brand_slug}/${p.slug}`} className="group block">{inner}</Link>;
}

/** Bandeau défilant aux couleurs de la marque */
function Marquee({ label, bg, fg, font, items: own, sep = '✦' }: { label: string; bg: string; fg: string; font: string; items?: string[]; sep?: string }) {
  const items = own && own.length ? Array.from({ length: Math.ceil(8 / own.length) }, () => own).flat() : Array.from({ length: 8 }, () => label);
  return (
    <div className="overflow-hidden py-3" style={{ background: bg, color: fg }} aria-hidden="true">
      <div className="flex w-max animate-marquee gap-10 whitespace-nowrap text-lg uppercase tracking-wider sm:text-xl" style={{ fontFamily: font }}>
        {[...items, ...items].map((t, i) => <span key={i}>{t} <span className="opacity-50">{sep}</span></span>)}
      </div>
    </div>
  );
}

export default function StorefrontView({ data, preview = false }: { data: StorefrontData; preview?: boolean }) {
  const { brand, storefront: sf, sections, products, promotions } = data;
  useFonts([sf.font_heading, sf.font_body]);
  const [copied, setCopied] = useState<string | null>(null);
  const heading = FONT_MAP[sf.font_heading]?.family ?? 'serif';
  const body = FONT_MAP[sf.font_body]?.family ?? 'sans-serif';
  const text = contrastRatio(sf.color_text, sf.color_background) >= 4.5 ? sf.color_text : readableOn(sf.color_background);
  const onPrimary = readableOn(sf.color_primary);
  const titleColor = contrastRatio(sf.color_primary, sf.color_background) >= 3 ? sf.color_primary : text;
  const shopHref = preview ? '#' : outboundUrl({ brand_id: brand.id });
  const newProducts = products.filter((p) => p.is_new);
  const t = sf.template;

  const H = ({ children }: { children: React.ReactNode }) => (
    <h2 className={`mb-8 leading-none ${t === 'minimal' ? 'text-center text-3xl sm:text-4xl' : 'text-4xl sm:text-6xl'}`} style={{ fontFamily: heading, color: titleColor }}>{children}</h2>
  );

  const grid = (list: PublicProduct[]) => (
    <div className={`grid gap-x-4 gap-y-8 ${t === 'boutique' ? 'grid-cols-2 md:grid-cols-4' : t === 'magazine' ? 'grid-cols-2 md:grid-cols-3' : 'grid-cols-2 lg:grid-cols-3'}`}>
      {list.map((p) => <ProductTile key={p.id} p={p} sf={sf} brand={brand} heading={heading} text={text} preview={preview} />)}
    </div>
  );

  const render = (s: Section) => {
    const c = s.content as Text & Gallery & Links;
    switch (s.type) {
      case 'hero': {
        const pr = s.content as Preset & Text;
        const banner = brand.banner_url || brand.banner_path;
        const onHero = banner ? '#FFFFFF' : readableOn(sf.color_primary);
        const v = pr.variant ?? 'stack';
        const name = c.heading || brand.name;
        const long = name.length > 9;
        const size = v === 'poster' ? (long ? 'text-[15vw] sm:text-[11vw]' : 'text-[24vw] sm:text-[16vw]') : v === 'split' ? (long ? 'text-[12vw] sm:text-[6vw]' : 'text-[17vw] sm:text-[8vw]') : (long ? 'text-[13vw] sm:text-[8.5vw]' : 'text-[19vw] sm:text-[11vw]');
        const titleCls = `${size} break-words ${v === 'poster' ? 'leading-[0.82]' : 'leading-[0.9]'} ${pr.upper ? 'uppercase' : ''} ${pr.wide ? 'tracking-[0.14em]' : 'tracking-tight'} ${pr.italic ? 'italic' : ''}`;
        const titleStyle: React.CSSProperties = { fontFamily: heading, color: pr.outline ? 'transparent' : onHero, WebkitTextStroke: pr.outline ? `2px ${onHero}` : undefined };
        const title = pr.double ? (
          <span className="relative inline-block">
            <span className="absolute left-[0.06em] top-[0.06em] select-none" style={{ ...titleStyle, color: sf.color_accent }} aria-hidden="true">{name}</span>
            <span className="relative" style={titleStyle}>{name}</span>
          </span>
        ) : <span style={titleStyle}>{name}</span>;
        const align = v === 'center' ? 'items-center text-center' : 'items-start text-left';
        return (
          <section key={s.id}>
            <div className={`relative flex overflow-hidden ${v === 'center' ? 'items-center justify-center' : 'items-end'} ${preview ? 'min-h-[540px]' : 'min-h-[88svh]'}`} style={{ background: sf.color_primary }}>
              {banner && <SmartImage path={brand.banner_path} url={brand.banner_url} alt={`Univers ${brand.name}`} className="absolute inset-0 h-full w-full animate-slowzoom" />}
              {banner && <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-black/10" aria-hidden="true" />}
              {pr.grain && <div className="pointer-events-none absolute inset-0 mix-blend-overlay" style={{ backgroundImage: GRAIN, opacity: 0.35 }} aria-hidden="true" />}
              {pr.grid && <div className="pointer-events-none absolute inset-0" style={{ backgroundImage: `linear-gradient(${onHero}14 1px, transparent 1px), linear-gradient(90deg, ${onHero}14 1px, transparent 1px)`, backgroundSize: '48px 48px' }} aria-hidden="true" />}
              {pr.grid && ['left-4 top-20 border-l-2 border-t-2', 'right-4 top-20 border-r-2 border-t-2', 'bottom-4 left-4 border-b-2 border-l-2', 'bottom-4 right-4 border-b-2 border-r-2'].map((k) => <span key={k} className={`pointer-events-none absolute h-6 w-6 ${k}`} style={{ borderColor: sf.color_accent }} aria-hidden="true" />)}
              {pr.watermark && <div className="pointer-events-none absolute right-2 top-16 select-none text-[22vw] font-bold leading-none opacity-[0.12] [writing-mode:vertical-rl] sm:right-8 sm:text-[11vw]" style={{ color: onHero }} aria-hidden="true">{pr.watermark}</div>}
              {!pr.watermark && !pr.stamp && !banner && !pr.grid && v !== 'poster' && <div className="pointer-events-none absolute -right-10 top-10 select-none text-[38vw] leading-none opacity-[0.07] sm:text-[24vw]" style={{ fontFamily: heading, color: onHero }} aria-hidden="true">{brand.name.slice(0, 2)}</div>}
              {pr.stamp && <div className="absolute right-4 top-20 sm:right-12 sm:top-24"><Stamp text={pr.stamp} color={onHero} /></div>}
              {pr.tape && (
                <div className="pointer-events-none absolute -left-10 -right-10 top-[30%] -rotate-6 overflow-hidden py-2 shadow-lg" style={{ background: sf.color_accent, color: readableOn(sf.color_accent) }} aria-hidden="true">
                  <div className="flex w-max animate-marquee gap-8 whitespace-nowrap text-sm font-extrabold uppercase tracking-[0.25em]">{Array.from({ length: 24 }, (_, i) => <span key={i}>{pr.tape} ▲</span>)}</div>
                </div>
              )}
              <div className={`relative w-full px-5 pb-12 pt-24 sm:px-10 sm:pb-16 ${v === 'split' ? 'grid gap-10 md:grid-cols-[1.3fr_1fr] md:items-end' : `flex flex-col ${align}`}`}>
                <div className={`flex flex-col ${align}`}>
                  {(brand.logo_url || brand.logo_path) && <BrandLogo b={brand} color={sf.color_primary} className="mb-5 h-20 w-20 animate-rise rounded-2xl shadow-xl ring-1 ring-white/20 sm:h-24 sm:w-24" textClass="text-2xl" />}
                  {pr.stars ? <p className="mb-3 text-xl tracking-[0.3em]" style={{ color: sf.color_accent }} aria-hidden="true">{'★'.repeat(pr.stars)}</p> : null}
                  <p className={`animate-rise text-xs uppercase ${pr.wide ? 'tracking-[0.4em]' : 'tracking-[0.3em]'} opacity-80`} style={{ color: onHero }}>{pr.kicker || 'Vitrine · Marque indépendante'}</p>
                  <h1 className={`mt-3 animate-rise ${titleCls}`}>{title}</h1>
                  {(c.subheading || brand.tagline) && <p className={`mt-4 max-w-xl animate-rise text-lg sm:text-xl ${pr.upper && pr.wide ? 'text-base uppercase tracking-[0.2em]' : ''}`} style={{ color: onHero, opacity: 0.9 }}>{c.subheading || brand.tagline}</p>}
                  {pr.slogan && v !== 'split' && <p className={`mt-3 max-w-xl text-sm ${pr.italic ? 'italic' : ''}`} style={{ color: onHero, opacity: 0.75 }}>« {pr.slogan} »</p>}
                  <div className={`mt-7 flex flex-wrap gap-3 ${v === 'center' ? 'justify-center' : ''}`}>
                    <a href="#selection" className={`inline-flex min-h-[48px] items-center px-7 text-sm font-semibold ${pr.grid || pr.tape ? 'rounded-none' : 'rounded-full'} ${pr.upper ? 'uppercase tracking-wider' : ''}`} style={{ background: onHero, color: banner ? '#111111' : sf.color_primary }}>Voir la sélection</a>
                    {brand.website_url && <a href={shopHref} target="_blank" rel="noopener" className={`inline-flex min-h-[48px] items-center border px-7 text-sm font-semibold ${pr.grid || pr.tape ? 'rounded-none' : 'rounded-full'} ${pr.upper ? 'uppercase tracking-wider' : ''}`} style={{ borderColor: onHero, color: onHero }}>{c.cta_label || 'Boutique officielle ↗'}</a>}
                  </div>
                </div>
                {v === 'split' && (pr.specs?.length || pr.slogan) && (
                  <div className="border-l-2 pl-5 font-mono text-sm" style={{ borderColor: sf.color_accent, color: onHero }}>
                    {pr.slogan && <p className="mb-4 text-base" style={{ opacity: 0.9 }}>{pr.slogan}</p>}
                    {pr.specs?.map((x, i) => <p key={x} className="flex justify-between gap-6 border-b py-2 uppercase tracking-wider" style={{ borderColor: `${onHero}26` }}><span style={{ opacity: 0.6 }}>{String(i + 1).padStart(2, '0')}</span><span>{x}</span></p>)}
                  </div>
                )}
              </div>
            </div>
            <Marquee label={brand.tagline || brand.name} items={pr.ticker} sep={pr.sep} bg={sf.color_accent} fg={readableOn(sf.color_accent)} font={heading} />
            <div className={`${preview ? '' : 'sticky top-0'} z-30 border-b backdrop-blur`} style={{ background: `${sf.color_background}e6`, borderColor: `${text}1f` }}>
              <div className={`mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 pr-5 ${preview ? 'pl-5' : 'pl-[9.5rem]'}`}>
                <div className="flex min-w-0 items-center gap-3">
                  <BrandLogo b={brand} color={sf.color_primary} className="h-9 w-9 shrink-0 rounded-full" textClass="text-xs" />
                  <span className={`truncate text-lg ${pr.upper ? 'uppercase tracking-wide' : ''}`} style={{ fontFamily: heading, color: text }}>{brand.name}</span>
                </div>
                {brand.website_url && <a href={shopHref} target="_blank" rel="noopener" className={`inline-flex min-h-[40px] shrink-0 items-center px-5 text-sm font-semibold ${pr.grid || pr.tape ? 'rounded-none' : 'rounded-full'}`} style={{ background: sf.color_primary, color: onPrimary }}>Boutique ↗</a>}
              </div>
            </div>
          </section>
        );
      }
      case 'story':
        if (!brand.story && !brand.description) return null;
        return (
          <section key={s.id} className={`mx-auto px-5 ${t === 'magazine' ? 'grid max-w-5xl gap-8 md:grid-cols-[1fr_2fr]' : 'max-w-3xl'}`}>
            <H>{s.title || 'Notre histoire'}</H>
            <div className="space-y-5 text-lg leading-relaxed sm:text-xl" style={{ opacity: 0.92 }}>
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
        if (products.length === 0) return (
          <section key={s.id} id="selection" className="mx-auto w-full max-w-6xl scroll-mt-16 px-5">
            <div className="rounded-2xl border border-current/15 p-6 text-center">
              <p className="text-xs font-bold uppercase tracking-widest opacity-60">{brand.coming_soon ? 'Coming soon' : 'Marque à suivre'}</p>
              <p className="mt-2 text-lg font-semibold">{brand.coming_soon ? 'Coming soon : la boutique ouvre bientôt.' : 'La boutique est fermée pour le moment.'}</p>
              <p className="mt-1 opacity-80">Les prochains articles apparaîtront ici dès l'ouverture. Suis la marque sur ses réseaux pour ne rien rater.</p>
            </div>
          </section>
        );
        return (
          <section key={s.id} id="selection" className="mx-auto w-full max-w-6xl scroll-mt-16 px-5">
            <H>{s.title || 'La sélection'}</H>
            {!brand.photo_consent_at && products.some((p) => !p.image_url && !p.image_path) && (
              <p className="-mt-2 mb-6 max-w-2xl rounded-xl px-4 py-3 text-sm leading-relaxed" style={{ background: sf.color_secondary, color: readableOn(sf.color_secondary) }}>
                Les visuels officiels de la marque arrivent bientôt. Chez PromoFind, on utilise les photos d'une marque uniquement avec son accord.
              </p>
            )}
            {grid(products)}
          </section>
        );
      case 'new_arrivals':
        if (newProducts.length === 0) return null;
        return newProducts.length === products.length ? null : <section key={s.id} className="mx-auto w-full max-w-6xl px-5"><H>{s.title || 'Nouveautés'}</H>{grid(newProducts)}</section>;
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
              {entries.map(([k, v]) => {
                const handle = socialHandle(v as string);
                return <a key={k} href={preview ? '#' : socialHref(k, v as string)} rel="noopener" className="min-h-[44px] rounded-full px-6 py-3 text-sm font-semibold" style={{ background: sf.color_primary, color: onPrimary }}><span className="capitalize">{k}</span>{handle ? ` · @${handle}` : ''} ↗</a>;
              })}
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
      <div className="flex flex-col gap-20 sm:gap-28 [&>section:first-child]:-mb-4">{sections.filter((s) => s.is_visible).sort((a, b) => a.position - b.position).map(render)}</div>
      <p className="mx-auto mt-20 max-w-3xl px-5 text-center text-xs opacity-60">Vitrine présentée par PromoFind. Le nom et le logo de {brand.name} appartiennent à la marque, présentés ici pour l'identifier. PromoFind n'est pas affilié à {brand.name} sauf mention « Partenaire ». Prix relevés auprès de la marque et datés. Certains liens peuvent être affiliés.</p>
    </div>
  );
}

/** Nom du compte (@...) tiré d'un lien Instagram ou TikTok */
function socialHandle(url: string): string | null {
  const m = url.match(/(?:instagram\.com|tiktok\.com)\/@?([A-Za-z0-9._]+)/);
  return m && m[1] !== '_u' ? m[1] : null;
}

/**
 * Lien qui ouvre directement le profil dans l'application.
 * Sur téléphone, un lien Instagram classique ouvre parfois l'appli sur le fil d'actualité :
 * le chemin /_u/ force l'ouverture du profil (et reste valable sur ordinateur).
 */
function socialHref(kind: string, url: string): string {
  const h = socialHandle(url);
  if (kind === 'instagram' && h) return `https://www.instagram.com/_u/${h}/`;
  if (kind === 'tiktok' && h) return `https://www.tiktok.com/@${h}`;
  return url;
}
