# Database

`schema-live-2026-11-09.sql` is a snapshot of the live database on 9 November 2026; the dated files are the changes applied since, as Supabase migrations.

**These files can't rebuild the live database on their own.** The live database also has objects no file here creates (most `skwyd_*` functions and triggers, `taxes.order_types`, …), and the files from 14 November were applied in a different order from their names (`2026-11-14-subscriptions.sql` first). Before relying on a replay, take a fresh schema dump as the new baseline (Supabase dashboard → Database → Backups, or `supabase db dump --schema public`).

New changes: write them against the live definitions (`select pg_get_functiondef('public.<name>(<args>)'::regprocedure)`), make them safe to run twice (`create or replace`, `drop … if exists`, `if not exists`), and wrap them in `begin; … commit;`.

## Latest change to apply

`2026-12-10-security-fixes.sql`: logins and passwords, device activation, web customers, recipes/costs, voids, server-side pricing of online orders, house accounts, devices, loyalty points. Apply it in the SQL editor (or as a migration). The website works before and after it; apply it soon after the website update is published.

## Tests

See `tests/README.md`.
