-- Inventory history: every change in the dates picked, not only the newest 3,000.
--
-- Before: skwyd_inv_history stopped at 3,000 rows, and the portal only got the first 1,000 of them (Supabase sends at most
-- 1,000 rows a request), so Inventory History and the Summary's "most wasted / most used" lists left changes out for a
-- busy month. Rows with the same time (one document saves many items at once) also had no fixed order, so reading them
-- 1,000 at a time could skip or repeat some.
-- After: no 3,000 limit, and rows sort by time and then id, so the portal reads them all, 1,000 at a time. Same columns,
-- same rules (staff of the business only). Safe to run twice.
begin;

create or replace function public.skwyd_inv_history(p_from timestamp with time zone, p_to timestamp with time zone, p_loc text default null::text, p_item text default null::text)
 returns table(id text, branch_id text, item_id text, qty numeric, delta numeric, counted_at timestamp with time zone, counted_by text, batch text, note text)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select x.id, x.branch_id, x.item_id, x.qty, x.delta, x.counted_at, x.counted_by, x.batch, x.note from (
    select s.id::text id, s.branch_id::text branch_id, s.item_id::text item_id, s.qty,
           s.qty - coalesce(lag(s.qty) over (partition by s.branch_id, s.item_id order by s.counted_at, s.id), 0) delta,
           s.counted_at, s.counted_by::text counted_by, s.batch::text batch, s.note::text note
      from stock_counts s
     where s.company_id = skwyd_company()
       and (p_loc is null or s.branch_id::text = p_loc) and (p_item is null or s.item_id::text = p_item) and s.counted_at <= p_to
  ) x
  where x.counted_at >= p_from and staff_role() is not null
  order by x.counted_at desc, x.id desc
$function$;

commit;
