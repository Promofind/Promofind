import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './auth';
import { supabase, errorMessage } from '../lib/supabase';
import { Logo, Spinner } from '../components/ui';
import CrudPage from './Crud';
import { brandsConfig, campaignsConfig, homeBlocksConfig, linksConfig, offersConfig, partnershipsConfig, programsConfig, promotionsConfig, revenueConfig, sectorsConfig, tiktokConfig } from './configs';
import Dashboard from './pages/Dashboard';
import StorefrontEditor from './pages/StorefrontEditor';
import ProductsAdmin from './pages/ProductsAdmin';
import Verifications from './pages/Verifications';
import FeaturedAdmin from './pages/FeaturedAdmin';
import HomeAdmin from './pages/HomeAdmin';
import Requests from './pages/Requests';
import Conversions from './pages/Conversions';
import Finance from './pages/Finance';
import Stats from './pages/Stats';
import Invoices from './pages/Invoices';
import Settings from './pages/Settings';
import BrandReports from './pages/BrandReports';
import Users from './pages/Users';
import Logs from './pages/Logs';
import FeedImport from './pages/FeedImport';
import GalleryImport from './pages/GalleryImport';
import PinStudio from './pages/PinStudio';

function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const { refresh } = useAuth();
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) { setError('Identifiants incorrects.'); return; }
    await refresh(); navigate('/admin');
  }
  async function reset() {
    if (!email) { setError('Saisissez votre e-mail, puis cliquez à nouveau.'); return; }
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/admin/nouveau-mot-de-passe` });
    if (error) setError(errorMessage(error)); else setInfo('Si ce compte existe, un e-mail de réinitialisation vient d’être envoyé.');
  }
  return (
    <div className="flex min-h-screen items-center justify-center px-5">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4 p-7">
        <Logo />
        <h1 className="font-display text-2xl">Administration</h1>
        <div><label className="label" htmlFor="email">E-mail</label><input id="email" type="email" autoComplete="username" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
        <div><label className="label" htmlFor="pw">Mot de passe</label><input id="pw" type="password" autoComplete="current-password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
        {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
        {info && <p className="text-sm text-green-800">{info}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Connexion…' : 'Se connecter'}</button>
        <button type="button" className="w-full text-sm underline" onClick={reset}>Mot de passe oublié</button>
      </form>
    </div>
  );
}

function NewPassword() {
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState('');
  const navigate = useNavigate();
  return (
    <div className="flex min-h-screen items-center justify-center px-5">
      <form className="card w-full max-w-sm space-y-4 p-7" onSubmit={async (e) => {
        e.preventDefault();
        if (pw.length < 10) { setMsg('10 caractères minimum.'); return; }
        const { error } = await supabase.auth.updateUser({ password: pw });
        if (error) setMsg(errorMessage(error)); else navigate('/admin');
      }}>
        <h1 className="font-display text-2xl">Nouveau mot de passe</h1>
        <input type="password" className="input" aria-label="Nouveau mot de passe" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        {msg && <p className="text-sm text-red-700">{msg}</p>}
        <button className="btn-primary w-full">Enregistrer</button>
      </form>
    </div>
  );
}

const sections: { title: string; adminOnly?: boolean; items: { to: string; label: string; adminOnly?: boolean }[] }[] = [
  { title: 'Pilotage', items: [{ to: '/admin', label: 'Tableau de bord' }, { to: '/admin/demandes', label: 'Demandes des marques' }] },
  { title: 'Marques', items: [{ to: '/admin/marques', label: 'Marques indépendantes' }, { to: '/admin/enseignes', label: 'Grandes enseignes' }, { to: '/admin/secteurs', label: 'Secteurs' }] },
  { title: 'Catalogue', items: [{ to: '/admin/produits', label: 'Produits' }, { to: '/admin/verifications', label: 'Vérification des prix' }, { to: '/admin/galeries', label: 'Galeries photo' }, { to: '/admin/promotions', label: 'Promotions' }, { to: '/admin/import', label: 'Import depuis un flux', adminOnly: true }] },
  { title: 'Éditorial', items: [{ to: '/admin/pepites', label: 'Pépites' }, { to: '/admin/tiktok', label: 'Vu sur TikTok' }, { to: '/admin/epingles', label: 'Épingles Pinterest' }, { to: '/admin/accueil', label: 'Accueil' }] },
  { title: 'Commercial', adminOnly: true, items: [{ to: '/admin/partenariats', label: 'Partenariats' }, { to: '/admin/formules', label: 'Formules' }, { to: '/admin/publicites', label: 'Publicités' }, { to: '/admin/programmes', label: 'Programmes d’affiliation' }, { to: '/admin/liens', label: 'Liens affiliés' }] },
  { title: 'Revenus', adminOnly: true, items: [{ to: '/admin/finances', label: 'Tableau financier' }, { to: '/admin/conversions', label: 'Conversions' }, { to: '/admin/revenus', label: 'Revenus encaissés' }, { to: '/admin/factures', label: 'Factures' }, { to: '/admin/parametres', label: 'Paramètres de l’entreprise' }] },
  { title: 'Suivi', items: [{ to: '/admin/statistiques', label: 'Statistiques' }, { to: '/admin/rapports', label: 'Rapports pour les marques' }, { to: '/admin/utilisateurs', label: 'Utilisateurs', adminOnly: true }, { to: '/admin/journal', label: 'Journal et erreurs', adminOnly: true }] },
];

function Shell({ children }: { children: ReactNode }) {
  const { isAdmin, session } = useAuth();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const pending = useQuery({ queryKey: ['pending-requests'], queryFn: async () => (await supabase.from('brand_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending')).count ?? 0 });
  const nav = (
    <nav className="space-y-6" aria-label="Navigation administration" onClick={() => setOpen(false)}>
      {sections.filter((s) => !s.adminOnly || isAdmin).map((s) => (
        <div key={s.title}>
          <p className="eyebrow mb-2 px-3">{s.title}</p>
          {s.items.filter((i) => !i.adminOnly || isAdmin).map((i) => (
            <NavLink key={i.to} to={i.to} end={i.to === '/admin'} className={({ isActive }) => `flex min-h-[40px] items-center justify-between rounded-xl px-3 text-sm ${isActive ? 'bg-pearl-200 font-semibold' : 'hover:bg-pearl-200/60'}`}>
              {i.label}
              {i.to === '/admin/demandes' && pending.data ? <span className="rounded-full bg-ink px-2 text-xs text-onink">{pending.data}</span> : null}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );
  return (
    <div className="min-h-screen md:flex">
      <aside className="hidden w-64 shrink-0 border-r border-pearl-200 bg-pearl-50 p-5 md:block">
        <Link to="/admin"><Logo /></Link>
        <div className="mt-8">{nav}</div>
      </aside>
      <div className="flex-1">
        <header className="flex items-center justify-between gap-3 border-b border-pearl-200 bg-pearl-50 px-4 py-3 md:px-8">
          <button className="btn-ghost md:hidden" onClick={() => setOpen(true)} aria-label="Ouvrir le menu">☰ Menu</button>
          <span className="hidden text-sm text-ink-muted md:block">{session?.user.email}{isAdmin ? ' · administrateur' : ' · éditeur'}</span>
          <div className="flex gap-2">
            <Link to="/" className="btn-ghost" target="_blank">Voir le site</Link>
            <button className="btn-outline" onClick={() => supabase.auth.signOut()}>Déconnexion</button>
          </div>
        </header>
        <main className="px-4 py-6 md:px-8 md:py-8" key={location.pathname}>{children}</main>
      </div>
      {open && (
        <div className="fixed inset-0 z-50 bg-ink/40 md:hidden" onClick={() => setOpen(false)}>
          <div className="h-full w-72 overflow-y-auto bg-pearl-50 p-5" onClick={(e) => e.stopPropagation()}><Logo /><div className="mt-6">{nav}</div></div>
        </div>
      )}
    </div>
  );
}

function AdminOnly({ children }: { children: ReactNode }) {
  const { isAdmin } = useAuth();
  return isAdmin ? <>{children}</> : <p className="card p-6">Cette rubrique est réservée aux administrateurs.</p>;
}

function Guarded() {
  const { loading, session, isStaff } = useAuth();
  if (loading) return <Spinner />;
  if (!session) return <Navigate to="/admin/connexion" replace />;
  if (!isStaff) return (
    <div className="flex min-h-screen items-center justify-center px-5"><div className="card max-w-md p-7 text-center">
      <p className="font-display text-2xl">Accès non autorisé</p><p className="mt-2 text-sm text-ink-muted">Ce compte n'a pas de rôle dans l'administration. Un administrateur doit vous l'attribuer.</p>
      <button className="btn-outline mt-5" onClick={() => supabase.auth.signOut()}>Se déconnecter</button></div></div>
  );
  return (
    <Shell>
      <Routes>
        <Route index element={<Dashboard />} />
        <Route path="demandes" element={<Requests />} />
        <Route path="marques" element={<CrudPage config={brandsConfig('independent')} />} />
        <Route path="enseignes" element={<CrudPage config={brandsConfig('retailer')} />} />
        <Route path="vitrines/:brandId" element={<StorefrontEditor />} />
        <Route path="secteurs" element={<CrudPage config={sectorsConfig} />} />
        <Route path="produits" element={<ProductsAdmin />} />
        <Route path="verifications" element={<Verifications />} />
        <Route path="promotions" element={<CrudPage config={promotionsConfig} />} />
        <Route path="import" element={<AdminOnly><FeedImport /></AdminOnly>} />
        <Route path="pepites" element={<FeaturedAdmin />} />
        <Route path="tiktok" element={<CrudPage config={tiktokConfig} />} />
        <Route path="epingles" element={<PinStudio />} />
          <Route path="galeries" element={<GalleryImport />} />
        <Route path="accueil" element={<HomeAdmin />} />
        <Route path="accueil/textes" element={<CrudPage config={homeBlocksConfig} />} />
        <Route path="partenariats" element={<AdminOnly><CrudPage config={partnershipsConfig} /></AdminOnly>} />
        <Route path="formules" element={<AdminOnly><CrudPage config={offersConfig} /></AdminOnly>} />
        <Route path="publicites" element={<AdminOnly><CrudPage config={campaignsConfig} /></AdminOnly>} />
        <Route path="programmes" element={<AdminOnly><CrudPage config={programsConfig} /></AdminOnly>} />
        <Route path="liens" element={<AdminOnly><CrudPage config={linksConfig} /></AdminOnly>} />
        <Route path="finances" element={<AdminOnly><Finance /></AdminOnly>} />
        <Route path="conversions" element={<AdminOnly><Conversions /></AdminOnly>} />
        <Route path="revenus" element={<AdminOnly><CrudPage config={revenueConfig} /></AdminOnly>} />
        <Route path="statistiques" element={<Stats />} />
        <Route path="rapports" element={<BrandReports />} />
        <Route path="factures" element={<AdminOnly><Invoices /></AdminOnly>} />
        <Route path="parametres" element={<AdminOnly><Settings /></AdminOnly>} />
        <Route path="utilisateurs" element={<AdminOnly><Users /></AdminOnly>} />
        <Route path="journal" element={<AdminOnly><Logs /></AdminOnly>} />
        <Route path="*" element={<p className="card p-6">Rubrique introuvable.</p>} />
      </Routes>
    </Shell>
  );
}

export default function AdminApp() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="connexion" element={<Login />} />
        <Route path="nouveau-mot-de-passe" element={<NewPassword />} />
        <Route path="*" element={<Guarded />} />
      </Routes>
    </AuthProvider>
  );
}
