/* eslint-disable @typescript-eslint/no-explicit-any */
import { Link } from 'react-router-dom';
import { Badge, type CrudConfig } from './Crud';
import { formatDate, formatDateTime, formatPrice, pubStatusLabels, storefrontStatusLabels, verifLabels } from '../lib/format';

const pubOptions: [string, string][] = Object.entries(pubStatusLabels);
const verifOptions: [string, string][] = Object.entries(verifLabels);
const verifTone = (s: string) => (s === 'verified' ? 'good' : s === 'to_verify' ? 'warn' : 'bad');
const pubTone = (s: string) => (s === 'published' ? 'good' : s === 'draft' ? 'warn' : 'neutral');

export const brandsConfig = (kind: 'independent' | 'retailer'): CrudConfig => ({
  table: 'brands',
  title: kind === 'independent' ? 'Marques indépendantes' : 'Grandes enseignes',
  singular: kind === 'independent' ? 'marque' : 'enseigne',
  intro: kind === 'independent'
    ? 'Chaque marque indépendante reçoit automatiquement une vitrine en préparation. Elle ne sera visible qu’une fois la marque publiée ET la vitrine validée par un administrateur.'
    : 'Les grandes enseignes alimentent le catalogue des classiques. Elles n’ont pas de vitrine personnalisée.',
  select: kind === 'independent' ? '*, storefronts(id, status)' : '*',
  orderBy: { column: 'created_at' }, searchColumn: 'name',
  filters: [{ name: 'status', label: 'Statut', options: pubOptions }],
  defaults: { kind, status: 'draft', social_links: {} },
  beforeSave: (v) => ({ ...v, kind }),
  fields: [
    { name: 'name', label: 'Nom', type: 'text', required: true },
    { name: 'slug', label: 'Adresse (URL)', type: 'slug', slugFrom: 'name', required: true, help: 'Lettres minuscules et tirets. Exemple : ma-marque' },
    { name: 'tagline', label: 'Phrase d’accroche', type: 'text' },
    { name: 'website_url', label: 'Site officiel', type: 'url' },
    { name: 'description', label: 'Présentation courte', type: 'textarea' },
    ...(kind === 'independent' ? [{ name: 'story', label: 'Histoire et identité', type: 'textarea' as const, help: 'Séparez les paragraphes par une ligne vide.' }] : []),
    { name: 'logo_path', label: 'Logo', type: 'image', imageFolder: 'brands/logos' },
    ...(kind === 'independent' ? [{ name: 'banner_path', label: 'Bannière', type: 'image' as const, imageFolder: 'brands/banners' }] : []),
    { name: 'social_links', label: 'Réseaux sociaux', type: 'json', help: 'Format : {"instagram": "https://instagram.com/...", "tiktok": "https://..."}' },
    { name: 'status', label: 'Statut de la marque', type: 'select', required: true, options: pubOptions },
    ...(kind === 'independent' ? [
      { name: 'is_featured', label: 'Mise en avant', type: 'boolean' as const, help: 'Afficher parmi les vitrines sélectionnées de l’accueil' },
      { name: 'is_new', label: 'Nouveauté', type: 'boolean' as const, help: 'Afficher dans « Nouvelles vitrines »' },
    ] : []),
  ],
  columns: [
    { key: 'name', label: 'Nom' },
    { key: 'status', label: 'Marque', render: (r) => <Badge tone={pubTone(r.status)}>{pubStatusLabels[r.status]}</Badge> },
    ...(kind === 'independent' ? [{ key: 'storefront', label: 'Vitrine', render: (r: any) => <Badge tone={r.storefronts?.status === 'published' ? 'good' : r.storefronts?.status === 'pending_review' ? 'warn' : 'neutral'}>{storefrontStatusLabels[r.storefronts?.status ?? 'preparing']}</Badge> }] : []),
    { key: 'is_featured', label: 'En avant', render: (r) => (r.is_featured ? 'Oui' : '') },
  ],
  rowActions: kind === 'independent' ? (r) => <Link className="btn-outline px-3" to={`/admin/vitrines/${r.id}`}>Vitrine</Link> : undefined,
  deleteWarning: (r) => <>La marque <strong>{r.name}</strong> sera supprimée avec sa vitrine, ses produits et ses promotions. Préférez l'archivage si vous voulez garder l'historique.</>,
});

export const productsConfig: CrudConfig = {
  table: 'products', title: 'Produits', singular: 'produit',
  intro: 'Le prix affiché se met à jour uniquement par une vérification (automatique ou manuelle avec preuve). Le prix barré est calculé par la base, jamais saisi.',
  select: '*, brands(name, kind)', orderBy: { column: 'created_at' }, searchColumn: 'name',
  filters: [
    { name: 'status', label: 'Publication', options: pubOptions },
    { name: 'verification_status', label: 'Vérification', options: verifOptions },
    { name: 'source_kind', label: 'Source', options: [['affiliate_feed', 'Flux affilié'], ['brand_feed', 'Flux de la marque'], ['shopify', 'Boutique Shopify'], ['manual', 'Contrôle manuel']] },
  ],
  defaults: { status: 'draft', currency: 'EUR', source_kind: 'manual', check_interval_minutes: 1440, is_new: false },
  fields: [
    { name: 'brand_id', label: 'Marque ou enseigne', type: 'relation', required: true, relation: { table: 'brands', label: 'name' } },
    { name: 'sector_id', label: 'Secteur', type: 'relation', relation: { table: 'sectors', label: 'name', order: 'position' } },
    { name: 'name', label: 'Nom du produit', type: 'text', required: true },
    { name: 'slug', label: 'Adresse (URL)', type: 'slug', slugFrom: 'name', required: true },
    { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'product_url', label: 'Lien vers le produit chez le vendeur', type: 'url', required: true },
    { name: 'image_path', label: 'Photo (envoyée)', type: 'image', imageFolder: 'products' },
    { name: 'image_url', label: 'Ou photo hébergée par le vendeur / le réseau', type: 'url', help: 'Uniquement si son utilisation est autorisée (flux d’affiliation par exemple).' },
    { name: 'image_credit', label: 'Crédit photo', type: 'text' },
    { name: 'currency', label: 'Devise', type: 'select', required: true, options: [['EUR', 'Euro'], ['GBP', 'Livre sterling'], ['USD', 'Dollar US'], ['CHF', 'Franc suisse']] },
    { name: 'source_kind', label: 'Source du prix', type: 'select', required: true, options: [['manual', 'Contrôle manuel'], ['affiliate_feed', 'Flux d’un réseau d’affiliation'], ['brand_feed', 'Flux fourni par la marque (CSV)'], ['shopify', 'Boutique Shopify de la marque']] },
    { name: 'program_id', label: 'Programme / flux', type: 'relation', relation: { table: 'affiliate_programs', label: 'name' }, showIf: (v) => v.source_kind === 'affiliate_feed' || v.source_kind === 'brand_feed' },
    { name: 'external_id', label: 'Identifiant du produit dans la source', type: 'text', help: 'Flux : identifiant produit du flux. Shopify : le « handle » du produit (fin de son adresse).', showIf: (v) => v.source_kind !== 'manual' },
    { name: 'source_config', label: 'Réglages de la source', type: 'json', help: 'Shopify : {"store": "https://boutique.com"}', showIf: (v) => v.source_kind === 'shopify' },
    { name: 'check_interval_minutes', label: 'Fréquence de vérification (minutes)', type: 'number', required: true, help: '60 = toutes les heures, 1440 = une fois par jour' },
    { name: 'status', label: 'Publication', type: 'select', required: true, options: pubOptions },
    { name: 'is_new', label: 'Nouveauté', type: 'boolean', help: 'Afficher dans les nouveautés de la vitrine' },
  ],
  beforeSave: (v, isNew) => ({ ...v, source_config: v.source_config ?? {}, ...(isNew ? { next_check_at: v.source_kind === 'manual' ? null : new Date().toISOString() } : {}) }),
  columns: [
    { key: 'name', label: 'Produit', render: (r) => <>{r.name}<div className="text-xs text-ink-muted">{r.brands?.name}</div></> },
    { key: 'current_price', label: 'Prix', render: (r) => <>{formatPrice(r.current_price, r.currency)}{r.discount_percent ? <span className="ml-2 text-xs">(-{r.discount_percent} %)</span> : null}</> },
    { key: 'verification_status', label: 'Vérification', render: (r) => <><Badge tone={verifTone(r.verification_status)}>{verifLabels[r.verification_status]}</Badge><div className="text-xs text-ink-muted">{formatDateTime(r.last_checked_at)}</div></> },
    { key: 'status', label: 'Publication', render: (r) => <Badge tone={pubTone(r.status)}>{pubStatusLabels[r.status]}</Badge> },
  ],
};

export const promotionsConfig: CrudConfig = {
  table: 'promotions', title: 'Promotions', singular: 'promotion',
  intro: 'Une promotion n’est visible que si elle est publiée, vérifiée (avec un lien vers la source officielle) et en cours.',
  select: '*, brands(name)', orderBy: { column: 'created_at' }, searchColumn: 'title',
  filters: [{ name: 'verification_status', label: 'Vérification', options: verifOptions }, { name: 'status', label: 'Publication', options: pubOptions }],
  defaults: { status: 'draft', verification_status: 'to_verify' }, deleteMode: 'staff',
  fields: [
    { name: 'brand_id', label: 'Marque', type: 'relation', required: true, relation: { table: 'brands', label: 'name' } },
    { name: 'product_id', label: 'Produit concerné (facultatif)', type: 'relation', relation: { table: 'products', label: 'name' } },
    { name: 'title', label: 'Titre', type: 'text', required: true },
    { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'promo_code', label: 'Code promo', type: 'text' },
    { name: 'conditions', label: 'Conditions officielles', type: 'textarea' },
    { name: 'starts_at', label: 'Début', type: 'datetime' },
    { name: 'ends_at', label: 'Fin', type: 'datetime' },
    { name: 'source_url', label: 'Lien vers la source officielle', type: 'url', help: 'Obligatoire pour marquer la promotion comme vérifiée.' },
    { name: 'verification_status', label: 'Vérification', type: 'select', required: true, options: verifOptions },
    { name: 'status', label: 'Publication', type: 'select', required: true, options: pubOptions },
  ],
  columns: [
    { key: 'title', label: 'Promotion', render: (r) => <>{r.title}<div className="text-xs text-ink-muted">{r.brands?.name}</div></> },
    { key: 'ends_at', label: 'Fin', render: (r) => (r.ends_at ? <span className={new Date(r.ends_at) < new Date() ? 'text-red-700' : ''}>{formatDateTime(r.ends_at)}</span> : 'Non précisée') },
    { key: 'verification_status', label: 'Vérification', render: (r) => <Badge tone={verifTone(r.verification_status)}>{verifLabels[r.verification_status]}</Badge> },
    { key: 'status', label: 'Publication', render: (r) => <Badge tone={pubTone(r.status)}>{pubStatusLabels[r.status]}</Badge> },
  ],
};

export const sectorsConfig: CrudConfig = {
  table: 'sectors', title: 'Secteurs', singular: 'secteur', orderBy: { column: 'position', ascending: true },
  intro: 'Les secteurs sont libres : ajoutez-en autant que nécessaire (bijoux, accessoires, maison…).',
  defaults: { is_active: true, position: 0 },
  fields: [
    { name: 'name', label: 'Nom', type: 'text', required: true },
    { name: 'slug', label: 'Adresse (URL)', type: 'slug', slugFrom: 'name', required: true },
    { name: 'position', label: 'Ordre', type: 'number', required: true },
    { name: 'is_active', label: 'Actif', type: 'boolean', help: 'Visible sur le site' },
  ],
  columns: [{ key: 'name', label: 'Nom' }, { key: 'position', label: 'Ordre' }, { key: 'is_active', label: 'Actif', render: (r) => (r.is_active ? 'Oui' : 'Non') }],
};

export const homeBlocksConfig: CrudConfig = {
  table: 'home_blocks', title: 'Textes de l’accueil', singular: 'bloc', orderBy: { column: 'position', ascending: true },
  intro: 'Le bloc « hero » est la présentation en haut de l’accueil, « brands_cta » l’invitation aux marques. « social_tiktok » et « social_instagram » : mettez l’adresse du compte dans « Lien du bouton » pour afficher les boutons d’abonnement.',
  defaults: { is_active: true, position: 0 },
  fields: [
    { name: 'key', label: 'Identifiant', type: 'text', required: true, readOnlyOnEdit: true },
    { name: 'title', label: 'Titre', type: 'text' },
    { name: 'body', label: 'Texte', type: 'textarea' },
    { name: 'cta_label', label: 'Texte du bouton', type: 'text' },
    { name: 'cta_url', label: 'Lien du bouton', type: 'text', help: 'Lien interne, par exemple /marques' },
    { name: 'position', label: 'Ordre', type: 'number', required: true },
    { name: 'is_active', label: 'Actif', type: 'boolean', help: 'Affiché sur l’accueil' },
  ],
  columns: [{ key: 'key', label: 'Bloc' }, { key: 'title', label: 'Titre' }, { key: 'is_active', label: 'Actif', render: (r) => (r.is_active ? 'Oui' : 'Non') }],
};

const networks: [string, string][] = [['awin', 'Awin'], ['cj', 'CJ Affiliate'], ['rakuten', 'Rakuten'], ['effiliation', 'Effiliation'], ['kwanko', 'Kwanko'], ['tradedoubler', 'Tradedoubler'], ['direct', 'Accord direct avec la marque'], ['other', 'Autre']];

export const programsConfig: CrudConfig = {
  table: 'affiliate_programs', title: 'Programmes d’affiliation et flux', singular: 'programme', orderBy: { column: 'created_at' }, searchColumn: 'name',
  intro: 'Un programme correspond à une enseigne dans un réseau. Le lien du flux produits contient souvent une clé : il reste réservé aux administrateurs.',
  defaults: { status: 'applied', feed_mapping: {} },
  fields: [
    { name: 'name', label: 'Nom', type: 'text', required: true },
    { name: 'network', label: 'Réseau', type: 'select', required: true, options: networks },
    { name: 'brand_id', label: 'Enseigne ou marque', type: 'relation', relation: { table: 'brands', label: 'name' } },
    { name: 'advertiser_id', label: 'Identifiant annonceur', type: 'text' },
    { name: 'status', label: 'Statut de candidature', type: 'select', required: true, options: [['applied', 'Candidature envoyée'], ['accepted', 'Accepté'], ['refused', 'Refusé'], ['paused', 'En pause']] },
    { name: 'subid_param', label: 'Paramètre de suivi', type: 'text', help: 'Nom du paramètre ajouté au lien pour relier ventes et clics. Awin : clickref, CJ : sid, Rakuten : u1. Vérifiez dans la documentation du réseau.' },
    { name: 'feed_url', label: 'Lien du flux produits (CSV)', type: 'url' },
    { name: 'feed_mapping', label: 'Correspondance des colonnes du flux', type: 'json', help: 'Exemple Awin : {"id": "aw_product_id", "price": "search_price", "stock": "in_stock", "name": "product_name", "image": "merchant_image_url", "url": "aw_deep_link", "delimiter": ","}' },
    { name: 'commission_note', label: 'Commission annoncée', type: 'text' },
    { name: 'notes', label: 'Notes', type: 'textarea' },
  ],
  beforeSave: (v) => ({ ...v, feed_mapping: v.feed_mapping ?? {} }),
  columns: [{ key: 'name', label: 'Programme' }, { key: 'network', label: 'Réseau' }, { key: 'status', label: 'Statut', render: (r) => <Badge tone={r.status === 'accepted' ? 'good' : r.status === 'refused' ? 'bad' : 'warn'}>{r.status}</Badge> }],
};

export const linksConfig: CrudConfig = {
  table: 'affiliate_links', title: 'Liens affiliés', singular: 'lien', select: '*, products(name), brands(name), affiliate_programs(name)', orderBy: { column: 'created_at' },
  intro: 'Le lien actif d’un produit ou d’une marque remplace le lien direct. Sans lien actif, le visiteur est envoyé vers la boutique, et le clic est quand même compté.',
  defaults: { is_active: true },
  fields: [
    { name: 'program_id', label: 'Programme', type: 'relation', relation: { table: 'affiliate_programs', label: 'name' } },
    { name: 'product_id', label: 'Produit', type: 'relation', relation: { table: 'products', label: 'name' } },
    { name: 'brand_id', label: 'Ou marque entière', type: 'relation', relation: { table: 'brands', label: 'name' } },
    { name: 'url', label: 'Lien affilié', type: 'url', required: true },
    { name: 'is_active', label: 'Actif', type: 'boolean', help: 'Un seul lien actif par produit' },
  ],
  columns: [
    { key: 'target', label: 'Cible', render: (r) => r.products?.name ?? r.brands?.name ?? '' },
    { key: 'program', label: 'Programme', render: (r) => r.affiliate_programs?.name ?? '' },
    { key: 'is_active', label: 'Actif', render: (r) => (r.is_active ? 'Oui' : 'Non') },
  ],
};

export const partnershipsConfig: CrudConfig = {
  table: 'partnerships', title: 'Partenariats', singular: 'partenariat', select: '*, commercial_offers(name)', orderBy: { column: 'updated_at' }, searchColumn: 'company_name',
  intro: 'Suivi commercial : marques contactées, discussions, partenaires. Un montant convenu n’est compté comme revenu qu’une fois le paiement enregistré dans « Revenus ».',
  filters: [{ name: 'status', label: 'Étape', options: [['contacted', 'Contactée'], ['in_discussion', 'En discussion'], ['partner', 'Partenaire'], ['paused', 'En pause'], ['ended', 'Terminé']] }],
  defaults: { status: 'contacted', currency: 'EUR' },
  fields: [
    { name: 'company_name', label: 'Société / marque', type: 'text', required: true },
    { name: 'brand_id', label: 'Marque sur PromoFind', type: 'relation', relation: { table: 'brands', label: 'name' } },
    { name: 'contact_name', label: 'Contact', type: 'text' },
    { name: 'contact_email', label: 'E-mail', type: 'email' },
    { name: 'contact_phone', label: 'Téléphone', type: 'text' },
    { name: 'status', label: 'Étape', type: 'select', required: true, options: [['contacted', 'Contactée'], ['in_discussion', 'En discussion'], ['partner', 'Partenaire'], ['paused', 'En pause'], ['ended', 'Terminé']] },
    { name: 'offer_id', label: 'Formule', type: 'relation', relation: { table: 'commercial_offers', label: 'name' } },
    { name: 'agreed_amount', label: 'Montant convenu', type: 'number' },
    { name: 'starts_on', label: 'Début', type: 'date' },
    { name: 'ends_on', label: 'Fin', type: 'date' },
    { name: 'contents_note', label: 'Contenus fournis par la marque', type: 'textarea' },
    { name: 'notes', label: 'Notes', type: 'textarea' },
  ],
  columns: [
    { key: 'company_name', label: 'Société' },
    { key: 'status', label: 'Étape', render: (r) => <Badge tone={r.status === 'partner' ? 'good' : 'neutral'}>{({ contacted: 'Contactée', in_discussion: 'En discussion', partner: 'Partenaire', paused: 'En pause', ended: 'Terminé' } as Record<string, string>)[r.status]}</Badge> },
    { key: 'period', label: 'Période', render: (r) => (r.starts_on ? `${formatDate(r.starts_on)} → ${formatDate(r.ends_on)}` : '') },
    { key: 'agreed_amount', label: 'Convenu', render: (r) => formatPrice(r.agreed_amount) },
  ],
};

export const offersConfig: CrudConfig = {
  table: 'commercial_offers', title: 'Formules commerciales', singular: 'formule', orderBy: { column: 'created_at' },
  intro: 'Une formule reste invisible sur le site tant qu’elle n’est pas activée. Activez-la seulement quand l’offre est réellement définie.',
  defaults: { is_active: false, currency: 'EUR' },
  fields: [
    { name: 'name', label: 'Nom', type: 'text', required: true },
    { name: 'kind', label: 'Type', type: 'select', required: true, options: [['storefront', 'Vitrine de présentation'], ['home_feature', 'Mise en avant accueil'], ['product_feature', 'Mise en avant de produits'], ['campaign', 'Campagne promotionnelle'], ['custom', 'Partenariat personnalisé']] },
    { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'price', label: 'Prix indicatif', type: 'number' },
    { name: 'is_active', label: 'Activée', type: 'boolean', help: 'Affichée sur la page Partenaires' },
  ],
  columns: [{ key: 'name', label: 'Formule' }, { key: 'price', label: 'Prix', render: (r) => formatPrice(r.price) }, { key: 'is_active', label: 'Activée', render: (r) => (r.is_active ? 'Oui' : 'Non') }],
};

export const campaignsConfig: CrudConfig = {
  table: 'advertising_campaigns', title: 'Publicités et mises en avant', singular: 'campagne', orderBy: { column: 'starts_at' }, searchColumn: 'name',
  intro: 'Toute campagne affichée porte automatiquement la mention « Sponsorisé ». Elle n’apparaît qu’au statut Active et pendant sa période.',
  filters: [{ name: 'status', label: 'Statut', options: [['draft', 'Brouillon'], ['active', 'Active'], ['paused', 'En pause'], ['ended', 'Terminée']] }],
  defaults: { status: 'draft', currency: 'EUR', placement: 'home_inline' },
  fields: [
    { name: 'name', label: 'Nom interne', type: 'text', required: true },
    { name: 'advertiser_name', label: 'Annonceur (affiché)', type: 'text', required: true },
    { name: 'partnership_id', label: 'Partenariat lié', type: 'relation', relation: { table: 'partnerships', label: 'company_name' } },
    { name: 'placement', label: 'Emplacement', type: 'select', required: true, options: [['home_inline', 'Accueil, entre deux sections'], ['home_banner', 'Accueil, bannière'], ['classics_inline', 'Catalogue des classiques'], ['storefronts_inline', 'Liste des vitrines']] },
    { name: 'title', label: 'Titre affiché', type: 'text', required: true },
    { name: 'body', label: 'Texte affiché', type: 'textarea' },
    { name: 'image_path', label: 'Visuel', type: 'image', imageFolder: 'campaigns' },
    { name: 'target_url', label: 'Lien de destination', type: 'url', required: true },
    { name: 'starts_at', label: 'Début', type: 'datetime', required: true },
    { name: 'ends_at', label: 'Fin', type: 'datetime', required: true },
    { name: 'status', label: 'Statut', type: 'select', required: true, options: [['draft', 'Brouillon'], ['active', 'Active'], ['paused', 'En pause'], ['ended', 'Terminée']] },
    { name: 'agreed_amount', label: 'Montant convenu', type: 'number' },
  ],
  columns: [
    { key: 'name', label: 'Campagne' },
    { key: 'placement', label: 'Emplacement' },
    { key: 'period', label: 'Période', render: (r) => `${formatDateTime(r.starts_at)} → ${formatDateTime(r.ends_at)}` },
    { key: 'status', label: 'Statut', render: (r) => <Badge tone={r.status === 'active' ? 'good' : 'neutral'}>{r.status}</Badge> },
  ],
};

export const revenueConfig: CrudConfig = {
  table: 'revenue_records', title: 'Revenus encaissés', singular: 'revenu', orderBy: { column: 'received_on' },
  intro: 'N’enregistrez ici que les paiements réellement reçus (virement d’un réseau, facture payée). Les commissions en attente restent dans « Conversions ».',
  filters: [{ name: 'source', label: 'Source', options: [['affiliate', 'Affiliation'], ['partnership', 'Partenariat'], ['advertising', 'Publicité'], ['other', 'Autre']] }],
  defaults: { currency: 'EUR', source: 'affiliate' },
  fields: [
    { name: 'source', label: 'Source', type: 'select', required: true, options: [['affiliate', 'Affiliation'], ['partnership', 'Partenariat'], ['advertising', 'Publicité'], ['other', 'Autre']] },
    { name: 'amount', label: 'Montant reçu', type: 'number', required: true },
    { name: 'currency', label: 'Devise', type: 'select', required: true, options: [['EUR', 'Euro'], ['GBP', 'Livre'], ['USD', 'Dollar']] },
    { name: 'received_on', label: 'Date de réception', type: 'date', required: true },
    { name: 'program_id', label: 'Programme d’affiliation', type: 'relation', relation: { table: 'affiliate_programs', label: 'name' }, showIf: (v) => v.source === 'affiliate' },
    { name: 'partnership_id', label: 'Partenariat', type: 'relation', relation: { table: 'partnerships', label: 'company_name' }, showIf: (v) => v.source === 'partnership' },
    { name: 'campaign_id', label: 'Campagne', type: 'relation', relation: { table: 'advertising_campaigns', label: 'name' }, showIf: (v) => v.source === 'advertising' },
    { name: 'reference', label: 'Référence (facture, virement)', type: 'text' },
    { name: 'notes', label: 'Notes', type: 'textarea' },
  ],
  columns: [
    { key: 'received_on', label: 'Date', render: (r) => formatDate(r.received_on) },
    { key: 'source', label: 'Source', render: (r) => ({ affiliate: 'Affiliation', partnership: 'Partenariat', advertising: 'Publicité', other: 'Autre' } as Record<string, string>)[r.source] },
    { key: 'amount', label: 'Montant', render: (r) => formatPrice(r.amount, r.currency) },
    { key: 'reference', label: 'Référence' },
  ],
};

export const tiktokConfig: CrudConfig = {
  table: 'tiktok_features', title: 'Vu sur TikTok', singular: 'pièce vue sur TikTok',
  intro: 'Chaque pièce montrée dans une vidéo. Publiez-la quand la vidéo est en ligne : elle apparaît sur la page /vu-sur-tiktok. Dans la description TikTok, mettez le lien de la fiche produit plutôt que l’accueil.',
  select: '*, products(name)', orderBy: { column: 'position', ascending: true }, searchColumn: 'title',
  filters: [{ name: 'status', label: 'Publication', options: pubOptions }],
  defaults: { status: 'draft', position: 0 }, deleteMode: 'staff',
  fields: [
    { name: 'product_id', label: 'Pièce montrée', type: 'relation', required: true, relation: { table: 'products', label: 'name' } },
    { name: 'title', label: 'Titre de la vidéo', type: 'text', required: true },
    { name: 'video_url', label: 'Lien de la vidéo TikTok', type: 'url' },
    { name: 'posted_on', label: 'Date de publication', type: 'date' },
    { name: 'position', label: 'Ordre (1 = en premier)', type: 'number' },
    { name: 'status', label: 'Publication', type: 'select', required: true, options: pubOptions },
  ],
  columns: [
    { key: 'title', label: 'Vidéo', render: (r) => <>{r.title}<div className="text-xs text-ink-muted">{r.products?.name}</div></> },
    { key: 'status', label: 'Publication', render: (r) => <Badge tone={pubTone(r.status)}>{pubStatusLabels[r.status]}</Badge> },
  ],
};
