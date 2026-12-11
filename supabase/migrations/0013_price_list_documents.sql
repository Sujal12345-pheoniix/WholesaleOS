-- 0013_price_list_documents
-- Price lists and product lists that arrive as photos or PDFs.
--
-- A source document is either a dealer's quotation (linked to a supplier) or the shop's own
-- product list (no supplier). The file itself lives in Cloudinary as an authenticated (private)
-- asset under the owner's folder. Lines are read from the file, stored here, and become
-- quotations or products only after the user reviews them (CLAUDE.md section 4: never silently
-- overwrite, and never treat an unverified alternative as equivalent).

create table public.source_documents (
  id                    uuid primary key default gen_random_uuid(),
  owner_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind                  text not null check (kind in ('dealer_quote', 'own_catalog')),
  supplier_id           uuid,
  quotation_id          uuid,
  file_name             text not null check (char_length(btrim(file_name)) between 1 and 200),
  mime_type             text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  size_bytes            integer not null check (size_bytes > 0 and size_bytes <= 10485760),
  storage_public_id     text not null unique check (char_length(storage_public_id) between 3 and 300),
  storage_resource_type text not null check (storage_resource_type in ('image', 'raw')),
  status                text not null default 'uploaded'
                        check (status in ('uploaded', 'extracting', 'extracted', 'failed', 'reviewed')),
  error_message         text check (error_message is null or char_length(error_message) <= 300),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint source_documents_id_owner_key unique (id, owner_id),
  constraint source_documents_kind_supplier check (
    (kind = 'dealer_quote' and supplier_id is not null) or (kind = 'own_catalog' and supplier_id is null)
  ),
  constraint source_documents_supplier_fk foreign key (supplier_id, owner_id)
    references public.suppliers (id, owner_id) on delete restrict,
  constraint source_documents_quotation_fk foreign key (quotation_id, owner_id)
    references public.quotations (id, owner_id) on delete restrict,
  -- The stored file must sit under the owner's own folder.
  constraint source_documents_owner_folder check (storage_public_id like (owner_id::text || '/%'))
);

create index source_documents_owner_idx on public.source_documents (owner_id, created_at desc);
create trigger source_documents_set_updated_at before update on public.source_documents
  for each row execute function public.set_updated_at();

create table public.extracted_lines (
  id                    uuid primary key default gen_random_uuid(),
  owner_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  document_id           uuid not null,
  line_no               integer not null check (line_no > 0),
  description           text not null check (char_length(btrim(description)) between 1 and 300),
  specification         text check (specification is null or char_length(specification) <= 200),
  pack_unit             text check (pack_unit is null or char_length(pack_unit) <= 30),
  unit_price            numeric(14,2) check (unit_price is null or unit_price >= 0),
  gst_rate              numeric(5,2) check (gst_rate is null or (gst_rate >= 0 and gst_rate <= 100)),
  moq                   numeric(14,3) check (moq is null or moq > 0),
  notes                 text check (notes is null or char_length(notes) <= 500),
  suggested_variant_id  uuid,
  suggestion_score      numeric(4,3) check (suggestion_score is null or (suggestion_score >= 0 and suggestion_score <= 1)),
  chosen_variant_id     uuid,
  included              boolean not null default true,
  created_at            timestamptz not null default now(),
  constraint extracted_lines_id_owner_key unique (id, owner_id),
  constraint extracted_lines_line_per_document unique (document_id, line_no),
  constraint extracted_lines_document_fk foreign key (document_id, owner_id)
    references public.source_documents (id, owner_id) on delete cascade,
  constraint extracted_lines_suggested_fk foreign key (suggested_variant_id, owner_id)
    references public.product_variants (id, owner_id) on delete set null (suggested_variant_id),
  constraint extracted_lines_chosen_fk foreign key (chosen_variant_id, owner_id)
    references public.product_variants (id, owner_id) on delete restrict
);

create index extracted_lines_document_idx on public.extracted_lines (document_id);
create index extracted_lines_owner_idx on public.extracted_lines (owner_id);

alter table public.source_documents enable row level security;
alter table public.extracted_lines enable row level security;

create policy "source_documents_owner_all" on public.source_documents for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "extracted_lines_owner_all" on public.extracted_lines for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

revoke all on public.source_documents, public.extracted_lines from anon;
grant select, insert, update, delete on public.source_documents, public.extracted_lines to authenticated;

do $$
declare
  table_name text;
begin
  foreach table_name in array array['source_documents', 'extracted_lines'] loop
    execute format(
      'create trigger %I_audit after insert or update or delete on public.%I
         for each row execute function public.write_audit_entry()',
      table_name, table_name
    );
  end loop;
end
$$;
