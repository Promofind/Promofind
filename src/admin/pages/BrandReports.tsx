/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { supabase } from '../../lib/supabase';
import { EmptyState, Spinner } from '../../components/ui';

const monthStart = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;

export default function BrandReports() {
  const [brandId, setBrandId] = useState('');
  const [month, setMonth] = useState(monthStart().slice(0, 7));
  const brands = useQuery({ queryKey: ['report-brands'], queryFn: async () => (await supabase.from('brands').select('id, name').order('name')).data ?? [] });
  const report = useQuery({
    queryKey: ['brand-report', brandId, month], enabled: !!brandId,
    queryFn: async () => {
      const [days, top] = await Promise.all([
        supabase.rpc('brand_monthly_report', { _brand: brandId, _month: `${month}-01` }),
        supabase.rpc('brand_top_products', { _brand: brandId, _month: `${month}-01` }),
      ]);
      if (days.error) throw days.error;
      return { days: (days.data ?? []) as any[], top: (top.data ?? []) as any[] };
    },
  });
  const brand: any = (brands.data ?? []).find((b: any) => b.id === brandId);
  const d = report.data?.days ?? [];
  const sum = (k: string) => d.reduce((s, r) => s + Number(r[k] ?? 0), 0);
  const label = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(new Date(`${month}-01`));

  return (
    <div>
      <div className="no-print">
        <h1 className="font-display text-4xl">Rapports pour les marques</h1>
        <p className="mt-1 max-w-2xl text-sm text-ink-muted">Un rapport mensuel par marque, à envoyer en PDF ou à proposer dans une offre payante. Chiffres réels et anonymes : aucune donnée personnelle de visiteur.</p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <select className="input sm:max-w-xs" aria-label="Marque" value={brandId} onChange={(e) => setBrandId(e.target.value)}>
            <option value="">Choisir une marque…</option>{(brands.data ?? []).map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <input type="month" className="input sm:max-w-[200px]" aria-label="Mois" value={month} onChange={(e) => setMonth(e.target.value)} />
          {brandId && <button className="btn-primary" onClick={() => window.print()}>Imprimer / PDF</button>}
        </div>
      </div>
      {!brandId ? <div className="mt-8"><EmptyState title="Choisissez une marque et un mois" /></div> : report.isLoading ? <Spinner /> : (
        <div className="print-sheet mt-8 bg-white p-8 shadow-soft sm:p-10">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#555]">Rapport PromoFind</p>
          <h2 className="mt-1 text-3xl font-extrabold">{brand?.name}</h2>
          <p className="text-[#555]">{label}</p>
          <div className="mt-6 grid grid-cols-3 gap-3">
            {[['Vues de la vitrine', sum('storefront_views')], ['Vues des produits', sum('product_views')], ['Visites envoyées vers votre boutique', sum('outbound_clicks')]].map(([l, n]) => (
              <div key={l as string} className="rounded-xl bg-[#F4F4F4] p-4"><p className="text-3xl font-extrabold">{n as number}</p><p className="text-sm text-[#444]">{l}</p></div>
            ))}
          </div>
          <div className="mt-6 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.map((r) => ({ ...r, j: new Date(r.day).getDate() }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" vertical={false} />
                <XAxis dataKey="j" tick={{ fontSize: 11 }} /><YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={30} />
                <Tooltip />
                <Bar dataKey="storefront_views" name="Vues vitrine" fill="#2C2C2E" />
                <Bar dataKey="outbound_clicks" name="Visites boutique" fill="#8E8E93" />
              </BarChart>
            </ResponsiveContainer>
          </div>
          {report.data!.top.length > 0 && (
            <table className="mt-6 w-full text-sm">
              <thead><tr className="border-b-2 border-black text-left"><th className="py-2">Produits les plus consultés</th><th className="py-2 text-right">Vues</th><th className="py-2 text-right">Visites boutique</th></tr></thead>
              <tbody>{report.data!.top.map((t: any, i: number) => <tr key={i} className="border-b border-[#DDD]"><td className="py-2">{t.product_name}</td><td className="py-2 text-right">{t.views}</td><td className="py-2 text-right">{t.clicks}</td></tr>)}</tbody>
            </table>
          )}
          <p className="mt-6 text-xs text-[#666]">Données mesurées par PromoFind, sans cookie ni donnée personnelle. Une « visite boutique » correspond à un clic depuis PromoFind vers votre site.</p>
        </div>
      )}
    </div>
  );
}
