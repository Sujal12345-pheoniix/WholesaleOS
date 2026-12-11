-- 0004_quotations
-- Supplier quotations and their line items.
--
-- Price history rules (CLAUDE.md section 4):
--   * Quoted and negotiated prices are separate columns.
--   * A quotation leaves 'draft' only by moving forward, and once it has left draft
--     its header facts and its items can never change. Corrections are made by a new
--     quotation, not by editing an old one.
--   * Items can be added, edited or removed only while the quotation is a draft.

create table public.quotations (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  supplier_id  uuid not null,
  reference    text check (reference is null or char_length(btrim(reference)) between 1 and 80),
  quoted_on    date not null default current_date,
  valid_until  date,
  status       text not null default 'draft'
               check (status in ('draft', 'received', 'accepted', 'rejected', 'expired')),
  currency     text not null default 'INR' check (currency = 'INR'),
  notes        text check (notes is null or char_length(notes) <= 4000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint quotations_id_owner_key unique (id, owner_id),
  constraint quotations_supplier_fk foreign key (supplier_id, owner_id)
    references public.suppliers (id, owner_id) on delete restrict,
  constraint quotations_valid_until_after_quoted check (valid_until is null or valid_until >= quoted_on)
);

create index quotations_owner_idx on public.quotations (owner_id);
create index quotations_supplier_idx on public.quotations (supplier_id);
create index quotations_owner_quoted_on_idx on public.quotations (owner_id, quoted_on desc);

create table public.quotation_items (
  id                    uuid primary key default gen_random_uuid(),
  owner_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  quotation_id          uuid not null,
  product_variant_id    uuid not null,
  -- Snapshot of what was quoted, so the history reads correctly even if the variant is renamed.
  item_description      text not null check (char_length(btrim(item_description)) between 1 and 300),
  quoted_unit_price     numeric(14,2) not null check (quoted_unit_price >= 0),
  negotiated_unit_price numeric(14,2) check (negotiated_unit_price is null or negotiated_unit_price >= 0),
  moq                   numeric(14,3) not null default 1 check (moq > 0),
  gst_rate              numeric(5,2) not null default 0 check (gst_rate >= 0 and gst_rate <= 100),
  gst_included          boolean not null default false,
  freight_amount        numeric(14,2) not null default 0 check (freight_amount >= 0),
  warranty_months       integer not null default 0 check (warranty_months >= 0 and warranty_months <= 120),
  notes                 text check (notes is null or char_length(notes) <= 1000),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint quotation_items_id_owner_key unique (id, owner_id),
  constraint quotation_items_quotation_fk foreign key (quotation_id, owner_id)
    references public.quotations (id, owner_id) on delete restrict,
  constraint quotation_items_variant_fk foreign key (product_variant_id, owner_id)
    references public.product_variants (id, owner_id) on delete restrict,
  constraint quotation_items_one_line_per_variant unique (quotation_id, product_variant_id)
);

create index quotation_items_quotation_idx on public.quotation_items (quotation_id);
create index quotation_items_variant_idx on public.quotation_items (product_variant_id);
create index quotation_items_owner_idx on public.quotation_items (owner_id);

-- ---------------------------------------------------------------------------
-- Lifecycle guards
-- ---------------------------------------------------------------------------
create or replace function public.guard_quotation_header()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  item_count integer;
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then
      raise exception 'Quotation % is %; only draft quotations can be deleted', old.id, old.status
        using errcode = 'check_violation';
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' and old.status <> 'draft' then
    if new.supplier_id is distinct from old.supplier_id
       or new.quoted_on is distinct from old.quoted_on
       or new.currency is distinct from old.currency
       or new.reference is distinct from old.reference
       or new.valid_until is distinct from old.valid_until then
      raise exception 'Quotation % is %; its supplier, dates and reference are locked', old.id, old.status
        using errcode = 'check_violation';
    end if;

    if old.status in ('accepted', 'rejected', 'expired') and new.status <> old.status then
      raise exception 'Quotation % is already %; a final status cannot change', old.id, old.status
        using errcode = 'check_violation';
    end if;

    if old.status = 'received' and new.status = 'draft' then
      raise exception 'Quotation % cannot return to draft after it was received', old.id
        using errcode = 'check_violation';
    end if;
  end if;

  -- Receiving a quotation requires at least one priced line.
  if tg_op = 'UPDATE' and old.status = 'draft' and new.status <> 'draft' then
    select count(*) into item_count from public.quotation_items where quotation_id = new.id;
    if item_count = 0 then
      raise exception 'Quotation % needs at least one item before it can leave draft', new.id
        using errcode = 'check_violation';
    end if;
  end if;

  return new;
end;
$$;

create trigger quotations_guard
  before update or delete on public.quotations
  for each row execute function public.guard_quotation_header();

create or replace function public.guard_quotation_items()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  parent_status text;
  target_quotation uuid;
begin
  target_quotation := coalesce(new.quotation_id, old.quotation_id);

  select status into parent_status from public.quotations where id = target_quotation;

  if tg_op = 'UPDATE' and new.quotation_id is distinct from old.quotation_id then
    raise exception 'A quotation item cannot be moved to another quotation'
      using errcode = 'check_violation';
  end if;

  if parent_status is distinct from 'draft' then
    raise exception 'Quotation % is %; its items are locked to keep price history',
      target_quotation, coalesce(parent_status, 'missing')
      using errcode = 'check_violation';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger quotation_items_guard
  before insert or update or delete on public.quotation_items
  for each row execute function public.guard_quotation_items();

create trigger quotations_set_updated_at before update on public.quotations
  for each row execute function public.set_updated_at();
create trigger quotation_items_set_updated_at before update on public.quotation_items
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.quotations enable row level security;
alter table public.quotation_items enable row level security;

create policy "quotations_owner_all" on public.quotations for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "quotation_items_owner_all" on public.quotation_items for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

revoke all on public.quotations, public.quotation_items from anon;
grant select, insert, update, delete on public.quotations, public.quotation_items to authenticated;
