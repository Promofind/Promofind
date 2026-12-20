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
  // Les polices larges et les noms longs passent un cran plus petit pour rester sur une ligne
  const wideFont = ['unbounded', 'syne', 'archivo_black', 'space_grotesk'].includes(colors?.font_heading ?? '');
  const len = b.name.length * (wideFont ? 1.35 : 1);
  const size = wide ? (len > 12 ? 'text-4xl sm:text-6xl' : 'text-5xl sm:text-7xl') : (len > 11 ? 'text-xl sm:text-3xl' : len > 8 ? 'text-2xl sm:text-[2rem]' : 'text-[1.75rem] sm:text-4xl');
  return (
    <Link to={`/marques/${b.slug}`} data-tone={bg}
      className={`brand-tile group relative block overflow-hidden rounded-2xl outline-none ring-1 ring-white/10 focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-4 focus-visible:ring-offset-[#2C2C2E] ${wide ? 'col-span-2 aspect-[4/3] sm:aspect-[3/2]' : 'aspect-[3/4]'}`}
      style={{ background: `radial-gradient(120% 90% at 30% 10%, ${mix(tone, '#0B0B0C', 0.25)} 0%, ${bg} 70%)` }}>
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
        <h3 className={`break-words leading-[0.92] tracking-tight text-white ${font ? '' : 'font-display font-extrabold'} ${size}`} style={{ fontFamily: font }}>{b.name}</h3>
        {b.tagline && <p className={`mt-2 text-white/80 ${wide ? 'line-clamp-2 text-sm sm:text-base' : 'line-clamp-1 text-xs sm:text-sm'}`}>{b.tagline}</p>}
      </div>
    </Link>
  );
}
