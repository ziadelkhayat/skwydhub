-- Booking emails (2026-12-14-booking-emails.sql): run after seed.sql, the reservations and online booking migrations and this one. Rolled back.
-- Every line should end in "ok". No email is sent: this checks what the outbox gets and what the edge function would be given.
\set ON_ERROR_STOP 1
\pset tuples_only on
\set QUIET on
begin;
create function pg_temp.as_user(p_uid text) returns void language plpgsql as $$ begin
  perform set_config('test.uid', coalesce(p_uid, ''), true);
  perform set_config('request.jwt.claims', case when p_uid is null then '{"role":"anon"}' else json_build_object('role', 'authenticated', 'sub', p_uid)::text end, true); end $$;
create temp table d as select (now() at time zone skwyd_tz('co_eatout'))::date + 3 as day, skwyd_tz('co_eatout') as tz;
grant select on d to anon, authenticated;
create function pg_temp.at(p_hm text) returns timestamptz language sql as $$ select ((select day from d) + p_hm::time) at time zone (select tz from d) $$;
create function pg_temp.kinds(p_res text) returns text language sql as $$
  select coalesce(string_agg(kind, ',' order by kind), '') from booking_mail where reservation_id = p_res and sent_at is null $$;

-- two customers: one with an email on their account, one signed in by phone with none
insert into auth.users (id, email, email_confirmed_at) values ('00000000-0000-0000-0000-0000000000b1', 'Rana@Example.com', now()), ('00000000-0000-0000-0000-0000000000b2', null, null) on conflict (id) do nothing;
insert into settings (id, company_id, data) values ('reservations', 'co_eatout', '{"online":true,"slot":30,"kept":90,"maxParty":6,"lead":60,"days":30,"storeEmails":["Hamra@Example.com","not an email"]}')
  on conflict (id, company_id) do update set data = excluded.data;

select 'the settings: customers on, a 3-hour reminder, the valid store address only: ' || case when (c->>'mailCustomer')::boolean and (c->>'remind')::int = 3 and c->'storeEmails' = '["hamra@example.com"]'::jsonb then 'ok' else 'FAIL ' || c::text end
  from (select skwyd_book_mail_cfg('co_eatout') c) x;

-- a phone booking made by the staff: no emails
insert into reservations (id, company_id, branch_id, at, party, customer_name) values ('rs_phone', 'co_eatout', 'br_hamra', pg_temp.at('19:00'), 4, 'Walk-in');
select 'a booking the staff made: no emails: ' || case when pg_temp.kinds('rs_phone') = '' then 'ok' else 'FAIL ' || pg_temp.kinds('rs_phone') end;

-- the customer books online
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1'); set local role authenticated;
create temp table b1 as select skwyd_web_book('brd_thewok', 'br_hamra', pg_temp.at('20:30'), 2, 'Rana', '+96170000000', 'Window seat')->>'id' id;
reset role;
select 'booked online: a confirmation, a store note and a reminder: ' || case when pg_temp.kinds((select id from b1)) = 'confirm,reminder,store_new' then 'ok' else 'FAIL ' || pg_temp.kinds((select id from b1)) end;
select 'the reminder 3 hours before: ' || case when (select due_at from booking_mail where reservation_id = (select id from b1) and kind = 'reminder') = pg_temp.at('20:30') - interval '3 hours' then 'ok' else 'FAIL' end;
select 'the customer and the store can''t read the outbox: ' || case when not has_table_privilege('authenticated', 'booking_mail', 'select') and not has_table_privilege('anon', 'booking_mail', 'select') then 'ok' else 'FAIL' end;
select 'nor send its emails: ' || case when not has_function_privilege('authenticated', 'skwyd_book_mail_claim(int)', 'execute') and not has_function_privilege('anon', 'skwyd_book_mail_done(bigint,boolean,text)', 'execute') then 'ok' else 'FAIL' end;

-- what the edge function is given now: the two due ones (not the reminder), with the details
create temp table c1 as select * from skwyd_book_mail_claim(40);
select 'claimed now: the confirmation and the store note: ' || case when (select string_agg(kind, ',' order by kind) from c1) = 'confirm,store_new' then 'ok' else 'FAIL ' || (select string_agg(kind, ',' order by kind) from c1) end;
select 'the details: brand, store, local time, party, email: ' || case when x->>'brand' = 'The Wok' and x->>'store' = 'Hamra' and x->>'time' = '20:30' and (x->>'party')::int = 2
    and x->>'email' = 'rana@example.com' and x->'storeEmails' = '["hamra@example.com"]'::jsonb and x->>'date' = (select day from d)::text and x->>'notes' = 'Window seat' then 'ok' else 'FAIL ' || x::text end
  from (select data x from c1 where kind = 'confirm') y;
select 'a second run doesn''t take them again: ' || case when not exists (select 1 from skwyd_book_mail_claim(40)) then 'ok' else 'FAIL' end;
select skwyd_book_mail_done(id, true) from c1 where kind = 'confirm';
select skwyd_book_mail_done(id, false, 'Resend 500') from c1 where kind = 'store_new';
select 'sent is closed; failed is tried again later: ' || case when (select sent_at is not null from booking_mail where id = (select id from c1 where kind = 'confirm'))
    and (select sent_at is null and claimed_at is null and due_at > now() and last_error = 'Resend 500' from booking_mail where id = (select id from c1 where kind = 'store_new')) then 'ok' else 'FAIL' end;

-- the store moves it to 21:00
update reservations set at = pg_temp.at('21:00') where id = (select id from b1);
select 'the store changes the time: a "changed" email and a new reminder: ' || case when pg_temp.kinds((select id from b1)) = 'changed,reminder,store_new'
    and (select due_at from booking_mail where reservation_id = (select id from b1) and kind = 'reminder' and sent_at is null) = pg_temp.at('21:00') - interval '3 hours'
    and (select meta->>'oldParty' from booking_mail where reservation_id = (select id from b1) and kind = 'changed') = '2' then 'ok' else 'FAIL ' || pg_temp.kinds((select id from b1)) end;
update reservations set notes = 'Window seat, birthday' where id = (select id from b1);
select 'a note changed: no email: ' || case when (select count(*) from booking_mail where reservation_id = (select id from b1) and kind = 'changed') = 1 then 'ok' else 'FAIL' end;

-- the customer cancels it
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1'); set local role authenticated;
select skwyd_web_book_cancel((select id from b1));
reset role;
select 'the customer cancels: their email and a store note; the reminder and change dropped: ' || case when pg_temp.kinds((select id from b1)) = 'cancelled,store_cancelled,store_new'
    and (select meta->>'by' from booking_mail where reservation_id = (select id from b1) and kind = 'cancelled') = 'customer' then 'ok' else 'FAIL ' || pg_temp.kinds((select id from b1)) end;

-- a second customer, no email: the store still hears; the customer's emails are closed unsent
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b2'); set local role authenticated;
create temp table b2 as select skwyd_web_book('brd_thewok', 'br_hamra', pg_temp.at('13:00'), 3, 'Sami', '+96171000000', null)->>'id' id;
reset role;
select 'no address: the email is given without one (the edge function closes it): ' || case when exists (select 1 from skwyd_book_mail_claim(40) c where c.kind = 'confirm' and c.data->>'email' is null) then 'ok' else 'FAIL' end;
select pg_temp.as_user(null);
update reservations set status = 'cancelled' where id = (select id from b2);
select 'the store cancels the second one: the customer is told, the store isn''t: ' || case when (select meta->>'by' from booking_mail where reservation_id = (select id from b2) and kind = 'cancelled') = 'store'
    and not exists (select 1 from booking_mail where reservation_id = (select id from b2) and kind = 'store_cancelled') then 'ok' else 'FAIL ' || pg_temp.kinds((select id from b2)) end;

-- a reminder whose booking was cancelled is closed without sending
update booking_mail set due_at = now() - interval '1 minute' where reservation_id = (select id from b2) and kind = 'reminder' and sent_at is null;
insert into booking_mail (company_id, reservation_id, kind, due_at) values ('co_eatout', (select id from b2), 'reminder', now() - interval '1 minute');
create temp table c2 as select * from skwyd_book_mail_claim(40);
select 'a reminder for a cancelled booking is skipped: ' || case when not exists (select 1 from c2 where c2.kind = 'reminder')
    and (select last_error from booking_mail where reservation_id = (select id from b2) and kind = 'reminder' order by id desc limit 1) = 'skipped' then 'ok' else 'FAIL' end;

-- customers' emails switched off: only the store hears
update settings set data = data || '{"mailCustomer":false}' where id = 'reservations' and company_id = 'co_eatout';
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1'); set local role authenticated;
create temp table b3 as select skwyd_web_book('brd_thewok', 'br_hamra', pg_temp.at('14:00') + interval '1 day', 2, 'Rana', '+96170000000', null)->>'id' id;
reset role;
select 'customer emails off: only the store note: ' || case when pg_temp.kinds((select id from b3)) = 'store_new' then 'ok' else 'FAIL ' || pg_temp.kinds((select id from b3)) end;

-- the portal's test: owners and admins only
select pg_temp.as_user('00000000-0000-0000-0000-0000000000cc'); set local role authenticated;
do $$ begin perform skwyd_book_mail_test(); raise exception 'FAIL: cashier'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; end $$;
select 'a cashier can''t send a test: ok';
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a'); set local role authenticated;
select 'the owner''s test: a sample booking and the store addresses: ' || case when t->'storeEmails' = '["hamra@example.com"]'::jsonb and t->'data'->>'time' = '19:30' and (t->'data'->>'party')::int = 4 then 'ok' else 'FAIL ' || t::text end
  from (select skwyd_book_mail_test() t) x;
reset role;

rollback;
