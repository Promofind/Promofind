export function formatPrice(value: number | null | undefined, currency = 'EUR'): string {
  if (value === null || value === undefined) return '';
  const n = Number(value);
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency, currencyDisplay: 'narrowSymbol', minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '';
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));
}

/** Date courte pour les cartes : « 18/12 » (l'année n'apparaît que si elle diffère). */
export function formatShortDate(value: string | null | undefined): string {
  if (!value) return '';
  const d = new Date(value);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return new Intl.DateTimeFormat('fr-FR', sameYear ? { day: '2-digit', month: '2-digit' } : { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '';
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(new Date(value));
}

export function slugify(input: string): string {
  return input
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}

export const verifLabels: Record<string, string> = {
  verified: 'Vérifié',
  to_verify: 'À vérifier',
  price_unavailable: 'Prix indisponible',
  promo_expired: 'Promotion expirée',
  source_error: 'Erreur de source',
};

export const storefrontStatusLabels: Record<string, string> = {
  preparing: 'En préparation',
  pending_review: 'En attente de validation',
  published: 'Publiée',
  suspended: 'Suspendue',
  archived: 'Archivée',
};

export const pubStatusLabels: Record<string, string> = { draft: 'Brouillon', published: 'Publié', archived: 'Archivé' };

export function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');
}

/** Contraste WCAG entre deux couleurs hexadécimales */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

export function readableOn(bg: string): string {
  return contrastRatio(bg, '#1B1B1A') >= contrastRatio(bg, '#FFFFFF') ? '#1B1B1A' : '#FFFFFF';
}
