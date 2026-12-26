-- Galerie photo des pièces + images éditoriales pour Explorer.
-- La photo principale historique reste products.image_url / image_path (jamais modifiée ici).
-- Chaque photo garde son type, son origine, son crédit et la trace de l'accord de la marque.

-- Accord Instagram par marque, distinct de l'accord « photos de la boutique » (photo_consent_at)
alter table public.brands add column if not exists instagram_consent_at date;
alter table public.brands add column if not exists instagram_consent_note text;

create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  position integer not null check (position >= 1),
  image_url text check (image_url is null or image_url like 'https://%'),
  image_path text,
  width integer,
  height integer,
  alt_text text,
  kind text not null default 'produit' check (kind in ('campagne', 'portee', 'detail', 'produit')),
  origin text not null default 'boutique' check (origin in ('boutique', 'instagram', 'marque', 'promofind')),
  credit text,
  source_url text check (source_url is null or source_url like 'https://%'),
  consent_note text,
  is_page_cover boolean not null default false,
  is_explore boolean not null default false,
  kind_checked boolean not null default false,
  created_by uuid,
  created_at timestamptz not null default now(),
  check (image_url is not null or image_path is not null),
  check (origin = 'boutique' or (credit is not null and consent_note is not null)),
  unique (product_id, position)
);
create unique index if not exists product_images_one_url on public.product_images (product_id, image_url) where image_url is not null;
create unique index if not exists product_images_one_cover on public.product_images (product_id) where is_page_cover;
create unique index if not exists product_images_one_explore on public.product_images (product_id) where is_explore;
create index if not exists product_images_product on public.product_images (product_id, position);

-- Une photo Instagram n'est acceptée que si la marque a donné son accord Instagram
create or replace function public.product_images_check_consent() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.origin = 'instagram' and not exists (
    select 1 from public.products p join public.brands b on b.id = p.brand_id
    where p.id = new.product_id and b.instagram_consent_at is not null) then
    raise exception 'Cette marque n''a pas donné son accord pour ses photos Instagram.';
  end if;
  return new;
end $$;
create trigger product_images_check_consent before insert or update of origin, product_id on public.product_images
  for each row execute function public.product_images_check_consent();

alter table public.product_images enable row level security;
-- Visibles seulement pour une pièce publiée d'une marque publiée, avec l'accord correspondant à l'origine de la photo
create policy "photos des pièces publiées" on public.product_images for select using (
  exists (
    select 1 from public.products p join public.brands b on b.id = p.brand_id
    where p.id = product_id and p.status = 'published' and b.status = 'published'
      and case origin when 'boutique' then b.photo_consent_at is not null
                      when 'instagram' then b.instagram_consent_at is not null
                      else true end
  ) or public.is_staff()
);
create policy "équipe gère les photos des pièces" on public.product_images for all using (public.is_staff()) with check (public.is_staff());
grant select on public.product_images to anon, authenticated;
grant insert, update, delete on public.product_images to authenticated;

-- Flux Explorer : une tuile par pièce en stock, avec sa plus belle photo autorisée.
-- Ordre : image Explorer choisie, puis campagne, portée, détail, produit ; à défaut la photo de la fiche.
-- Exclus : marques sans accord photo, enseignes, Rufus Paris (choix éditorial), pièces sans photo.
create or replace view public.explore_feed with (security_invoker = on) as
select p.id, p.slug, p.name, p.brand_slug, p.brand_name, p.current_price, p.currency, p.sector_id,
       p.brand_universes, p.is_new, p.created_at,
       coalesce(img.image_url, p.image_url) as image_url,
       coalesce(img.image_path, p.image_path) as image_path,
       coalesce(img.kind, 'produit') as image_kind,
       img.width, img.height,
       coalesce(img.credit, p.image_credit, p.brand_name) as image_credit,
       p.brand_id, p.brand_kind
from public.public_products p
join public.brands b on b.id = p.brand_id
left join lateral (
  select i.image_url, i.image_path, i.kind, i.width, i.height, i.credit
  from public.product_images i
  -- photo éditoriale (choisie, campagne, portée, détail) ; sinon la photo de la fiche, jamais un guide des tailles
  where i.product_id = p.id and (i.is_explore or i.kind <> 'produit')
  order by i.is_explore desc,
           case i.kind when 'campagne' then 0 when 'portee' then 1 when 'detail' then 2 else 3 end,
           i.position
  limit 1
) img on true
where b.photo_consent_at is not null and b.kind <> 'retailer' and b.slug <> 'rufus-paris'
  and p.availability = 'in_stock' and coalesce(img.image_url, img.image_path, p.image_url, p.image_path) is not null;
grant select on public.explore_feed to anon, authenticated;

-- Import quotidien des photos de boutique des marques avec accord photo (5 h 51 UTC)
select cron.schedule('promofind-import-product-images', '51 5 * * *', $$ select public.call_edge_function('import-product-images'); $$);
