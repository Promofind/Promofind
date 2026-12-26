// Galerie photo des fiches produits : grande photo, flèches discrètes, miniatures, position (1/5),
// balayage sur mobile, agrandissement en plein écran, navigation au clavier.
// N'affiche que les photos reçues (aucune image inventée) ; une seule photo = pas de contrôles.
import { useCallback, useEffect, useRef, useState } from 'react';

export type GalleryImage = { src: string; alt: string; contain?: boolean; credit?: string | null };

const isCutout = (src: string) => /\.png(\?|$)/i.test(src);

function Arrow({ dir, onClick, label, className = '' }: { dir: 'prev' | 'next'; onClick: () => void; label: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`absolute top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/80 text-ink shadow-[0_6px_20px_-8px_rgba(0,0,0,.35)] backdrop-blur-sm transition hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${dir === 'prev' ? 'left-3' : 'right-3'} ${className}`}
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {dir === 'prev' ? <path d="M15 5l-7 7 7 7" /> : <path d="M9 5l7 7-7 7" />}
      </svg>
    </button>
  );
}

/** Balayage horizontal (doigt ou souris) : renvoie les gestionnaires et le décalage en cours */
function useSwipe(onPrev: () => void, onNext: () => void) {
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const [dx, setDx] = useState(0);
  const moved = useRef(false);
  const onPointerDown = (e: React.PointerEvent) => { if (e.pointerType === 'mouse' && e.button !== 0) return; start.current = { x: e.clientX, y: e.clientY, id: e.pointerId }; moved.current = false; };
  const onPointerMove = (e: React.PointerEvent) => {
    const s = start.current; if (!s || s.id !== e.pointerId) return;
    const mx = e.clientX - s.x, my = e.clientY - s.y;
    if (!moved.current && Math.abs(mx) > 8 && Math.abs(mx) > Math.abs(my)) { moved.current = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }
    if (moved.current) setDx(mx);
  };
  const end = (e: React.PointerEvent) => {
    const s = start.current; start.current = null; if (!s || s.id !== e.pointerId) return;
    const mx = e.clientX - s.x; setDx(0);
    if (moved.current && Math.abs(mx) > 45) { if (mx < 0) onNext(); else onPrev(); }
  };
  return { dx, wasSwipe: () => moved.current, handlers: { onPointerDown, onPointerMove, onPointerUp: end, onPointerCancel: end } };
}

export function Gallery({ images, credit }: { images: GalleryImage[]; credit?: string | null }) {
  const list = images.filter((im) => !!im.src);
  const n = list.length;
  const [i, setI] = useState(0);
  const [zoom, setZoom] = useState(false);
  const thumbs = useRef<HTMLDivElement>(null);
  const go = useCallback((k: number) => setI(((k % n) + n) % n), [n]);
  const prev = useCallback(() => go(i - 1), [go, i]);
  const next = useCallback(() => go(i + 1), [go, i]);
  const swipe = useSwipe(prev, next);

  // La miniature active reste visible dans la bande
  // (défilement horizontal de la bande seulement : la page, elle, ne bouge jamais)
  useEffect(() => {
    const strip = thumbs.current; const el = strip?.querySelector<HTMLElement>(`[data-i="${i}"]`); if (!strip || !el) return;
    const left = el.offsetLeft - strip.offsetLeft, right = left + el.offsetWidth;
    if (left < strip.scrollLeft) strip.scrollTo({ left: left - 8, behavior: 'smooth' });
    else if (right > strip.scrollLeft + strip.clientWidth) strip.scrollTo({ left: right - strip.clientWidth + 8, behavior: 'smooth' });
  }, [i]);

  if (n === 0) return null;
  const multi = n > 1;
  const onKey = (e: React.KeyboardEvent) => {
    if (!multi) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
    if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
  };

  return (
    <figure className="min-w-0">
      <div
        className="group relative overflow-hidden rounded-3xl bg-[#F4F3F0] shadow-[0_30px_80px_-20px_rgba(0,0,0,.6)] ring-1 ring-white/10"
        role={multi ? 'region' : undefined}
        aria-roledescription={multi ? 'carrousel' : undefined}
        aria-label={multi ? 'Photos de la pièce' : undefined}
        tabIndex={multi ? 0 : undefined}
        onKeyDown={onKey}
      >
        {/* Bande de photos : la hauteur est fixée par le ratio 4/5, la page ne bouge pas pendant le chargement */}
        <div className="relative aspect-[4/5] w-full touch-pan-y select-none" {...(multi ? swipe.handlers : {})}>
          <div
            className="flex h-full"
            style={{ transform: `translateX(calc(${-i * 100}% + ${swipe.dx}px))`, transition: swipe.dx ? 'none' : 'transform 420ms cubic-bezier(.22,.8,.24,1)' }}
          >
            {list.map((im, k) => {
              const near = Math.abs(k - i) <= 1 || (k === 0 && i === n - 1) || (k === n - 1 && i === 0);
              const contain = im.contain ?? isCutout(im.src);
              return (
                <button
                  key={im.src}
                  type="button"
                  className="relative h-full w-full shrink-0 cursor-zoom-in focus:outline-none"
                  onClick={() => { if (!swipe.wasSwipe()) setZoom(true); }}
                  aria-label={`Agrandir la photo ${k + 1}${multi ? ` sur ${n}` : ''}`}
                  aria-hidden={k !== i}
                  tabIndex={k === i ? 0 : -1}
                >
                  <img
                    src={im.src}
                    alt={im.alt}
                    draggable={false}
                    loading={k === 0 ? 'eager' : near ? 'eager' : 'lazy'}
                    fetchPriority={k === 0 ? 'high' : undefined}
                    decoding={k === 0 ? 'sync' : 'async'}
                    className={`h-full w-full ${contain ? 'object-contain p-[8%]' : 'object-cover'}`}
                  />
                </button>
              );
            })}
          </div>
          {multi && (
            <>
              <Arrow dir="prev" onClick={prev} label="Photo précédente" className="opacity-80 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100" />
              <Arrow dir="next" onClick={next} label="Photo suivante" className="opacity-80 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100" />
              <span className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-[#161616]/70 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-white backdrop-blur-sm" aria-live="polite">
                {i + 1}/{n}
              </span>
            </>
          )}
        </div>
      </div>

      {multi && (
        <div ref={thumbs} className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Choisir une photo">
          {list.map((im, k) => (
            <button
              key={im.src}
              data-i={k}
              type="button"
              role="tab"
              aria-selected={k === i}
              aria-label={`Photo ${k + 1} sur ${n}`}
              onClick={() => go(k)}
              className={`relative aspect-[4/5] w-16 shrink-0 overflow-hidden rounded-xl bg-[#F4F3F0] transition sm:w-[72px] ${k === i ? 'ring-2 ring-white opacity-100' : 'opacity-55 ring-1 ring-white/10 hover:opacity-90'}`}
            >
              <img src={im.src} alt="" loading="lazy" decoding="async" className={`h-full w-full ${(im.contain ?? isCutout(im.src)) ? 'object-contain p-1' : 'object-cover'}`} />
            </button>
          ))}
        </div>
      )}
      {(images[i]?.credit || credit) && <figcaption className="mt-2 px-1 text-[11px] text-ink-muted">Photo : {images[i]?.credit || credit}</figcaption>}
      {zoom && <Lightbox images={list} index={i} onIndex={go} onClose={() => setZoom(false)} />}
    </figure>
  );
}

/** Affichage en grand, par-dessus la page : Échap pour fermer, flèches du clavier, balayage */
function Lightbox({ images, index, onIndex, onClose }: { images: GalleryImage[]; index: number; onIndex: (k: number) => void; onClose: () => void }) {
  const n = images.length; const multi = n > 1;
  const closeRef = useRef<HTMLButtonElement>(null);
  const swipe = useSwipe(() => onIndex(index - 1), () => onIndex(index + 1));
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const prevOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (multi && e.key === 'ArrowLeft') onIndex(index - 1);
      if (multi && e.key === 'ArrowRight') onIndex(index + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prevOverflow; before?.focus(); };
  }, [index, multi, onClose, onIndex]);
  const im = images[index];
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0E0E0F]/92 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Photo en grand" onClick={onClose}>
      <button ref={closeRef} type="button" onClick={onClose} aria-label="Fermer" className="absolute right-4 top-4 z-10 grid h-11 w-11 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
      <div className="relative flex h-full w-full touch-pan-y items-center justify-center p-4 sm:p-10" onClick={(e) => e.stopPropagation()} {...(multi ? swipe.handlers : {})}>
        <img
          key={im.src}
          src={im.src}
          alt={im.alt}
          draggable={false}
          className={`max-h-full max-w-full select-none rounded-2xl ${(im.contain ?? isCutout(im.src)) ? 'bg-[#F4F3F0] p-6' : ''}`}
          style={{ transform: swipe.dx ? `translateX(${swipe.dx}px)` : undefined, transition: swipe.dx ? 'none' : 'transform 300ms ease' }}
        />
        {multi && (
          <>
            <Arrow dir="prev" onClick={() => onIndex(index - 1)} label="Photo précédente" className="!left-4" />
            <Arrow dir="next" onClick={() => onIndex(index + 1)} label="Photo suivante" className="!right-4" />
            <span className="absolute bottom-5 left-1/2 -translate-x-1/2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold tabular-nums text-white" aria-live="polite">{index + 1}/{n}</span>
          </>
        )}
      </div>
    </div>
  );
}
