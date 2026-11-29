/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase, errorMessage, mediaUrl } from '../lib/supabase';
import { ConfirmDialog, EmptyState, ErrorState, Modal, Spinner } from '../components/ui';
import { useToast } from '../components/toast';
import { slugify } from '../lib/format';
import { uploadImage } from './upload';
import { useAuth } from './auth';

export type Row = Record<string, any>;
export type FieldType = 'text' | 'textarea' | 'number' | 'boolean' | 'select' | 'relation' | 'date' | 'datetime' | 'url' | 'email' | 'color' | 'image' | 'slug' | 'json';

export interface Field {
  name: string; label: string; type: FieldType; required?: boolean; help?: string;
  options?: [string, string][];
  relation?: { table: string; label: string; filter?: Record<string, string>; order?: string };
  slugFrom?: string; imageFolder?: string; step?: string; hideInForm?: boolean; readOnlyOnEdit?: boolean;
  showIf?: (values: Row) => boolean;
}

export interface CrudConfig {
  table: string; title: string; singular: string; intro?: ReactNode;
  fields: Field[]; columns: { key: string; label: string; render?: (row: Row) => ReactNode }[];
  orderBy?: { column: string; ascending?: boolean }; select?: string; searchColumn?: string;
  filters?: { name: string; label: string; options: [string, string][] }[];
  defaults?: Row; deleteMode?: 'admin' | 'staff' | 'none'; createDisabled?: boolean;
  rowActions?: (row: Row, reload: () => void) => ReactNode;
  beforeSave?: (values: Row, isNew: boolean) => Row | Promise<Row>;
  afterSave?: (row: Row, isNew: boolean) => void | Promise<void>;
  deleteWarning?: (row: Row) => ReactNode;
}

const PAGE = 50;

function toInputValue(f: Field, v: any): any {
  if (v === null || v === undefined) return f.type === 'boolean' ? false : '';
  if (f.type === 'datetime') return String(v).slice(0, 16);
  if (f.type === 'date') return String(v).slice(0, 10);
  if (f.type === 'json') return typeof v === 'string' ? v : JSON.stringify(v, null, 2);
  return v;
}

function fromInputValue(f: Field, v: any): any {
  if (f.type === 'boolean') return Boolean(v);
  if (v === '' || v === undefined) return null;
  if (f.type === 'number') return Number(String(v).replace(',', '.'));
  if (f.type === 'datetime') return new Date(v).toISOString();
  if (f.type === 'json') { try { return JSON.parse(v); } catch { throw new Error(`${f.label} : format invalide`); } }
  return typeof v === 'string' ? v.trim() : v;
}

function RelationSelect({ f, value, onChange }: { f: Field; value: any; onChange: (v: any) => void }) {
  const q = useQuery({
    queryKey: ['rel', f.relation!.table, f.relation!.label, JSON.stringify(f.relation!.filter ?? {})],
    queryFn: async () => {
      let r = supabase.from(f.relation!.table).select(`id, ${f.relation!.label}`).order(f.relation!.order ?? f.relation!.label).limit(1000);
      Object.entries(f.relation!.filter ?? {}).forEach(([k, v]) => { r = r.eq(k, v); });
      const { data, error } = await r; if (error) throw error; return (data ?? []) as unknown as Row[];
    },
  });
  return (
    <select id={f.name} className="input" value={value ?? ''} onChange={(e) => onChange(e.target.value)} required={f.required}>
      <option value="">{q.isLoading ? 'Chargement…' : 'Aucun'}</option>
      {(q.data ?? []).map((o) => <option key={o.id} value={o.id}>{o[f.relation!.label]}</option>)}
    </select>
  );
}

function ImageInput({ f, value, onChange, brandId }: { f: Field; value: any; onChange: (v: any) => void; brandId?: string | null }) {
  const [file, setFile] = useState<File | null>(null);
  const [meta, setMeta] = useState({ alt: '', credit: '', license: '', sourceUrl: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const toast = useToast();
  return (
    <div className="space-y-2 rounded-xl border border-pearl-300 bg-white p-3">
      {value && <img src={mediaUrl(value) ?? ''} alt="" className="h-24 rounded-lg object-cover" />}
      <input type="file" accept="image/jpeg,image/png,image/webp,image/svg+xml" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm" />
      {file && (
        <div className="grid gap-2 sm:grid-cols-2">
          <input className="input" placeholder="Description de l'image" value={meta.alt} onChange={(e) => setMeta({ ...meta, alt: e.target.value })} />
          <input className="input" placeholder="Auteur / crédit photo *" value={meta.credit} onChange={(e) => setMeta({ ...meta, credit: e.target.value })} />
          <input className="input sm:col-span-2" placeholder="Autorisation (ex. fournie par la marque le 12/01) *" value={meta.license} onChange={(e) => setMeta({ ...meta, license: e.target.value })} />
          <input className="input sm:col-span-2" placeholder="Lien source (facultatif)" value={meta.sourceUrl} onChange={(e) => setMeta({ ...meta, sourceUrl: e.target.value })} />
          {err && <p className="text-sm text-red-700 sm:col-span-2">{err}</p>}
          <button type="button" className="btn-outline sm:col-span-2" disabled={busy} onClick={async () => {
            setBusy(true); setErr('');
            try { const p = await uploadImage(file, f.imageFolder ?? 'divers', { ...meta, brandId }); onChange(p); setFile(null); toast('success', 'Image envoyée'); }
            catch (e) { setErr(errorMessage(e)); } finally { setBusy(false); }
          }}>{busy ? 'Envoi…' : 'Envoyer cette image'}</button>
        </div>
      )}
      {value && <button type="button" className="text-sm underline" onClick={() => onChange(null)}>Retirer l'image</button>}
    </div>
  );
}

export function FieldInput({ f, values, setValue, isNew }: { f: Field; values: Row; setValue: (k: string, v: any) => void; isNew: boolean }) {
  const v = toInputValue(f, values[f.name]);
  const disabled = f.readOnlyOnEdit && !isNew;
  const common = { id: f.name, className: 'input', required: f.required, disabled };
  let input: ReactNode;
  switch (f.type) {
    case 'textarea': input = <textarea {...common} className="input py-3" rows={5} value={v} onChange={(e) => setValue(f.name, e.target.value)} />; break;
    case 'json': input = <textarea {...common} className="input py-3 font-mono text-xs" rows={6} value={v} onChange={(e) => setValue(f.name, e.target.value)} />; break;
    case 'boolean': input = <label className="flex min-h-[44px] items-center gap-3"><input type="checkbox" className="h-5 w-5" checked={Boolean(v)} disabled={disabled} onChange={(e) => setValue(f.name, e.target.checked)} />{f.help}</label>; break;
    case 'select': input = <select {...common} value={v} onChange={(e) => setValue(f.name, e.target.value)}>{!f.required && <option value="">Aucun</option>}{f.options!.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>; break;
    case 'relation': input = <RelationSelect f={f} value={v} onChange={(x) => setValue(f.name, x)} />; break;
    case 'color': input = <div className="flex gap-2"><input type="color" aria-label={f.label} className="h-11 w-14 rounded-lg border border-pearl-300" value={v || '#000000'} onChange={(e) => setValue(f.name, e.target.value.toUpperCase())} /><input {...common} value={v} onChange={(e) => setValue(f.name, e.target.value)} /></div>; break;
    case 'image': input = <ImageInput f={f} value={values[f.name]} onChange={(x) => setValue(f.name, x)} brandId={values.brand_id ?? (f.imageFolder?.startsWith('brands') ? values.id : null)} />; break;
    default: input = <input {...common} type={f.type === 'number' ? 'number' : f.type === 'datetime' ? 'datetime-local' : f.type === 'date' ? 'date' : f.type === 'url' ? 'url' : f.type === 'email' ? 'email' : 'text'}
      step={f.step ?? (f.type === 'number' ? 'any' : undefined)} value={v} onChange={(e) => setValue(f.name, e.target.value)} placeholder={f.type === 'url' ? 'https://' : undefined} />;
  }
  return (
    <div className={f.type === 'textarea' || f.type === 'image' || f.type === 'json' ? 'sm:col-span-2' : ''}>
      {f.type !== 'boolean' || !f.help ? <label htmlFor={f.name} className="label">{f.label}{f.required ? ' *' : ''}</label> : <span className="label">{f.label}</span>}
      {input}
      {f.help && f.type !== 'boolean' && <p className="mt-1 text-xs text-ink-muted">{f.help}</p>}
    </div>
  );
}

export function CrudForm({ config, row, onClose, onSaved }: { config: CrudConfig; row: Row | null; onClose: () => void; onSaved: () => void }) {
  const isNew = !row?.id;
  const [values, setValues] = useState<Row>(() => ({ ...(config.defaults ?? {}), ...(row ?? {}) }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const toast = useToast();
  const setValue = (k: string, v: any) => setValues((s) => {
    const n = { ...s, [k]: v };
    config.fields.filter((f) => f.type === 'slug' && f.slugFrom === k && isNew).forEach((f) => { n[f.name] = slugify(String(v ?? '')); });
    return n;
  });

  async function save() {
    setBusy(true); setError('');
    try {
      let payload: Row = {};
      for (const f of config.fields) {
        if (f.hideInForm || (f.readOnlyOnEdit && !isNew)) continue;
        if (f.showIf && !f.showIf(values)) { payload[f.name] = null; continue; }
        const val = fromInputValue(f, values[f.name]);
        if (f.required && (val === null || val === '')) throw new Error(`Le champ « ${f.label} » est obligatoire.`);
        payload[f.name] = val;
      }
      if (config.beforeSave) payload = await config.beforeSave(payload, isNew);
      const res = isNew
        ? await supabase.from(config.table).insert(payload).select().single()
        : await supabase.from(config.table).update(payload).eq('id', row!.id).select().single();
      if (res.error) throw res.error;
      if (config.afterSave) await config.afterSave(res.data as Row, isNew);
      toast('success', isNew ? `${config.singular} créé(e)` : 'Modifications enregistrées');
      onSaved();
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  }

  return (
    <Modal open title={isNew ? `Nouveau : ${config.singular}` : `Modifier : ${config.singular}`} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="grid gap-4 sm:grid-cols-2">
        {config.fields.filter((f) => !f.hideInForm && (!f.showIf || f.showIf(values))).map((f) => <FieldInput key={f.name} f={f} values={values} setValue={setValue} isNew={isNew} />)}
        {error && <p className="text-sm text-red-700 sm:col-span-2" role="alert">{error}</p>}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Annuler</button>
          <button className="btn-primary" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function CrudPage({ config }: { config: CrudConfig }) {
  const { isAdmin, isStaff } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<Row | null | undefined>(undefined);
  const [deleting, setDeleting] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);
  const key = useMemo(() => ['crud', config.table, page, search, JSON.stringify(filters)], [config.table, page, search, filters]);
  useEffect(() => setPage(0), [search, filters]);

  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      let r = supabase.from(config.table).select(config.select ?? '*', { count: 'exact' });
      if (search && config.searchColumn) r = r.ilike(config.searchColumn, `%${search}%`);
      Object.entries(filters).forEach(([k, v]) => { if (v) r = r.eq(k, v); });
      if (config.orderBy) r = r.order(config.orderBy.column, { ascending: config.orderBy.ascending ?? false, nullsFirst: false });
      const { data, error, count } = await r.range(page * PAGE, page * PAGE + PAGE - 1);
      if (error) throw error; return { rows: (data ?? []) as unknown as Row[], count: count ?? 0 };
    },
  });
  const reload = () => { void qc.invalidateQueries({ queryKey: ['crud', config.table] }); };
  const canDelete = config.deleteMode === 'none' ? false : config.deleteMode === 'staff' ? isStaff : isAdmin;

  async function doDelete() {
    if (!deleting) return;
    setBusy(true);
    const { error } = await supabase.from(config.table).delete().eq('id', deleting.id);
    setBusy(false);
    if (error) { toast('error', errorMessage(error)); return; }
    toast('success', 'Élément supprimé'); setDeleting(null); reload();
  }

  const pages = Math.ceil((q.data?.count ?? 0) / PAGE);
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="font-display text-3xl sm:text-4xl">{config.title}</h1>{config.intro && <div className="mt-1 max-w-2xl text-sm text-ink-muted">{config.intro}</div>}</div>
        {!config.createDisabled && <button className="btn-primary" onClick={() => setEditing(null)}>Ajouter</button>}
      </div>
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        {config.searchColumn && <input className="input sm:max-w-xs" placeholder="Rechercher" aria-label="Rechercher" value={search} onChange={(e) => setSearch(e.target.value)} />}
        {config.filters?.map((f) => (
          <select key={f.name} className="input sm:max-w-[220px]" aria-label={f.label} value={filters[f.name] ?? ''} onChange={(e) => setFilters({ ...filters, [f.name]: e.target.value })}>
            <option value="">{f.label} : tous</option>{f.options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        ))}
      </div>
      {q.isLoading ? <Spinner /> : q.error ? <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} /> : q.data!.rows.length === 0 ? <EmptyState title="Aucun élément pour le moment" /> : (
        <>
          <div className="hidden overflow-x-auto rounded-card border border-pearl-200 bg-pearl-50 md:block">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-pearl-200 text-left text-ink-muted">{config.columns.map((c) => <th key={c.key} className="px-4 py-3 font-medium">{c.label}</th>)}<th className="px-4 py-3" /></tr></thead>
              <tbody>
                {q.data!.rows.map((row) => (
                  <tr key={row.id} className="border-b border-pearl-200 last:border-0">
                    {config.columns.map((c) => <td key={c.key} className="px-4 py-3 align-top">{c.render ? c.render(row) : String(row[c.key] ?? '')}</td>)}
                    <td className="whitespace-nowrap px-4 py-2 text-right">
                      <div className="flex flex-wrap justify-end gap-1">
                        {config.rowActions?.(row, reload)}
                        <button className="btn-ghost px-3" onClick={() => setEditing(row)}>Modifier</button>
                        {canDelete && <button className="btn-ghost px-3 text-red-700" onClick={() => setDeleting(row)}>Supprimer</button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="space-y-3 md:hidden">
            {q.data!.rows.map((row) => (
              <div key={row.id} className="card p-4">
                {config.columns.map((c, i) => <div key={c.key} className={i === 0 ? 'font-medium' : 'mt-1 text-sm text-ink-soft'}>{i > 0 && <span className="text-ink-muted">{c.label} : </span>}{c.render ? c.render(row) : String(row[c.key] ?? '')}</div>)}
                <div className="mt-3 flex flex-wrap gap-2">
                  {config.rowActions?.(row, reload)}
                  <button className="btn-outline" onClick={() => setEditing(row)}>Modifier</button>
                  {canDelete && <button className="btn-ghost text-red-700" onClick={() => setDeleting(row)}>Supprimer</button>}
                </div>
              </div>
            ))}
          </div>
          {pages > 1 && (
            <div className="mt-4 flex items-center justify-center gap-2">
              <button className="btn-outline" disabled={page === 0} onClick={() => setPage(page - 1)}>Précédent</button>
              <span className="text-sm">Page {page + 1} / {pages}</span>
              <button className="btn-outline" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Suivant</button>
            </div>
          )}
        </>
      )}
      {editing !== undefined && <CrudForm config={config} row={editing} onClose={() => setEditing(undefined)} onSaved={() => { setEditing(undefined); reload(); }} />}
      <ConfirmDialog open={!!deleting} title="Confirmer la suppression" danger confirmLabel="Supprimer définitivement" busy={busy}
        message={<>{config.deleteWarning?.(deleting ?? {}) ?? <>Cet élément sera supprimé définitivement. Cette action est enregistrée dans le journal.</>}</>}
        onConfirm={doDelete} onCancel={() => setDeleting(null)} />
    </div>
  );
}

export const Badge = ({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'good' | 'warn' | 'bad' }) => (
  <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${tone === 'good' ? 'bg-green-100 text-green-900' : tone === 'warn' ? 'bg-amber-100 text-amber-900' : tone === 'bad' ? 'bg-red-100 text-red-900' : 'bg-pearl-200 text-ink-soft'}`}>{children}</span>
);
