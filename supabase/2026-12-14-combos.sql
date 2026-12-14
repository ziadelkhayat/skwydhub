-- Combos (Catalog → Combos).
--
-- A combo is an item (a products row) with choice groups: products.combo = { groups: [{ id, name, pick, items: [{ productId, extra }] }] }.
-- It keeps everything an item has (category, price per store and order type, tax group, sales channel categories, active
-- and out of stock per store, reports). On the POS the cashier picks the group's items; each pick is kept on the order line
-- as an option { id: 'cmb:<group>:<item>…', name, price (the extra plus the item's own options), productId, options }, so
-- the cart, kitchen tickets and receipts show the choices as they show options.
--   * skwyd_line_usage: a combo's choices take their item's ingredients (and their own options') off stock, as if sold
--     alone; that is the live function with only the 'cmb:' part added. Sales, waste and returns all go through it.
--   * skwyd_public_menu: combos are not on the web ordering menu yet (it can't offer the choices); the live function
--     with only "and p.combo is null" added.
-- Safe to run twice.

begin;

alter table public.products add column if not exists combo jsonb;

CREATE OR REPLACE FUNCTION public.skwyd_line_usage(li jsonb, p_type text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p products; mo modifier_options; g jsonb; op jsonb; base jsonb := '{}'::jsonb; adds jsonb := '[]'::jsonb;
        k text; amt numeric; n numeric; lq numeric := coalesce((li->>'qty')::numeric, 1); out jsonb := '{}'::jsonb;
        kid jsonb := '{}'::jsonb; ku jsonb;   -- a combo's chosen items: what each one uses, with its own options
begin
  select * into p from products where id = li->>'productId';
  if p.id is not null and coalesce(p.costing_method,'ingredients') = 'ingredients' then
    for g in select * from jsonb_array_elements(skwyd_item_recipe(p, li)) loop
      if g ? 'types' and not (g->'types') ? p_type then continue; end if;
      base := jsonb_set(base, array[g->>'itemId'], to_jsonb(coalesce((base->>(g->>'itemId'))::numeric,0) + coalesce((g->>'qty')::numeric,0)));
    end loop;
  end if;
  for op in select * from jsonb_array_elements(coalesce(li->'options','[]'::jsonb)) loop
    if coalesce(op->>'id', '') like 'cmb:%' then   -- a combo's choice: the item chosen uses its own recipe and options, once per combo
      if coalesce(op->>'productId', '') = '' then continue; end if;
      ku := skwyd_line_usage(jsonb_build_object('productId', op->>'productId', 'qty', greatest(coalesce((op->>'qty')::numeric, 1), 0),
              'options', coalesce((select jsonb_agg(c) from jsonb_array_elements(case when jsonb_typeof(op->'options') = 'array' then op->'options' else '[]'::jsonb end) c
                                    where coalesce(c->>'id', '') not like 'cmb:%'), '[]'::jsonb)), p_type);
      for k in select jsonb_object_keys(ku) loop
        kid := jsonb_set(kid, array[k], to_jsonb(coalesce((kid->>k)::numeric,0) + (ku->>k)::numeric));
      end loop;
      continue;
    end if;
    select * into mo from modifier_options where id = op->>'id';
    if mo.id is null or coalesce(mo.costing_method,'ingredients') <> 'ingredients' then continue; end if;
    n := greatest(coalesce((op->>'qty')::numeric, 1), 0);
    for g in select * from jsonb_array_elements(coalesce(mo.ingredients,'[]'::jsonb)) loop
      if g ? 'types' and not (g->'types') ? p_type then continue; end if;
      if coalesce(g->>'action','add') in ('remove','replace') then
        amt := coalesce((base->>(g->>'itemId'))::numeric, 0);
        base := base - (g->>'itemId');
        if g->>'action' = 'replace' and coalesce(g->>'withId','') <> '' then
          adds := adds || jsonb_build_object('itemId', g->>'withId',
                    'qty', case when coalesce((g->>'qty')::numeric,0) > 0 then (g->>'qty')::numeric else amt end);
        end if;
      else
        adds := adds || jsonb_build_object('itemId', g->>'itemId', 'qty', coalesce((g->>'qty')::numeric,0) * n);
      end if;
    end loop;
  end loop;
  for g in select * from jsonb_array_elements(adds) loop
    base := jsonb_set(base, array[g->>'itemId'], to_jsonb(coalesce((base->>(g->>'itemId'))::numeric,0) + (g->>'qty')::numeric));
  end loop;
  for k in select jsonb_object_keys(kid) loop
    base := jsonb_set(base, array[k], to_jsonb(greatest(coalesce((base->>k)::numeric,0), 0) + (kid->>k)::numeric));
  end loop;
  for k in select jsonb_object_keys(base) loop
    amt := greatest((base->>k)::numeric, 0) * lq;
    if amt > 0 then out := jsonb_set(out, array[k], to_jsonb(amt)); end if;
  end loop;
  return out;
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
                 from products p where p.company_id = cid and coalesce(p.active, true) and not coalesce(p.deleted, false)
                   and p.combo is null), '[]'::jsonb),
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
