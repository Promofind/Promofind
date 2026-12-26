import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import { PageLoading, Spinner } from './components/ui';
import Home from './pages/Home';
const Brands = lazy(() => import('./pages/Brands'));
const Storefront = lazy(() => import('./pages/Storefront'));
const Product = lazy(() => import('./pages/Product'));
const Classics = lazy(() => import('./pages/Classics'));
const Explorer = lazy(() => import('./pages/Explorer'));
const Favorites = lazy(() => import('./pages/Favorites'));
const Pepites = lazy(() => import('./pages/Pepites'));
const Boutique = lazy(() => import('./pages/Boutique'));
const Promotions = lazy(() => import('./pages/Promotions'));
const Search = lazy(() => import('./pages/Search'));
const Partners = lazy(() => import('./pages/Partners'));
const Legal = lazy(() => import('./pages/Legal'));
const Universe = lazy(() => import('./pages/Universe'));
const TikTok = lazy(() => import('./pages/TikTok'));
const Universes = lazy(() => import('./pages/Universes'));
import NotFound from './pages/NotFound';

// L'administration est chargée à part : elle n'alourdit pas le site public
const AdminApp = lazy(() => import('./admin/AdminApp'));

export default function App() {
  return (
    <Routes>
      <Route path="/admin/*" element={<Suspense fallback={<Spinner />}><AdminApp /></Suspense>} />
      <Route element={<Suspense fallback={<PageLoading />}><Layout /></Suspense>}>
        <Route index element={<Home />} />
        <Route path="marques" element={<Brands />} />
        <Route path="marques/:slug" element={<Storefront />} />
        <Route path="marques/:brandSlug/:slug" element={<Product kind="independent" />} />
        <Route path="classiques" element={<Classics />} />
        <Route path="classiques/:brandSlug/:slug" element={<Product kind="retailer" />} />
        <Route path="boutique" element={<Boutique />} />
        <Route path="explorer" element={<Explorer />} />
        <Route path="favoris" element={<Favorites />} />
        <Route path="pepites" element={<Pepites />} />
        <Route path="promotions" element={<Promotions />} />
        <Route path="recherche" element={<Search />} />
        <Route path="partenaires" element={<Partners />} />
        <Route path="univers" element={<Universes />} />
        <Route path="univers/:slug" element={<Universe />} />
        <Route path="vu-sur-tiktok" element={<TikTok />} />
        {['a-propos', 'mentions-legales', 'confidentialite', 'cookies', 'cgu'].map((p) => <Route key={p} path={p} element={<Legal page={p} />} />)}
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
