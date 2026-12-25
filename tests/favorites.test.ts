import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { browserStorage, createFavorites, type FavoriteProduct } from '../src/lib/favorites.ts';

const mem = new Map<string, string>();
Object.assign(globalThis, { localStorage: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } } });
const p = (id: string): FavoriteProduct => ({ id, name: `Pièce ${id}`, slug: id, brand_name: 'M', brand_slug: 'm', brand_kind: 'independent' });
beforeEach(() => mem.clear());

test('ajoute, retire, et retrouve les favoris à la visite suivante', () => {
  const a = createFavorites({ load: browserStorage.load, save: browserStorage.save });
  assert.equal(a.toggle(p('1')), true); a.toggle(p('2'));
  const b = createFavorites({ load: browserStorage.load, save: browserStorage.save });
  assert.deepEqual(b.get().map((f) => f.id), ['2', '1']);
  assert.equal(b.toggle(p('2')), false); assert.equal(b.has('2'), false); assert.equal(b.has('1'), true);
});

test('ne garde ni photo, ni prix, ni lien de boutique', () => {
  const a = createFavorites({ load: browserStorage.load, save: browserStorage.save });
  a.toggle({ ...p('1'), image_url: 'https://x', product_url: 'https://boutique', current_price: 10 } as FavoriteProduct);
  assert.doesNotMatch(mem.get('pf_favoris')!, /https|price/);
});

test('stockage abîmé ou refusé : le site continue', () => {
  mem.set('pf_favoris', '{cassé'); assert.deepEqual(browserStorage.load(), []);
  mem.set('pf_favoris', '{"v":1,"items":[null,{"id":3}]}'); assert.deepEqual(browserStorage.load(), []);
  const a = createFavorites({ load: () => [], save: () => { browserStorage.save([]); } });
  const old = localStorage.setItem; localStorage.setItem = () => { throw new Error('plein'); };
  assert.doesNotThrow(() => a.toggle(p('1'))); assert.equal(a.has('1'), true); localStorage.setItem = old;
});

test('prévient les cœurs affichés', () => {
  const a = createFavorites({ load: () => [], save: () => {} }); let n = 0;
  const off = a.subscribe(() => n++); a.toggle(p('1')); off(); a.toggle(p('1')); assert.equal(n, 1);
});
