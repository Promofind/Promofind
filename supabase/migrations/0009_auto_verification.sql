-- Vérification automatique pour tous les produits, présents et futurs.
-- Un produit ajouté à la main avec un lien de boutique passe en « product_page » : la vérification horaire
-- détecte une boutique Shopify (et bascule en « shopify ») ou lit les données structurées de la page.
-- Exception : source_config.keep_manual = true (site qui ne publie pas ses prix de façon lisible).

alter type public.source_kind add value if not exists 'product_page';

-- (à appliquer après validation de la valeur ci-dessus)
create or replace function public.products_auto_source() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.source_kind = 'manual'
     and coalesce(new.product_url, '') ~ '^https://'
     and coalesce(new.source_config->>'keep_manual', 'false') <> 'true' then
    new.source_kind := 'product_page';
    new.next_check_at := null;
  end if;
  return new;
end $$;

drop trigger if exists products_auto_source on public.products;
create trigger products_auto_source before insert or update of source_kind, product_url, source_config
  on public.products for each row execute function public.products_auto_source();
