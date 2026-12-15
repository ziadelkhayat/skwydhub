-- Booking emails go only to an address the customer proved is theirs.
-- Before, a customer signed in by phone could type anyone's address in their profile (web_customers.email, never checked)
-- and every booking sent that person a confirmation and a reminder in the brand's name.
-- Now the address is the account's own email, once confirmed; a customer without one gets no booking emails.
-- Also: a booking's customer account (web_user) is set only by the ordering page's own booking (skwyd_web_book), never by staff,
-- so nobody can point a booking at a customer to send them emails (or see their address in the store's note).

create or replace function public.skwyd_book_mail_data(p_res text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', r.id, 'status', r.status, 'at', r.at, 'party', r.party, 'name', r.customer_name, 'phone', r.phone, 'notes', r.notes,
    'day', to_char(r.at at time zone z.tz, 'FMDay FMDD FMMonth YYYY'), 'dayShort', to_char(r.at at time zone z.tz, 'Dy FMDD Mon'),
    'time', to_char(r.at at time zone z.tz, 'HH24:MI'), 'date', to_char(r.at at time zone z.tz, 'YYYY-MM-DD'),
    'today', (r.at at time zone z.tz)::date = (now() at time zone z.tz)::date,
    'brand', coalesce(nullif(br.name, ''), 'Your booking'), 'brandId', br.id, 'slug', br.slug,
    'store', b.name, 'storeId', b.id, 'address', concat_ws(', ', nullif(btrim(b.address), ''), nullif(btrim(b.city), '')), 'storePhone', nullif(btrim(b.phone), ''),
    'timeZone', z.tz, 'email', (select e from (select lower(btrim(u.email)) e from auth.users u
                                  where u.id = r.web_user and u.email_confirmed_at is not null) x where e ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' limit 1),
    'storeEmails', skwyd_book_mail_cfg(r.company_id)->'storeEmails')
  from reservations r join branches b on b.id = r.branch_id left join brands br on br.id = b.brand_id
  cross join lateral (select skwyd_tz(r.company_id) tz) z
  where r.id = p_res;
$$;
revoke all on function public.skwyd_book_mail_data(text) from public, anon, authenticated;

-- staff and registers write reservations as themselves (anon, authenticated); skwyd_web_book writes as the database owner
create or replace function public.skwyd_reservation_web_user() returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated') and ((tg_op = 'INSERT' and new.web_user is not null)
     or (tg_op = 'UPDATE' and new.web_user is distinct from old.web_user)) then
    raise exception 'A booking''s customer account is set only by the online booking';
  end if;
  return new;
end $$;
revoke all on function public.skwyd_reservation_web_user() from public, anon, authenticated;
drop trigger if exists reservations_web_user on public.reservations;
create trigger reservations_web_user before insert or update of web_user on public.reservations for each row execute function public.skwyd_reservation_web_user();
