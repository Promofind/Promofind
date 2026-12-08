import { Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useMatch, useNavigate } from 'react-router-dom';
import { Logo, Spinner } from './ui';
import { supabaseConfigured } from '../lib/supabase';
import { trackPageView } from '../lib/track';
import { FollowButtons } from './Social';

const RAYONS: [string, string][] = [
  ['Hoodies', 'hoodie'], ['Sweats', 'sweat'], ['T-shirts', 't-shirt'], ['Pantalons', 'pant'], ['Vestes', 'veste'], ['Mailles', 'knit'], ['Casquettes', 'casquette'],
];

const nav = [
  { to: '/marques', label: 'Vitrines' },
  { to: '/boutique', label: 'Boutique' },
  { to: '/pepites', label: 'Pépites' },
  { to: '/classiques', label: 'Classiques' },
  { to: '/promotions', label: 'Promotions' },
];

function SearchForm({ onDone }: { onDone?: () => void }) {
  const [q, setQ] = useState('');
  const navigate = useNavigate();
  return (
    <form role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) { navigate(`/recherche?q=${encodeURIComponent(q.trim())}`); onDone?.(); } }} className="flex w-full gap-2">
      <label htmlFor="global-search" className="sr-only">Rechercher une marque ou un produit</label>
      <input id="global-search" className="input rounded-full" placeholder="Une marque, un produit…" value={q} onChange={(e) => setQ(e.target.value)} />
      <button className="btn-primary px-4" aria-label="Lancer la recherche">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
      </button>
    </form>
  );
}

export default function Layout() {
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const location = useLocation();
  // Dans une vitrine, le site s'efface : on entre dans l'univers de la marque
  const immersive = !!useMatch('/marques/:slug') && location.pathname !== '/marques/';
  useEffect(() => { setOpen(false); setSearchOpen(false); window.scrollTo(0, 0); trackPageView(); }, [location.pathname]);

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-onink">Aller au contenu</a>
      {!supabaseConfigured && (
        <div className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">Configuration incomplète : renseignez VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY.</div>
      )}
      {immersive && (
        <Link to="/marques" className="fixed left-3 top-[6px] z-50 inline-flex h-11 items-center gap-2 rounded-full bg-black/55 px-4 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-black/75" aria-label="Retour à PromoFind">
          <span aria-hidden="true">←</span> PromoFind
        </Link>
      )}
      <header className={`sticky top-0 z-40 border-b border-white/10 bg-pearl/85 backdrop-blur ${immersive ? 'hidden' : ''}`}>
        <div className="container-pf flex h-16 items-center justify-between gap-4 md:h-20">
          <Link to="/" aria-label="PromoFind, accueil"><Logo /></Link>
          <nav className="hidden items-center gap-7 text-sm md:flex" aria-label="Navigation principale">
            {nav.map((n) => (
              <NavLink key={n.to} to={n.to} className={({ isActive }) => (isActive ? 'font-semibold' : 'text-ink-soft hover:text-ink')}>{n.label}</NavLink>
            ))}
            <NavLink to="/partenaires" className="text-ink-soft hover:text-ink">Vous êtes une marque ?</NavLink>
            <button className="btn-ghost h-11 w-11 px-0" onClick={() => setSearchOpen((v) => !v)} aria-label="Rechercher" aria-expanded={searchOpen}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            </button>
          </nav>
          <div className="flex items-center gap-1 md:hidden">
            <button className="btn-ghost h-11 w-11 px-0" onClick={() => setSearchOpen((v) => !v)} aria-label="Rechercher" aria-expanded={searchOpen}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            </button>
            <button className="btn-ghost h-11 w-11 px-0" onClick={() => setOpen(true)} aria-label="Ouvrir le menu" aria-expanded={open}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
            </button>
          </div>
        </div>
        {searchOpen && <div className="container-pf pb-4"><SearchForm onDone={() => setSearchOpen(false)} /></div>}
        {/* Bande des rayons, comme en boutique */}
        <nav aria-label="Rayons" className="bg-[#EDEDED] shadow-[0_10px_28px_rgba(0,0,0,0.45)]">
          <div className="no-scrollbar container-pf flex h-12 items-center gap-1 overflow-x-auto sm:justify-center sm:gap-2">
            {RAYONS.map(([label, q]) => (
              <Link key={q} to={`/recherche?q=${encodeURIComponent(q)}`}
                className={`shrink-0 rounded-full px-4 py-1.5 text-[13px] font-extrabold uppercase tracking-[0.12em] text-[#161616] transition hover:bg-black/10 ${new URLSearchParams(location.search).get('q') === q ? 'bg-black/10' : ''}`}>
                {label}
              </Link>
            ))}
            <span className="mx-1 h-5 w-px shrink-0 bg-black/20" aria-hidden="true" />
            <Link to="/#petits-prix" className="shrink-0 rounded-full bg-[#161616] px-4 py-1.5 text-[13px] font-extrabold uppercase tracking-[0.12em] text-white shadow-[0_4px_14px_rgba(0,0,0,0.35)]">Moins de 50 €</Link>
          </div>
        </nav>
      </header>

      {open && (
        <div className="fixed inset-0 z-50 bg-pearl md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="container-pf flex h-16 items-center justify-between">
            <Logo />
            <button className="btn-ghost h-11 w-11 px-0" onClick={() => setOpen(false)} aria-label="Fermer le menu">✕</button>
          </div>
          <nav className="container-pf mt-6 flex flex-col gap-1" aria-label="Navigation mobile">
            {[...nav, { to: '/partenaires', label: 'Vous êtes une marque ?' }, { to: '/a-propos', label: 'Notre méthode' }].map((n) => (
              <NavLink key={n.to} to={n.to} className="border-b border-pearl-200 py-4 font-display text-3xl">{n.label}</NavLink>
            ))}
          </nav>
        </div>
      )}

      <main id="contenu" className={`flex-1 ${immersive ? 'animate-enter' : ''}`}><Suspense fallback={<Spinner />}><Outlet /></Suspense></main>

      <footer className={`${immersive ? '' : 'mt-24'} border-t border-white/10 bg-black/20`}>
        <div className="container-pf grid gap-10 py-12 md:grid-cols-4">
          <div className="md:col-span-2">
            <Logo />
            <p className="mt-3 max-w-sm text-sm text-ink-muted">Les pépites au meilleur prix. Des marques indépendantes mises en lumière, des classiques retrouvés, des prix vérifiés et datés.</p>
            <FollowButtons className="mt-5" />
          </div>
          <div className="text-sm">
            <p className="eyebrow mb-3">Découvrir</p>
            <ul className="space-y-2">
              {nav.map((n) => <li key={n.to}><Link to={n.to} className="hover:underline">{n.label}</Link></li>)}
              <li><Link to="/partenaires" className="hover:underline">Vous êtes une marque ?</Link></li>
            </ul>
          </div>
          <div className="text-sm">
            <p className="eyebrow mb-3">Informations</p>
            <ul className="space-y-2">
              <li><Link to="/a-propos" className="hover:underline">Notre méthode de vérification</Link></li>
              <li><Link to="/mentions-legales" className="hover:underline">Mentions légales</Link></li>
              <li><Link to="/confidentialite" className="hover:underline">Confidentialité</Link></li>
              <li><Link to="/cookies" className="hover:underline">Cookies</Link></li>
              <li><Link to="/cgu" className="hover:underline">Conditions d'utilisation</Link></li>
            </ul>
          </div>
        </div>
        <div className="container-pf border-t border-white/10 py-6 text-xs leading-relaxed text-ink-muted">
          PromoFind ne vend aucun produit. Les prix sont relevés auprès des vendeurs et affichés avec leur date de vérification. Certains liens sont affiliés : PromoFind peut percevoir une commission, sans surcoût pour vous. Les contenus sponsorisés sont signalés comme tels.
        </div>
      </footer>
    </div>
  );
}
