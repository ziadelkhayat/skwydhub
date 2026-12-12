# Database

`schema-live-2026-11-09.sql` is a snapshot of the live database on 9 November 2026; the dated files are the changes applied since, as Supabase migrations.

**These files can't rebuild the live database on their own.** The live database also has objects no file here creates (most `skwyd_*` functions and triggers, `taxes.order_types`, …), and the files from 14 November were applied in a different order from their names (`2026-11-14-subscriptions.sql` first). Before relying on a replay, take a fresh schema dump as the new baseline (Supabase dashboard → Database → Backups, or `supabase db dump --schema public`).

New changes: write them against the live definitions (`select pg_get_functiondef('public.<name>(<args>)'::regprocedure)`), make them safe to run twice (`create or replace`, `drop … if exists`, `if not exists`), and wrap them in `begin; … commit;`.

## Latest change

`2026-12-10-security-fixes.sql`: logins and passwords, device activation, web customers, recipes/costs, voids, server-side pricing of online orders, house accounts, devices, loyalty points. **Applied** to the live database on 10 December 2026 (migration `security_fixes_2026_12_10`); nothing is waiting to be applied.

`2026-12-12-search-path.sql`: pins the search path of `skwyd_price_val` and `skwyd_promo_units`. **Applied** on 12 December 2026 (migration `search_path_price_helpers`).

`2026-12-12-merge-policies.sql`: one access rule per table and action (who can see or change what is unchanged). **Applied** on 12 December 2026 (migration `merge_permissive_policies`).

`2026-12-12-act-fails-key.sql`: gives `skwyd_act_fails` a primary key. **Applied** on 12 December 2026 (migration `act_fails_primary_key`).

## Tests

See `tests/README.md`.

`2026-12-12-activate-device-fix.sql`: fixes device activation (every code failed with "column reference who is ambiguous" since the 10 December security fixes). **Applied** on 12 December 2026 (migration `activate_device_key_fix`).
