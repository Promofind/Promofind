-- PromoFind : tâches programmées (à exécuter APRÈS le déploiement des Edge Functions)
-- Avant d'exécuter ce fichier, enregistrez deux secrets dans le coffre Supabase (SQL Editor) :
--   select vault.create_secret('https://VOTRE-PROJET.supabase.co', 'project_url');
--   select vault.create_secret('VOTRE_CLE_SERVICE_ROLE', 'service_role_key');
-- La clé reste dans le coffre chiffré de Supabase : elle n'apparaît ni dans ce fichier ni dans le site.

create extension if not exists pg_cron;
create extension if not exists pg_net;

create or replace function public.call_edge_function(_name text) returns bigint
language plpgsql security definer set search_path = public as $$
declare base text; key text; req bigint;
begin
  select decrypted_secret into base from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into key from vault.decrypted_secrets where name = 'service_role_key';
  if base is null or key is null then
    insert into public.error_logs (source, message) values ('edge_function', 'Secrets project_url / service_role_key absents du coffre : tâche ' || _name || ' non lancée');
    return null;
  end if;
  select net.http_post(
    url := base || '/functions/v1/' || _name,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || key),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000
  ) into req;
  return req;
end; $$;
revoke execute on function public.call_edge_function(text) from public, anon, authenticated;

-- Vérification des prix : toutes les heures (chaque produit n'est vérifié que si son délai est atteint)
select cron.schedule('promofind-check-prices', '7 * * * *', $$ select public.call_edge_function('check-prices'); $$);

-- Promotions expirées et prix manuels périmés : toutes les heures, directement en base
select cron.schedule('promofind-maintenance', '37 * * * *', $$ select public.expire_promotions(); select public.mark_stale_prices(); $$);

-- Import des conversions Awin : chaque nuit à 4 h 15 (heure UTC)
select cron.schedule('promofind-import-conversions', '15 4 * * *', $$ select public.call_edge_function('import-conversions'); $$);

-- Nettoyage : statistiques brutes de plus de 13 mois
select cron.schedule('promofind-cleanup', '45 3 * * 0', $$ delete from public.analytics_events where created_at < now() - interval '13 months'; $$);
