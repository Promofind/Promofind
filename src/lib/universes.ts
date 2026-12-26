/** Les univers PromoFind : une marque peut en avoir plusieurs. Le libellé est celui stocké sur la marque (brands.universes). */
export interface Universe { slug: string; label: string; blurb: string; bg: string; fg: string; accent: string; font?: string; weight?: number }

export const UNIVERSES: Universe[] = [
  { slug: 'workwear-et-denim', label: 'Workwear et denim', blurb: 'Denim brut, toiles solides, coupes de travail', bg: '#1F2A3A', fg: '#E9E4D8', accent: '#C9A86A' },
  { slug: 'maille', label: 'Maille', blurb: 'Tricots, textures et pulls qui ont du caractère', bg: '#3B2A22', fg: '#F3E9DC', accent: '#D98E5F' },
  { slug: 'techwear', label: 'Techwear', blurb: 'Matières techniques, détails fonctionnels', bg: '#15181B', fg: '#DDE3E8', accent: '#7FD1C3' },
  { slug: 'minimal', label: 'Minimal', blurb: 'Peu de choses, mais les bonnes', bg: '#E8E6E1', fg: '#151515', accent: '#151515', font: "'Bodoni Moda', Didot, Georgia, serif", weight: 400 },
  { slug: 'graphique', label: 'Graphique', blurb: 'Dessins, imprimés et pièces qui se remarquent', bg: '#2A1636', fg: '#F6E8FF', accent: '#FF6FB5' },
  { slug: 'retro', label: 'Rétro', blurb: 'Clubs imaginaires, western et inspirations d’époque', bg: '#5B2A1C', fg: '#F7E6CF', accent: '#E8B04A' },
  { slug: 'avant-garde', label: 'Avant-garde', blurb: 'Formes uniques, volumes et pièces qui ne ressemblent à rien d’autre', bg: '#0C0C0C', fg: '#F4F1EA', accent: '#B9B2A5' },
  { slug: 'y2k', label: 'Y2K', blurb: 'Rubans, strass, dentelle et clins d’œil aux années 2000', bg: '#F3D6E6', fg: '#2B0F22', accent: '#E04FA0' },
  { slug: 'camo', label: 'Camo', blurb: 'Camouflages revisités, délavés, upcyclés ou dessinés maison', bg: '#2F3A24', fg: '#EDEBD8', accent: '#9BA77A' },
  { slug: 'reliefs-et-textures', label: 'Reliefs et textures', blurb: 'Matières en relief, gaufrées, matelassées ou superposées', bg: '#D9CFC1', fg: '#2A2119', accent: '#8C6B4F' },
  { slug: 'streetwear', label: 'Streetwear', blurb: 'Culture de rue, drops et pièces du quotidien', bg: '#202022', fg: '#F2F2F2', accent: '#FF3B3B' },
  { slug: 'basiques', label: 'Basiques', blurb: 'Les essentiels bien faits', bg: '#D9D6CF', fg: '#161616', accent: '#161616' },
];

export const universeBySlug = (s: string) => UNIVERSES.find((u) => u.slug === s);
export const universeByLabel = (l: string) => UNIVERSES.find((u) => u.label === l);
export const universeHref = (label: string) => `/univers/${universeByLabel(label)?.slug ?? encodeURIComponent(label)}`;
