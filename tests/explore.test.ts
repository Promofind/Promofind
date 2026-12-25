import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BRAND_GAP, buildRound, layoutMasonry, pieceType, thumbUrl, type ExploreItem } from '../src/lib/explore.ts';

// Même répartition que le catalogue réel (25/12/2026) : 13 marques, 103 pièces
const BRANDS: [string, string[], number, number, number][] = [ // marque, univers, hauts, bas, accessoires
  ['torom', ['Streetwear'], 8, 3, 2], ['orem', ['Graphique', 'Rétro'], 12, 0, 0], ['m52', ['Workwear et denim', 'Streetwear'], 7, 4, 1],
  ['12lunes', ['Streetwear'], 6, 5, 1], ['clre', ['Graphique', 'Streetwear'], 9, 0, 0], ['noclout', ['Minimal'], 7, 1, 0],
  ['divin', ['Graphique', 'Streetwear'], 7, 0, 1], ['taliri', ['Techwear', 'Streetwear'], 3, 2, 2], ['arntreal', ['Techwear', 'Streetwear'], 3, 0, 3],
  ['amoses', ['Maille', 'Workwear et denim'], 5, 1, 0], ['neon', ['Graphique'], 2, 0, 3], ['lumis', ['Minimal'], 3, 0, 0], ['avnier', ['Minimal', 'Techwear'], 1, 1, 0],
];
const items: ExploreItem[] = BRANDS.flatMap(([b, u, h, l, a]) =>
  [...Array(h).fill('T-shirt'), ...Array(l).fill('Jogging'), ...Array(a).fill('Casquette')].map((name, i) => ({
    id: `${b}-${i}`, brand_id: b, brand_slug: b, brand_name: b, brand_kind: 'independent' as const, slug: `${i}`, name, image_url: 'x', image_path: null, brand_universes: u,
  })));
const rngOf = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const minGap = (list: ExploreItem[]) => { const seen = new Map<string, number>(); let m = Infinity; list.forEach((p, i) => { const j = seen.get(p.brand_id); if (j !== undefined) m = Math.min(m, i - j); seen.set(p.brand_id, i); }); return m; };

test('300 visites de 3 tours : tout est montré une fois par tour et l’écart entre marques tient, même entre deux tours', () => {
  assert.equal(items.length, 103);
  for (let s = 0; s < 300; s++) {
    const rng = rngOf(s); const all: ExploreItem[] = [];
    for (let r = 0; r < 3; r++) {
      const round = buildRound(items, all, rng);
      assert.equal(new Set(round.map((p) => p.id)).size, 103);
      all.push(...round);
    }
    assert.ok(minGap(all) > BRAND_GAP, `visite ${s} : écart ${minGap(all)}`);
  }
});

test('l’ordre change à chaque visite et à chaque tour', () => {
  const ids = (l: ExploreItem[]) => l.map((p) => p.id).join();
  assert.equal(new Set(Array.from({ length: 200 }, (_, s) => ids(buildRound(items, [], rngOf(s))))).size, 200);
  const a = buildRound(items, [], rngOf(1)); assert.notEqual(ids(a), ids(buildRound(items, a, rngOf(1))));
});

test('un nouveau tour ne recommence pas par ce qu’on vient de voir', () => {
  for (let s = 0; s < 100; s++) {
    const rng = rngOf(s); const a = buildRound(items, [], rng); const b = buildRound(items, a, rng);
    const last = new Set(a.slice(-12).map((p) => p.id));
    assert.ok(!b.slice(0, 12).some((p) => last.has(p.id)));
  }
});

test('types répartis, univers alternés, petites marques avancées', () => {
  let run = 0, small = 0, big = 0, same = 0, rnd = 0; const N = 300;
  for (let s = 0; s < N; s++) {
    const l = buildRound(items, [], rngOf(s));
    let cur = 0; l.forEach((p) => { cur = pieceType(p.name) === 'haut' ? cur + 1 : 0; run = Math.max(run, cur); });
    const pos = (b: string[]) => { const x = l.flatMap((p, i) => (b.includes(p.brand_id) ? [i] : [])); return x.reduce((a, c) => a + c, 0) / x.length; };
    small += pos(['lumis', 'avnier', 'neon']) / N; big += pos(['torom', 'orem', 'm52', '12lunes']) / N;
    const share = (q: ExploreItem[]) => q.slice(1).filter((p, i) => p.brand_universes!.some((u) => q[i].brand_universes!.includes(u))).length / 102;
    same += share(l) / N; const r = rngOf(s + 9999); rnd += share(l.map((p) => [r(), p] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1])) / N;
  }
  console.log(`  plus longue suite de hauts ${run} ; position moyenne petites marques ${small.toFixed(0)}, grandes ${big.toFixed(0)} ; voisins de même univers ${(same * 100).toFixed(0)} % (au hasard ${(rnd * 100).toFixed(0)} %)`);
  assert.ok(run <= 8); assert.ok(small < big - 10); assert.ok(same < rnd * 0.75);
});

test('petits catalogues : aucune erreur, rien de perdu', () => {
  assert.deepEqual(buildRound([]), []);
  const one = items.filter((p) => p.brand_id === 'orem');
  assert.equal(buildRound(one, one).length, 12);
  assert.equal(buildRound(items.filter((p) => ['orem', 'lumis'].includes(p.brand_id))).length, 15);
});

test('type déduit du nom', () => {
  const cases: [string, string][] = [['Forged Sand Denim Bomber', 'haut'], ['Brown Scarf Flannel', 'haut'], ['Card Selvedge Blue Jeans', 'bas'], ['Blue Selvedge Bootcut', 'bas'], ['Firefighter Selvedge Jacket', 'haut'], ['Nacre Denim', 'bas'], ['Denim Pant', 'bas'], ['Trackpant Cobalt', 'bas'], ['Short Rose Quartz', 'bas'], ['Trousse de toilette Deep Blue', 'accessoire'], ['Chaussettes Signature Rose', 'accessoire'], ['Studded Dog Tag', 'accessoire'], ['Sandales Touka', 'accessoire'], ['Newtype Beanie', 'accessoire'], ['Cheetah DoubleTongue', 'accessoire'], ['Black Puff Set', 'haut'], ['Débardeur Trèfle Essentiel Blanc', 'haut']];
  for (const [n, t] of cases) assert.equal(pieceType(n), t, n);
});

test('photos Shopify en 600 px, sans doubler le paramètre', () => {
  assert.equal(thumbUrl('https://cdn.shopify.com/a.png?v=1'), 'https://cdn.shopify.com/a.png?v=1&width=600');
  assert.equal(thumbUrl('https://cdn.shopify.com/a.png?v=1&width=900'), 'https://cdn.shopify.com/a.png?v=1&width=600');
  assert.equal(thumbUrl('https://autre.fr/a.png'), 'https://autre.fr/a.png');
});

test('mosaïque : stable quand on ajoute, sans chevauchement, marques rarement voisines', () => {
  for (const cols of [2, 3, 4, 5]) {
    let touching = 0, total = 0;
    for (let s = 0; s < 40; s++) {
      const rng = rngOf(s); const a = buildRound(items, [], rng); const list = [...a, ...buildRound(items, a, rng)];
      const tiles = list.map((p, i) => ({ key: `${i}`, brand: p.brand_id, ratio: 0.65 + rng() * 0.6, round: i < 103 ? 0 : 1 }));
      const o = { width: 1000, cols, gap: 10, caption: 0, mark: 60 };
      const full = layoutMasonry(tiles, o); const part = layoutMasonry(tiles.slice(0, 48), o);
      assert.deepEqual(full.tiles.slice(0, 48), part.tiles); assert.equal(full.marks.length, 1);
      full.tiles.forEach((p, i) => { for (let j = Math.max(0, i - 40); j < i; j++) { const q = full.tiles[j];
        if (q.col === p.col) assert.ok(p.y >= q.y + q.h || q.y >= p.y + p.h);
        if (list[i].brand_id === list[j].brand_id && Math.abs(q.col - p.col) <= 1 && q.y < p.y + p.h + 10 && q.y + q.h + 10 >= p.y) touching++; } });
      total += list.length;
    }
    console.log(`  ${cols} colonnes : ${(touching / total * 100).toFixed(1)} % de tuiles voisines de la même marque`);
    assert.ok(touching / total < 0.03);
  }
});
