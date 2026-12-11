-- 0009_market_visits
-- A visit to a wholesale market and what was observed there: prices, quality, notes.
-- Observations are field notes, not quotations, so they stay editable. The audit trail records changes.

create table public.market_visits (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  visit_date   date not null default current_date,
  market_area  text not null check (char_length(btrim(market_area)) between 1 and 120),
  notes        text check (notes is null or char_length(notes) <= 4000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint market_visits_id_owner_key unique (id, owner_id)
);

create index market_visits_owner_date_idx on public.market_visits (owner_id, visit_date desc);

create table public.market_visit_observations (
  id                   uuid primary key default gen_random_uuid(),
  owner_id             uuid not null default auth.uid() references auth.users (id) on delete cascade,
  market_visit_id      uuid not null,
  observed_item        text not null check (char_length(btrim(observed_item)) between 1 and 200),
  product_variant_id   uuid,
  supplier_id          uuid,
  observed_price       numeric(14,2) not null check (observed_price >= 0),
  quality_rating       smallint check (quality_rating is null or quality_rating between 1 and 5),
  notes                text check (notes is null or char_length(notes) <= 1000),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint market_visit_observations_visit_fk foreign key (market_visit_id, owner_id)
    references public.market_visits (id, owner_id) on delete cascade,
  constraint market_visit_observations_variant_fk foreign key (product_variant_id, owner_id)
    references public.product_variants (id, owner_id) on delete restrict,
  constraint market_visit_observations_supplier_fk foreign key (supplier_id, owner_id)
    references public.suppliers (id, owner_id) on delete restrict
);

create index market_visit_observations_visit_idx on public.market_visit_observations (market_visit_id);
create index market_visit_observations_owner_idx on public.market_visit_observations (owner_id);

create trigger market_visits_set_updated_at before update on public.market_visits
  for each row execute function public.set_updated_at();
create trigger market_visit_observations_set_updated_at before update on public.market_visit_observations
  for each row execute function public.set_updated_at();

alter table public.market_visits enable row level security;
alter table public.market_visit_observations enable row level security;

create policy "market_visits_owner_all" on public.market_visits for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "market_visit_observations_owner_all" on public.market_visit_observations for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

revoke all on public.market_visits, public.market_visit_observations from anon;
grant select, insert, update, delete on public.market_visits, public.market_visit_observations to authenticated;
