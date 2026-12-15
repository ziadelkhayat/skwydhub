-- Arabic names on the web ordering page.
--
-- skwyd_public_menu is the live function with name_ar added to the brand, stores, categories, products, modifiers and options,
-- and description_ar to products. The page shows them when the customer picks Arabic, and the English name when one is empty.
-- Only fields are added: the English page and the call center are unchanged.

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
    'brand', jsonb_build_object('id', b.id, 'name', b.name, 'name_ar', b.name_ar, 'slug', b.slug),
    'timeZone', coalesce((select x.tz from (select s.data->>'timeZone' tz from settings s where s.id = 'company' and s.company_id = cid) x
                           where exists (select 1 from pg_timezone_names n where n.name = x.tz)), 'Asia/Beirut'),   -- opening hours and time slots are the store's
    'pub', skwyd_public_settings(b.id),
    'promos', skwyd_public_promotions(b.id),
    'webChannel', skwyd_web_channel(b.id),
    'cfg', coalesce((select s.data from settings s where s.company_id = cid and s.id = 'online_' || b.id), '{}'::jsonb),
    'branches', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'name_ar', r.name_ar, 'open_time', r.open_time, 'close_time', r.close_time, 'settings', r.settings, 'active', r.active) order by r.name)
                 from branches r where r.company_id = cid and r.brand_id = b.id and coalesce(r.active, true) and not coalesce(r.deleted, false)), '[]'::jsonb),
    'categories', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'name_ar', c.name_ar, 'sort', c.sort, 'inactive_branch_ids', c.inactive_branch_ids, 'channel', c.channel,
                     'product_ids', c.product_ids, 'image_url', c.image_url, 'reference', c.reference) order by c.sort, c.name)
                 from categories c where c.company_id = cid and not coalesce(c.deleted, false) and c.channel = 'online'), '[]'::jsonb),
    'products', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'name_ar', p.name_ar, 'price', p.price, 'description', p.description, 'description_ar', p.description_ar, 'category_id', p.category_id,
                     'active', p.active, 'channels', p.channels, 'branch_ids', p.branch_ids, 'pricing_method', p.pricing_method, 'custom_prices', p.custom_prices,
                     'inactive_branch_ids', p.inactive_branch_ids, 'out_of_stock_branch_ids', p.out_of_stock_branch_ids, 'modifiers', p.modifiers, 'sort', p.sort,
                     'image_url', p.image_url, 'tax_group', p.tax_group, 'variants', p.variants, 'nutrition', p.nutrition, 'allergens', p.allergens, 'combo', p.combo) order by p.sort, p.name)
                 from products p where p.company_id = cid and coalesce(p.active, true) and not coalesce(p.deleted, false)), '[]'::jsonb),
    'zones', coalesce((select jsonb_agg(jsonb_build_object('id', z.id, 'name', z.name, 'branch_id', z.branch_id, 'fee', z.fee, 'min_order', z.min_order, 'eta', z.eta,
                     'polygon', z.polygon, 'active', z.active) order by z.name)
                 from delivery_zones z join branches r on r.id = z.branch_id and r.company_id = cid and r.brand_id = b.id
                 where z.company_id = cid and coalesce(z.active, true) and not coalesce(z.deleted, false)), '[]'::jsonb),
    'modifiers', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'name_ar', m.name_ar, 'sort', m.sort))
                 from modifiers m where m.company_id = cid and not coalesce(m.deleted, false)), '[]'::jsonb),
    'options', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'modifier_id', o.modifier_id, 'name', o.name, 'name_ar', o.name_ar, 'price', o.price, 'custom_prices', o.custom_prices,
                     'inactive_branch_ids', o.inactive_branch_ids, 'out_of_stock_branch_ids', o.out_of_stock_branch_ids, 'sort', o.sort, 'active', o.active))
                 from modifier_options o where o.company_id = cid and coalesce(o.active, true) and not coalesce(o.deleted, false)), '[]'::jsonb),
    'taxes', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'rate', t.rate, 'inclusive', t.inclusive, 'order_types', t.order_types))
                 from taxes t where t.company_id = cid and not coalesce(t.deleted, false)), '[]'::jsonb),
    'taxGroups', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'tax_ids', g.tax_ids))
                 from tax_groups g where g.company_id = cid and not coalesce(g.deleted, false)), '[]'::jsonb)
  );
end $function$;
