-- Partial voids on an order paid by gift card: the part voided goes back on the card.
-- Each partial void writes one 'refund' row keyed <order id>:pv:<number of voided lines so far>, so a sync sending the same order again
-- does nothing; the amount is what the card paid less the order's new total less what earlier partial voids already gave back.
-- A later void of the whole order gives back only what is still owed (it also subtracts these partial-void refunds).
-- A return paid back by Gift Card goes only onto the card the original order (of this business) was paid with, and never more than
-- that card paid less what voids and other returns of the order already gave back. Before, any refund order could put any amount
-- on any of the business's cards.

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
        and (l.order_id in (select o.id from orders o where o.refund_of = new.id) or left(l.order_id, length(new.id) + 4) = new.id || ':pv:')), 0);
      perform skwyd_gift_back(new.company_id, new.payment->>'giftCode', greatest(red, 0), new.id || ':void');
    end if;
  end if;

  -- items voided from the order: a gift card among them is cancelled
  if not gone and jsonb_typeof(new.voided_items) = 'array' and (tg_op = 'INSERT' or new.voided_items is distinct from old.voided_items) then
    for i in select x from jsonb_array_elements(new.voided_items) x where x ? 'giftCard' loop
      perform skwyd_gift_back(new.company_id, i->'giftCard'->>'code', -((i->>'price')::numeric * coalesce((i->>'qty')::numeric, 1)), new.id || ':void');
    end loop;
    -- paid by gift card: what the card paid beyond the order's new total goes back on it (less what earlier partial voids gave back)
    if new.payment->>'type' = 'gift' and coalesce(new.payment->>'giftCode', '') <> '' then
      ref := coalesce(nullif(new.payment->>'giftRef', ''), new.id);
      select -sum(amount) into red from gift_card_ledger where company_id = new.company_id and code = new.payment->>'giftCode' and order_id = ref and kind = 'redeem';
      red := coalesce(red, 0) - greatest(coalesce(new.total, 0), 0) - coalesce((select sum(amount) from gift_card_ledger l where l.company_id = new.company_id
        and l.code = new.payment->>'giftCode' and l.kind = 'refund' and left(l.order_id, length(new.id) + 4) = new.id || ':pv:'), 0);
      if red > 0 then
        perform skwyd_gift_back(new.company_id, new.payment->>'giftCode', red, new.id || ':pv:' || jsonb_array_length(new.voided_items));
      end if;
    end if;
  end if;

  -- a return: the gift cards returned are cancelled; a refund paid by Gift Card goes back onto the card the order was paid with
  if new.status = 'refund' and new.refund_of is not null and (tg_op = 'INSERT' or old.status is distinct from 'refund') then
    for i in select x from jsonb_array_elements(coalesce(new.items, '[]'::jsonb)) x where x ? 'giftCard' loop
      perform skwyd_gift_back(new.company_id, i->'giftCard'->>'code', -((i->>'price')::numeric * coalesce((i->>'qty')::numeric, 1)), new.id);
    end loop;
    -- only onto the card the order was paid with, and never more than it paid less what was already given back for that order
    if new.payment->>'type' = 'gift' then
      select payment into orig from orders where id = new.refund_of and company_id = new.company_id;
      if orig->>'type' = 'gift' and coalesce(orig->>'giftCode', '') <> '' then
        ref := coalesce(nullif(orig->>'giftRef', ''), new.refund_of);
        select -sum(amount) into red from gift_card_ledger where company_id = new.company_id and code = orig->>'giftCode' and order_id = ref and kind = 'redeem';
        red := coalesce(red, 0) - coalesce((select sum(amount) from gift_card_ledger l where l.company_id = new.company_id and l.code = orig->>'giftCode' and l.kind = 'refund'
          and (l.order_id in (select o.id from orders o where o.refund_of = new.refund_of and o.id <> new.id) or l.order_id = new.refund_of || ':void'
               or left(l.order_id, length(new.refund_of) + 4) = new.refund_of || ':pv:')), 0);
        perform skwyd_gift_back(new.company_id, orig->>'giftCode', least(abs(coalesce(new.total, 0)), greatest(red, 0)), new.id);
      end if;
    end if;
  end if;
  return new;
end $$;
revoke all on function public.skwyd_gift_order() from public, anon, authenticated;
