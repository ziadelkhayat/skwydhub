-- POS tablets and the web POS read products signed out with their device key (role anon), and anon may read only the
-- columns granted to it. 2026-12-14-combos.sql added products.combo without granting it, so a register asking for it got
-- "401" and couldn't load its menu. The column is granted like the others the register reads. Safe to run twice.
grant select (combo) on public.products to anon;
