-- Renforcement après le contrôle de sécurité Supabase
alter function public.set_updated_at() set search_path = public;
alter function public.guard_storefront_insert() set search_path = public;
alter function public.brand_published_at() set search_path = public;
alter function public.jwt_role() set search_path = public;
alter function public.promotion_verified_by() set search_path = public;

-- Fonctions de déclencheurs : jamais appelables directement par l'API
revoke execute on function public.audit_trigger() from public, anon, authenticated;
revoke execute on function public.create_default_storefront() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.link_conversion_click() from public, anon, authenticated;
