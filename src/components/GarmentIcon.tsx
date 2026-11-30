/** Petites icônes de vêtements, affichées quand un article n'a pas encore de photo. */
export type Garment = 'hoodie' | 'tee' | 'shirt' | 'jacket' | 'pants' | 'knit' | 'cap' | 'beanie' | 'bag' | 'belt' | 'set';

const RULES: [Garment, RegExp][] = [
  ['set', /\b(set|ensemble|tracksuit|fit complet)\b/i],
  ['cap', /\b(cap|casquette)\b/i],
  ['beanie', /\b(beanie|bonnet)\b/i],
  ['bag', /\b(bag|sac|trousse|pouch|duffle|tote)\b/i],
  ['belt', /\b(belt|ceinture|carabiner|mousqueton)\b/i],
  ['jacket', /\b(veste|jacket|windbreaker|rainjacket|puffer|doudoune|sherpa|parka|blouson|manteau|coat)\b/i],
  ['hoodie', /\b(hoodie|zip|sweat|capuche|crewneck|fullzip|fleece)\b/i],
  ['knit', /\b(knit|pull|maille|cardigan)\b/i],
  ['pants', /\b(pant|pants|pantalon|jogging|jogger|jean|jeans|denim|cargo|jort|short)\b/i],
  ['tee', /\b(t-shirt|tshirt|tee|maillot|jersey|longsleeve|manches longues)\b/i],
  ['shirt', /\b(chemise|shirt|polo)\b/i],
];

export function garmentOf(name: string): Garment {
  for (const [g, re] of RULES) if (re.test(name)) return g;
  return 'tee';
}

const PATHS: Record<Garment, string> = {
  tee: 'M22 14 L32 9 Q40 14 48 9 L58 14 L68 26 L58 32 L56 28 L56 70 L24 70 L24 28 L22 32 L12 26 Z',
  shirt: 'M22 14 L32 9 L40 18 L48 9 L58 14 L68 26 L58 32 L56 28 L56 70 L24 70 L24 28 L22 32 L12 26 Z M40 18 L40 70 M36 30 h0.1 M36 42 h0.1 M36 54 h0.1',
  hoodie: 'M24 16 Q28 6 40 6 Q52 6 56 16 L68 28 L60 36 L56 32 L56 70 L24 70 L24 32 L20 36 L12 28 Z M32 14 Q40 24 48 14 M36 22 L36 34 M44 22 L44 34 M30 52 h20 v10 h-20 Z',
  jacket: 'M24 12 L34 8 L40 16 L46 8 L56 12 L68 30 L66 66 L58 66 L56 34 L56 70 L24 70 L24 34 L22 66 L14 66 L12 30 Z M40 16 L40 70 M28 46 h7 M45 46 h7',
  knit: 'M22 14 L32 9 Q40 15 48 9 L58 14 L68 30 L66 66 L58 66 L56 32 L56 70 L24 70 L24 32 L22 66 L14 66 L12 30 Z M24 64 h32 M14 60 h8 M58 60 h8 M28 30 l4 4 l4 -4 l4 4 l4 -4 l4 4 l4 -4',
  pants: 'M24 8 h32 l4 62 h-14 l-6 -40 l-6 40 h-14 Z M24 16 h32',
  cap: 'M14 50 Q14 22 40 22 Q66 22 66 50 Z M14 50 Q40 46 74 54 Q70 60 60 58 L14 54 Z M40 22 v-3',
  beanie: 'M16 54 Q16 18 40 18 Q64 18 64 54 Z M14 54 h52 v12 h-52 Z M40 18 v-6 M36 10 h8',
  bag: 'M16 30 h48 l-4 38 h-40 Z M28 30 Q28 14 40 14 Q52 14 52 30',
  belt: 'M8 36 h64 v10 h-64 Z M30 32 h14 v18 h-14 Z M36 41 h8',
  set: 'M18 10 L28 6 Q34 10 40 6 L50 10 L58 20 L50 25 L48 22 L48 40 L20 40 L20 22 L18 25 L10 20 Z M24 46 h22 l3 26 h-10 l-4 -18 l-4 18 h-10 Z',
};

export function GarmentIcon({ name, className = '', color = 'currentColor' }: { name: string; className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 80 80" className={className} fill="none" stroke={color} strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <path d={PATHS[garmentOf(name)]} />
    </svg>
  );
}
