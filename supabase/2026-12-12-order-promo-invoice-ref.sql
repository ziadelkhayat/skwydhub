-- Orders keep the automatic promotion the POS applied (its id, name and amount, shown on reprinted receipts)
-- and, on a refund, the invoice number of the order it refunds (printed on the refund receipt).
-- Both POS apps already send these; until now the columns didn't exist so they were left out. Safe to run again.

begin;

alter table public.orders add column if not exists promo jsonb;
alter table public.orders add column if not exists invoice_ref bigint;

-- refunds made before this change: take the invoice number from the order they refund
update public.orders r set invoice_ref = o.invoice_no
  from public.orders o
  where r.refund_of = o.id and r.invoice_ref is null and o.invoice_no is not null;

-- online orders from customers can't set either one: the promotion is worked out on the server
-- (skwyd_order_check), and only the POS makes refunds. Adds one line to the live function.
do $$
declare d text := pg_get_functiondef('public.skwyd_order_check()'::regprocedure);
        a text := 'if tg_op <> ''INSERT'' or new.channel <> ''online'' or who not in (''anon'', ''authenticated'') or staff_role() is not null then return new; end if;';
begin
  if position('new.invoice_ref := null' in d) > 0 then return; end if;
  if position(a in d) = 0 then raise exception 'skwyd_order_check has changed: update this migration'; end if;
  execute replace(d, a, a || E'\n  new.promo := null; new.invoice_ref := null;');
end $$;

commit;
