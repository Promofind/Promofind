import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { mediaUrl } from '../lib/supabase';
import { formatDateTime, formatPrice, initials } from '../lib/format';
import type { PublicProduct } from '../lib/types';
import { GarmentIcon } from './GarmentIcon';

/** Logo PromoFind : PROMOFIND d'une seule couleur + pastille rouge « vérifié » */
export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <span className="text-[1.75rem] leading-none tracking-[0.02em]" style={{ fontFamily: "'Anton', 'Impact', sans-serif" }}>PROMOFIND</span>
      <svg width="24" height="24" viewBox="0 0 48 48" aria-hidden="true" className="shrink-0">
        <circle cx="24" cy="24" r="21" fill="#FF3B3B" />
        <path d="M15 24.5 l6 6 l12 -13" fill="none" stroke="#FFFFFF" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

export function SmartImage({ path, url, alt, className = '', fallbackName }: { path?: string | null; url?: string | null; alt: string; className?: string; fallbackName?: string }) {
  const src = url ?? mediaUrl(path);
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div className={`flex items-center justify-center bg-pearl-200 text-ink-muted ${className}`} role="img" aria-label={alt}>
        {fallbackName ? <span className="font-display text-2xl">{initials(fallbackName)}</span> : <span className="eyebrow">Image à venir</span>}
      </div>
    );
  }
  return <img src={src} alt={alt} loading="lazy" decoding="async" onError={() => setFailed(true)} className={`object-cover ${className}`} />;
}

export function Spinner({ label = 'Chargement' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center py-16" role="status" aria-live="polite">
      <span className="h-6 w-6 animate-spin rounded-full border-2 border-pearl-300 border-t-ink" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function SkeletonGrid({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-4" aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="card overflow-hidden">
          <div className="aspect-square animate-pulse bg-pearl-200" />
          <div className="space-y-2 p-4"><div className="h-3 w-1/2 animate-pulse rounded bg-pearl-200" /><div className="h-4 w-3/4 animate-pulse rounded bg-pearl-200" /></div>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="card px-6 py-12 text-center">
      <p className="font-display text-xl">{title}</p>
      {children && <div className="mx-auto mt-2 max-w-md text-sm text-ink-muted">{children}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="card border-red-200 bg-red-50 px-6 py-8 text-center" role="alert">
      <p className="font-medium text-red-900">Le contenu n'a pas pu être chargé.</p>
      <p className="mt-1 text-sm text-red-800">{message}</p>
      {onRetry && <button className="btn-outline mt-4" onClick={onRetry}>Réessayer</button>}
    </div>
  );
}

export function SectionHeader({ eyebrow, title, link, linkLabel }: { eyebrow?: string; title: string; link?: string; linkLabel?: string }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h2 className="section-title">{title}</h2>
      </div>
      {link && <Link to={link} className="border-b border-ink pb-0.5 text-sm font-medium">{linkLabel}</Link>}
    </div>
  );
}

/** Bloc prix : la réduction n'apparaît que si elle est vérifiée et justifiée par la base. */
export function PriceBlock({ p, compact = false }: { p: PublicProduct; compact?: boolean }) {
  const verified = p.verification_status === 'verified';
  return (
    <div>
      <div className="flex flex-wrap items-baseline gap-2">
        {p.current_price !== null && p.verification_status !== 'price_unavailable' && (
          <span className={compact ? 'text-base font-semibold' : 'text-2xl font-semibold'}>{formatPrice(p.current_price, p.currency)}</span>
        )}
        {verified && p.reference_price && p.discount_percent ? (
          <>
            <span className="text-sm text-ink-muted line-through">{formatPrice(p.reference_price, p.currency)}</span>
            <span className="chip border-ink bg-ink text-onink">-{p.discount_percent} %</span>
          </>
        ) : null}
      </div>
      <p className="mt-1 text-xs text-ink-muted">
        {verified && p.last_checked_at && <>Prix vérifié le {formatDateTime(p.last_checked_at)}</>}
        {p.verification_status === 'to_verify' && <>Prix indicatif, à confirmer chez le vendeur</>}
        {p.verification_status === 'price_unavailable' && <>Prix sur la boutique de la marque</>}
        {p.verification_status === 'promo_expired' && <>Promotion terminée</>}
        {p.verification_status === 'source_error' && <>Prix en cours de contrôle</>}
      </p>
      {!compact && verified && p.reference_price && p.discount_percent ? (
        <p className="mt-1 text-xs text-ink-muted">Prix barré : prix le plus bas relevé sur les 30 jours précédant la réduction.</p>
      ) : null}
    </div>
  );
}

export function productHref(p: Pick<PublicProduct, 'brand_kind' | 'brand_slug' | 'slug'>): string {
  return p.brand_kind === 'independent' ? `/marques/${p.brand_slug}/${p.slug}` : `/classiques/${p.brand_slug}/${p.slug}`;
}

export function ProductCard({ p, label }: { p: PublicProduct; label?: string | null }) {
  return (
    <Link to={productHref(p)} className="card group block overflow-hidden transition hover:-translate-y-0.5">
      <div className="relative aspect-square overflow-hidden bg-pearl-200">
        {p.image_url || p.image_path ? <SmartImage path={p.image_path} url={p.image_url} alt={p.name} className="h-full w-full transition duration-500 group-hover:scale-[1.03]" /> : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#3A3A3D] to-[#1C1C1E] p-4 text-white" role="img" aria-label={p.name}>
            <GarmentIcon name={p.name} className="h-1/2 w-1/2 text-white/80 transition duration-500 group-hover:scale-110" />
            <span className="text-[10px] uppercase tracking-[0.2em] text-white/55">{p.brand_name}</span>
          </div>
        )}
        {label && <span className="chip absolute left-3 top-3 bg-pearl-50">{label}</span>}
      </div>
      <div className="p-4">
        <p className="eyebrow truncate">{p.brand_name}</p>
        <p className="mt-1 line-clamp-2 min-h-[2.5rem] text-sm font-medium">{p.name}</p>
        <div className="mt-3"><PriceBlock p={p} compact /></div>
      </div>
    </Link>
  );
}

export function useDocumentMeta(title: string, description?: string) {
  useEffect(() => {
    document.title = title ? `${title} · PromoFind` : 'PromoFind : les pépites au meilleur prix';
    if (description) {
      let m = document.querySelector('meta[name="description"]');
      if (!m) { m = document.createElement('meta'); m.setAttribute('name', 'description'); document.head.appendChild(m); }
      m.setAttribute('content', description.slice(0, 160));
    }
  }, [title, description]);
}

export function Modal({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-card bg-pearl-50 p-5 sm:rounded-card sm:p-7" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="font-display text-2xl">{title}</h2>
          <button className="btn-ghost px-3" onClick={onClose} aria-label="Fermer">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, title, message, confirmLabel = 'Confirmer', danger = false, onConfirm, onCancel, busy }: {
  open: boolean; title: string; message: ReactNode; confirmLabel?: string; danger?: boolean; onConfirm: () => void; onCancel: () => void; busy?: boolean;
}) {
  return (
    <Modal open={open} title={title} onClose={onCancel}>
      <div className="text-sm text-ink-soft">{message}</div>
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <button className="btn-ghost" onClick={onCancel}>Annuler</button>
        <button className={danger ? 'btn-danger' : 'btn-primary'} onClick={onConfirm} disabled={busy}>{busy ? 'Patientez…' : confirmLabel}</button>
      </div>
    </Modal>
  );
}

/** Rangée de produits qui défile horizontalement, façon boutique */
export function ProductRail({ items }: { items: PublicProduct[] }) {
  return (
    <div className="no-scrollbar -mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-2 sm:-mx-8 sm:px-8">
      {items.map((p) => <div key={p.id} className="w-[44vw] shrink-0 snap-start sm:w-60"><ProductCard p={p} /></div>)}
    </div>
  );
}
