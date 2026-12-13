-- Holiday and special opening hours.
--
-- A store's settings can list special days: settings.special = [{ "date": "2026-12-25", "closed": true, "name": "Christmas" },
-- { "date": "2026-12-31", "open": "10:00", "close": "02:00" }]. On such a date they replace the weekly hours. The ordering
-- page reads them for "open now" and time slots, and skwyd_store_open (the database's check on online orders) reads
-- them here, both in the business's time zone; a special day's overnight hours run past midnight like the weekly ones.
-- Same function signature, same grants. Safe to run twice.
begin;

create or replace function public.skwyd_store_open(p_branch text, p_at timestamptz, p_tz text)
 returns boolean
 language plpgsql
 stable
 set search_path to 'public'
as $function$
declare r branches; lt timestamp; now_m int; h jsonb; sp jsonb; dx jsonb;
        days text[] := array['sun','mon','tue','wed','thu','fri','sat'];
        a_closed boolean; a0 int; a1 int; y_closed boolean; y0 int; y1 int; k int; d date;
begin
  select * into r from branches where id = p_branch;
  if r.id is null then return false; end if;
  lt := p_at at time zone p_tz;
  now_m := extract(hour from lt)::int * 60 + extract(minute from lt)::int;
  h := r.settings->'hours';
  sp := case when jsonb_typeof(r.settings->'special') = 'array' then r.settings->'special' else '[]'::jsonb end;
  -- k = 0: today, k = 1: yesterday (for its overnight hours). A special day wins, then the weekly day, then open/close times.
  for k in 0..1 loop
    d := lt::date - k;
    select x into dx from jsonb_array_elements(sp) x where x->>'date' = to_char(d, 'YYYY-MM-DD') limit 1;
    if dx is null and jsonb_typeof(h->days[extract(dow from d)::int + 1]) = 'object' then dx := h->days[extract(dow from d)::int + 1]; end if;
    if dx is not null then
      if k = 0 then a_closed := coalesce(dx->'closed', 'false'::jsonb) not in ('false'::jsonb, 'null'::jsonb, '0'::jsonb, '""'::jsonb); a0 := skwyd_hm(dx->>'open'); a1 := skwyd_hm(dx->>'close');
      else y_closed := coalesce(dx->'closed', 'false'::jsonb) not in ('false'::jsonb, 'null'::jsonb, '0'::jsonb, '""'::jsonb); y0 := skwyd_hm(dx->>'open'); y1 := skwyd_hm(dx->>'close'); end if;
    else
      if k = 0 then a_closed := false; a0 := skwyd_hm(r.open_time::text); a1 := skwyd_hm(r.close_time::text);
      else y_closed := false; y0 := skwyd_hm(r.open_time::text); y1 := skwyd_hm(r.close_time::text); end if;
    end if;
    dx := null;
  end loop;
  if not a_closed and (a0 is null or a1 is null or a0 = a1) then return true; end if;   -- no hours set: open all day
  if not a_closed and (case when a1 > a0 then now_m >= a0 and now_m < a1 else now_m >= a0 end) then return true; end if;
  if not y_closed and y0 is not null and y1 is not null and y1 < y0 and now_m < y1 then return true; end if;
  return false;
end $function$;

revoke all on function public.skwyd_store_open(text, timestamptz, text) from public, anon, authenticated;
grant execute on function public.skwyd_store_open(text, timestamptz, text) to service_role;

commit;
