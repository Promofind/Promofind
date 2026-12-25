import { useSyncExternalStore } from 'react';
import type { PublicProduct } from './types';

/**
 * Favoris sans compte, gardés dans le navigateur.
 * Pour ajouter un compte plus tard : écrire un autre FavoritesStorage (Supabase) et le passer à createFavorites.
 * Pour les collections : le champ `collection` est déjà prévu sur chaque favori.
 */
export type FavoriteProduct = Pick<PublicProduct, 'id' | 'name' | 'slug' | 'brand_name' | 'brand_slug' | 'brand_kind'>;
export interface Favorite {
  /** Identifiant du produit */
  id: string;
  savedAt: string;
  /** Réservé aux futures collections (null = « tous mes favoris ») */
  collection: string | null;
  /** De quoi nommer la pièce si elle quitte le site. Jamais de photo : l'accord de la marque peut changer. */
  product: FavoriteProduct;
}
export interface FavoritesStorage {
  load(): Favorite[];
  save(list: Favorite[]): void;
  /** Prévient quand les favoris changent ailleurs (autre onglet) */
  watch?(onChange: () => void): () => void;
}

const KEY = 'pf_favoris';
const valid = (f: unknown): f is Favorite => {
  const x = f as Favorite | null;
  return !!x && typeof x.id === 'string' && !!x.product && typeof x.product.name === 'string' && typeof x.product.slug === 'string' && typeof x.product.brand_slug === 'string';
};

export const browserStorage: FavoritesStorage = {
  load() {
    try {
      const data = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { v: number; items: unknown[] } | null;
      return Array.isArray(data?.items) ? data.items.filter(valid) : [];
    } catch { return []; }
  },
  save(list) {
    try { localStorage.setItem(KEY, JSON.stringify({ v: 1, items: list })); } catch { /* stockage refusé : les favoris durent le temps de la visite */ }
  },
  watch(onChange) {
    const on = (e: StorageEvent) => { if (e.key === KEY || e.key === null) onChange(); };
    window.addEventListener('storage', on);
    return () => window.removeEventListener('storage', on);
  },
};

export function createFavorites(storage: FavoritesStorage) {
  let list: Favorite[] | null = null;
  const listeners = new Set<() => void>();
  let unwatch: (() => void) | undefined;
  const get = () => (list ??= storage.load());
  const emit = () => listeners.forEach((l) => l());
  return {
    get,
    has: (id: string) => get().some((f) => f.id === id),
    /** Ajoute ou retire ; renvoie true si la pièce est maintenant en favori */
    toggle(p: FavoriteProduct): boolean {
      const on = !get().some((f) => f.id === p.id);
      const product: FavoriteProduct = { id: p.id, name: p.name, slug: p.slug, brand_name: p.brand_name, brand_slug: p.brand_slug, brand_kind: p.brand_kind };
      list = on ? [{ id: p.id, savedAt: new Date().toISOString(), collection: null, product }, ...get()] : get().filter((f) => f.id !== p.id);
      storage.save(list);
      emit();
      return on;
    },
    subscribe(l: () => void) {
      if (!listeners.size) unwatch = storage.watch?.(() => { list = storage.load(); emit(); });
      listeners.add(l);
      return () => { listeners.delete(l); if (!listeners.size) { unwatch?.(); unwatch = undefined; } };
    },
  };
}

export const favorites = createFavorites(browserStorage);
export const useFavorites = () => useSyncExternalStore(favorites.subscribe, favorites.get);
export const useIsFavorite = (id: string) => useSyncExternalStore(favorites.subscribe, () => favorites.has(id));
