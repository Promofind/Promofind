// Outil « Épingles Pinterest » : choisir un article, voir le montage, l'ajuster, télécharger le PNG
// et copier le titre, la description et le lien. Rien n'est publié automatiquement sur Pinterest.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import '@fontsource/bodoni-moda/400.css';
import '@fontsource/bodoni-moda/400-italic.css';
import '@fontsource/bodoni-moda/500.css';
import '@fontsource/bodoni-moda/600.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import '@fontsource/tiktok-sans/500.css';
import { functionsUrl, mediaUrl, supabase } from '../../lib/supabase';
import { Spinner } from '../../components/ui';
import { useToast } from '../../components/toast';
import { factsFor, garmentOf, hash, hooksFor, pick, pinterestTexts, priceText, type PinProduct } from '../pin/texts';
import { H, W, isPackshot, loadImage, photoScore, renderPin, type Backdrop, type Layout, type OutfitPiece, type OutfitSlot } from '../pin/render';

type OutfitItem = { id: string; brand_id: string; name: string; brand_name: string; brand_slug: string; image_url: string | null; image_path: string | null; brand_universes: string[] | null };
const layoutUsesOutfit = (l: string) => l === 'outfit';
// Objets de déco libres de droits (photos Unsplash détourées, voir public/pin-props/SOURCES.md)
const PROPS: { file: string; slot: OutfitSlot; name: string }[] = [
  { file: 'lunettes.png', slot: 'lunettes', name: 'Lunettes' },
  { file: 'ecouteurs.png', slot: 'ecouteurs', name: 'Écouteurs' },
  { file: 'parfum1.png', slot: 'parfum', name: 'Parfum' },
  { file: 'portefeuille.png', slot: 'portefeuille', name: 'Portefeuille' },
  { file: 'airpods.png', slot: 'ecouteurs', name: 'AirPods' },
  { file: 'bijoux.png', slot: 'bracelet', name: 'Bracelets dorés' },
  { file: 'lunettes-rose.png', slot: 'lunettes', name: 'Lunettes verres roses' },
  { file: 'parfum-bleu-de-chanel.png', slot: 'parfum', name: 'Bleu de Chanel' },
  { file: 'parfum-n5.png', slot: 'parfum', name: 'Chanel N°5' },
  { file: 'parfum-coco-noir.png', slot: 'parfum', name: 'Coco Noir' },
  { file: 'parfum-eros.png', slot: 'parfum', name: 'Versace Eros' },
  { file: 'parfum-violet.png', slot: 'parfum', name: 'Parfum violet' },
  { file: 'parfum-valentino.png', slot: 'parfum', name: 'Valentino' },
  { file: 'bague-smiley.png', slot: 'bague', name: 'Bague smiley' },
  { file: 'bagues.png', slot: 'bague', name: 'Bagues argent' },
  { file: 'bracelet-argent.png', slot: 'bague', name: 'Bracelet argent' },
  { file: 'briquet-metal.png', slot: 'objet', name: 'Briquet métal' },
  { file: 'briquet-bleu.png', slot: 'objet', name: 'Briquet bleu' },
  { file: 'gum-doublemint.png', slot: 'objet', name: 'Chewing-gum vert' },
  { file: 'gum-wrigley.png', slot: 'objet', name: 'Chewing-gum rouge' },
  { file: 'psp.png', slot: 'objet2', name: 'PSP' },
];
/** Range les pièces du catalogue dans les emplacements de la planche, puis complète avec les objets de déco */
async function buildOutfit(sel: OutfitItem[], seed: number): Promise<OutfitPiece[]> {
  const out: OutfitPiece[] = []; const used = new Set<OutfitSlot>();
  const slotFor = (name: string): OutfitSlot | null => {
    const g = garmentOf(name);
    if (g === 'pantalon') return used.has('bas') ? null : 'bas';
    if (g === 'chaussure') return used.has('chaussures') ? null : 'chaussures';
    if (g === 'sac') return used.has('sac') ? null : 'sac';
    if (/chaussette|sock/i.test(name)) return used.has('chaussettes') ? null : 'chaussettes';
    if (g === 'accessoire' && /bonnet|beanie|cap|casquette/i.test(name)) return used.has('tete') ? null : 'tete';
    if (g === 'accessoire') return !used.has('bijou') ? 'bijou' : !used.has('bracelet') ? 'bracelet' : null;
    return null;
  };
  for (const x of sel) {
    const sl = slotFor(x.name); if (!sl) continue;
    try { out.push({ img: await loadImage(x.image_url ?? mediaUrl(x.image_path)!), brand: x.brand_name, name: x.name, catalogue: true, slot: sl }); used.add(sl); } catch { /* photo indisponible */ }
  }
  // Un seul objet de déco, et seulement s'il manque des accessoires : pas toujours les mêmes
  const accs = out.filter((x) => !['bas', 'haut'].includes(x.slot)).length;
  for (const pr of accs >= 3 ? [] : [PROPS[seed % PROPS.length]]) {
    if (used.has(pr.slot)) continue;
    try { out.push({ img: await loadImage(`/pin-props/${pr.file}`), brand: '', name: pr.name, catalogue: false, slot: pr.slot }); used.add(pr.slot); } catch { /* ignoré */ }
  }
  return out;
}
type Brand = { id: string; photo_consent_at: string | null; photo_consent_note: string | null };
type Photo = { src: string; label: string };

async function fontsReady() {
  await Promise.all([
    "italic 400 40px 'Bodoni Moda'", "400 40px 'Bodoni Moda'", "500 40px 'Bodoni Moda'", "600 40px 'Bodoni Moda'", "800 16px 'Inter'", "500 40px 'TikTok Sans'",
    "400 16px 'Inter'", "500 16px 'Inter'", "600 16px 'Inter'", "700 16px 'Inter'", "40px 'Anton'",
  ].map((f) => document.fonts.load(f)));
}

export default function PinStudio() {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [product, setProduct] = useState<(PinProduct & { brand_id: string }) | null>(null);
  const results = useQuery({
    queryKey: ['pin-search', search], enabled: search.trim().length > 1,
    queryFn: async () => {
      const s = search.trim().replace(/[%,()]/g, ' ');
      const { data } = await supabase.from('public_products')
        .select('id, brand_id, name, slug, brand_name, brand_slug, brand_kind, current_price, currency, verification_status, last_checked_at, image_url, image_path, brand_universes, brand_origin')
        .or(`name.ilike.%${s}%,brand_name.ilike.%${s}%`).limit(24);
      return (data ?? []) as (PinProduct & { brand_id: string })[];
    },
  });

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-extrabold">Épingles Pinterest</h1>
        <p className="mt-1 max-w-2xl text-sm text-ink-muted">Choisis un article publié : le montage 1000 × 1500 se fait à partir de ses vraies données et de ses photos officielles. Tu télécharges le PNG et tu copies le texte ; rien n’est publié automatiquement.</p>
      </header>
      {!product ? (
        <section className="card p-5">
          <label className="label" htmlFor="pin-search">Rechercher un article ou une marque</label>
          <input id="pin-search" className="input" placeholder="Ex. Torom, doudoune, Maison52…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {results.isFetching ? <Spinner /> : (results.data ?? []).map((p) => (
              <button key={p.id} type="button" onClick={() => setProduct(p)} className="rounded-xl border border-pearl-200 p-2 text-left text-sm hover:bg-pearl-200/50">
                {(p.image_url || p.image_path) && <img src={p.image_url ?? mediaUrl(p.image_path) ?? ''} alt="" className="aspect-square w-full rounded-lg bg-white object-contain" loading="lazy" />}
                <span className="mt-2 block text-xs text-ink-muted">{p.brand_name}</span>
                <span className="block font-medium leading-tight">{p.name}</span>
              </button>
            ))}
          </div>
        </section>
      ) : <Editor key={product.id} p={product} onBack={() => setProduct(null)} toast={toast} />}
    </div>
  );
}

function Editor({ p, onBack, toast }: { p: PinProduct & { brand_id: string }; onBack: () => void; toast: ReturnType<typeof useToast> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [variant, setVariant] = useState(0);
  const seed = useMemo(() => hash(`${p.id}:${variant}`), [p.id, variant]);
  const hooks = useMemo(() => hooksFor(p), [p]);
  const [hook, setHook] = useState(() => pick(hooks, hash(p.id)));
  const [layout, setLayout] = useState<'auto' | Layout>('auto');
  const [bg, setBg] = useState<Backdrop>('beton');
  const [facts, setFacts] = useState<string[]>(() => factsFor(p));
  const [zoom, setZoom] = useState(1);
  const [ox, setOx] = useState(0);
  const [oy, setOy] = useState(-0.85);
  const [hero, setHero] = useState<string | null>(null);
  const [cardSrc, setCardSrc] = useState<string | null>(null);
  // Photos importées à la main (ex. téléchargées depuis l'Instagram de la marque) : restent dans le navigateur, rien n'est envoyé
  const [uploads, setUploads] = useState<Photo[]>([]);
  const [credit, setCredit] = useState<'site' | 'instagram' | 'aucun'>('site');
  const [caption, setCaption] = useState('Promofind<<<<<<');
  // Tenue : vraies pièces du catalogue (marques avec accord photo, hors Rufus Paris) qui vont avec la pièce
  const [outfitSeed, setOutfitSeed] = useState(0);
  const [outfitIds, setOutfitIds] = useState<string[] | null>(null);
  const pool = useQuery({
    queryKey: ['pin-outfit-pool'],
    queryFn: async () => {
      const [{ data: items }, { data: bs }] = await Promise.all([
        supabase.from('public_products').select('id, brand_id, name, brand_name, brand_slug, image_url, image_path, brand_universes').limit(1000),
        supabase.from('brands').select('id').not('photo_consent_at', 'is', null),
      ]);
      const ok = new Set((bs ?? []).map((b: { id: string }) => b.id));
      return ((items ?? []) as OutfitItem[]).filter((x) => ok.has(x.brand_id) && x.brand_slug !== 'rufus-paris' && (x.image_url || x.image_path));
    },
  });
  const suggestions = useMemo(() => {
    const list = (pool.data ?? []).filter((x) => x.id !== p.id);
    const g = garmentOf(p.name); const tops = ['tshirt', 'maille', 'veste', 'doudoune', 'chemise'];
    const wanted = ['pantalon', 'tete', 'accessoire', 'sac', 'chaussure'].filter((w) => w !== g || tops.includes(g));
    const uni = new Set(p.brand_universes ?? []);
    const score = (x: OutfitItem) => (x.brand_universes ?? []).filter((u) => uni.has(u)).length * 2 + (x.brand_id === p.brand_id ? 1.5 : 0) + (hash(`${x.id}:${outfitSeed}`) % 100) / 60;
    const out: OutfitItem[] = [];
    for (const w of wanted) {
      const isHead = (x: OutfitItem) => /bonnet|beanie|cap|casquette/i.test(x.name);
      const c = list.filter((x) => (w === 'tete' ? garmentOf(x.name) === 'accessoire' && isHead(x) : garmentOf(x.name) === w && !(w === 'accessoire' && isHead(x))) && !out.includes(x)).sort((a, b) => score(b) - score(a))[0];
      if (c) out.push(c);
    }
    return out;
  }, [pool.data, p, outfitSeed]);
  const outfitSel = useMemo(() => (outfitIds ? (pool.data ?? []).filter((x) => outfitIds.includes(x.id)) : suggestions), [outfitIds, pool.data, suggestions]);
  const outfitKey = outfitSel.map((x) => x.id).join(',');
  const [state, setState] = useState<{ busy: boolean; error: string | null; packshot: boolean; used: Layout | null }>({ busy: true, error: null, packshot: false, used: null });

  const brand = useQuery({ queryKey: ['pin-brand', p.brand_id], queryFn: async () => (await supabase.from('brands').select('id, photo_consent_at, photo_consent_note, website_url, social_links').eq('id', p.brand_id).single()).data as Brand | null });
  const base = p.image_url ?? mediaUrl(p.image_path);
  const more = useQuery({
    queryKey: ['pin-media', p.id],
    queryFn: async () => {
      const { data: s } = await supabase.auth.getSession();
      const r = await fetch(`${functionsUrl}/product-media?product=${p.id}`, { headers: { Authorization: `Bearer ${s.session?.access_token ?? ''}` } });
      if (!r.ok) return { images: [] as { src: string }[], note: 'Photos supplémentaires indisponibles (fonction non déployée ou boutique fermée).' };
      return (await r.json()) as { images: { src: string }[]; note?: string };
    },
  });
  const photos: Photo[] = useMemo(() => {
    const list: Photo[] = base ? [{ src: base, label: 'Photo du catalogue' }] : [];
    (more.data?.images ?? []).forEach((m, i) => { if (!list.some((x) => x.src.split('?')[0] === m.src.split('?')[0])) list.push({ src: m.src, label: `Photo officielle ${i + 1}` }); });
    return [...uploads, ...list];
  }, [base, more.data, uploads]);
  const b0 = brand.data as (Brand & { website_url?: string | null; social_links?: Record<string, string> | null }) | null | undefined;
  const site = b0?.website_url ? b0.website_url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/.*$/, '') : null;
  const insta = b0?.social_links?.instagram ? '@' + b0.social_links.instagram.replace(/\/+$/, '').split('/').pop() : null;
  const creditText = credit === 'site' && site ? `Photo : ${site}` : credit === 'instagram' && insta ? `Photo : ${insta} sur Instagram` : undefined;
  const addUpload = (f: File | undefined) => {
    if (!f) return;
    const src = URL.createObjectURL(f);
    setUploads((u) => [{ src, label: 'Photo importée' }, ...u]); setHero(src); setCredit('instagram'); setPicked(true);
  };
  // Choix automatique de la meilleure photo : une photo portée (pas sur fond blanc), en hauteur, la plus grande
  const [picked, setPicked] = useState(false);
  useEffect(() => {
    if (picked || !photos[0] || more.isLoading) return;
    let off = false;
    (async () => {
      const scored = await Promise.all(photos.slice(0, 10).map(async (ph, i) => {
        try {
          const im = await loadImage(ph.src);
          return { src: ph.src, score: photoScore(im, i) };
        } catch { return { src: ph.src, score: -1 }; }
      }));
      if (off) return;
      scored.sort((a, b) => b.score - a.score);
      setHero(scored[0].src); setCardSrc(photos[0].src); setPicked(true);
    })();
    return () => { off = true; };
  }, [photos, more.isLoading, picked]);

  // Nouvelle variante : autre accroche, autre fond, autre mise en page automatique
  const newVariant = () => { const v = variant + 1; setVariant(v); const s = hash(`${p.id}:${v}`); setHook(pick(hooks, s)); setBg(s % 2 ? 'perle' : 'beton'); setLayout('auto'); };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!hero || !cardSrc || !canvas.current) return;
      setState((s) => ({ ...s, busy: true, error: null }));
      try {
        await fontsReady();
        const [h, c] = await Promise.all([loadImage(hero), loadImage(cardSrc)]);
        const others = photos.filter((x) => x.src !== hero).slice(0, 4);
        const det = (await Promise.all(others.map((x) => loadImage(x.src).catch(() => null)))).filter((x): x is HTMLImageElement => !!x);
        if (cancelled) return;
        const pack = isPackshot(h);
        const outfit = layoutUsesOutfit(layout) ? await buildOutfit(outfitSel, seed) : [];
        if (cancelled) return;
        const auto: Layout = 'journal';
        const used = layout === 'auto' ? auto : layout;
        renderPin(canvas.current, p, h, c, { layout: used, backdrop: bg, hook, facts: facts.filter((f) => f.trim()), zoom, offsetX: ox, offsetY: oy, seed, credit: creditText, caption, outfit }, det);
        setState({ busy: false, error: null, packshot: pack, used: pack && used !== 'fiche' && used !== 'magazine' && used !== 'photo' && used !== 'journal' && used !== 'aesthetic' && used !== 'outfit' ? 'fiche' : used });
      } catch (e) {
        if (!cancelled) setState({ busy: false, error: (e as Error).message, packshot: false, used: null });
      }
    })();
    return () => { cancelled = true; };
  }, [hero, cardSrc, layout, bg, hook, facts, zoom, ox, oy, seed, p, photos, creditText, caption, outfitKey]);

  const consent = !!brand.data?.photo_consent_at;
  const price = priceText(p);
  const texts = pinterestTexts(p, hook);
  const copy = async (t: string, what: string) => { try { await navigator.clipboard.writeText(t); toast('success', `${what} copié`); } catch { toast('error', 'Copie impossible, sélectionne le texte à la main'); } };
  const download = () => {
    if (!consent || !canvas.current) return;
    try {
      canvas.current.toBlob((b) => {
        if (!b) return;
        const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `pin-${p.brand_slug}-${p.slug}-${variant + 1}.png`; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      }, 'image/png');
    } catch { toast('error', 'Export bloqué par la boutique de la marque (photo protégée). Choisis une autre photo.'); }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
      <div>
        <div className="relative overflow-hidden rounded-xl bg-pearl-200 ring-1 ring-pearl-200" style={{ aspectRatio: `${W} / ${H}` }}>
          <canvas ref={canvas} width={W} height={H} className="h-full w-full" aria-label={`Aperçu de l'épingle ${p.name}`} />
          {state.busy && <div className="absolute inset-0 grid place-items-center bg-white/40"><Spinner /></div>}
        </div>
        {state.error && <p className="mt-2 text-sm text-red-600">{state.error}</p>}
      </div>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn-ghost" onClick={onBack}>← Autre article</button>
          <button type="button" className="btn-outline" onClick={newVariant}>Nouvelle variante</button>
          <button type="button" className="btn-primary" onClick={download} disabled={!consent || state.busy || !!state.error}>Télécharger le PNG</button>
        </div>
        <div className="card space-y-1 p-4 text-sm">
          <p className="font-medium">{p.brand_name} · {p.name}</p>
          <p>{price ? `Prix vérifié affiché : ${price}` : 'Prix non vérifié : aucun prix n’apparaît sur l’épingle.'}</p>
          {consent
            ? <p className="text-green-700">Accord photo enregistré le {new Date(brand.data!.photo_consent_at!).toLocaleDateString('fr-FR')}{brand.data?.photo_consent_note ? ` (${brand.data.photo_consent_note})` : ''}.</p>
            : <p className="text-red-600">Aucun accord photo enregistré pour cette marque : l’export est bloqué. Enregistre l’accord dans la fiche de la marque avant de télécharger.</p>}
        </div>

        <fieldset className="card space-y-3 p-4">
          <legend className="px-1 text-sm font-semibold">Photos</legend>
          {more.isLoading && <p className="text-xs text-ink-muted">Recherche des autres photos officielles…</p>}
          {more.data?.note && <p className="text-xs text-ink-muted">{more.data.note}</p>}
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
            {photos.map((ph) => (
              <div key={ph.src} className="space-y-1 text-center text-[11px]">
                <img src={ph.src} alt={ph.label} className={`aspect-[3/4] w-full rounded-md bg-white object-cover ring-2 ${hero === ph.src ? 'ring-ink' : 'ring-transparent'}`} />
                <button type="button" className="underline" onClick={() => setHero(ph.src)}>Principale</button>
                <button type="button" className={`block w-full underline ${cardSrc === ph.src ? 'font-semibold' : ''}`} onClick={() => setCardSrc(ph.src)}>Carte</button>
              </div>
            ))}
          </div>
          <label className="block text-sm">
            <span className="font-medium">Importer une photo de la marque</span>
            <span className="block text-xs text-ink-muted">Par exemple une photo avec mannequin téléchargée sur son Instagram. Elle reste sur ton ordinateur, rien n’est ajouté au catalogue.</span>
            <input type="file" accept="image/*" className="mt-1 block text-xs" onChange={(e) => addUpload(e.target.files?.[0])} />
          </label>
          <label className="block text-sm">
            <span className="font-medium">Source de la photo affichée sur l’épingle</span>
            <select className="input mt-1" value={credit} onChange={(e) => setCredit(e.target.value as 'site' | 'instagram' | 'aucun')}>
              <option value="site">{site ? `Photo : ${site}` : 'Site de la marque (adresse manquante)'}</option>
              <option value="instagram">{insta ? `Photo : ${insta} sur Instagram` : 'Instagram de la marque (compte manquant)'}</option>
              <option value="aucun">Ne rien afficher</option>
            </select>
          </label>
          <p className="text-xs text-ink-muted">Seulement des photos officielles de la marque : aucune image générée, aucune photo remplacée dans le catalogue.</p>
        </fieldset>

        {(layout === 'aesthetic' || layout === 'outfit') && (
          <fieldset className="card space-y-2 p-4">
            <legend className="px-1 text-sm font-semibold">Texte façon story / TikTok</legend>
            <input className="input" value={caption} maxLength={40} onChange={(e) => setCaption(e.target.value)} />
            <p className="text-xs text-ink-muted">Écrit comme une story Instagram. La marque et le prix vérifié s’ajoutent en dessous.</p>
          </fieldset>
        )}
        {layout === 'outfit' && (
          <fieldset className="card space-y-3 p-4">
            <legend className="px-1 text-sm font-semibold">Pièces qui vont avec</legend>
            <p className="text-xs text-ink-muted">Uniquement de vraies pièces du catalogue PromoFind, de marques qui ont donné leur accord photo. Le nom de la marque s’affiche sous chaque pièce.</p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {[...new Map([...outfitSel, ...suggestions].map((x) => [x.id, x])).values()].map((x) => {
                const on = outfitSel.some((y) => y.id === x.id);
                return (
                  <button key={x.id} type="button" onClick={() => setOutfitIds(on ? outfitSel.filter((y) => y.id !== x.id).map((y) => y.id) : [...outfitSel.map((y) => y.id), x.id].slice(0, 5))} className={`rounded-md p-1 text-[11px] ring-2 ${on ? 'ring-ink' : 'ring-transparent opacity-60'}`}>
                    <img src={x.image_url ?? mediaUrl(x.image_path) ?? ''} alt={x.name} className="aspect-square w-full rounded bg-white object-contain" />
                    <span className="block truncate">{x.brand_name}</span>
                  </button>
                );
              })}
            </div>
            <button type="button" className="btn-outline" onClick={() => { setOutfitIds(null); setOutfitSeed((v) => v + 1); }}>Autres idées</button>
          </fieldset>
        )}

        <fieldset className="card grid gap-3 p-4 sm:grid-cols-2">
          <legend className="px-1 text-sm font-semibold">Montage</legend>
          <label className="text-sm">Mise en page
            <select className="input mt-1" value={layout} onChange={(e) => setLayout(e.target.value as 'auto' | Layout)}>
              <option value="auto">Automatique{state.used ? ` (${state.used})` : ''}</option>
              <option value="journal">Journal façon Vogue : grand titre derrière le mannequin</option>
              <option value="aesthetic">Photo aesthetic : la photo telle quelle + texte comme une story</option>
              <option value="outfit">Outfit : planche de tenue (pièces PromoFind avec pastille rouge + objets de déco)</option>
              <option value="photo">Photo : plein cadre façon Instagram, logo en bas à droite</option>
              <option value="magazine">Magazine : photo au centre, textes dessous, article en bas</option>
              <option value="editorial">Éditorial : photo + grande accroche</option>
              <option value="couverture">Couverture : photo pleine page</option>
              <option value="fiche">Fiche : photo encadrée + annotations</option>
            </select>
          </label>
          <label className="text-sm">Fond
            <select className="input mt-1" value={bg} onChange={(e) => setBg(e.target.value as Backdrop)}>
              <option value="beton">Gris béton</option><option value="perle">Gris perle</option>
            </select>
          </label>
          {state.packshot && <p className="text-xs text-ink-muted sm:col-span-2">Photo sur fond blanc : elle est posée entière au centre, jamais déformée ni recadrée. Une photo portée est choisie automatiquement quand la marque en publie une.</p>}
          <label className="text-sm sm:col-span-2">Accroche
            <select className="input mt-1" value={hooks.includes(hook) ? hook : ''} onChange={(e) => e.target.value && setHook(e.target.value)}>
              <option value="">Texte personnalisé</option>
              {hooks.map((h) => <option key={h} value={h}>{h}</option>)}
            </select>
            <input className="input mt-2" value={hook} maxLength={70} onChange={(e) => setHook(e.target.value)} />
          </label>
          {[0, 1].map((i) => (
            <label key={i} className="text-sm">Information {i + 1}
              <input className="input mt-1" value={facts[i] ?? ''} maxLength={60} onChange={(e) => setFacts((f) => { const n = [...f]; n[i] = e.target.value; return n; })} />
            </label>
          ))}
          <p className="text-xs text-ink-muted sm:col-span-2">Les informations sont préremplies depuis le catalogue (univers, pays de la marque). N’ajoute qu’une information vérifiée sur la fiche officielle : matière, fabrication, détails.</p>
          <label className="text-sm">Zoom <input type="range" min={1} max={2} step={0.02} value={zoom} onChange={(e) => setZoom(+e.target.value)} className="w-full" /></label>
          <label className="text-sm">Cadrage horizontal <input type="range" min={-1} max={1} step={0.02} value={ox} onChange={(e) => setOx(+e.target.value)} className="w-full" /></label>
          <label className="text-sm">Cadrage vertical <input type="range" min={-1} max={1} step={0.02} value={oy} onChange={(e) => setOy(+e.target.value)} className="w-full" /></label>
        </fieldset>

        <fieldset className="card space-y-3 p-4 text-sm">
          <legend className="px-1 text-sm font-semibold">À copier dans Pinterest</legend>
          {([['Titre', texts.title], ['Description', texts.description], ['Lien', texts.link]] as const).map(([k, v]) => (
            <div key={k}>
              <div className="flex items-center justify-between"><span className="font-medium">{k}</span><button type="button" className="text-xs underline" onClick={() => copy(v, k)}>Copier</button></div>
              <p className="mt-1 whitespace-pre-wrap break-words rounded-lg bg-pearl-200/50 p-2 text-xs">{v}</p>
            </div>
          ))}
          <p className="text-xs text-ink-muted">Le lien contient « ?src=pinterest » pour mesurer les visites venues de Pinterest.</p>
        </fieldset>
      </div>
    </div>
  );
}
