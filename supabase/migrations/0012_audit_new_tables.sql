-- 0012_audit_new_tables
-- Extends the audit trail (CLAUDE.md section 5) to the business tables added after 0005.
-- Stock movements are excluded: they are already an immutable ledger keyed by bigint id.

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'quotation_attachments', 'market_visits', 'market_visit_observations',
    'purchase_orders', 'purchase_order_items', 'goods_receipts', 'goods_receipt_items',
    'customers', 'sales_orders', 'sales_order_items', 'sales_returns', 'sales_return_items',
    'payments', 'expenses'
  ] loop
    execute format(
      'create trigger %I_audit after insert or update or delete on public.%I
         for each row execute function public.write_audit_entry()',
      table_name, table_name
    );
  end loop;
end
$$;
