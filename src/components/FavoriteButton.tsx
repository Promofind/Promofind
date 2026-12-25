import { favorites, useIsFavorite, type FavoriteProduct } from '../lib/favorites';

const Heart = ({ on, size }: { on: boolean; size: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={on ? '#FF3B3B' : 'none'} stroke={on ? '#FF3B3B' : 'currentColor'} strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 20.5S3.5 15.6 3.5 9.4A4.7 4.7 0 0 1 12 6.6a4.7 4.7 0 0 1 8.5 2.8c0 6.2-8.5 11.1-8.5 11.1z" />
  </svg>
);

/** Cœur favori : discret sur une photo (par défaut), ou bouton avec texte quand `className` est fourni. */
export function FavoriteButton({ p, className }: { p: FavoriteProduct; className?: string }) {
  const on = useIsFavorite(p.id);
  if (className) {
    return (
      <button type="button" aria-pressed={on} onClick={() => favorites.toggle(p)} className={className}>
        <Heart on={on} size={18} />{on ? 'En favori' : 'Favori'}
      </button>
    );
  }
  return (
    <button type="button" aria-label={`${on ? 'Retirer des favoris' : 'Ajouter aux favoris'} : ${p.name}`} onClick={() => favorites.toggle(p)}
      className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-full text-white">
      <span className={`flex h-8 w-8 items-center justify-center rounded-full backdrop-blur-sm transition ${on ? 'bg-[#161616]/70' : 'bg-[#161616]/35 hover:bg-[#161616]/70'}`}><Heart on={on} size={16} /></span>
    </button>
  );
}
