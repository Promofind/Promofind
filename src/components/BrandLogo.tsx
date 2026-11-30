import { useState } from 'react';
import { mediaUrl } from '../lib/supabase';
import { initials, readableOn } from '../lib/format';
import type { Brand } from '../lib/types';

/** Logo officiel de la marque (affiché pour la présenter), sinon monogramme à ses couleurs */
export function BrandLogo({ b, color = '#3A3A3D', className = '', textClass = 'text-lg' }: { b: Pick<Brand, 'name' | 'logo_path' | 'logo_url' | 'logo_bg'>; color?: string; className?: string; textClass?: string }) {
  const src = b.logo_url ?? mediaUrl(b.logo_path);
  const [failed, setFailed] = useState(false);
  if (src && !failed) {
    return (
      <span className={`flex items-center justify-center overflow-hidden ${className}`} style={{ background: b.logo_bg ?? '#F2F2F2' }}>
        <img src={src} alt={`Logo ${b.name}`} loading="lazy" decoding="async" onError={() => setFailed(true)} className="h-full w-full object-contain p-[14%]" />
      </span>
    );
  }
  return (
    <span className={`flex items-center justify-center overflow-hidden font-display font-extrabold tracking-tight ${textClass} ${className}`} style={{ background: color, color: readableOn(color) }} role="img" aria-label={`Logo ${b.name}`}>
      {initials(b.name)}
    </span>
  );
}
