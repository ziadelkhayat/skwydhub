-- Stock transfers: received can't be more than sent, the shortfall is kept and shown, and a sent transfer can be cancelled.
--
-- Before: receiving a transfer added whatever was typed at the destination, even more than was sent (stock appeared from
-- nowhere), the document then kept only the received quantities (what was sent was lost), and a sent transfer could only
-- be received: a wrong one couldn't be undone.
-- After (skwyd_doc_action):
--   receive (transfer): refuses a quantity above what was sent, below 0, or an item that wasn't sent. Each line keeps
--     ordered (sent) and qty (received). The destination gets the sent quantity in, then a "Transfer loss: sent N,
--     received M" row takes the difference out, so Inventory History shows what went missing.
--   cancel (new): a sent transfer that isn't received yet goes back to its source ("Transfer cancelled") and is marked
--     declined.
-- Purchases, transfer orders and purchase orders work as before. Safe to run twice.
begin;

create or replace FUNCTION public.skwyd_doc_action(p_id text, p_action text, p_by text DEFAULT NULL::text, p_lines jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare d inventory_docs; ln jsonb; it inventory_items; cur numeric; q numeric; c numeric; new_id text; lines jsonb; sent numeric; nm text;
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
    if d.kind = 'transfer' then
      -- a transfer receives at most what was sent. Each line keeps both (ordered = sent, qty = received); what didn't arrive
      -- shows in Inventory History as a Transfer loss at the destination (in at the sent quantity, then the loss out)
      if exists (select 1 from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) l where coalesce((l->>'qty')::numeric, 0) < 0) then
        raise exception 'Received quantity can''t be below 0'; end if;
      if exists (select 1 from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) l
                 where not exists (select 1 from jsonb_array_elements(d.items) s where s->>'itemId' = l->>'itemId')) then
        raise exception 'An item that wasn''t sent can''t be received'; end if;
      select i.name into nm
        from (select l->>'itemId' item, sum(coalesce((l->>'qty')::numeric, 0)) got from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) l group by 1) r
        join (select s->>'itemId' item, sum(coalesce((s->>'qty')::numeric, 0)) sent from jsonb_array_elements(d.items) s group by 1) x using (item)
        join inventory_items i on i.id = r.item and i.company_id = d.company_id
       where r.got > x.sent limit 1;
      if nm is not null then raise exception 'Received quantity of % can''t be more than was sent', nm; end if;
      lines := '[]'::jsonb;
      for ln in
        select jsonb_build_object('itemId', x.item, 'ordered', x.sent, 'qty', case when p_lines is null then x.sent else coalesce(r.got, 0) end)
          from (select s->>'itemId' item, sum(coalesce((s->>'qty')::numeric, 0)) sent, min(o) o from jsonb_array_elements(d.items) with ordinality t(s, o) group by 1) x
          left join (select l->>'itemId' item, sum(coalesce((l->>'qty')::numeric, 0)) got from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) l group by 1) r using (item)
         order by x.o
      loop
        sent := (ln->>'ordered')::numeric; q := (ln->>'qty')::numeric;
        if sent > 0 and q >= sent then
          perform skwyd_move(d.dest_id, ln->>'itemId', q, p_by, d.ref, 'Transfer in from ' || d.location_id);
        elsif sent > 0 then
          -- in at the sent quantity, then the loss out: the "in" row is a microsecond earlier, so the history shows the two in order
          select qty into cur from stock_counts where branch_id = d.dest_id and item_id = ln->>'itemId' order by counted_at desc limit 1;
          insert into stock_counts(branch_id, item_id, qty, counted_at, counted_by, batch, note)
          values (d.dest_id, ln->>'itemId', coalesce(cur, 0) + sent, now() - interval '1 microsecond', p_by, d.ref, 'Transfer in from ' || d.location_id),
                 (d.dest_id, ln->>'itemId', coalesce(cur, 0) + q, now(), p_by, d.ref, 'Transfer loss: sent ' || sent || ', received ' || q);
        end if;
        lines := lines || jsonb_build_array(ln);
      end loop;
      update inventory_docs set status = 'closed', items = lines, received_by = p_by, received_at = now() where id = p_id;
      return jsonb_build_object('ref', d.ref, 'status', 'closed', 'items', lines);
    end if;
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

  elsif p_action = 'cancel' then
    -- a sent transfer that hasn't been received: the stock goes back to where it came from
    if d.kind <> 'transfer' or d.status <> 'pending' then raise exception 'Only a sent transfer that isn''t received yet can be cancelled'; end if;
    for ln in select jsonb_build_object('itemId', s->>'itemId', 'qty', sum(coalesce((s->>'qty')::numeric, 0))) from jsonb_array_elements(d.items) s group by s->>'itemId' loop
      perform skwyd_move(d.location_id, ln->>'itemId', (ln->>'qty')::numeric, p_by, d.ref, 'Transfer cancelled, back from ' || d.dest_id);
    end loop;
    update inventory_docs set status = 'rejected', received_by = p_by, received_at = now() where id = p_id;
    return jsonb_build_object('ref', d.ref, 'status', 'rejected');

  elsif p_action = 'reject' then
    if d.status <> 'pending' then raise exception 'Only pending documents can be rejected'; end if;
    if d.kind = 'transfer' then raise exception 'A sent transfer has to be received'; end if;
    update inventory_docs set status = 'rejected', received_by = p_by, received_at = now() where id = p_id;
    return jsonb_build_object('ref', d.ref, 'status', 'rejected');
  end if;
  raise exception 'Unknown action %', p_action;
end $function$
;

commit;
