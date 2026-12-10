-- Security fixes from the December 2026 review. Written against the live functions (the skwyd_* ones the apps call,
-- and their slick_* twins), so it can be applied as one migration. Safe to run again.

begin;

-- 1. Passwords: an owner or admin may set the password only of a login that belongs to one of their own employees.
--    Clients could write any login id into staff_users.user_id, so an admin could attach a web customer's (or another
--    business's) login to an employee row and then reset its password. Now:
--    a) a client may set staff_users.user_id only to a login that was just created for that employee's email
--       (Employees → Console access creates the login, then saves its id); sign-in claims run on the server and are not affected;
--    b) the password functions refuse platform admins, web customers, and (for admins) the owner's and other admins' logins.
create or replace function public.skwyd_lock_user_id() returns trigger language plpgsql security definer set search_path = public as $$
declare who text := coalesce(current_setting('request.jwt.claims', true)::jsonb->>'role', '');
begin
  if who not in ('anon', 'authenticated') or new.user_id is null then return new; end if;
  if tg_op = 'UPDATE' and new.user_id is not distinct from old.user_id then return new; end if;
  if not exists (select 1 from auth.users u where u.id = new.user_id and lower(u.email) = lower(coalesce(new.email, ''))
                   and u.created_at > now() - interval '30 minutes')
     or exists (select 1 from web_customers w where w.id = new.user_id)
     or exists (select 1 from platform_admins a where a.user_id = new.user_id)
     or exists (select 1 from staff s where s.user_id = new.user_id) then
    raise exception 'This login can''t be linked to an employee here';
  end if;
  return new;
end $$;
drop trigger if exists a1_skwyd_lock_user_id on public.staff_users;
create trigger a1_skwyd_lock_user_id before insert or update of user_id on public.staff_users for each row execute function public.skwyd_lock_user_id();

do $$ declare f text; co text; begin
  foreach f in array array['skwyd', 'slick'] loop
    co := f || '_company';
    execute format($f$
create or replace function public.%1$s_set_user_password(p_user uuid, p_password text) returns json
language plpgsql security definer set search_path = public, extensions as $b$
declare my text := coalesce(public.staff_role_user(), '');
begin
  if my not in ('owner', 'admin') then return json_build_object('error', 'forbidden'); end if;
  if length(coalesce(p_password, '')) < 8 then return json_build_object('error', 'short'); end if;
  if not exists (select 1 from public.staff_users s where s.user_id = p_user and coalesce(s.deleted, false) = false
                 and s.company_id = public.%2$s())
     or exists (select 1 from public.platform_admins a where a.user_id = p_user)
     or exists (select 1 from public.web_customers w where w.id = p_user)
     or exists (select 1 from public.staff s where s.user_id = p_user and s.company_id is distinct from public.%2$s())
     or (my = 'admin' and exists (select 1 from public.staff s where s.user_id = p_user and s.role in ('owner', 'admin'))) then
    return json_build_object('error', 'nouser');
  end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = p_user;
  if not found then return json_build_object('error', 'nouser'); end if;
  return json_build_object('ok', true);
end $b$;$f$, f, co);
  end loop;
end $$;

-- sign-in claim: only a confirmed email, and only when it names one business's employee
create or replace function public.skwyd_claim_login() returns text language plpgsql security definer set search_path = public as $$
declare u staff_users; lvl text; em text;
begin
  if auth.uid() is null then return null; end if;
  if exists(select 1 from staff where user_id = auth.uid()) then return (select role from staff where user_id = auth.uid()); end if;
  select email into em from auth.users where id = auth.uid() and email_confirmed_at is not null;
  if em is null then return null; end if;
  if (select count(distinct company_id) from staff_users where lower(email) = lower(em) and active and not deleted and (user_id is null or user_id = auth.uid())) <> 1 then return null; end if;
  select * into u from staff_users where lower(email) = lower(em) and active and not deleted and (user_id is null or user_id = auth.uid()) order by created_at limit 1;
  if u.id is null then return null; end if;
  if u.role = 'owner' and not exists (select 1 from staff where company_id = u.company_id and role = 'owner') then
    lvl := 'owner';
  else
    select case when 'bo_manage' = any(r.permissions) then 'admin' when exists(select 1 from unnest(r.permissions) p where p like 'bo_%') then 'agent' else null end
      into lvl from roles r where r.id = u.role_id and not r.deleted and r.company_id = u.company_id;
  end if;
  if lvl is null then return null; end if;
  update staff_users set user_id = auth.uid() where id = u.id;
  insert into staff (company_id, user_id, name, role, branch_id) values (u.company_id, auth.uid(), u.name, lvl, u.branch_ids[1]);
  return lvl;
end $$;

-- the first owner was made by a sign-up trigger keyed on one email; that owner exists now, so the trigger goes
do $$ begin
  if exists (select 1 from pg_trigger t where t.tgname = 'skwyd_owner_on_signup' and t.tgrelid = 'auth.users'::regclass)
     and exists (select 1 from public.staff where company_id = 'co_eatout' and role = 'owner') then
    drop trigger skwyd_owner_on_signup on auth.users;
    drop function if exists public.skwyd_owner_on_signup();
  end if;
end $$;

-- 2. Device activation: only the key flow (rate-limited) is used by the POS; the older code flow let any signed-in
--    account (e.g. a web customer) guess codes without limit and turn itself into a cashier.
revoke execute on function public.skwyd_activate_device(text) from public, anon, authenticated;
revoke execute on function public.slick_activate_device(text) from public, anon, authenticated;
--    wrong codes are counted per caller (IP), so one guesser can't block every business's activations;
--    a higher limit across everyone still caps distributed guessing
alter table public.skwyd_act_fails add column if not exists who text;
alter table public.slick_act_fails add column if not exists who text;
do $$ declare f text; begin
  foreach f in array array['skwyd', 'slick'] loop
    execute format($f$
create or replace function public.%1$s_activate_device_key(p_code text) returns json
language plpgsql security definer set search_path = public as $b$
declare d record; k text; hs jsonb := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
        who text := coalesce(hs->>'cf-connecting-ip', split_part(hs->>'x-forwarded-for', ',', 1), auth.uid()::text, '?');
begin
  if (select count(*) from public.%1$s_act_fails where at > now() - interval '10 minutes' and who = %1$s_activate_device_key.who) >= 20
     or (select count(*) from public.%1$s_act_fails where at > now() - interval '10 minutes') >= 500 then
    return json_build_object('error', 'wait');                    -- too many wrong codes: slow down guessing
  end if;
  if coalesce(p_code, '') !~ '^[0-9]{6}$' then d := null; else
    select * into d from public.devices where code = p_code and coalesce(deleted, false) = false and activated_at is null order by created_at desc limit 1;
  end if;
  if d.id is null then
    if exists (select 1 from public.devices where code = p_code and coalesce(deleted, false) = false) then return json_build_object('error', 'used'); end if;
    insert into public.%1$s_act_fails (who) values (who);
    delete from public.%1$s_act_fails where at < now() - interval '1 day';
    return json_build_object('error', 'invalid');
  end if;
  k := encode(extensions.gen_random_bytes(32), 'hex');
  begin
    update public.devices set activated_at = now(), last_seen = now(), key_hash = encode(extensions.digest(k, 'sha256'), 'hex') where id = d.id;
  exception when others then
    return json_build_object('error', 'plan', 'message', sqlerrm);
  end;
  return json_build_object('id', d.id, 'key', k, 'topic', (select topic from public.%1$s_rt where id = 1));
end $b$;$f$, f);
  end loop;
end $$;
--    a code waiting for activation can't be shared by two devices (two businesses could pick the same code)
do $$ begin
  if not exists (select 1 from public.devices where code is not null and activated_at is null and not coalesce(deleted, false) group by code having count(*) > 1) then
    create unique index if not exists devices_pending_code on public.devices (code) where code is not null and activated_at is null and not coalesce(deleted, false);
  end if;
end $$;

-- 3. Web customers: a business's staff see only the web customers linked to their own customers.
drop policy if exists "staff read web customers" on public.web_customers;
create policy "staff read web customers" on public.web_customers for select
  using ((select staff_role()) is not null
         and exists (select 1 from public.customers c where c.web_customer_id = web_customers.id and c.company_id = (select skwyd_company())));
--    a web profile updates only the customer records already linked to it. It no longer matches other businesses'
--    customers by phone number (anyone could type someone else's number). Orders link customers per business.
create or replace function public.skwyd_sync_web_customer() returns trigger language plpgsql security definer set search_path = public as $$
declare nm text; ad jsonb;
begin
  nm := nullif(trim(coalesce(new.first_name, '') || ' ' || coalesce(new.last_name, '')), '');
  ad := coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
          'address', trim(case when coalesce(a->>'label', '') <> '' then '[' || (a->>'label') || '] ' else '' end
                   || concat_ws(' · ', nullif(a->>'street', ''), 'Bldg: ' || nullif(a->>'building', ''), 'Floor: ' || nullif(a->>'floor', ''), 'Info: ' || nullif(a->>'extra', ''))),
          'lat', a->'lat', 'lng', a->'lng', 'webId', a->>'id', 'createdAt', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))))
        from jsonb_array_elements(case when jsonb_typeof(new.addresses) = 'array' then new.addresses else '[]'::jsonb end) a), '[]'::jsonb);
  -- keep the back office's addresses; replace only the ones that came from this web account
  update customers c set name = coalesce(nm, c.name), email = coalesce(new.email, c.email), birthday = coalesce(new.dob, c.birthday),
    addresses = coalesce((select jsonb_agg(x) from jsonb_array_elements(case when jsonb_typeof(c.addresses) = 'array' then c.addresses else '[]'::jsonb end) x where x->>'webId' is null), '[]'::jsonb) || ad,
    updated_at = now()
  where c.web_customer_id = new.id;
  return new;
exception when others then
  raise warning 'skwyd_sync_web_customer: %', sqlerrm;   -- never block the customer's sign-up or profile save
  return new;
end $$;

-- 4. Recipes and costs stay inside their business: the usage helpers are only for the server's own stock functions,
--    and stock moves use only the order's business's inventory items.
revoke execute on function public.skwyd_order_usage(jsonb, text) from public, anon, authenticated;
revoke execute on function public.slick_order_usage(jsonb, text) from public, anon, authenticated;
revoke execute on function public.skwyd_line_usage(jsonb, text) from public, anon, authenticated;
do $$ declare f text; begin
  foreach f in array array['skwyd', 'slick'] loop
    execute format($f$
create or replace function public.%1$s_stock_items(p_order text, p_items jsonb, p_mode text) returns integer
language plpgsql security definer set search_path = public as $b$
declare o orders; used jsonb; k text; it inventory_items; q numeric; out_items jsonb := '[]'::jsonb; total numeric := 0; typ text; n int := 0; tag text;
begin
  if staff_role() is null then raise exception 'not allowed'; end if;
  if p_mode not in ('waste','restock') then raise exception 'mode must be waste or restock'; end if;
  select * into o from orders where id = p_order and company_id = %1$s_company();
  if o.id is null or o.branch_id is null then return 0; end if;
  typ := case when o.type in ('dinein','pickup','delivery') then o.type else 'pickup' end;
  -- only this business's products count
  used := %1$s_order_usage(coalesce((select jsonb_agg(li) from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) li
                                     where exists (select 1 from products p where p.id = li->>'productId' and p.company_id = o.company_id)), '[]'::jsonb), typ);
  tag := case when p_mode = 'waste' then 'OW-' else 'OR-' end || coalesce(o.no::text, o.invoice_no::text, o.id);
  for k in select jsonb_object_keys(used) loop
    select * into it from inventory_items where id = k and company_id = o.company_id;
    if it.id is null then continue; end if;
    q := (used->>k)::numeric / nullif(coalesce(it.factor,1),0);
    perform %1$s_move(o.branch_id, k, case when p_mode = 'waste' then -q else q end, case when p_mode = 'waste' then 'Waste' else 'Sales' end, tag,
                       case when p_mode = 'waste' then 'Wasted from voided order' else 'Returned to stock from order' end);
    out_items := out_items || jsonb_build_object('itemId', k, 'qty', round(q, 5), 'cost', coalesce(it.cost,0));
    total := total + q * coalesce(it.cost,0); n := n + 1;
  end loop;
  if n > 0 then
    insert into order_transactions(company_id, ref, kind, order_id, order_no, branch_id, items, total_cost)
    values (o.company_id, tag, case when p_mode = 'waste' then 'waste' else 'return' end, o.id, o.no::text, o.branch_id, out_items, round(total, 5));
  end if;
  return n;
end $b$;$f$, f);
  end loop;
end $$;

-- 5. Voids from a POS tablet: the approving manager must be one of the business's active employees.
create or replace function public.skwyd_order_void() returns trigger language plpgsql set search_path = public as $$
begin
  if new.status = 'void' and old.status is distinct from 'void' then
    -- the owner or an admin; or a POS tablet when a manager approved the void on it (approved_by is set by the POS approval)
    if coalesce(staff_role(), '') not in ('owner','admin')
       and not (coalesce(new.approved_by, '') <> ''
            and (public.slick_device_id() is not null
                 or exists (select 1 from public.devices d where d.auth_uid = auth.uid() and d.activated_at is not null and coalesce(d.deleted, false) = false))
            and exists (select 1 from public.staff_users u where u.company_id = new.company_id and lower(trim(u.name)) = lower(trim(new.approved_by))
                        and coalesce(u.active, true) and not coalesce(u.deleted, false))) then
      raise exception 'Only an owner or admin can void orders';
    end if;
    new.voided_at := now();
  end if;
  return new;
end $$;

-- 6. Orders: the store, brand and delivery zone must belong to the order's business (they drive its numbering),
--    and online orders placed by customers are priced on the server from the menu: the page's prices, delivery fee,
--    promotion and total can't be changed by the customer.
create or replace function public.skwyd_price_val(v jsonb) returns numeric language sql immutable as $$
  select case when v is null or jsonb_typeof(v) not in ('number', 'string') or (v #>> '{}') !~ '^\s*-?[0-9]+(\.[0-9]+)?\s*$' then null else (v #>> '{}')::numeric end $$;

-- the best automatic promotion for these (already priced) items, worked out like the ordering page;
-- the time of day isn't checked here, so this is the most the customer can be given
create or replace function public.skwyd_promo_max(p_company text, p_brand text, p_branch text, p_type text, p_items jsonb) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare p jsonb; s numeric; best numeric := 0; a numeric; fixed boolean; v numeric; mx numeric; base numeric; bq int; gq int; pct numeric;
        u numeric[]; buy text[]; get text[]; buyonly text[]; sets int; ids text[]; per numeric[]; nmin int; tot numeric;
begin
  select coalesce(sum((i->>'price')::numeric * (i->>'qty')::numeric), 0) into s from jsonb_array_elements(p_items) i;
  if s <= 0 then return 0; end if;
  for p in select e from settings st, jsonb_array_elements(case when jsonb_typeof(st.data->'list') = 'array' then st.data->'list' else '[]'::jsonb end) e
           where st.id = 'promotions' and st.company_id = p_company
             and not coalesce((e->>'deleted')::boolean, false) and coalesce((e->>'active')::boolean, true) loop
    if coalesce(p->>'start', '') <> '' and (p->>'start') > to_char(now() + interval '1 day', 'YYYY-MM-DD') then continue; end if;
    if coalesce(p->>'end', '') <> '' and (p->>'end') < to_char(now() - interval '1 day', 'YYYY-MM-DD') then continue; end if;
    if jsonb_typeof(p->'orderTypes') = 'array' and jsonb_array_length(p->'orderTypes') > 0 and not (p->'orderTypes') ? p_type then continue; end if;
    if jsonb_typeof(p->'branchIds') = 'array' and jsonb_array_length(p->'branchIds') > 0 and not (p->'branchIds') ? coalesce(p_branch, '') then continue; end if;
    if coalesce(skwyd_price_val(p->'minOrder'), 0) > 0 and s < skwyd_price_val(p->'minOrder') then continue; end if;
    fixed := p->>'valueType' = 'fixed'; v := coalesce(skwyd_price_val(p->'value'), 0); mx := coalesce(skwyd_price_val(p->'maxDiscount'), 0);
    a := 0;
    if p->>'type' = 'disc' then
      a := case when fixed then least(v, s) else least(s * v / 100, case when mx > 0 then mx else s end) end;
    elsif p->>'type' = 'itemdisc' then
      select coalesce(sum((i->>'price')::numeric * (i->>'qty')::numeric), 0) into base from jsonb_array_elements(p_items) i
        where coalesce(p->'itemIds', '[]'::jsonb) ? (i->>'productId')
           or coalesce(p->'categoryIds', '[]'::jsonb) ? coalesce((select pr.category_id from products pr where pr.id = i->>'productId'), '');
      a := case when base = 0 then 0 when fixed then least(v, base) else base * v / 100 end;
    elsif p->>'type' in ('bxgy', 'freeitem', 'bundle') then
      if p->>'type' = 'bxgy' then
        bq := greatest(1, coalesce(skwyd_price_val(p->'buyQty'), 1)::int); gq := greatest(1, coalesce(skwyd_price_val(p->'getQty'), 1)::int);
        pct := coalesce(skwyd_price_val(p->'getPct'), 100) / 100;
        buy := array(select jsonb_array_elements_text(coalesce(p->'buyIds', '[]'::jsonb)));
        get := array(select jsonb_array_elements_text(coalesce(p->'getIds', '[]'::jsonb)));
        buyonly := array(select x from unnest(buy) x where not x = any(get));
        if coalesce(array_length(buyonly, 1), 0) = 0 then
          u := skwyd_promo_units(p_items, buy || get); sets := coalesce(array_length(u, 1), 0) / (bq + gq);
          a := coalesce((select sum(x) from unnest(u[1:sets * gq]) x), 0) * pct;
        else
          sets := coalesce(array_length(skwyd_promo_units(p_items, buyonly), 1), 0) / bq;
          a := coalesce((select sum(x) from unnest((skwyd_promo_units(p_items, get))[1:sets * gq]) x), 0) * pct;
        end if;
      elsif p->>'type' = 'freeitem' then
        u := skwyd_promo_units(p_items, array(select jsonb_array_elements_text(coalesce(p->'freeIds', '[]'::jsonb))));
        a := coalesce((select sum(x) from unnest(u[1:greatest(1, coalesce(skwyd_price_val(p->'freeQty'), 1)::int)]) x), 0);
      else
        ids := array(select jsonb_array_elements_text(coalesce(p->'bundleIds', '[]'::jsonb)));
        if coalesce(array_length(ids, 1), 0) >= 2 then
          select min(coalesce(array_length(skwyd_promo_units(p_items, array[x]), 1), 0)) into nmin from unnest(ids) x;
          if nmin > 0 then
            select sum((select coalesce(sum(y), 0) from unnest((skwyd_promo_units(p_items, array[x]))[1:nmin]) y)) into tot from unnest(ids) x;
            a := greatest(0, tot - nmin * coalesce(skwyd_price_val(p->'bundlePrice'), 0));
          end if;
        end if;
      end if;
    end if;
    a := round(least(a, s), 2);
    if a > best then best := a; end if;
  end loop;
  return best;
end $$;
-- unit prices of the items with these product ids, one per unit, cheapest first
create or replace function public.skwyd_promo_units(p_items jsonb, p_ids text[]) returns numeric[] language sql immutable as $$
  select coalesce(array_agg(pr order by pr), '{}') from (
    select (i->>'price')::numeric pr from jsonb_array_elements(p_items) i, generate_series(1, greatest(1, round(coalesce((i->>'qty')::numeric, 1))::int))
    where i->>'productId' = any(p_ids)) x $$;
revoke execute on function public.skwyd_promo_max(text, text, text, text, jsonb) from public, anon, authenticated;

create or replace function public.skwyd_order_check() returns trigger language plpgsql security definer set search_path = public as $$
declare cid text := new.company_id; who text := coalesce(current_setting('request.jwt.claims', true)::jsonb->>'role', '');
        ty text := new.type; b text := new.branch_id; dec int; it jsonb; p products; q numeric; unit numeric; base numeric; opts jsonb; nopt int; charged numeric;
        items jsonb := '[]'::jsonb; s numeric := 0; fee numeric := 0; d numeric; dmax numeric; inc numeric; exc numeric; ln numeric; addx numeric := 0; f numeric;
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

  -- online orders from customers (not staff): price them from the menu
  if tg_op <> 'INSERT' or new.channel <> 'online' or who not in ('anon', 'authenticated') or staff_role() is not null then return new; end if;
  if jsonb_typeof(new.items) <> 'array' or jsonb_array_length(new.items) = 0 then raise exception 'The order has no items'; end if;
  dec := coalesce((select case when (data->>'priceDecimals') ~ '^[0-4]$' then (data->>'priceDecimals')::int end from settings where id = 'company' and company_id = cid), 2);
  for it in select * from jsonb_array_elements(new.items) loop
    select * into p from products where id = it->>'productId' and company_id = cid and not coalesce(deleted, false);
    if p.id is null or p.pricing_method = 'open' then raise exception 'An item in this order isn''t available anymore'; end if;
    q := skwyd_price_val(it->'qty');
    if q is null or q < 1 or q <> trunc(q) or q > 999 then raise exception 'An item in this order has a wrong quantity'; end if;
    -- the order type's web price, else the web menu's price, else the store's price, else the item's price
    base := coalesce(skwyd_price_val(p.custom_prices->(b || ':online:' || ty)), skwyd_price_val(p.custom_prices->(b || ':online')),
                     skwyd_price_val(p.custom_prices->b), p.price, 0);
    -- options: the product's price for the option, else the option's store price, else its price; each group's free
    -- options are the first ones in the menu's order
    select coalesce(jsonb_agg(x.o || jsonb_build_object('price', x.charged) order by x.ord), '[]'::jsonb), count(*), coalesce(sum(x.charged), 0)
      into opts, nopt, charged
      from (select e.o, e.ord,
              case when row_number() over (partition by l.ord order by coalesce(mo.sort, 999), mo.name, e.ord) <= coalesce(skwyd_price_val(l.l->'free'), 0) then 0
                   else coalesce(skwyd_price_val(l.l->'opts'->mo.id->'price'->(b || ':online:' || ty)), skwyd_price_val(l.l->'opts'->mo.id->'price'->(b || ':online')),
                                 skwyd_price_val(coalesce(mo.custom_prices->(b || ':online'), mo.custom_prices->b)), mo.price, 0) end charged
            from jsonb_array_elements(case when jsonb_typeof(it->'options') = 'array' then it->'options' else '[]'::jsonb end) with ordinality e(o, ord)
            join modifier_options mo on mo.id = e.o->>'id' and mo.company_id = cid and not coalesce(mo.deleted, false)
            join modifiers m on m.id = mo.modifier_id and not coalesce(m.deleted, false)
            join jsonb_array_elements(case when jsonb_typeof(p.modifiers) = 'array' then p.modifiers else '[]'::jsonb end) with ordinality l(l, ord)
              on l.l->>'modifierId' = mo.modifier_id and not coalesce(l.l->'excluded', '[]'::jsonb) ? mo.id) x;
    if nopt <> coalesce(jsonb_array_length(case when jsonb_typeof(it->'options') = 'array' then it->'options' end), 0) then
      raise exception 'An option in this order isn''t available anymore';
    end if;
    unit := round(base + charged, dec);
    it := (it - 'disc' - 'discPct' - 'discs') || jsonb_build_object('price', unit, 'qty', q)
          || case when nopt > 0 then jsonb_build_object('options', opts, 'optPrice', round(unit - base, dec)) else '{}'::jsonb end;
    items := items || it;
    s := s + unit * q;
    -- taxes added on top of the price (inclusive ones are inside it), for this order type
    select coalesce(sum(t.rate) filter (where t.inclusive is not false), 0) / 100, coalesce(sum(t.rate) filter (where t.inclusive is false), 0) / 100 into inc, exc
      from tax_groups g join taxes t on t.id = any(g.tax_ids) and not coalesce(t.deleted, false)
      where g.id = p.tax_group and not coalesce(g.deleted, false)
        and (t.order_types is null or jsonb_typeof(t.order_types) <> 'array' or jsonb_array_length(t.order_types) = 0 or t.order_types ? ty);
    ln := unit * q; addx := addx + ln / (1 + inc) * exc;
  end loop;
  if ty = 'delivery' then
    select coalesce(z.fee, 0) into fee from delivery_zones z where z.id = new.zone_id and z.company_id = cid and not coalesce(z.deleted, false);
    if not found then raise exception 'Choose where to deliver the order'; end if;
  end if;
  dmax := skwyd_promo_max(cid, new.brand_id, b, ty, items);
  d := least(greatest(coalesce(new.discount, 0), 0), dmax);
  f := case when s > 0 then greatest(0, 1 - d / s) else 1 end;
  new.items := items; new.subtotal := round(s, dec); new.delivery_fee := fee; new.discount := d;
  new.total := round(greatest(0, s + fee + addx * f - d), dec);
  return new;
end $$;
-- runs after the business is filled in (a_skwyd_company) and before numbering and tax
drop trigger if exists a_skwyd_order_check on public.orders;
create trigger a_skwyd_order_check before insert or update of branch_id, brand_id, zone_id, items on public.orders for each row execute function public.skwyd_order_check();

-- signed-out customers can't place orders under someone else's account, or with a payment already filled in
drop policy if exists "public place online order" on public.orders;
create policy "public place online order" on public.orders for insert to anon
  with check (channel = 'online' and status = any (array['pending', 'review']) and customer_user_id is null and refund_of is null and payment is null);

-- 7. House accounts: any tablet can read and charge them; only an owner or admin can change or delete an entry.
drop policy if exists "house txns via customer" on public.house_account_txns;
drop policy if exists "staff read house txns" on public.house_account_txns;
drop policy if exists "staff add house txns" on public.house_account_txns;
drop policy if exists "admin edit house txns" on public.house_account_txns;
drop policy if exists "admin delete house txns" on public.house_account_txns;
create policy "staff read house txns" on public.house_account_txns for select
  using ((select staff_role()) is not null and exists (select 1 from customers c where c.id = house_account_txns.customer_id));
create policy "staff add house txns" on public.house_account_txns for insert
  with check ((select staff_role()) is not null and exists (select 1 from customers c where c.id = house_account_txns.customer_id));
create policy "admin edit house txns" on public.house_account_txns for update
  using ((select staff_role()) = any (array['owner', 'admin'])) with check ((select staff_role()) = any (array['owner', 'admin']));
create policy "admin delete house txns" on public.house_account_txns for delete using ((select staff_role()) = any (array['owner', 'admin']));

--    devices: a tablet updates only its own row (owners and admins keep "admin write devices")
drop policy if exists "staff update devices" on public.devices;
create policy "staff update devices" on public.devices for update
  using (id = (select skwyd_device_id()) or auth_uid = (select auth.uid()))
  with check (id = (select skwyd_device_id()) or auth_uid = (select auth.uid()));

-- 8. Loyalty points shown on a business's ordering page count only that business's orders.
drop function if exists public.skwyd_my_points();
create or replace function public.skwyd_my_points(p_brand text default null) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(floor(sum(total)), 0) from orders
  where customer_user_id = auth.uid() and status = 'closed'
    and (p_brand is null or company_id = (select company_id from brands where id = p_brand)) $$;
revoke execute on function public.skwyd_my_points(text) from public, anon;
grant execute on function public.skwyd_my_points(text) to authenticated;

commit;
