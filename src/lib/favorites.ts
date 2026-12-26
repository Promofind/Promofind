import { useSyncExternalStore } from 'react';

// Favoris sans compte : gardés dans ce navigateur (localStorage). Perdus si le visiteur vide son navigateur.
// Structure prévue pour accueillir plus tard des collections et une synchronisation avec un compte.
const KEY = 'pf:favoris:v1';
type Store = { items: { id: string; at: string }[] };

let cache: Store | null = null;
const listeners = new Set<() => void>();

function read(): Store {
  if (cache) return cache;
  try { const raw = localStorage.getItem(KEY); const s = raw ? JSON.parse(raw) : null; cache = s && Array.isArray(s.items) ? s : { items: [] }; }
  catch { cache = { items: [] }; }
  return cache!;
}
function write(s: Store) {
  cache = s;
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* navigation privée : favoris gardés le temps de la visite */ }
  listeners.forEach((l) => l());
}
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === KEY) { cache = null; listeners.forEach((l) => l()); } });

export function toggleFavorite(id: string) {
  const s = read();
  write(s.items.some((x) => x.id === id) ? { items: s.items.filter((x) => x.id !== id) } : { items: [{ id, at: new Date().toISOString() }, ...s.items] });
}

export function useFavorites(): string[] {
  const s = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, read, () => ({ items: [] } as Store));
  return s.items.map((x) => x.id);
}
