-- Tests de sécurité et de logique métier. Chaque test lève une erreur s'il échoue.
\set ON_ERROR_STOP on
set client_min_messages = warning;

-- Comptes de test
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@test.local'),
  ('00000000-0000-0000-0000-00000000000e', 'editor@test.local'),
  ('00000000-0000-0000-0000-00000000000f', 'user@test.local') on conflict do nothing;
insert into public.user_roles (user_id, role) values
  ('00000000-0000-0000-0000-00000000000a', 'admin'),
  ('00000000-0000-0000-0000-00000000000e', 'editor');


-- T1 : profil créé automatiquement
do $$ begin
  if (select count(*) from public.profiles) <> 3 then raise exception 'T1 échec : profils non créés'; end if;
end $$;

-- T2 : un admin crée une marque indépendante -> vitrine + 7 sections créées
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', false); set role authenticated;
insert into public.brands (id, kind, slug, name, status) values
  ('10000000-0000-0000-0000-000000000001', 'independent', 'marque-test', 'Marque test', 'draft'),
  ('10000000-0000-0000-0000-000000000002', 'retailer', 'enseigne-test', 'Enseigne test', 'published');
do $$ begin
  if (select count(*) from public.storefront_sections s join public.storefronts f on f.id = s.storefront_id
      where f.brand_id = '10000000-0000-0000-0000-000000000001') <> 7 then raise exception 'T2 échec'; end if;
  if exists (select 1 from public.storefronts where brand_id = '10000000-0000-0000-0000-000000000002') then
    raise exception 'T2 échec : une enseigne ne doit pas avoir de vitrine'; end if;
end $$;
reset role;

-- T3 : un visiteur ne voit pas une marque en brouillon, voit l'enseigne publiée
select set_config('request.jwt.claims', '{"sub":"","role":"anon"}', false); set role anon;
do $$ begin
  if exists (select 1 from public.brands where slug = 'marque-test') then raise exception 'T3 échec : brouillon visible'; end if;
  if not exists (select 1 from public.brands where slug = 'enseigne-test') then raise exception 'T3 échec : publiée invisible'; end if;
end $$;

-- T4 : un visiteur ne peut rien modifier
do $$ begin
  begin
    insert into public.brands (kind, slug, name) values ('independent', 'pirate', 'Pirate');
    raise exception 'T4 échec : insertion anonyme acceptée';
  exception when insufficient_privilege then null; end;
  update public.brands set name = 'Pirate' where slug = 'enseigne-test';
end $$;
reset role;
do $$ begin
  if (select name from public.brands where slug = 'enseigne-test') <> 'Enseigne test' then raise exception 'T4 échec : modification anonyme'; end if;
end $$;

-- T5 : demande de marque déposable mais jamais lisible publiquement
select set_config('request.jwt.claims', '{"sub":"","role":"anon"}', false); set role anon;
insert into public.brand_requests (brand_name, website_url, description, contact_name, contact_email, consent)
values ('Ma marque', 'https://exemple.fr', 'Une description suffisamment longue pour passer le contrôle.', 'Jo', 'jo@exemple.fr', true);
do $$ begin
  if exists (select 1 from public.brand_requests) then raise exception 'T5 échec : demandes lisibles'; end if;
end $$;
do $$ begin
  begin
    insert into public.brand_requests (brand_name, website_url, description, contact_name, contact_email, consent, status)
    values ('Triche', 'https://exemple.fr', 'Une description suffisamment longue pour passer le contrôle.', 'Jo', 'jo@exemple.fr', true, 'accepted');
    raise exception 'T5 échec : statut forcé accepté';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- T6 : un éditeur ne peut pas publier une vitrine, un admin oui
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e","role":"authenticated"}', false); set role authenticated;
update public.storefronts set status = 'pending_review' where brand_id = '10000000-0000-0000-0000-000000000001';
do $$ begin
  begin
    update public.storefronts set status = 'published' where brand_id = '10000000-0000-0000-0000-000000000001';
    raise exception 'T6 échec : éditeur a publié';
  exception when raise_exception then
    if sqlerrm not like 'Seul un administrateur%' then raise; end if;
  end;
end $$;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', false); set role authenticated;
update public.storefronts set status = 'published' where brand_id = '10000000-0000-0000-0000-000000000001';
do $$ begin
  if (select reviewed_by from public.storefronts where brand_id = '10000000-0000-0000-0000-000000000001') is null then
    raise exception 'T6 échec : validation non tracée'; end if;
  if (select submitted_at from public.storefronts where brand_id = '10000000-0000-0000-0000-000000000001') is null then
    raise exception 'T6 échec : soumission non tracée'; end if;
end $$;

-- T7 : produit, vérification manuelle sans preuve refusée
insert into public.products (id, brand_id, slug, name, product_url, status, current_price)
values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'tee-shirt', 'Tee-shirt', 'https://enseigne.example/tee', 'published', null);
do $$ begin
  begin
    perform public.record_price_check('20000000-0000-0000-0000-000000000001', 20, 'in_stock', 'manual', 'manual', null);
    raise exception 'T7 échec : vérification sans preuve acceptée';
  exception when raise_exception then
    if sqlerrm not like 'Une vérification manuelle exige%' then raise; end if;
  end;
end $$;
reset role;

-- T8 : prix de référence. Historique trop court -> aucune réduction
insert into public.price_history (product_id, price, source, observed_at)
values ('20000000-0000-0000-0000-000000000001', 30, 'manual', now() - interval '10 days');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', false); set role authenticated;
select public.record_price_check('20000000-0000-0000-0000-000000000001', 20, 'in_stock', 'manual', 'manual', 'https://preuve.example/1');
do $$ begin
  if (select discount_percent from public.products where id = '20000000-0000-0000-0000-000000000001') is not null then
    raise exception 'T8 échec : réduction affichée avec moins de 30 jours d''historique'; end if;
end $$;
reset role;

-- T9 : historique de 40 jours à 30 €, puis 20 € -> référence 30, réduction 33 %
delete from public.price_history where product_id = '20000000-0000-0000-0000-000000000001';
insert into public.price_history (product_id, price, source, observed_at) values
  ('20000000-0000-0000-0000-000000000001', 32, 'manual', now() - interval '40 days'),
  ('20000000-0000-0000-0000-000000000001', 30, 'manual', now() - interval '20 days'),
  ('20000000-0000-0000-0000-000000000001', 20, 'manual', now() - interval '1 day');
select public.refresh_reference_price('20000000-0000-0000-0000-000000000001');
do $$ begin
  if (select reference_price from public.products where id = '20000000-0000-0000-0000-000000000001') <> 30 then
    raise exception 'T9 échec : référence attendue 30, obtenue %', (select reference_price from public.products where id = '20000000-0000-0000-0000-000000000001'); end if;
  if (select discount_percent from public.products where id = '20000000-0000-0000-0000-000000000001') <> 33 then
    raise exception 'T9 échec : réduction attendue 33'; end if;
end $$;

-- T10 : le visiteur voit la réduction si vérifié, plus rien si erreur de source
select set_config('request.jwt.claims', '{"sub":"","role":"anon"}', false); set role anon;
do $$ begin
  if (select discount_percent from public.public_products where slug = 'tee-shirt') <> 33 then raise exception 'T10 échec : réduction vérifiée absente'; end if;
end $$;
reset role;
update public.products set verification_status = 'source_error' where id = '20000000-0000-0000-0000-000000000001';
select set_config('request.jwt.claims', '{"sub":"","role":"anon"}', false); set role anon;
do $$ begin
  if (select discount_percent from public.public_products where slug = 'tee-shirt') is not null then raise exception 'T10 échec : réduction non vérifiée exposée'; end if;
end $$;

-- T11 : un visiteur ne peut ni appeler la vérification ni lire les finances ou l'historique
do $$ begin
  begin
    perform public.record_price_check('20000000-0000-0000-0000-000000000001', 1, 'in_stock', 'manual', 'manual', 'https://x.example');
    raise exception 'T11 échec : vérification anonyme acceptée';
  exception when insufficient_privilege then null; end;
  if exists (select 1 from public.price_history) then raise exception 'T11 échec : historique lisible'; end if;
  if exists (select 1 from public.affiliate_programs) then raise exception 'T11 échec : programmes lisibles'; end if;
end $$;
reset role;

-- T12 : trois échecs -> erreur de source et journal
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', false); set role authenticated;
update public.products set verification_status = 'verified', error_count = 0 where id = '20000000-0000-0000-0000-000000000001';
select public.record_price_failure('20000000-0000-0000-0000-000000000001', 'affiliate_feed', 'cron', 'timeout');
select public.record_price_failure('20000000-0000-0000-0000-000000000001', 'affiliate_feed', 'cron', 'timeout');
do $$ begin
  if (select verification_status from public.products where id = '20000000-0000-0000-0000-000000000001') <> 'verified' then
    raise exception 'T12 échec : erreur trop tôt'; end if;
end $$;
select public.record_price_failure('20000000-0000-0000-0000-000000000001', 'affiliate_feed', 'cron', 'timeout');
do $$ begin
  if (select verification_status from public.products where id = '20000000-0000-0000-0000-000000000001') <> 'source_error' then
    raise exception 'T12 échec : statut attendu source_error'; end if;
end $$;
reset role;
do $$ begin
  if not exists (select 1 from public.error_logs where source = 'price_check') then raise exception 'T12 échec : erreur non journalisée'; end if;
end $$;

-- T13 : un éditeur ne voit ni les revenus ni les clics, un admin voit le résumé financier
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e","role":"authenticated"}', false); set role authenticated;
do $$ begin
  begin
    insert into public.revenue_records (source, amount, received_on) values ('affiliate', 10, current_date);
    raise exception 'T13 échec : éditeur a saisi un revenu';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', false); set role authenticated;
insert into public.revenue_records (source, amount, received_on) values ('affiliate', 12.50, current_date);
do $$ begin
  if (select affiliate_paid from public.finance_monthly order by month desc limit 1) <> 12.50 then raise exception 'T13 échec : revenu absent du résumé'; end if;
end $$;
reset role;

-- T14 : promotion vérifiée exige une source, une promotion expirée sort de la vue publique
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', false); set role authenticated;
do $$ begin
  begin
    insert into public.promotions (brand_id, title, verification_status, status) values ('10000000-0000-0000-0000-000000000002', 'Sans source', 'verified', 'published');
    raise exception 'T14 échec : promotion vérifiée sans source';
  exception when check_violation then null; end;
end $$;
insert into public.promotions (brand_id, title, verification_status, status, source_url, ends_at)
values ('10000000-0000-0000-0000-000000000002', 'Fin de série', 'verified', 'published', 'https://enseigne.example/promo', now() + interval '1 hour');
reset role;
select set_config('request.jwt.claims', '{"sub":"","role":"anon"}', false); set role anon;
do $$ begin
  if (select count(*) from public.active_promotions) <> 1 then raise exception 'T14 échec : promotion active invisible'; end if;
end $$;
reset role;
update public.promotions set ends_at = now() - interval '1 minute', starts_at = null;
select public.expire_promotions();
select set_config('request.jwt.claims', '{"sub":"","role":"anon"}', false); set role anon;
do $$ begin
  if (select count(*) from public.active_promotions) <> 0 then raise exception 'T14 échec : promotion expirée visible'; end if;
end $$;
reset role;

-- T15 : le journal d'audit trace les actions
do $$ begin
  if (select count(*) from public.audit_logs) < 5 then raise exception 'T15 échec : journal vide'; end if;
end $$;

-- T16 : conversion rattachée à son clic
insert into public.affiliate_clicks (tracking_id, product_id, is_affiliate) values ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', true);
insert into public.conversions (network_transaction_id, tracking_id, commission_amount, status, transaction_at)
values ('TX1', '30000000-0000-0000-0000-000000000001', 1.20, 'pending', now());
do $$ begin
  if (select product_id from public.conversions where network_transaction_id = 'TX1') is null then raise exception 'T16 échec : conversion non rattachée'; end if;
  if (select commissions_pending from public.finance_monthly order by month desc limit 1) <> 1.20 then raise exception 'T16 échec : commission en attente absente'; end if;
  if (select affiliate_paid from public.finance_monthly order by month desc limit 1) <> 12.50 then raise exception 'T16 échec : une commission en attente a été comptée comme revenu'; end if;
end $$;

select 'TOUS LES TESTS SONT PASSÉS' as resultat;
