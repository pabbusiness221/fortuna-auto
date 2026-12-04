-- =====================================================================
-- Migration : tables complémentaires
-- Tickets  : FA-181 (dépenses, témoignages, documents commerciaux), FA-040
-- Objet    : dépenses hors importation, témoignages publiés, documents commerciaux numérotés,
--            messages et historique des échanges, notifications.
-- =====================================================================

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  category text not null check (length(trim(category)) > 0),
  amount_minor bigint not null check (amount_minor > 0),
  currency_code char(3) not null references public.currencies (code),
  exchange_rate_id uuid references public.exchange_rates (id),
  converted_amount_minor bigint check (converted_amount_minor > 0),
  converted_currency_code char(3) references public.currencies (code),
  incurred_on date not null default current_date,
  description text,
  proof_path text,
  created_by uuid default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  check (
    (exchange_rate_id is null and converted_amount_minor is null and converted_currency_code is null)
    or (exchange_rate_id is not null and converted_amount_minor is not null and converted_currency_code is not null)
  )
);
create index expenses_incurred_idx on public.expenses (incurred_on desc);

create table public.testimonials (
  id uuid primary key default gen_random_uuid(),
  author_name text not null,
  author_city text,
  body text not null check (length(trim(body)) > 0),
  rating smallint check (rating between 1 and 5),
  is_published boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id)
);
create index testimonials_published_idx on public.testimonials (position) where is_published;

-- Documents commerciaux (section 4.11) : numérotation séquentielle continue par type et
-- par année, attribuée par une fonction transactionnelle au Sprint 9 (FA-206).
create type public.document_kind as enum ('reservation_confirmation', 'payment_receipt', 'sales_invoice');

create table public.commercial_documents (
  id uuid primary key default gen_random_uuid(),
  kind public.document_kind not null,
  number text not null unique,
  sequence_year smallint not null,
  sequence_number integer not null check (sequence_number > 0),
  reservation_id uuid references public.reservations (id) on delete restrict,
  payment_id uuid references public.payments (id) on delete restrict,
  sale_id uuid references public.sales (id) on delete restrict,
  storage_path text,
  issued_at timestamptz not null default now(),
  issued_by uuid default auth.uid() references public.profiles (id),
  unique (kind, sequence_year, sequence_number),
  check (
    (kind = 'reservation_confirmation' and reservation_id is not null and payment_id is null and sale_id is null)
    or (kind = 'payment_receipt' and payment_id is not null and reservation_id is null and sale_id is null)
    or (kind = 'sales_invoice' and sale_id is not null and reservation_id is null and payment_id is null)
  )
);

create trigger commercial_documents_no_delete
  before delete on public.commercial_documents
  for each row execute function private.forbid_change();

-- Messages et historique des échanges (sections 4.6, 7), y compris le formulaire de contact.
create type public.message_channel as enum ('web_form', 'whatsapp', 'phone', 'email', 'in_person', 'other');
create type public.message_direction as enum ('inbound', 'outbound', 'internal');

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.customers (id) on delete restrict,
  brokerage_request_id uuid references public.brokerage_requests (id) on delete restrict,
  import_id uuid references public.imports (id) on delete restrict,
  reservation_id uuid references public.reservations (id) on delete restrict,
  channel public.message_channel not null,
  direction public.message_direction not null,
  -- Expéditeur sans fiche client (formulaire de contact).
  sender_name text,
  sender_phone_e164 public.phone_e164,
  sender_email text,
  subject text,
  body text not null check (length(trim(body)) > 0),
  handled_at timestamptz,
  created_by uuid default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now()
);
create index messages_customer_idx on public.messages (customer_id, created_at desc);
create index messages_unhandled_idx on public.messages (created_at desc) where handled_at is null;

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_recipient_idx on public.notifications (recipient_id, created_at desc);

alter table public.expenses enable row level security;
alter table public.testimonials enable row level security;
alter table public.commercial_documents enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;
