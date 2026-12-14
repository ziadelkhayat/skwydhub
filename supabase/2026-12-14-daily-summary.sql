-- Daily summary email (Account → Business → Daily Summary Email): each morning, at the hour the business picks in its own time
-- zone, the owners get yesterday's business day for every store: net sales (and against the same day last week), orders,
-- average ticket, discounts, returns, voids, tax, payments and the top items. The edge function daily-summary sends it
-- with Resend; an hourly pg_cron job calls it.
--
-- The settings row "daily_summary" holds { on, emails: [...], hour: 0–23 }.
-- A business day is counted as in Reports: a closed order on the day it was closed (others on the day they were made),
-- in the business's time zone, and before a store's day start (or the business's day end) it is still the day before.
-- Sales are closed and returned orders; returns (status refund) are taken off.
--
-- skwyd_summary_data(company, day)  the day's figures (server only)
-- skwyd_summary_due()               the businesses whose summary is due now, with their recipients (server only)
-- skwyd_summary_claim / _release    one email per business and day, also when two runs overlap (server only)
-- skwyd_summary_test(day)           the portal's "Send a test": the figures and recipients for the signed-in owner or admin
-- Safe to run twice.
begin;

create extension if not exists pg_net;

create table if not exists public.daily_summary_sends (
  company_id text not null,
  business_date date not null,
  sent_at timestamptz not null default now(),
  primary key (company_id, business_date)
);
alter table public.daily_summary_sends enable row level security;   -- no policies: the server only
revoke all on table public.daily_summary_sends from anon, authenticated;

-- the business's time zone (a valid one, else Beirut) and a day start "HH:MM" as minutes (at most 11:59, as in the portal)
create or replace function public.skwyd_tz(p_cid text)
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select x.tz from (select data->>'timeZone' tz from settings where id = 'company' and company_id = p_cid) x
                    where exists (select 1 from pg_timezone_names n where n.name = x.tz)), 'Asia/Beirut');
$$;
revoke all on function public.skwyd_tz(text) from public, anon, authenticated;

create or replace function public.skwyd_cut(p text)
returns int language sql immutable set search_path = pg_catalog as $$
  select case when coalesce(p, '') ~ '^\d{1,2}:\d{2}' then least(719, split_part(p, ':', 1)::int * 60 + left(split_part(p, ':', 2), 2)::int) else 0 end;
$$;
revoke all on function public.skwyd_cut(text) from public, anon, authenticated;

create or replace function public.skwyd_summary_data(p_cid text, p_day date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare tz text := skwyd_tz(p_cid); co jsonb; dend text; stores jsonb; tot jsonb;
begin
  select data into co from settings where id = 'company' and company_id = p_cid;
  dend := co->>'dayEnd';
  with br as (
    select b.id, b.name, skwyd_cut(coalesce(nullif(b.settings->>'dayStart', ''), dend)) cut
    from branches b where b.company_id = p_cid and not b.deleted and b.active
  ), o as (
    select o.*, br.id bid, ((case when o.status = 'closed' then coalesce(o.closed_at, o.created_at) else o.created_at end at time zone tz)
                            - make_interval(mins => br.cut))::date bday
    from orders o join br on br.id = o.branch_id
    where o.company_id = p_cid and o.created_at >= (p_day - 10)::timestamp at time zone tz and o.created_at < (p_day + 2)::timestamp at time zone tz
  ), d as (select * from o where bday = p_day), w as (select * from o where bday = p_day - 7),
  per as (
    select br.id, br.name,
      (select count(*) from d where d.bid = br.id and d.status in ('closed', 'returned')) orders,
      (select coalesce(sum(coalesce(d.total, 0)), 0) from d where d.bid = br.id and d.status in ('closed', 'returned')) sales,
      (select coalesce(sum(coalesce(d.total, 0) - coalesce(d.tax, 0)), 0) from d where d.bid = br.id and d.status in ('closed', 'returned', 'refund')) net,
      (select coalesce(sum(coalesce(w.total, 0) - coalesce(w.tax, 0)), 0) from w where w.bid = br.id and w.status in ('closed', 'returned', 'refund')) prev,
      (select coalesce(sum(coalesce(d.tax, 0)), 0) from d where d.bid = br.id and d.status in ('closed', 'returned', 'refund')) tax,
      (select coalesce(sum(coalesce(d.discount, 0) + (select coalesce(sum(coalesce((i->>'disc')::numeric, 0)), 0)
          from jsonb_array_elements(case when jsonb_typeof(d.items) = 'array' then d.items else '[]' end) i)), 0)
        from d where d.bid = br.id and d.status in ('closed', 'returned')) disc,
      (select coalesce(sum(-coalesce(d.total, 0)), 0) from d where d.bid = br.id and d.status = 'refund') ret,
      (select coalesce(sum(coalesce((i->>'price')::numeric, 0) * coalesce((i->>'qty')::numeric, 1)), 0) from d,
          jsonb_array_elements((case when d.status = 'void' and jsonb_typeof(d.items) = 'array' then d.items else '[]' end)
                               || (case when jsonb_typeof(d.voided_items) = 'array' then d.voided_items else '[]' end)) i
        where d.bid = br.id) voids,
      (select coalesce(jsonb_agg(jsonb_build_object('name', m, 'amount', a) order by a desc), '[]') from (
          select coalesce(nullif(d.payment->>'method', ''), '—') m, sum(coalesce(d.total, 0)) a from d
          where d.bid = br.id and d.status in ('closed', 'returned', 'refund') group by 1) p) pays,
      (select coalesce(jsonb_agg(jsonb_build_object('name', n, 'qty', q, 'amount', a) order by q desc, a desc), '[]') from (
          select i->>'name' n, sum(coalesce((i->>'qty')::numeric, 1)) q,
                 sum(greatest(0, coalesce((i->>'price')::numeric, 0) * coalesce((i->>'qty')::numeric, 1) - coalesce((i->>'disc')::numeric, 0))) a
          from d, jsonb_array_elements(case when jsonb_typeof(d.items) = 'array' then d.items else '[]' end) i
          where d.bid = br.id and d.status in ('closed', 'returned') and coalesce(i->>'name', '') <> '' group by 1 order by 2 desc, 3 desc limit 5) t) top
    from br
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'orders', orders, 'sales', sales, 'net', net, 'prev', prev, 'tax', tax,
           'discounts', disc, 'returns', ret, 'voids', voids, 'payments', pays, 'top', top) order by net desc, name), '[]'),
         jsonb_build_object('orders', coalesce(sum(orders), 0), 'sales', coalesce(sum(sales), 0), 'net', coalesce(sum(net), 0), 'prev', coalesce(sum(prev), 0),
           'tax', coalesce(sum(tax), 0), 'discounts', coalesce(sum(disc), 0), 'returns', coalesce(sum(ret), 0), 'voids', coalesce(sum(voids), 0))
    into stores, tot from per;
  return jsonb_build_object('company', coalesce(nullif(co->>'name', ''), (select name from companies where id = p_cid)), 'day', p_day, 'timeZone', tz,
    'currency', coalesce(nullif(trim(co->>'currencySymbol'), ''), nullif(co->>'currency', ''), 'USD'),
    'decimals', case when co->>'priceDecimals' = '0' then 0 else coalesce(nullif(co->>'priceDecimals', '')::int, 2) end,
    'stores', stores, 'total', tot);
end $$;
revoke all on function public.skwyd_summary_data(text, date) from public, anon, authenticated;

-- due: switched on, with recipients, the business active and not locked, its hour reached today, and yesterday not sent yet.
-- "Yesterday" is the business day before today's (the business's day end counted), so a day start after midnight is respected.
create or replace function public.skwyd_summary_due()
returns table (company_id text, business_date date, emails text[]) language sql stable security definer set search_path = public as $$
  select s.company_id, x.bday, x.emails
  from settings s join companies c on c.id = s.company_id and c.active
  cross join lateral (select skwyd_tz(s.company_id) tz) z
  cross join lateral (
    select ((now() at time zone z.tz) - make_interval(mins => skwyd_cut((select data->>'dayEnd' from settings where id = 'company' and company_id = s.company_id))))::date - 1 bday,
           array(select distinct lower(trim(e)) from jsonb_array_elements_text(case when jsonb_typeof(s.data->'emails') = 'array' then s.data->'emails' else '[]' end) e
                 where trim(e) ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' limit 10) emails) x
  where s.id = 'daily_summary' and coalesce((s.data->>'on')::boolean, false)
    and cardinality(x.emails) > 0
    and extract(hour from now() at time zone z.tz) >= coalesce(nullif(s.data->>'hour', '')::int, 8)
    and not skwyd_sub_locked(s.company_id)
    and not exists (select 1 from daily_summary_sends d where d.company_id = s.company_id and d.business_date = x.bday);
$$;
revoke all on function public.skwyd_summary_due() from public, anon, authenticated;

create or replace function public.skwyd_summary_claim(p_cid text, p_day date)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  insert into daily_summary_sends (company_id, business_date) values (p_cid, p_day) on conflict do nothing;
  return found;
end $$;
revoke all on function public.skwyd_summary_claim(text, date) from public, anon, authenticated;

create or replace function public.skwyd_summary_release(p_cid text, p_day date)
returns void language sql security definer set search_path = public as $$
  delete from daily_summary_sends where company_id = p_cid and business_date = p_day;
$$;
revoke all on function public.skwyd_summary_release(text, date) from public, anon, authenticated;

-- the edge function calls these with the service key
grant execute on function public.skwyd_summary_data(text, date), public.skwyd_summary_due(), public.skwyd_summary_claim(text, date),
  public.skwyd_summary_release(text, date) to service_role;

-- the portal's "Send a test": yesterday's business day (or the day given) to the saved recipients; owners and admins only
create or replace function public.skwyd_summary_test(p_day date default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me text := skwyd_company(); s jsonb; tz text; d date;
begin
  if me is null or coalesce(staff_role(), '') not in ('owner', 'admin') then raise exception 'Not allowed'; end if;
  select data into s from settings where id = 'daily_summary' and company_id = me;
  tz := skwyd_tz(me);
  d := coalesce(p_day, ((now() at time zone tz) - make_interval(mins => skwyd_cut((select data->>'dayEnd' from settings where id = 'company' and company_id = me))))::date - 1);
  return jsonb_build_object('emails', (select coalesce(jsonb_agg(distinct lower(trim(e))), '[]') from jsonb_array_elements_text(case when jsonb_typeof(s->'emails') = 'array' then s->'emails' else '[]' end) e
                                       where trim(e) ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
                            'data', skwyd_summary_data(me, d));
end $$;
revoke all on function public.skwyd_summary_test(date) from public, anon;
grant execute on function public.skwyd_summary_test(date) to authenticated;

-- every hour at :07, the edge function sends the ones due (it does nothing when none are)
select cron.unschedule(jobid) from cron.job where jobname = 'skwyd-daily-summary';
select cron.schedule('skwyd-daily-summary', '7 * * * *',
  $c$select net.http_post(url := 'https://akrezmxgtorkuwxxctyk.supabase.co/functions/v1/daily-summary', body := '{"run":"due"}'::jsonb,
                          headers := '{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds := 60000)$c$);

commit;
