import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { supabase, errorMessage } from '../lib/supabase';
import { useDocumentMeta } from '../components/ui';

const schema = z.object({
  brand_name: z.string().trim().min(2, 'Indiquez le nom de la marque').max(120),
  website_url: z.string().trim().url('Adresse du site invalide').refine((v) => /^https?:\/\//.test(v), 'Le lien doit commencer par https://'),
  instagram: z.string().trim().max(120).optional(),
  sector_text: z.string().trim().max(120).optional(),
  description: z.string().trim().min(30, 'Décrivez votre marque en 30 caractères minimum').max(2000),
  contact_name: z.string().trim().min(2, 'Indiquez votre nom').max(120),
  contact_email: z.string().trim().email('Adresse e-mail invalide'),
  contact_phone: z.string().trim().max(30).optional(),
  message: z.string().trim().max(2000).optional(),
  consent: z.literal(true, { message: 'Votre accord est nécessaire pour traiter la demande' }),
});

const offerLabels: Record<string, string> = {
  storefront: 'Vitrine de présentation', home_feature: "Mise en avant sur la page d'accueil", product_feature: 'Mise en avant de produits',
  campaign: 'Campagne promotionnelle', custom: 'Partenariat commercial personnalisé',
};

export default function Partners() {
  useDocumentMeta('Vous êtes une marque ?', 'Présentez votre marque indépendante à PromoFind et obtenez une vitrine à votre image.');
  const started = useRef(Date.now());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [serverError, setServerError] = useState('');
  const offers = useQuery({ queryKey: ['offers'], queryFn: async () => (await supabase.from('commercial_offers').select('*').eq('is_active', true)).data ?? [] });

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    if (fd.get('website_confirm')) return; // piège anti-robot
    if (Date.now() - started.current < 3000) { setServerError('Merci de patienter quelques secondes avant d’envoyer.'); return; }
    const raw = Object.fromEntries(['brand_name', 'website_url', 'instagram', 'sector_text', 'description', 'contact_name', 'contact_email', 'contact_phone', 'message'].map((k) => [k, String(fd.get(k) ?? '')]));
    const parsed = schema.safeParse({ ...raw, consent: fd.get('consent') === 'on' });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      parsed.error.issues.forEach((i) => { errs[String(i.path[0])] = i.message; });
      setErrors(errs); return;
    }
    setErrors({}); setStatus('sending'); setServerError('');
    const v = parsed.data;
    const { error } = await supabase.from('brand_requests').insert({
      ...v, instagram: v.instagram || null, sector_text: v.sector_text || null, contact_phone: v.contact_phone || null, message: v.message || null,
    });
    if (error) { setStatus('error'); setServerError(errorMessage(error)); return; }
    setStatus('sent'); (e.target as HTMLFormElement).reset();
  }

  const field = (name: string, label: string, props: Record<string, unknown> = {}, textarea = false) => (
    <div>
      <label htmlFor={name} className="label">{label}</label>
      {textarea ? <textarea id={name} name={name} rows={4} className="input py-3" aria-invalid={!!errors[name]} {...props} /> :
        <input id={name} name={name} className="input" aria-invalid={!!errors[name]} {...props} />}
      {errors[name] && <p className="mt-1 text-sm text-red-700">{errors[name]}</p>}
    </div>
  );

  return (
    <div className="container-pf py-12 sm:py-16">
      <div className="grid gap-12 lg:grid-cols-[1fr_1.1fr]">
        <div>
          <h1 className="font-display text-[2.75rem] font-extrabold leading-[1.02] tracking-tight sm:text-6xl">Votre marque mérite une vitrine à sa hauteur</h1>
          <p className="mt-5 text-lg leading-relaxed text-ink-soft">PromoFind fait découvrir des marques indépendantes à travers des vitrines qui respectent leur identité : vos couleurs, vos photos, votre histoire.</p>
          <ul className="mt-8 space-y-4 text-ink-soft">
            <li><strong className="text-ink">Une vitrine à votre image.</strong> Mise en page adaptée à votre univers, validée avec vous avant publication.</li>
            <li><strong className="text-ink">Vos produits et promotions.</strong> Affichés avec des prix vérifiés, et un lien direct vers votre boutique officielle.</li>
            <li><strong className="text-ink">Aucune vente sur PromoFind.</strong> Les visiteurs achètent chez vous.</li>
            <li><strong className="text-ink">Des critères clairs.</strong> Marque indépendante, produits réels et disponibles, informations vérifiables.</li>
          </ul>
          <div className="card mt-10 p-6">
            <h2 className="font-display text-xl">Formules</h2>
            {offers.data && offers.data.length > 0 ? (
              <ul className="mt-3 space-y-2">{offers.data.map((o: { id: string; kind: string; name: string; description: string | null }) => <li key={o.id}><strong>{o.name}</strong>{o.description ? ` : ${o.description}` : ''}</li>)}</ul>
            ) : (
              <>
                <p className="mt-2 text-sm text-ink-soft">Les formules commerciales sont en cours de définition et seront présentées ici dès qu'elles seront disponibles :</p>
                <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink-soft">{Object.values(offerLabels).map((l) => <li key={l}>{l}</li>)}</ul>
                <p className="mt-3 text-sm text-ink-soft">Aucun paiement n'est demandé à ce stade.</p>
              </>
            )}
          </div>
        </div>

        <div className="card p-6 sm:p-8">
          {status === 'sent' ? (
            <div className="py-10 text-center" role="status">
              <p className="font-display text-3xl">Demande bien reçue</p>
              <p className="mt-3 text-ink-soft">Merci. Nous étudions chaque marque avec attention et revenons vers vous par e-mail.</p>
              <button className="btn-outline mt-6" onClick={() => setStatus('idle')}>Envoyer une autre demande</button>
            </div>
          ) : (
            <form onSubmit={submit} noValidate className="space-y-4">
              <h2 className="font-display text-2xl">Présentez-nous votre marque</h2>
              {field('brand_name', 'Nom de la marque *', { required: true, autoComplete: 'organization' })}
              {field('website_url', 'Site internet *', { required: true, type: 'url', placeholder: 'https://', inputMode: 'url' })}
              <div className="grid gap-4 sm:grid-cols-2">
                {field('instagram', 'Instagram', { placeholder: '@votremarque' })}
                {field('sector_text', 'Secteur', { placeholder: 'Vêtements, bijoux…' })}
              </div>
              {field('description', 'Votre marque en quelques lignes *', { required: true }, true)}
              <div className="grid gap-4 sm:grid-cols-2">
                {field('contact_name', 'Votre nom *', { required: true, autoComplete: 'name' })}
                {field('contact_email', 'E-mail *', { required: true, type: 'email', autoComplete: 'email' })}
              </div>
              {field('contact_phone', 'Téléphone', { type: 'tel', autoComplete: 'tel' })}
              {field('message', 'Ce que vous attendez d’un partenariat', {}, true)}
              <div className="hidden" aria-hidden="true"><label>Ne pas remplir<input name="website_confirm" tabIndex={-1} autoComplete="off" /></label></div>
              <label className="flex items-start gap-3 text-sm text-ink-soft">
                <input type="checkbox" name="consent" className="mt-0.5 h-5 w-5 shrink-0" />
                <span>J'accepte que PromoFind utilise ces informations pour étudier ma demande et me recontacter. <Link to="/confidentialite" className="underline">Politique de confidentialité</Link></span>
              </label>
              {errors.consent && <p className="text-sm text-red-700">{errors.consent}</p>}
              {serverError && <p className="text-sm text-red-700" role="alert">{serverError}</p>}
              <button className="btn-primary w-full" disabled={status === 'sending'}>{status === 'sending' ? 'Envoi en cours…' : 'Envoyer ma demande'}</button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
