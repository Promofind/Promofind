import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useMatch, useNavigate } from 'react-router-dom';
import { Logo, PageLoading } from './ui';
import { forgetFirstPage } from '../lib/ssr';
import { supabaseConfigured } from '../lib/supabase';
import { trackPageView } from '../lib/track';
import { FollowButtons } from './Social';


const nav = [
  { to: '/explorer', label: 'Explorer' },
  { to: '/univers', label: 'Univers' },
  { to: '/marques', label: 'Vitrines' },
  { to: '/boutique', label: 'Boutique' },
  { to: '/pepites', label: 'Pépites' },
  { to: '/vu-sur-tiktok', label: 'Vu sur TikTok' },
  { to: '/classiques', label: 'Classiques' },
  { to: '/promotions', label: 'Promotions' },
];


const I = { stroke: 'currentColor', fill: 'none', strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const TABS: { to: string; label: string; icon: ReactNode; end?: boolean }[] = [
  { to: '/', label: 'Accueil', end: true, icon: <svg width="22" height="22" viewBox="0 0 24 24" {...I} aria-hidden="true"><path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z" /></svg> },
  { to: '/marques', label: 'Vitrines', icon: <svg width="22" height="22" viewBox="0 0 24 24" {...I} aria-hidden="true"><path d="M4 9h16l-1.2-4.2A1 1 0 0 0 17.84 4H6.16a1 1 0 0 0-.96.8z" /><path d="M5 9v11h14V9" /><path d="M10 20v-5h4v5" /></svg> },
  { to: '/boutique', label: 'Boutique', icon: <svg width="22" height="22" viewBox="0 0 24 24" {...I} aria-hidden="true"><path d="M6 7h12l1 14H5z" /><path d="M9 10V6a3 3 0 0 1 6 0v4" /></svg> },
  { to: '/explorer', label: 'Explorer', icon: <svg width="22" height="22" viewBox="0 0 24 24" {...I} aria-hidden="true"><rect x="4" y="4" width="7" height="9.5" rx="1.5" /><rect x="4" y="16.5" width="7" height="3.5" rx="1.2" /><rect x="14" y="4" width="6" height="4.5" rx="1.2" /><rect x="14" y="11.5" width="6" height="8.5" rx="1.5" /></svg> },
  { to: '/univers', label: 'Univers', icon: <svg width="22" height="22" viewBox="0 0 24 24" {...I} aria-hidden="true"><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.4 2.3 3.6 5.1 3.6 8.5s-1.2 6.2-3.6 8.5c-2.4-2.3-3.6-5.1-3.6-8.5s1.2-6.2 3.6-8.5z" /></svg> },
];

const MENU = [
  { to: '/', label: 'Accueil', hint: 'Découvrir' },
  { to: '/explorer', label: 'Explorer', hint: 'Toutes les pièces, mélangées' },
  { to: '/univers', label: 'Univers', hint: 'Des styles à explorer' },
  { to: '/boutique', label: 'Boutique', hint: 'Une boutique par écran' },
  { to: '/pepites', label: 'Pépites', hint: 'Nos coups de cœur' },
  { to: '/vu-sur-tiktok', label: 'Vu sur TikTok', hint: 'Les pièces de nos vidéos' },
  { to: '/classiques', label: 'Classiques', hint: 'Les grandes enseignes' },
  { to: '/promotions', label: 'Promotions', hint: 'Prix vérifiés' },
];

/** Menu plein écran : le rideau s'ouvre depuis le bouton, les rayons montent un par un. */
function MenuOverlay({ onClose }: { onClose: () => void }) {
  const location = useLocation();
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k); const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = prev; };
  }, [onClose]);
  return (
    <div className="menu-reveal fixed inset-0 z-[70] flex flex-col overflow-y-auto bg-[#111112] text-white" role="dialog" aria-modal="true" aria-label="Menu">
      <div aria-hidden="true" className="pointer-events-none absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full bg-[#FF3B3B] opacity-[0.12] blur-3xl" />
      <div className="container-pf relative flex h-16 shrink-0 items-center justify-between md:h-20">
        <Link to="/" onClick={onClose} aria-label="PromoFind, accueil"><Logo /></Link>
        <button onClick={onClose} aria-label="Fermer le menu" className="menu-close inline-flex h-11 items-center gap-3 rounded-full border border-white/20 pl-4 pr-3 text-sm font-semibold transition hover:bg-white hover:text-[#111]">
          <span className="hidden sm:inline">Fermer</span><span aria-hidden="true" className="text-lg leading-none">✕</span>
        </button>
      </div>
      <nav aria-label="Navigation principale" className="container-pf relative mt-4 flex-1 md:mt-10">
        <ul>
          {MENU.map((m, i) => {
            const on = m.to === '/' ? location.pathname === '/' : location.pathname.startsWith(m.to);
            return (
              <li key={m.to} className="menu-item border-b border-white/10" style={{ animationDelay: `${140 + i * 60}ms` }}>
                <Link to={m.to} onClick={onClose} className="group flex items-baseline gap-4 py-3.5 md:py-4">
                  <span className="w-7 text-[11px] font-semibold tabular-nums text-white/40">{String(i + 1).padStart(2, '0')}</span>
                  <span className={`font-display text-[2.6rem] font-extrabold leading-none tracking-tight transition-transform duration-500 ease-[cubic-bezier(.2,.7,.2,1)] group-hover:translate-x-3 sm:text-6xl md:text-7xl ${on ? 'text-white' : 'text-white/80 group-hover:text-white'}`}>{m.label}</span>
                  <span className={`h-2.5 w-2.5 shrink-0 self-center rounded-full bg-[#FF3B3B] transition ${on ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`} aria-hidden="true" />
                  <span className="ml-auto hidden text-sm text-white/45 sm:block">{m.hint}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="menu-item container-pf relative flex flex-col gap-4 py-8 sm:flex-row sm:items-center sm:justify-between" style={{ animationDelay: '560ms' }}>
        <div className="flex gap-5 text-sm text-white/60">
          <Link to="/favoris" onClick={onClose} className="hover:text-white">Mes favoris</Link>
          <Link to="/partenaires" onClick={onClose} className="hover:text-white">Vous êtes une marque ?</Link>
          <Link to="/a-propos" onClick={onClose} className="hover:text-white">Notre méthode</Link>
        </div>
        <FollowButtons />
      </div>
    </div>
  );
}

/** Barre d'onglets du bas, sur mobile : on change de rayon d'un pouce, depuis n'importe quelle page. */
function TabBar() {
  return (
    <nav aria-label="Onglets" className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#1E1E20]/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
      <ul className="mx-auto flex max-w-md items-stretch justify-between px-2">
        {TABS.map((t) => (
          <li key={t.to} className="flex-1">
            <NavLink to={t.to} end={t.end}
              className={({ isActive }) => `flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium transition ${isActive ? 'text-white' : 'text-white/55 hover:text-white/80'}`}>
              {({ isActive }) => (<>
                <span className={`relative transition ${isActive ? 'scale-105' : ''}`}>{t.icon}{isActive && <span className="absolute -right-1.5 -top-1 h-2 w-2 rounded-full bg-[#FF3B3B]" aria-hidden="true" />}</span>
                {t.label}
              </>)}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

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
  const isHome = location.pathname === '/';
  useEffect(() => { forgetFirstPage(location.pathname); setOpen(false); setSearchOpen(false); window.scrollTo(0, 0); trackPageView(); }, [location.pathname]);

  return (
    <div className={`flex min-h-screen flex-col ${immersive ? '' : 'pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0'}`}>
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
        <div className={`container-pf flex items-center justify-between gap-4 max-[359px]:gap-2 ${isHome ? 'h-[72px] md:h-24' : 'h-16 md:h-20'}`}>
          <Link to="/" aria-label="PromoFind, accueil"><Logo big={isHome} /></Link>
          <div className="flex items-center gap-1 sm:gap-2">
            <button className="btn-ghost h-11 w-11 px-0" onClick={() => setSearchOpen((v) => !v)} aria-label="Rechercher" aria-expanded={searchOpen}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            </button>
            <button onClick={() => setOpen(true)} aria-label="Ouvrir le menu" aria-expanded={open}
              className={`group relative inline-flex items-center gap-3 max-[359px]:!gap-2 max-[359px]:!px-3 rounded-full font-semibold transition ${isHome
                ? 'menu-glow h-12 bg-white pl-5 pr-4 text-[15px] max-[419px]:h-11 max-[419px]:gap-2.5 max-[419px]:pl-4 max-[419px]:pr-3 max-[419px]:text-sm text-[#111] shadow-[0_8px_30px_rgba(255,255,255,0.18)] hover:scale-[1.03]'
                : 'h-11 border border-white/25 pl-4 pr-3 text-sm text-white hover:border-white/50 hover:bg-white/5'}`}>
              <span>Menu</span>
              <span className="flex w-5 flex-col items-end gap-[5px]" aria-hidden="true">
                <span className="h-[2px] w-5 rounded bg-current transition-all group-hover:w-3" />
                <span className="h-[2px] w-3 rounded bg-current transition-all group-hover:w-5" />
              </span>
            </button>
          </div>
        </div>
        {searchOpen && <div className="container-pf pb-4"><SearchForm onDone={() => setSearchOpen(false)} /></div>}
      </header>

      {open && <MenuOverlay onClose={() => setOpen(false)} />}

      <main id="contenu" className={`flex-1 ${immersive ? 'animate-enter' : ''}`}><Suspense fallback={<PageLoading />}><Outlet /></Suspense></main>

      <footer className={`${immersive ? '' : 'mt-24'} border-t border-white/10 bg-black/20`}>
        <div className="container-pf grid gap-10 py-12 md:grid-cols-4">
          <div className="md:col-span-2">
            <Logo />
            <p className="mt-3 max-w-sm text-sm text-ink-muted">La mode ne s'arrête pas aux marques que tu connais. Des pièces de marques indépendantes, de tous les styles et de tous les pays, avec des prix vérifiés et datés.</p>
            <FollowButtons className="mt-5" />
          </div>
          <div className="text-sm">
            <p className="eyebrow mb-3">Découvrir</p>
            <ul className="space-y-2">
              {nav.map((n) => <li key={n.to}><Link to={n.to} className="hover:underline">{n.label}</Link></li>)}
              <li><Link to="/favoris" className="hover:underline">Mes favoris</Link></li>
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
      {!immersive && <TabBar />}
    </div>
  );
}
