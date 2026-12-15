# Database

`schema-live-2026-12-12.sql` is the baseline: a snapshot of the live database (schema `public`) on 12 December 2026, rebuilt from the database catalogs. It includes every dated file here up to and including the 2026-12-12 ones (except the two marked "after the snapshot" below) and everything the live database has that no file creates (the `skwyd_*` functions and triggers, the `slick_rt` / `slick_act_fails` views, grants, policies, the realtime publication). It loads on a plain Postgres after `tests/supabase-stubs.sql`.

The dated files are history: don't replay the ones already in the snapshot on top of it (the old 9 November snapshot is in git history). New changes are dated files applied on top of the snapshot: write them against the live definitions (`select pg_get_functiondef('public.<name>(<args>)'::regprocedure)`), make them safe to run twice (`create or replace`, `drop … if exists`, `if not exists`), and wrap them in `begin; … commit;`.

`functions/send-whatsapp-code/`: the Supabase edge function that sends sign-in codes by WhatsApp (Send SMS hook; secrets `SEND_SMS_HOOK_SECRET`, `META_WA_TOKEN`, `META_WA_PHONE_ID`).

Tests: see `tests/README.md`.

## Files and status

In the snapshot (applied):
`2026-11-10-multi-company`, `2026-11-14-admin-companies`, `2026-11-14-business-category`, `2026-11-14-invoicing`, `2026-11-14-owner-details`, `2026-11-14-subscription-billing-page`, `2026-11-14-subscriptions`, `2026-11-14-warehouses-charged`, `2026-11-15-brand-web-address`, `2026-11-15-employee-management`, `2026-11-15-record-uids`, `2026-11-15-record-uids-everywhere`, `2026-11-15-staff-documents`, `2026-11-15-staff-requests`, `2026-11-15-staff-shifts`, `2026-11-18-order-ref-without-prefix`, `2026-11-19-option-ingredient-actions`, `2026-11-20-remove-fast-order`, `2026-11-20-zone-fee-follows-charge`, `2026-11-23-check-number-when-active`, `2026-11-23-pos-device-void-with-approval`, `2026-11-25-db-cleanup`, `2026-11-26-dashboard-series`, `2026-11-26-sale-day-by-close`, `2026-11-26-store-live`, `2026-11-27-customers-filters`, `2026-11-27-dashboard-voids`, `2026-11-29-revoke-anon-signed-in-functions`, and:

| File | What it does | Status |
|---|---|---|
| `2026-12-10-security-fixes.sql` | Logins, device activation, web customers, recipes/costs, voids, server-side pricing of online orders, house accounts, loyalty | Applied 10 Dec (`security_fixes_2026_12_10`) |
| `2026-12-12-search-path.sql` | Pins the search path of `skwyd_price_val` and `skwyd_promo_units` | Applied 12 Dec (`search_path_price_helpers`) |
| `2026-12-12-merge-policies.sql` | One access rule per table and action (same access) | Applied 12 Dec (`merge_permissive_policies`) |
| `2026-12-12-act-fails-key.sql` | Primary key for `skwyd_act_fails` | Applied 12 Dec (`act_fails_primary_key`) |
| `2026-12-12-activate-device-fix.sql` | Fixes device activation ("column reference who is ambiguous" since 10 Dec) | Applied 12 Dec (`activate_device_key_fix`) |
| `2026-12-12-order-promo-invoice-ref.sql` | `orders.promo` and `orders.invoice_ref`; online customers can't set them | Applied 12 Dec (`order_promo_invoice_ref`), after the snapshot: apply on top when rebuilding |
| `2026-12-12-staff-pins.sql` | Staff step 1: `staff_users.has_pin`; `skwyd_pins()` gives PIN hashes only to owners, admins and activated POS tablets | Applied 12 Dec (`staff_pins`), after the snapshot |

Applied on top of the snapshot:

| File | What it does | Status |
|---|---|---|
| `2026-12-13-staff-private.sql` | Staff step 1: `skwyd_can_staff()`, `skwyd_staff_private()` (pay and personal details only to those allowed) | Applied 13 Dec (`staff_private`, `staff_private_no_anon`) |
| `2026-12-13-device-codes.sql` | Device step 1: `skwyd_device_codes()` gives activation codes only to owners and admins | Applied 13 Dec (`device_codes`) |
| `2026-12-13-function-guards.sql` | Inventory document numbers only for staff and POS devices; `skwyd_loyalty_issue` only through `skwyd_loyalty_info`; `skwyd_hm` search path | Applied 13 Dec (`function_guards`) |
| `2026-12-13-inventory-lock.sql` | Stock and inventory document status change only through `skwyd_close_inv_doc` / `skwyd_doc_action` | Applied 12 Dec (`inventory_lock`) |
| `2026-12-13-payroll-private.sql` | `payroll_*` settings rows readable by owners and admins only | Applied 12 Dec (`payroll_private`) |
| `2026-12-13-public-menu.sql` | Online ordering step 1: `skwyd_public_menu` (one brand's ordering data) and `skwyd_public_brand` (name and logo, used by `functions/_middleware.js`) | Applied 13 Dec (`public_menu`) |
| `2026-12-13-public-menu-lock.sql` | Online ordering step 2: visitors and online customers no longer read menu tables directly | Applied 13 Dec (`public_menu_lock`) |
| `2026-12-13-online-order-rules.sql` | Online orders must follow the ordering page's rules (channel, store open, items shown, zone, minimum); adds `skwyd_store_open` | Applied 13 Dec (`online_order_rules`) |
| `2026-12-13-timeclock-keep.sql` | Time clock keeps 400 days of punches instead of the newest 2,000 | Applied 13 Dec (`timeclock_keep`) |
| `2026-12-13-online-order-signin.sql` | Online orders need a signed-in customer in their own name; max 3 per 10 minutes; menu gives the business time zone | Applied 13 Dec (`online_order_signin`) |
| `2026-12-13-inventory-history-all.sql` | `skwyd_inv_history` returns every change in the dates, in a stable order for paging | Applied 13 Dec (`inventory_history_all`) |
| `2026-12-13-role-permissions.sql` | `skwyd_can(permission)`: roles' permissions reach the database (Employee Management, Marketing, Settings) | Applied 13 Dec (`role_permissions`) |
| `2026-12-13-save-in-one-step.sql` | `skwyd_setting_merge`, `skwyd_setting_set`, `skwyd_tc_edit`: settings and time clock saves in one database step | Applied 13 Dec (`save_in_one_step`) |
| `2026-12-14-setting-list-put.sql` | `skwyd_setting_list_put`: coupons, gift cards, promotions and sales channels saved one entry at a time (test: `tests/setting-list-put-tests.sql`) | Applied 14 Dec (`setting_list_put`) |
| `2026-12-14-kb-files-team-read.sql` | Team app users can open Knowledge Base files of their company (the read rule checked the staff name, not the file path) | Applied 14 Dec (`kb_files_team_read`) |
| `2026-12-14-advisor-tidy.sql` | Drops the duplicate coupon_uses index; fixed search_path for `skwyd_cut` | Applied 14 Dec (`advisor_tidy`) |
| `2026-12-13-transfer-receive.sql` | Stock transfers: receive at most what was sent, and the document keeps what was sent | Applied 13 Dec (`transfer_receive`) |
| `2026-12-13-clock-store-words.sql` | The Team app's clock-in messages (`skwyd_team_clock`, `skwyd_team_punch`) say store | Applied 13 Dec (`clock_store_words`) |
| `2026-12-13-timeclock-add.sql` | `skwyd_tc_edit` gets a store argument and an `'add'` action: managers add a missed punch (checked: the business's employee and store, not in the future, at most 24 hours, no overlap), marked `source: 'manual'` | Applied 13 Dec (`timeclock_add`) |
| `2026-12-13-special-hours.sql` | `skwyd_store_open` reads a store's `settings.special` (holidays and special days: closed or own hours) before the weekly hours | Applied 13 Dec (`special_hours`) |
| `2026-12-13-coupon-limits.sql` | Coupons on the POS: `skwyd_coupon_check(code, phone)` (active, dates in the business time zone, maximum uses, maximum per customer) for staff and POS devices; an order carrying a coupon is one use of it with its customer (trigger `skwyd_order_coupons`; a split check counts once); `coupon_uses.customer_id` | Applied 13 Dec (`coupon_limits`) |
| `2026-12-13-breaks.sql` | Breaks: `skwyd_team_break(start, at)` (Team app Start Break / End Break, offline taps sent later); breaks kept on the open clock-in and copied to the punch at clock-out (`skwyd_team_clock`, `skwyd_team_punch`, `skwyd_tc_edit` clock-out; a break still open ends then) | Applied 14 Dec (`breaks`) |
| `2026-12-14-combos.sql` | Combos: `products.combo` (choice groups); a combo's choices (`cmb:` options) take their items' ingredients and options off stock (`skwyd_line_usage`, so sales, waste and returns); combos kept off the web ordering menu (`skwyd_public_menu`). Apply before deploying the portal and POS that read `combo` | Applied 14 Dec (`combos`) |
| `2026-12-14-combos-online.sql` | Combos on the web page and in the call center: the web menu carries `combo` (`skwyd_public_menu`); an online order's combo picks are checked and priced by the server (`skwyd_order_check` with its options check moved unchanged into `skwyd_online_opts`, and `skwyd_online_combo`). Apply before deploying the portal and web page that send combos | Applied 14 Dec (`combos_online`) |
| `2026-12-14-daily-summary.sql` | Daily summary email: each business's day for every store (`skwyd_summary_data`), which are due each hour (`skwyd_summary_due`, once a day by `daily_summary_sends`), the portal's test (`skwyd_summary_test`); turns on pg_net and schedules the hourly `skwyd-daily-summary` job that calls the edge function `daily-summary`. Deploy the edge function with it; it sends nothing until the RESEND_API_KEY secret is set | Applied 14 Dec (`daily_summary`) |
| `2026-12-14-kitchen-display.sql` | Kitchen display: `orders.kds` holds each station's progress (lines done, last bump, voids seen); `skwyd_order_kds` merges one station's entry into the others', so two screens bumping at once never undo each other. Apply before deploying the POS web app with the KDS screen | Applied 14 Dec (`kitchen_display`) |
| `2026-12-14-reservations.sql` | Table reservations: the `reservations` table (store, time, party, tables by name, booked / seated / no-show / cancelled), same access as customers; `skwyd_reservation_check` keeps the store the business's own, tidies the tables and records when the party was seated. Apply before deploying the portal's Reservations page and the register's bookings. | Applied 14 Dec (`reservations`) |
| `2026-12-14-online-booking.sql` | Online table booking: `reservations.web_user`; `skwyd_web_book_info` / `skwyd_web_book_slots` (public: stores, open times and free slots from the business's `reservations` settings) and `skwyd_web_book` / `skwyd_my_bookings` / `skwyd_web_book_cancel` (signed-in customers; limits on party size, lead time, days ahead, guests at once per store, 3 upcoming bookings). Apply before deploying the ordering page's Book a Table and the portal's Online Booking settings. | Applied 14 Dec (`online_booking`) |
| `2026-12-14-booking-emails.sql` | Booking emails for online bookings: the `booking_mail` outbox, filled by a trigger on `reservations` (confirmation, change, cancellation, a reminder before; the store's note of new and customer-cancelled bookings) and sent by the edge function `booking-emails` with Resend; a cron job every 10 minutes sends reminders and retries. Settings: `mailCustomer`, `remind`, `storeEmails` in the `reservations` document. Deploy the `booking-emails` function (no JWT check) with it. | Applied 14 Dec (`booking_emails`; function `booking-emails` deployed) |
| `2026-12-15-waitlist.sql` | Walk-in waitlist: `reservations.quoted` (the wait the guest was told) and `called_at`; statuses `waiting` and `left` (walk-ins are rows with source `walkin`); back on the waitlist clears when they sat down. Apply before deploying the register's Tables → Waitlist and the portal's Walk-ins tab (they read the new columns). | Applied 15 Dec (`waitlist`) |
| `2026-12-13-tablet-lock.sql` | Staff and device step 2: nobody reads `pin_hash`, pay/personal details or device codes straight from `staff_users` / `devices` | Applied 14 Dec (`tablet_lock`). Tablets need a POS app built after 13 December |
| `2026-12-13-team-leave-delivery.sql` | Team app leave saved as `time_off` (old `leave` rows converted); a driver marking a delivery delivered keeps a payment already on the order | Applied 13 Dec (`team_leave_delivery`) |
| `2026-12-13-web-customer-favorites.sql` | `web_customers.favorites`, so online customers' favorite items save to their account (the ordering page already writes it) | Applied 13 Dec (`web_customer_favorites`) |
| `2026-12-13-pins-active.sql` | `skwyd_pins()` leaves out employees switched off (`active = false`), so they can't sign in on a POS | Applied 13 Dec (`pins_active`) |
| `2026-12-13-drop-legacy-slick-functions.sql` | Drops 41 old `slick_*` functions nothing calls (each has a `skwyd_*` replacement) and the views `slick_act_fails` and `slick_rt` | Applied 13 Dec (`drop_legacy_slick_functions`) |
| `2026-12-13-skwyd-names.sql` | Rename step 1: every `slick_` function left gets a `skwyd_` copy with the same access; functions, triggers and the monthly invoice job use the `skwyd_` names; `slick_rt_pkey` is `skwyd_rt_pkey`. The apps call only `skwyd_` names and send `x-skwyd-device`; The PIN salt `slick:` stays (saved PIN hashes use it). Tests: `tests/skwyd-names-tests.sql` | Applied 13 Dec (`skwyd_names`) |
| `2026-12-13-skwyd-names-drop.sql` | Rename step 2: drops the 30 old `slick_` functions; the device key is read only from `x-skwyd-device`. Tests: `tests/skwyd-names-drop-tests.sql` | Applied 13 Dec (`skwyd_names_drop`) |
| `2026-12-15-combo-column-read.sql` | Registers can read `products.combo` again (combos added the column without the grant; the web POS menu failed to load) | Applied 15 Dec (`combo_column_read`) |
