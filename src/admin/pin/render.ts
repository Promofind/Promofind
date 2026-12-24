// Moteur de dessin des épingles Pinterest PromoFind (1000 × 1500 px, ratio 2:3).
// Dessin direct sur canvas : aucune image générée, seulement les photos officielles de la marque.
import { categoryLabel, factsFor, priceText, verifiedOn, keywordsFor, type PinProduct } from './texts';

export const W = 1000;
export const H = 1500;
export type Layout = 'magazine' | 'editorial' | 'couverture' | 'fiche';
export type Backdrop = 'beton' | 'perle';
export type PinOptions = {
  layout: Layout; backdrop: Backdrop; hook: string; facts: string[];
  zoom: number; offsetX: number; offsetY: number; // cadrage de la photo principale (zoom ≥ 1, décalages -1…1)
  seed: number;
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
function cover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, zoom = 1, ox = 0, oy = 0) {
  const s = Math.max(w / img.naturalWidth, h / img.naturalHeight) * Math.max(1, zoom);
  const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
  const dx = x + (w - dw) / 2 + ((dw - w) / 2) * ox, dy = y + (h - dh) / 2 + ((dh - h) / 2) * oy;
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.drawImage(img, dx, dy, dw, dh); ctx.restore();
}
/** Dessine l'image entière dans la zone (packshot), centrée, sans déformation */
function contain(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, pad = 0) {
  const s = Math.min((w - 2 * pad) / img.naturalWidth, (h - 2 * pad) / img.naturalHeight);
  const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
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
  const name = fit(ctx, p.name, (s) => `500 ${s}px ${SERIF}`, tw, 3, 32, 18);
  ctx.fillStyle = INK; drawLines(ctx, name.lines, tx, ty + name.size, name.size * 1.12); ty += name.size + (name.lines.length - 1) * name.size * 1.12 + 14;
  const price = priceText(p);
  if (price) {
    ctx.fillStyle = INK; ctx.font = `700 30px ${SANS}`; ctx.fillText(price, tx, ty + 30); ty += 30;
    const on = verifiedOn(p);
    if (on) { ty += 22; ctx.fillStyle = '#2F7D4F'; ctx.font = `500 14px ${SANS}`; ctx.fillText(`✓ Prix vérifié le ${on}`, tx, ty); }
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
  const layout: Layout = packshot && o.layout !== 'fiche' && o.layout !== 'magazine' ? 'fiche' : o.layout;
  const dark = o.backdrop === 'beton';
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

/** Luminosité moyenne d'une zone de la photo déjà dessinée : texte noir sur clair, blanc sur sombre */
function lum(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): number {
  const d = ctx.getImageData(x, y, w, h).data; let t = 0, n = 0;
  for (let i = 0; i < d.length; i += 16) { t += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; n++; }
  return t / n;
}

/** Faux code-barres décoratif, tiré du nom de la pièce (jamais un vrai code) */
function barcode(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, seed: number, color: string) {
  const r = rng(seed); let cx = x; ctx.fillStyle = color;
  for (let i = 0; i < 34; i++) { const w = r() > 0.6 ? 3 : 1.4; ctx.fillRect(cx, y, w, h); cx += w + (r() > 0.5 ? 2.6 : 1.6); }
  return cx - x;
}

/** Mise en page « magazine » : grande photo pleine hauteur façon couverture de mode, colonne de détails à droite */
function magazine(ctx: CanvasRenderingContext2D, p: PinProduct, hero: HTMLImageElement, product: HTMLImageElement, o: PinOptions, details: HTMLImageElement[], packshot: boolean) {
  const PW = 712; // largeur de la photo
  // Colonne de droite, papier blanc cassé
  ctx.fillStyle = '#EEECE7'; ctx.fillRect(PW, 0, W - PW, H);
  // Photo principale, pleine hauteur (pour une photo portée)
  if (packshot) { backdrop(ctx, o.backdrop, o.seed); ctx.fillStyle = '#EEECE7'; ctx.fillRect(PW, 0, W - PW, H); }
  else cover(ctx, hero, 0, 0, PW, H, o.zoom, o.offsetX, o.offsetY);
  const light = packshot || lum(ctx, 30, 30, PW - 60, 380) > 150;
  const ink = light ? INK : OFF; const soft = light ? '#3A3835' : 'rgba(244,241,234,0.88)';

  // Préparation du bloc de texte, pour poser un voile derrière lui (lisible même sur le mannequin)
  const brand = p.brand_name.toUpperCase();
  const bt = fit(ctx, brand, (s) => `${s}px 'Anton', Impact, sans-serif`, PW - 80, 2, 190, 70);
  const hk = fit(ctx, o.hook, (s) => `italic 400 ${s}px ${SERIF}`, 440, 3, 44, 26);
  const titleBase = 160 + bt.size * 0.95;
  const ruleY = titleBase + (bt.lines.length - 1) * bt.size * 0.92 + 34;
  const hookY = ruleY + 44;
  const tagY = hookY + (hk.lines.length - 1) * hk.size * 1.12 + 40;
  const textBottom = tagY + 40;
  if (!packshot) {
    const g = ctx.createLinearGradient(0, 0, 0, textBottom + 120);
    const c = light ? '238,236,231' : '10,10,10';
    g.addColorStop(0, `rgba(${c},0.62)`); g.addColorStop(0.75, `rgba(${c},0.45)`); g.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, PW, textBottom + 120);
  } else {
    // Photo produit détourée : posée entière sous le titre, jamais derrière le texte
    contain(ctx, hero, 30, textBottom + 10, PW - 60, 1060 - (textBottom + 10), 10);
  }

  // Bandeau du haut : filets fins + logo, comme l'en-tête d'un magazine
  ctx.strokeStyle = ink; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(40, 34); ctx.lineTo(340, 34); ctx.moveTo(40, 112); ctx.lineTo(340, 112); ctx.stroke();
  logo(ctx, 40, 90, 34, ink);
  ctx.fillStyle = soft; ctx.font = `600 15px ${SANS}`; ctx.save(); ctx.letterSpacing = '3px'; ctx.fillText(categoryLabel(p), 40, 150); ctx.restore();
  // Titre géant : le nom de la marque, en capitales serrées, façon une de magazine
  ctx.font = `${bt.size}px 'Anton', Impact, sans-serif`; ctx.fillStyle = ink; drawLines(ctx, bt.lines, 36, titleBase, bt.size * 0.92);
  ctx.fillStyle = RED; ctx.fillRect(40, ruleY, 230, 4);
  // Accroche en serif italique, comme un titre d'article
  ctx.font = `italic 400 ${hk.size}px ${SERIF}`; ctx.fillStyle = ink; drawLines(ctx, hk.lines, 40, hookY, hk.size * 1.12);
  ctx.fillStyle = soft; ctx.font = `600 15px ${SANS}`; ctx.save(); ctx.letterSpacing = '4px'; ctx.fillText('LA MODE NE S’ARRÊTE PAS', 40, tagY); ctx.fillText('AUX MARQUES QUE TU CONNAIS', 40, tagY + 24); ctx.restore();

  // Carte produit blanche en bas à gauche, posée sur la photo
  card(ctx, p, product, o.facts, 30, 1080, PW - 60, 300);
  // Code-barres décoratif et adresse
  // Étiquette papier (code-barres décoratif + adresse), lisible quelle que soit la photo
  ctx.fillStyle = 'rgba(238,236,231,0.92)'; ctx.fillRect(30, 1404, 370, 74);
  const bInk = INK;
  const bw = barcode(ctx, 44, 1418, 46, o.seed, bInk);
  ctx.fillStyle = bInk; ctx.font = `500 14px ${SANS}`; ctx.save(); ctx.letterSpacing = '2px'; ctx.fillText('PROMOFIND.FR', 44 + bw + 14, 1460); ctx.restore();

  // Colonne de droite : détails, uniquement des recadrages de vraies photos officielles et des faits du catalogue
  const cx = PW + 30, cw = W - PW - 60;
  ctx.fillStyle = INK; ctx.font = `500 26px ${SERIF}`; ctx.fillText('Le détail', cx, 64);
  ctx.fillStyle = RED; ctx.fillRect(W - 30 - 34, 52, 34, 3);
  const unis = (p.brand_universes ?? []).filter((u) => u !== 'Basiques');
  const price = priceText(p); const on = verifiedOn(p);
  const rows: { t: string; s: string }[] = [
    { t: 'La pièce', s: p.name },
    { t: 'La marque', s: `${p.brand_name}${p.brand_origin ? `, ${p.brand_origin}` : ''}` },
    ...(unis.length ? [{ t: 'L’univers', s: unis.slice(0, 2).join(' · ') }] : []),
    ...(price ? [{ t: 'Prix vérifié', s: `${price}${on ? ` le ${on}` : ''}` }] : []),
  ].slice(0, 4);
  const srcs = details.length ? details : [hero];
  const tileH = 205; let ty = 92;
  rows.forEach((row, i) => {
    if (ty + tileH + 90 > H - 100) return; // jamais de texte coupé : une ligne de détail en moins plutôt
    const img = srcs[i % srcs.length];
    // Recadrage serré : une autre photo officielle, ou un autre endroit de la même photo
    const fx = [0, -0.5, 0.5, 0][i], fy = [-0.3, 0.2, 0.6, -0.6][i];
    ctx.save(); ctx.beginPath(); ctx.rect(cx, ty, cw, tileH); ctx.clip(); ctx.fillStyle = '#FFFFFF'; ctx.fillRect(cx, ty, cw, tileH);
    if (isPackshot(img)) contain(ctx, img, cx, ty, cw, tileH, 14); else cover(ctx, img, cx, ty, cw, tileH, details.length > i ? 1.25 : 2.2, fx, fy);
    ctx.restore();
    ty += tileH + 30;
    ctx.fillStyle = INK; ctx.font = `600 16px ${SANS}`; ctx.fillText(row.t, cx, ty);
    const r = fit(ctx, row.s, (s) => `400 ${s}px ${SANS}`, cw, 2, 15, 12);
    ctx.fillStyle = MUTED; drawLines(ctx, r.lines, cx, ty + 22, r.size * 1.3);
    ty += 22 + (r.lines.length - 1) * r.size * 1.3 + 16;
    ctx.strokeStyle = '#C9C6C0'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx, ty); ctx.lineTo(cx + cw, ty); ctx.stroke();
    ty += 18;
  });
  ctx.fillStyle = INK; ctx.font = `600 16px ${SANS}`; ctx.fillText('Découvrez sur', cx, H - 66);
  ctx.font = `600 20px ${SANS}`; ctx.fillText('promofind.fr', cx, H - 40);
}

export { factsFor };
