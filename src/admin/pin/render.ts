// Moteur de dessin des épingles Pinterest PromoFind (1000 × 1500 px, ratio 2:3).
// Dessin direct sur canvas : aucune image générée, seulement les photos officielles de la marque.
import { categoryLabel, factsFor, priceText, verifiedOn, keywordsFor, type PinProduct } from './texts';

export const W = 1000;
export const H = 1500;
export type Layout = 'journal' | 'aesthetic' | 'outfit' | 'photo' | 'magazine' | 'editorial' | 'couverture' | 'fiche';
export type OutfitSlot = 'haut' | 'tete' | 'bas' | 'sac' | 'chaussettes' | 'bague' | 'objet' | 'objet2' | 'lunettes' | 'ecouteurs' | 'parfum' | 'bijou' | 'bracelet' | 'portefeuille' | 'chaussures';
export type OutfitPiece = { img: HTMLImageElement; brand: string; name: string; catalogue: boolean; slot: OutfitSlot; cm?: number }; // cm : taille réelle (hauteur d'un vêtement, plus grand côté d'un accessoire)
export type Backdrop = 'beton' | 'perle';
export type PinOptions = {
  layout: Layout; backdrop: Backdrop; hook: string; facts: string[];
  zoom: number; offsetX: number; offsetY: number; // cadrage de la photo principale (zoom ≥ 1, décalages -1…1)
  seed: number;
  caption?: string; // texte « écrit à la main » de la mise en page Aesthetic
  outfit?: OutfitPiece[]; // pièces de la tenue : catalogue PromoFind (pastille rouge) ou objets de déco libres de droits
  credit?: string; // d'où vient la photo, ex. « Photo : @toromparis » ou « Photo : torom.paris »
};

const SERIF = "'Bodoni Moda', 'Didot', Georgia, serif";
const SANS = "'Inter', system-ui, sans-serif";
const INK = '#141414';
const OFF = '#F4F1EA';
const MUTED = '#6E6B66';
const RED = '#FF3B3B';

export async function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous'; // indispensable pour pouvoir exporter le PNG
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Photo impossible à charger'));
    img.src = src;
  });
}

/** Photo sur fond blanc ou transparent (packshot) : on la pose dans un cadre au lieu de la recadrer */
export function isPackshot(img: HTMLImageElement): boolean {
  const c = document.createElement('canvas'); c.width = 40; c.height = 40;
  const x = c.getContext('2d')!; x.drawImage(img, 0, 0, 40, 40);
  const d = x.getImageData(0, 0, 40, 40).data;
  let light = 0, n = 0;
  for (let i = 0; i < 40; i++) for (const [px, py] of [[i, 0], [i, 39], [0, i], [39, i]]) {
    const k = (py * 40 + px) * 4; n++;
    if (d[k + 3] < 20 || (d[k] > 232 && d[k + 1] > 232 && d[k + 2] > 232)) light++;
  }
  return light / n > 0.8;
}

/** Note d'une photo pour la mise en avant : on cherche une photo portée par un mannequin, en entier,
 * sur un fond studio (clair, gris ou détouré). Les gros plans de matière et les photos du vêtement seul passent après. */
export function photoStats(img: HTMLImageElement) {
  const CW = 96, CH = 128;
  const c = document.createElement('canvas'); c.width = CW; c.height = CH;
  const x = c.getContext('2d')!; x.drawImage(img, 0, 0, CW, CH);
  const d = x.getImageData(0, 0, CW, CH).data;
  // Couleur du fond : médiane des bords
  const border: number[][] = [];
  for (let i = 0; i < CW; i++) border.push([i, 0], [i, CH - 1]);
  for (let j = 0; j < CH; j++) border.push([0, j], [CW - 1, j]);
  const px = (i: number, j: number) => { const k = (j * CW + i) * 4; return [d[k], d[k + 1], d[k + 2], d[k + 3]]; };
  const bs = border.map(([i, j]) => px(i, j)).filter((v) => v[3] > 20);
  const med = (k: number) => { const a = bs.map((v) => v[k]).sort((m, n) => m - n); return a.length ? a[a.length >> 1] : 255; };
  const bg = [med(0), med(1), med(2)];
  const transparentBorder = bs.length < border.length * 0.5;
  let bgCount = 0, skin = 0; const rows = new Array(CH).fill(0);
  for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) {
    const [r, g, b, a] = px(i, j);
    const isBg = a < 20 || (!transparentBorder && Math.abs(r - bg[0]) + Math.abs(g - bg[1]) + Math.abs(b - bg[2]) < 36);
    if (isBg) { bgCount++; continue; }
    rows[j]++;
    if (r > 95 && g > 40 && b > 20 && r > g && r > b && r - Math.min(g, b) > 15 && Math.abs(r - g) > 15) skin++;
  }
  const total = CW * CH; const bgFrac = bgCount / total; const skinFrac = skin / total;
  const tall = rows.filter((v) => v > 2).length / CH;
  const studio = bgFrac > 0.22 && bgFrac < 0.9; // du fond autour : ce n'est pas un gros plan
  const person = skinFrac > 0.004; // un peu de peau visible : visage ou mains
  return { person, studio, tall };
}
export function photoScore(img: HTMLImageElement, index = 0): number {
  const { person, studio, tall } = photoStats(img);
  const portrait = img.naturalHeight >= img.naturalWidth * 1.1 ? 1 : 0;
  return (person ? 600 : 0) + (studio ? 400 : 0) + tall * 300 + portrait * 100 + (person && studio && tall > 0.85 ? 200 : 0) - index * 3;
}

function rng(seed: number) { let s = seed || 1; return () => { s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909); return ((s >>> 0) % 10000) / 10000; }; }

function backdrop(ctx: CanvasRenderingContext2D, kind: Backdrop, seed: number) {
  ctx.fillStyle = kind === 'beton' ? '#B9B6B0' : '#E4E2DD';
  ctx.fillRect(0, 0, W, H);
  // Texture légère, toujours la même pour une même épingle
  const r = rng(seed);
  const n = document.createElement('canvas'); n.width = 250; n.height = 375;
  const nx = n.getContext('2d')!; const id = nx.createImageData(250, 375);
  for (let i = 0; i < id.data.length; i += 4) { const v = 128 + (r() - 0.5) * (kind === 'beton' ? 70 : 40); id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
  nx.putImageData(id, 0, 0);
  ctx.save(); ctx.globalAlpha = kind === 'beton' ? 0.16 : 0.09; ctx.globalCompositeOperation = 'overlay'; ctx.imageSmoothingEnabled = true; ctx.drawImage(n, 0, 0, W, H); ctx.restore();
  // Quelques taches douces façon béton
  if (kind === 'beton') for (let i = 0; i < 7; i++) {
    const gx = r() * W, gy = r() * H; const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, 200 + r() * 260);
    g.addColorStop(0, 'rgba(255,255,255,0.10)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
}

/** Dessine l'image en « remplissage » sans jamais la déformer, avec zoom et décalage */
type Pic = HTMLImageElement | HTMLCanvasElement;
const iw = (i: Pic) => (i instanceof HTMLImageElement ? i.naturalWidth : i.width);
const ih = (i: Pic) => (i instanceof HTMLImageElement ? i.naturalHeight : i.height);
function cover(ctx: CanvasRenderingContext2D, img: Pic, x: number, y: number, w: number, h: number, zoom = 1, ox = 0, oy = 0) {
  const s = Math.max(w / iw(img), h / ih(img)) * Math.max(1, zoom);
  const dw = iw(img) * s, dh = ih(img) * s;
  const dx = x + (w - dw) / 2 + ((dw - w) / 2) * ox, dy = y + (h - dh) / 2 + ((dh - h) / 2) * oy;
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.drawImage(img, dx, dy, dw, dh); ctx.restore();
}
/** Dessine l'image entière dans la zone (packshot), centrée, sans déformation */
function contain(ctx: CanvasRenderingContext2D, img: Pic, x: number, y: number, w: number, h: number, pad = 0) {
  const s = Math.min((w - 2 * pad) / iw(img), (h - 2 * pad) / ih(img));
  const dw = iw(img) * s, dh = ih(img) * s;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function rrect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

/** Découpe un texte en lignes qui tiennent dans la largeur ; réduit la taille si besoin. Jamais de texte coupé. */
function fit(ctx: CanvasRenderingContext2D, text: string, font: (px: number) => string, maxW: number, maxLines: number, size: number, min: number): { lines: string[]; size: number } {
  for (let s = size; s >= min; s -= 2) {
    ctx.font = font(s);
    const words = text.split(/\s+/); const lines: string[] = []; let cur = '';
    let ok = true;
    for (const w of words) {
      const t = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(t).width <= maxW) cur = t;
      else { if (!cur || ctx.measureText(w).width > maxW) { ok = false; break; } lines.push(cur); cur = w; }
    }
    if (ok && cur) lines.push(cur);
    if (ok && lines.length <= maxLines) return { lines, size: s };
  }
  // Dernier recours : taille minimale, mots trop longs réduits jusqu'à tenir
  ctx.font = font(min);
  return { lines: [text], size: Math.max(10, Math.floor(min * Math.min(1, maxW / ctx.measureText(text).width))) };
}
function drawLines(ctx: CanvasRenderingContext2D, lines: string[], x: number, y: number, lh: number, align: CanvasTextAlign = 'left') {
  ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lh));
  ctx.textAlign = 'left';
}

function logo(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string) {
  ctx.fillStyle = color; ctx.font = `${size}px 'Anton', Impact, sans-serif`; ctx.textBaseline = 'alphabetic';
  ctx.fillText('PROMOFIND', x, y);
  const w = ctx.measureText('PROMOFIND').width; const r = size * 0.36; const cx = x + w + r + size * 0.18, cy = y - size * 0.36;
  ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = r * 0.22; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(cx - r * 0.42, cy + r * 0.02); ctx.lineTo(cx - r * 0.12, cy + r * 0.32); ctx.lineTo(cx + r * 0.45, cy - r * 0.3); ctx.stroke();
  return w + 2 * r + size * 0.18;
}

function header(ctx: CanvasRenderingContext2D, p: PinProduct, color: string, sub: string) {
  logo(ctx, 60, 96, 40, color);
  ctx.fillStyle = sub; ctx.font = `italic 400 21px ${SERIF}`; ctx.fillText('La mode ne s’arrête pas aux marques que tu connais', 60, 132);
  // Étiquette de catégorie, alignée à droite
  const cat = categoryLabel(p); ctx.save(); ctx.font = `600 15px ${SANS}`; ctx.letterSpacing = '2px';
  const cw = ctx.measureText(cat).width + 32; const cx = W - 60 - cw;
  ctx.strokeStyle = color; ctx.lineWidth = 1.2; rrect(ctx, cx, 68, cw, 34, 17); ctx.stroke();
  ctx.fillStyle = color; ctx.fillText(cat, cx + 16, 90); ctx.restore();
}

function footer(ctx: CanvasRenderingContext2D, p: PinProduct, color: string, sub: string, y = H - 56) {
  ctx.strokeStyle = sub; ctx.globalAlpha = 0.5; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(60, y - 40); ctx.lineTo(W - 60, y - 40); ctx.stroke(); ctx.globalAlpha = 1;
  ctx.fillStyle = color; ctx.font = `600 22px ${SANS}`; ctx.fillText('Découvrez sur promofind.fr', 60, y);
  const left = ctx.measureText('Découvrez sur promofind.fr').width;
  ctx.fillStyle = sub; ctx.font = `400 17px ${SANS}`; ctx.textAlign = 'right';
  const tags = keywordsFor(p).map((k) => `#${k.replace(/\s+/g, '')}`);
  while (tags.length && ctx.measureText(tags.join('  ')).width > W - 120 - left - 30) tags.pop();
  if (tags.length) ctx.fillText(tags.join('  '), W - 60, y);
  ctx.textAlign = 'left';
}

/** Annotation fine : petit texte (2 lignes max) dans la marge, trait et flèche vers la photo */
function annotate(ctx: CanvasRenderingContext2D, zone: [number, number], y: number, to: [number, number], label: string, color: string) {
  const [zx, zw] = zone;
  const t = fit(ctx, label, (s) => `italic 400 ${s}px ${SERIF}`, zw, 2, 20, 14);
  ctx.fillStyle = color; drawLines(ctx, t.lines, zx, y, t.size * 1.15);
  const ly = y + (t.lines.length - 1) * t.size * 1.15 + 10;
  const from: [number, number] = [to[0] < zx ? zx : zx + Math.min(zw, 60), ly];
  ctx.strokeStyle = color; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.moveTo(...from); ctx.lineTo(...to); ctx.stroke();
  const a = Math.atan2(to[1] - from[1], to[0] - from[0]);
  ctx.beginPath(); ctx.moveTo(to[0], to[1]); ctx.lineTo(to[0] - 11 * Math.cos(a - 0.45), to[1] - 11 * Math.sin(a - 0.45)); ctx.moveTo(to[0], to[1]); ctx.lineTo(to[0] - 11 * Math.cos(a + 0.45), to[1] - 11 * Math.sin(a + 0.45)); ctx.stroke();
}

/** Carte produit blanche : vraie photo, marque, nom exact, prix vérifié, 1-2 infos, bouton */
function card(ctx: CanvasRenderingContext2D, p: PinProduct, img: HTMLImageElement, facts: string[], x: number, y: number, w: number, h: number) {
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.22)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 14;
  ctx.fillStyle = '#FFFFFF'; rrect(ctx, x, y, w, h, 22); ctx.fill(); ctx.restore();
  const pad = 26; const ph = h - 2 * pad; const pw = Math.min(ph * 0.82, w * 0.4);
  ctx.save(); rrect(ctx, x + pad, y + pad, pw, ph, 14); ctx.clip(); ctx.fillStyle = '#F2F1EE'; ctx.fillRect(x + pad, y + pad, pw, ph);
  if (isPackshot(img)) contain(ctx, img, x + pad, y + pad, pw, ph, 10); else cover(ctx, img, x + pad, y + pad, pw, ph);
  ctx.restore();
  const tx = x + pad + pw + 24; const tw = x + w - pad - tx; let ty = y + pad + 18;
  ctx.fillStyle = MUTED; ctx.font = `700 14px ${SANS}`; ctx.save(); ctx.letterSpacing = '2.5px'; ctx.fillText(p.brand_name.toUpperCase().slice(0, 40), tx, ty); ctx.restore();
  ty += 12;
  const name = fit(ctx, p.name, (s) => `500 ${s}px ${SERIF}`, tw, h < 280 ? 2 : 3, h < 280 ? 30 : 32, 18);
  ctx.fillStyle = INK; drawLines(ctx, name.lines, tx, ty + name.size, name.size * 1.12); ty += name.size + (name.lines.length - 1) * name.size * 1.12 + 14;
  const price = priceText(p);
  const btnTop = y + h - pad - 44;
  if (price && ty + 30 <= btnTop - 8) {
    ctx.fillStyle = INK; ctx.font = `700 30px ${SANS}`; ctx.fillText(price, tx, ty + 30); ty += 30;
    const on = verifiedOn(p);
    if (on && ty + 22 <= btnTop - 8) { ty += 22; ctx.fillStyle = '#2F7D4F'; ctx.font = `500 14px ${SANS}`; ctx.fillText(`✓ Prix vérifié le ${on}`, tx, ty); }
    ty += 10;
  }
  ctx.fillStyle = MUTED;
  const btnY = y + h - pad - 44;
  for (const f of facts.slice(0, 2)) {
    const r = fit(ctx, f, (s) => `400 ${s}px ${SANS}`, tw, 2, 15, 12);
    if (ty + 20 + r.lines.length * r.size * 1.3 > btnY - 6) break;
    ty += 22; drawLines(ctx, r.lines, tx, ty, r.size * 1.3); ty += (r.lines.length - 1) * r.size * 1.3;
  }
  // Bouton graphique
  ctx.fillStyle = INK; rrect(ctx, tx, btnY, Math.min(tw, 250), 44, 22); ctx.fill();
  ctx.fillStyle = '#FFFFFF'; ctx.font = `600 16px ${SANS}`; ctx.textAlign = 'center'; ctx.fillText('Découvrir la pièce  →', tx + Math.min(tw, 250) / 2, btnY + 28); ctx.textAlign = 'left';
}

export function renderPin(canvas: HTMLCanvasElement, p: PinProduct, hero: HTMLImageElement, product: HTMLImageElement, o: PinOptions, details: HTMLImageElement[] = []) {
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);
  ctx.textBaseline = 'alphabetic';
  const packshot = isPackshot(hero);
  const layout: Layout = packshot && o.layout !== 'fiche' && o.layout !== 'magazine' && o.layout !== 'photo' && o.layout !== 'journal' && o.layout !== 'aesthetic' && o.layout !== 'outfit' ? 'fiche' : o.layout;
  const dark = o.backdrop === 'beton';
  if (layout === 'aesthetic') { aestheticPin(ctx, p, hero, o, packshot); return; }
  if (layout === 'outfit') { outfitPin(ctx, p, product, o); return; }
  if (layout === 'journal') { journalPin(ctx, p, hero, o, packshot); return; }
  if (layout === 'photo') { photoPin(ctx, p, hero, o, packshot); return; }
  if (layout === 'magazine') { magazine(ctx, p, hero, product, o, details, packshot); return; }

  if (layout === 'couverture') {
    // Photo pleine largeur, accroche posée sur l'image, carte en bas
    backdrop(ctx, o.backdrop, o.seed);
    cover(ctx, hero, 0, 0, W, 1030, o.zoom, o.offsetX, o.offsetY);
    const g = ctx.createLinearGradient(0, 0, 0, 260); g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, 260);
    const g2 = ctx.createLinearGradient(0, 640, 0, 1030); g2.addColorStop(0, 'rgba(0,0,0,0)'); g2.addColorStop(1, 'rgba(0,0,0,0.62)'); ctx.fillStyle = g2; ctx.fillRect(0, 640, W, 390);
    header(ctx, p, OFF, 'rgba(244,241,234,0.85)');
    const hk = fit(ctx, o.hook, (s) => `italic 400 ${s}px ${SERIF}`, W - 160, 3, 72, 40);
    ctx.fillStyle = OFF; drawLines(ctx, hk.lines, 60, 990 - (hk.lines.length - 1) * hk.size * 1.05, hk.size * 1.05);
    card(ctx, p, product, o.facts, 60, 1080, W - 120, 290);
    footer(ctx, p, dark ? INK : INK, MUTED);
    return;
  }

  backdrop(ctx, o.backdrop, o.seed);
  const txt = dark ? INK : INK; const sub = dark ? '#3C3A37' : MUTED;
  header(ctx, p, txt, sub);

  if (layout === 'editorial') {
    // Photo verticale à gauche, accroche en grand à droite, carte qui chevauche en bas
    const px = 60, py = 175, pw = 590, ph = 900;
    cover(ctx, hero, px, py, pw, ph, o.zoom, o.offsetX, o.offsetY);
    ctx.strokeStyle = txt; ctx.lineWidth = 1; ctx.strokeRect(px + 14, py + 14, pw - 28, ph - 28);
    const hk = fit(ctx, o.hook, (s) => `italic 400 ${s}px ${SERIF}`, W - (px + pw + 30) - 60, 7, 58, 30);
    ctx.fillStyle = txt; drawLines(ctx, hk.lines, px + pw + 30, py + 60, hk.size * 1.1);
    const hookBottom = py + 60 + (hk.lines.length - 1) * hk.size * 1.1;
    ctx.fillStyle = sub; ctx.font = `600 13px ${SANS}`; ctx.save(); ctx.letterSpacing = '3px'; ctx.fillText('TROUVAILLE', px + pw + 30, Math.min(hookBottom + 50, 900)); ctx.fillText('CONFIDENTIELLE', px + pw + 30, Math.min(hookBottom + 72, 922)); ctx.restore();
    const unis = (p.brand_universes ?? []).filter((u) => u !== 'Basiques');
    if (unis[0]) annotate(ctx, [px + pw + 30, W - 60 - (px + pw + 30)], 930, [px + pw - 30, 880], `univers ${unis[0].toLowerCase()}`, sub);
    card(ctx, p, product, o.facts, 120, 1050, W - 180, 300);
    footer(ctx, p, txt, sub);
    return;
  }

  // « Fiche » : photo encadrée dans un passe-partout blanc, accroche au-dessus, annotations, carte
  const hk = fit(ctx, o.hook, (s) => `italic 400 ${s}px ${SERIF}`, W - 120, 2, 60, 34);
  ctx.fillStyle = txt; drawLines(ctx, hk.lines, 60, 220, hk.size * 1.08);
  const top = 220 + (hk.lines.length - 1) * hk.size * 1.08 + 40;
  const fx = 150, fw = W - 300, fh = 1040 - top;
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.12)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 10; ctx.fillStyle = '#FFFFFF'; ctx.fillRect(fx, top, fw, fh); ctx.restore();
  if (packshot) contain(ctx, hero, fx, top, fw, fh, 40); else cover(ctx, hero, fx + 24, top + 24, fw - 48, fh - 48, o.zoom, o.offsetX, o.offsetY);
  const unis = (p.brand_universes ?? []).filter((u) => u !== 'Basiques');
  if (unis[0]) annotate(ctx, [40, fx - 55], top + fh * 0.28, [fx + 30, top + fh * 0.36], unis[0].toLowerCase(), sub);
  if (p.brand_origin) annotate(ctx, [fx + fw + 15, W - 40 - (fx + fw + 15)], top + fh * 0.6, [fx + fw - 30, top + fh * 0.52], p.brand_origin.toLowerCase(), sub);
  card(ctx, p, product, o.facts, 60, 1075, W - 120, 290);
  footer(ctx, p, txt, sub);
}



/** Mise en page « magazine » : la photo portée au centre, bien visible, les textes en dessous, l'article en bas */
function magazine(ctx: CanvasRenderingContext2D, p: PinProduct, hero: HTMLImageElement, product: HTMLImageElement, o: PinOptions, _details: HTMLImageElement[], packshot: boolean) {
  backdrop(ctx, o.backdrop, o.seed);
  const ink = INK; const soft = o.backdrop === 'beton' ? '#34322F' : MUTED;
  // En-tête discret : petit logo et catégorie
  logo(ctx, 50, 62, 24, ink);
  const cat = categoryLabel(p); ctx.save(); ctx.font = `600 13px ${SANS}`; ctx.letterSpacing = '3px'; ctx.fillStyle = soft; ctx.textAlign = 'right'; ctx.fillText(cat, W - 50, 58); ctx.restore();
  ctx.strokeStyle = ink; ctx.globalAlpha = 0.35; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(50, 84); ctx.lineTo(W - 50, 84); ctx.stroke(); ctx.globalAlpha = 1;

  // Photo au centre, sans rien posé dessus
  const px = 50, py = 104, pw = W - 100, ph = 820;
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.18)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 10; ctx.fillStyle = '#FFFFFF'; ctx.fillRect(px, py, pw, ph); ctx.restore();
  // Photo portée (même sur fond blanc) : elle remplit le cadre ; vêtement seul : posé entier
  if (packshot && !photoStats(hero).person) contain(ctx, hero, px, py, pw, ph, 40); else cover(ctx, hero, px, py, pw, ph, o.zoom, o.offsetX, o.offsetY);

  // Textes sous la photo : marque en grand, trait rouge, accroche
  let y = py + ph + 34;
  ctx.fillStyle = soft; ctx.save(); ctx.font = `600 13px ${SANS}`; ctx.letterSpacing = '4px'; ctx.fillText('TROUVAILLE CONFIDENTIELLE', 50, y); ctx.restore();
  const bt = fit(ctx, p.brand_name.toUpperCase(), (s) => `${s}px 'Anton', Impact, sans-serif`, W - 100, 1, 104, 54);
  y += 14 + bt.size * 0.92; ctx.fillStyle = ink; ctx.font = `${bt.size}px 'Anton', Impact, sans-serif`; ctx.fillText(bt.lines[0], 46, y);
  y += 22; ctx.fillStyle = RED; ctx.fillRect(50, y, 120, 4);
  const hk = fit(ctx, o.hook, (s) => `italic 400 ${s}px ${SERIF}`, W - 100, 2, 40, 26);
  y += 18 + hk.size; ctx.fillStyle = ink; ctx.font = `italic 400 ${hk.size}px ${SERIF}`; drawLines(ctx, hk.lines, 50, y, hk.size * 1.1);
  y += (hk.lines.length - 1) * hk.size * 1.1;

  // L'article en bas
  const cardY = Math.max(y + 26, H - 72 - 250);
  card(ctx, p, product, o.facts, 50, cardY, W - 100, Math.min(250, H - 72 - cardY));
  // Pied de page discret
  ctx.fillStyle = soft; ctx.font = `500 15px ${SANS}`; ctx.fillText('La mode ne s’arrête pas aux marques que tu connais', 50, H - 30);
  ctx.save(); ctx.font = `600 15px ${SANS}`; ctx.letterSpacing = '2px'; ctx.textAlign = 'right'; ctx.fillStyle = ink; ctx.fillText('PROMOFIND.FR', W - 50, H - 30); ctx.restore();
}

/** Mise en page « photo » : la photo de la marque en plein cadre, façon post Instagram,
 * quelques mots en typo PromoFind et le petit logo en bas à droite pour qu'on reconnaisse la page. */
function photoPin(ctx: CanvasRenderingContext2D, p: PinProduct, hero: HTMLImageElement, o: PinOptions, packshot: boolean) {
  const cutout = packshot && !photoStats(hero).person;
  let light: boolean; // texte clair sur photo sombre
  if (cutout) {
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H);
    contain(ctx, hero, 90, 200, W - 180, H - 440, 30);
    light = false;
  } else {
    // Couleur du fond de la photo (haut de l'image) pour prolonger le décor au-dessus, sans couture visible
    const sc = document.createElement('canvas'); sc.width = 32; sc.height = 4; const sx = sc.getContext('2d')!;
    sx.fillStyle = '#FFFFFF'; sx.fillRect(0, 0, 32, 4);
    sx.drawImage(hero, 0, 0, hero.naturalWidth, Math.max(1, hero.naturalHeight * 0.03), 0, 0, 32, 4);
    const sd = sx.getImageData(0, 0, 32, 4).data; let r = 0, g0 = 0, b0 = 0; for (let i = 0; i < sd.length; i += 4) { r += sd[i]; g0 += sd[i + 1]; b0 += sd[i + 2]; } const n = sd.length / 4;
    const bgc = `rgb(${Math.round(r / n)},${Math.round(g0 / n)},${Math.round(b0 / n)})`;
    ctx.fillStyle = bgc; ctx.fillRect(0, 0, W, H);
    const top = 150, bottom = H - 210;
    cover(ctx, hero, 0, top, W, bottom - top, o.zoom, o.offsetX, o.offsetY);
    const clear = bgc.replace('rgb', 'rgba').replace(')', ',0)');
    const fade = ctx.createLinearGradient(0, top, 0, top + 45); fade.addColorStop(0, bgc); fade.addColorStop(1, clear); ctx.fillStyle = fade; ctx.fillRect(0, top, W, 45);
    const fade2 = ctx.createLinearGradient(0, bottom - 70, 0, bottom); fade2.addColorStop(0, clear); fade2.addColorStop(1, bgc); ctx.fillStyle = fade2; ctx.fillRect(0, bottom - 70, W, 70);
    const lum = (Math.round(r / n) * 0.2126 + Math.round(g0 / n) * 0.7152 + Math.round(b0 / n) * 0.0722);
    light = lum < 140;
  }
  const ink = light ? '#FFFFFF' : INK; const soft = light ? 'rgba(255,255,255,0.78)' : 'rgba(20,20,20,0.66)';
  if (light) { ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 14; }

  // En haut : la marque en typo PromoFind
  ctx.save(); ctx.fillStyle = soft; ctx.font = `600 14px ${SANS}`; ctx.letterSpacing = '5px'; ctx.fillText('TROUVAILLE CONFIDENTIELLE', 60, 58); ctx.restore();
  const bt = fit(ctx, p.brand_name.toUpperCase(), (s2) => `${s2}px 'Anton', Impact, sans-serif`, W - 120, 1, 76, 44);
  ctx.fillStyle = ink; ctx.font = `${bt.size}px 'Anton', Impact, sans-serif`; ctx.fillText(bt.lines[0], 57, 70 + bt.size * 0.9);

  signature(ctx, p, ink, soft, o.credit);
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0;
}

/** Bas de l'épingle commun aux mises en page Photo et Journal :
 * nom de la pièce et prix vérifié à gauche, petit logo PromoFind et source de la photo à droite. */
function signature(ctx: CanvasRenderingContext2D, p: PinProduct, ink: string, soft: string, credit?: string) {
  const price = priceText(p); const v = price ? verifiedOn(p) : null;
  const nm = fit(ctx, p.name, (s2) => `italic 400 ${s2}px ${SERIF}`, W - 440, 2, 32, 22);
  let yb = H - 62;
  ctx.fillStyle = soft; ctx.save(); ctx.font = `500 14px ${SANS}`; ctx.letterSpacing = '1px'; ctx.fillText(v ? `Prix vérifié le ${v}` : categoryLabel(p), 60, yb); ctx.restore();
  if (price) { yb -= 34; ctx.fillStyle = ink; ctx.font = `40px 'Anton', Impact, sans-serif`; ctx.fillText(price, 60, yb); yb -= 50; } else yb -= 36;
  ctx.fillStyle = ink; ctx.font = `italic 400 ${nm.size}px ${SERIF}`; drawLines(ctx, nm.lines, 60, yb - (nm.lines.length - 1) * nm.size * 1.12, nm.size * 1.12);
  ctx.save(); ctx.font = `30px 'Anton', Impact, sans-serif`; const lw = ctx.measureText('PROMOFIND').width + 30 * 0.36 * 2 + 30 * 0.18; ctx.restore();
  logo(ctx, W - 60 - lw, H - 92, 30, ink);
  ctx.save(); ctx.fillStyle = soft; ctx.font = `600 13px ${SANS}`; ctx.letterSpacing = '4px'; ctx.textAlign = 'right'; ctx.fillText('PROMOFIND.FR', W - 60, H - 62); ctx.restore();
  if (credit) { ctx.save(); ctx.fillStyle = soft; ctx.font = `500 13px ${SANS}`; ctx.letterSpacing = '1px'; ctx.textAlign = 'right'; ctx.fillText(credit, W - 60, H - 34); ctx.restore(); }
}

/** Couleur moyenne des bords d'une image (le fond studio) */
function edgeColor(img: HTMLImageElement): [number, number, number] {
  const c = document.createElement('canvas'); c.width = 40; c.height = 50; const x = c.getContext('2d')!;
  x.fillStyle = '#fff'; x.fillRect(0, 0, 40, 50); x.drawImage(img, 0, 0, 40, 50);
  const d = x.getImageData(0, 0, 40, 50).data; const v: number[][] = [];
  for (let i = 0; i < 40; i++) for (const j of [0, 1]) { const k = (j * 40 + i) * 4; v.push([d[k], d[k + 1], d[k + 2]]); }
  for (let j = 0; j < 50; j++) for (const i of [0, 39]) { const k = (j * 40 + i) * 4; v.push([d[k], d[k + 1], d[k + 2]]); }
  const med = (t: number) => { const a = v.map((q) => q[t]).sort((m, n) => m - n); return a[a.length >> 1]; };
  return [med(0), med(1), med(2)];
}

/** Détoure le mannequin d'une photo studio (fond uni) : remplissage depuis les bords sur la couleur du fond.
 * Rien n'est inventé : on garde les pixels de la photo officielle, on rend seulement le fond transparent.
 * Renvoie null si le fond n'est pas assez uni pour un détourage propre. */
const cutCache = new WeakMap<HTMLImageElement, HTMLCanvasElement | null>();
export function cutout(img: HTMLImageElement): HTMLCanvasElement | null {
  if (cutCache.has(img)) return cutCache.get(img)!;
  const mw = 640, mh = Math.round((mw * img.naturalHeight) / img.naturalWidth);
  const c = document.createElement('canvas'); c.width = mw; c.height = mh; const x = c.getContext('2d', { willReadFrequently: true })!;
  x.fillStyle = '#fff'; x.fillRect(0, 0, mw, mh); x.drawImage(img, 0, 0, mw, mh);
  const d = x.getImageData(0, 0, mw, mh).data; const [br, bg, bb] = edgeColor(img);
  const dist = (k: number) => Math.abs(d[k] - br) + Math.abs(d[k + 1] - bg) + Math.abs(d[k + 2] - bb);
  // Le fond doit être uni sur les bords
  let near = 0, tot = 0;
  for (let i = 0; i < mw; i++) { tot += 2; if (dist(i * 4) < 45) near++; if (dist(((mh - 1) * mw + i) * 4) < 45) near++; }
  for (let j = 0; j < mh; j++) { tot += 2; if (dist(j * mw * 4) < 45) near++; if (dist((j * mw + mw - 1) * 4) < 45) near++; }
  if (near / tot < 0.6) { cutCache.set(img, null); return null; }
  const bgm = new Uint8Array(mw * mh); const stack: number[] = [];
  // Fond : couleur du studio, ou ombre portée au sol (même teinte, un peu plus sombre, peu saturée)
  const bL = 0.2126 * br + 0.7152 * bg + 0.0722 * bb;
  const isBg = (k: number) => {
    if (dist(k) <= 42) return true;
    const L = 0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2];
    if (L < bL * 0.62 || L > bL + 10) return false;
    const f = L / Math.max(1, bL); // même teinte que le fond, assombrie
    return Math.abs(d[k] - br * f) + Math.abs(d[k + 1] - bg * f) + Math.abs(d[k + 2] - bb * f) < 22;
  };
  const push = (i: number, j: number) => { if (i < 0 || j < 0 || i >= mw || j >= mh) return; const q = j * mw + i; if (bgm[q]) return; const k = q * 4; if (!isBg(k)) return; bgm[q] = 1; stack.push(q); };
  for (let i = 0; i < mw; i++) { push(i, 0); push(i, mh - 1); }
  for (let j = 0; j < mh; j++) { push(0, j); push(mw - 1, j); }
  while (stack.length) { const q = stack.pop()!; const i = q % mw, j = (q / mw) | 0; push(i + 1, j); push(i - 1, j); push(i, j + 1); push(i, j - 1); }
  // On ne garde que la plus grande forme (le mannequin) : les petits bouts isolés repassent en fond
  const lab = new Int32Array(mw * mh); let best = 0, bestN = 0, id = 0;
  for (let q0 = 0; q0 < bgm.length; q0++) {
    if (bgm[q0] || lab[q0]) continue; id++; let n = 0; const st = [q0]; lab[q0] = id;
    while (st.length) { const q = st.pop()!; n++; const i = q % mw, j = (q / mw) | 0;
      for (const [a, b2] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + a, jj = j + b2; if (ii < 0 || jj < 0 || ii >= mw || jj >= mh) continue; const t = jj * mw + ii; if (!bgm[t] && !lab[t]) { lab[t] = id; st.push(t); } } }
    if (n > bestN) { bestN = n; best = id; }
  }
  for (let q = 0; q < bgm.length; q++) if (!bgm[q] && lab[q] !== best) bgm[q] = 1;
  let fg = 0; for (let q = 0; q < bgm.length; q++) if (!bgm[q]) fg++;
  if (fg / bgm.length < 0.06 || fg / bgm.length > 0.85) { cutCache.set(img, null); return null; }
  // Masque adouci, puis appliqué à la photo en pleine résolution
  const m = document.createElement('canvas'); m.width = mw; m.height = mh; const mx = m.getContext('2d')!; const md = mx.createImageData(mw, mh);
  // On rogne un pixel autour du mannequin pour enlever le liseré clair du fond studio
  for (let q = 0; q < bgm.length; q++) {
    const i = q % mw, j = (q / mw) | 0;
    const edge = !bgm[q] && ((i > 0 && bgm[q - 1]) || (i < mw - 1 && bgm[q + 1]) || (j > 0 && bgm[q - mw]) || (j < mh - 1 && bgm[q + mw]));
    md.data[q * 4 + 3] = bgm[q] || edge ? 0 : 255;
  }
  mx.putImageData(md, 0, 0);
  const fw = Math.min(img.naturalWidth, 1600), fh = Math.round((fw * img.naturalHeight) / img.naturalWidth);
  const out = document.createElement('canvas'); out.width = fw; out.height = fh; const ox = out.getContext('2d')!;
  ox.drawImage(img, 0, 0, fw, fh);
  ox.globalCompositeOperation = 'destination-in'; ox.filter = `blur(${Math.max(1, fw / mw * 0.45)}px)`; ox.drawImage(m, 0, 0, fw, fh); ox.filter = 'none'; ox.globalCompositeOperation = 'source-over';
  cutCache.set(img, out); return out;
}

/** Boîte englobante du mannequin détouré (en pixels du canvas détouré) */
function subjectBox(cut: HTMLCanvasElement, upper = true) {
  const w = 120, h = Math.round((w * cut.height) / cut.width);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d')!; x.drawImage(cut, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data; let x0 = w, x1 = 0, y0 = h, y1 = 0;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (d[(j * w + i) * 4 + 3] > 128) { if (j < y0) y0 = j; if (j > y1) y1 = j; }
  // largeur prise sur le haut du corps (les ombres au sol élargissent le bas)
  const yl = upper ? y0 + (y1 - y0) * 0.65 : y1;
  for (let j = y0; j <= yl; j++) for (let i = 0; i < w; i++) if (d[(j * w + i) * 4 + 3] > 128) { if (i < x0) x0 = i; if (i > x1) x1 = i; }
  const k = cut.width / w; return { x0: x0 * k, x1: (x1 + 1) * k, y0: y0 * k, y1: (y1 + 1) * k };
}

/** Grain photo léger, comme une couverture imprimée */
let grainTile: HTMLCanvasElement | null = null;
function grain(ctx: CanvasRenderingContext2D, alpha = 0.07) {
  if (!grainTile) {
    grainTile = document.createElement('canvas'); grainTile.width = grainTile.height = 220;
    const g = grainTile.getContext('2d')!; const d = g.createImageData(220, 220); const rnd = rng(7);
    for (let i = 0; i < d.data.length; i += 4) { const v = Math.floor(rnd() * 255); d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0);
  }
  ctx.save(); ctx.globalAlpha = alpha; ctx.globalCompositeOperation = 'overlay'; ctx.fillStyle = ctx.createPattern(grainTile, 'repeat')!; ctx.fillRect(0, 0, W, H); ctx.restore();
}

/** Petite étiquette blanche en bas à droite : logo PromoFind, adresse et source de la photo */
function badge(ctx: CanvasRenderingContext2D, credit?: string) {
  ctx.save(); ctx.font = `26px 'Anton', Impact, sans-serif`; const lw = ctx.measureText('PROMOFIND').width + 26 * 0.9; ctx.restore();
  ctx.save(); ctx.font = `500 12px ${SANS}`; const crw = credit ? ctx.measureText(credit).width : 0; ctx.restore();
  const bw = Math.max(lw, crw, 140) + 32, bh = credit ? 96 : 76, bx = W - 34 - bw, by = H - 34 - bh;
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.18)'; ctx.shadowBlur = 18; ctx.fillStyle = '#FFFFFF'; ctx.fillRect(bx, by, bw, bh); ctx.restore();
  logo(ctx, bx + 16, by + 38, 26, INK);
  ctx.save(); ctx.fillStyle = MUTED; ctx.font = `600 11px ${SANS}`; ctx.letterSpacing = '4px'; ctx.fillText('PROMOFIND.FR', bx + 16, by + 60);
  if (credit) { ctx.letterSpacing = '0px'; ctx.font = `500 12px ${SANS}`; ctx.fillText(credit, bx + 16, by + 82); }
  ctx.restore();
}

/** Détourage recadré au plus près de la pièce (sans les marges vides de la photo) */
const trimCache = new WeakMap<HTMLImageElement, HTMLCanvasElement | null>();
function hasAlpha(img: HTMLImageElement) {
  const t = document.createElement('canvas'); t.width = 32; t.height = 32; const x = t.getContext('2d')!; x.drawImage(img, 0, 0, 32, 32);
  const d = x.getImageData(0, 0, 32, 32).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 200) return true; return false;
}
function trimmed(img: HTMLImageElement): HTMLCanvasElement | null {
  if (trimCache.has(img)) return trimCache.get(img)!;
  let c: HTMLCanvasElement | null;
  if (hasAlpha(img)) { c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d')!.drawImage(img, 0, 0); } // déjà détourée (PNG transparent) : on garde tel quel, verre compris
  else c = cutout(img);
  if (!c) { trimCache.set(img, null); return null; }
  const q = subjectBox(c, false);
  const pad = 6, x = Math.max(0, q.x0 - pad), y = Math.max(0, q.y0 - pad), w = Math.min(c.width, q.x1 + pad) - x, h = Math.min(c.height, q.y1 + pad) - y;
  const t = document.createElement('canvas'); t.width = Math.max(1, Math.round(w)); t.height = Math.max(1, Math.round(h));
  t.getContext('2d')!.drawImage(c, x, y, w, h, 0, 0, t.width, t.height); trimCache.set(img, t); return t;
}

/** Mannequin détouré ? (fond studio uni, forme plus haute que large) */
function modelCut(hero: HTMLImageElement, packshot: boolean): HTMLCanvasElement | null {
  if (packshot && !photoStats(hero).person) return null;
  const cut = cutout(hero); if (!cut) return null;
  const q = subjectBox(cut); return (q.y1 - q.y0) / (q.x1 - q.x0) < 1.15 ? null : cut;
}

const COVER_PALETTES = [
  { a: '#4A63D6', b: '#1B2470', mast: '#ECE8FF', lines: '#FFFFFF', accent: '#FFFFFF' }, // bleu électrique
  { a: '#F7F3F4', b: '#DED8DC', mast: '#E0384A', lines: '#E0384A', accent: '#E0384A' }, // blanc nacré, titre rouge
  { a: '#D9C4A5', b: '#8C7356', mast: '#FFFFFF', lines: '#FFFFFF', accent: '#FFFFFF' }, // sable
  { a: '#3A3A3A', b: '#0C0C0C', mast: '#F3EEE6', lines: '#F3EEE6', accent: '#FF3B3B' }, // noir
  { a: '#C8D3C0', b: '#71866B', mast: '#FFFFFF', lines: '#FFFFFF', accent: '#FFFFFF' }, // sauge
  { a: '#E9B8C4', b: '#B0566D', mast: '#FFFFFF', lines: '#FFFFFF', accent: '#FFFFFF' }, // rose
];

/** Mise en page « journal » : couverture de magazine de mode.
 * Photo studio : le mannequin est posé sur un fond de couverture coloré (le vêtement et la personne ne sont pas modifiés).
 * Photo d'ambiance : la photo originale en plein cadre. Titre en très grand derrière la tête, texte vertical, titres de couverture. */
function journalPin(ctx: CanvasRenderingContext2D, p: PinProduct, hero: HTMLImageElement, o: PinOptions, packshot: boolean) {
  const cut = modelCut(hero, packshot);
  const lone = !cut && packshot && !photoStats(hero).person;
  const studio = !!cut || lone;
  const pal = COVER_PALETTES[o.seed % COVER_PALETTES.length];
  const nw = hero.naturalWidth, nh = hero.naturalHeight;
  let mast = pal.mast, lines = pal.lines, accent = pal.accent;

  // Fond
  if (studio) {
    const g = ctx.createRadialGradient(W * 0.5, H * 0.34, 60, W * 0.5, H * 0.5, H * 0.85); g.addColorStop(0, pal.a); g.addColorStop(1, pal.b);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // lumière au sol
    const fl = ctx.createRadialGradient(W / 2, H * 0.98, 20, W / 2, H * 0.98, W * 0.7); fl.addColorStop(0, 'rgba(255,255,255,0.22)'); fl.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = fl; ctx.fillRect(0, H * 0.6, W, H * 0.4);
  } else {
    // Photo originale en plein cadre
    const sc = Math.max(W / nw, H / nh) * Math.max(1, o.zoom);
    ctx.drawImage(hero, (W - nw * sc) / 2 + ((nw * sc - W) / 2) * o.offsetX, (H - nh * sc) / 2 + ((nh * sc - H) / 2) * o.offsetY, nw * sc, nh * sc);
    const lum = (y: number, h: number) => { const d = ctx.getImageData(0, y, W, h).data; let t = 0, n = 0; for (let i = 0; i < d.length; i += 40) { t += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; n++; } return t / n; };
    const dark = lum(0, 360) < 140; mast = dark ? '#FFFFFF' : '#E0384A';
    lines = lum(H * 0.5, H * 0.4) < 140 ? '#FFFFFF' : '#141414'; accent = lines === '#FFFFFF' ? '#FFFFFF' : '#E0384A';
    // léger voile en bas pour lire les titres
    const v = ctx.createLinearGradient(0, H * 0.55, 0, H); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, lines === '#FFFFFF' ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.25)'); ctx.fillStyle = v; ctx.fillRect(0, H * 0.55, W, H * 0.45);
  }

  // Titre de magazine : la marque, sérif très contrasté, étiré en hauteur
  const name = p.brand_name.toUpperCase();
  ctx.save(); ctx.font = `500 200px ${SERIF}`; ctx.letterSpacing = '-4px';
  let size = Math.min(300, (200 * (W - 60)) / ctx.measureText(name).width);
  ctx.font = `500 ${size}px ${SERIF}`; ctx.letterSpacing = `${-size * 0.025}px`;
  const tw = ctx.measureText(name).width; if (tw > W - 60) { size *= (W - 60) / tw; ctx.font = `500 ${size}px ${SERIF}`; }
  const stretch = 1.22, mastTop = 34, mastBase = mastTop + size * 0.74 * stretch;
  ctx.fillStyle = mast; ctx.textAlign = 'center'; ctx.translate(W / 2, mastBase); ctx.scale(1, stretch); ctx.fillText(name, 0, 0); ctx.restore();

  // Bloc date sous le titre, à droite
  ctx.save(); ctx.fillStyle = mast; ctx.textAlign = 'right'; ctx.font = `500 30px ${SERIF}`;
  const month = new Date().toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }).toUpperCase();
  ctx.fillText(month, W - 40, mastBase + 44); ctx.font = `italic 400 24px ${SERIF}`; ctx.fillText('la trouvaille confidentielle', W - 40, mastBase + 76); ctx.restore();

  // Texte vertical à gauche (l'univers de la marque), comme les grands titres verticaux des couvertures
  const uni = (p.brand_universes ?? []).filter((u) => u !== 'Basiques')[0] ?? (p.brand_origin ? `Made in ${p.brand_origin}` : 'Trouvaille');
  ctx.save(); ctx.fillStyle = mast; ctx.font = `italic 400 120px ${SERIF}`;
  const avail = H - (mastBase + 110) - 120; let vs = Math.min(150, (120 * avail) / ctx.measureText(uni).width);
  ctx.font = `italic 400 ${vs}px ${SERIF}`; ctx.translate(40 + vs * 0.8, mastBase + 110); ctx.rotate(Math.PI / 2); ctx.textAlign = 'left'; ctx.fillText(uni, 0, 0); ctx.restore();

  // Mannequin (studio) : devant le titre et le texte vertical
  if (cut) {
    const bx = subjectBox(cut); const k = nw / cut.width;
    const by0 = bx.y0 * k, by1 = bx.y1 * k, bx0 = bx.x0 * k, bx1 = bx.x1 * k;
    const full = (by1 - by0) / nh > 0.75;
    const headY = full ? mastTop + size * 0.45 : mastTop + size * 0.3;
    let sc = full ? (H - 30 - headY) / (by1 - by0) : (H * 1.05) / (by1 - by0);
    sc = Math.min(sc, (W * 0.86) / (bx1 - bx0), 1.7) * Math.max(1, o.zoom);
    const dx = W / 2 - ((bx0 + bx1) / 2) * sc + o.offsetX * 150, dy = headY - by0 * sc;
    // ombre douce au sol
    if (full) { const sh = ctx.createRadialGradient(W / 2 + o.offsetX * 150, dy + by1 * sc, 10, W / 2 + o.offsetX * 150, dy + by1 * sc, 260); sh.addColorStop(0, 'rgba(0,0,0,0.28)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); ctx.save(); ctx.scale(1, 1); ctx.fillStyle = sh; ctx.fillRect(0, dy + by1 * sc - 60, W, 120); ctx.restore(); }
    ctx.drawImage(cut, dx, dy, cut.width * k * sc, cut.height * k * sc);
  } else if (lone) {
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.25)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 20;
    const pc = trimmed(hero); if (pc) contain(ctx, pc, 180, mastBase + 120, W - 280, H - mastBase - 330, 0); else contain(ctx, hero, 180, mastBase + 120, W - 280, H - mastBase - 330, 0);
    ctx.restore();
  }

  // Titres de couverture à droite, alignés à droite
  ctx.save(); ctx.textAlign = 'right'; ctx.fillStyle = lines; ctx.shadowColor = lines === '#FFFFFF' ? 'rgba(0,0,0,0.3)' : 'rgba(255,255,255,0.3)'; ctx.shadowBlur = 10;
  let y = H * 0.56; const x = W - 44, colW = 330;
  const hk = fit(ctx, o.hook, (s2) => `600 ${s2}px ${SERIF}`, colW, 3, 46, 30);
  ctx.font = `600 ${hk.size}px ${SERIF}`; drawLines(ctx, hk.lines, x, y, hk.size * 1.12, 'right'); y += (hk.lines.length - 1) * hk.size * 1.12 + 56;
  const pn = fit(ctx, p.name, (s2) => `500 ${s2}px ${SERIF}`, colW, 3, 34, 24);
  ctx.font = `500 ${pn.size}px ${SERIF}`; drawLines(ctx, pn.lines, x, y, pn.size * 1.15, 'right'); y += (pn.lines.length - 1) * pn.size * 1.15 + 54;
  const price = priceText(p);
  ctx.textAlign = 'right';
  if (price) { ctx.fillStyle = accent; ctx.font = `600 52px ${SERIF}`; ctx.fillText(price, x, y); ctx.fillStyle = lines; ctx.font = `500 14px ${SANS}`; ctx.fillText(`prix vérifié le ${verifiedOn(p)}`, x, y + 28); }
  ctx.restore();

  grain(ctx, studio ? 0.08 : 0.05);
  badge(ctx, o.credit);
}

/** Mise en page « aesthetic » : la photo originale telle quelle, et juste un texte écrit comme une story Instagram */
function aestheticPin(ctx: CanvasRenderingContext2D, p: PinProduct, hero: HTMLImageElement, o: PinOptions, packshot: boolean) {
  const nw = hero.naturalWidth, nh = hero.naturalHeight;
  const lone = packshot && !photoStats(hero).person;
  if (lone) {
    ctx.fillStyle = '#EDEBE8'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.18)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 18;
    const pc = trimmed(hero); contain(ctx, pc ?? hero, 110, 200, W - 220, H - 520, 0); ctx.restore();
  } else {
    const sc = Math.max(W / nw, H / nh) * Math.max(1, o.zoom);
    ctx.drawImage(hero, (W - nw * sc) / 2 + ((nw * sc - W) / 2) * o.offsetX, (H - nh * sc) / 2 + ((nh * sc - H) / 2) * o.offsetY, nw * sc, nh * sc);
  }
  const text = (o.caption ?? '').trim() || 'trouvé sur promofind';
  const sub = [p.brand_name, priceText(p)].filter(Boolean).join(' · ');
  // Zone du texte : tiers bas, comme une story
  const y = H * 0.76;
  const d = ctx.getImageData(150, y - 60, W - 300, 120).data; let t = 0, n = 0; for (let i = 0; i < d.length; i += 40) { t += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; n++; }
  const lightBg = t / n > 150;
  const story = (txt: string, yy: number, sizePx: number, weight: number) => {
    ctx.save(); ctx.font = `${weight} ${sizePx}px ${SANS}`; ctx.textAlign = 'center';
    if (lightBg) { // style « texte surligné » d'Instagram : pastille blanche, texte noir
      const w = ctx.measureText(txt).width + sizePx * 0.9, h = sizePx * 1.5;
      ctx.fillStyle = '#FFFFFF'; rrect(ctx, W / 2 - w / 2, yy - sizePx * 1.08, w, h, sizePx * 0.35); ctx.fill();
      ctx.fillStyle = '#111111'; ctx.fillText(txt, W / 2, yy);
    } else { ctx.fillStyle = '#FFFFFF'; ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 10; ctx.fillText(txt, W / 2, yy); }
    ctx.restore();
  };
  story(text, y, 50, 600);
  story(sub, y + 78, 30, 500);
}

/** Petite pastille rouge PromoFind (la coche du logo) : marque les pièces disponibles sur promofind.fr */
function redCheck(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.18)'; ctx.shadowBlur = 6; ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  ctx.save(); ctx.strokeStyle = '#fff'; ctx.lineWidth = r * 0.24; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(cx - r * 0.42, cy + r * 0.02); ctx.lineTo(cx - r * 0.12, cy + r * 0.32); ctx.lineTo(cx + r * 0.45, cy - r * 0.3); ctx.stroke(); ctx.restore();
}

/** Texte posé comme un texte TikTok : TikTok Sans fin, en blanc, avec l'ombre légère de l'appli, sans encadré */
function tiktokText(ctx: CanvasRenderingContext2D, text: string, y: number) {
  const size = 50; ctx.save(); ctx.font = `500 ${size}px 'TikTok Sans', ${SANS}`; ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF'; ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 7; ctx.shadowOffsetY = 1.5;
  text.split('\n').forEach((ln, i) => ctx.fillText(ln, W / 2, y + i * size * 1.25));
  ctx.restore();
}

type Box = [number, number, number, number, number?]; // x, y, largeur, hauteur, rotation
/** Taille réelle par défaut (cm) : les pièces gardent des proportions cohérentes entre elles */
const REAL_CM: Record<OutfitSlot, number> = { bague: 5, objet: 9, objet2: 14, haut: 72, bas: 105, tete: 24, sac: 50, chaussettes: 42, chaussures: 30, bijou: 30, bracelet: 12, lunettes: 14, ecouteurs: 12, parfum: 12, portefeuille: 11 };
export function realCm(slot: OutfitSlot, name: string): number {
  const n = name.toLowerCase();
  if (slot === 'bas' && /short/.test(n)) return 55;
  if (slot === 'haut' && /doudoune|puffer|parka/.test(n)) return 76;
  if (slot === 'sac' && /pouch|pochette|trousse/.test(n)) return 26;
  if (slot === 'chaussures' && /sandale|mule|slide/.test(n)) return 28;
  return REAL_CM[slot];
}
/** Trois placements de planche, inspirés des planches Pinterest de référence */
const OUTFIT_TEMPLATES: Partial<Record<OutfitSlot, Box>>[] = [
  { // 1. colonne centrale : tête, haut, bas, chaussures ; accessoires sur les côtés
    tete: [370, 20, 260, 190], haut: [190, 200, 620, 560], bas: [210, 740, 580, 620], chaussures: [310, 1330, 380, 160],
    lunettes: [30, 260, 180, 110, -0.08], bijou: [30, 420, 180, 330, 0.05], sac: [10, 880, 270, 330], chaussettes: [40, 930, 180, 330],
    ecouteurs: [800, 280, 180, 200], parfum: [830, 520, 130, 200], bracelet: [800, 780, 170, 150, -0.1], portefeuille: [800, 1000, 180, 150, 0.06],
  },
  { // 2. deux colonnes : haut et bas à gauche ; tête, lunettes, bijou, sac, chaussures à droite
    haut: [30, 50, 560, 600], bas: [40, 640, 560, 830], tete: [650, 40, 300, 230], lunettes: [640, 300, 320, 130, -0.04], bijou: [710, 450, 210, 320],
    bracelet: [790, 470, 180, 150], sac: [620, 800, 370, 360], chaussettes: [700, 820, 200, 340], parfum: [650, 840, 150, 200], ecouteurs: [820, 850, 150, 200],
    portefeuille: [660, 850, 300, 200, -0.06], chaussures: [630, 1210, 350, 250],
  },
  { // 3. mosaïque : tête et lunettes en haut à gauche, haut, sac ou écouteurs à droite, bas, chaussettes, chaussures en bas à droite
    tete: [100, 20, 280, 200], lunettes: [620, 60, 330, 120, -0.03], haut: [20, 230, 600, 620], sac: [620, 330, 360, 420], ecouteurs: [620, 460, 330, 380],
    portefeuille: [640, 120, 300, 220, -0.08], bracelet: [680, 140, 240, 180], bas: [30, 830, 580, 650], chaussettes: [650, 860, 180, 330], parfum: [660, 900, 160, 260],
    bijou: [830, 880, 150, 300, 0.1], chaussures: [620, 1260, 360, 210],
  },
];

/** Zone logique de chaque accessoire : tête, lunettes et bijoux en haut, petits objets au milieu, sac, chaussettes et chaussures en bas */
const ZONE_OF: Record<OutfitSlot, number> = { bague: 1, objet: 1, objet2: 2, haut: 0, tete: 0, lunettes: 0, bijou: 0, ecouteurs: 1, parfum: 1, bracelet: 1, portefeuille: 1, bas: 2, sac: 2, chaussettes: 2, chaussures: 2 };
/** Places de secours pour les petits accessoires quand leur place habituelle est prise (toujours sur le côté, dans la bonne zone) */
const OUTFIT_SPARES: Box[][] = [
  [[30, 250, 170, 150], [800, 250, 180, 170], [20, 600, 190, 220], [800, 600, 180, 220], [20, 1050, 200, 240], [790, 1050, 200, 240], [20, 1290, 220, 190], [780, 1290, 210, 190], [800, 820, 180, 160], [20, 820, 190, 160], [800, 420, 180, 150]],
  [[640, 300, 160, 150], [810, 300, 160, 150], [640, 600, 160, 200], [810, 600, 160, 200], [630, 1020, 170, 200], [810, 1020, 170, 200], [630, 1250, 170, 220], [810, 1250, 170, 220], [640, 820, 160, 160], [810, 820, 160, 160], [640, 450, 160, 140], [810, 450, 160, 140]],
  [[620, 60, 160, 150], [800, 60, 170, 150], [630, 560, 170, 200], [810, 560, 160, 200], [640, 1010, 160, 220], [820, 1010, 150, 220], [620, 1250, 180, 230], [810, 1250, 170, 230], [640, 760, 160, 170], [820, 760, 150, 170], [630, 880, 170, 130], [810, 880, 160, 130]],
];

/** Mise en page « outfit » : planche de tenue sur fond blanc, placement varié, tailles réalistes.
 * Les pièces PromoFind portent la pastille rouge ; les objets de déco n'en ont pas. */
function outfitPin(ctx: CanvasRenderingContext2D, p: PinProduct, product: HTMLImageElement, o: PinOptions) {
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H);
  const pieces = [...(o.outfit ?? [])];
  if (!pieces.some((x) => x.slot === 'haut')) pieces.unshift({ img: product, brand: p.brand_name, name: p.name, catalogue: true, slot: 'haut' });
  const t = OUTFIT_TEMPLATES[o.seed % OUTFIT_TEMPLATES.length];
  const dims = (img: HTMLImageElement) => { const c = trimmed(img) ?? img; return { c, w: c instanceof HTMLImageElement ? c.naturalWidth : c.width, h: c instanceof HTMLImageElement ? c.naturalHeight : c.height }; };
  // Le haut et le bas sont alignés sur le même axe et ont la même largeur, empilés dans la colonne principale ;
  // l'échelle des accessoires (pixels par cm) se déduit ensuite du bas
  const H0 = pieces.find((x) => x.slot === 'haut'), B0 = pieces.find((x) => x.slot === 'bas');
  const hb = t.haut!, bb = t.bas ?? t.haut!;
  const preset: Partial<Record<OutfitSlot, { x: number; y: number; w: number; h: number }>> = {};
  let k = 7;
  if (H0) {
    const dh = dims(H0.img), db = B0 ? dims(B0.img) : null;
    const shoes = pieces.find((x) => x.slot === 'chaussures'); const cb = t.chaussures;
    const under = !!(shoes && cb && cb[0] < hb[0] + hb[2] && cb[0] + cb[2] > hb[0]); // chaussures prévues sous la colonne
    const top = hb[1], bottom = Math.min(B0 ? bb[1] + bb[3] : hb[1] + hb[3], under ? cb![1] - 12 : Infinity), gap = 14;
    const cx = hb[0] + hb[2] / 2, colW = Math.max(hb[2], bb[2]);
    const rh = dh.h / dh.w, rb = db ? db.h / db.w : 0;
    const wt = Math.min(colW, (bottom - top - (db ? gap : 0)) / (rh + rb));
    const used = wt * rh + (db ? gap + wt * rb : 0); const y0 = top + (bottom - top - used) / 2;
    preset.haut = { x: cx - wt / 2, y: y0, w: wt, h: wt * rh };
    if (db && B0) { preset.bas = { x: cx - wt / 2, y: y0 + wt * rh + gap, w: wt, h: wt * rb }; k = (wt * rb) / (B0.cm ?? realCm('bas', B0.name)); }
    else k = (wt * rh) / (H0.cm ?? realCm('haut', H0.name));
  }
  const drawn: { x: number; y: number; w: number; h: number }[] = [];
  const overlaps = (r: { x: number; y: number; w: number; h: number }) => drawn.some((q) => { const ix = Math.max(0, Math.min(r.x + r.w, q.x + q.w) - Math.max(r.x, q.x)), iy = Math.max(0, Math.min(r.y + r.h, q.y + q.h) - Math.max(r.y, q.y)); return ix * iy > 0.12 * Math.min(r.w * r.h, q.w * q.h); });
  const order: OutfitSlot[] = ['haut', 'bas', 'tete', 'chaussures', 'sac', 'bijou', 'chaussettes', 'lunettes', 'ecouteurs', 'parfum', 'bracelet', 'portefeuille', 'bague', 'objet', 'objet2'];
  for (const sl of order) {
    const it = pieces.find((x) => x.slot === sl); if (!it) continue;
    const box: Box = t[sl] ?? [-5000, -5000, 1, 1]; // pas de place prévue : une place de secours de sa zone
    const d = dims(it.img);
    const cm = it.cm ?? realCm(sl, it.name);
    const boost = sl === 'bague' ? 3 : sl === 'bijou' || sl === 'bracelet' ? 1.4 : cm < 35 ? 1.8 : sl === 'sac' ? 1.2 : 1; // accessoires un peu grossis, comme sur les planches Pinterest
    const target = cm * k * boost; const long = sl === 'haut' || sl === 'bas' ? d.h : Math.max(d.w, d.h);
    const fitIn = ([bx, by, bw, bh]: Box) => { const sc = Math.min(target / long, bw / d.w, bh / d.h); const dw = d.w * sc, dh = d.h * sc; return { x: bx + (bw - dw) / 2, y: by + (bh - dh) / 2, w: dw, h: dh }; };
    let r = preset[sl] ?? fitIn(box); let rot = preset[sl] ? 0 : box[4] ?? 0;
    if (sl !== 'haut' && sl !== 'bas' && (!t[sl] || overlaps(r))) { // place prise : on essaie une place de secours
      const zone = (y: number) => (y < H * 0.36 ? 0 : y < H * 0.66 ? 1 : 2);
      const want = ZONE_OF[sl]; const cx0 = t[sl] ? box[0] + box[2] / 2 : W, cy0 = t[sl] ? box[1] + box[3] / 2 : H / 2;
      const alt = (OUTFIT_SPARES[o.seed % OUTFIT_SPARES.length] ?? [])
        .filter((b) => zone(b[1] + b[3] / 2) === want)
        .sort((a, b) => Math.hypot(a[0] + a[2] / 2 - cx0, a[1] + a[3] / 2 - cy0) - Math.hypot(b[0] + b[2] / 2 - cx0, b[1] + b[3] / 2 - cy0))
        .map(fitIn).find((q) => !overlaps(q));
      if (!alt) continue; r = alt; rot = 0;
    }
    const dw = r.w, dh = r.h;
    ctx.save();
    if (!trimmed(it.img)) ctx.globalCompositeOperation = 'multiply';
    else { ctx.shadowColor = 'rgba(0,0,0,0.13)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 10; } // ombre douce de flat lay : la pièce paraît posée et le détourage ne se voit plus
    ctx.translate(r.x + dw / 2, r.y + dh / 2); ctx.rotate(rot); ctx.drawImage(d.c, -dw / 2, -dh / 2, dw, dh); ctx.restore();
    drawn.push(r); if (it.catalogue) redCheck(ctx, r.x + r.w - 16, r.y + 16, 15);
  }
  tiktokText(ctx, (o.caption ?? '').trim() || 'Promofind<<<<<<', H * 0.75);
}

export { factsFor };
