-- Online ordering, step 2 of 2: visitors no longer read the menu tables directly.
--
-- The ordering page gets its data from skwyd_public_menu() (step 1, 2026-12-13-public-menu.sql), which returns only
-- the one brand's business. After this file, signed-out visitors and online customers (not staff) can't read brands,
-- branches, categories, products, modifiers, options, taxes or delivery zones directly, so they can't list other
-- businesses or read their menus. Staff (portal, team app, POS tablets with their device key) read as before: what
-- each table showed them is unchanged. Placing an order is unchanged (the order check runs with the owner's rights).
--
-- APPLY ONLY ONCE THE ORDERING PAGE THAT USES skwyd_public_menu IS LIVE (the old page reads the tables and would show
-- "couldn't load"). Safe to run twice.

begin;

drop policy if exists "read brands" on public.brands;
create policy "read brands" on public.brands as permissive for select to public
  using ((( select public.staff_role()) is not null));

drop policy if exists "read branches" on public.branches;
create policy "read branches" on public.branches as permissive for select to public
  using ((( select public.staff_role()) = any (array['owner'::text, 'admin'::text])) or ((( select public.staff_role()) is not null) and active));

drop policy if exists "read categories" on public.categories;
create policy "read categories" on public.categories as permissive for select to public
  using ((( select public.staff_role()) = any (array['owner'::text, 'admin'::text])) or ((( select public.staff_role()) is not null) and not deleted));

drop policy if exists "read products" on public.products;
create policy "read products" on public.products as permissive for select to public
  using ((( select public.staff_role()) = any (array['owner'::text, 'admin'::text])) or ((( select public.staff_role()) is not null) and active and not deleted));

drop policy if exists "read modifiers" on public.modifiers;
create policy "read modifiers" on public.modifiers as permissive for select to public
  using ((( select public.staff_role()) is not null));

drop policy if exists "read modifier_options" on public.modifier_options;
create policy "read modifier_options" on public.modifier_options as permissive for select to public
  using ((( select public.staff_role()) is not null));

drop policy if exists "read taxes" on public.taxes;
create policy "read taxes" on public.taxes as permissive for select to public
  using ((( select public.staff_role()) is not null));

drop policy if exists "read tax_groups" on public.tax_groups;
create policy "read tax_groups" on public.tax_groups as permissive for select to public
  using ((( select public.staff_role()) is not null));

drop policy if exists "read delivery_zones" on public.delivery_zones;
create policy "read delivery_zones" on public.delivery_zones as permissive for select to public
  using ((( select public.staff_role()) = any (array['owner'::text, 'admin'::text])) or ((( select public.staff_role()) is not null) and active and not deleted));

commit;
