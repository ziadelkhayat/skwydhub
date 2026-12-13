-- Online ordering, step 1 of 2: one server function returns one brand's ordering page data.
--
-- Before: the ordering page read brands, branches, categories, products, modifiers, options, taxes and delivery zones
-- straight from the tables. Visitors aren't tied to a business, so those reads returned every business's rows: anyone
-- could list all businesses and read their menus and prices, and another business's online categories could even show
-- on your page. The page also asked for the currency without saying which brand, so it got the default business's.
-- After: skwyd_public_menu(brand id or web address) returns only that brand's business data, in one call, and
-- skwyd_public_brand returns just its name and logo for the site's tab icon. Nothing else
-- changes yet; step 2 (2026-12-13-public-menu-lock.sql) closes the direct reads once the new ordering page is live.
-- Safe to run twice.

begin;

create or replace function public.skwyd_public_menu(p_brand text default null, p_slug text default null)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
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

revoke all on function public.skwyd_public_menu(text, text) from public;
grant execute on function public.skwyd_public_menu(text, text) to anon, authenticated, service_role;

-- The ordering site's Cloudflare middleware puts the brand's name and logo in the page (browser tab, home screen icon).
create or replace function public.skwyd_public_brand(p_brand text default null, p_slug text default null)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select jsonb_build_object('id', b.id, 'name', b.name,
           'logo', (select s.data #>> '{theme,logo}' from settings s where s.company_id = b.company_id and s.id = 'online_' || b.id))
    from brands b
   where not coalesce(b.deleted, false)
     and ((p_brand is not null and b.id = p_brand) or (p_brand is null and p_slug is not null and lower(b.slug) = lower(trim(p_slug))))
   limit 1
$function$;

revoke all on function public.skwyd_public_brand(text, text) from public;
grant execute on function public.skwyd_public_brand(text, text) to anon, authenticated, service_role;

commit;
