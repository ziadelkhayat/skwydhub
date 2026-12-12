-- Gives skwyd_act_fails (the failed device-activation log) a primary key (Supabase advisor: no_primary_key).
-- Nothing reads or writes the new id: inserts name only "who", and the slick_act_fails view reads only "at".
-- Applied on 12 December 2026 as migration act_fails_primary_key.
alter table public.skwyd_act_fails add column if not exists id bigint generated always as identity primary key;
