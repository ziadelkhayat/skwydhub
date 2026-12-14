-- Coupons on the POS, with a limit per customer.
--
-- skwyd_coupon_check(code, phone): the POS checks a coupon when the cashier types its code. It must exist, be active, be
-- within its dates (in the business's time zone, not Beirut's), be under its maximum uses and, when it has a maximum per
-- customer, under that for this customer (found by phone number; a coupon with that limit needs a customer on the order).
-- It returns the coupon and the discount it gives (Marketing → Discounts). Staff and POS devices only.
--
-- Uses are recorded by the order itself: an order whose discounts (orders.discounts[].coupon, items[].discs[].coupon)
-- carry a coupon is one use of it, with the order's customer. The trigger keeps coupon_uses in step when the order is
-- saved, edited or synced later from an offline tablet, so a coupon taken off before paying never counts. A void or
-- declined order gives its uses back (the existing skwyd_coupon_release). The trigger never refuses an order: the limits
-- are checked when the coupon is applied.
-- Safe to run twice.
begin;

alter table public.coupon_uses add column if not exists customer_id text;
create unique index if not exists coupon_uses_order_key on public.coupon_uses (company_id, coupon_id, order_id);
create index if not exists coupon_uses_customer_idx on public.coupon_uses (company_id, coupon_id, customer_id);

create or replace function public.skwyd_coupon_check(p_code text, p_phone text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me text := skwyd_company(); cp jsonb; ds jsonb; used int; mine int; cust text; tz text; today date;
begin
  if me is null or staff_role() is null then raise exception 'Not allowed'; end if;
  select x into cp from settings s, jsonb_array_elements(case when jsonb_typeof(s.data->'list') = 'array' then s.data->'list' else '[]'::jsonb end) x
    where s.company_id = me and s.id = 'coupons' and upper(x->>'code') = upper(trim(coalesce(p_code, ''))) and coalesce(x->'deleted', 'false'::jsonb) <> 'true'::jsonb limit 1;
  if cp is null then return jsonb_build_object('ok', false, 'msg', 'Coupon not found'); end if;
  if coalesce(cp->'active', 'true'::jsonb) = 'false'::jsonb then return jsonb_build_object('ok', false, 'msg', 'This coupon is not active'); end if;
  tz := coalesce((select x.tz from (select data->>'timeZone' tz from settings where id = 'company' and company_id = me) x
                   where exists (select 1 from pg_timezone_names n where n.name = x.tz)), 'Asia/Beirut');
  today := (now() at time zone tz)::date;
  if nullif(cp->>'start', '') is not null and (cp->>'start')::date > today then return jsonb_build_object('ok', false, 'msg', 'This coupon can''t be used yet'); end if;
  if nullif(cp->>'end', '') is not null and (cp->>'end')::date < today then return jsonb_build_object('ok', false, 'msg', 'This coupon has expired'); end if;
  select x into ds from settings s, jsonb_array_elements(case when jsonb_typeof(s.data->'list') = 'array' then s.data->'list' else '[]'::jsonb end) x
    where s.company_id = me and s.id = 'discounts' and x->>'id' = cp->>'discountId' and coalesce(x->'deleted', 'false'::jsonb) <> 'true'::jsonb limit 1;
  if ds is null then return jsonb_build_object('ok', false, 'msg', 'This coupon''s discount was deleted'); end if;
  select count(*) into used from coupon_uses where company_id = me and coupon_id = cp->>'id';
  if nullif(cp->>'maxUses', '') is not null and used >= (cp->>'maxUses')::int then return jsonb_build_object('ok', false, 'msg', 'This coupon has reached its maximum uses'); end if;
  if coalesce(nullif(cp->>'maxPerCustomer', '')::int, 0) > 0 then
    if skwyd_norm_phone(p_phone) is null then return jsonb_build_object('ok', false, 'msg', 'Add the customer first: this coupon has a limit per customer'); end if;
    select id into cust from customers where company_id = me and phone = skwyd_norm_phone(p_phone);
    select count(*) into mine from coupon_uses where company_id = me and coupon_id = cp->>'id' and cust is not null and customer_id = cust;
    if mine >= (cp->>'maxPerCustomer')::int then return jsonb_build_object('ok', false, 'msg', 'This customer has already used this coupon' || case when (cp->>'maxPerCustomer')::int > 1 then ' ' || (cp->>'maxPerCustomer') || ' times' else '' end); end if;
  end if;
  return jsonb_build_object('ok', true, 'coupon', jsonb_build_object('id', cp->>'id', 'code', upper(cp->>'code'), 'name', cp->>'name', 'type', coalesce(cp->>'type', 'order')), 'discount', ds, 'used', used);
end $$;
revoke all on function public.skwyd_coupon_check(text, text) from public, anon;
grant execute on function public.skwyd_coupon_check(text, text) to authenticated;

-- the coupons an order carries are its uses, with its customer
create or replace function public.skwyd_order_coupons()
returns trigger language plpgsql security definer set search_path = public as $$
declare ids text[];
begin
  if new.status in ('void', 'declined') then return new; end if;   -- skwyd_coupon_release gives them back
  select coalesce(array_agg(distinct v), '{}') into ids from (
    select d->'coupon'->>'id' v from jsonb_array_elements(case when jsonb_typeof(new.discounts) = 'array' then new.discounts else '[]'::jsonb end) d
    union all
    select d->'coupon'->>'id' from jsonb_array_elements(case when jsonb_typeof(new.items) = 'array' then new.items else '[]'::jsonb end) i,
      jsonb_array_elements(case when jsonb_typeof(i->'discs') = 'array' then i->'discs' else '[]'::jsonb end) d) t where coalesce(v, '') <> '';
  if tg_op = 'UPDATE' then
    delete from coupon_uses where company_id = new.company_id and order_id = new.id and not (coupon_id = any(ids));
    update coupon_uses set customer_id = new.customer_id where company_id = new.company_id and order_id = new.id and customer_id is distinct from new.customer_id;
  end if;
  -- a split check is one sale saved as several orders (payment.split.group): the coupon counts once for it
  insert into coupon_uses (company_id, coupon_id, order_id, customer_id)
    select new.company_id, c, new.id, new.customer_id from unnest(ids) c
    where coalesce(new.payment->'split'->>'group', '') = '' or not exists (select 1 from coupon_uses u join orders o on o.id = u.order_id and o.company_id = u.company_id
      where u.company_id = new.company_id and u.coupon_id = c and o.id <> new.id and o.payment->'split'->>'group' = new.payment->'split'->>'group')
    on conflict (company_id, coupon_id, order_id) do nothing;
  return new;
end $$;
revoke all on function public.skwyd_order_coupons() from public, anon, authenticated;
drop trigger if exists skwyd_order_coupons on public.orders;
create trigger skwyd_order_coupons after insert or update of items, discounts, customer_id, status, payment on public.orders
  for each row execute function public.skwyd_order_coupons();

commit;
