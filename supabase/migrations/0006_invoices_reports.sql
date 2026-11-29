-- Facturation, paramètres de l'entreprise, rapports pour les marques
-- Une facture marquée « payée » crée automatiquement la ligne correspondante dans les revenus encaissés.

create table public.business_settings (
  id int primary key default 1 check (id = 1),
  legal_name text,
  trade_name text default 'PromoFind',
  legal_form text,
  siret text,
  vat_number text,
  vat_mention text default 'TVA non applicable, art. 293 B du CGI',
  address text,
  email text,
  phone text,
  iban text,
  bic text,
  payment_terms text default 'Paiement à 30 jours à réception de facture.',
  late_penalty_mention text default 'En cas de retard de paiement : pénalités au taux de 3 fois le taux d''intérêt légal et indemnité forfaitaire pour frais de recouvrement de 40 € (art. L441-10 du Code de commerce). Pas d''escompte pour paiement anticipé.',
  updated_at timestamptz not null default now()
);
insert into public.business_settings (id) values (1) on conflict do nothing;

create type public.invoice_status as enum ('draft', 'sent', 'paid', 'cancelled');

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  number text unique,
  status public.invoice_status not null default 'draft',
  revenue_source public.revenue_source not null default 'partnership',
  partnership_id uuid references public.partnerships(id) on delete set null,
  campaign_id uuid references public.advertising_campaigns(id) on delete set null,
  brand_id uuid references public.brands(id) on delete set null,
  client_name text not null,
  client_address text,
  client_email text,
  client_siret text,
  client_vat text,
  issue_date date not null default current_date,
  due_date date,
  lines jsonb not null default '[]'::jsonb,
  vat_rate numeric(5,2) not null default 0 check (vat_rate >= 0 and vat_rate <= 30),
  total_ht numeric(10,2) not null default 0,
  total_vat numeric(10,2) not null default 0,
  total_ttc numeric(10,2) not null default 0,
  currency text not null default 'EUR',
  notes text,
  sent_at timestamptz,
  paid_on date,
  revenue_record_id uuid references public.revenue_records(id) on delete set null,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint paid_needs_date check (status <> 'paid' or paid_on is not null)
);
create index invoices_status_idx on public.invoices (status, issue_date desc);

-- Calcul des totaux à partir des lignes [{label, quantity, unit_price}], jamais saisis à la main
create or replace function public.invoice_compute() returns trigger
language plpgsql set search_path = public as $$
declare ht numeric := 0; l jsonb;
begin
  for l in select * from jsonb_array_elements(coalesce(new.lines, '[]'::jsonb)) loop
    ht := ht + round(coalesce((l->>'quantity')::numeric, 0) * coalesce((l->>'unit_price')::numeric, 0), 2);
  end loop;
  new.total_ht := ht;
  new.total_vat := round(ht * new.vat_rate / 100, 2);
  new.total_ttc := new.total_ht + new.total_vat;
  -- Numéro définitif attribué à l'émission (suite chronologique sans trou, par année)
  if new.number is null and new.status in ('sent', 'paid') then
    perform pg_advisory_xact_lock(hashtext('promofind_invoice_number'));
    select 'F-' || to_char(new.issue_date, 'YYYY') || '-' || lpad((coalesce(max(split_part(number, '-', 3)::int), 0) + 1)::text, 4, '0')
      into new.number
      from public.invoices where number like 'F-' || to_char(new.issue_date, 'YYYY') || '-%';
  end if;
  if new.status = 'sent' and new.sent_at is null then new.sent_at := now(); end if;
  -- Une facture émise ne se modifie plus (seuls le statut et la date de paiement évoluent)
  if tg_op = 'UPDATE' and old.number is not null and (
      new.lines is distinct from old.lines or new.client_name is distinct from old.client_name
      or new.vat_rate is distinct from old.vat_rate or new.issue_date is distinct from old.issue_date) then
    raise exception 'Une facture émise ne peut plus être modifiée. Annulez-la et créez-en une nouvelle (avoir).';
  end if;
  return new;
end; $$;
create trigger invoices_compute before insert or update on public.invoices
for each row execute function public.invoice_compute();

-- Paiement reçu : création automatique du revenu encaissé
create or replace function public.invoice_paid_to_revenue() returns trigger
language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  if new.status = 'paid' and (tg_op = 'INSERT' or old.status is distinct from 'paid') and new.revenue_record_id is null and new.total_ttc > 0 then
    insert into public.revenue_records (source, amount, currency, received_on, partnership_id, campaign_id, reference, notes, created_by)
    values (new.revenue_source, new.total_ttc, new.currency, new.paid_on, new.partnership_id, new.campaign_id, new.number, 'Facture ' || new.number || ' : ' || new.client_name, auth.uid())
    returning id into rid;
    update public.invoices set revenue_record_id = rid where id = new.id;
  end if;
  return null;
end; $$;
create trigger invoices_paid_revenue after insert or update of status on public.invoices
for each row execute function public.invoice_paid_to_revenue();

create trigger invoices_updated_at before update on public.invoices for each row execute function public.set_updated_at();
create trigger business_settings_updated_at before update on public.business_settings for each row execute function public.set_updated_at();
create trigger invoices_audit after insert or update or delete on public.invoices for each row execute function public.audit_trigger();
create trigger business_settings_audit after insert or update or delete on public.business_settings for each row execute function public.audit_trigger();

alter table public.business_settings enable row level security;
alter table public.invoices enable row level security;
create policy "admin paramètres" on public.business_settings for all using (public.is_admin()) with check (public.is_admin());
create policy "admin factures" on public.invoices for all using (public.is_admin()) with check (public.is_admin());

revoke execute on function public.invoice_paid_to_revenue() from public, anon, authenticated;
revoke execute on function public.invoice_compute() from public, anon, authenticated;

-- Rapport mensuel d'une marque (vues, clics, ventes confirmées), réservé à l'équipe
create or replace function public.brand_monthly_report(_brand uuid, _month date)
returns table (day date, storefront_views bigint, product_views bigint, outbound_clicks bigint)
language sql stable security definer set search_path = public as $$
  select d::date,
    (select count(*) from public.analytics_events e where e.brand_id = _brand and e.event_type = 'storefront_view' and e.created_at::date = d::date),
    (select count(*) from public.analytics_events e where e.brand_id = _brand and e.event_type = 'product_view' and e.created_at::date = d::date),
    (select count(*) from public.affiliate_clicks c where c.brand_id = _brand and c.clicked_at::date = d::date)
  from generate_series(date_trunc('month', _month), date_trunc('month', _month) + interval '1 month' - interval '1 day', interval '1 day') d
  where public.is_staff();
$$;
revoke execute on function public.brand_monthly_report(uuid, date) from public, anon;
grant execute on function public.brand_monthly_report(uuid, date) to authenticated;

create or replace function public.brand_top_products(_brand uuid, _month date)
returns table (product_name text, views bigint, clicks bigint)
language sql stable security definer set search_path = public as $$
  select p.name,
    (select count(*) from public.analytics_events e where e.product_id = p.id and e.event_type = 'product_view' and date_trunc('month', e.created_at) = date_trunc('month', _month)),
    (select count(*) from public.affiliate_clicks c where c.product_id = p.id and date_trunc('month', c.clicked_at) = date_trunc('month', _month))
  from public.products p where p.brand_id = _brand and public.is_staff()
  order by 3 desc, 2 desc limit 10;
$$;
revoke execute on function public.brand_top_products(uuid, date) from public, anon;
grant execute on function public.brand_top_products(uuid, date) to authenticated;
