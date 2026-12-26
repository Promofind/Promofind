import { ExploreGrid } from '../components/ExploreGrid';
import { useDocumentMeta } from '../components/ui';

export default function Explore() {
  useDocumentMeta('Explorer', 'Fais défiler des vêtements de marques que tu ne connais pas encore : streetwear, graphique, rétro, minimal, techwear. Chaque pièce mène à sa fiche, prix vérifié.');
  return (
    <div className="container-pf pb-16 pt-8 sm:pt-12">
      <header className="mb-6 sm:mb-8">
        <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-ink-muted">Découverte libre</p>
        <h1 className="mt-2 font-display text-4xl font-extrabold leading-none sm:text-6xl">Explorer</h1>
        <p className="mt-3 max-w-lg text-sm text-ink-soft sm:text-base">Fais défiler, garde ce qui te plaît d’un cœur. Chaque photo mène à la pièce.</p>
      </header>
      <ExploreGrid />
    </div>
  );
}
