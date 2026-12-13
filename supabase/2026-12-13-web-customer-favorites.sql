-- Online customers' favorites (13 December 2026)
--
-- The ordering page saves a signed-in customer's favorite items on their account (web_customers.favorites),
-- but the column was never created: every save failed and favorites stayed only on that phone or browser.
-- Empty (null) until the customer next changes a favorite; the page then saves the list it keeps on the device.
-- The customer's own row is already readable and editable by them (existing policies and grants).

alter table public.web_customers add column if not exists favorites jsonb;
alter table public.web_customers add constraint web_customers_favorites_array check (favorites is null or jsonb_typeof(favorites) = 'array');
