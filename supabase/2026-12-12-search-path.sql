-- Pin the search path of the two price helpers added on 10 December (Supabase advisor: function_search_path_mutable).
-- Both use only built-in functions, so an empty search path changes nothing they do. Safe to run again.

begin;

alter function public.skwyd_price_val(jsonb) set search_path = '';
alter function public.skwyd_promo_units(jsonb, text[]) set search_path = '';

commit;
