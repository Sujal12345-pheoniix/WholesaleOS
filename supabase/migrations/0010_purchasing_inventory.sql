-- 0010_purchasing_inventory
-- Purchase orders, goods receiving and the stock ledger.
--
-- Rules (CLAUDE.md sections 4 and 7):
--   * Purchases increase stock only when goods are received.
--   * Stock is never edited directly. Every change is a row in stock_movements.
--   * Stock cannot go negative.
--   * Receiving is partial-safe: received quantity per line can never exceed the ordered quantity.
--   * Stock valuation uses a moving average cost. Sales record the cost they consumed.
--   * Orders are locked once placed, except for receiving, which the database controls.
--
-- Stock writes come only from SECURITY DEFINER functions (receive_goods, adjust_stock, and the
-- sale functions in 0011). Application roles have no direct insert on the ledger or receipts.

create sequence public.purchase_order_number_seq;

-- ---------------------------------------------------------------------------
-- Purchase orders and lines
-- ---------------------------------------------------------------------------
create table public.purchase_orders (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  supplier_id   uuid not null,
  order_number  text not null unique
                default ('PO-' || lpad(nextval('public.purchase_order_number_seq')::text, 5, '0')),
  status        text not null default 'draft'
                check (status in ('draft', 'placed', 'received_partial', 'received', 'cancelled')),
  order_date    date not null default current_date,
  expected_on   date,
  notes         text check (notes is null or char_length(notes) <= 2000),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint purchase_orders_id_owner_key unique (id, owner_id),
  constraint purchase_orders_supplier_fk foreign key (supplier_id, owner_id)
    references public.suppliers (id, owner_id) on delete restrict,
  constraint purchase_orders_expected_after_order check (expected_on is null or expected_on >= order_date)
);

create index purchase_orders_owner_idx on public.purchase_orders (owner_id);
create index purchase_orders_supplier_idx on public.purchase_orders (supplier_id);

create table public.purchase_order_items (
  id                  uuid primary key default gen_random_uuid(),
  owner_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  purchase_order_id   uuid not null,
  product_variant_id  uuid not null,
  quotation_item_id   uuid,
  quantity_ordered    numeric(14,3) not null check (quantity_ordered > 0),
  unit_price          numeric(14,2) not null check (unit_price >= 0),
  gst_rate            numeric(5,2) not null default 0 check (gst_rate >= 0 and gst_rate <= 100),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint purchase_order_items_id_owner_key unique (id, owner_id),
  constraint purchase_order_items_po_fk foreign key (purchase_order_id, owner_id)
    references public.purchase_orders (id, owner_id) on delete restrict,
  constraint purchase_order_items_variant_fk foreign key (product_variant_id, owner_id)
    references public.product_variants (id, owner_id) on delete restrict,
  constraint purchase_order_items_quotation_fk foreign key (quotation_item_id, owner_id)
    references public.quotation_items (id, owner_id) on delete restrict,
  constraint purchase_order_items_one_line_per_variant unique (purchase_order_id, product_variant_id)
);

create index purchase_order_items_po_idx on public.purchase_order_items (purchase_order_id);
create index purchase_order_items_variant_idx on public.purchase_order_items (product_variant_id);
create index purchase_order_items_owner_idx on public.purchase_order_items (owner_id);

-- ---------------------------------------------------------------------------
-- Goods receipts (written only by receive_goods)
-- ---------------------------------------------------------------------------
create table public.goods_receipts (
  id                  uuid primary key default gen_random_uuid(),
  owner_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  purchase_order_id   uuid not null,
  received_on         date not null default current_date,
  notes               text check (notes is null or char_length(notes) <= 1000),
  created_at          timestamptz not null default now(),
  constraint goods_receipts_id_owner_key unique (id, owner_id),
  constraint goods_receipts_po_fk foreign key (purchase_order_id, owner_id)
    references public.purchase_orders (id, owner_id) on delete restrict
);

create index goods_receipts_po_idx on public.goods_receipts (purchase_order_id);

create table public.goods_receipt_items (
  id                        uuid primary key default gen_random_uuid(),
  owner_id                  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goods_receipt_id          uuid not null,
  purchase_order_item_id    uuid not null,
  quantity_received         numeric(14,3) not null check (quantity_received > 0),
  -- Snapshot of the agreed unit price at receipt time. Set by trigger, never by the client.
  unit_cost                 numeric(14,2) not null default 0 check (unit_cost >= 0),
  created_at                timestamptz not null default now(),
  constraint goods_receipt_items_id_owner_key unique (id, owner_id),
  constraint goods_receipt_items_receipt_fk foreign key (goods_receipt_id, owner_id)
    references public.goods_receipts (id, owner_id) on delete restrict,
  constraint goods_receipt_items_poi_fk foreign key (purchase_order_item_id, owner_id)
    references public.purchase_order_items (id, owner_id) on delete restrict
);

create index goods_receipt_items_receipt_idx on public.goods_receipt_items (goods_receipt_id);
create index goods_receipt_items_poi_idx on public.goods_receipt_items (purchase_order_item_id);

-- ---------------------------------------------------------------------------
-- Stock ledger
-- ---------------------------------------------------------------------------
create table public.stock_movements (
  id                  bigint generated always as identity primary key,
  owner_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  product_variant_id  uuid not null,
  movement_type       text not null check (movement_type in ('receipt', 'sale', 'sale_return', 'adjustment')),
  quantity            numeric(14,3) not null check (quantity <> 0),
  value               numeric(14,2) not null default 0,
  source_table        text,
  source_id           uuid,
  note                text check (note is null or char_length(note) <= 300),
  occurred_at         timestamptz not null default now(),
  constraint stock_movements_variant_fk foreign key (product_variant_id, owner_id)
    references public.product_variants (id, owner_id) on delete restrict,
  constraint stock_movements_sign_rules check (
    (movement_type = 'receipt'     and quantity > 0 and value >= 0) or
    (movement_type = 'sale'        and quantity < 0 and value <= 0) or
    (movement_type = 'sale_return' and quantity > 0 and value >= 0) or
    (movement_type = 'adjustment'  and ((quantity > 0 and value >= 0) or (quantity < 0 and value <= 0)))
  )
);

create index stock_movements_variant_idx on public.stock_movements (product_variant_id);
create index stock_movements_owner_time_idx on public.stock_movements (owner_id, occurred_at desc);

-- ---------------------------------------------------------------------------
-- Guards
-- ---------------------------------------------------------------------------

-- Stock can never go negative. The lock serialises concurrent movements for one variant.
create or replace function public.guard_stock_movement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  on_hand numeric;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.product_variant_id::text, 0));
  if new.quantity < 0 then
    select coalesce(sum(m.quantity), 0) into on_hand
      from public.stock_movements m where m.product_variant_id = new.product_variant_id;
    if on_hand + new.quantity < 0 then
      raise exception 'Not enough stock: % on hand, % requested', trim_scale(on_hand), trim_scale(-new.quantity)
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

create trigger stock_movements_guard
  before insert on public.stock_movements
  for each row execute function public.guard_stock_movement();

-- Stock movements are history: they can never be changed or removed.
create or replace function public.forbid_stock_movement_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Stock movements are permanent; post a correction instead'
    using errcode = 'P0001';
end;
$$;

create trigger stock_movements_immutable
  before update or delete on public.stock_movements
  for each row execute function public.forbid_stock_movement_change();

-- Lines are editable only while the order is a draft, and must reference a quotation from the same supplier.
create or replace function public.guard_purchase_order_items()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  parent_status text;
  parent_supplier uuid;
  quoted_supplier uuid;
  quoted_variant uuid;
  target_po uuid;
begin
  target_po := coalesce(new.purchase_order_id, old.purchase_order_id);
  select po.status, po.supplier_id into parent_status, parent_supplier
    from public.purchase_orders po where po.id = target_po;

  if parent_status is distinct from 'draft' then
    raise exception 'Purchase order is %; its lines are locked', coalesce(parent_status, 'missing')
      using errcode = 'P0001';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  if new.quotation_item_id is not null then
    select q.supplier_id, qi.product_variant_id into quoted_supplier, quoted_variant
      from public.quotation_items qi
      join public.quotations q on q.id = qi.quotation_id
     where qi.id = new.quotation_item_id;
    if quoted_supplier is distinct from parent_supplier then
      raise exception 'The quotation is from a different supplier' using errcode = 'P0001';
    end if;
    if quoted_variant is distinct from new.product_variant_id then
      raise exception 'The quotation is for a different product variant' using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

create trigger purchase_order_items_guard
  before insert or update or delete on public.purchase_order_items
  for each row execute function public.guard_purchase_order_items();

-- Status moves forward only. Receipt statuses can be set only while receive_goods is posting.
create or replace function public.guard_purchase_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  posting boolean := coalesce(current_setting('wholesaleos.posting', true), '') = 'on';
  has_receipts boolean;
  line_count integer;
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then
      raise exception 'Only draft purchase orders can be deleted' using errcode = 'P0001';
    end if;
    return old;
  end if;

  if old.status <> 'draft' and (
       new.supplier_id is distinct from old.supplier_id
    or new.order_date is distinct from old.order_date
    or new.expected_on is distinct from old.expected_on
    or new.notes is distinct from old.notes) then
    raise exception 'Purchase order % is %; its supplier and dates are locked', old.order_number, old.status
      using errcode = 'P0001';
  end if;

  if new.status is distinct from old.status then
    if new.status in ('received_partial', 'received') then
      if not posting then
        raise exception 'Goods must be received to change the status to %', new.status
          using errcode = 'P0001';
      end if;
    elsif (old.status, new.status) = ('draft', 'placed') then
      select count(*) into line_count from public.purchase_order_items where purchase_order_id = old.id;
      if line_count = 0 then
        raise exception 'Add at least one line before placing the order' using errcode = 'P0001';
      end if;
    elsif (old.status, new.status) in (('draft', 'cancelled'), ('placed', 'cancelled')) then
      select exists(select 1 from public.goods_receipts where purchase_order_id = old.id) into has_receipts;
      if has_receipts then
        raise exception 'Goods have been received on this order; it cannot be cancelled'
          using errcode = 'P0001';
      end if;
    else
      raise exception 'Cannot change status from % to %', old.status, new.status
        using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

create trigger purchase_orders_guard
  before update or delete on public.purchase_orders
  for each row execute function public.guard_purchase_order();

-- Receiving checks: the order is open, the line belongs to it, and the total never exceeds the order.
-- The row lock serialises concurrent receipts against the same line.
create or replace function public.before_goods_receipt_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  line record;
  receipt_po uuid;
  already_received numeric;
begin
  select gr.purchase_order_id into receipt_po from public.goods_receipts gr where gr.id = new.goods_receipt_id;

  select poi.purchase_order_id, poi.quantity_ordered, poi.unit_price, po.status
    into line
    from public.purchase_order_items poi
    join public.purchase_orders po on po.id = poi.purchase_order_id
   where poi.id = new.purchase_order_item_id
   for update of poi;

  if not found or line.purchase_order_id is distinct from receipt_po then
    raise exception 'That line does not belong to this purchase order' using errcode = 'P0001';
  end if;

  if line.status not in ('placed', 'received_partial') then
    raise exception 'Goods can be received only for placed orders (this order is %)', line.status
      using errcode = 'P0001';
  end if;

  select coalesce(sum(gri.quantity_received), 0) into already_received
    from public.goods_receipt_items gri
   where gri.purchase_order_item_id = new.purchase_order_item_id;

  if already_received + new.quantity_received > line.quantity_ordered then
    raise exception 'Cannot receive %: only % remaining on this line',
      trim_scale(new.quantity_received), trim_scale(line.quantity_ordered - already_received)
      using errcode = 'P0001';
  end if;

  new.unit_cost := line.unit_price;
  return new;
end;
$$;

create trigger goods_receipt_items_before
  before insert on public.goods_receipt_items
  for each row execute function public.before_goods_receipt_item();

-- After a receipt is saved: post the stock and move the order status.
create or replace function public.after_goods_receipt_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_variant uuid;
  target_po uuid;
  still_open boolean;
begin
  select poi.product_variant_id into target_variant
    from public.purchase_order_items poi where poi.id = new.purchase_order_item_id;

  insert into public.stock_movements
    (owner_id, product_variant_id, movement_type, quantity, value, source_table, source_id, note)
  values
    (new.owner_id, target_variant, 'receipt', new.quantity_received,
     round(new.quantity_received * new.unit_cost, 2), 'goods_receipt_items', new.id, 'Goods received');

  select gr.purchase_order_id into target_po from public.goods_receipts gr where gr.id = new.goods_receipt_id;

  select exists (
    select 1
      from public.purchase_order_items poi
      left join lateral (
        select coalesce(sum(gri.quantity_received), 0) as received
          from public.goods_receipt_items gri
         where gri.purchase_order_item_id = poi.id
      ) r on true
     where poi.purchase_order_id = target_po
       and r.received < poi.quantity_ordered
  ) into still_open;

  perform set_config('wholesaleos.posting', 'on', true);
  update public.purchase_orders
     set status = case when still_open then 'received_partial' else 'received' end
   where id = target_po
     and status in ('placed', 'received_partial');

  return new;
end;
$$;

create trigger goods_receipt_items_after
  after insert on public.goods_receipt_items
  for each row execute function public.after_goods_receipt_item();

-- ---------------------------------------------------------------------------
-- Posting functions (the only way to receive goods or adjust stock)
-- ---------------------------------------------------------------------------

-- Receives goods against an order. p_lines: [{"purchaseOrderItemId": "...", "quantity": "4"}, ...]
create or replace function public.receive_goods(
  p_purchase_order_id uuid,
  p_lines jsonb,
  p_received_on date default current_date,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  receipt_id uuid;
  line jsonb;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  perform 1 from public.purchase_orders where id = p_purchase_order_id and owner_id = uid;
  if not found then
    raise exception 'Purchase order not found' using errcode = 'P0002';
  end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'Enter a quantity for at least one line' using errcode = 'P0001';
  end if;

  perform set_config('wholesaleos.posting', 'on', true);

  insert into public.goods_receipts (owner_id, purchase_order_id, received_on, notes)
  values (uid, p_purchase_order_id, p_received_on, nullif(btrim(p_notes), ''))
  returning id into receipt_id;

  for line in select value from jsonb_array_elements(p_lines) loop
    if (line->>'quantity')::numeric <= 0 then
      continue;
    end if;
    insert into public.goods_receipt_items (owner_id, goods_receipt_id, purchase_order_item_id, quantity_received)
    values (uid, receipt_id, (line->>'purchaseOrderItemId')::uuid, (line->>'quantity')::numeric);
  end loop;

  return receipt_id;
end;
$$;

-- Adjusts stock for damage, count corrections and similar. Valued at the current average cost.
create or replace function public.adjust_stock(
  p_product_variant_id uuid,
  p_quantity numeric,
  p_note text
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  average_cost numeric;
  movement_id bigint;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  perform 1 from public.product_variants where id = p_product_variant_id and owner_id = uid;
  if not found then
    raise exception 'Product variant not found' using errcode = 'P0002';
  end if;
  if p_quantity = 0 then
    raise exception 'Adjustment cannot be zero' using errcode = 'P0001';
  end if;
  if nullif(btrim(p_note), '') is null then
    raise exception 'Explain the adjustment' using errcode = 'P0001';
  end if;

  select coalesce(sum(m.value) / nullif(sum(m.quantity), 0), 0) into average_cost
    from public.stock_movements m
   where m.product_variant_id = p_product_variant_id and m.owner_id = uid;

  insert into public.stock_movements
    (owner_id, product_variant_id, movement_type, quantity, value, source_table, note)
  values
    (uid, p_product_variant_id, 'adjustment', p_quantity, round(p_quantity * average_cost, 2), 'product_variants', btrim(p_note))
  returning id into movement_id;

  return movement_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Derived views (security invoker: RLS of the caller applies)
-- ---------------------------------------------------------------------------
create view public.stock_balances with (security_invoker = true) as
select
  m.owner_id,
  m.product_variant_id,
  sum(m.quantity) as quantity_on_hand,
  sum(m.value) as value_on_hand,
  case when sum(m.quantity) > 0 then round(sum(m.value) / sum(m.quantity), 2) else 0 end as average_cost
from public.stock_movements m
group by m.owner_id, m.product_variant_id;

-- Order totals. GST is rounded per line, to the paisa, as in the sales rules.
create view public.purchase_order_amounts with (security_invoker = true) as
select
  po.id as purchase_order_id,
  po.owner_id,
  coalesce(sum(l.taxable), 0) as taxable_total,
  coalesce(sum(l.gst), 0) as gst_total,
  coalesce(sum(l.taxable + l.gst), 0) as grand_total
from public.purchase_orders po
left join (
  select
    poi.purchase_order_id,
    round(poi.quantity_ordered * poi.unit_price, 2) as taxable,
    round(round(poi.quantity_ordered * poi.unit_price, 2) * poi.gst_rate / 100, 2) as gst
  from public.purchase_order_items poi
) l on l.purchase_order_id = po.id
group by po.id, po.owner_id;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.purchase_orders enable row level security;
alter table public.purchase_order_items enable row level security;
alter table public.goods_receipts enable row level security;
alter table public.goods_receipt_items enable row level security;
alter table public.stock_movements enable row level security;

create policy "purchase_orders_owner_all" on public.purchase_orders for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "purchase_order_items_owner_all" on public.purchase_order_items for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- Receipts and the ledger are readable by the owner and writable only through the functions above.
create policy "goods_receipts_owner_read" on public.goods_receipts for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "goods_receipt_items_owner_read" on public.goods_receipt_items for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "stock_movements_owner_read" on public.stock_movements for select to authenticated
  using (owner_id = (select auth.uid()));

revoke all on public.purchase_orders, public.purchase_order_items, public.goods_receipts,
  public.goods_receipt_items, public.stock_movements from anon;
grant select, insert, update, delete on public.purchase_orders, public.purchase_order_items to authenticated;
grant select on public.goods_receipts, public.goods_receipt_items, public.stock_movements to authenticated;
grant usage on sequence public.purchase_order_number_seq to authenticated;
grant select on public.stock_balances, public.purchase_order_amounts to authenticated;
revoke execute on function public.receive_goods(uuid, jsonb, date, text) from anon, public;
revoke execute on function public.adjust_stock(uuid, numeric, text) from anon, public;
grant execute on function public.receive_goods(uuid, jsonb, date, text) to authenticated;
grant execute on function public.adjust_stock(uuid, numeric, text) to authenticated;
