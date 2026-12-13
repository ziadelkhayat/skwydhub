-- Online orders: the database checks the ordering rules, not only the prices.
--
-- Before: skwyd_order_check already re-priced every online order (items, options, taxes, delivery fee, promotion), but it
-- didn't check whether the order should be taken at all. An order sent straight to the database, skipping the ordering
-- page, went through when Web Ordering was off, the store was closed or paused, the store was another brand's or
-- inactive, the order type was turned off, an item was hidden, inactive, sold out or not on the web menu, an option was
-- turned off or sold out, the delivery zone was another store's or inactive, a required choice was missing, or the order
-- was below the minimum.
-- After: the same rules the ordering page uses are checked here, each with a message the customer can read. Opening
-- hours use the business's time zone (Settings → Account → Time Zone, default Asia/Beirut). Staff, the POS, the call
-- center and server integrations are not affected: the checks only apply to online orders placed by visitors and
-- online customers, as before.
-- Safe to run twice.

begin;

-- "13:30" → minutes after midnight; anything else → null
create or replace function public.skwyd_hm(p text)
 returns int
 language sql
 immutable
as $function$
  select case when m is null then null else m[1]::int * 60 + m[2]::int end from (select regexp_match(coalesce(p, ''), '^(\d{1,2}):(\d{2})') m) x
$function$;

-- is the store open at a time? Its weekly hours (Store settings), else its open and close times; overnight hours run
-- past midnight. The same rule as the ordering page (brOpenNow), read in the business's time zone.
create or replace function public.skwyd_store_open(p_branch text, p_at timestamptz, p_tz text)
 returns boolean
 language plpgsql
 stable
 set search_path to 'public'
as $function$
declare r branches; lt timestamp; now_m int; dw int; h jsonb;
        days text[] := array['sun','mon','tue','wed','thu','fri','sat'];
        a_closed boolean; a0 int; a1 int; y_closed boolean; y0 int; y1 int;
begin
  select * into r from branches where id = p_branch;
  if r.id is null then return false; end if;
  lt := p_at at time zone p_tz;
  now_m := extract(hour from lt)::int * 60 + extract(minute from lt)::int;
  dw := extract(dow from lt)::int;
  h := r.settings->'hours';
  -- today
  if jsonb_typeof(h->days[dw + 1]) = 'object' then
    a_closed := coalesce(h->days[dw + 1]->'closed', 'false'::jsonb) not in ('false'::jsonb, 'null'::jsonb, '0'::jsonb, '""'::jsonb);
    a0 := skwyd_hm(h->days[dw + 1]->>'open'); a1 := skwyd_hm(h->days[dw + 1]->>'close');
  else
    a_closed := false; a0 := skwyd_hm(r.open_time::text); a1 := skwyd_hm(r.close_time::text);
  end if;
  -- yesterday (its overnight hours)
  if jsonb_typeof(h->days[(dw + 6) % 7 + 1]) = 'object' then
    y_closed := coalesce(h->days[(dw + 6) % 7 + 1]->'closed', 'false'::jsonb) not in ('false'::jsonb, 'null'::jsonb, '0'::jsonb, '""'::jsonb);
    y0 := skwyd_hm(h->days[(dw + 6) % 7 + 1]->>'open'); y1 := skwyd_hm(h->days[(dw + 6) % 7 + 1]->>'close');
  else
    y_closed := false; y0 := skwyd_hm(r.open_time::text); y1 := skwyd_hm(r.close_time::text);
  end if;
  if not a_closed and (a0 is null or a1 is null or a0 = a1) then return true; end if;   -- no hours set: open all day
  if not a_closed and (case when a1 > a0 then now_m >= a0 and now_m < a1 else now_m >= a0 end) then return true; end if;
  if not y_closed and y0 is not null and y1 is not null and y1 < y0 and now_m < y1 then return true; end if;
  return false;
end $function$;

revoke all on function public.skwyd_store_open(text, timestamptz, text) from public, anon, authenticated;
revoke all on function public.skwyd_hm(text) from public, anon, authenticated;
grant execute on function public.skwyd_store_open(text, timestamptz, text) to service_role;
grant execute on function public.skwyd_hm(text) to service_role;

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

commit;
