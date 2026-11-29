/* eslint-disable @typescript-eslint/no-explicit-any */
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { supabase } from '../../lib/supabase';
import { Spinner } from '../../components/ui';
import { formatPrice } from '../../lib/format';

export default function Finance() {
  const q = useQuery({ queryKey: ['finance'], queryFn: async () => { const r = await supabase.from('finance_monthly').select('*'); if (r.error) throw r.error; return r.data as any[]; } });
  if (q.isLoading || !q.data) return <Spinner />;
  const rows = q.data.map((r) => ({
    ...r, label: new Intl.DateTimeFormat('fr-FR', { month: 'short', year: '2-digit' }).format(new Date(r.month)),
    affiliate_paid: Number(r.affiliate_paid), partnership_paid: Number(r.partnership_paid), advertising_paid: Number(r.advertising_paid), other_paid: Number(r.other_paid),
    commissions_pending: Number(r.commissions_pending), commissions_approved: Number(r.commissions_approved),
  }));
  const sum = (k: string) => rows.reduce((s, r) => s + Number(r[k] ?? 0), 0);
  const totalPaid = sum('affiliate_paid') + sum('partnership_paid') + sum('advertising_paid') + sum('other_paid');
  const cur = rows[rows.length - 1] ?? {};
  const tiles: [string, string, string][] = [
    ['Clics affiliés (12 mois)', String(sum('affiliate_clicks')), 'Un clic n’est pas une vente'],
    ['Conversions confirmées (12 mois)', String(sum('confirmed_conversions')), 'Ventes validées par les réseaux'],
    ['Commissions en attente', formatPrice(sum('commissions_pending')), 'Non encaissées, peuvent être refusées'],
    ['Commissions validées non payées', formatPrice(sum('commissions_approved')), 'Non encaissées à ce jour'],
    ['Commissions payées', formatPrice(sum('affiliate_paid')), 'Encaissé'],
    ['Revenus des partenariats', formatPrice(sum('partnership_paid')), 'Encaissé'],
    ['Revenus publicitaires', formatPrice(sum('advertising_paid')), 'Encaissé'],
    ['Revenus totaux confirmés (12 mois)', formatPrice(totalPaid), `Dont ce mois-ci : ${formatPrice(Number(cur.affiliate_paid ?? 0) + Number(cur.partnership_paid ?? 0) + Number(cur.advertising_paid ?? 0) + Number(cur.other_paid ?? 0))}`],
  ];
  const exportCsv = () => {
    const head = ['mois', 'clics_affilies', 'conversions_confirmees', 'commissions_en_attente', 'commissions_validees', 'affiliation_encaisse', 'partenariats_encaisse', 'publicite_encaisse', 'autres_encaisse'];
    const lines = rows.map((r) => [r.month, r.affiliate_clicks, r.confirmed_conversions, r.commissions_pending, r.commissions_approved, r.affiliate_paid, r.partnership_paid, r.advertising_paid, r.other_paid].join(';'));
    const blob = new Blob([[head.join(';'), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'promofind-revenus.csv'; a.click();
  };
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="font-display text-4xl">Tableau financier</h1><p className="mt-1 text-sm text-ink-muted">Seuls les paiements enregistrés dans « Revenus encaissés » comptent comme revenus.</p></div>
        <button className="btn-outline" onClick={exportCsv}>Exporter en CSV</button>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map(([l, v, h]) => <div key={l} className="card p-5"><p className="text-sm text-ink-muted">{l}</p><p className="mt-1 text-2xl font-semibold">{v}</p><p className="mt-1 text-xs text-ink-muted">{h}</p></div>)}
      </div>
      <div className="card mt-8 p-5">
        <p className="mb-4 font-medium">Revenus encaissés par mois et par source</p>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E1" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 12 }} /><YAxis tick={{ fontSize: 12 }} unit=" €" width={60} />
              <Tooltip formatter={(v) => formatPrice(Number(v))} />
              <Legend />
              <Bar dataKey="affiliate_paid" name="Affiliation" stackId="a" fill="#1B1B1A" />
              <Bar dataKey="partnership_paid" name="Partenariats" stackId="a" fill="#5E6B5A" />
              <Bar dataKey="advertising_paid" name="Publicité" stackId="a" fill="#A8A49C" />
              <Bar dataKey="other_paid" name="Autres" stackId="a" fill="#D6D3CD" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div className="card mt-6 p-5">
        <p className="mb-4 font-medium">Commissions non encaissées par mois</p>
        <div className="h-60">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E1" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 12 }} /><YAxis tick={{ fontSize: 12 }} unit=" €" width={60} />
              <Tooltip formatter={(v) => formatPrice(Number(v))} /><Legend />
              <Bar dataKey="commissions_pending" name="En attente" fill="#D6D3CD" />
              <Bar dataKey="commissions_approved" name="Validées, non payées" fill="#5E6B5A" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
