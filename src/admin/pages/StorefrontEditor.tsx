/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase, errorMessage } from '../../lib/supabase';
import { ConfirmDialog, ErrorState, Spinner } from '../../components/ui';
import { useToast } from '../../components/toast';
import StorefrontView, { FONT_MAP } from '../../components/StorefrontView';
import { contrastRatio, storefrontStatusLabels } from '../../lib/format';
import { useAuth } from '../auth';
import { uploadImage } from '../upload';
import { Badge } from '../Crud';
import type { Brand, PublicProduct, Section, SectionType, Storefront } from '../../lib/types';

const sectionLabels: Record<SectionType, string> = {
  hero: 'Bannière et présentation', story: 'Histoire (texte de la marque)', products: 'Produits sélectionnés', promotions: 'Promotions',
  new_arrivals: 'Nouveautés', gallery: 'Galerie photos', text: 'Texte libre', links: 'Liens', social: 'Réseaux sociaux',
};
const templates: { key: Storefront['template']; label: string; desc: string }[] = [
  { key: 'editorial', label: 'Éditorial', desc: 'Grande bannière, rythme aéré' },
  { key: 'minimal', label: 'Minimal', desc: 'Couleur unie, beaucoup de blanc' },
  { key: 'boutique', label: 'Boutique', desc: 'Produits mis en avant, grille dense' },
  { key: 'magazine', label: 'Magazine', desc: 'Mise en page asymétrique' },
];
const colorFields: [keyof Storefront, string][] = [['color_primary', 'Principale'], ['color_secondary', 'Secondaire'], ['color_accent', 'Accent'], ['color_background', 'Fond'], ['color_text', 'Texte']];

async function load(brandId: string) {
  const { data: brand, error } = await supabase.from('brands').select('*').eq('id', brandId).single();
  if (error) throw error;
  const { data: sf, error: e2 } = await supabase.from('storefronts').select('*').eq('brand_id', brandId).single();
  if (e2) throw e2;
  const [{ data: sections }, { data: products }] = await Promise.all([
    supabase.from('storefront_sections').select('*').eq('storefront_id', sf.id).order('position'),
    supabase.from('products').select('*').eq('brand_id', brandId).neq('status', 'archived').order('created_at', { ascending: false }).limit(60),
  ]);
  const previewProducts: PublicProduct[] = (products ?? []).map((p: any) => ({
    ...p, brand_slug: brand.slug, brand_name: brand.name, brand_kind: brand.kind,
    reference_price: p.verification_status === 'verified' ? p.reference_price : null,
    discount_percent: p.verification_status === 'verified' ? p.discount_percent : null,
  }));
  return { brand: brand as Brand, storefront: sf as Storefront, sections: (sections ?? []) as Section[], products: previewProducts };
}

/** Extrait 5 couleurs dominantes du logo, pour proposer une palette fidèle à la marque. */
async function paletteFromImage(url: string): Promise<string[]> {
  const img = new Image(); img.crossOrigin = 'anonymous'; img.src = url;
  await img.decode();
  const c = document.createElement('canvas'); c.width = 48; c.height = 48;
  const ctx = c.getContext('2d')!; ctx.drawImage(img, 0, 0, 48, 48);
  const d = ctx.getImageData(0, 0, 48, 48).data;
  const buckets = new Map<string, number>();
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue;
    const key = [d[i], d[i + 1], d[i + 2]].map((v) => Math.round(v / 32) * 32).map((v) => Math.min(255, v).toString(16).padStart(2, '0')).join('');
    buckets.set(key, (buckets.get(key) ?? 0) + 1);
  }
  return [...buckets.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k]) => `#${k.toUpperCase()}`);
}

function SectionContentEditor({ s, onChange, brandId }: { s: Section; onChange: (c: Record<string, unknown>) => void; brandId: string }) {
  const c = s.content as any;
  const toast = useToast();
  const [meta, setMeta] = useState({ alt: '', credit: '', license: '' });
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  if (s.type === 'hero') return (
    <div className="grid gap-2">
      <input className="input" placeholder="Titre (par défaut : nom de la marque)" value={c.heading ?? ''} onChange={(e) => onChange({ ...c, heading: e.target.value })} />
      <input className="input" placeholder="Sous-titre (par défaut : phrase d'accroche)" value={c.subheading ?? ''} onChange={(e) => onChange({ ...c, subheading: e.target.value })} />
      <input className="input" placeholder="Texte du bouton boutique" value={c.cta_label ?? ''} onChange={(e) => onChange({ ...c, cta_label: e.target.value })} />
      <p className="text-xs text-ink-muted">La bannière et le logo se modifient dans la fiche de la marque.</p>
    </div>
  );
  if (s.type === 'text') return <textarea className="input py-3" rows={5} placeholder="Texte (séparez les paragraphes par une ligne vide)" value={c.body ?? ''} onChange={(e) => onChange({ ...c, body: e.target.value })} />;
  if (s.type === 'story') return <p className="text-xs text-ink-muted">Affiche l'histoire saisie dans la fiche de la marque.</p>;
  if (s.type === 'links') {
    const items: { label: string; url: string }[] = c.items ?? [];
    return (
      <div className="space-y-2">
        {items.map((it, i) => (
          <div key={i} className="flex gap-2">
            <input className="input" placeholder="Libellé" value={it.label} onChange={(e) => { const n = [...items]; n[i] = { ...it, label: e.target.value }; onChange({ ...c, items: n }); }} />
            <input className="input" placeholder="https://" value={it.url} onChange={(e) => { const n = [...items]; n[i] = { ...it, url: e.target.value }; onChange({ ...c, items: n }); }} />
            <button type="button" className="btn-ghost px-3" aria-label="Retirer le lien" onClick={() => onChange({ ...c, items: items.filter((_, j) => j !== i) })}>✕</button>
          </div>
        ))}
        <button type="button" className="btn-outline" onClick={() => onChange({ ...c, items: [...items, { label: '', url: 'https://' }] })}>Ajouter un lien</button>
      </div>
    );
  }
  if (s.type === 'gallery') {
    const images: { path: string; alt: string; credit?: string }[] = c.images ?? [];
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-2">
          {images.map((im, i) => (
            <div key={im.path} className="relative">
              <img src={supabase.storage.from('media').getPublicUrl(im.path).data.publicUrl} alt={im.alt} className="aspect-square w-full rounded-lg object-cover" />
              <button type="button" className="absolute right-1 top-1 rounded-full bg-white px-2 text-xs" aria-label="Retirer" onClick={() => onChange({ ...c, images: images.filter((_, j) => j !== i) })}>✕</button>
            </div>
          ))}
        </div>
        <input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-sm" />
        {file && (
          <div className="grid gap-2">
            <input className="input" placeholder="Description de la photo" value={meta.alt} onChange={(e) => setMeta({ ...meta, alt: e.target.value })} />
            <input className="input" placeholder="Auteur / crédit *" value={meta.credit} onChange={(e) => setMeta({ ...meta, credit: e.target.value })} />
            <input className="input" placeholder="Autorisation d'utilisation *" value={meta.license} onChange={(e) => setMeta({ ...meta, license: e.target.value })} />
            <button type="button" className="btn-outline" disabled={busy} onClick={async () => {
              setBusy(true);
              try { const path = await uploadImage(file, `brands/${brandId}/gallery`, { ...meta, brandId }); onChange({ ...c, images: [...images, { path, alt: meta.alt || 'Photo', credit: meta.credit }] }); setFile(null); setMeta({ alt: '', credit: '', license: '' }); }
              catch (e) { toast('error', errorMessage(e)); } finally { setBusy(false); }
            }}>{busy ? 'Envoi…' : 'Ajouter cette photo'}</button>
          </div>
        )}
      </div>
    );
  }
  return <p className="text-xs text-ink-muted">Contenu alimenté automatiquement par les données de la marque.</p>;
}

export default function StorefrontEditor() {
  const { brandId = '' } = useParams();
  const { isAdmin } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['sf-editor', brandId], queryFn: () => load(brandId) });
  const [sf, setSf] = useState<Storefront | null>(null);
  const [sections, setSections] = useState<Section[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);
  const [tab, setTab] = useState<'look' | 'sections' | 'seo'>('look');
  const [mobileView, setMobileView] = useState<'edit' | 'preview'>('edit');
  const [saving, setSaving] = useState(false);
  const [palette, setPalette] = useState<string[]>([]);
  const [confirm, setConfirm] = useState<Storefront['status'] | null>(null);

  useEffect(() => { if (q.data) { setSf(q.data.storefront); setSections(q.data.sections); setDirty(false); setRemoved([]); } }, [q.data]);
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); } };
    window.addEventListener('beforeunload', h); return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const [consentNote, setConsentNote] = useState('');
  const [importing, setImporting] = useState(false);
  const previewData = useMemo(() => (q.data && sf ? { brand: q.data.brand, storefront: sf, sections, products: q.data.products, promotions: [] } : null), [q.data, sf, sections]);
  if (q.isLoading) return <Spinner />;
  if (q.error) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  if (!sf || !q.data || !previewData) return null;
  const brand = q.data.brand;

  const upd = (patch: Partial<Storefront>) => { setSf({ ...sf, ...patch }); setDirty(true); };
  const updSection = (id: string, patch: Partial<Section>) => { setSections(sections.map((s) => (s.id === id ? { ...s, ...patch } : s))); setDirty(true); };
  const move = (i: number, dir: -1 | 1) => {
    const n = [...sections]; const j = i + dir; if (j < 0 || j >= n.length) return;
    [n[i], n[j]] = [n[j], n[i]]; setSections(n.map((s, k) => ({ ...s, position: k + 1 }))); setDirty(true);
  };
  const contrastOk = contrastRatio(sf.color_text, sf.color_background) >= 4.5;

  async function save() {
    setSaving(true);
    try {
      const { id, status, submitted_at, reviewed_at, published_at, ...rest } = sf!; void status; void submitted_at; void reviewed_at; void published_at;
      const { error } = await supabase.from('storefronts').update(rest).eq('id', id);
      if (error) throw error;
      if (removed.length) { const r = await supabase.from('storefront_sections').delete().in('id', removed); if (r.error) throw r.error; }
      const rows = sections.map((s, k) => ({ id: s.id.startsWith('new-') ? undefined : s.id, storefront_id: sf!.id, type: s.type, title: s.title, content: s.content, position: k + 1, is_visible: s.is_visible }));
      const existing = rows.filter((r) => r.id); const fresh = rows.filter((r) => !r.id).map(({ id: _i, ...r }) => { void _i; return r; });
      if (existing.length) { const r = await supabase.from('storefront_sections').upsert(existing); if (r.error) throw r.error; }
      if (fresh.length) { const r = await supabase.from('storefront_sections').insert(fresh); if (r.error) throw r.error; }
      toast('success', 'Vitrine enregistrée');
      await qc.invalidateQueries({ queryKey: ['sf-editor', brandId] });
      await qc.invalidateQueries({ queryKey: ['storefront', brand.slug] });
    } catch (e) { toast('error', errorMessage(e)); } finally { setSaving(false); }
  }

  async function setStatus(status: Storefront['status']) {
    if (dirty) { toast('error', 'Enregistrez d’abord vos modifications.'); return; }
    if (status === 'published' && !(brand.description || brand.story)) { toast('error', 'Avant publication, la marque doit avoir une présentation.'); setConfirm(null); return; }
    const { error } = await supabase.from('storefronts').update({ status }).eq('id', sf!.id);
    setConfirm(null);
    if (error) { toast('error', errorMessage(error)); return; }
    // Valider une vitrine publie aussi la marque : un seul clic suffit
    if (status === 'published' && brand.status !== 'published') {
      const r = await supabase.from('brands').update({ status: 'published' }).eq('id', brand.id);
      if (r.error) { toast('error', errorMessage(r.error)); return; }
    }
    toast('success', status === 'published' ? 'Vitrine et marque en ligne' : `Vitrine : ${storefrontStatusLabels[status]}`);
    void qc.invalidateQueries({ queryKey: ['sf-editor', brandId] });
  }

  async function importPhotos() {
    if (consentNote.trim().length < 5) { toast('error', 'Indiquez comment la marque a donné son accord.'); return; }
    setImporting(true);
    const { data, error } = await supabase.functions.invoke('import-images', { body: { brand_id: brand.id, consent_note: consentNote.trim() } });
    setImporting(false);
    if (error || data?.error) { toast('error', data?.error ?? errorMessage(error)); return; }
    toast('success', `${data.updated} photo(s) importée(s)${data.banner ? ', bannière comprise' : ''}`);
    setConsentNote('');
    void qc.invalidateQueries({ queryKey: ['sf-editor', brandId] });
  }

  const editor = (
    <div className="space-y-5">
      {isAdmin && (
        <div className="card p-4">
          <p className="font-semibold">Photos de la marque</p>
          {brand.photo_consent_at ? (
            <p className="mt-1 text-sm text-green-800">Accord reçu le {new Date(brand.photo_consent_at).toLocaleDateString('fr-FR')} ({brand.photo_consent_note}). Vous pouvez réimporter pour récupérer les nouvelles photos.</p>
          ) : (
            <p className="mt-1 text-sm text-ink-muted">Sans accord, la vitrine s'affiche avec les couleurs de la marque, sans photo. Dès que la marque dit oui, notez comment, puis importez.</p>
          )}
          <input className="input mt-3" placeholder="Accord reçu : ex. « E-mail du 02/12 de contact@marque.fr »" aria-label="Preuve de l'accord de la marque" value={consentNote} onChange={(e) => setConsentNote(e.target.value)} />
          <button className="btn-primary mt-2 w-full" disabled={importing} onClick={importPhotos}>{importing ? 'Import en cours…' : 'La marque a accepté : importer ses photos'}</button>
        </div>
      )}
      {isAdmin && <InstagramConsent brand={brand} onSaved={() => void qc.invalidateQueries({ queryKey: ['sf-editor', brandId] })} />}
      <div className="flex gap-1 rounded-full bg-pearl-200 p-1" role="tablist">
        {([['look', 'Apparence'], ['sections', 'Sections'], ['seo', 'Référencement']] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={`flex-1 rounded-full py-2 text-sm ${tab === k ? 'bg-pearl-50 font-semibold' : 'text-ink-muted'}`} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>

      {tab === 'look' && (
        <div className="space-y-6">
          <div>
            <p className="label">Modèle de mise en page</p>
            <div className="grid grid-cols-2 gap-2">
              {templates.map((t) => (
                <button key={t.key} className={`rounded-xl border p-3 text-left ${sf.template === t.key ? 'border-ink ring-1 ring-ink' : 'border-pearl-300'}`} onClick={() => upd({ template: t.key })}>
                  <span className="block text-sm font-semibold">{t.label}</span><span className="text-xs text-ink-muted">{t.desc}</span>
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="label mb-0">Couleurs de la marque</p>
              {brand.logo_path && <button className="btn-ghost px-3 text-xs" onClick={async () => {
                try { setPalette(await paletteFromImage(supabase.storage.from('media').getPublicUrl(brand.logo_path!).data.publicUrl)); } catch { toast('error', 'Impossible de lire les couleurs du logo.'); }
              }}>Extraire du logo</button>}
            </div>
            {palette.length > 0 && <div className="mb-3 flex gap-2">{palette.map((c) => <span key={c} className="h-8 w-8 rounded-lg border border-pearl-300" style={{ background: c }} title={c} />)}<span className="self-center text-xs text-ink-muted">Couleurs détectées dans le logo : choisissez-les dans les menus « Logo ».</span></div>}
            <div className="space-y-2">
              {colorFields.map(([k, l]) => (
                <div key={k} className="flex items-center gap-2">
                  <input type="color" aria-label={l} className="h-10 w-12 rounded-lg border border-pearl-300" value={sf[k] as string} onChange={(e) => upd({ [k]: e.target.value.toUpperCase() } as Partial<Storefront>)} />
                  <span className="w-24 text-sm">{l}</span>
                  <input className="input font-mono" value={sf[k] as string} onChange={(e) => upd({ [k]: e.target.value } as Partial<Storefront>)} aria-label={`${l} (hexadécimal)`} />
                  {palette.length > 0 && <select className="input max-w-[90px]" aria-label={`Choisir dans la palette pour ${l}`} value="" onChange={(e) => e.target.value && upd({ [k]: e.target.value } as Partial<Storefront>)}><option value="">Logo</option>{palette.map((c) => <option key={c} value={c}>{c}</option>)}</select>}
                </div>
              ))}
            </div>
            <p className={`mt-2 text-xs ${contrastOk ? 'text-green-800' : 'text-amber-800'}`}>{contrastOk ? 'Contraste texte et fond conforme (lisible).' : 'Contraste insuffisant : le site choisira automatiquement un texte noir ou blanc lisible.'}</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label" htmlFor="fh">Police des titres</label>
              <select id="fh" className="input" value={sf.font_heading} onChange={(e) => upd({ font_heading: e.target.value })}>{['anton', 'bebas', 'archivo_black', 'unbounded', 'syne', 'space_grotesk', 'fraunces', 'playfair', 'dm_serif', 'cormorant', 'inter', 'manrope'].map((f) => <option key={f} value={f}>{FONT_MAP[f].family.split(',')[0].replace(/'/g, '')}</option>)}</select></div>
            <div><label className="label" htmlFor="fb">Police du texte</label>
              <select id="fb" className="input" value={sf.font_body} onChange={(e) => upd({ font_body: e.target.value })}>{['inter', 'manrope', 'lora', 'dm_sans', 'work_sans'].map((f) => <option key={f} value={f}>{FONT_MAP[f].family.split(',')[0].replace(/'/g, '')}</option>)}</select></div>
          </div>
        </div>
      )}

      {tab === 'sections' && (
        <div className="space-y-3">
          {sections.map((s, i) => (
            <div key={s.id} className={`rounded-xl border border-pearl-300 bg-white p-3 ${s.is_visible ? '' : 'opacity-60'}`}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex-1 text-sm font-semibold">{sectionLabels[s.type]}</span>
                <button className="btn-ghost h-9 min-h-0 px-2" aria-label="Monter" disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                <button className="btn-ghost h-9 min-h-0 px-2" aria-label="Descendre" disabled={i === sections.length - 1} onClick={() => move(i, 1)}>↓</button>
                <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={s.is_visible} onChange={(e) => updSection(s.id, { is_visible: e.target.checked })} />Visible</label>
                <button className="btn-ghost h-9 min-h-0 px-2 text-red-700" aria-label="Supprimer la section" onClick={() => { setSections(sections.filter((x) => x.id !== s.id)); if (!s.id.startsWith('new-')) setRemoved([...removed, s.id]); setDirty(true); }}>✕</button>
              </div>
              {s.type !== 'hero' && <input className="input mt-2" placeholder="Titre de la section" value={s.title ?? ''} onChange={(e) => updSection(s.id, { title: e.target.value })} />}
              <div className="mt-2"><SectionContentEditor s={s} brandId={brand.id} onChange={(content) => updSection(s.id, { content })} /></div>
            </div>
          ))}
          <select className="input" value="" aria-label="Ajouter une section" onChange={(e) => {
            const type = e.target.value as SectionType; if (!type) return;
            setSections([...sections, { id: `new-${crypto.randomUUID()}`, storefront_id: sf.id, type, title: null, content: {}, position: sections.length + 1, is_visible: true }]); setDirty(true);
          }}>
            <option value="">+ Ajouter une section…</option>
            {(Object.keys(sectionLabels) as SectionType[]).map((t) => <option key={t} value={t}>{sectionLabels[t]}</option>)}
          </select>
        </div>
      )}

      {tab === 'seo' && (
        <div className="space-y-3">
          <div><label className="label" htmlFor="st">Titre pour Google</label><input id="st" className="input" maxLength={70} value={sf.seo_title ?? ''} onChange={(e) => upd({ seo_title: e.target.value })} /><p className="mt-1 text-xs text-ink-muted">{(sf.seo_title ?? '').length}/60 caractères conseillés</p></div>
          <div><label className="label" htmlFor="sd">Description pour Google</label><textarea id="sd" className="input py-3" rows={3} maxLength={200} value={sf.seo_description ?? ''} onChange={(e) => upd({ seo_description: e.target.value })} /><p className="mt-1 text-xs text-ink-muted">{(sf.seo_description ?? '').length}/155 caractères conseillés</p></div>
        </div>
      )}
    </div>
  );

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/admin/marques" className="text-sm text-ink-muted hover:underline">← Marques</Link>
          <h1 className="font-display text-3xl">Vitrine : {brand.name}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
            <Badge tone={sf.status === 'published' ? 'good' : sf.status === 'pending_review' ? 'warn' : 'neutral'}>{storefrontStatusLabels[sf.status]}</Badge>
            {brand.status !== 'published' && <Badge tone="warn">Marque en brouillon</Badge>}
            {dirty && <span className="text-amber-800">Modifications non enregistrées</span>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {(sf.status === 'preparing' || sf.status === 'suspended') && <button className="btn-outline" onClick={() => setStatus('pending_review')}>Soumettre à validation</button>}
          {isAdmin && sf.status !== 'published' && sf.status !== 'archived' && <button className="btn-outline" onClick={() => setConfirm('published')}>Valider et mettre en ligne</button>}
          {isAdmin && sf.status === 'published' && <button className="btn-outline" onClick={() => setConfirm('suspended')}>Suspendre</button>}
          {sf.status !== 'archived' && <button className="btn-ghost" onClick={() => setConfirm('archived')}>Archiver</button>}
          {sf.status === 'archived' && <button className="btn-ghost" onClick={() => setStatus('preparing')}>Remettre en préparation</button>}
          {sf.status === 'published' && brand.status === 'published' && <a className="btn-ghost" href={`/marques/${brand.slug}`} target="_blank" rel="noopener">Voir en ligne</a>}
          <button className="btn-primary" disabled={!dirty || saving} onClick={save}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
        </div>
      </div>
      <div className="mb-4 flex gap-1 rounded-full bg-pearl-200 p-1 lg:hidden">
        <button className={`flex-1 rounded-full py-2 text-sm ${mobileView === 'edit' ? 'bg-pearl-50 font-semibold' : ''}`} onClick={() => setMobileView('edit')}>Réglages</button>
        <button className={`flex-1 rounded-full py-2 text-sm ${mobileView === 'preview' ? 'bg-pearl-50 font-semibold' : ''}`} onClick={() => setMobileView('preview')}>Aperçu</button>
      </div>
      <div className="grid gap-6 lg:grid-cols-[400px_1fr]">
        <div className={mobileView === 'preview' ? 'hidden lg:block' : ''}>{editor}</div>
        <div className={`${mobileView === 'edit' ? 'hidden lg:block' : ''}`}>
          <p className="eyebrow mb-2">Aperçu en direct (les produits en brouillon apparaissent ici, pas en ligne)</p>
          <div className="max-h-[80vh] overflow-y-auto rounded-card border border-pearl-300"><StorefrontView data={previewData} preview /></div>
        </div>
      </div>
      <ConfirmDialog open={!!confirm} title="Confirmer" message={confirm === 'published' ? 'La vitrine sera visible publiquement (si la marque est publiée). Cette validation est enregistrée à votre nom.' : confirm === 'suspended' ? 'La vitrine sera retirée du site immédiatement.' : 'La vitrine sera archivée et retirée du site.'}
        onConfirm={() => confirm && setStatus(confirm)} onCancel={() => setConfirm(null)} />
    </div>
  );
}


/** Accord Instagram : distinct de l'accord « photos de la boutique ». Sans lui, aucune photo Instagram ne peut être ajoutée. */
function InstagramConsent({ brand, onSaved }: { brand: { id: string; instagram_consent_at?: string | null; instagram_consent_note?: string | null }; onSaved: () => void }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  async function save(on: boolean) {
    if (on && note.trim().length < 5) { toast('error', 'Indiquez comment la marque a donné son accord (message, date).'); return; }
    setBusy(true);
    const { error } = await supabase.from('brands').update(on ? { instagram_consent_at: new Date().toISOString().slice(0, 10), instagram_consent_note: note.trim() } : { instagram_consent_at: null }).eq('id', brand.id);
    setBusy(false);
    if (error) { toast('error', errorMessage(error)); return; }
    toast('success', on ? 'Accord Instagram enregistré' : 'Accord Instagram retiré : ses photos Instagram ne s’affichent plus');
    setNote(''); onSaved();
  }
  return (
    <div className="card p-4">
      <p className="font-semibold">Photos Instagram de la marque</p>
      {brand.instagram_consent_at ? (
        <>
          <p className="mt-1 text-sm text-green-800">Accord reçu le {new Date(brand.instagram_consent_at).toLocaleDateString('fr-FR')} ({brand.instagram_consent_note}). Ajoutez les photos depuis l’onglet Photos de chaque pièce.</p>
          <button className="btn-ghost mt-2 w-full" disabled={busy} onClick={() => save(false)}>Retirer l’accord Instagram</button>
        </>
      ) : (
        <>
          <p className="mt-1 text-sm text-ink-muted">Rien n’est récupéré automatiquement sur Instagram. Quand la marque accepte par écrit, notez comment ici : vous pourrez alors ajouter ses photos à la main, pièce par pièce.</p>
          <input className="input mt-3" placeholder="Ex. « Message Instagram du 27/12, @marque : OK avec crédit »" aria-label="Preuve de l'accord Instagram" value={note} onChange={(e) => setNote(e.target.value)} />
          <button className="btn-primary mt-2 w-full" disabled={busy} onClick={() => save(true)}>La marque accepte ses photos Instagram</button>
        </>
      )}
    </div>
  );
}
