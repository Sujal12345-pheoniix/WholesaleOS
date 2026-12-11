-- 0011_sales_payments_expenses
-- Customers, sales orders, confirmed sales that consume stock, sales returns,
-- payments in and out, expenses, and the financial views used by reports.
--
-- Rules (CLAUDE.md sections 4 and 7):
--   * Sales decrease stock only inside confirm_sale (transactional, valued at moving-average cost).
--   * Profit uses the actual cost of goods sold recorded at confirmation, not the selling price.
--   * Returns restore stock at the same cost they left at, and keep the original sale history.
--   * Gross profit and net profit are reported separately.
--   * Payments are append-only and may never exceed the outstanding balance.
--   * Money is NUMERIC(14,2). Each GST amount is rounded to the paisa, per line.

-- ---------------------------------------------------------------------------
-- Customers
-- ---------------------------------------------------------------------------
create table public.customers (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 160),
  phone       text check (phone is null or phone ~ '^[0-9+ -]{7,20}$'),
  gstin       text check (gstin is null or gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  address     text check (address is null or char_length(address) <= 500),
  notes       text check (notes is null or char_length(notes) <= 2000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint customers_id_owner_key unique (id, owner_id)
);

create unique index customers_owner_name_key on public.customers (owner_id, lower(btrim(name)));
create trigger customers_set_updated_at before update on public.customers
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Sales orders and lines
-- ---------------------------------------------------------------------------
create sequence public.sales_order_number_seq;

create table public.sales_orders (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  customer_id   uuid not null,
  order_number  text not null unique
                default ('SO-' || lpad(nextval('public.sales_order_number_seq')::text, 5, '0')),
  status        text not null default 'draft' check (status in ('draft', 'confirmed', 'cancelled')),
  sale_date     date not null default current_date,
  notes         text check (notes is null or char_length(notes) <= 2000),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint sales_orders_id_owner_key unique (id, owner_id),
  constraint sales_orders_customer_fk foreign key (customer_id, owner_id)
    references public.customers (id, owner_id) on delete restrict
);

create index sales_orders_owner_date_idx on public.sales_orders (owner_id, sale_date desc);
create index sales_orders_customer_idx on public.sales_orders (customer_id);
create trigger sales_orders_set_updated_at before update on public.sales_orders
  for each row execute function public.set_updated_at();

create table public.sales_order_items (
  id                  uuid primary key default gen_random_uuid(),
  owner_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  sales_order_id      uuid not null,
  product_variant_id  uuid not null,
  quantity            numeric(14,3) not null check (quantity > 0),
  unit_price          numeric(14,2) not null check (unit_price >= 0),
  gst_rate            numeric(5,2) not null default 0 check (gst_rate >= 0 and gst_rate <= 100),
  -- Average cost of the variant at confirmation. Set only by confirm_sale.
  unit_cost           numeric(14,2) not null default 0 check (unit_cost >= 0),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint sales_order_items_id_owner_key unique (id, owner_id),
  constraint sales_order_items_one_line_per_variant unique (sales_order_id, product_variant_id),
  constraint sales_order_items_order_fk foreign key (sales_order_id, owner_id)
    references public.sales_orders (id, owner_id) on delete restrict,
  constraint sales_order_items_variant_fk foreign key (product_variant_id, owner_id)
    references public.product_variants (id, owner_id) on delete restrict
);

create index sales_order_items_order_idx on public.sales_order_items (sales_order_id);
create index sales_order_items_variant_idx on public.sales_order_items (product_variant_id);
create index sales_order_items_owner_idx on public.sales_order_items (owner_id);
create trigger sales_order_items_set_updated_at before update on public.sales_order_items
  for each row execute function public.set_updated_at();

-- Header rules: once a sale leaves draft, its customer, date and notes are locked.
-- Status moves only through confirm_sale (posting) or a draft cancellation.
create or replace function public.guard_sales_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  posting boolean := coalesce(current_setting('wholesaleos.posting', true), '') = 'on';
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then
      raise exception 'Only draft sales can be deleted' using errcode = 'P0001';
    end if;
    return old;
  end if;

  if old.status <> 'draft' and (
       new.customer_id is distinct from old.customer_id
    or new.sale_date is distinct from old.sale_date
    or new.notes is distinct from old.notes) then
    raise exception 'Sale % is %; its customer and date are locked', old.order_number, old.status
      using errcode = 'P0001';
  end if;

  if new.status is distinct from old.status then
    if new.status = 'confirmed' and not posting then
      raise exception 'Use confirm to finalise a sale' using errcode = 'P0001';
    end if;
    if (old.status, new.status) not in (('draft', 'confirmed'), ('draft', 'cancelled')) then
      raise exception 'Cannot change a sale from % to %', old.status, new.status
        using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

create trigger sales_orders_guard
  before update or delete on public.sales_orders
  for each row execute function public.guard_sales_order();

-- Lines: editable only while the sale is a draft. unit_cost is written only by confirm_sale.
create or replace function public.guard_sales_order_items()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  parent_status text;
  posting boolean := coalesce(current_setting('wholesaleos.posting', true), '') = 'on';
begin
  select so.status into parent_status
    from public.sales_orders so
   where so.id = coalesce(new.sales_order_id, old.sales_order_id);

  if parent_status is distinct from 'draft' then
    raise exception 'Sale is %; its lines are locked', coalesce(parent_status, 'missing')
      using errcode = 'P0001';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  if tg_op = 'INSERT' then
    if not posting then
      new.unit_cost := 0;
    end if;
  elsif new.unit_cost is distinct from old.unit_cost and not posting then
    raise exception 'Cost is set when the sale is confirmed' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger sales_order_items_guard
  before insert or update or delete on public.sales_order_items
  for each row execute function public.guard_sales_order_items();

-- Confirming a sale: values every line at the current average cost, writes the sale
-- movements (which the stock guard checks for enough stock), then marks the sale confirmed.
create or replace function public.confirm_sale(p_sales_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  header public.sales_orders%rowtype;
  line record;
  average_cost numeric;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  select * into header from public.sales_orders
   where id = p_sales_order_id and owner_id = uid
   for update;
  if not found then
    raise exception 'Sale not found' using errcode = 'P0002';
  end if;
  if header.status <> 'draft' then
    raise exception 'Only draft sales can be confirmed (this sale is %)', header.status
      using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.sales_order_items where sales_order_id = header.id) then
    raise exception 'Add at least one line before confirming' using errcode = 'P0001';
  end if;

  perform set_config('wholesaleos.posting', 'on', true);

  for line in
    select * from public.sales_order_items where sales_order_id = header.id order by id
  loop
    -- Same lock the stock guard takes, so the cost read and the movement are consistent.
    perform pg_advisory_xact_lock(hashtextextended(line.product_variant_id::text, 0));

    select coalesce(sum(m.value) / nullif(sum(m.quantity), 0), 0) into average_cost
      from public.stock_movements m
     where m.product_variant_id = line.product_variant_id and m.owner_id = uid;

    average_cost := round(coalesce(average_cost, 0), 2);

    update public.sales_order_items set unit_cost = average_cost where id = line.id;

    insert into public.stock_movements
      (owner_id, product_variant_id, movement_type, quantity, value, source_table, source_id, note)
    values
      (uid, line.product_variant_id, 'sale', -line.quantity,
       -round(line.quantity * average_cost, 2), 'sales_order_items', line.id, 'Sold');
  end loop;

  update public.sales_orders set status = 'confirmed' where id = header.id;
end;
$$;

-- Cancels a draft sale. Confirmed sales cannot be cancelled; they are reversed with returns.
create or replace function public.cancel_sale(p_sales_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  update public.sales_orders set status = 'cancelled'
   where id = p_sales_order_id and owner_id = uid and status = 'draft';
  if not found then
    raise exception 'Only draft sales can be cancelled' using errcode = 'P0001';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Sales returns (written only by record_sales_return)
-- ---------------------------------------------------------------------------
create table public.sales_returns (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  sales_order_id  uuid not null,
  return_date     date not null default current_date,
  reason          text not null check (char_length(btrim(reason)) between 1 and 300),
  created_at      timestamptz not null default now(),
  constraint sales_returns_id_owner_key unique (id, owner_id),
  constraint sales_returns_order_fk foreign key (sales_order_id, owner_id)
    references public.sales_orders (id, owner_id) on delete restrict
);

create index sales_returns_order_idx on public.sales_returns (sales_order_id);

create table public.sales_return_items (
  id                      uuid primary key default gen_random_uuid(),
  owner_id                uuid not null default auth.uid() references auth.users (id) on delete cascade,
  sales_return_id         uuid not null,
  sales_order_item_id     uuid not null,
  quantity                numeric(14,3) not null check (quantity > 0),
  -- Copied from the sale line when the return is recorded, so later edits cannot change history.
  unit_price              numeric(14,2) not null check (unit_price >= 0),
  gst_rate                numeric(5,2) not null check (gst_rate >= 0 and gst_rate <= 100),
  unit_cost               numeric(14,2) not null check (unit_cost >= 0),
  created_at              timestamptz not null default now(),
  constraint sales_return_items_id_owner_key unique (id, owner_id),
  constraint sales_return_items_return_fk foreign key (sales_return_id, owner_id)
    references public.sales_returns (id, owner_id) on delete restrict,
  constraint sales_return_items_line_fk foreign key (sales_order_item_id, owner_id)
    references public.sales_order_items (id, owner_id) on delete restrict
);

create index sales_return_items_line_idx on public.sales_return_items (sales_order_item_id);

create or replace function public.record_sales_return(
  p_sales_order_id uuid,
  p_lines jsonb,
  p_reason text,
  p_return_date date default current_date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  header public.sales_orders%rowtype;
  return_id uuid;
  line jsonb;
  target public.sales_order_items%rowtype;
  already_returned numeric;
  requested numeric;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  select * into header from public.sales_orders
   where id = p_sales_order_id and owner_id = uid
   for update;
  if not found then
    raise exception 'Sale not found' using errcode = 'P0002';
  end if;
  if header.status <> 'confirmed' then
    raise exception 'Returns can be recorded only for confirmed sales' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'Enter a quantity for at least one line' using errcode = 'P0001';
  end if;
  if nullif(btrim(p_reason), '') is null then
    raise exception 'Give a reason for the return' using errcode = 'P0001';
  end if;

  insert into public.sales_returns (owner_id, sales_order_id, return_date, reason)
  values (uid, header.id, p_return_date, btrim(p_reason))
  returning id into return_id;

  for line in select value from jsonb_array_elements(p_lines) loop
    requested := (line->>'quantity')::numeric;
    if requested <= 0 then
      continue;
    end if;

    select * into target from public.sales_order_items
     where id = (line->>'salesOrderItemId')::uuid and sales_order_id = header.id
     for update;
    if not found then
      raise exception 'That line does not belong to this sale' using errcode = 'P0001';
    end if;

    select coalesce(sum(sri.quantity), 0) into already_returned
      from public.sales_return_items sri
     where sri.sales_order_item_id = target.id;

    if already_returned + requested > target.quantity then
      raise exception 'Cannot return %: only % can still be returned on this line',
        trim_scale(requested), trim_scale(target.quantity - already_returned) using errcode = 'P0001';
    end if;

    insert into public.sales_return_items
      (owner_id, sales_return_id, sales_order_item_id, quantity, unit_price, gst_rate, unit_cost)
    values
      (uid, return_id, target.id, requested, target.unit_price, target.gst_rate, target.unit_cost);

    insert into public.stock_movements
      (owner_id, product_variant_id, movement_type, quantity, value, source_table, source_id, note)
    values
      (uid, target.product_variant_id, 'sale_return', requested,
       round(requested * target.unit_cost, 2), 'sales_return_items', target.id, btrim(p_reason));
  end loop;

  return return_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Payments (append-only). Received from customers or paid to suppliers.
-- ---------------------------------------------------------------------------
create table public.payments (
  id                 uuid primary key default gen_random_uuid(),
  owner_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  direction          text not null check (direction in ('received', 'paid')),
  amount             numeric(14,2) not null check (amount > 0),
  paid_on            date not null default current_date,
  method             text not null check (method in ('cash', 'bank_transfer', 'upi', 'cheque', 'other')),
  reference          text check (reference is null or char_length(reference) <= 100),
  sales_order_id     uuid,
  purchase_order_id  uuid,
  created_at         timestamptz not null default now(),
  constraint payments_id_owner_key unique (id, owner_id),
  constraint payments_sales_fk foreign key (sales_order_id, owner_id)
    references public.sales_orders (id, owner_id) on delete restrict,
  constraint payments_purchase_fk foreign key (purchase_order_id, owner_id)
    references public.purchase_orders (id, owner_id) on delete restrict,
  constraint payments_direction_target check (
    (direction = 'received' and sales_order_id is not null and purchase_order_id is null) or
    (direction = 'paid' and purchase_order_id is not null and sales_order_id is null)
  )
);

create index payments_sales_idx on public.payments (sales_order_id);
create index payments_purchase_idx on public.payments (purchase_order_id);
create index payments_owner_idx on public.payments (owner_id);

-- ---------------------------------------------------------------------------
-- Financial views (security invoker: the caller's RLS applies)
-- ---------------------------------------------------------------------------

-- Each line after returns. Taxable and cost are computed exactly as the ledger values them.
create view public.sales_order_lines_net with (security_invoker = true) as
select
  soi.owner_id,
  soi.sales_order_id,
  soi.id as sales_order_item_id,
  soi.product_variant_id,
  soi.quantity as quantity_sold,
  coalesce(r.quantity_returned, 0) as quantity_returned,
  soi.quantity - coalesce(r.quantity_returned, 0) as quantity_net,
  soi.unit_price,
  soi.gst_rate,
  round(soi.quantity * soi.unit_price, 2) - coalesce(r.returned_taxable, 0) as taxable,
  round(
    (round(soi.quantity * soi.unit_price, 2) - coalesce(r.returned_taxable, 0)) * soi.gst_rate / 100, 2
  ) as gst,
  round(soi.quantity * soi.unit_cost, 2) - coalesce(r.returned_cost, 0) as cost_of_goods_sold
from public.sales_order_items soi
left join lateral (
  select
    sum(sri.quantity) as quantity_returned,
    sum(round(sri.quantity * sri.unit_price, 2)) as returned_taxable,
    sum(round(sri.quantity * sri.unit_cost, 2)) as returned_cost
  from public.sales_return_items sri
  where sri.sales_order_item_id = soi.id
) r on true;

create view public.sales_order_balances with (security_invoker = true) as
select
  so.id as sales_order_id,
  so.owner_id,
  so.status,
  so.sale_date,
  coalesce(l.taxable, 0) as taxable_total,
  coalesce(l.gst, 0) as gst_total,
  coalesce(l.taxable, 0) + coalesce(l.gst, 0) as grand_total,
  coalesce(l.cost_of_goods_sold, 0) as cost_of_goods_sold,
  coalesce(p.paid, 0) as paid_total,
  coalesce(l.taxable, 0) + coalesce(l.gst, 0) - coalesce(p.paid, 0) as balance
from public.sales_orders so
left join (
  select sales_order_id,
         sum(taxable) as taxable,
         sum(gst) as gst,
         sum(cost_of_goods_sold) as cost_of_goods_sold
    from public.sales_order_lines_net
   group by sales_order_id
) l on l.sales_order_id = so.id
left join (
  select sales_order_id, sum(amount) as paid
    from public.payments
   where direction = 'received'
   group by sales_order_id
) p on p.sales_order_id = so.id;

create view public.purchase_order_balances with (security_invoker = true) as
select
  po.id as purchase_order_id,
  po.owner_id,
  po.status,
  po.order_date,
  a.taxable_total,
  a.gst_total,
  a.grand_total,
  coalesce(p.paid, 0) as paid_total,
  a.grand_total - coalesce(p.paid, 0) as balance
from public.purchase_orders po
join public.purchase_order_amounts a on a.purchase_order_id = po.id
left join (
  select purchase_order_id, sum(amount) as paid
    from public.payments
   where direction = 'paid'
   group by purchase_order_id
) p on p.purchase_order_id = po.id;

-- Payment guard: the parent is locked, the payment must be against a live document,
-- and it may not exceed the outstanding balance.
create or replace function public.guard_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  outstanding numeric;
  parent_status text;
begin
  if new.sales_order_id is not null then
    select status into parent_status from public.sales_orders
     where id = new.sales_order_id and owner_id = new.owner_id for update;
    if parent_status is distinct from 'confirmed' then
      raise exception 'Payments can be received only for confirmed sales (this sale is %)',
        coalesce(parent_status, 'missing') using errcode = 'P0001';
    end if;
    select balance into outstanding from public.sales_order_balances
     where sales_order_id = new.sales_order_id;
  else
    select status into parent_status from public.purchase_orders
     where id = new.purchase_order_id and owner_id = new.owner_id for update;
    if parent_status is null or parent_status not in ('placed', 'received_partial', 'received') then
      raise exception 'Payments can be made only for placed purchase orders (this order is %)',
        coalesce(parent_status, 'missing') using errcode = 'P0001';
    end if;
    select balance into outstanding from public.purchase_order_balances
     where purchase_order_id = new.purchase_order_id;
  end if;

  if new.amount > coalesce(outstanding, 0) then
    raise exception 'Payment % exceeds the outstanding balance of %', new.amount, coalesce(outstanding, 0)
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger payments_guard
  before insert on public.payments
  for each row execute function public.guard_payment();

-- Payments are permanent. A mistake is corrected with a new entry, never an edit.
create or replace function public.forbid_payment_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Payments are permanent; record a correcting payment instead' using errcode = 'P0001';
end;
$$;

create trigger payments_immutable
  before update or delete on public.payments
  for each row execute function public.forbid_payment_change();

-- ---------------------------------------------------------------------------
-- Expenses
-- ---------------------------------------------------------------------------
create table public.expenses (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  expense_date  date not null default current_date,
  category      text not null check (char_length(btrim(category)) between 1 and 60),
  description   text not null check (char_length(btrim(description)) between 1 and 300),
  amount        numeric(14,2) not null check (amount > 0),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint expenses_id_owner_key unique (id, owner_id)
);

create index expenses_owner_date_idx on public.expenses (owner_id, expense_date desc);
create trigger expenses_set_updated_at before update on public.expenses
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Profit summary for a period. Gross profit = sales less cost of goods sold.
-- Net profit = gross profit less expenses. Receivables and payables are open balances.
-- ---------------------------------------------------------------------------
create or replace function public.profit_summary(p_from date, p_to date)
returns table (
  taxable_sales numeric,
  gst_collected numeric,
  cost_of_goods_sold numeric,
  gross_profit numeric,
  expenses numeric,
  net_profit numeric,
  receivables numeric,
  payables numeric,
  stock_value numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  with sales as (
    select
      coalesce(sum(b.taxable_total), 0) as taxable,
      coalesce(sum(b.gst_total), 0) as gst,
      coalesce(sum(b.cost_of_goods_sold), 0) as cogs
    from public.sales_order_balances b
    where b.status = 'confirmed' and b.sale_date between p_from and p_to
  ),
  spend as (
    select coalesce(sum(e.amount), 0) as total
    from public.expenses e
    where e.expense_date between p_from and p_to
  ),
  owed_to_us as (
    select coalesce(sum(b.balance), 0) as total
    from public.sales_order_balances b
    where b.status = 'confirmed'
  ),
  owed_by_us as (
    select coalesce(sum(b.balance), 0) as total
    from public.purchase_order_balances b
    where b.status in ('placed', 'received_partial', 'received')
  ),
  stock as (
    select coalesce(sum(m.value), 0) as total from public.stock_movements m
  )
  select
    s.taxable,
    s.gst,
    s.cogs,
    s.taxable - s.cogs,
    sp.total,
    s.taxable - s.cogs - sp.total,
    ow.total,
    ob.total,
    st.total
  from sales s, spend sp, owed_to_us ow, owed_by_us ob, stock st;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security and grants
-- ---------------------------------------------------------------------------
alter table public.customers enable row level security;
alter table public.sales_orders enable row level security;
alter table public.sales_order_items enable row level security;
alter table public.sales_returns enable row level security;
alter table public.sales_return_items enable row level security;
alter table public.payments enable row level security;
alter table public.expenses enable row level security;

create policy "customers_owner_all" on public.customers for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "sales_orders_owner_all" on public.sales_orders for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "sales_order_items_owner_all" on public.sales_order_items for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "sales_returns_owner_read" on public.sales_returns for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "sales_return_items_owner_read" on public.sales_return_items for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "payments_owner_read" on public.payments for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "payments_owner_insert" on public.payments for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "expenses_owner_all" on public.expenses for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

revoke all on public.customers, public.sales_orders, public.sales_order_items, public.sales_returns,
  public.sales_return_items, public.payments, public.expenses from anon;
grant select, insert, update, delete on public.customers, public.sales_orders, public.sales_order_items,
  public.expenses to authenticated;
grant select on public.sales_returns, public.sales_return_items, public.payments to authenticated;
grant insert on public.payments to authenticated;
grant usage on sequence public.sales_order_number_seq to authenticated;
grant select on public.sales_order_lines_net, public.sales_order_balances, public.purchase_order_balances
  to authenticated;

revoke execute on function public.confirm_sale(uuid), public.cancel_sale(uuid),
  public.record_sales_return(uuid, jsonb, text, date), public.profit_summary(date, date) from anon, public;
grant execute on function public.confirm_sale(uuid), public.cancel_sale(uuid),
  public.record_sales_return(uuid, jsonb, text, date), public.profit_summary(date, date) to authenticated;
