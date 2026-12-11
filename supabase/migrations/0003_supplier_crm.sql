-- 0003_supplier_crm
-- Suppliers with their contacts and addresses. Same ownership pattern as 0002.

create table public.suppliers (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name          text not null check (char_length(btrim(name)) between 1 and 200),
  market_area   text check (market_area is null or char_length(btrim(market_area)) between 1 and 120),
  gstin         text check (gstin is null or gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  payment_terms text check (payment_terms is null or char_length(payment_terms) <= 300),
  notes         text check (notes is null or char_length(notes) <= 4000),
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint suppliers_id_owner_key unique (id, owner_id)
);

create unique index suppliers_owner_name_key on public.suppliers (owner_id, lower(name));
create index suppliers_owner_idx on public.suppliers (owner_id);

create table public.supplier_contacts (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  supplier_id uuid not null,
  name        text not null check (char_length(btrim(name)) between 1 and 120),
  role        text check (role is null or char_length(role) <= 80),
  phone       text check (phone is null or phone ~ '^\+?[0-9][0-9 -]{6,18}[0-9]$'),
  email       text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  is_primary  boolean not null default false,
  notes       text check (notes is null or char_length(notes) <= 1000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- A contact is useless without a way to reach it.
  constraint supplier_contacts_reachable check (phone is not null or email is not null),
  constraint supplier_contacts_supplier_fk foreign key (supplier_id, owner_id)
    references public.suppliers (id, owner_id) on delete restrict
);

create index supplier_contacts_supplier_idx on public.supplier_contacts (supplier_id);
create index supplier_contacts_owner_idx on public.supplier_contacts (owner_id);
create unique index supplier_contacts_one_primary_key
  on public.supplier_contacts (supplier_id) where is_primary;

create table public.supplier_addresses (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  supplier_id  uuid not null,
  label        text not null default 'Shop' check (char_length(btrim(label)) between 1 and 60),
  line1        text not null check (char_length(btrim(line1)) between 1 and 200),
  line2        text check (line2 is null or char_length(line2) <= 200),
  locality     text check (locality is null or char_length(locality) <= 120),
  city         text not null check (char_length(btrim(city)) between 1 and 120),
  state        text not null check (char_length(btrim(state)) between 1 and 120),
  postal_code  text check (postal_code is null or postal_code ~ '^[0-9]{6}$'),
  country      text not null default 'IN' check (char_length(country) = 2),
  is_primary   boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint supplier_addresses_supplier_fk foreign key (supplier_id, owner_id)
    references public.suppliers (id, owner_id) on delete restrict
);

create index supplier_addresses_supplier_idx on public.supplier_addresses (supplier_id);
create index supplier_addresses_owner_idx on public.supplier_addresses (owner_id);
create unique index supplier_addresses_one_primary_key
  on public.supplier_addresses (supplier_id) where is_primary;

create trigger suppliers_set_updated_at before update on public.suppliers
  for each row execute function public.set_updated_at();
create trigger supplier_contacts_set_updated_at before update on public.supplier_contacts
  for each row execute function public.set_updated_at();
create trigger supplier_addresses_set_updated_at before update on public.supplier_addresses
  for each row execute function public.set_updated_at();

alter table public.suppliers enable row level security;
alter table public.supplier_contacts enable row level security;
alter table public.supplier_addresses enable row level security;

create policy "suppliers_owner_all" on public.suppliers for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "supplier_contacts_owner_all" on public.supplier_contacts for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "supplier_addresses_owner_all" on public.supplier_addresses for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

revoke all on public.suppliers, public.supplier_contacts, public.supplier_addresses from anon;
grant select, insert, update, delete on public.suppliers, public.supplier_contacts,
  public.supplier_addresses to authenticated;
