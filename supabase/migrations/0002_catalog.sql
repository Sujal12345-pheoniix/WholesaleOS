-- 0002_catalog
-- Categories, products and product variants.
--
-- Ownership model: every business row carries owner_id. Child rows reference their
-- parent with a composite foreign key (parent_id, owner_id), so a row can never point
-- at a parent that belongs to a different owner, even if a client sends the wrong id.
-- RLS (below) limits each signed-in user to rows where owner_id = auth.uid().

-- ---------------------------------------------------------------------------
-- Categories (optional tree: parent_id points to another category of the same owner)
-- ---------------------------------------------------------------------------
create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  parent_id   uuid,
  name        text not null check (char_length(btrim(name)) between 1 and 120),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint categories_id_owner_key unique (id, owner_id),
  constraint categories_parent_fk foreign key (parent_id, owner_id)
    references public.categories (id, owner_id) on delete restrict,
  constraint categories_not_own_parent check (parent_id is null or parent_id <> id)
);

create unique index categories_owner_name_key on public.categories (owner_id, lower(name));
create index categories_parent_idx on public.categories (parent_id);

-- ---------------------------------------------------------------------------
-- Products
-- ---------------------------------------------------------------------------
create table public.products (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category_id      uuid,
  name             text not null check (char_length(btrim(name)) between 1 and 200),
  brand            text check (brand is null or char_length(btrim(brand)) between 1 and 120),
  hsn_code         text check (hsn_code is null or hsn_code ~ '^[0-9]{4,8}$'),
  gst_rate         numeric(5,2) check (gst_rate is null or (gst_rate >= 0 and gst_rate <= 100)),
  unit_of_measure  text not null default 'piece' check (char_length(btrim(unit_of_measure)) between 1 and 30),
  description      text check (description is null or char_length(description) <= 2000),
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint products_id_owner_key unique (id, owner_id),
  constraint products_category_fk foreign key (category_id, owner_id)
    references public.categories (id, owner_id) on delete restrict
);

create index products_owner_idx on public.products (owner_id);
create index products_category_idx on public.products (category_id);
create index products_owner_name_idx on public.products (owner_id, lower(name));

-- ---------------------------------------------------------------------------
-- Product variants: the sellable/comparable unit (e.g. "Basmati 5 kg bag").
-- Quotations price a variant, so comparisons only match identical specifications.
-- ---------------------------------------------------------------------------
create table public.product_variants (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  product_id   uuid not null,
  sku          text check (sku is null or char_length(btrim(sku)) between 1 and 60),
  specification text not null check (char_length(btrim(specification)) between 1 and 200),
  pack_size    numeric(14,3) not null check (pack_size > 0),
  pack_unit    text not null check (char_length(btrim(pack_unit)) between 1 and 30),
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint product_variants_id_owner_key unique (id, owner_id),
  constraint product_variants_product_fk foreign key (product_id, owner_id)
    references public.products (id, owner_id) on delete restrict,
  constraint product_variants_spec_per_product unique (product_id, specification)
);

create unique index product_variants_owner_sku_key
  on public.product_variants (owner_id, sku) where sku is not null;
create index product_variants_product_idx on public.product_variants (product_id);
create index product_variants_owner_idx on public.product_variants (owner_id);

-- ---------------------------------------------------------------------------
-- updated_at maintenance
-- ---------------------------------------------------------------------------
create trigger categories_set_updated_at before update on public.categories
  for each row execute function public.set_updated_at();
create trigger products_set_updated_at before update on public.products
  for each row execute function public.set_updated_at();
create trigger product_variants_set_updated_at before update on public.product_variants
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security: owner-only access for signed-in users. anon has no access.
-- ---------------------------------------------------------------------------
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;

create policy "categories_owner_all" on public.categories for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "products_owner_all" on public.products for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "product_variants_owner_all" on public.product_variants for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

revoke all on public.categories, public.products, public.product_variants from anon;
grant select, insert, update, delete on public.categories, public.products, public.product_variants to authenticated;
