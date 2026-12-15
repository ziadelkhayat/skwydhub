-- Gift cards follow voids and returns of the order they were sold or spent on (POS: Functions → Sell Gift Card, Gift Card payment).
--   void / decline of a whole order: each card sold on it is cancelled (what is still on it, up to what was loaded), and what was paid
--     with a gift card goes back onto that card
--   items voided from an order: a gift card line among them is cancelled
--   a return (refund order): a gift card line returned is cancelled; when the refund is paid back by Gift Card (the default for an
--     order paid with a gift card) the refund goes back onto the card
-- Each movement is written once (kind 'refund', its order_id says which void or return), so a sync sending the same order again does nothing.
-- The redemption is found by the order's payment: giftCode, and giftRef (the key the POS redeemed it under; a split part's own key).

create or replace function public.skwyd_gift_back(p_company text, p_code text, p_amount numeric, p_key text)
returns void language plpgsql security definer set search_path = public as $$
declare bal numeric; amt numeric;
begin
  if p_code is null or p_code = '' or coalesce(p_amount, 0) = 0 then return; end if;
  if not exists(select 1 from gift_card_codes where company_id = p_company and code = p_code) then return; end if;
  perform pg_advisory_xact_lock(hashtext('gift:' || p_company || ':' || p_code));
  if exists(select 1 from gift_card_ledger where company_id = p_company and code = p_code and order_id = p_key and kind = 'refund') then return; end if;
  amt := p_amount;
  if amt < 0 then   -- a card cancelled: never below 0 (what was spent from it already is gone)
    select coalesce(sum(amount), 0) into bal from gift_card_ledger where company_id = p_company and code = p_code;
    amt := -least(-amt, greatest(bal, 0));
    if amt = 0 then return; end if;
  end if;
  insert into gift_card_ledger(company_id, code, kind, amount, order_id, by_name) values (p_company, p_code, 'refund', amt, p_key, 'POS');
end $$;
revoke all on function public.skwyd_gift_back(text, text, numeric, text) from public, anon, authenticated;

create or replace function public.skwyd_gift_order() returns trigger
language plpgsql security definer set search_path = public as $$
declare i jsonb; orig jsonb; red numeric; gone boolean; ref text;
begin
  if new.company_id is null then return new; end if;
  gone := new.status in ('void', 'declined') and (tg_op = 'INSERT' or old.status is distinct from new.status);

  -- the whole order voided: the cards sold on it are cancelled, a gift card payment goes back
  if gone then
    for i in select x from jsonb_array_elements(coalesce(new.items, '[]'::jsonb)) x where x ? 'giftCard' loop
      perform skwyd_gift_back(new.company_id, i->'giftCard'->>'code', -((i->>'price')::numeric * coalesce((i->>'qty')::numeric, 1)), new.id || ':void');
    end loop;
    if new.payment->>'type' = 'gift' and coalesce(new.payment->>'giftCode', '') <> '' then
      ref := coalesce(nullif(new.payment->>'giftRef', ''), new.id);
      select -sum(amount) into red from gift_card_ledger where company_id = new.company_id and code = new.payment->>'giftCode' and order_id = ref and kind = 'redeem';
      -- less what returns of this order already put back on the card
      red := coalesce(red, 0) - coalesce((select sum(amount) from gift_card_ledger l where l.company_id = new.company_id and l.code = new.payment->>'giftCode' and l.kind = 'refund'
        and l.order_id in (select o.id from orders o where o.refund_of = new.id)), 0);
      perform skwyd_gift_back(new.company_id, new.payment->>'giftCode', greatest(red, 0), new.id || ':void');
    end if;
  end if;

  -- items voided from the order: a gift card among them is cancelled
  if not gone and jsonb_typeof(new.voided_items) = 'array' and (tg_op = 'INSERT' or new.voided_items is distinct from old.voided_items) then
    for i in select x from jsonb_array_elements(new.voided_items) x where x ? 'giftCard' loop
      perform skwyd_gift_back(new.company_id, i->'giftCard'->>'code', -((i->>'price')::numeric * coalesce((i->>'qty')::numeric, 1)), new.id || ':void');
    end loop;
  end if;

  -- a return: the gift cards returned are cancelled; a refund paid by Gift Card goes back onto the card the order was paid with
  if new.status = 'refund' and new.refund_of is not null and (tg_op = 'INSERT' or old.status is distinct from 'refund') then
    for i in select x from jsonb_array_elements(coalesce(new.items, '[]'::jsonb)) x where x ? 'giftCard' loop
      perform skwyd_gift_back(new.company_id, i->'giftCard'->>'code', -((i->>'price')::numeric * coalesce((i->>'qty')::numeric, 1)), new.id);
    end loop;
    if new.payment->>'type' = 'gift' then
      select payment into orig from orders where id = new.refund_of;
      perform skwyd_gift_back(new.company_id, coalesce(nullif(new.payment->>'giftCode', ''), orig->>'giftCode'), abs(coalesce(new.total, 0)), new.id);
    end if;
  end if;
  return new;
end $$;
revoke all on function public.skwyd_gift_order() from public, anon, authenticated;

drop trigger if exists skwyd_gift_order on public.orders;
create trigger skwyd_gift_order after insert or update of status, voided_items on public.orders
  for each row execute function public.skwyd_gift_order();
