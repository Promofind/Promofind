// Outil « Épingles Pinterest » : choisir un article, voir le montage, l'ajuster, télécharger le PNG
// et copier le titre, la description et le lien. Rien n'est publié automatiquement sur Pinterest.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import '@fontsource/bodoni-moda/400.css';
import '@fontsource/bodoni-moda/400-italic.css';
import '@fontsource/bodoni-moda/500.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import { functionsUrl, mediaUrl, supabase } from '../../lib/supabase';
import { Spinner } from '../../components/ui';
import { useToast } from '../../components/toast';
import { factsFor, hash, hooksFor, pick, pinterestTexts, priceText, type PinProduct } from '../pin/texts';
import { H, W, cutout, isPackshot, loadImage, photoScore, renderPin, type Backdrop, type Layout } from '../pin/render';

type Brand = { id: string; photo_consent_at: string | null; photo_consent_note: string | null };
type Photo = { src: string; label: string };

async function fontsReady() {
  await Promise.all([
    "italic 400 40px 'Bodoni Moda'", "400 40px 'Bodoni Moda'", "500 40px 'Bodoni Moda'",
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
        const auto: Layout = cutout(h) ? 'journal' : 'photo';
        const used = layout === 'auto' ? auto : layout;
        renderPin(canvas.current, p, h, c, { layout: used, backdrop: bg, hook, facts: facts.filter((f) => f.trim()), zoom, offsetX: ox, offsetY: oy, seed, credit: creditText }, det);
        setState({ busy: false, error: null, packshot: pack, used: pack && used !== 'fiche' && used !== 'magazine' && used !== 'photo' && used !== 'journal' ? 'fiche' : used });
      } catch (e) {
        if (!cancelled) setState({ busy: false, error: (e as Error).message, packshot: false, used: null });
      }
    })();
    return () => { cancelled = true; };
  }, [hero, cardSrc, layout, bg, hook, facts, zoom, ox, oy, seed, p, photos, creditText]);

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

        <fieldset className="card grid gap-3 p-4 sm:grid-cols-2">
          <legend className="px-1 text-sm font-semibold">Montage</legend>
          <label className="text-sm">Mise en page
            <select className="input mt-1" value={layout} onChange={(e) => setLayout(e.target.value as 'auto' | Layout)}>
              <option value="auto">Automatique{state.used ? ` (${state.used})` : ''}</option>
              <option value="journal">Journal : mannequin au centre, nom de la marque en grand derrière lui</option>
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
