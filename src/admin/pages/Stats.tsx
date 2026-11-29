/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { EmptyState, Spinner } from '../../components/ui';
import { formatDateTime } from '../../lib/format';
import { useAuth } from '../auth';

function exportCsv(name: string, rows: any[]) {
  if (!rows.length) return;
  const head = Object.keys(rows[0]);
  const blob = new Blob([[head.join(';'), ...rows.map((r) => head.map((h) => String(r[h] ?? '')).join(';'))].join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${name}.csv`; a.click();
}

function Table({ rows, cols }: { rows: any[]; cols: [string, string][] }) {
  const [sort, setSort] = useState(cols[1]?.[0] ?? cols[0][0]);
  const sorted = [...rows].sort((a, b) => Number(b[sort] ?? 0) - Number(a[sort] ?? 0) || String(a[cols[0][0]]).localeCompare(String(b[cols[0][0]])));
  if (rows.length === 0) return <EmptyState title="Les statistiques apparaîtront dès les premières visites" />;
  return (
    <div className="overflow-x-auto rounded-card border border-pearl-200 bg-pearl-50">
      <table className="w-full text-sm">
        <thead><tr className="text-left text-ink-muted">{cols.map(([k, l]) => <th key={k} className="px-4 py-2 font-medium"><button className="underline-offset-2 hover:underline" onClick={() => setSort(k)}>{l}{sort === k ? ' ↓' : ''}</button></th>)}</tr></thead>
        <tbody>{sorted.map((r, i) => <tr key={i} className="border-t border-pearl-200">{cols.map(([k]) => <td key={k} className="px-4 py-2">{k.endsWith('_at') ? formatDateTime(r[k]) : String(r[k] ?? '')}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export default function Stats() {
  const { isAdmin } = useAuth();
  const brands = useQuery({ queryKey: ['stats-brands'], queryFn: async () => (await supabase.from('stats_by_brand').select('*')).data ?? [] });
  const featured = useQuery({ queryKey: ['stats-featured'], queryFn: async () => (await supabase.from('stats_featured').select('*')).data ?? [] });
  const campaigns = useQuery({ queryKey: ['stats-campaigns'], enabled: isAdmin, queryFn: async () => (await supabase.from('stats_campaigns').select('*')).data ?? [] });
  if (brands.isLoading) return <Spinner />;
  return (
    <div className="space-y-10">
      <div>
        <div className="mb-3 flex items-end justify-between"><h1 className="font-display text-4xl">Statistiques</h1><button className="btn-outline" onClick={() => exportCsv('statistiques-marques', brands.data ?? [])}>Exporter</button></div>
        <p className="mb-4 text-sm text-ink-muted">30 derniers jours. Les clics sortants ne sont visibles que par les administrateurs.</p>
        <Table rows={brands.data ?? []} cols={[['name', 'Marque'], ['storefront_views_30d', 'Vues vitrine'], ['product_views_30d', 'Vues produits'], ['outbound_clicks_30d', 'Clics sortants'], ['confirmed_conversions', 'Ventes confirmées']]} />
      </div>
      <div>
        <h2 className="mb-3 font-display text-2xl">Pépites</h2>
        <Table rows={featured.data ?? []} cols={[['product_name', 'Produit'], ['views', 'Affichages'], ['clicks', 'Clics'], ['starts_at', 'Début'], ['ends_at', 'Fin']]} />
      </div>
      {isAdmin && (
        <div>
          <h2 className="mb-3 font-display text-2xl">Campagnes publicitaires</h2>
          <Table rows={campaigns.data ?? []} cols={[['name', 'Campagne'], ['impressions', 'Affichages'], ['clicks', 'Clics'], ['status', 'Statut'], ['ends_at', 'Fin']]} />
        </div>
      )}
    </div>
  );
}
