-- Daily summary: a day claimed by a run that then stopped (timed out or crashed before it sent or released it) was never
-- sent. A claim now lasts 10 minutes: the run marks the day sent with skwyd_summary_done once Resend took the email, and a
-- claim older than that and not marked sent is free again for the next hourly run.
-- Old rows count as sent (they were). Until the edge function calls skwyd_summary_done, every claim would expire, so deploy
-- the daily-summary function first, then apply this.
--
-- "Send a test" (daily summary and booking emails) at most 5 times an hour per business and kind, so a signed-in owner or
-- admin can't use it to send a flood of emails. Each call to skwyd_summary_test / skwyd_book_mail_test counts.
-- Safe to run twice.
begin;

alter table public.daily_summary_sends add column if not exists claimed_at timestamptz;
alter table public.daily_summary_sends add column if not exists done boolean not null default true;

-- due: not sent, and not claimed in the last 10 minutes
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
    and not exists (select 1 from daily_summary_sends d where d.company_id = s.company_id and d.business_date = x.bday
                    and (d.done or d.claimed_at > now() - interval '10 minutes'));
$$;
revoke all on function public.skwyd_summary_due() from public, anon, authenticated;

-- claim: a new day, or one whose earlier claim ran out without being sent
create or replace function public.skwyd_summary_claim(p_cid text, p_day date)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  insert into daily_summary_sends as d (company_id, business_date, claimed_at, done) values (p_cid, p_day, now(), false)
    on conflict (company_id, business_date) do update set claimed_at = now()
    where not d.done and coalesce(d.claimed_at, '-infinity') <= now() - interval '10 minutes';
  return found;
end $$;
revoke all on function public.skwyd_summary_claim(text, date) from public, anon, authenticated;

-- sent: the claim is kept for good
create or replace function public.skwyd_summary_done(p_cid text, p_day date)
returns void language sql security definer set search_path = public as $$
  update daily_summary_sends set done = true, sent_at = now() where company_id = p_cid and business_date = p_day;
$$;
revoke all on function public.skwyd_summary_done(text, date) from public, anon, authenticated;
grant execute on function public.skwyd_summary_due(), public.skwyd_summary_claim(text, date), public.skwyd_summary_done(text, date) to service_role;

-- test emails sent, for the limit (the server only)
create table if not exists public.mail_tests (
  id bigserial primary key,
  company_id text not null,
  kind text not null,
  at timestamptz not null default now()
);
create index if not exists mail_tests_company on public.mail_tests (company_id, kind, at);
alter table public.mail_tests enable row level security;   -- no policies: the server only
revoke all on table public.mail_tests from anon, authenticated;
revoke all on sequence public.mail_tests_id_seq from anon, authenticated;

create or replace function public.skwyd_mail_test_take(p_cid text, p_kind text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext('mail_tests:' || p_cid || ':' || p_kind));   -- two tests at once still count as two
  if (select count(*) from mail_tests where company_id = p_cid and kind = p_kind and at > now() - interval '1 hour') >= 5 then
    raise exception 'Too many tests: you can send 5 an hour. Try again later.';
  end if;
  insert into mail_tests (company_id, kind) values (p_cid, p_kind);
  delete from mail_tests where at < now() - interval '1 day';
end $$;
revoke all on function public.skwyd_mail_test_take(text, text) from public, anon, authenticated;

create or replace function public.skwyd_summary_test(p_day date default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me text := skwyd_company(); s jsonb; tz text; d date;
begin
  if me is null or coalesce(staff_role(), '') not in ('owner', 'admin') then raise exception 'Not allowed'; end if;
  perform skwyd_mail_test_take(me, 'summary');
  select data into s from settings where id = 'daily_summary' and company_id = me;
  tz := skwyd_tz(me);
  d := coalesce(p_day, ((now() at time zone tz) - make_interval(mins => skwyd_cut((select data->>'dayEnd' from settings where id = 'company' and company_id = me))))::date - 1);
  return jsonb_build_object('emails', (select coalesce(jsonb_agg(distinct lower(trim(e))), '[]') from jsonb_array_elements_text(case when jsonb_typeof(s->'emails') = 'array' then s->'emails' else '[]' end) e
                                       where trim(e) ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
                            'data', skwyd_summary_data(me, d));
end $$;
revoke all on function public.skwyd_summary_test(date) from public, anon;
grant execute on function public.skwyd_summary_test(date) to authenticated;

create or replace function public.skwyd_book_mail_test() returns jsonb language plpgsql security definer set search_path = public as $$
declare me text := skwyd_company(); b record; tz text; t timestamptz;
begin
  if me is null or coalesce(staff_role(), '') not in ('owner', 'admin') then raise exception 'Not allowed'; end if;
  perform skwyd_mail_test_take(me, 'booking');
  select x.id, x.name, x.address, x.city, x.phone, br.name brand, br.id brand_id, br.slug into b
    from branches x left join brands br on br.id = x.brand_id where x.company_id = me and not x.deleted order by x.active desc, x.name limit 1;
  tz := skwyd_tz(me); t := (((now() at time zone tz)::date + 1)::timestamp + interval '19 hours 30 minutes') at time zone tz;
  return jsonb_build_object('storeEmails', skwyd_book_mail_cfg(me)->'storeEmails', 'data', jsonb_build_object(
    'id', 'rs_test', 'status', 'booked', 'at', t, 'party', 4, 'name', 'Sample Customer', 'phone', '+000 00 000 000', 'notes', 'A high chair, please',
    'day', to_char(t at time zone tz, 'FMDay FMDD FMMonth YYYY'), 'dayShort', to_char(t at time zone tz, 'Dy FMDD Mon'), 'time', to_char(t at time zone tz, 'HH24:MI'),
    'date', to_char(t at time zone tz, 'YYYY-MM-DD'), 'today', false,
    'brand', coalesce(nullif(b.brand, ''), 'Your brand'), 'brandId', b.brand_id, 'slug', b.slug, 'store', coalesce(b.name, 'Your store'), 'storeId', b.id,
    'address', concat_ws(', ', nullif(btrim(b.address), ''), nullif(btrim(b.city), '')), 'storePhone', nullif(btrim(b.phone), ''), 'timeZone', tz));
end $$;
revoke all on function public.skwyd_book_mail_test() from public, anon;
grant execute on function public.skwyd_book_mail_test() to authenticated;

commit;
