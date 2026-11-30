-- Accord photo des marques, bannière par URL, polices streetwear
alter table public.brands
  add column if not exists photo_consent_at date,
  add column if not exists photo_consent_note text,
  add column if not exists banner_url text check (banner_url is null or banner_url like 'https://%');

alter table public.storefronts drop constraint if exists storefronts_font_heading_check;
alter table public.storefronts add constraint storefronts_font_heading_check check (font_heading in
  ('cormorant', 'playfair', 'dm_serif', 'fraunces', 'inter', 'manrope', 'space_grotesk', 'anton', 'bebas', 'archivo_black', 'syne', 'unbounded'));
