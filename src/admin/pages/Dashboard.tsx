import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { Spinner } from '../../components/ui';
import { useAuth } from '../auth';

async function count(table: string, filters: [string, string][] = [], op: 'eq' | 'in' = 'eq') {
  let q = supabase.from(table).select('id', { count: 'exact', head: true });
  filters.forEach(([k, v]) => { q = op === 'in' ? q.in(k, v.split(',')) : q.eq(k, v); });
  const { count: c } = await q;
  return c ?? 0;
}

export default function Dashboard() {
  const { isAdmin } = useAuth();
  const q = useQuery({
    queryKey: ['dashboard'],
    queryFn: async () => {
      const [brands, sfPublished, sfPending, products, toVerify, errors, promos, requests, featured, errorLogs] = await Promise.all([
        count('brands', [['status', 'published']]),
        count('storefronts', [['status', 'published']]),
        count('storefronts', [['status', 'pending_review']]),
        count('products', [['status', 'published']]),
        count('products', [['verification_status', 'to_verify']]),
        count('products', [['verification_status', 'source_error']]),
        count('active_promotions'),
        count('brand_requests', [['status', 'pending']]),
        count('active_featured'),
        isAdmin ? count('error_logs', [['resolved', 'false']]) : Promise.resolve(0),
      ]);
      return { brands, sfPublished, sfPending, products, toVerify, errors, promos, requests, featured, errorLogs };
    },
  });
  if (q.isLoading || !q.data) return <Spinner />;
  const d = q.data;
  const tiles: [string, number, string][] = [
    ['Marques publiées', d.brands, '/admin/marques'], ['Vitrines publiées', d.sfPublished, '/admin/marques'], ['Produits publiés', d.products, '/admin/produits'],
    ['Promotions actives', d.promos, '/admin/promotions'], ['Pépites en ligne', d.featured, '/admin/pepites'],
  ];
  const tasks: [string, number, string][] = [
    ['Vitrines à valider', d.sfPending, '/admin/marques'], ['Demandes de marques en attente', d.requests, '/admin/demandes'],
    ['Prix à vérifier', d.toVerify, '/admin/verifications'], ['Prix en erreur de source', d.errors, '/admin/verifications'],
    ...(isAdmin ? [['Erreurs techniques non traitées', d.errorLogs, '/admin/journal'] as [string, number, string]] : []),
  ];
  return (
    <div>
      <h1 className="font-display text-4xl">Tableau de bord</h1>
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {tiles.map(([l, n, to]) => <Link key={l} to={to} className="card p-5"><p className="text-3xl font-semibold">{n}</p><p className="mt-1 text-sm text-ink-muted">{l}</p></Link>)}
      </div>
      <h2 className="mt-10 font-display text-2xl">À traiter</h2>
      <div className="mt-4 space-y-2">
        {tasks.map(([l, n, to]) => (
          <Link key={l} to={to} className="card flex min-h-[56px] items-center justify-between px-5">
            <span>{l}</span><span className={`rounded-full px-3 py-0.5 text-sm font-semibold ${n > 0 ? 'bg-ink text-pearl-50' : 'bg-pearl-200 text-ink-muted'}`}>{n}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
