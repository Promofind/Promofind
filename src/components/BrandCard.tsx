import { Link } from 'react-router-dom';
import { SmartImage } from './ui';
import { BrandLogo } from './BrandLogo';
import type { Brand } from '../lib/types';

type Colors = { color_primary: string; color_background: string } | null | undefined;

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

/** Tuile de marque compacte pour les listes : photo ou couleurs de la marque, nom, une ligne. */
export function BrandTile({ b, colors, wide = false, badge }: { b: Brand; colors: Colors; wide?: boolean; badge?: string }) {
  const bg = colors?.color_primary ?? '#3A3A3D';
  const hasBanner = !!(b.banner_url || b.banner_path);
  return (
    <Link to={`/marques/${b.slug}`}
      className={`group relative block overflow-hidden rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-4 focus-visible:ring-offset-[#2C2C2E] ${wide ? 'col-span-2 aspect-[4/3] sm:aspect-[3/2]' : 'aspect-[3/4]'}`}
      style={{ background: bg }}>
      {hasBanner ? (
        <SmartImage path={b.banner_path} url={b.banner_url} alt={`Bannière ${b.name}`} className="absolute inset-0 h-full w-full transition duration-700 ease-out group-hover:scale-[1.04]" />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center pb-14" aria-hidden="true">
          <BrandLogo b={b} color={bg} className={`rounded-2xl ${wide ? 'h-24 w-24' : 'h-16 w-16 sm:h-20 sm:w-20'}`} textClass="text-2xl" />
        </div>
      )}
      {(badge || b.coming_soon) && (
        <span className={`absolute left-3 top-3 z-10 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${b.coming_soon ? 'bg-white text-[#161616]' : 'bg-[#FF3B3B] text-white'}`}>{b.coming_soon ? 'Bientôt' : badge}</span>
      )}
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/75 via-black/30 to-transparent" aria-hidden="true" />
      <div className="absolute inset-x-0 bottom-0 p-3.5 text-white sm:p-5">
        <h3 className={`font-display font-extrabold leading-none tracking-tight text-white ${wide ? 'text-3xl sm:text-5xl' : 'text-xl sm:text-2xl'}`}>{b.name}</h3>
        {b.tagline && <p className={`mt-1.5 text-white/80 ${wide ? 'line-clamp-2 text-sm sm:text-base' : 'line-clamp-1 text-xs sm:text-sm'}`}>{b.tagline}</p>}
      </div>
    </Link>
  );
}
