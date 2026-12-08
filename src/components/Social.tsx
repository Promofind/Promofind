import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { fetchHomeBlocks } from '../lib/queries';
import { useToast } from './toast';

/** Comptes PromoFind, réglables dans l'admin (Textes de l'accueil : social_tiktok, social_instagram) */
export function useSocials() {
  const q = useQuery({ queryKey: ['home_blocks'], queryFn: fetchHomeBlocks, staleTime: 300_000 });
  const get = (k: string) => q.data?.find((b) => b.key === k && b.cta_url)?.cta_url ?? null;
  return { tiktok: get('social_tiktok'), instagram: get('social_instagram') };
}

const TikTokIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.6 5.8A4.3 4.3 0 0 1 15.5 3h-3.1v12.4a2.6 2.6 0 1 1-2.6-2.6c.3 0 .5 0 .8.1V9.7a5.7 5.7 0 1 0 4.9 5.7V9.1a7.3 7.3 0 0 0 4.3 1.4V7.4a4.3 4.3 0 0 1-3.2-1.6z" /></svg>
);
const InstaIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" /></svg>
);

/** Boutons « Suis PromoFind » */
export function FollowButtons({ className = '' }: { className?: string }) {
  const { tiktok, instagram } = useSocials();
  if (!tiktok && !instagram) return null;
  const cls = 'inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-[#161616] transition hover:bg-white/85';
  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      {tiktok && <a href={tiktok} target="_blank" rel="noopener" className={cls}><TikTokIcon />TikTok</a>}
      {instagram && <a href={instagram} target="_blank" rel="noopener" className={cls}><InstaIcon />Instagram</a>}
    </div>
  );
}

/** Bandeau d'abonnement, placé dans le pied de page et sur l'accueil */
export function FollowBand() {
  const { tiktok, instagram } = useSocials();
  if (!tiktok && !instagram) return null;
  return (
    <section className="container-pf py-14">
      <div className="card flex flex-col items-start justify-between gap-6 p-8 sm:flex-row sm:items-center sm:p-10">
        <div className="max-w-xl">
          <p className="eyebrow">Chaque jour, une pépite</p>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl">Le streetwear du peuple, en vidéo</h2>
          <p className="mt-3 text-ink-soft">Une marque indépendante à découvrir par jour, les vraies promos, zéro arnaque. Abonne-toi pour ne rien rater.</p>
        </div>
        <FollowButtons />
      </div>
    </section>
  );
}

/** Bouton Partager : feuille de partage du téléphone, sinon copie du lien */
export function ShareButton({ title, className = '' }: { title: string; className?: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const share = async () => {
    const url = `${window.location.origin}${window.location.pathname}?src=partage`;
    setBusy(true);
    try {
      if (navigator.share) await navigator.share({ title, text: `${title} : trouvé sur PromoFind`, url });
      else { await navigator.clipboard.writeText(url); toast('success', 'Lien copié, envoie-le à qui tu veux'); }
    } catch { /* partage annulé */ } finally { setBusy(false); }
  };
  return (
    <button type="button" onClick={share} disabled={busy} className={className || 'btn-ghost inline-flex h-11 items-center gap-2 px-5'}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 3v13M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" /></svg>
      Partager
    </button>
  );
}
