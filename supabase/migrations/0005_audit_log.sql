-- 0005_audit_log
-- Append-only audit trail for important mutations (CLAUDE.md section 5).
-- Rows are written by a SECURITY DEFINER trigger. Application roles can read their own
-- entries but can never insert, change or delete them.

create table public.audit_log (
  id          bigint generated always as identity primary key,
  owner_id    uuid not null references auth.users (id) on delete cascade,
  actor_id    uuid,
  table_name  text not null,
  record_id   uuid not null,
  operation   text not null check (operation in ('INSERT', 'UPDATE', 'DELETE')),
  old_data    jsonb,
  new_data    jsonb,
  occurred_at timestamptz not null default now()
);

create index audit_log_owner_time_idx on public.audit_log (owner_id, occurred_at desc);
create index audit_log_record_idx on public.audit_log (table_name, record_id);

create or replace function public.write_audit_entry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.audit_log (owner_id, actor_id, table_name, record_id, operation, old_data, new_data)
  values (
    coalesce(new.owner_id, old.owner_id),
    (select auth.uid()),
    tg_table_name,
    coalesce(new.id, old.id),
    tg_op,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end;
$$;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'categories', 'products', 'product_variants',
    'suppliers', 'supplier_contacts', 'supplier_addresses',
    'quotations', 'quotation_items'
  ] loop
    execute format(
      'create trigger %I_audit after insert or update or delete on public.%I
         for each row execute function public.write_audit_entry()',
      table_name, table_name
    );
  end loop;
end
$$;

alter table public.audit_log enable row level security;

create policy "audit_log_owner_read" on public.audit_log for select to authenticated
  using (owner_id = (select auth.uid()));

revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to authenticated;
