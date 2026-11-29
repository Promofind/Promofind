\set ON_ERROR_STOP on
set client_min_messages = warning;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', false); set role authenticated;
insert into public.invoices (id, client_name, lines, issue_date) values ('40000000-0000-0000-0000-000000000001', 'Marque X', '[{"label":"Mise en avant","quantity":2,"unit_price":49.5}]', '2026-11-29');
do $$ begin
  if (select total_ttc from public.invoices where id='40000000-0000-0000-0000-000000000001') <> 99 then raise exception 'I1 total'; end if;
  if (select number from public.invoices where id='40000000-0000-0000-0000-000000000001') is not null then raise exception 'I1 brouillon numéroté'; end if;
end $$;
update public.invoices set status='sent' where id='40000000-0000-0000-0000-000000000001';
do $$ begin
  if (select number from public.invoices where id='40000000-0000-0000-0000-000000000001') <> 'F-2026-0001' then raise exception 'I2 numéro %', (select number from public.invoices where id='40000000-0000-0000-0000-000000000001'); end if;
  begin
    update public.invoices set lines='[]' where id='40000000-0000-0000-0000-000000000001';
    raise exception 'I3 facture émise modifiée';
  exception when raise_exception then if sqlerrm not like 'Une facture émise%' then raise; end if; end;
end $$;
insert into public.invoices (client_name, lines, status, issue_date) values ('Marque Y', '[{"label":"Campagne","quantity":1,"unit_price":10}]', 'sent', '2026-12-01');
update public.invoices set status='paid', paid_on='2026-12-05' where id='40000000-0000-0000-0000-000000000001';
do $$ begin
  if (select count(*) from public.invoices where number='F-2026-0002') <> 1 then raise exception 'I4 suite'; end if;
  if not exists (select 1 from public.revenue_records where reference='F-2026-0001' and amount=99) then raise exception 'I5 revenu non créé'; end if;
end $$;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e","role":"authenticated"}', false); set role authenticated;
do $$ begin
  if exists (select 1 from public.invoices) then raise exception 'I6 éditeur voit les factures'; end if;
end $$;
reset role;
select 'FACTURES OK' r;
