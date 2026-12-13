-- Inventory: stock and document status change only through the server.
--
-- Before: any staff login (cashier, POS tablet) could write stock_counts and update inventory_docs directly, so it could set any
-- stock level, decline a sent transfer, edit a pending purchase or hide a closed document. And skwyd_close_inv_doc /
-- skwyd_doc_action ran with the caller's rights, so a non-admin's cost adjustment or received purchase "closed" without
-- changing any cost (owners and admins only may update inventory_items, and a blocked update changes 0 rows without an error).
--
-- After:
--   * skwyd_close_inv_doc and skwyd_doc_action run with the owner's rights, check that the caller is signed-in staff of the
--     document's business, and only touch that business's items. Any staff member can still submit documents, as before.
--   * skwyd_close_inv_doc also closes inventory counts (spot, reason 'count'), stamped with the server's time (the portal used
--     to insert those rows itself with the browser's clock).
--   * skwyd_doc_action has an 'approve' action for purchase orders (it was two separate writes from the browser).
--   * stock_counts: only owners and admins write rows directly. Sales (skwyd_stock_items, skwyd_order_stock) already run
--     with the owner's rights and are unchanged.
--   * inventory_docs: staff other than owners and admins edit drafts only, and can't move a document out of draft.
--
-- Deploy the portal that uses the new count and approve paths before applying this file (the old portal inserts count rows
-- itself, which this blocks for non-admins). Safe to run twice.

begin;

CREATE OR REPLACE FUNCTION public.skwyd_close_inv_doc(p_id text, p_by text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare d inventory_docs; ln jsonb; ing jsonb; it inventory_items; sub inventory_items; cur numeric; n int := 0;
        use_qty numeric; batch_cost numeric; unit_cost numeric; used jsonb := '{}'::jsonb; k text; v_consumed jsonb := '[]'::jsonb;
begin
  -- runs with the owner's rights (stock and costs change only through here), so it checks the business and the signed-in staff itself
  if public.staff_role() is null then raise exception 'Sign in again'; end if;
  select * into d from inventory_docs where id = p_id and company_id = public.skwyd_company() for update;
  if d.id is null then raise exception 'Document not found'; end if;
  if exists (select 1 from jsonb_array_elements(coalesce(d.items, '[]'::jsonb)) l
             where not exists (select 1 from inventory_items i where i.id = l->>'itemId' and i.company_id = d.company_id)) then raise exception 'Item not found'; end if;
  if coalesce(d.ref, '') = '' and d.kind <> 'sheet' then d.ref := skwyd_inv_next_ref(d.kind, d.reason); update inventory_docs set ref = d.ref where id = d.id; end if;
  if d.status = 'closed' then raise exception 'Already closed'; end if;
  if d.kind = 'sheet' then raise exception 'Count sheets are not closed'; end if;
  if jsonb_array_length(d.items) = 0 then raise exception 'Add at least one item'; end if;
  if d.kind in ('quantity','spot','production') and coalesce(d.location_id,'') = '' then raise exception 'Choose a branch or warehouse'; end if;

  for ln in select * from jsonb_array_elements(d.items) loop
    if d.kind = 'spot' and d.reason = 'count' then
      if not exists (select 1 from inventory_items where id = ln->>'itemId' and company_id = d.company_id) then raise exception 'Item not found'; end if;
      insert into stock_counts(branch_id, item_id, qty, counted_at, counted_by, batch, note)
      values (d.location_id, ln->>'itemId', coalesce((ln->>'qty')::numeric, 0), now(), p_by, d.id, d.ref);
    elsif d.kind = 'quantity' then
      select qty into cur from stock_counts where branch_id = d.location_id and item_id = ln->>'itemId' order by counted_at desc limit 1;
      insert into stock_counts(branch_id, item_id, qty, counted_by, batch, note)
      values (d.location_id, ln->>'itemId',
              greatest(0, coalesce(cur,0) + case when d.direction = 'add' then 1 else -1 end * coalesce((ln->>'qty')::numeric,0)),
              p_by, d.ref, 'Quantity adjustment' || coalesce(': ' || d.reason, ''));
    elsif d.kind = 'cost' then
      update inventory_items set cost = (ln->>'cost')::numeric where id = ln->>'itemId' and company_id = d.company_id;
    elsif d.kind = 'production' then
      select * into it from inventory_items where id = ln->>'itemId' and company_id = d.company_id;
      if it.id is null then raise exception 'Item not found'; end if;
      if jsonb_array_length(coalesce(it.ingredients,'[]')) = 0 then raise exception '% has no ingredients. Add them on the item first.', it.name; end if;
      batch_cost := 0;
      for ing in select * from jsonb_array_elements(it.ingredients) loop
        select * into sub from inventory_items where id = ing->>'itemId' and company_id = d.company_id;
        if sub.id is null then continue; end if;
        -- recipe quantity is in the ingredient unit, stock is kept in the storage unit
        use_qty := coalesce((ing->>'qty')::numeric,0) * coalesce((ln->>'qty')::numeric,0) / nullif(coalesce(sub.factor,1),0);
        used := jsonb_set(used, array[sub.id], to_jsonb(coalesce((used->>sub.id)::numeric,0) + use_qty));
        batch_cost := batch_cost + use_qty * coalesce(sub.cost,0);
      end loop;
      -- add what was produced
      select qty into cur from stock_counts where branch_id = d.location_id and item_id = it.id order by counted_at desc limit 1;
      insert into stock_counts(branch_id, item_id, qty, counted_by, batch, note)
      values (d.location_id, it.id, coalesce(cur,0) + coalesce((ln->>'qty')::numeric,0), p_by, d.ref, 'Production');
      unit_cost := batch_cost / nullif((ln->>'qty')::numeric, 0);
      if unit_cost is not null and coalesce(it.costing_method,'fixed') = 'transactions' then
        update inventory_items set cost = round(unit_cost, 5) where id = it.id and company_id = d.company_id;
      end if;
    end if;
    n := n + 1;
  end loop;

  -- production: take the ingredients out of stock (one movement per ingredient)
  if d.kind = 'production' then
    for k in select jsonb_object_keys(used) loop
      select * into sub from inventory_items where id = k and company_id = d.company_id;
      select qty into cur from stock_counts where branch_id = d.location_id and item_id = k order by counted_at desc limit 1;
      insert into stock_counts(branch_id, item_id, qty, counted_by, batch, note)
      values (d.location_id, k, greatest(0, coalesce(cur,0) - (used->>k)::numeric), p_by, d.ref, 'Consumption from production');
      v_consumed := v_consumed || jsonb_build_object('itemId', k, 'qty', round((used->>k)::numeric, 5), 'cost', coalesce(sub.cost,0));
    end loop;
  end if;

  update inventory_docs set status = 'closed', submitted_by = p_by, submitted_at = now(), consumed = v_consumed where id = p_id;
  return jsonb_build_object('ref', d.ref, 'items', n, 'consumed', jsonb_array_length(v_consumed));
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_doc_action(p_id text, p_action text, p_by text DEFAULT NULL::text, p_lines jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare d inventory_docs; ln jsonb; it inventory_items; cur numeric; q numeric; c numeric; new_id text; lines jsonb;
begin
  -- runs with the owner's rights (stock and costs change only through here), so it checks the business and the signed-in staff itself
  if public.staff_role() is null then raise exception 'Sign in again'; end if;
  select * into d from inventory_docs where id = p_id and company_id = public.skwyd_company() for update;
  if d.id is null then raise exception 'Document not found'; end if;
  if exists (select 1 from jsonb_array_elements(coalesce(d.items, '[]'::jsonb) || coalesce(p_lines, '[]'::jsonb)) l
             where not exists (select 1 from inventory_items i where i.id = l->>'itemId' and i.company_id = d.company_id)) then raise exception 'Item not found'; end if;
  if coalesce(d.ref, '') = '' and d.kind <> 'sheet' then d.ref := skwyd_inv_next_ref(d.kind, d.reason); update inventory_docs set ref = d.ref where id = d.id; end if;
  if d.kind not in ('purchase','torder','transfer') then raise exception 'Not a purchase or transfer document'; end if;

  if p_action in ('submit','send') then
    if d.status <> 'draft' then raise exception 'Only drafts can be submitted'; end if;
    if jsonb_array_length(d.items) = 0 then raise exception 'Add at least one item'; end if;
    if coalesce(d.location_id,'') = '' then raise exception 'Choose the branch or warehouse'; end if;
    if d.kind = 'purchase' and coalesce(d.supplier_id,'') = '' then raise exception 'Choose a supplier'; end if;
    if d.kind in ('transfer','torder') and coalesce(d.dest_id,'') = '' then raise exception 'Choose where it goes'; end if;
    if d.kind in ('transfer','torder') and d.dest_id = d.location_id then raise exception 'Source and destination must be different'; end if;
    if d.kind = 'transfer' then
      for ln in select * from jsonb_array_elements(d.items) loop
        perform skwyd_move(d.location_id, ln->>'itemId', -coalesce((ln->>'qty')::numeric,0), p_by, d.ref, 'Transfer out to ' || d.dest_id);
      end loop;
    end if;
    update inventory_docs set status = 'pending', submitted_by = p_by, submitted_at = now() where id = p_id;
    return jsonb_build_object('ref', d.ref, 'status', 'pending');

  elsif p_action = 'receive' then
    if d.status <> 'pending' then raise exception 'Only pending documents can be received'; end if;
    if d.kind = 'torder' then raise exception 'Fulfil a transfer order by creating its transfer'; end if;
    lines := coalesce(p_lines, d.items);
    for ln in select * from jsonb_array_elements(lines) loop
      q := coalesce((ln->>'qty')::numeric, 0);
      if q <= 0 then continue; end if;
      if d.kind = 'purchase' then
        select * into it from inventory_items where id = ln->>'itemId' and company_id = d.company_id;
        c := coalesce((ln->>'cost')::numeric, it.cost, 0);
        select qty into cur from stock_counts where branch_id = d.location_id and item_id = it.id order by counted_at desc limit 1;
        if coalesce(it.costing_method,'fixed') = 'transactions' or coalesce(it.cost,0) = 0 then
          update inventory_items set cost = round(((greatest(coalesce(cur,0),0) * coalesce(it.cost,0)) + q * c) / nullif(greatest(coalesce(cur,0),0) + q, 0), 5) where id = it.id and company_id = d.company_id;
        end if;
        perform skwyd_move(d.location_id, it.id, q, p_by, d.ref, 'Purchase received');
      else
        perform skwyd_move(d.dest_id, ln->>'itemId', q, p_by, d.ref, 'Transfer in from ' || d.location_id);
      end if;
    end loop;
    update inventory_docs set status = 'closed', items = lines, received_by = p_by, received_at = now() where id = p_id;
    return jsonb_build_object('ref', d.ref, 'status', 'closed');

  elsif p_action = 'fulfil' then
    if d.kind <> 'torder' or d.status <> 'pending' then raise exception 'Only pending transfer orders can be fulfilled'; end if;
    -- the warehouse (dest_id) sends to the branch that asked (location_id); the link shows as TO Reference, notes stay empty
    insert into inventory_docs(kind, location_id, dest_id, items, status, created_by, notes, linked_id, business_date)
    values ('transfer', d.dest_id, d.location_id, coalesce(p_lines, d.items), 'draft', p_by, null, d.id, current_date)
    returning id into new_id;
    update inventory_docs set status = 'closed', linked_id = new_id, received_by = p_by, received_at = now() where id = p_id;
    return jsonb_build_object('ref', d.ref, 'transfer', new_id);

  elsif p_action = 'approve' then
    if d.kind <> 'purchase' or d.reason is distinct from 'po' or d.status <> 'pending' then raise exception 'Only pending purchase orders can be approved'; end if;
    insert into inventory_docs(company_id, kind, status, location_id, supplier_id, business_date, direction, linked_id, created_by, items)
    values (d.company_id, 'purchase', 'draft', d.location_id, d.supplier_id, current_date, 'deduct', d.id, p_by,
            (select coalesce(jsonb_agg(jsonb_build_object('itemId', l->>'itemId', 'qty', coalesce((l->>'qty')::numeric, 0),
                     'cost', coalesce((l->>'cost')::numeric, (select i.cost from inventory_items i where i.id = l->>'itemId' and i.company_id = d.company_id), 0))), '[]'::jsonb)
             from jsonb_array_elements(d.items) l))
    returning id into new_id;
    update inventory_docs set status = 'closed', linked_id = new_id, received_by = p_by, received_at = now() where id = p_id;
    return jsonb_build_object('ref', d.ref, 'status', 'closed', 'purchase', new_id);

  elsif p_action = 'reject' then
    if d.status <> 'pending' then raise exception 'Only pending documents can be rejected'; end if;
    if d.kind = 'transfer' then raise exception 'A sent transfer has to be received'; end if;
    update inventory_docs set status = 'rejected', received_by = p_by, received_at = now() where id = p_id;
    return jsonb_build_object('ref', d.ref, 'status', 'rejected');
  end if;
  raise exception 'Unknown action %', p_action;
end $function$
;

-- staff (not owner/admin) edit drafts only, and the row stays a draft; status changes go through skwyd_doc_action / skwyd_close_inv_doc
drop policy if exists "staff edit inv docs" on public.inventory_docs;
create policy "staff edit inv docs" on public.inventory_docs as permissive for update to public
  using ((( select public.staff_role()) = any (array['owner'::text, 'admin'::text])) or ((( select public.staff_role()) is not null) and status = 'draft'))
  with check ((( select public.staff_role()) = any (array['owner'::text, 'admin'::text])) or ((( select public.staff_role()) is not null) and status = 'draft'));

-- new documents start as drafts unless an owner or admin creates them
drop policy if exists "staff add inv docs" on public.inventory_docs;
create policy "staff add inv docs" on public.inventory_docs as permissive for insert to public
  with check ((( select public.staff_role()) = any (array['owner'::text, 'admin'::text])) or ((( select public.staff_role()) is not null) and coalesce(status, 'draft') = 'draft'));

-- stock rows: owners and admins only; everyone else changes stock through documents and sales
drop policy if exists "add stock_counts" on public.stock_counts;
create policy "add stock_counts" on public.stock_counts as permissive for insert to public
  with check ((( select public.staff_role()) = any (array['owner'::text, 'admin'::text])));

commit;
