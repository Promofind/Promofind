import { Link } from 'react-router-dom';
import { useDocumentMeta } from '../components/ui';

export default function NotFound() {
  useDocumentMeta('Page introuvable');
  return (
    <div className="container-pf py-24 text-center">
      <p className="eyebrow">Erreur 404</p>
      <h1 className="mt-3 font-display text-5xl">Cette page n'existe pas</h1>
      <p className="mx-auto mt-4 max-w-md text-ink-muted">La vitrine ou le produit a peut-être été retiré, ou l'adresse contient une erreur.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link to="/" className="btn-primary">Retour à l'accueil</Link>
        <Link to="/marques" className="btn-outline">Voir les vitrines</Link>
      </div>
    </div>
  );
}
