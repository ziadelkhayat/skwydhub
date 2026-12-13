# Database

`schema-live-2026-12-12.sql` is the baseline: a snapshot of the live database (schema `public`) on 12 December 2026, rebuilt from the database catalogs. It already includes every dated file here, up to and including the 2026-12-12 ones, and everything the live database has that no file creates (the `skwyd_*` functions and triggers, the `slick_rt` / `slick_act_fails` views, grants, policies, the realtime publication). It loads on a plain Postgres after `tests/supabase-stubs.sql`, and its tables, columns, functions, triggers, policies, indexes, constraints and grants were checked to match the live database one for one.

The dated files are history only (the old 9 November snapshot is in git history); don't replay them on top of the new snapshot. New changes are dated files applied on top of `schema-live-2026-12-12.sql`.

New changes: write them against the live definitions (`select pg_get_functiondef('public.<name>(<args>)'::regprocedure)`), make them safe to run twice (`create or replace`, `drop … if exists`, `if not exists`), and wrap them in `begin; … commit;`.

## Latest change

`2026-12-10-security-fixes.sql`: logins and passwords, device activation, web customers, recipes/costs, voids, server-side pricing of online orders, house accounts, devices, loyalty points. **Applied** to the live database on 10 December 2026 (migration `security_fixes_2026_12_10`).

`2026-12-12-search-path.sql`: pins the search path of `skwyd_price_val` and `skwyd_promo_units`. **Applied** on 12 December 2026 (migration `search_path_price_helpers`).

`2026-12-12-merge-policies.sql`: one access rule per table and action (who can see or change what is unchanged). **Applied** on 12 December 2026 (migration `merge_permissive_policies`).

`2026-12-12-act-fails-key.sql`: gives `skwyd_act_fails` a primary key. **Applied** on 12 December 2026 (migration `act_fails_primary_key`).

`2026-12-12-order-promo-invoice-ref.sql`: adds `orders.promo` and `orders.invoice_ref` and stops online customers from setting them. **Applied** on 12 December 2026 (migration `order_promo_invoice_ref`), after the snapshot was taken: apply it on top of `schema-live-2026-12-12.sql` when rebuilding.

`2026-12-12-staff-pins.sql` (step 1): `staff_users.has_pin`, and `skwyd_pins()` gives PIN hashes only to owners, admins and activated POS tablets of the same business. The apps read staff rows without `pin_hash` and get hashes from it. **Applied** on 12 December 2026 (migration `staff_pins`), after the snapshot was taken.

`2026-12-13-staff-private.sql` (step 1): `skwyd_can_staff()` (owner, admin, or an agent whose role has the staff permission) and `skwyd_staff_private()`, which gives employees' pay and personal details (pay, birth date, emergency contact, notes, hire date, contract, leave, onboarding) only to them. The back office reads staff rows without those and gets them from it. **Applied** on 13 December 2026 (migrations `staff_private`, `staff_private_no_anon`).

`2026-12-13-device-codes.sql` (step 1): `skwyd_device_codes()` gives device activation codes only to owners and admins. The back office reads devices without `code` / `key_hash` and gets codes from it; the POS apps never read them. **Applied** on 13 December 2026 (migration `device_codes`).

`2026-12-13-function-guards.sql`: from a review of every owner-rights function the apps can call. Inventory document numbers (`skwyd_inv_next_ref`) are only handed out to staff and POS devices, not to signed-in online customers; `skwyd_loyalty_issue` can no longer be called by the apps directly (only through `skwyd_loyalty_info`); `skwyd_hm` gets a fixed search path. **Applied** on 13 December 2026 (migration `function_guards`).

`2026-12-13-tablet-lock.sql` (step 2, for the PIN, staff details and device code changes): stops anyone reading `pin_hash` and employees' pay and personal details straight from `staff_users`, and `code` / `key_hash` straight from `devices`. **Apply only once every tablet runs a POS app built after 13 December 2026** (with the device change; older apps read staff and devices with `*` and would stop loading them). After it, a new column on `staff_users` or `devices` must also be granted with `grant select (<column>) on public.<table> to anon, authenticated`.

`2026-12-13-inventory-lock.sql`: stock and inventory document status change only through the server (`skwyd_close_inv_doc` / `skwyd_doc_action`, now run with the owner's rights and checking the business). Staff other than owners and admins edit drafts only and can't write stock rows directly; inventory counts and purchase order approval moved into those functions. **Applied** on 12 December 2026 (migration `inventory_lock`), after the portal with the new count and approve paths went live.

`2026-12-13-payroll-private.sql`: the `payroll_*` settings rows (monthly payroll, payroll settings) are readable by owners and admins only. **Applied** on 12 December 2026 (migration `payroll_private`).

`2026-12-13-public-menu.sql`: online ordering step 1. `skwyd_public_menu(brand id or web address)` returns one brand's ordering page data (its brand, branches, web menu, products, options, taxes, zones, currency, promotions) in one call, and `skwyd_public_brand` its name and logo for the site icon. Additive: apply before the ordering page that uses it goes live. **Applied** on 13 December 2026 (migration `public_menu`).

`2026-12-13-public-menu-lock.sql`: online ordering step 2. Visitors and online customers can no longer read brands, branches, categories, products, modifiers, options, taxes, tax groups or delivery zones directly; staff still read their own business's. Apply only once the ordering page and site middleware that use step 1 are live, or ordering pages stop loading. **Applied** on 13 December 2026 (migration `public_menu_lock`), after the new ordering page was live and checked.

`2026-12-13-online-order-rules.sql`: online orders placed by visitors and online customers must follow the ordering page's rules, not only its prices: Web Ordering on with a Web Ordering sales channel, a store of that brand that's active, not paused and taking that order type, open now (business time zone) or a scheduled time when it's open, items and choices that are shown and not sold out at that store, choice limits, a delivery zone of that store, and the minimum order. Adds `skwyd_store_open(store, time, time zone)`. Staff, the POS, the call center and server integrations are unaffected. **Applied** on 13 December 2026 (migration `online_order_rules`).

`2026-12-13-timeclock-keep.sql`: the time clock keeps every punch from the last 400 days (13 months) instead of only the newest 2,000, which a business with 30 staff passes in about a month (older punches were deleted and payroll could come out short). Changes only the trimming line of `skwyd_team_clock` and `skwyd_team_punch`; the portal's Time Clock page keeps the same 400 days. **Applied** on 13 December 2026 (migration `timeclock_keep`).

`2026-12-13-online-order-signin.sql`: online orders need a signed-in customer, and the order must be in their own name (visitors without an account could send orders straight to the database before). A customer can place at most 3 online orders in 10 minutes, so a script or a stuck button can't flood a store. Adds an index on `orders(customer_user_id, created_at)` for that count. The online menu (`skwyd_public_menu`) now also gives the business time zone, so the ordering page shows opening hours and time slots in the store's time, not the phone's. **Applied** on 13 December 2026 (migration `online_order_signin`), before the ordering page that reads the time zone.

`2026-12-13-inventory-history-all.sql`: `skwyd_inv_history` returns every stock change in the dates picked instead of stopping at 3,000, sorted by time and then id so the portal can read it 1,000 at a time without skipping or repeating any (Supabase sends at most 1,000 rows a request). Same columns and rules. Goes with the portal reading the stock list and history in pages (Inventory History, inventory reports, the Summary's Inventory tab, item details, inventory documents). **Applied** on 13 December 2026 (migration `inventory_history_all`).

`2026-12-13-role-permissions.sql`: roles reach the database. `skwyd_can(permission)` is true for owners and admins and for staff whose role has the permission. Access Employee Management can save shifts (and see unpublished ones), requests, employees, staff documents, the time clock, payroll and payroll settings, and see pay; Manage Marketing can save discounts, promotions, loyalty, gift cards and coupons; Manage Settings can save stores, brands, devices (and see their codes), taxes, payment methods, order sources, charges, delivery zones and store, brand and Web Ordering settings (a role with Manage Settings already made its holder an admin through `skwyd_sync_staff`; this also covers it as a second role). Manage Settings no longer counts as Employee Management. Only owners and admins change an employee's roles, sign-in or app account, or touch the owner's and admins' own employee rows (`skwyd_staff_users_guard`). Business details, roles and the menu and inventory stay as before. **Applied** on 13 December 2026 (migration `role_permissions`).

`2026-12-13-save-in-one-step.sql`: saves that can't lose someone else's change. The portal used to read a settings document, change it in the browser and write all of it back, so a clock-in from the team app or a POS tablet, another manager's payroll adjustment or another tag saved in between was lost. Now `skwyd_setting_merge` (what every portal settings save uses), `skwyd_setting_set` (one entry, e.g. a payroll line or an order's tags) and `skwyd_tc_edit` (Time Clock: clock out, change or delete a punch, with the document locked like the team app's clock-in; needs Employee Management) each do it in one step in the database. The settings functions run with the caller's rights, so the same rules decide who may save what. **Applied** on 13 December 2026 (migration `save_in_one_step`), before the portal that calls them.

`2026-12-13-transfer-receive.sql`: stock transfers. Receiving a transfer used to add whatever was typed at the destination, even more than was sent, and the document then forgot what was sent; a sent transfer couldn't be undone. Now `skwyd_doc_action` refuses a received quantity above what was sent (or below 0, or an item that wasn't sent), each line keeps `ordered` (sent) and `qty` (received), and a shortfall shows in Inventory History as "Transfer loss: sent N, received M" at the destination. The new `cancel` action sends a pending transfer's items back to the source and marks it declined (Cancelled in the portal). **Applied** on 13 December 2026 (migration `transfer_receive`), before the portal that calls it.

`2026-12-13-clock-store-words.sql`: the team app's clock-in messages (`skwyd_team_clock`, `skwyd_team_punch`) say "store" and "Manage → Stores" instead of "branch" and "Manage → Branches". Nothing else changes; the existing time clock tests still pass. **Applied** on 13 December 2026 (migration `clock_store_words`).

`2026-12-13-timeclock-add.sql`: managers can add a missed punch by hand (Team → Timesheet → Add Punch). `skwyd_tc_edit` takes a store (`p_branch`) and a new `'add'` action: the employee and store must be the company's, clock-out after clock-in, not in the future, at most 24 hours, within the last 400 days, and not overlapping the employee's other punches or an open clock-in. The entry is marked `source: 'manual'` with who added it. Needs `bo_staff`, as edits do. Apply it before the portal that uses it. **Applied** on 13 December 2026 (migration `timeclock_add`).

`2026-12-13-special-hours.sql`: holidays and special days. A store's `settings.special` lists dates that are closed or keep their own hours; `skwyd_store_open` (the check on online orders) reads them before the weekly hours, with overnight hours running past midnight. Without special days it gives the same answer as before. **Applied** on 13 December 2026 (migration `special_hours`).

## Tests

See `tests/README.md`.

`2026-12-12-activate-device-fix.sql`: fixes device activation (every code failed with "column reference who is ambiguous" since the 10 December security fixes). **Applied** on 12 December 2026 (migration `activate_device_key_fix`).
