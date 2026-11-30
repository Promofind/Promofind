import { Link } from 'react-router-dom';
import { SmartImage } from './ui';
import { readableOn } from '../lib/format';
import type { Brand } from '../lib/types';

type Colors = { color_primary: string; color_background: string } | null | undefined;

export function BrandCardLarge({ b, colors, wide = false }: { b: Brand; colors: Colors; wide?: boolean }) {
  const bg = colors?.color_primary ?? '#5E6B5A';
  return (
    <Link to={`/marques/${b.slug}`}
      className={`group relative block overflow-hidden rounded-[28px] shadow-soft ${wide ? 'aspect-[4/5] sm:aspect-[16/9] md:col-span-2' : 'aspect-[4/5]'}`}
      style={{ background: bg }}>
      {(b.banner_url || b.banner_path) && <SmartImage path={b.banner_path} url={b.banner_url} alt={`Bannière ${b.name}`} className="absolute inset-0 h-full w-full transition duration-700 group-hover:scale-[1.04]" />}
      <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/80 via-black/35 to-transparent" aria-hidden="true" />
      <div className="absolute inset-x-0 bottom-0 flex items-end gap-4 p-6 text-white sm:p-9">
        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-white/30 bg-pearl-50 shadow-soft sm:h-20 sm:w-20">
          <SmartImage path={b.logo_path} alt={`Logo ${b.name}`} fallbackName={b.name} className="h-full w-full" />
        </div>
        <div className="min-w-0">
          <h3 className={`font-display leading-tight text-white ${wide ? 'text-4xl sm:text-6xl' : 'text-4xl sm:text-5xl'}`}>{b.name}</h3>
          {b.tagline && <p className="mt-2 line-clamp-2 text-base text-white/85 sm:text-lg">{b.tagline}</p>}
          <span className="mt-4 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-[#161616] transition group-hover:gap-3">Voir la vitrine <span aria-hidden="true">→</span></span>
        </div>
      </div>
    </Link>
  );
}

export function BrandCardSmall({ b, colors }: { b: Brand; colors: Colors }) {
  const bg = colors?.color_primary ?? '#5E6B5A';
  return (
    <Link to={`/marques/${b.slug}`} className="card flex items-center gap-4 p-4 transition hover:-translate-y-0.5">
      <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl" style={{ background: bg, color: readableOn(bg) }}>
        <SmartImage path={b.logo_path} alt={`Logo ${b.name}`} fallbackName={b.name} className="h-full w-full" />
      </div>
      <div className="min-w-0">
        <p className="truncate font-medium">{b.name}</p>
        {b.tagline && <p className="line-clamp-1 text-sm text-ink-muted">{b.tagline}</p>}
      </div>
    </Link>
  );
}
