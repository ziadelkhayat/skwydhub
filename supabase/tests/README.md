# Database tests

## Run them all

```
bash supabase/tests/run-local.sh
```

Needs a plain local Postgres (16 works) and a user that may create databases. It loads the stand-ins for Supabase (`supabase-stubs.sql`, `extension-stubs.sql`), the live schema snapshot, `seed.sql` and every later migration in the order they went live (`migrations.txt`; add each new migration there), then runs every `*-tests.sql`: the rolled-back ones on a fresh copy each, the ones that keep their changes in the order below. It ends with "all passed" or names the files with a FAIL or ERROR line. Takes about 10 seconds.

## One at a time

Loads the live schema snapshot on a plain local Postgres (with small stand-ins for Supabase's `auth` and roles), adds sample data and checks that companies can't see or change each other's data.

```
createdb live
psql -d live -f supabase/tests/supabase-stubs.sql
psql -v ON_ERROR_STOP=1 -d live -f supabase/schema-live-2026-12-12.sql
psql -v ON_ERROR_STOP=1 -d live -f supabase/tests/seed.sql
psql -d live -f supabase/tests/multi-company-tests.sql
```

The snapshot already includes the multi-company change (`2026-11-10-multi-company.sql`), so the tests run directly on it; `seed.sql` creates the first company (`co_eatout`) that the change used to create.

PIN hashes (`2026-12-12-staff-pins.sql`): after the steps above, apply the migration and run `psql -d live -f supabase/tests/staff-pins-tests.sql`; every line should end in "ok".

Pay and personal details (`2026-12-13-staff-private.sql`): apply it after the PIN migration, run `staff-pins-tests.sql`, then `staff-private-tests.sql`; apply `2026-12-13-device-codes.sql` and run `device-codes-tests.sql` (every line "ok"). The lock (`2026-12-13-tablet-lock.sql`): apply it, then run `staff-lock-tests.sql` (see the note at its top).

Function guards (`2026-12-13-function-guards.sql`): after seed.sql, apply `2026-12-13-online-order-rules.sql` and the migration, then run `function-guards-tests.sql` (every line "ok").

Inventory lock and payroll privacy (`2026-12-13-inventory-lock.sql`, `2026-12-13-payroll-private.sql`): after the steps above, apply both and run `inventory-lock-tests.sql`, then `payroll-private-tests.sql`; every line should end in "ok".

Online ordering menu (`2026-12-13-public-menu.sql`, `2026-12-13-public-menu-lock.sql`): after the inventory lock tests (they create the test cashier), apply both and run `public-menu-tests.sql`; every line should end in "ok". With step 1 only, the three "visitor reads … directly" lines show what step 2 closes.

Online order rules (`2026-12-13-online-order-rules.sql`): after the steps above, apply it and run `online-order-rules-tests.sql` (changes nothing; all rolled back); every line should end in "ok". Without it, the rule cases come back "placed".

Time clock (`2026-12-13-timeclock-keep.sql`): apply it and run `timeclock-keep-tests.sql` (rolled back); every line should end in "ok". Without it, punches from the last 7 months are lost once there are more than 2,000.

Online sign-in and order limit (`2026-12-13-online-order-signin.sql`): apply it after the online order rules and run `online-order-rules-tests.sql` (rolled back); every line should end in "ok". It now places its orders as a signed-in customer and also checks that a visitor without an account is refused and that a 4th order within 10 minutes is refused. `multi-company-tests.sql` places its web orders as a signed-in customer too.

Inventory history (`2026-12-13-inventory-history-all.sql`): apply it and run `inventory-history-tests.sql` (rolled back); every line should end in "ok". Without it, a day with 3,200 changes returns only 3,000.

Roles (`2026-12-13-role-permissions.sql`): apply it and run `role-permissions-tests.sql` on a database with `staff-private` and `device-codes` (rolled back; it uses its own sample staff, so run it before `staff-private-tests.sql` or on a fresh copy); every line should end in "ok". Without it, 12 lines fail: someone with Employee Management can't save shifts, the time clock, payroll or employees, Manage Settings as a second role can't save, Marketing can't save loyalty, and Manage Settings alone sees pay.

Saves in one step (`2026-12-13-save-in-one-step.sql`): apply it after the roles change and run `save-in-one-step-tests.sql` (rolled back); every line should end in "ok". A two-session check (the team app holding the time clock while a manager clocks someone out) kept both changes; the old read-then-write way lost the clock-in.

Team leave and driver payments (`2026-12-13-team-leave-delivery.sql`): after seed.sql, apply it and run `team-leave-delivery-tests.sql`; every line should end in "ok".

Stock transfers (`2026-12-13-transfer-receive.sql`): run `transfer-receive-tests.sql` after it (rolled back); every line should end in "ok" (18). With the old function, receiving 12 of 10 sent was allowed.

Missed punches (`2026-12-13-timeclock-add.sql`): run `timeclock-add-tests.sql` after seed.sql, the roles change, save-in-one-step and it (rolled back); every line should end in "ok" (14).

Special days (`2026-12-13-special-hours.sql`): run `special-hours-tests.sql` after it (rolled back); every line should end in "ok" (13). Compared with the old function over a week at 15-minute steps (normal, overnight and closed days), without special days the answers were the same.

Rename to skwyd_ (`2026-12-13-skwyd-names.sql`): run `skwyd-names-tests.sql` after it; every line should end in "ok". On the live project it also checks that the monthly invoice job calls `skwyd_sub_auto_invoice`.

Coupons (`2026-12-13-coupon-limits.sql`): run `coupon-limits-tests.sql` after seed.sql, the roles change and it (rolled back); every line should end in "ok" (19).

Rename step 2 (`2026-12-13-skwyd-names-drop.sql`): run `skwyd-names-drop-tests.sql` after it; every line should end in "ok". After step 2, the twin and access checks in `skwyd-names-tests.sql` have no `slick_` functions left to compare and pass trivially.

Breaks (`2026-12-13-breaks.sql`): run `breaks-tests.sql` after seed.sql, the roles change, save-in-one-step, timeclock-add and it (rolled back); every line should end in "ok" (13). The time clock tests (timeclock-add, timeclock-keep, save-in-one-step) still pass after it.

Combos (`2026-12-14-combos.sql`): run `combos-tests.sql` after seed.sql, the roles change and it (rolled back); every line should end in "ok" (10; its web menu line expects combos-online too). online-order-rules and public-menu tests still pass after it.

Combos online (`2026-12-14-combos-online.sql`): run `combos-online-tests.sql` after seed.sql and the migrations (rolled back); every line should end in "ok" (15). online-order-rules (45) and public-menu (13) still pass after it.

Daily summary (`2026-12-14-daily-summary.sql`): run `daily-summary-tests.sql` after seed.sql and the migration (rolled back; locally, leave out its pg_net and pg_cron lines); every line should end in "ok" (26).

Kitchen display (`2026-12-14-kitchen-display.sql`): run `kitchen-display-tests.sql` after seed.sql and the migration (rolled back); every line should end in "ok" (6).

Table reservations (`2026-12-14-reservations.sql`): run `reservations-tests.sql` after seed.sql and the migration (rolled back); every line should end in "ok" (14).

Online table booking (`2026-12-14-online-booking.sql`, after the reservations migration): run `online-booking-tests.sql` after seed.sql and the migrations (rolled back); every line should end in "ok" (28).

Booking emails (`2026-12-14-booking-emails.sql`, after the online booking migration; locally without its pg_net and cron lines): run `booking-emails-tests.sql` after seed.sql and the migrations (rolled back); every line should end in "ok" (19).

Walk-in waitlist (`2026-12-15-waitlist.sql`, after the reservations migration): run `waitlist-tests.sql` after seed.sql and the migrations (rolled back); every line should end in "ok" (8).

No-show protection (`2026-12-16-no-show-limit.sql`, after the online booking migration): run `no-show-limit-tests.sql` after seed.sql and the migrations (rolled back); every line should end in "ok" (6).

POS column check (`scripts/pos-columns.mjs`): registers read signed out (role anon), and a request for one column anon can't read is refused whole, so the register loses that table (products went missing on the web POS on 14 Dec when `combo` was added before its grant). `node scripts/pos-columns.mjs | psql -At -d live` checks every column in the two POS apps' `DEVCOLS` and every table they read with `*`; every line should start with "ok". Run it on the live database too (paste the output of `node scripts/pos-columns.mjs` into the SQL editor) after changing `DEVCOLS` or `COLLECTIONS` and before releasing a POS build. Without `2026-12-15-combo-column-read.sql` it shows `FAIL products.combo`.

Daily summary claims and the test-email limit (`2026-12-15-summary-claim-expiry-test-limit.sql`): run `summary-claim-tests.sql` after seed.sql and the migrations (rolled back); every line should end in "ok" (15). `daily-summary-tests.sql` (26) and `booking-emails-tests.sql` (19) still pass after it.
