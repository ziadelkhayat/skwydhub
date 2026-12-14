-- skwyd_kitchen (kitchen speed figures) had no caller: the Speed Of Service report works out the same figures in the browser
-- (ta/src/skwyd/pages/Reports.tsx, report "speed"). Its old definition is in schema-live-2026-12-12.sql under the slick_ name.
drop function if exists public.skwyd_kitchen(date, integer, text[], text, text, integer);
