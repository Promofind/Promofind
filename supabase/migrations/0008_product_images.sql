-- Galerie photo des fiches produits : photos supplémentaires d'une pièce, dans leur ordre.
-- La photo principale reste products.image_url / image_path (inchangée) ; cette table ne contient que les suivantes.
create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  position integer not null check (position >= 1),
  image_url text check (image_url is null or image_url like 'https://%'),
  image_path text,
  width integer,
  height integer,
  alt_text text,
  source text not null default 'boutique officielle de la marque',
  created_at timestamptz not null default now(),
  check (image_url is not null or image_path is not null),
  unique (product_id, position)
);
create unique index if not exists product_images_one_url on public.product_images (product_id, image_url) where image_url is not null;
create index if not exists product_images_product on public.product_images (product_id, position);

alter table public.product_images enable row level security;
-- Visibles seulement pour une pièce publiée d'une marque publiée qui a donné son accord photo
create policy "photos des pièces publiées" on public.product_images for select using (
  exists (
    select 1 from public.products p join public.brands b on b.id = p.brand_id
    where p.id = product_id and p.status = 'published' and b.status = 'published' and b.photo_consent_at is not null
  ) or public.is_staff()
);
create policy "équipe gère les photos des pièces" on public.product_images for all using (public.is_staff()) with check (public.is_staff());
grant select on public.product_images to anon, authenticated;
grant insert, update, delete on public.product_images to authenticated;
