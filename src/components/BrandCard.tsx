import { useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { SmartImage } from './ui';
import { BrandLogo } from './BrandLogo';
import type { Brand } from '../lib/types';
import { FONT_MAP, GRAIN } from '../lib/fonts';
import { deep, mix, brandTone } from '../lib/tint';

type Colors = { color_primary: string; color_background: string; color_accent?: string | null; color_secondary?: string | null; font_heading?: string | null } | null | undefined;

export function BrandCardSmall({ b, colors }: { b: Brand; colors: Colors }) {
  const bg = colors?.color_primary ?? '#5E6B5A';
  return (
    <Link to={`/marques/${b.slug}`} className="card flex items-center gap-4 p-4 transition hover:-translate-y-0.5">
      <BrandLogo b={b} color={bg} className="h-14 w-14 shrink-0 rounded-xl" />
      <div className="min-w-0">
        <p className="truncate font-medium">{b.name}{b.coming_soon && <span className="ml-2 rounded-full bg-[#161616] px-2 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wider text-white">Coming soon</span>}</p>
        {b.tagline && <p className="line-clamp-1 text-sm text-ink-muted">{b.tagline}</p>}
      </div>
    </Link>
  );
}

/** Tuile de marque : photo ou texture aux couleurs de la marque, nom dans sa police. */
export function BrandTile({ b, colors, wide = false, badge }: { b: Brand; colors: Colors; wide?: boolean; badge?: string }) {
  const tone = brandTone(colors);
  const bg = deep(colors);
  const hasBanner = !!(b.banner_url || b.banner_path);
  const font = colors?.font_heading ? FONT_MAP[colors.font_heading]?.family : undefined;
  // Le nom tient toujours sur une ligne : taille calculée selon la largeur de la tuile et la police
  const W: Record<string, number> = { unbounded: 1.2, syne: 0.82, archivo_black: 0.8, space_grotesk: 0.62, anton: 0.46, bebas: 0.42, playfair: 0.58, fraunces: 0.6 };
  const f = W[colors?.font_heading ?? ''] ?? 0.62;
  const maxRem = wide ? 4.5 : 2.4;
  const fontSize = `min(${maxRem}rem, ${(80 / (Math.max(b.name.length, 4) * f)).toFixed(2)}cqw)`;
  return (
    <Link to={`/marques/${b.slug}`} data-tone={bg}
      className={`brand-tile group relative block overflow-hidden rounded-2xl outline-none ring-1 ring-white/10 focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-4 focus-visible:ring-offset-[#2C2C2E] ${wide ? 'col-span-2 aspect-[4/3] sm:aspect-[3/2]' : 'aspect-[3/4]'}`}
      style={{ containerType: 'inline-size', background: `radial-gradient(120% 90% at 30% 10%, ${mix(tone, '#0B0B0C', 0.25)} 0%, ${bg} 70%)` }}>
      {hasBanner ? (
        <SmartImage path={b.banner_path} url={b.banner_url} alt={`Bannière ${b.name}`} className="absolute inset-0 h-full w-full transition duration-700 ease-out group-hover:scale-[1.04]" />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center pb-16" aria-hidden="true">
          <BrandLogo b={b} color={tone} className={`rounded-2xl shadow-2xl ${wide ? 'h-24 w-24' : 'h-16 w-16 sm:h-20 sm:w-20'}`} textClass="text-2xl" />
        </div>
      )}
      <div className="pointer-events-none absolute inset-0 mix-blend-overlay" style={{ backgroundImage: GRAIN, opacity: 0.3 }} aria-hidden="true" />
      {(badge || b.coming_soon) && (
        <span className={`absolute left-3 top-3 z-10 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${b.coming_soon ? 'bg-white text-[#161616]' : 'bg-[#FF3B3B] text-white'}`}>{b.coming_soon ? 'Bientôt' : badge}</span>
      )}
      <div className="absolute inset-x-0 bottom-0 h-2/3" style={{ background: `linear-gradient(to top, ${bg} 0%, ${bg}cc 30%, transparent 100%)` }} aria-hidden="true" />
      <div className="absolute inset-x-0 bottom-0 p-3.5 text-white sm:p-5">
        <FitTitle className={`whitespace-nowrap leading-[0.95] tracking-tight text-white ${font ? '' : 'font-display font-extrabold'}`} style={{ fontFamily: font, fontSize }}>{b.name}</FitTitle>
        {b.tagline && <p className={`mt-2 text-white/80 ${wide ? 'line-clamp-2 text-sm sm:text-base' : 'line-clamp-1 text-xs sm:text-sm'}`}>{b.tagline}</p>}
      </div>
    </Link>
  );
}

/** Titre sur une ligne : réduit la taille jusqu'à ce que le nom tienne dans la tuile (polices chargées comprises). */
function FitTitle({ children, className, style }: { children: string; className: string; style: React.CSSProperties }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const fit = () => {
      el.style.fontSize = String(style.fontSize ?? '');
      const box = el.parentElement; if (!box) return;
      const avail = box.clientWidth - parseFloat(getComputedStyle(box).paddingLeft) - parseFloat(getComputedStyle(box).paddingRight);
      if (el.scrollWidth > avail && avail > 0) el.style.fontSize = `${(parseFloat(getComputedStyle(el).fontSize) * avail / el.scrollWidth) * 0.98}px`;
    };
    fit();
    document.fonts?.ready.then(fit);
    const t = window.setTimeout(fit, 1200);
    document.fonts?.addEventListener?.('loadingdone', fit);
    const ro = new ResizeObserver(fit); if (el.parentElement) ro.observe(el.parentElement);
    return () => { ro.disconnect(); window.clearTimeout(t); document.fonts?.removeEventListener?.('loadingdone', fit); };
  }, [children, style.fontSize, style.fontFamily]);
  return <h3 ref={ref} className={className} style={style}>{children}</h3>;
}
