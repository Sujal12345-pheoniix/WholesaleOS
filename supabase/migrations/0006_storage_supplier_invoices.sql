-- 0006_storage_supplier_invoices
-- Private storage bucket for supplier invoices and quotation photos/PDFs.
-- Objects are stored under "<owner_id>/<supplier_id>/<file>". Policies only allow
-- a user to touch objects under their own owner_id folder.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'supplier-invoices',
  'supplier-invoices',
  false,
  10485760,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

create policy "supplier_invoices_owner_select" on storage.objects for select to authenticated
  using (bucket_id = 'supplier-invoices' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "supplier_invoices_owner_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'supplier-invoices' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "supplier_invoices_owner_update" on storage.objects for update to authenticated
  using (bucket_id = 'supplier-invoices' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'supplier-invoices' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "supplier_invoices_owner_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'supplier-invoices' and (storage.foldername(name))[1] = (select auth.uid())::text);
