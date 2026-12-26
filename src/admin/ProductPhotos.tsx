/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase, errorMessage, mediaUrl } from '../lib/supabase';
import { ConfirmDialog, Modal, Spinner } from '../components/ui';
import { useToast } from '../components/toast';
import { uploadImage } from './upload';

const KINDS = [['campagne', 'Campagne'], ['portee', 'Portée'], ['detail', 'Détail'], ['produit', 'Produit']] as const;
const ORIGINS = [['instagram', 'Instagram de la marque'], ['marque', 'Envoyée par la marque'], ['promofind', 'Shooting PromoFind']] as const;

type Img = { id: string; position: number; image_url: string | null; image_path: string | null; kind: string; origin: string; credit: string | null; source_url: string | null; consent_note: string | null; is_page_cover: boolean; is_explore: boolean };

/**
 * Onglet Photos d'une pièce : type de chaque photo, image de la fiche, image Explorer, ordre,
 * et ajout manuel d'une photo autorisée (Instagram, envoyée par la marque). Rien n'est récupéré automatiquement sur Instagram.
 */
export function ProductPhotos({ product, onClose }: { product: any; onClose: () => void }) {
  const toast = useToast();
  const q = useQuery({
    queryKey: ['product-photos', product.id],
    queryFn: async () => {
      const [imgs, brand] = await Promise.all([
        supabase.from('product_images').select('*').eq('product_id', product.id).order('position'),
        supabase.from('brands').select('name, photo_consent_at, instagram_consent_at, instagram_consent_note').eq('id', product.brand_id).single(),
      ]);
      if (imgs.error) throw imgs.error;
      return { imgs: (imgs.data ?? []) as Img[], brand: brand.data as any };
    },
  });
  const [busy, setBusy] = useState(false);
  const [remove, setRemove] = useState<Img | null>(null);
  const [form, setForm] = useState({ kind: 'campagne', origin: 'instagram', credit: '', source_url: '', consent_note: '', alt: '' });
  const [file, setFile] = useState<File | null>(null);
  const reload = () => void q.refetch();

  async function run(fn: () => PromiseLike<{ error: any }>, ok: string) {
    setBusy(true); const { error } = await fn(); setBusy(false);
    if (error) toast('error', errorMessage(error)); else { toast('success', ok); reload(); }
  }
  async function setFlag(img: Img, flag: 'is_page_cover' | 'is_explore') {
    setBusy(true);
    const on = !img[flag];
    // une seule image de fiche et une seule image Explorer par pièce
    const r1 = await supabase.from('product_images').update({ [flag]: false }).eq('product_id', product.id).eq(flag, true);
    const r2 = on ? await supabase.from('product_images').update({ [flag]: true }).eq('id', img.id) : { error: null };
    setBusy(false);
    const error = r1.error ?? r2.error;
    if (error) toast('error', errorMessage(error));
    else { toast('success', flag === 'is_page_cover' ? (on ? 'Image de la fiche choisie' : 'La fiche reprend sa photo habituelle') : (on ? 'Image Explorer choisie' : 'Explorer choisira automatiquement')); reload(); }
  }
  async function move(img: Img, dir: -1 | 1) {
    const list = q.data!.imgs; const k = list.findIndex((x) => x.id === img.id); const other = list[k + dir];
    if (!other) return;
    // échange en trois temps pour respecter l'unicité des positions
    setBusy(true);
    const tmp = 100000 + Math.floor(Math.random() * 1000);
    const a = await supabase.from('product_images').update({ position: tmp }).eq('id', img.id);
    const b = a.error ? a : await supabase.from('product_images').update({ position: img.position }).eq('id', other.id);
    const c = b.error ? b : await supabase.from('product_images').update({ position: other.position }).eq('id', img.id);
    setBusy(false);
    if (c.error) toast('error', errorMessage(c.error)); else reload();
  }
  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!file) { toast('error', 'Choisissez une image.'); return; }
    if (!form.credit.trim() || form.consent_note.trim().length < 5) { toast('error', 'Indiquez le crédit et la preuve de l’accord.'); return; }
    if (form.source_url && !form.source_url.startsWith('https://')) { toast('error', 'Le lien du post doit commencer par https://'); return; }
    setBusy(true);
    try {
      const path = await uploadImage(file, `products/${product.id}`, { alt: form.alt || `${product.name}`, credit: form.credit.trim(), license: form.consent_note.trim(), sourceUrl: form.source_url || undefined, brandId: product.brand_id });
      const pos = Math.max(0, ...(q.data?.imgs ?? []).map((x) => x.position)) + 1;
      const { data: u } = await supabase.auth.getUser();
      const { error } = await supabase.from('product_images').insert({
        product_id: product.id, position: pos, image_path: path, alt_text: form.alt || `${product.name}, ${q.data?.brand?.name ?? ''}`.trim(),
        kind: form.kind, origin: form.origin, credit: form.credit.trim(), source_url: form.source_url || null, consent_note: form.consent_note.trim(),
        kind_checked: true, created_by: u.user?.id ?? null,
      });
      if (error) throw error;
      toast('success', 'Photo ajoutée à la pièce'); setFile(null); setForm((f) => ({ ...f, source_url: '', alt: '' })); reload();
    } catch (err) { toast('error', errorMessage(err)); } finally { setBusy(false); }
  }

  const igOk = !!q.data?.brand?.instagram_consent_at;
  const main = product.image_url ?? mediaUrl(product.image_path);
  return (
    <Modal open title={`Photos : ${product.name}`} onClose={onClose}>
      {q.isLoading ? <Spinner /> : q.error ? <p className="text-sm text-red-700">{errorMessage(q.error)} (la galerie est-elle installée dans la base ?)</p> : (
        <div className="space-y-6 text-sm">
          <div className="flex items-center gap-3 rounded-xl bg-pearl-100 p-3">
            {main && <img src={main} alt="" className="h-16 w-14 rounded-lg object-cover" />}
            <p className="text-ink-muted">Photo habituelle de la fiche (jamais modifiée ici). Elle reste l’image de la fiche et de Google tant que vous n’en choisissez pas une autre ci-dessous.</p>
          </div>

          {q.data!.imgs.length === 0 ? <p className="text-ink-muted">Aucune photo en plus. Importez celles de la boutique depuis « Galeries photo », ou ajoutez une photo autorisée ci-dessous.</p> : (
            <ul className="space-y-2">
              {q.data!.imgs.map((img, k) => (
                <li key={img.id} className="flex items-start gap-3 rounded-xl border border-pearl-300 p-2">
                  <img src={img.image_url ?? mediaUrl(img.image_path) ?? ''} alt="" loading="lazy" className="h-24 w-20 shrink-0 rounded-lg bg-pearl-100 object-cover" />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap gap-1">
                      {KINDS.map(([v, l]) => (
                        <button key={v} type="button" disabled={busy} onClick={() => run(() => supabase.from('product_images').update({ kind: v, kind_checked: true }).eq('id', img.id), `Classée « ${l} »`)}
                          className={`rounded-full px-2.5 py-1 text-xs ${img.kind === v ? 'bg-ink text-white' : 'bg-pearl-200'}`} aria-pressed={img.kind === v}>{l}</button>
                      ))}
                    </div>
                    <p className="text-xs text-ink-muted">{img.origin === 'boutique' ? 'Boutique de la marque' : ORIGINS.find(([v]) => v === img.origin)?.[1]}{img.credit ? ` · ${img.credit}` : ''}{img.source_url ? <> · <a href={img.source_url} target="_blank" rel="noopener" className="underline">post</a></> : null}</p>
                    <div className="flex flex-wrap gap-1.5">
                      <button type="button" disabled={busy} className={`rounded-full border px-2.5 py-1 text-xs ${img.is_page_cover ? 'border-ink bg-ink text-white' : 'border-pearl-300'}`} onClick={() => setFlag(img, 'is_page_cover')}>{img.is_page_cover ? '✓ Image de la fiche' : 'Image de la fiche'}</button>
                      <button type="button" disabled={busy} className={`rounded-full border px-2.5 py-1 text-xs ${img.is_explore ? 'border-[#FF3B3B] bg-[#FF3B3B] text-white' : 'border-pearl-300'}`} onClick={() => setFlag(img, 'is_explore')}>{img.is_explore ? '✓ Image Explorer' : 'Image Explorer'}</button>
                      <button type="button" disabled={busy || k === 0} className="rounded-full border border-pearl-300 px-2 py-1 text-xs" aria-label="Monter" onClick={() => move(img, -1)}>↑</button>
                      <button type="button" disabled={busy || k === q.data!.imgs.length - 1} className="rounded-full border border-pearl-300 px-2 py-1 text-xs" aria-label="Descendre" onClick={() => move(img, 1)}>↓</button>
                      <button type="button" disabled={busy} className="rounded-full px-2 py-1 text-xs text-red-700" onClick={() => setRemove(img)}>Retirer</button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <form onSubmit={add} className="space-y-3 rounded-xl border border-dashed border-pearl-400 p-4">
            <p className="font-semibold">Ajouter une photo autorisée</p>
            <p className="text-xs text-ink-muted">Une photo de campagne ou portée, envoyée par la marque ou prise sur son Instagram avec son accord écrit. Jamais une image générée ou trouvée au hasard.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label className="label" htmlFor="pp-origin">Origine</label>
                <select id="pp-origin" className="input" value={form.origin} onChange={(e) => setForm({ ...form, origin: e.target.value, consent_note: e.target.value === 'instagram' ? (q.data?.brand?.instagram_consent_note ?? '') : form.consent_note })}>
                  {ORIGINS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select></div>
              <div><label className="label" htmlFor="pp-kind">Type</label>
                <select id="pp-kind" className="input" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
            </div>
            {form.origin === 'instagram' && !igOk && <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">Cette marque n’a pas encore donné son accord Instagram. Enregistrez-le d’abord dans sa vitrine (bloc « Photos Instagram de la marque »).</p>}
            <div><label className="label" htmlFor="pp-file">Image</label><input id="pp-file" type="file" accept="image/*" className="input" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label className="label" htmlFor="pp-credit">Crédit *</label><input id="pp-credit" className="input" placeholder="@marque ou nom du photographe" value={form.credit} onChange={(e) => setForm({ ...form, credit: e.target.value })} /></div>
              <div><label className="label" htmlFor="pp-src">Lien du post</label><input id="pp-src" className="input" placeholder="https://www.instagram.com/p/…" value={form.source_url} onChange={(e) => setForm({ ...form, source_url: e.target.value })} /></div>
            </div>
            <div><label className="label" htmlFor="pp-consent">Preuve de l’accord *</label><input id="pp-consent" className="input" placeholder="Ex. « Message du 27/12 : OK avec crédit »" value={form.consent_note} onChange={(e) => setForm({ ...form, consent_note: e.target.value })} /></div>
            <div><label className="label" htmlFor="pp-alt">Description de la photo</label><input id="pp-alt" className="input" placeholder="Ex. Mannequin portant la veste en ville" value={form.alt} onChange={(e) => setForm({ ...form, alt: e.target.value })} /></div>
            <div className="flex justify-end"><button className="btn-primary" disabled={busy || (form.origin === 'instagram' && !igOk)}>{busy ? 'Envoi…' : 'Ajouter la photo'}</button></div>
          </form>
        </div>
      )}
      <ConfirmDialog open={!!remove} title="Retirer cette photo de la galerie ?" message="Elle ne s’affichera plus sur la fiche ni dans Explorer. La photo habituelle de la fiche n’est pas touchée."
        confirmLabel="Retirer" onCancel={() => setRemove(null)}
        onConfirm={() => { const r = remove!; setRemove(null); void run(() => supabase.from('product_images').delete().eq('id', r.id), 'Photo retirée de la galerie'); }} />
    </Modal>
  );
}
