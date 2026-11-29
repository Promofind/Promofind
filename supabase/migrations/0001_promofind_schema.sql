-- PromoFind : schéma complet
-- À exécuter une seule fois dans Supabase > SQL Editor, sur un projet vierge.
-- Aucune donnée de démonstration n'est insérée, à l'exception des secteurs de départ (modifiables).

create extension if not exists pgcrypto;

-- =====================================================================
-- 1. TYPES
-- =====================================================================
create type public.app_role as enum ('admin', 'editor');
create type public.brand_kind as enum ('independent', 'retailer');
create type public.pub_status as enum ('draft', 'published', 'archived');
create type public.storefront_status as enum ('preparing', 'pending_review', 'published', 'suspended', 'archived');
create type public.verif_status as enum ('verified', 'to_verify', 'price_unavailable', 'promo_expired', 'source_error');
create type public.source_kind as enum ('affiliate_feed', 'brand_feed', 'shopify', 'manual');
create type public.section_type as enum ('hero', 'story', 'gallery', 'products', 'promotions', 'new_arrivals', 'text', 'links', 'social');
create type public.storefront_template as enum ('editorial', 'minimal', 'boutique', 'magazine');
create type public.availability as enum ('in_stock', 'out_of_stock', 'unknown');
create type public.request_status as enum ('pending', 'accepted', 'rejected');
create type public.partnership_status as enum ('contacted', 'in_discussion', 'partner', 'paused', 'ended');
create type public.conversion_status as enum ('pending', 'approved', 'declined', 'paid');
create type public.revenue_source as enum ('affiliate', 'partnership', 'advertising', 'other');
create type public.campaign_status as enum ('draft', 'active', 'paused', 'ended');
create type public.ad_placement as enum ('home_banner', 'home_inline', 'classics_inline', 'storefronts_inline');

-- =====================================================================
-- 2. UTILISATEURS ET RÔLES
-- =====================================================================
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

create or replace function public.has_role(_role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_roles r
    join public.profiles p on p.id = r.user_id
    where r.user_id = auth.uid() and r.role = _role and p.is_active
  );
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$ select public.has_role('admin'); $$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_role('admin') or public.has_role('editor');
$$;

-- Rôle de l'appel API (service_role = clé serveur utilisée par les Edge Functions)
create or replace function public.jwt_role() returns text
language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'role', '');
$$;

-- Profil créé automatiquement à chaque nouveau compte (aucun rôle attribué par défaut)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', ''))
  on conflict (id) do nothing;
  return new;
end; $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- =====================================================================
-- 3. OUTILS COMMUNS
-- =====================================================================
create or replace function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor uuid,
  action text not null,
  table_name text not null,
  record_id text,
  details jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);

create or replace function public.audit_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
declare rec jsonb;
begin
  rec := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  insert into public.audit_logs (actor, action, table_name, record_id, details)
  values (auth.uid(), lower(tg_op), tg_table_name, rec->>'id',
          case when tg_op = 'UPDATE' then jsonb_build_object('before', to_jsonb(old), 'after', to_jsonb(new)) else rec end);
  return coalesce(new, old);
end; $$;

create table public.error_logs (
  id bigint generated always as identity primary key,
  source text not null check (source in ('frontend', 'price_check', 'import', 'edge_function', 'conversions')),
  message text not null check (char_length(message) <= 2000),
  context jsonb,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);
create index error_logs_created_idx on public.error_logs (created_at desc);

-- =====================================================================
-- 4. MARQUES, SECTEURS, VITRINES
-- =====================================================================
create table public.sectors (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  position int not null default 0,
  is_active boolean not null default true
);

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  kind public.brand_kind not null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  tagline text,
  description text,
  story text,
  logo_path text,
  banner_path text,
  website_url text check (website_url is null or website_url ~ '^https://'),
  social_links jsonb not null default '{}'::jsonb,
  status public.pub_status not null default 'draft',
  is_featured boolean not null default false,
  featured_order int,
  is_new boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index brands_kind_status_idx on public.brands (kind, status);
create index brands_featured_idx on public.brands (is_featured, featured_order);

create table public.brand_sectors (
  brand_id uuid not null references public.brands(id) on delete cascade,
  sector_id uuid not null references public.sectors(id) on delete cascade,
  primary key (brand_id, sector_id)
);

create table public.storefronts (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null unique references public.brands(id) on delete cascade,
  status public.storefront_status not null default 'preparing',
  template public.storefront_template not null default 'editorial',
  color_primary text not null default '#1C1C1C' check (color_primary ~ '^#[0-9A-Fa-f]{6}$'),
  color_secondary text not null default '#ECEAE6' check (color_secondary ~ '^#[0-9A-Fa-f]{6}$'),
  color_accent text not null default '#8A7A66' check (color_accent ~ '^#[0-9A-Fa-f]{6}$'),
  color_background text not null default '#F4F3F1' check (color_background ~ '^#[0-9A-Fa-f]{6}$'),
  color_text text not null default '#1C1C1C' check (color_text ~ '^#[0-9A-Fa-f]{6}$'),
  font_heading text not null default 'cormorant' check (font_heading in ('cormorant', 'playfair', 'dm_serif', 'fraunces', 'inter', 'manrope', 'space_grotesk')),
  font_body text not null default 'inter' check (font_body in ('inter', 'manrope', 'lora', 'dm_sans', 'work_sans')),
  seo_title text,
  seo_description text,
  submitted_at timestamptz,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.storefront_sections (
  id uuid primary key default gen_random_uuid(),
  storefront_id uuid not null references public.storefronts(id) on delete cascade,
  type public.section_type not null,
  title text,
  content jsonb not null default '{}'::jsonb,
  position int not null default 0,
  is_visible boolean not null default true
);
create index storefront_sections_order_idx on public.storefront_sections (storefront_id, position);

-- Seuls les administrateurs peuvent publier une vitrine (validation obligatoire)
create or replace function public.guard_storefront_status() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status is distinct from old.status then
    if new.status = 'published' then
      if not public.is_admin() and public.jwt_role() <> 'service_role' and current_user not in ('postgres', 'supabase_admin') then
        raise exception 'Seul un administrateur peut publier une vitrine.';
      end if;
      new.reviewed_by := auth.uid();
      new.reviewed_at := now();
      new.published_at := coalesce(new.published_at, now());
    elsif new.status = 'pending_review' then
      new.submitted_at := now();
    end if;
  end if;
  return new;
end; $$;

create trigger storefronts_guard before update on public.storefronts
for each row execute function public.guard_storefront_status();

create or replace function public.guard_storefront_insert() returns trigger
language plpgsql as $$
begin
  if new.status = 'published' then
    raise exception 'Une vitrine ne peut pas être publiée dès sa création.';
  end if;
  return new;
end; $$;
create trigger storefronts_guard_insert before insert on public.storefronts
for each row execute function public.guard_storefront_insert();

-- Une marque indépendante reçoit automatiquement sa vitrine et ses sections par défaut
create or replace function public.create_default_storefront() returns trigger
language plpgsql security definer set search_path = public as $$
declare sf uuid;
begin
  if new.kind = 'independent' then
    insert into public.storefronts (brand_id) values (new.id) returning id into sf;
    insert into public.storefront_sections (storefront_id, type, title, position) values
      (sf, 'hero', null, 1),
      (sf, 'story', 'Notre histoire', 2),
      (sf, 'products', 'La sélection', 3),
      (sf, 'promotions', 'Promotions en cours', 4),
      (sf, 'new_arrivals', 'Nouveautés', 5),
      (sf, 'gallery', 'En images', 6),
      (sf, 'social', 'Nous suivre', 7);
  end if;
  return new;
end; $$;

create trigger brands_default_storefront after insert on public.brands
for each row execute function public.create_default_storefront();

create or replace function public.brand_published_at() returns trigger language plpgsql as $$
begin
  if new.status = 'published' and new.published_at is null then new.published_at := now(); end if;
  return new;
end; $$;
create trigger brands_published_at before insert or update on public.brands
for each row execute function public.brand_published_at();

-- Photos et fichiers, avec traçabilité des droits
create table public.media (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid references public.brands(id) on delete cascade,
  storage_path text not null unique,
  alt_text text not null,
  credit text not null,
  license_note text not null,
  source_url text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

-- =====================================================================
-- 5. PRODUITS, PRIX, VÉRIFICATIONS
-- =====================================================================
create table public.affiliate_programs (
  id uuid primary key default gen_random_uuid(),
  network text not null check (network in ('awin', 'cj', 'rakuten', 'effiliation', 'kwanko', 'tradedoubler', 'direct', 'other')),
  name text not null,
  brand_id uuid references public.brands(id) on delete set null,
  advertiser_id text,
  subid_param text,
  feed_url text,
  feed_mapping jsonb not null default '{}'::jsonb,
  status text not null default 'applied' check (status in ('applied', 'accepted', 'refused', 'paused')),
  commission_note text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  sector_id uuid references public.sectors(id) on delete set null,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  description text,
  image_path text,
  image_url text check (image_url is null or image_url ~ '^https://'),
  image_credit text,
  currency text not null default 'EUR',
  current_price numeric(10,2) check (current_price is null or current_price >= 0),
  availability public.availability not null default 'unknown',
  product_url text not null check (product_url ~ '^https://'),
  -- Prix de référence : jamais saisi librement. Rempli par l'historique (30 jours) ou par une source officielle avec preuve.
  reference_price numeric(10,2),
  reference_source text check (reference_source in ('history', 'official')),
  reference_proof_url text,
  discount_percent int generated always as (
    case when reference_price is not null and current_price is not null and reference_price > current_price
      then round((1 - current_price / reference_price) * 100)::int end
  ) stored,
  verification_status public.verif_status not null default 'to_verify',
  source_kind public.source_kind not null default 'manual',
  program_id uuid references public.affiliate_programs(id) on delete set null,
  external_id text,
  source_config jsonb not null default '{}'::jsonb,
  check_interval_minutes int not null default 1440 check (check_interval_minutes >= 60),
  last_checked_at timestamptz,
  next_check_at timestamptz,
  error_count int not null default 0,
  last_error text,
  status public.pub_status not null default 'draft',
  is_new boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id, slug),
  constraint official_reference_needs_proof check (reference_source is distinct from 'official' or reference_proof_url is not null)
);
create index products_brand_idx on public.products (brand_id);
create index products_status_idx on public.products (status, verification_status);
create index products_next_check_idx on public.products (next_check_at) where source_kind <> 'manual';
create index products_discount_idx on public.products (discount_percent);
create index products_created_idx on public.products (created_at desc);
create index products_name_search_idx on public.products using gin (to_tsvector('french', coalesce(name, '') || ' ' || coalesce(description, '')));

create table public.price_history (
  id bigint generated always as identity primary key,
  product_id uuid not null references public.products(id) on delete cascade,
  price numeric(10,2) not null,
  availability public.availability not null default 'unknown',
  source public.source_kind not null,
  observed_at timestamptz not null default now()
);
create index price_history_product_idx on public.price_history (product_id, observed_at desc);

create table public.price_checks (
  id bigint generated always as identity primary key,
  product_id uuid not null references public.products(id) on delete cascade,
  checked_at timestamptz not null default now(),
  source public.source_kind not null,
  triggered_by text not null check (triggered_by in ('cron', 'manual')),
  checked_by uuid references auth.users(id),
  ok boolean not null,
  price numeric(10,2),
  availability public.availability,
  status_after public.verif_status,
  proof_url text,
  error text
);
create index price_checks_product_idx on public.price_checks (product_id, checked_at desc);

-- Calcule le prix de référence à partir de l'historique observé.
-- Règle : prix le plus bas observé dans les 30 jours précédant le début du prix actuel,
-- et seulement si l'historique couvre réellement ces 30 jours.
create or replace function public.refresh_reference_price(_product uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  cur numeric; promo_start timestamptz; first_obs timestamptz; ref numeric; src text;
begin
  select current_price, reference_source into cur, src from public.products where id = _product;
  if src = 'official' then return; end if;
  if cur is null then
    update public.products set reference_price = null, reference_source = null where id = _product;
    return;
  end if;
  -- début de la période au prix actuel (dernière observation à un prix différent)
  select coalesce(
    (select min(h.observed_at) from public.price_history h
      where h.product_id = _product and h.price = cur
        and h.observed_at > coalesce((select max(observed_at) from public.price_history
                                       where product_id = _product and price <> cur), '-infinity')),
    now()) into promo_start;
  select min(observed_at) into first_obs from public.price_history where product_id = _product;
  if first_obs is null or first_obs > promo_start - interval '30 days' then
    update public.products set reference_price = null, reference_source = null where id = _product;
    return;
  end if;
  select min(price) into ref from public.price_history
   where product_id = _product and observed_at >= promo_start - interval '30 days' and observed_at < promo_start;
  if ref is not null and ref > cur then
    update public.products set reference_price = ref, reference_source = 'history' where id = _product;
  else
    update public.products set reference_price = null, reference_source = null where id = _product;
  end if;
end; $$;

-- Enregistre une vérification réussie (automatique ou manuelle). Seul point d'entrée pour changer un prix vérifié.
create or replace function public.record_price_check(
  _product uuid, _price numeric, _availability public.availability, _source public.source_kind,
  _triggered_by text, _proof_url text default null
) returns public.verif_status
language plpgsql security definer set search_path = public as $$
declare
  last_price numeric; new_status public.verif_status; interval_min int;
begin
  if not (public.is_staff() or public.jwt_role() = 'service_role') then
    raise exception 'Accès refusé';
  end if;
  if _source = 'manual' and _proof_url is null then
    raise exception 'Une vérification manuelle exige une preuve (lien ou capture).';
  end if;
  select price into last_price from public.price_history where product_id = _product order by observed_at desc limit 1;
  if _price is not null and (last_price is null or last_price <> _price) then
    insert into public.price_history (product_id, price, availability, source) values (_product, _price, coalesce(_availability, 'unknown'), _source);
  end if;
  new_status := case when _price is null then 'price_unavailable' else 'verified' end;
  select check_interval_minutes into interval_min from public.products where id = _product;
  update public.products set
    current_price = coalesce(_price, current_price),
    availability = coalesce(_availability, 'unknown'),
    verification_status = new_status,
    last_checked_at = now(),
    next_check_at = now() + make_interval(mins => interval_min),
    error_count = 0,
    last_error = null
  where id = _product;
  perform public.refresh_reference_price(_product);
  insert into public.price_checks (product_id, source, triggered_by, checked_by, ok, price, availability, status_after, proof_url)
  values (_product, _source, _triggered_by, auth.uid(), true, _price, _availability, new_status, _proof_url);
  return new_status;
end; $$;

-- Enregistre un échec de vérification. Après 3 échecs : erreur de source, réduction masquée.
create or replace function public.record_price_failure(_product uuid, _source public.source_kind, _triggered_by text, _error text)
returns public.verif_status
language plpgsql security definer set search_path = public as $$
declare cnt int; new_status public.verif_status;
begin
  if not (public.is_staff() or public.jwt_role() = 'service_role') then
    raise exception 'Accès refusé';
  end if;
  update public.products set
    error_count = error_count + 1,
    last_error = left(_error, 500),
    next_check_at = now() + make_interval(mins => least(1440, 30 * power(2, least(error_count, 5))::int)),
    verification_status = case when error_count + 1 >= 3 then 'source_error' else verification_status end
  where id = _product
  returning error_count, verification_status into cnt, new_status;
  insert into public.price_checks (product_id, source, triggered_by, checked_by, ok, status_after, error)
  values (_product, _source, _triggered_by, auth.uid(), false, new_status, left(_error, 500));
  if cnt >= 3 then
    insert into public.error_logs (source, message, context)
    values ('price_check', 'Échecs répétés de vérification', jsonb_build_object('product_id', _product, 'error', left(_error, 500)));
  end if;
  return new_status;
end; $$;

-- Les produits vérifiés manuellement redeviennent « à vérifier » quand leur délai est dépassé
create or replace function public.mark_stale_prices() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.products set verification_status = 'to_verify'
  where verification_status = 'verified' and next_check_at is not null and next_check_at < now() - interval '1 day';
  get diagnostics n = row_count;
  return n;
end; $$;

create table public.promotions (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  product_id uuid references public.products(id) on delete cascade,
  title text not null,
  description text,
  promo_code text,
  conditions text,
  starts_at timestamptz,
  ends_at timestamptz,
  source_url text check (source_url is null or source_url ~ '^https://'),
  verification_status public.verif_status not null default 'to_verify',
  verified_at timestamptz,
  verified_by uuid references auth.users(id),
  status public.pub_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at),
  constraint verified_promo_needs_source check (verification_status <> 'verified' or source_url is not null)
);
create index promotions_brand_idx on public.promotions (brand_id, status);

create or replace function public.promotion_verified_by() returns trigger language plpgsql as $$
begin
  if new.verification_status = 'verified' and (tg_op = 'INSERT' or old.verification_status is distinct from 'verified') then
    new.verified_at := now(); new.verified_by := auth.uid();
  end if;
  return new;
end; $$;
create trigger promotions_verified_by before insert or update on public.promotions
for each row execute function public.promotion_verified_by();

create or replace function public.expire_promotions() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.promotions set verification_status = 'promo_expired'
  where ends_at is not null and ends_at < now() and verification_status <> 'promo_expired';
  get diagnostics n = row_count;
  return n;
end; $$;

-- =====================================================================
-- 6. PÉPITES ET ACCUEIL
-- =====================================================================
create table public.featured_products (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  position int not null default 0,
  highlight_label text,
  editorial_note text,
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default true,
  show_on_home boolean not null default true,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create index featured_products_order_idx on public.featured_products (is_active, position);

create table public.home_blocks (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  title text,
  body text,
  cta_label text,
  cta_url text,
  is_active boolean not null default true,
  position int not null default 0,
  updated_at timestamptz not null default now()
);

-- =====================================================================
-- 7. AFFILIATION, PARTENARIATS, PUBLICITÉ, REVENUS
-- =====================================================================
create table public.affiliate_links (
  id uuid primary key default gen_random_uuid(),
  program_id uuid references public.affiliate_programs(id) on delete set null,
  product_id uuid references public.products(id) on delete cascade,
  brand_id uuid references public.brands(id) on delete cascade,
  url text not null check (url ~ '^https://'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (product_id is not null or brand_id is not null)
);
create unique index affiliate_links_product_active_idx on public.affiliate_links (product_id) where is_active and product_id is not null;
create unique index affiliate_links_brand_active_idx on public.affiliate_links (brand_id) where is_active and brand_id is not null and product_id is null;

create table public.commercial_offers (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('storefront', 'home_feature', 'product_feature', 'campaign', 'custom')),
  name text not null,
  description text,
  price numeric(10,2),
  currency text not null default 'EUR',
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.partnerships (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid references public.brands(id) on delete set null,
  company_name text not null,
  contact_name text,
  contact_email text,
  contact_phone text,
  status public.partnership_status not null default 'contacted',
  offer_id uuid references public.commercial_offers(id) on delete set null,
  agreed_amount numeric(10,2),
  currency text not null default 'EUR',
  starts_on date,
  ends_on date,
  contents_note text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.advertising_campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  advertiser_name text not null,
  partnership_id uuid references public.partnerships(id) on delete set null,
  placement public.ad_placement not null,
  title text not null,
  body text,
  image_path text,
  target_url text not null check (target_url ~ '^https://'),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.campaign_status not null default 'draft',
  agreed_amount numeric(10,2),
  currency text not null default 'EUR',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create table public.affiliate_clicks (
  id bigint generated always as identity primary key,
  tracking_id uuid not null unique default gen_random_uuid(),
  link_id uuid references public.affiliate_links(id) on delete set null,
  program_id uuid references public.affiliate_programs(id) on delete set null,
  product_id uuid references public.products(id) on delete set null,
  brand_id uuid references public.brands(id) on delete set null,
  featured_id uuid references public.featured_products(id) on delete set null,
  campaign_id uuid references public.advertising_campaigns(id) on delete set null,
  is_affiliate boolean not null default false,
  page_path text,
  clicked_at timestamptz not null default now()
);
create index affiliate_clicks_date_idx on public.affiliate_clicks (clicked_at desc);
create index affiliate_clicks_product_idx on public.affiliate_clicks (product_id, clicked_at desc);

create table public.conversions (
  id uuid primary key default gen_random_uuid(),
  program_id uuid references public.affiliate_programs(id) on delete set null,
  network_transaction_id text not null,
  tracking_id uuid,
  click_id bigint references public.affiliate_clicks(id) on delete set null,
  product_id uuid references public.products(id) on delete set null,
  sale_amount numeric(10,2),
  commission_amount numeric(10,2) not null,
  currency text not null default 'EUR',
  status public.conversion_status not null default 'pending',
  transaction_at timestamptz,
  validated_at timestamptz,
  paid_at timestamptz,
  imported_at timestamptz not null default now(),
  raw jsonb,
  unique (program_id, network_transaction_id)
);
create index conversions_status_idx on public.conversions (status, transaction_at desc);

-- Rattache une conversion importée à son clic d'origine
create or replace function public.link_conversion_click() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.tracking_id is not null and new.click_id is null then
    select id, product_id into new.click_id, new.product_id from public.affiliate_clicks where tracking_id = new.tracking_id;
  end if;
  return new;
end; $$;
create trigger conversions_link_click before insert or update on public.conversions
for each row execute function public.link_conversion_click();

-- Revenus réellement encaissés uniquement
create table public.revenue_records (
  id uuid primary key default gen_random_uuid(),
  source public.revenue_source not null,
  amount numeric(10,2) not null check (amount > 0),
  currency text not null default 'EUR',
  received_on date not null,
  program_id uuid references public.affiliate_programs(id) on delete set null,
  partnership_id uuid references public.partnerships(id) on delete set null,
  campaign_id uuid references public.advertising_campaigns(id) on delete set null,
  reference text,
  notes text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index revenue_records_date_idx on public.revenue_records (received_on desc);

-- =====================================================================
-- 8. DEMANDES DES MARQUES ET STATISTIQUES
-- =====================================================================
create table public.brand_requests (
  id uuid primary key default gen_random_uuid(),
  brand_name text not null check (char_length(brand_name) between 2 and 120),
  website_url text not null check (website_url ~ '^https?://'),
  instagram text check (instagram is null or char_length(instagram) <= 120),
  sector_text text check (sector_text is null or char_length(sector_text) <= 120),
  description text not null check (char_length(description) between 30 and 2000),
  contact_name text not null check (char_length(contact_name) between 2 and 120),
  contact_email text not null check (contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  contact_phone text check (contact_phone is null or char_length(contact_phone) <= 30),
  message text check (message is null or char_length(message) <= 2000),
  consent boolean not null check (consent),
  status public.request_status not null default 'pending',
  admin_notes text,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.analytics_events (
  id bigint generated always as identity primary key,
  event_type text not null check (event_type in ('page_view', 'storefront_view', 'product_view', 'featured_view', 'campaign_impression')),
  brand_id uuid references public.brands(id) on delete cascade,
  product_id uuid references public.products(id) on delete cascade,
  featured_id uuid references public.featured_products(id) on delete cascade,
  campaign_id uuid references public.advertising_campaigns(id) on delete cascade,
  path text check (path is null or char_length(path) <= 300),
  created_at timestamptz not null default now()
);
create index analytics_events_type_idx on public.analytics_events (event_type, created_at desc);

-- =====================================================================
-- 9. TRIGGERS updated_at ET JOURNAL
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array['brands','storefronts','products','promotions','featured_products','home_blocks','affiliate_programs','commercial_offers','partnerships','advertising_campaigns']
  loop
    execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
  end loop;
  foreach t in array array['brands','storefronts','storefront_sections','products','promotions','featured_products','home_blocks','affiliate_programs','affiliate_links','commercial_offers','partnerships','advertising_campaigns','revenue_records','user_roles','brand_requests','media','sectors']
  loop
    execute format('create trigger %I_audit after insert or update or delete on public.%I for each row execute function public.audit_trigger()', t, t);
  end loop;
end $$;

-- =====================================================================
-- 10. VUES PUBLIQUES ET ADMIN
-- =====================================================================
-- Produits publics : la réduction n'est exposée que si le prix est vérifié
create view public.public_products with (security_invoker = true) as
select p.id, p.brand_id, b.slug as brand_slug, b.name as brand_name, b.kind as brand_kind,
       p.sector_id, p.slug, p.name, p.description, p.image_path, p.image_url, p.image_credit, p.currency,
       p.current_price, p.availability, p.product_url, p.is_new, p.created_at,
       p.verification_status, p.last_checked_at,
       case when p.verification_status = 'verified' then p.reference_price end as reference_price,
       case when p.verification_status = 'verified' then p.discount_percent end as discount_percent
from public.products p
join public.brands b on b.id = p.brand_id
where p.status = 'published' and b.status = 'published';

create view public.active_featured with (security_invoker = true) as
select f.id as featured_id, f.position, f.highlight_label, f.editorial_note, f.show_on_home, pp.*
from public.featured_products f
join public.public_products pp on pp.id = f.product_id
where f.is_active
  and (f.starts_at is null or f.starts_at <= now())
  and (f.ends_at is null or f.ends_at > now());

create view public.active_promotions with (security_invoker = true) as
select pr.*, b.slug as brand_slug, b.name as brand_name, b.kind as brand_kind
from public.promotions pr
join public.brands b on b.id = pr.brand_id
where pr.status = 'published' and pr.verification_status = 'verified' and b.status = 'published'
  and (pr.starts_at is null or pr.starts_at <= now())
  and (pr.ends_at is null or pr.ends_at > now());

create view public.active_campaigns with (security_invoker = true) as
select id, placement, title, body, image_path, target_url, advertiser_name
from public.advertising_campaigns
where status = 'active' and starts_at <= now() and ends_at > now();

-- Finances (admin) : un clic n'est jamais une vente, une commission en attente n'est jamais un revenu
create view public.finance_monthly with (security_invoker = true) as
with months as (
  select date_trunc('month', d)::date as month
  from generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') d
)
select m.month,
  (select count(*) from public.affiliate_clicks c where c.is_affiliate and date_trunc('month', c.clicked_at) = m.month) as affiliate_clicks,
  (select count(*) from public.conversions v where v.status in ('approved', 'paid') and date_trunc('month', v.transaction_at) = m.month) as confirmed_conversions,
  (select coalesce(sum(commission_amount), 0) from public.conversions v where v.status = 'pending' and date_trunc('month', v.transaction_at) = m.month) as commissions_pending,
  (select coalesce(sum(commission_amount), 0) from public.conversions v where v.status = 'approved' and date_trunc('month', v.transaction_at) = m.month) as commissions_approved,
  (select coalesce(sum(amount), 0) from public.revenue_records r where r.source = 'affiliate' and date_trunc('month', r.received_on) = m.month) as affiliate_paid,
  (select coalesce(sum(amount), 0) from public.revenue_records r where r.source = 'partnership' and date_trunc('month', r.received_on) = m.month) as partnership_paid,
  (select coalesce(sum(amount), 0) from public.revenue_records r where r.source = 'advertising' and date_trunc('month', r.received_on) = m.month) as advertising_paid,
  (select coalesce(sum(amount), 0) from public.revenue_records r where r.source = 'other' and date_trunc('month', r.received_on) = m.month) as other_paid
from months m
order by m.month;

create view public.stats_by_brand with (security_invoker = true) as
select b.id as brand_id, b.name, b.kind,
  (select count(*) from public.analytics_events e where e.brand_id = b.id and e.event_type = 'storefront_view' and e.created_at > now() - interval '30 days') as storefront_views_30d,
  (select count(*) from public.analytics_events e where e.brand_id = b.id and e.event_type = 'product_view' and e.created_at > now() - interval '30 days') as product_views_30d,
  (select count(*) from public.affiliate_clicks c where c.brand_id = b.id and c.clicked_at > now() - interval '30 days') as outbound_clicks_30d,
  (select count(*) from public.conversions v join public.products p on p.id = v.product_id where p.brand_id = b.id and v.status in ('approved','paid')) as confirmed_conversions
from public.brands b;

create view public.stats_featured with (security_invoker = true) as
select f.id as featured_id, p.name as product_name, f.position, f.is_active, f.starts_at, f.ends_at,
  (select count(*) from public.analytics_events e where e.featured_id = f.id and e.event_type = 'featured_view') as views,
  (select count(*) from public.affiliate_clicks c where c.featured_id = f.id) as clicks
from public.featured_products f join public.products p on p.id = f.product_id;

create view public.stats_campaigns with (security_invoker = true) as
select a.id as campaign_id, a.name, a.placement, a.status, a.starts_at, a.ends_at,
  (select count(*) from public.analytics_events e where e.campaign_id = a.id and e.event_type = 'campaign_impression') as impressions,
  (select count(*) from public.affiliate_clicks c where c.campaign_id = a.id) as clicks
from public.advertising_campaigns a;

-- =====================================================================
-- 11. SÉCURITÉ : RLS
-- =====================================================================
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.audit_logs enable row level security;
alter table public.error_logs enable row level security;
alter table public.sectors enable row level security;
alter table public.brands enable row level security;
alter table public.brand_sectors enable row level security;
alter table public.storefronts enable row level security;
alter table public.storefront_sections enable row level security;
alter table public.media enable row level security;
alter table public.affiliate_programs enable row level security;
alter table public.products enable row level security;
alter table public.price_history enable row level security;
alter table public.price_checks enable row level security;
alter table public.promotions enable row level security;
alter table public.featured_products enable row level security;
alter table public.home_blocks enable row level security;
alter table public.affiliate_links enable row level security;
alter table public.commercial_offers enable row level security;
alter table public.partnerships enable row level security;
alter table public.advertising_campaigns enable row level security;
alter table public.affiliate_clicks enable row level security;
alter table public.conversions enable row level security;
alter table public.revenue_records enable row level security;
alter table public.brand_requests enable row level security;
alter table public.analytics_events enable row level security;

-- Profils et rôles
create policy "profil personnel" on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy "admin gère les profils" on public.profiles for update using (public.is_admin()) with check (public.is_admin());
create policy "lecture de ses rôles" on public.user_roles for select using (user_id = auth.uid() or public.is_admin());
create policy "admin gère les rôles" on public.user_roles for all using (public.is_admin()) with check (public.is_admin());

-- Journaux
create policy "admin lit le journal" on public.audit_logs for select using (public.is_admin());
create policy "admin lit les erreurs" on public.error_logs for select using (public.is_admin());
create policy "admin traite les erreurs" on public.error_logs for update using (public.is_admin()) with check (public.is_admin());
create policy "le site signale ses erreurs" on public.error_logs for insert to anon, authenticated with check (source = 'frontend' and resolved = false);

-- Contenus publics (lecture si publié, écriture équipe)
create policy "secteurs publics" on public.sectors for select using (is_active or public.is_staff());
create policy "équipe gère les secteurs" on public.sectors for all using (public.is_staff()) with check (public.is_staff());

create policy "marques publiées" on public.brands for select using (status = 'published' or public.is_staff());
create policy "équipe gère les marques" on public.brands for all using (public.is_staff()) with check (public.is_staff());

create policy "secteurs des marques publiées" on public.brand_sectors for select using (
  exists (select 1 from public.brands b where b.id = brand_id and (b.status = 'published' or public.is_staff())));
create policy "équipe gère secteurs des marques" on public.brand_sectors for all using (public.is_staff()) with check (public.is_staff());

create policy "vitrines publiées" on public.storefronts for select using (
  (status = 'published' and exists (select 1 from public.brands b where b.id = brand_id and b.status = 'published')) or public.is_staff());
create policy "équipe gère les vitrines" on public.storefronts for all using (public.is_staff()) with check (public.is_staff());

create policy "sections visibles" on public.storefront_sections for select using (
  (is_visible and exists (select 1 from public.storefronts s join public.brands b on b.id = s.brand_id
     where s.id = storefront_id and s.status = 'published' and b.status = 'published')) or public.is_staff());
create policy "équipe gère les sections" on public.storefront_sections for all using (public.is_staff()) with check (public.is_staff());

create policy "médias des marques publiées" on public.media for select using (
  brand_id is null or exists (select 1 from public.brands b where b.id = brand_id and b.status = 'published') or public.is_staff());
create policy "équipe gère les médias" on public.media for all using (public.is_staff()) with check (public.is_staff());

create policy "produits publiés" on public.products for select using (
  (status = 'published' and exists (select 1 from public.brands b where b.id = brand_id and b.status = 'published')) or public.is_staff());
create policy "équipe gère les produits" on public.products for all using (public.is_staff()) with check (public.is_staff());

create policy "équipe lit l'historique" on public.price_history for select using (public.is_staff());
create policy "équipe lit les vérifications" on public.price_checks for select using (public.is_staff());

create policy "promotions publiées" on public.promotions for select using (
  (status = 'published' and verification_status = 'verified'
   and exists (select 1 from public.brands b where b.id = brand_id and b.status = 'published')) or public.is_staff());
create policy "équipe gère les promotions" on public.promotions for all using (public.is_staff()) with check (public.is_staff());

create policy "pépites actives" on public.featured_products for select using (is_active or public.is_staff());
create policy "équipe gère les pépites" on public.featured_products for all using (public.is_staff()) with check (public.is_staff());

create policy "blocs d'accueil actifs" on public.home_blocks for select using (is_active or public.is_staff());
create policy "équipe gère l'accueil" on public.home_blocks for all using (public.is_staff()) with check (public.is_staff());

create policy "offres activées" on public.commercial_offers for select using (is_active or public.is_admin());
create policy "admin gère les offres" on public.commercial_offers for all using (public.is_admin()) with check (public.is_admin());

create policy "campagnes actives" on public.advertising_campaigns for select using (
  (status = 'active' and starts_at <= now() and ends_at > now()) or public.is_admin());
create policy "admin gère les campagnes" on public.advertising_campaigns for all using (public.is_admin()) with check (public.is_admin());

-- Données commerciales : administrateurs uniquement
create policy "admin programmes" on public.affiliate_programs for all using (public.is_admin()) with check (public.is_admin());
create policy "admin liens affiliés" on public.affiliate_links for all using (public.is_admin()) with check (public.is_admin());
create policy "admin partenariats" on public.partnerships for all using (public.is_admin()) with check (public.is_admin());
create policy "admin clics" on public.affiliate_clicks for select using (public.is_admin());
create policy "admin conversions" on public.conversions for all using (public.is_admin()) with check (public.is_admin());
create policy "admin revenus" on public.revenue_records for all using (public.is_admin()) with check (public.is_admin());

-- Demandes des marques : dépôt public, lecture équipe uniquement
create policy "dépôt public d'une demande" on public.brand_requests for insert to anon, authenticated
  with check (status = 'pending' and reviewed_by is null and admin_notes is null and consent);
create policy "équipe lit les demandes" on public.brand_requests for select using (public.is_staff());
create policy "équipe traite les demandes" on public.brand_requests for update using (public.is_staff()) with check (public.is_staff());
create policy "admin supprime les demandes" on public.brand_requests for delete using (public.is_admin());

-- Statistiques : écriture publique limitée, lecture admin
create policy "enregistrement des vues" on public.analytics_events for insert to anon, authenticated with check (true);
create policy "équipe lit les vues" on public.analytics_events for select using (public.is_staff());

-- Fonctions sensibles : pas d'exécution publique
revoke execute on function public.record_price_check(uuid, numeric, public.availability, public.source_kind, text, text) from public, anon;
revoke execute on function public.record_price_failure(uuid, public.source_kind, text, text) from public, anon;
revoke execute on function public.refresh_reference_price(uuid) from public, anon, authenticated;
revoke execute on function public.mark_stale_prices() from public, anon, authenticated;
revoke execute on function public.expire_promotions() from public, anon, authenticated;
grant execute on function public.record_price_check(uuid, numeric, public.availability, public.source_kind, text, text) to authenticated;
grant execute on function public.record_price_failure(uuid, public.source_kind, text, text) to authenticated;

-- Les vues finances et stats ne sont lisibles que via les tables sous-jacentes (RLS admin)
revoke all on public.finance_monthly, public.stats_by_brand, public.stats_featured, public.stats_campaigns from anon;

-- =====================================================================
-- 12. STOCKAGE DES IMAGES
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'])
on conflict (id) do nothing;

create policy "images publiques" on storage.objects for select using (bucket_id = 'media');
create policy "équipe envoie des images" on storage.objects for insert to authenticated with check (bucket_id = 'media' and public.is_staff());
create policy "équipe modifie des images" on storage.objects for update to authenticated using (bucket_id = 'media' and public.is_staff());
create policy "équipe supprime des images" on storage.objects for delete to authenticated using (bucket_id = 'media' and public.is_staff());

-- =====================================================================
-- 13. DONNÉES DE DÉPART (modifiables dans l'admin)
-- =====================================================================
insert into public.sectors (slug, name, position) values
  ('vetements', 'Vêtements', 1),
  ('bijoux', 'Bijoux', 2),
  ('accessoires', 'Accessoires', 3);

insert into public.home_blocks (key, title, body, cta_label, cta_url, position) values
  ('hero', 'Les pépites au meilleur prix', 'Des marques indépendantes à découvrir, des classiques à retrouver, et des prix vérifiés avec leur date.', 'Découvrir les vitrines', '/marques', 1),
  ('brands_cta', 'Votre marque mérite une vitrine', 'PromoFind met en valeur les marques indépendantes. Présentez-nous la vôtre.', 'Proposer ma marque', '/partenaires', 2);

-- =====================================================================
-- 14. HISTORIQUE PUBLIC DES PRIX (lecture seule, produits publiés uniquement)
-- =====================================================================
create or replace function public.public_price_history(_product uuid)
returns table (observed_at timestamptz, price numeric)
language sql stable security definer set search_path = public as $$
  select h.observed_at, h.price from public.price_history h
  join public.products p on p.id = h.product_id
  join public.brands b on b.id = p.brand_id
  where h.product_id = _product and p.status = 'published' and b.status = 'published'
    and h.observed_at > now() - interval '180 days'
  order by h.observed_at desc limit 60;
$$;
grant execute on function public.public_price_history(uuid) to anon, authenticated;

-- =====================================================================
-- 15. PROFILS DES COMPTES DÉJÀ EXISTANTS
-- =====================================================================
insert into public.profiles (id, email) select id, email from auth.users on conflict (id) do nothing;
