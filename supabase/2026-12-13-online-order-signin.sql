-- Online orders: signed-in customers only, with a limit, and the ordering page gets the store's time zone.
--
-- Before: the orders policy still let a visitor who isn't signed in send an online order straight to the database (the
-- ordering page itself asks to sign in), with no limit: a script could flood a store's tablet with orders. The ordering
-- page also worked out opening hours and time slots from the customer's phone clock, while the database (since
-- 2026-12-13-online-order-rules.sql) checks them in the business's time zone, so the two could disagree.
-- After: only signed-in online customers can place an online order (staff, the POS and integrations as before), at most
-- 3 by the same customer in 10 minutes; skwyd_public_menu also returns the business's time zone ("timeZone") for the
-- page. Safe to run twice.

begin;

drop policy if exists "add orders" on public.orders;
create policy "add orders" on public.orders as permissive for insert to public
  with check ((( select public.staff_role()) is not null)
    or ((current_user = 'authenticated'::name) and channel = 'online' and status = any (array['pending'::text, 'review'::text])
        and customer_user_id = ( select auth.uid()) and refund_of is null and payment is null));

create index if not exists orders_customer_user_id_idx on public.orders (customer_user_id, created_at) where customer_user_id is not null;

CREATE OR REPLACE FUNCTION public.skwyd_order_check()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare cid text := new.company_id; who text := coalesce(current_setting('request.jwt.claims', true)::jsonb->>'role', '');
        ty text := new.type; b text := new.branch_id; dec int; it jsonb; p products; q numeric; unit numeric; base numeric; opts jsonb; nopt int; charged numeric;
        items jsonb := '[]'::jsonb; s numeric := 0; fee numeric := 0; d numeric; dmax numeric; inc numeric; exc numeric; ln numeric; addx numeric := 0; f numeric;
        cfg jsonb; bc jsonb; co jsonb; br branches; mk text; kt text; tz text; days int; z delivery_zones; mn numeric; lk jsonb; nsel int; mx numeric;
        tru jsonb[] := array['false'::jsonb, 'null'::jsonb, '0'::jsonb, '""'::jsonb];
begin
  if new.branch_id is not null and (tg_op = 'INSERT' or new.branch_id is distinct from old.branch_id)
     and not exists (select 1 from branches where id = new.branch_id and company_id = cid) then
    raise exception 'This store belongs to another business';
  end if;
  if new.brand_id is not null and (tg_op = 'INSERT' or new.brand_id is distinct from old.brand_id)
     and not exists (select 1 from brands where id = new.brand_id and company_id = cid) then
    raise exception 'This brand belongs to another business';
  end if;
  if new.zone_id is not null and (tg_op = 'INSERT' or new.zone_id is distinct from old.zone_id)
     and not exists (select 1 from delivery_zones where id = new.zone_id and company_id = cid) then
    raise exception 'This delivery zone belongs to another business';
  end if;

  if tg_op <> 'INSERT' or new.channel <> 'online' or who not in ('anon', 'authenticated') or staff_role() is not null then return new; end if;
  new.promo := null; new.invoice_ref := null;
  if jsonb_typeof(new.items) <> 'array' or jsonb_array_length(new.items) = 0 then raise exception 'The order has no items'; end if;

  -- signed-in customers only, and not a flood: at most 3 online orders by the same customer in 10 minutes
  if who = 'anon' or new.customer_user_id is null then raise exception 'Sign in to place your order'; end if;
  if (select count(*) from orders o where o.customer_user_id = new.customer_user_id and o.channel = 'online' and o.created_at > now() - interval '10 minutes') >= 3 then
    raise exception 'You''ve just placed several orders. Please wait a few minutes, or call the store';
  end if;

  -- the business's Web Ordering: turned on, with an active Web Ordering sales channel
  select data into cfg from settings where id = 'online_' || coalesce(new.brand_id, '') and company_id = cid;
  if new.brand_id is null or coalesce(cfg->'enabled', 'false'::jsonb) = any(tru)
     or not exists (select 1 from settings s, jsonb_array_elements(case when jsonb_typeof(s.data->'list') = 'array' then s.data->'list' else '[]'::jsonb end) c
                     where s.id = 'sales_channels' and s.company_id = cid and c->>'kind' = 'online' and coalesce(c->>'brandId', '') = new.brand_id
                       and coalesce(c->'deleted', 'false'::jsonb) = any(tru)) then
    raise exception 'Online ordering is turned off for this business';
  end if;
  co := coalesce(cfg->'checkout', '{}'::jsonb);
  -- the store: this brand's, active, not paused, taking this order type
  select * into br from branches where id = b and company_id = cid and brand_id = new.brand_id and coalesce(active, true) and not coalesce(deleted, false);
  if br.id is null then raise exception 'This store isn''t taking online orders'; end if;
  bc := case when jsonb_typeof(cfg->'branches'->b) = 'object' then cfg->'branches'->b else '{}'::jsonb end;
  if not (coalesce(bc->'paused', 'false'::jsonb) = any(tru)) or not (coalesce(br.settings->'webOff', 'false'::jsonb) = any(tru)) then
    raise exception 'This store isn''t taking online orders right now';
  end if;
  mk := case ty when 'delivery' then 'delivery' when 'pickup' then 'takeaway' when 'dinein' then 'dinein' end;
  if mk is null or cfg->'modes'->mk = 'false'::jsonb or bc->mk = 'false'::jsonb then
    raise exception 'This store doesn''t take this kind of order online';
  end if;
  if ty = 'delivery' and not (coalesce(br.settings->'pauseDelivery', 'false'::jsonb) = any(tru)) then
    raise exception 'This store isn''t delivering right now';
  end if;
  -- open now, or a scheduled time when the store is open (within the days the page offers)
  tz := coalesce((select x.tz from (select data->>'timeZone' tz from settings where id = 'company' and company_id = cid) x
                   where exists (select 1 from pg_timezone_names n where n.name = x.tz)), 'Asia/Beirut');
  if new.scheduled_at is null then
    if not (skwyd_store_open(b, now(), tz) or skwyd_store_open(b, now() - interval '3 minutes', tz)) then   -- a few minutes' grace for an order sent just before closing
      raise exception 'This store is closed now';
    end if;
  else
    days := greatest(0, least(14, coalesce(case when (co->>'scheduleDays') ~ '^\d+$' then (co->>'scheduleDays')::int end, 3)));
    if coalesce(co->'schedule', 'false'::jsonb) = any(tru) then raise exception 'This store doesn''t take scheduled orders'; end if;
    if new.scheduled_at < now() - interval '5 minutes'
       or new.scheduled_at >= (((now() at time zone tz)::date + days + 1)::timestamp at time zone tz)
       or not skwyd_store_open(b, new.scheduled_at, tz) then
      raise exception 'The store isn''t open at the time you picked';
    end if;
  end if;

  kt := b || ':online:' || ty;
  dec := coalesce((select case when (data->>'priceDecimals') ~ '^[0-4]$' then (data->>'priceDecimals')::int end from settings where id = 'company' and company_id = cid), 2);
  for it in select * from jsonb_array_elements(new.items) loop
    select * into p from products where id = it->>'productId' and company_id = cid and not coalesce(deleted, false);
    if p.id is null or p.pricing_method = 'open' or not coalesce(p.active, true)
       or p.inactive_branch_ids && array[b, b || ':online', kt]   -- turned off at this store, on the web menu or for this order type
       or b = any(p.out_of_stock_branch_ids)                     -- sold out at this store
       or exists (select 1 from categories c where c.id = p.category_id and c.company_id = cid and c.channel = 'online' and not coalesce(c.deleted, false)
                   and c.inactive_branch_ids && array[b, b || ':online'])
       or not exists (select 1 from categories c                -- on the web menu: in a web category shown at this store, itself or as a variant of an item that is
                       where c.company_id = cid and c.channel = 'online' and not coalesce(c.deleted, false) and not (c.inactive_branch_ids && array[b, b || ':online'])
                         and jsonb_typeof(c.product_ids) = 'array'
                         and (c.product_ids ? p.id
                              or exists (select 1 from products v where v.company_id = cid and c.product_ids ? v.id and jsonb_typeof(v.variants) = 'array'
                                          and exists (select 1 from jsonb_array_elements(v.variants) e where e->>'productId' = p.id)))) then
      raise exception 'An item in this order isn''t available anymore';
    end if;
    q := skwyd_price_val(it->'qty');
    if q is null or q < 1 or q <> trunc(q) or q > 999 then raise exception 'An item in this order has a wrong quantity'; end if;
    base := coalesce(skwyd_price_val(p.custom_prices->(b || ':online:' || ty)), skwyd_price_val(p.custom_prices->(b || ':online')),
                     skwyd_price_val(p.custom_prices->b), p.price, 0);
    select coalesce(jsonb_agg(x.o || jsonb_build_object('price', x.charged) order by x.ord), '[]'::jsonb), count(*), coalesce(sum(x.charged), 0)
      into opts, nopt, charged
      from (select e.o, e.ord,
              case when row_number() over (partition by l.ord order by coalesce(mo.sort, 999), mo.name, e.ord) <= coalesce(skwyd_price_val(l.l->'free'), 0) then 0
                   else coalesce(skwyd_price_val(l.l->'opts'->mo.id->'price'->(b || ':online:' || ty)), skwyd_price_val(l.l->'opts'->mo.id->'price'->(b || ':online')),
                                 skwyd_price_val(coalesce(mo.custom_prices->(b || ':online'), mo.custom_prices->b)), mo.price, 0) end charged
            from jsonb_array_elements(case when jsonb_typeof(it->'options') = 'array' then it->'options' else '[]'::jsonb end) with ordinality e(o, ord)
            join modifier_options mo on mo.id = e.o->>'id' and mo.company_id = cid and not coalesce(mo.deleted, false)
                                    and coalesce(mo.active, true) and not (mo.inactive_branch_ids && array[b, b || ':online', kt]) and not (b = any(mo.out_of_stock_branch_ids))
            join modifiers m on m.id = mo.modifier_id and not coalesce(m.deleted, false)
            join jsonb_array_elements(case when jsonb_typeof(p.modifiers) = 'array' then p.modifiers else '[]'::jsonb end) with ordinality l(l, ord)
              on l.l->>'modifierId' = mo.modifier_id and not coalesce(l.l->'excluded', '[]'::jsonb) ? mo.id
             and not coalesce(l.l->'offTypes', '[]'::jsonb) ? kt
             and not (coalesce(l.l->'opts'->mo.id->'off', '[]'::jsonb) ?| array[b || ':online', kt])) x;
    if nopt <> coalesce(jsonb_array_length(case when jsonb_typeof(it->'options') = 'array' then it->'options' end), 0) then
      raise exception 'An option in this order isn''t available anymore';
    end if;
    -- each choice group's limits: no more than its maximum, and its minimum when it has choices left to pick from
    for lk in select * from jsonb_array_elements(case when jsonb_typeof(p.modifiers) = 'array' then p.modifiers else '[]'::jsonb end) loop
      continue when not exists (select 1 from modifiers m where m.id = lk->>'modifierId' and m.company_id = cid and not coalesce(m.deleted, false));
      select count(*) into nsel from jsonb_array_elements(case when jsonb_typeof(it->'options') = 'array' then it->'options' else '[]'::jsonb end) e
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
    unit := round(base + charged, dec);
    it := (it - 'disc' - 'discPct' - 'discs') || jsonb_build_object('price', unit, 'qty', q)
          || case when nopt > 0 then jsonb_build_object('options', opts, 'optPrice', round(unit - base, dec)) else '{}'::jsonb end;
    items := items || it;
    s := s + unit * q;
    select coalesce(sum(t.rate) filter (where t.inclusive is not false), 0) / 100, coalesce(sum(t.rate) filter (where t.inclusive is false), 0) / 100 into inc, exc
      from tax_groups g join taxes t on t.id = any(g.tax_ids) and not coalesce(t.deleted, false)
      where g.id = p.tax_group and not coalesce(g.deleted, false)
        and (t.order_types is null or jsonb_typeof(t.order_types) <> 'array' or jsonb_array_length(t.order_types) = 0 or t.order_types ? ty);
    ln := unit * q; addx := addx + ln / (1 + inc) * exc;
  end loop;
  mn := 0;
  if ty = 'delivery' then   -- a zone of this store, active
    select * into z from delivery_zones where id = new.zone_id and company_id = cid and branch_id = b and not coalesce(deleted, false) and coalesce(active, true);
    if z.id is null then raise exception 'Choose where to deliver the order'; end if;
    fee := coalesce(z.fee, 0); mn := coalesce(z.min_order, 0);
  elsif ty = 'pickup' then
    mn := coalesce(skwyd_price_val(bc->'minPickup'), 0);
  end if;
  if mn > 0 and s < mn then raise exception 'This order is below the minimum order'; end if;
  dmax := skwyd_promo_max(cid, new.brand_id, b, ty, items);
  d := least(greatest(coalesce(new.discount, 0), 0), dmax);
  f := case when s > 0 then greatest(0, 1 - d / s) else 1 end;
  new.items := items; new.subtotal := round(s, dec); new.delivery_fee := fee; new.discount := d;
  new.total := round(greatest(0, s + fee + addx * f - d), dec);
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.skwyd_public_menu(p_brand text DEFAULT NULL::text, p_slug text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare b brands; cid text;
begin
  select * into b from brands
   where not coalesce(deleted, false)
     and ((p_brand is not null and id = p_brand) or (p_brand is null and p_slug is not null and lower(slug) = lower(trim(p_slug))))
   limit 1;
  if b.id is null then return null; end if;
  cid := b.company_id;
  return jsonb_build_object(
    'brand', jsonb_build_object('id', b.id, 'name', b.name, 'slug', b.slug),
    'timeZone', coalesce((select x.tz from (select s.data->>'timeZone' tz from settings s where s.id = 'company' and s.company_id = cid) x
                           where exists (select 1 from pg_timezone_names n where n.name = x.tz)), 'Asia/Beirut'),   -- opening hours and time slots are the store's
    'pub', skwyd_public_settings(b.id),
    'promos', skwyd_public_promotions(b.id),
    'webChannel', skwyd_web_channel(b.id),
    'cfg', coalesce((select s.data from settings s where s.company_id = cid and s.id = 'online_' || b.id), '{}'::jsonb),
    'branches', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'open_time', r.open_time, 'close_time', r.close_time, 'settings', r.settings, 'active', r.active) order by r.name)
                 from branches r where r.company_id = cid and r.brand_id = b.id and coalesce(r.active, true) and not coalesce(r.deleted, false)), '[]'::jsonb),
    'categories', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'sort', c.sort, 'inactive_branch_ids', c.inactive_branch_ids, 'channel', c.channel,
                     'product_ids', c.product_ids, 'image_url', c.image_url, 'reference', c.reference) order by c.sort, c.name)
                 from categories c where c.company_id = cid and not coalesce(c.deleted, false) and c.channel = 'online'), '[]'::jsonb),
    'products', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'price', p.price, 'description', p.description, 'category_id', p.category_id,
                     'active', p.active, 'channels', p.channels, 'branch_ids', p.branch_ids, 'pricing_method', p.pricing_method, 'custom_prices', p.custom_prices,
                     'inactive_branch_ids', p.inactive_branch_ids, 'out_of_stock_branch_ids', p.out_of_stock_branch_ids, 'modifiers', p.modifiers, 'sort', p.sort,
                     'image_url', p.image_url, 'tax_group', p.tax_group, 'variants', p.variants, 'nutrition', p.nutrition, 'allergens', p.allergens) order by p.sort, p.name)
                 from products p where p.company_id = cid and coalesce(p.active, true) and not coalesce(p.deleted, false)), '[]'::jsonb),
    'zones', coalesce((select jsonb_agg(jsonb_build_object('id', z.id, 'name', z.name, 'branch_id', z.branch_id, 'fee', z.fee, 'min_order', z.min_order, 'eta', z.eta,
                     'polygon', z.polygon, 'active', z.active) order by z.name)
                 from delivery_zones z join branches r on r.id = z.branch_id and r.company_id = cid and r.brand_id = b.id
                 where z.company_id = cid and coalesce(z.active, true) and not coalesce(z.deleted, false)), '[]'::jsonb),
    'modifiers', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'sort', m.sort))
                 from modifiers m where m.company_id = cid and not coalesce(m.deleted, false)), '[]'::jsonb),
    'options', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'modifier_id', o.modifier_id, 'name', o.name, 'price', o.price, 'custom_prices', o.custom_prices,
                     'inactive_branch_ids', o.inactive_branch_ids, 'out_of_stock_branch_ids', o.out_of_stock_branch_ids, 'sort', o.sort, 'active', o.active))
                 from modifier_options o where o.company_id = cid and coalesce(o.active, true) and not coalesce(o.deleted, false)), '[]'::jsonb),
    'taxes', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'rate', t.rate, 'inclusive', t.inclusive, 'order_types', t.order_types))
                 from taxes t where t.company_id = cid and not coalesce(t.deleted, false)), '[]'::jsonb),
    'taxGroups', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'tax_ids', g.tax_ids))
                 from tax_groups g where g.company_id = cid and not coalesce(g.deleted, false)), '[]'::jsonb)
  );
end $function$;

commit;
