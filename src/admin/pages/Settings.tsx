/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase, errorMessage } from '../../lib/supabase';
import { Spinner } from '../../components/ui';
import { useToast } from '../../components/toast';

const fields: [string, string, string?][] = [
  ['legal_name', 'Nom ou raison sociale *', 'Exemple : Prénom NOM (entrepreneur individuel) ou nom de la société'],
  ['trade_name', 'Nom commercial'],
  ['legal_form', 'Forme juridique', 'Entrepreneur individuel, EURL, SAS…'],
  ['siret', 'SIRET *'],
  ['vat_number', 'N° de TVA intracommunautaire', 'Laissez vide si vous n’êtes pas assujettie à la TVA'],
  ['vat_mention', 'Mention TVA', 'Micro-entreprise en franchise : « TVA non applicable, art. 293 B du CGI »'],
  ['address', 'Adresse *'],
  ['email', 'E-mail de facturation *'],
  ['phone', 'Téléphone'],
  ['iban', 'IBAN (affiché sur les factures pour le virement)'],
  ['bic', 'BIC'],
  ['payment_terms', 'Conditions de paiement'],
  ['late_penalty_mention', 'Mention pénalités de retard (obligatoire entre professionnels)'],
];

export default function Settings() {
  const toast = useToast();
  const q = useQuery({ queryKey: ['business-settings'], queryFn: async () => (await supabase.from('business_settings').select('*').eq('id', 1).single()).data });
  const [v, setV] = useState<any>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (q.data) setV(q.data); }, [q.data]);
  if (q.isLoading) return <Spinner />;
  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-4xl">Paramètres de l'entreprise</h1>
      <p className="mt-1 text-sm text-ink-muted">Ces informations apparaissent sur vos factures. Les champs marqués * sont des mentions obligatoires.</p>
      <form className="card mt-6 grid gap-4 p-6 sm:grid-cols-2" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true);
        const { id, updated_at, ...rest } = v; void id; void updated_at;
        const { error } = await supabase.from('business_settings').update(rest).eq('id', 1);
        setBusy(false);
        toast(error ? 'error' : 'success', error ? errorMessage(error) : 'Paramètres enregistrés');
      }}>
        {fields.map(([k, label, help]) => (
          <div key={k} className={k.includes('mention') || k === 'address' || k === 'payment_terms' ? 'sm:col-span-2' : ''}>
            <label className="label" htmlFor={k}>{label}</label>
            {k.includes('mention') || k === 'address' || k === 'payment_terms'
              ? <textarea id={k} className="input py-3" rows={k === 'late_penalty_mention' ? 3 : 2} value={v[k] ?? ''} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
              : <input id={k} className="input" value={v[k] ?? ''} onChange={(e) => setV({ ...v, [k]: e.target.value })} />}
            {help && <p className="mt-1 text-xs text-ink-muted">{help}</p>}
          </div>
        ))}
        <div className="flex justify-end sm:col-span-2"><button className="btn-primary" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button></div>
      </form>
    </div>
  );
}
