import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchCampaigns } from '../lib/queries';
import { outboundUrl, trackEvent } from '../lib/track';
import { SmartImage } from './ui';

/** Emplacement publicitaire discret. N'affiche rien si aucune campagne active. Toujours signalé « Sponsorisé ». */
export default function Sponsored({ placement }: { placement: string }) {
  const { data } = useQuery({ queryKey: ['campaign', placement], queryFn: () => fetchCampaigns(placement) });
  const c = data?.[0];
  useEffect(() => { if (c) trackEvent('campaign_impression', { campaign_id: c.id }); }, [c]);
  if (!c) return null;
  return (
    <aside className="card flex flex-col gap-4 overflow-hidden p-5 sm:flex-row sm:items-center" aria-label="Contenu sponsorisé">
      {c.image_path && <SmartImage path={c.image_path} alt="" className="h-28 w-full rounded-xl sm:w-44" />}
      <div className="flex-1">
        <p className="eyebrow">Sponsorisé · {c.advertiser_name}</p>
        <p className="mt-1 font-display text-xl">{c.title}</p>
        {c.body && <p className="mt-1 text-sm text-ink-muted">{c.body}</p>}
      </div>
      <a href={outboundUrl({ campaign_id: c.id })} rel="sponsored noopener" target="_blank" className="btn-outline">Découvrir</a>
    </aside>
  );
}
