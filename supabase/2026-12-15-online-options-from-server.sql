-- Online orders: every option and combo pick is written from the server's own rows, never from what the page sent.
-- Before, the page's own fields stayed on each option (pick "qty", "name", anything else): a combo pick sent with qty 500 was
-- charged once but took 500 items' ingredients off stock when the order closed, a qty that isn't a number stopped the whole
-- order's stock from being taken, and any name reached the kitchen ticket.
-- Now an option is {id, modifierId, name, price}; a combo pick is {id, modifierId 'cmb', name, productId, price, options}.

create or replace function public.skwyd_online_opts(cid text, b text, ty text, p public.products, p_opts jsonb)
returns jsonb language plpgsql stable set search_path = public as $function$
declare kt text := b || ':online:' || ty; opts jsonb; nopt int; charged numeric; lk jsonb; nsel int; mx numeric; mn numeric;
begin
    select coalesce(jsonb_agg(jsonb_build_object('id', x.oid, 'modifierId', x.mid, 'name', x.nm, 'price', x.charged) order by x.ord), '[]'::jsonb), count(*), coalesce(sum(x.charged), 0)
      into opts, nopt, charged
      from (select e.ord, mo.id oid, mo.modifier_id mid, mo.name nm,
              case when row_number() over (partition by l.ord order by coalesce(mo.sort, 999), mo.name, e.ord) <= coalesce(skwyd_price_val(l.l->'free'), 0) then 0
                   else coalesce(skwyd_price_val(l.l->'opts'->mo.id->'price'->(b || ':online:' || ty)), skwyd_price_val(l.l->'opts'->mo.id->'price'->(b || ':online')),
                                 skwyd_price_val(coalesce(mo.custom_prices->(b || ':online'), mo.custom_prices->b)), mo.price, 0) end charged
            from jsonb_array_elements(case when jsonb_typeof(p_opts) = 'array' then p_opts else '[]'::jsonb end) with ordinality e(o, ord)
            join modifier_options mo on mo.id = e.o->>'id' and mo.company_id = cid and not coalesce(mo.deleted, false)
                                    and coalesce(mo.active, true) and not (mo.inactive_branch_ids && array[b, b || ':online', kt]) and not (b = any(mo.out_of_stock_branch_ids))
            join modifiers m on m.id = mo.modifier_id and not coalesce(m.deleted, false)
            join jsonb_array_elements(case when jsonb_typeof(p.modifiers) = 'array' then p.modifiers else '[]'::jsonb end) with ordinality l(l, ord)
              on l.l->>'modifierId' = mo.modifier_id and not coalesce(l.l->'excluded', '[]'::jsonb) ? mo.id
             and not coalesce(l.l->'offTypes', '[]'::jsonb) ? kt
             and not (coalesce(l.l->'opts'->mo.id->'off', '[]'::jsonb) ?| array[b || ':online', kt])) x;
    if nopt <> coalesce(jsonb_array_length(case when jsonb_typeof(p_opts) = 'array' then p_opts end), 0) then
      raise exception 'An option in this order isn''t available anymore';
    end if;
    -- each choice group's limits: no more than its maximum, and its minimum when it has choices left to pick from
    for lk in select * from jsonb_array_elements(case when jsonb_typeof(p.modifiers) = 'array' then p.modifiers else '[]'::jsonb end) loop
      continue when not exists (select 1 from modifiers m where m.id = lk->>'modifierId' and m.company_id = cid and not coalesce(m.deleted, false));
      select count(*) into nsel from jsonb_array_elements(case when jsonb_typeof(p_opts) = 'array' then p_opts else '[]'::jsonb end) e
        join modifier_options mo on mo.id = e->>'id' and mo.company_id = cid and mo.modifier_id = lk->>'modifierId';
      mx := coalesce(skwyd_price_val(lk->'max'), 0); mn := coalesce(skwyd_price_val(lk->'min'), 0);
      if mx > 0 and nsel > mx then raise exception 'An item in this order has too many choices'; end if;
      if mn > 0 and nsel < mn and exists (select 1 from modifier_options mo where mo.modifier_id = lk->>'modifierId' and mo.company_id = cid
             and not coalesce(mo.deleted, false) and coalesce(mo.active, true) and not (mo.inactive_branch_ids && array[b, b || ':online', kt])
             and not (b = any(mo.out_of_stock_branch_ids)) and not coalesce(lk->'excluded', '[]'::jsonb) ? mo.id
             and not coalesce(lk->'offTypes', '[]'::jsonb) ? kt and not (coalesce(lk->'opts'->mo.id->'off', '[]'::jsonb) ?| array[b || ':online', kt])) then
        raise exception 'An item in this order is missing a required choice';
      end if;
    end loop;
  return jsonb_build_object('opts', opts, 'n', nopt, 'charged', charged);
end $function$;
revoke all on function public.skwyd_online_opts(text, text, text, public.products, jsonb) from public, anon, authenticated;

create or replace function public.skwyd_online_combo(cid text, b text, ty text, p public.products, p_opts jsonb)
returns jsonb language plpgsql stable set search_path = public as $function$
declare kt text := b || ':online:' || ty; g jsonb; gi jsonb; pk jsonb; c products; r jsonb; ex numeric; want int; picks jsonb; ml text;
        n_in int := coalesce(jsonb_array_length(case when jsonb_typeof(p_opts) = 'array' then p_opts end), 0); used int := 0; out jsonb := '[]'::jsonb; tot numeric := 0;
begin
  if jsonb_typeof(p.combo->'groups') <> 'array' or jsonb_array_length(p.combo->'groups') = 0 then raise exception 'An item in this order isn''t available anymore'; end if;
  for g in select * from jsonb_array_elements(p.combo->'groups') loop
    want := greatest(1, coalesce(round(skwyd_price_val(g->'pick')), 1))::int;
    select coalesce(jsonb_agg(e order by k), '[]'::jsonb) into picks
      from jsonb_array_elements(case when jsonb_typeof(p_opts) = 'array' then p_opts else '[]'::jsonb end) with ordinality t(e, k)
     where split_part(e->>'id', ':', 1) = 'cmb' and split_part(e->>'id', ':', 2) = g->>'id';
    if jsonb_array_length(picks) < want then raise exception 'An item in this order is missing a required choice'; end if;
    if jsonb_array_length(picks) > want then raise exception 'An item in this order has too many choices'; end if;
    for pk in select * from jsonb_array_elements(picks) loop
      select i into gi from jsonb_array_elements(case when jsonb_typeof(g->'items') = 'array' then g->'items' else '[]'::jsonb end) i where i->>'productId' = pk->>'productId' limit 1;
      select * into c from products where id = pk->>'productId' and company_id = cid and not coalesce(deleted, false) and coalesce(active, true) and combo is null
        and not (inactive_branch_ids && array[b, b || ':online', kt]) and not (b = any(out_of_stock_branch_ids));
      if gi is null or c.id is null then raise exception 'An option in this order isn''t available anymore'; end if;
      r := skwyd_online_opts(cid, b, ty, c, coalesce(pk->'options', '[]'::jsonb));
      ex := greatest(coalesce(skwyd_price_val(gi->'extra'), 0), 0) + (r->>'charged')::numeric;
      -- the pick's name as the page shows it: the item, then its options counted ("Burger (2× Cheese, Onion)")
      select string_agg(case when t.n > 1 then t.n || '× ' else '' end || t.nm, ', ' order by t.first) into ml
        from (select o->>'name' nm, count(*) n, min(k) first from jsonb_array_elements(r->'opts') with ordinality z(o, k) group by o->>'name') t;
      out := out || (jsonb_build_object('id', 'cmb:' || (g->>'id') || ':' || c.id
                       || coalesce(':' || (select string_agg(o->>'id', '.' order by o->>'id') from jsonb_array_elements(r->'opts') o), ''),
                       'modifierId', 'cmb', 'name', c.name || coalesce(' (' || ml || ')', ''), 'productId', c.id, 'price', ex)
                     || case when (r->>'n')::int > 0 then jsonb_build_object('options', r->'opts') else '{}'::jsonb end);
      tot := tot + ex; used := used + 1;
    end loop;
  end loop;
  if used <> n_in then raise exception 'An option in this order isn''t available anymore'; end if;   -- a pick of no group, or another option
  return jsonb_build_object('opts', out, 'n', used, 'charged', tot);
end $function$;
revoke all on function public.skwyd_online_combo(text, text, text, public.products, jsonb) from public, anon, authenticated;
