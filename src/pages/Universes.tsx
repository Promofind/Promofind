import { Link } from 'react-router-dom';
import { PageHeader, useDocumentMeta } from '../components/ui';
import { UNIVERSES } from '../lib/universes';

/** Tous les univers : on explore, on ne choisit pas un « style » avant de voir les vêtements */
export default function Universes() {
  useDocumentMeta('Les univers', 'Workwear, maille, techwear, minimal, graphique, rétro, streetwear : explore des styles que tu ne connais pas encore.');
  return (
    <div className="container-pf py-12 sm:py-16">
      <PageHeader title="Les univers">Des styles que tu ne connais peut-être pas encore. Ouvre-en un au hasard.</PageHeader>
      <div className="mt-10 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {UNIVERSES.map((u) => (
          <Link key={u.slug} to={`/univers/${u.slug}`} className="flex aspect-[4/3] flex-col justify-end rounded-2xl p-4 transition hover:-translate-y-0.5 sm:p-5" style={{ background: u.bg, color: u.fg }}>
            <span className="font-display text-2xl font-extrabold leading-none sm:text-3xl">{u.label}</span>
            <span className="mt-1.5 text-xs opacity-80">{u.blurb}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
