-- Ajout automatique des nouveautés : date du dernier passage par marque (départ : aujourd'hui, pour ne prendre que les vraies nouveautés)
alter table public.brands add column if not exists last_import_at timestamptz;
update public.brands set last_import_at = now() where last_import_at is null;
-- Passage quotidien à 5 h 31 UTC, avant la vérification des prix du matin
select cron.schedule('promofind-import-new-products', '31 5 * * *', $$ select public.call_edge_function('import-new-products'); $$);
