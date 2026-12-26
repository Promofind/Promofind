// Textes des épingles : construits uniquement à partir des données réelles du catalogue.
// Rien n'est inventé : pas de matière, pas d'origine, pas de prix qui ne viennent pas de la base.

export type PinProduct = {
  id: string; name: string; slug: string; brand_name: string; brand_slug: string; brand_kind: 'independent' | 'retailer';
  current_price: number | null; currency: string; verification_status: string; last_checked_at: string | null;
  image_url: string | null; image_path: string | null; brand_universes: string[] | null; brand_origin: string | null;
};

/** Petit hachage stable : la même pièce et la même variante donnent toujours le même tirage */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export const pick = <T,>(arr: T[], seed: number): T => arr[seed % arr.length];

const COUNTRY_EN: Record<string, string> = {
  France: 'FRANCE', Japon: 'JAPAN', 'Royaume-Uni': 'UNITED KINGDOM', Espagne: 'SPAIN', Portugal: 'PORTUGAL', 'Pays-Bas': 'NETHERLANDS',
  Danemark: 'DENMARK', Italie: 'ITALY', Allemagne: 'GERMANY', Belgique: 'BELGIUM', Suède: 'SWEDEN', 'États-Unis': 'USA', Corée: 'KOREA', 'Corée du Sud': 'KOREA',
};
const UNIVERSE_EN: Record<string, string> = {
  'Workwear et denim': 'WORKWEAR', Maille: 'KNITWEAR', Techwear: 'TECHWEAR', Minimal: 'MINIMAL', Graphique: 'GRAPHIC', Rétro: 'VINTAGE',
  'Avant-garde': 'DESIGNER', Y2K: 'Y2K', Camo: 'CAMO', 'Reliefs et textures': 'TEXTURE', Streetwear: 'STREETWEAR', Basiques: 'ESSENTIALS',
};

export type Garment = 'maille' | 'veste' | 'doudoune' | 'pantalon' | 'chemise' | 'tshirt' | 'chaussure' | 'sac' | 'accessoire' | 'piece';
/** Type de pièce déduit du nom exact de l'article (FR et EN), sinon « pièce » */
export function garmentOf(name: string): Garment {
  const n = name.toLowerCase();
  if (/doudoune|puffer|down jacket/.test(n)) return 'doudoune';
  if (/pull|knit|maille|cardigan|sweater|gilet/.test(n)) return 'maille';
  if (/veste|jacket|blouson|manteau|coat|parka|sherpa|overshirt|surchemise/.test(n)) return 'veste';
  if (/pantalon|pant|jean|denim trouser|cargo|jogging|short|trouser/.test(n)) return 'pantalon';
  if (/chemise|shirt(?!.*t-shirt)/.test(n) && !/t-shirt|tee/.test(n)) return 'chemise';
  if (/t-shirt|tee|débardeur|top|hoodie|sweat|crewneck/.test(n)) return 'tshirt';
  if (/sneaker|chaussure|shoe|boot|doubletongue|derby|mule/.test(n)) return 'chaussure';
  if (/sac|bag|tote|pouch|duffle|pochette/.test(n)) return 'sac';
  if (/bonnet|beanie|cap|casquette|écharpe|scarf|ceinture|belt|chaussette|sock|carabiner/.test(n)) return 'accessoire';
  return 'piece';
}
export const GARMENT_LABEL: Record<Garment, string> = {
  maille: 'maille', veste: 'veste', doudoune: 'doudoune', pantalon: 'pantalon', chemise: 'chemise', tshirt: 'haut', chaussure: 'chaussure', sac: 'sac', accessoire: 'accessoire', piece: 'pièce',
};

const HOOKS: Record<Garment | 'any', string[]> = {
  any: ['Cette pièce ne ressemble pas aux autres', 'Une autre vision du streetwear', 'Le détail qui change tout', 'Repérée pour toi', 'Une marque à connaître', 'Pas celle que tout le monde porte'],
  maille: ['Quand la maille devient une pièce forte', 'Une maille qui a du caractère', 'Le pull qu’on remarque'],
  veste: ['La veste qui fait la tenue', 'Une veste qui a une histoire', 'La pièce forte de l’hiver'],
  doudoune: ['La doudoune qui sort du lot', 'Chaud, mais jamais banal'],
  pantalon: ['Le bas qui change la silhouette', 'Une coupe qui se remarque'],
  chemise: ['Une chemise qui raconte quelque chose', 'Le motif qui fait la différence'],
  tshirt: ['Un basique qui n’en est pas un', 'Le haut qui fait parler'],
  chaussure: ['Des chaussures qu’on ne croise pas partout', 'La paire qui fait la tenue'],
  sac: ['Le sac qui complète tout', 'Un sac pensé pour durer'],
  accessoire: ['Le détail qui change tout', 'Petit accessoire, grand effet'],
  piece: ['Cette pièce ne ressemble pas aux autres'],
};
const ORIGIN_HOOKS: Record<string, string[]> = {
  Japon: ['Une découverte venue du Japon', 'Le Japon, autrement'],
  'Royaume-Uni': ['Une découverte venue de Londres'],
};

/** Accroches possibles pour cette pièce (la variante choisit dans la liste) */
export function hooksFor(p: PinProduct): string[] {
  const g = garmentOf(p.name);
  const list = [...(ORIGIN_HOOKS[p.brand_origin ?? ''] ?? []), ...HOOKS[g], ...HOOKS.any];
  return [...new Set(list)];
}

export function categoryLabel(p: PinProduct): string {
  const parts: string[] = [];
  const c = p.brand_origin ? COUNTRY_EN[p.brand_origin] : undefined;
  if (c) parts.push(c);
  const u = (p.brand_universes ?? []).find((x) => x !== 'Basiques') ?? p.brand_universes?.[0];
  if (u && UNIVERSE_EN[u]) parts.push(UNIVERSE_EN[u]);
  if (!parts.length) parts.push(p.brand_kind === 'independent' ? 'INDEPENDENT' : 'ESSENTIALS');
  return parts.join(' · ');
}

const SYM: Record<string, string> = { EUR: '€', GBP: '£', USD: '$', JPY: '¥' };
export function priceText(p: PinProduct): string | null {
  if (p.verification_status !== 'verified' || p.current_price === null) return null;
  const n = Number(p.current_price);
  const v = p.currency === 'JPY' ? Math.round(n).toLocaleString('fr-FR') : n.toFixed(2).replace('.', ',').replace(',00', '');
  return `${v} ${SYM[p.currency] ?? p.currency}`;
}
export function verifiedOn(p: PinProduct): string | null {
  if (p.verification_status !== 'verified' || !p.last_checked_at) return null;
  return new Date(p.last_checked_at).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

const PREP: Record<string, string> = { Japon: 'au', 'Royaume-Uni': 'au', Portugal: 'au', Danemark: 'au', 'Pays-Bas': 'aux', 'États-Unis': 'aux', Corée: 'en', 'Corée du Sud': 'en' };
export const inCountry = (c: string) => `${PREP[c] ?? 'en'} ${c}`;

/** Informations de la carte : seulement ce que la base sait vraiment */
export function factsFor(p: PinProduct): string[] {
  const f: string[] = [];
  const unis = (p.brand_universes ?? []).filter((u) => u !== 'Basiques');
  if (unis.length) f.push(`Univers ${unis.slice(0, 2).join(' · ').toLowerCase()}`);
  if (p.brand_origin) f.push(`Marque basée ${inCountry(p.brand_origin)}`);
  if (p.currency !== 'EUR' && priceText(p)) f.push('Prix affiché dans la devise de la boutique');
  return f.slice(0, 2);
}

export function keywordsFor(p: PinProduct): string[] {
  const k = new Set<string>();
  k.add(GARMENT_LABEL[garmentOf(p.name)]);
  (p.brand_universes ?? []).slice(0, 2).forEach((u) => k.add(u.toLowerCase()));
  k.add(p.brand_kind === 'independent' ? 'marque indépendante' : 'classique');
  if (p.brand_origin) k.add(`mode ${p.brand_origin === 'Japon' ? 'japonaise' : p.brand_origin === 'France' ? 'française' : p.brand_origin === 'Royaume-Uni' ? 'britannique' : p.brand_origin.toLowerCase()}`);
  k.delete('pièce');
  return [...k].slice(0, 4);
}

export function productUrl(p: PinProduct): string {
  return `https://promofind.fr/${p.brand_kind === 'independent' ? 'marques' : 'classiques'}/${p.brand_slug}/${p.slug}`;
}

/** Titre, description et lien à copier dans Pinterest */
export function pinterestTexts(p: PinProduct, hook: string) {
  const price = priceText(p);
  const title = `${p.name}, ${p.brand_name} : trouvaille PromoFind`.slice(0, 100);
  const kw = keywordsFor(p);
  const desc = [
    `${hook}.`,
    `${p.name} de ${p.brand_name}${p.brand_kind === 'independent' ? ', marque indépendante' : ''}${p.brand_origin ? ` basée ${inCountry(p.brand_origin)}` : ''}.`,
    price ? `Prix vérifié${verifiedOn(p) ? ` le ${verifiedOn(p)}` : ''} : ${price}.` : '',
    'Découvrez la pièce et la boutique officielle sur promofind.fr.',
    kw.length ? `Mots-clés : ${kw.join(', ')}.` : '',
  ].filter(Boolean).join(' ').slice(0, 500);
  return { title, description: desc, link: `${productUrl(p)}?src=pinterest`, keywords: kw };
}
