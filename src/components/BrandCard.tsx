import { Link } from 'react-router-dom';
import { SmartImage } from './ui';
import { readableOn } from '../lib/format';
import type { Brand } from '../lib/types';

type Colors = { color_primary: string; color_background: string } | null | undefined;

export function BrandCardLarge({ b, colors }: { b: Brand; colors: Colors }) {
  const bg = colors?.color_primary ?? '#5E6B5A';
  return (
    <Link to={`/marques/${b.slug}`} className="card group block overflow-hidden">
      <div className="relative">
        <div className="h-72 overflow-hidden sm:h-96" style={{ background: bg }}>
          {b.banner_path && <SmartImage path={b.banner_path} alt={`Bannière ${b.name}`} className="h-full w-full transition duration-700 group-hover:scale-[1.03]" />}
        </div>
        <div className="absolute -bottom-9 left-7 h-20 w-20 overflow-hidden rounded-2xl border border-pearl-200 bg-pearl-50 shadow-soft">
          <SmartImage path={b.logo_path} alt={`Logo ${b.name}`} fallbackName={b.name} className="h-full w-full" />
        </div>
      </div>
      <div className="px-7 pb-7 pt-14">
        <h3 className="font-display text-3xl sm:text-4xl">{b.name}</h3>
        {b.tagline && <p className="mt-2 line-clamp-2 text-base text-ink-muted">{b.tagline}</p>}
        <span className="mt-4 inline-flex items-center gap-2 text-sm font-medium">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: bg }} aria-hidden="true" />Voir la vitrine
        </span>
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
