-- 0008_quotation_attachments
-- Supplier invoices and quotation photos/PDFs. The file lives in the private
-- "supplier-invoices" bucket under "<owner_id>/<supplier_id>/..."; this table records it.
-- Attachments may be added after a quotation is received: they are evidence, not prices.

create table public.quotation_attachments (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  quotation_id  uuid not null,
  storage_path  text not null unique check (char_length(storage_path) between 3 and 500),
  file_name     text not null check (char_length(btrim(file_name)) between 1 and 200),
  mime_type     text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  size_bytes    integer not null check (size_bytes > 0 and size_bytes <= 10485760),
  uploaded_at   timestamptz not null default now(),
  constraint quotation_attachments_quotation_fk foreign key (quotation_id, owner_id)
    references public.quotations (id, owner_id) on delete restrict,
  -- The file must sit in the owner's own folder, so a row can never point at another owner's object.
  constraint quotation_attachments_owner_folder check (storage_path like (owner_id::text || '/%'))
);

create index quotation_attachments_quotation_idx on public.quotation_attachments (quotation_id);
create index quotation_attachments_owner_idx on public.quotation_attachments (owner_id);

alter table public.quotation_attachments enable row level security;

create policy "quotation_attachments_owner_all" on public.quotation_attachments for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

revoke all on public.quotation_attachments from anon;
grant select, insert, update, delete on public.quotation_attachments to authenticated;
