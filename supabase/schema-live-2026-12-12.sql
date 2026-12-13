-- Skwyd Hub: schema snapshot of the LIVE Supabase database (project akrezmxgtorkuwxxctyk), schema public only,
-- taken 12 December 2026. Baseline: includes every dated migration in this folder up to and including 2026-12-12.
--
-- Rebuilt from the system catalogs (pg_get_functiondef, pg_get_viewdef, pg_get_constraintdef, pg_get_indexdef,
-- pg_get_triggerdef, pg_policy, relacl/attacl/proacl), not pg_dump. Structure only, no data.
-- Live server: Postgres 17. Loads on a plain Postgres 16+ after supabase/tests/supabase-stubs.sql
-- (roles anon/authenticated/service_role, auth.users, auth.uid(), extensions schema, supabase_realtime publication).
--
-- Not included (owned by Supabase, outside public): auth/storage/realtime/vault/cron schemas, event triggers,
-- default privileges. Live also has one pg_cron job (schema cron):
--   skwyd-hub-invoices  '0 5 * * *'  select public.slick_sub_auto_invoice()
-- Grants: every relation and every function gets "revoke all" from public/anon/authenticated/service_role and then
-- exactly the grants live has (grants by the owner postgres to itself are implied). MAINTAIN (Postgres 17 only)
-- is covered by "grant all", or by a guarded DO block where only part of the privileges are granted.

set check_function_bodies = off;
set client_min_messages = warning;

-- ======================================================================
-- extensions
-- ======================================================================
-- (Supabase-managed, not needed by public) create extension if not exists pg_cron with schema pg_catalog;
-- (Supabase-managed, not needed by public) create extension if not exists pg_stat_statements with schema extensions;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
-- (Supabase-managed, not needed by public) create extension if not exists supabase_vault with schema vault;
create extension if not exists "uuid-ossp" with schema extensions;

-- ======================================================================
-- sequences
-- ======================================================================
create sequence if not exists public.inv_doc_ca as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.inv_doc_cs as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.inv_doc_ic as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.inv_doc_po as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.inv_doc_pr as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.inv_doc_qa as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.inv_doc_sp as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.inv_doc_to as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.inv_doc_tr as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.invoice_no_seq as bigint increment by 1 minvalue 100000 maxvalue 9223372036854775807 start with 100000 cache 1;
create sequence if not exists public.order_no_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1001 cache 1;
create sequence if not exists public.order_ref_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.return_no_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.sub_invoice_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1001 cache 1;

-- ======================================================================
-- tables
-- ======================================================================
create table public.branch_counters (
  branch_id text not null,
  invoice bigint default 0 not null,
  ret bigint default 0 not null
);

create table public.branches (
  id text default ('br_'::text || substr(md5((random())::text), 1, 10)) not null,
  name text not null,
  code text,
  address text,
  city text,
  phone text,
  open_time text default '11:00'::text,
  close_time text default '23:30'::text,
  active boolean default true not null,
  call_center boolean default true not null,
  production boolean default false not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  brand_id text,
  name_ar text,
  tax_number text,
  lat numeric,
  lng numeric,
  settings jsonb default '{}'::jsonb not null,
  company_id text not null,
  uid uuid default gen_random_uuid() not null,
  deleted boolean default false not null
);

create table public.brand_counters (
  brand_id text not null,
  ref bigint default 0 not null
);

create table public.brands (
  id text default ('brd_'::text || substr(md5((random())::text), 1, 10)) not null,
  name text not null,
  name_ar text,
  active boolean default true not null,
  deleted boolean default false not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  company_id text not null,
  uid uuid default gen_random_uuid() not null,
  slug text
);

create table public.categories (
  id text default ('cat_'::text || substr(md5((random())::text), 1, 10)) not null,
  name text not null,
  name_ar text,
  reference text,
  sort integer,
  deleted boolean default false not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  brand_id text,
  inactive_branch_ids text[] default '{}'::text[] not null,
  channel text,
  product_ids jsonb default '[]'::jsonb not null,
  image_url text,
  company_id text not null,
  uid uuid default gen_random_uuid() not null
);

create table public.charges (
  id text default ('chg_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null,
  name text not null,
  name_ar text,
  type text default 'fixed'::text not null,
  value numeric default 0 not null,
  order_types text[] default '{dinein,pickup,delivery}'::text[] not null,
  auto boolean default true not null,
  tax_group text,
  brand_ids text[] default '{}'::text[] not null,
  branch_ids text[] default '{}'::text[] not null,
  active boolean default true not null,
  sort integer,
  deleted boolean default false not null,
  created_at timestamp with time zone default now() not null,
  company_id text not null,
  uid uuid default gen_random_uuid() not null,
  image_url text,
  color text
);

create table public.chat_groups (
  id text default ('cg_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null,
  company_id text,
  name text not null,
  member_ids text[] default '{}'::text[] not null,
  created_by text,
  deleted boolean default false not null,
  uid uuid default gen_random_uuid() not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  role_ids text[] default '{}'::text[] not null,
  branch_ids text[] default '{}'::text[] not null,
  kind text default 'group'::text not null,
  owner_id text
);

create table public.chat_messages (
  id text default ('cm_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null,
  company_id text,
  group_id text not null,
  sender_id text,
  sender_name text,
  from_office boolean default false not null,
  body text not null,
  deleted boolean default false not null,
  uid uuid default gen_random_uuid() not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.companies (
  id text default ('co_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null,
  name text not null,
  account_no text,
  active boolean default true not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  email text,
  phone text,
  contact_name text,
  country text,
  category text,
  subcategory text,
  currency text
);

create table public.coupon_uses (
  id bigint generated always as identity not null,
  company_id text not null,
  coupon_id text not null,
  order_id text not null,
  created_at timestamp with time zone default now() not null
);

create table public.customers (
  id text default ('cu_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null,
  phone text not null,
  name text,
  email text,
  birthday date,
  notes text,
  tags text[] default '{}'::text[] not null,
  blacklisted boolean default false not null,
  addresses jsonb default '[]'::jsonb not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  gender text,
  web_customer_id uuid,
  deleted_at timestamp with time zone,
  house_account boolean default false not null,
  house_limit numeric(12,2),
  loyalty boolean default true not null,
  company_id text not null,
  uid uuid default gen_random_uuid() not null
);

create table public.day_closes (
  id text default ('dc_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null,
  branch_id text not null,
  business_date date not null,
  closed_at timestamp with time zone default now() not null,
  closed_by text,
  device_id text,
  orders integer default 0 not null,
  sales numeric default 0 not null,
  created_at timestamp with time zone default now() not null,
  company_id text not null,
  uid uuid default gen_random_uuid() not null
);

create table public.delivery_zones (
  id text default ('zon_'::text || substr(md5((random())::text), 1, 10)) not null,
  name text not null,
  branch_id text,
  fee numeric(10,2) default 0,
  min_order numeric(10,2) default 0,
  eta integer,
  active boolean default true not null,
  deleted boolean default false not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  polygon jsonb,
  company_id text not null,
  uid uuid default gen_random_uuid() not null
);

create table public.devices (
  id text default ('dev_'::text || substr(md5((random())::text), 1, 10)) not null,
  name text not null,
  type text default 'cashier'::text not null,
  branch_id text not null,
  code text,
  activated_at timestamp with time zone,
  last_seen timestamp with time zone,
  deleted boolean default false not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  reference text,
  settings jsonb default '{}'::jsonb not null,
  auth_uid uuid,
  key_hash text,
  company_id text not null,
  uid uuid default gen_random_uuid() not null
);

create table public.gift_card_codes (
  company_id text not null,
  code text not null,
  gift_card_id text,
  name text,
  initial numeric default 0 not null,
  customer_id text,
  order_id text,
  branch_id text,
  created_at timestamp with time zone default now() not null,
  uid uuid default gen_random_uuid() not null
);

create table public.gift_card_ledger (
  id bigint generated always as identity not null,
  company_id text not null,
  code text not null,
  kind text not null,
  amount numeric not null,
  order_id text,
  by_name text,
  created_at timestamp with time zone default now() not null
);

create table public.house_account_txns (
  id uuid default gen_random_uuid() not null,
  customer_id text not null,
  kind text not null,
  amount numeric(12,2) not null,
  method text,
  order_id text,
  order_ref text,
  branch_id text,
  note text,
  created_by text,
  created_at timestamp with time zone default now() not null,
  company_id text not null,
  uid uuid default gen_random_uuid() not null
);

create table public.inventory_categories (
  id text default ('ic_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null,
  name text not null,
  name_ar text,
  reference text,
  deleted boolean default false not null,
  created_at timestamp with time zone default now() not null,
  company_id text not null,
  uid uuid default gen_random_uuid() not null
);

create table public.inventory_docs (
  id text default ('id_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null,
  kind text not null,
  ref text,
  name text,
  location_id text,
  reason text,
  direction text default 'deduct'::text not null,
  status text default 'draft'::text not null,
  business_date date default CURRENT_DATE,
  items jsonb default '[]'::jsonb not null,
  notes text,
  created_by text,
  submitted_by text,
  submitted_at timestamp with time zone,
  deleted boolean default false not null,
  created_at timestamp with time zone default now() not null,
  consumed jsonb default '[]'::jsonb not null,
  supplier_id text,
  dest_id text,
  linked_id text,
  received_at timestamp with time zone,
  received_by text,
  company_id text not null,
  delivery_at timestamp with time zone,
  additional_cost numeric default 0 not null,
  uid uuid default gen_random_uuid() not null
);

create table public.inventory_items (
  id text default ('inv_'::text || substr(md5((random())::text), 1, 10)) not null,
  name text not null,
  sku text,
  category text,
  kind text default 'purchased'::text not null,
  storage_unit text,
  ingredient_unit text,
  factor numeric,
  cost numeric(12,4),
  min_level numeric,
  par_level numeric,
  barcode text,
  deleted boolean default false not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  ingredients jsonb default '[]'::jsonb not null,
  max_level numeric,
  name_ar text,
  costing_method text default 'fixed'::text not null,
  company_id text not null,
  menu_item boolean default false not null,
  uid uuid default gen_random_uuid() not null
);

create table public.kb_articles (
  id text default ('kb_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null,
  company_id text,
  title text not null,
  category text,
  body text,
  files jsonb default '[]'::jsonb not null,
  role_ids text[] default '{}'::text[] not null,
  branch_ids text[] default '{}'::text[] not null,
  pinned boolean default false not null,
  ack boolean default false not null,
  created_by text,
  deleted boolean default false not null,
  uid uuid default gen_random_uuid(),
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now(),
  employee_ids text[] default '{}'::text[] not null,
  status text default 'published'::text not null,
  archived boolean default false not null,
  admin_ids text[] default '{}'::text[] not null
);

create table public.kb_reads (
  id text default ('kr_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null,
  company_id text,
  article_id text not null,
  staff_id text not null,
  read_at timestamp with time zone default now(),
  views integer default 1 not null,
  last_viewed_at timestamp with time zone default now() not null
);

create table public.loyalty_ledger (
  id bigint generated always as identity not null,
  company_id text not null,
  customer_id text not null,
  order_id text,
  reward_id bigint,
  kind text not null,
  points numeric not null,
  available_at timestamp with time zone default now() not null,
  note text,
  by_name text,
  created_at timestamp with time zone default now() not null
);

create table public.loyalty_rewards (
  id bigint generated always as identity not null,
  company_id text not null,
  customer_id text not null,
  points numeric not null,
  type text not null,
  value numeric not null,
  max_discount numeric,
  created_at timestamp with time zone default now() not null,
  expires_at timestamp with time zone,
  used_order_id text,
  used_at timestamp with time zone,
  uid uuid default gen_random_uuid() not null
);

create table public.modifier_options (
  id text default ('mo_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null,
  modifier_id text,
  name text not null,
  name_ar text,
  sku text,
  price numeric default 0 not null,
  tax_group text default 'TAX'::text,
  costing_method text default 'ingredients'::text not null,
  cost numeric,
  calories numeric,
  ingredients jsonb default '[]'::jsonb not null,
  custom_prices jsonb default '{}'::jsonb not null,
  inactive_branch_ids text[] default '{}'::text[] not null,
  out_of_stock_branch_ids text[] default '{}'::text[] not null,
  sort integer,
  active boolean default true not null,
  deleted boolean default false not null,
  created_at timestamp with time zone default now() not null,
  company_id text not null,
  nutrition jsonb default '{}'::jsonb not null,
  allergens jsonb default '[]'::jsonb not null,
  uid uuid default gen_random_uuid() not null
);

create table public.modifiers (
  id text default ('mod_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null,
  name text not null,
  name_ar text,
  reference text,
  deleted boolean default false not null,
  created_at timestamp with time zone default now() not null,
  sort integer,
  company_id text not null,
  uid uuid default gen_random_uuid() not null
);

create table public.order_sources (
  id text default ('os_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null,
  name text not null,
  name_ar text,
  reference text,
  sort integer,
  active boolean default true not null,
  deleted boolean default false not null,
  created_at timestamp with time zone default now() not null,
  company_id text not null,
  uid uuid default gen_random_uuid() not null
);

create table public.order_transactions (
  id text default ('ot_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null,
  ref text,
  kind text not null,
  order_id text not null,
  order_no text,
  branch_id text,
  items jsonb default '[]'::jsonb not null,
  total_cost numeric default 0 not null,
  created_at timestamp with time zone default now() not null,
  company_id text not null,
  uid uuid default gen_random_uuid() not null
);

create table public.orders (
  id text default ('ord_'::text || substr(md5((random())::text), 1, 12)) not null,
  no bigint,
  channel text not null,
  source text,
  type text not null,
  status text default 'pending'::text not null,
  branch_id text,
  device_id text,
  shift_id text,
  zone_id text,
  customer_name text,
  phone text,
  address text,
  table_no text,
  notes text,
  items jsonb default '[]'::jsonb not null,
  subtotal numeric(12,2),
  discount_pct numeric,
  discount numeric(12,2) default 0,
  delivery_fee numeric(10,2) default 0,
  total numeric(12,2) default 0 not null,
  payment jsonb,
  agent text,
  handled_by text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  brand_id text,
  lat double precision,
  lng double precision,
  accepted_at timestamp with time zone,
  done_at timestamp with time zone,
  void_reason text,
  voided_at timestamp with time zone,
  voided_by text,
  customer_id text,
  tax numeric default 0 not null,
  invoice_no bigint,
  charges jsonb default '[]'::jsonb not null,
  charges_total numeric default 0 not null,
  receipt_notes text,
  voided_items jsonb default '[]'::jsonb not null,
  returned_items jsonb default '[]'::jsonb not null,
  refund_total numeric default 0 not null,
  stock_action text,
  return_reason text,
  returned_at timestamp with time zone,
  returned_by text,
  approved_by text,
  refund_of text,
  return_no bigint,
  ref text,
  guests integer,
  discount_type text,
  closed_at timestamp with time zone,
  scheduled_at timestamp with time zone,
  customer_user_id uuid,
  company_id text not null,
  edit_request jsonb,
  uid uuid default gen_random_uuid() not null,
  driver_id text,
  driver_name text,
  dispatched_at timestamp with time zone,
  dispatched_by text,
  driver_status text,
  driver_assigned_at timestamp with time zone,
  driver_accepted_at timestamp with time zone,
  picked_at timestamp with time zone,
  pickup_photo text,
  delivered_at timestamp with time zone,
  track_token uuid default gen_random_uuid(),
  driver_lat double precision,
  driver_lng double precision,
  driver_loc_at timestamp with time zone,
  rating_driver smallint,
  rating_order smallint,
  rating_note text,
  rated_at timestamp with time zone,
  driver_settled_at timestamp with time zone,
  driver_settled_by text,
  merged_into text,
  merged_at timestamp with time zone,
  discounts jsonb,
  discount_name text
);

create table public.payment_methods (
  id text default ('pm_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null,
  name text not null,
  name_ar text,
  type text default 'other'::text not null,
  code text,
  open_drawer boolean default false not null,
  active boolean default true not null,
  sort integer,
  deleted boolean default false not null,
  created_at timestamp with time zone default now() not null,
  company_id text not null,
  uid uuid default gen_random_uuid() not null
);

create table public.platform_admins (
  user_id uuid not null,
  name text,
  created_at timestamp with time zone default now() not null
);

create table public.platform_settings (
  id text not null,
  data jsonb default '{}'::jsonb not null,
  updated_at timestamp with time zone default now() not null
);

create table public.platform_view (
  user_id uuid not null,
  company_id text not null,
  until timestamp with time zone not null
);

create table public.products (
  id text default ('prd_'::text || substr(md5((random())::text), 1, 10)) not null,
  name text not null,
  name_ar text,
  sku text,
  category_id text,
  price numeric(10,2) default 0 not null,
  tax_group text default 'TAX'::text,
  description text,
  image_url text,
  channels text[] default ARRAY['pos'::text, 'callcenter'::text, 'delivery'::text, 'takeaway'::text, 'dinein'::text] not null,
  branch_ids text[] default '{}'::text[] not null,
  active boolean default true not null,
  deleted boolean default false not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  brand_id text,
  ingredients jsonb default '[]'::jsonb not null,
  pricing_method text default 'fixed'::text not null,
  costing_method text default 'ingredients'::text not null,
  selling_method text default 'unit'::text not null,
  cost numeric,
  barcode text,
  prep_time integer,
  calories numeric,
  custom_prices jsonb default '{}'::jsonb not null,
  inactive_branch_ids text[] default '{}'::text[] not null,
  out_of_stock_branch_ids text[] default '{}'::text[] not null,
  modifiers jsonb default '[]'::jsonb not null,
  sort integer,
  variant_set_id text,
  variants jsonb default '[]'::jsonb not null,
  variant_recipes jsonb default '{}'::jsonb not null,
  nutrition jsonb default '{}'::jsonb not null,
  allergens jsonb default '[]'::jsonb not null,
  company_id text not null,
  description_ar text,
  uid uuid default gen_random_uuid() not null
);

create table public.roles (
  id text default ('role_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null,
  name text not null,
  description text,
  permissions text[] default '{}'::text[] not null,
  deleted boolean default false not null,
  created_at timestamp with time zone default now() not null,
  name_ar text,
  company_id text not null,
  uid uuid default gen_random_uuid() not null
);

create table public.settings (
  id text not null,
  data jsonb default '{}'::jsonb not null,
  updated_at timestamp with time zone default now() not null,
  company_id text not null
);

create table public.shifts (
  id text default ('sh_'::text || substr(md5((random())::text), 1, 10)) not null,
  device_id text,
  branch_id text,
  cashier text,
  opening_cash numeric(10,2) default 0,
  opened_at timestamp with time zone default now() not null,
  closed_at timestamp with time zone,
  orders integer,
  sales numeric(12,2),
  expected_cash numeric(12,2),
  counted_cash numeric(12,2),
  difference numeric(12,2),
  company_id text not null,
  uid uuid default gen_random_uuid() not null
);

create table public.skwyd_act_fails (
  at timestamp with time zone default now() not null,
  who text,
  id bigint generated always as identity not null
);

create table public.skwyd_rt (
  id integer default 1 not null,
  topic text not null
);

create table public.staff (
  user_id uuid not null,
  name text,
  role text default 'cashier'::text not null,
  branch_id text,
  created_at timestamp with time zone default now() not null,
  company_id text not null
);

create table public.staff_documents (
  id text default ('doc_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null,
  employee_id text not null,
  doc_type text not null,
  number text,
  issued_on date,
  expires_on date,
  file_path text,
  file_name text,
  note text,
  deleted boolean default false,
  company_id text,
  uid uuid default gen_random_uuid(),
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now()
);

create table public.staff_requests (
  id text default ('req_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null,
  employee_id text not null,
  kind text default 'time_off'::text not null,
  leave_type text,
  from_day date,
  to_day date,
  shift_id text,
  swap_with text,
  note text,
  status text default 'pending'::text not null,
  decided_by text,
  decided_at timestamp with time zone,
  decision_note text,
  branch_id text,
  deleted boolean default false,
  company_id text,
  uid uuid default gen_random_uuid(),
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now()
);

create table public.staff_shifts (
  id text not null,
  employee_id text,
  branch_id text,
  day date not null,
  start_time text not null,
  end_time text not null,
  break_min integer default 0,
  job_title text,
  note text,
  published boolean default false,
  deleted boolean default false,
  company_id text,
  uid uuid default gen_random_uuid(),
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now()
);

create table public.staff_users (
  id text default ('usr_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null,
  name text not null,
  email text,
  phone text,
  employee_no text,
  role_id text,
  branch_ids text[] default '{}'::text[] not null,
  pin_hash text,
  active boolean default true not null,
  user_id uuid,
  deleted boolean default false not null,
  created_at timestamp with time zone default now() not null,
  role_ids jsonb default '[]'::jsonb not null,
  language text,
  display_localized boolean default false not null,
  role text,
  company_id text not null,
  uid uuid default gen_random_uuid() not null,
  job_title text,
  hire_date date,
  birth_date date,
  employment_type text,
  pay_type text,
  pay_rate numeric,
  emergency_name text,
  emergency_phone text,
  notes text,
  leave_days numeric,
  onboarding jsonb,
  social_security boolean default false,
  username text,
  app_uid uuid
);

create table public.stock_counts (
  id text default ('sc_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null,
  branch_id text not null,
  item_id text not null,
  qty numeric not null,
  counted_at timestamp with time zone default now() not null,
  counted_by text,
  batch text,
  note text,
  company_id text not null
);

create table public.sub_invoices (
  id text default ('si_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null,
  number text default ('SKW-'::text || lpad((nextval('public.sub_invoice_seq'::regclass))::text, 6, '0'::text)) not null,
  company_id text not null,
  period_start timestamp with time zone not null,
  period_end timestamp with time zone not null,
  cycle text not null,
  lines jsonb default '[]'::jsonb not null,
  subtotal numeric default 0 not null,
  discount numeric default 0 not null,
  total numeric default 0 not null,
  currency text default 'USD'::text not null,
  status text default 'open'::text not null,
  due_at timestamp with time zone default (now() + '7 days'::interval) not null,
  paid_at timestamp with time zone,
  method text,
  reference text,
  provider_ref text,
  created_at timestamp with time zone default now() not null,
  notes text,
  auto boolean default false not null
);

create table public.sub_products (
  id text not null,
  name text not null,
  name_ar text,
  description text,
  unit text default 'branch'::text not null,
  monthly numeric default 0 not null,
  yearly numeric default 0 not null,
  required boolean default false not null,
  active boolean default true not null,
  sort integer default 0 not null
);

create table public.subscriptions (
  company_id text not null,
  status text default 'trial'::text not null,
  complimentary boolean default false not null,
  cycle text default 'monthly'::text not null,
  trial_ends_at timestamp with time zone,
  paid_until timestamp with time zone,
  grace_days integer,
  pos_devices integer default 1 not null,
  modules text[] default '{}'::text[] not null,
  discount_pct numeric default 0 not null,
  custom_prices jsonb default '{}'::jsonb not null,
  locked boolean default false not null,
  notes text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  warehouses integer default 1 not null
);

create table public.suppliers (
  id text default ('sup_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null,
  name text not null,
  code text,
  contact_name text,
  phone text,
  email text,
  address text,
  notes text,
  deleted boolean default false not null,
  created_at timestamp with time zone default now() not null,
  company_id text not null,
  uid uuid default gen_random_uuid() not null
);

create table public.tasks (
  id text default ('tk_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null,
  company_id text,
  title text not null,
  notes text,
  assignee_ids text[] default '{}'::text[] not null,
  branch_id text,
  due_day date,
  status text default 'open'::text not null,
  done_by text,
  done_at timestamp with time zone,
  created_by text,
  deleted boolean default false not null,
  uid uuid default gen_random_uuid(),
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.tax_groups (
  id text default ('tg_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null,
  name text not null,
  name_ar text,
  reference text,
  tax_ids text[] default '{}'::text[] not null,
  deleted boolean default false not null,
  created_at timestamp with time zone default now() not null,
  company_id text not null,
  uid uuid default gen_random_uuid() not null
);

create table public.taxes (
  id text default ('tax_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null,
  name text not null,
  name_ar text,
  rate numeric default 0 not null,
  deleted boolean default false not null,
  created_at timestamp with time zone default now() not null,
  inclusive boolean default true not null,
  company_id text not null,
  order_types jsonb,
  uid uuid default gen_random_uuid() not null
);

create table public.variant_sets (
  id text default ('var_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null,
  name text not null,
  name_ar text,
  options jsonb default '[]'::jsonb not null,
  deleted boolean default false not null,
  created_at timestamp with time zone default now() not null,
  company_id text not null,
  uid uuid default gen_random_uuid() not null
);

create table public.warehouses (
  id text default ('wh_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null,
  name text not null,
  reference text,
  address text,
  deleted boolean default false not null,
  created_at timestamp with time zone default now() not null,
  company_id text not null,
  uid uuid default gen_random_uuid() not null,
  brand_id text
);

create table public.web_customers (
  id uuid not null,
  first_name text,
  last_name text,
  nickname text,
  dob date,
  email text,
  phone text,
  addresses jsonb default '[]'::jsonb not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);


-- ======================================================================
-- primary keys, unique and check constraints
-- ======================================================================
alter table only public.branch_counters add constraint branch_counters_pkey PRIMARY KEY (branch_id);
alter table only public.branches add constraint branches_pkey PRIMARY KEY (id);
alter table only public.brand_counters add constraint brand_counters_pkey PRIMARY KEY (brand_id);
alter table only public.brands add constraint brands_pkey PRIMARY KEY (id);
alter table only public.brands add constraint brands_slug_format CHECK (((slug IS NULL) OR (slug ~ '^[a-z0-9]([a-z0-9-]{1,38}[a-z0-9])?$'::text)));
alter table only public.categories add constraint categories_pkey PRIMARY KEY (id);
alter table only public.charges add constraint charges_pkey PRIMARY KEY (id);
alter table only public.charges add constraint charges_type_check CHECK ((type = ANY (ARRAY['fixed'::text, 'percent'::text, 'open'::text])));
alter table only public.charges add constraint charges_value_check CHECK ((value >= (0)::numeric));
alter table only public.chat_groups add constraint chat_groups_pkey PRIMARY KEY (id);
alter table only public.chat_groups add constraint chat_groups_uid_key UNIQUE (uid);
alter table only public.chat_messages add constraint chat_messages_pkey PRIMARY KEY (id);
alter table only public.chat_messages add constraint chat_messages_uid_key UNIQUE (uid);
alter table only public.chat_messages add constraint chat_messages_body_check CHECK (((length(body) >= 1) AND (length(body) <= 2000)));
alter table only public.companies add constraint companies_pkey PRIMARY KEY (id);
alter table only public.companies add constraint companies_account_no_key UNIQUE (account_no);
alter table only public.coupon_uses add constraint coupon_uses_pkey PRIMARY KEY (id);
alter table only public.customers add constraint customers_pkey PRIMARY KEY (id);
alter table only public.customers add constraint customers_company_phone UNIQUE (company_id, phone);
alter table only public.day_closes add constraint day_closes_pkey PRIMARY KEY (id);
alter table only public.day_closes add constraint day_closes_branch_id_business_date_key UNIQUE (branch_id, business_date);
alter table only public.delivery_zones add constraint delivery_zones_pkey PRIMARY KEY (id);
alter table only public.devices add constraint devices_pkey PRIMARY KEY (id);
alter table only public.gift_card_codes add constraint gift_card_codes_pkey PRIMARY KEY (company_id, code);
alter table only public.gift_card_ledger add constraint gift_card_ledger_pkey PRIMARY KEY (id);
alter table only public.gift_card_ledger add constraint gift_card_ledger_kind_check CHECK ((kind = ANY (ARRAY['issue'::text, 'redeem'::text, 'refund'::text, 'adjust'::text])));
alter table only public.house_account_txns add constraint house_account_txns_pkey PRIMARY KEY (id);
alter table only public.house_account_txns add constraint house_account_txns_amount_check CHECK ((amount > (0)::numeric));
alter table only public.house_account_txns add constraint house_account_txns_kind_check CHECK ((kind = ANY (ARRAY['charge'::text, 'payment'::text])));
alter table only public.inventory_categories add constraint inventory_categories_pkey PRIMARY KEY (id);
alter table only public.inventory_docs add constraint inventory_docs_pkey PRIMARY KEY (id);
alter table only public.inventory_docs add constraint inventory_docs_direction_check CHECK ((direction = ANY (ARRAY['deduct'::text, 'add'::text])));
alter table only public.inventory_docs add constraint inventory_docs_kind_check CHECK ((kind = ANY (ARRAY['quantity'::text, 'cost'::text, 'spot'::text, 'sheet'::text, 'production'::text, 'purchase'::text, 'torder'::text, 'transfer'::text])));
alter table only public.inventory_docs add constraint inventory_docs_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'pending'::text, 'closed'::text, 'rejected'::text])));
alter table only public.inventory_items add constraint inventory_items_pkey PRIMARY KEY (id);
alter table only public.inventory_items add constraint inventory_items_kind_check CHECK ((kind = ANY (ARRAY['purchased'::text, 'produced'::text])));
alter table only public.kb_articles add constraint kb_articles_pkey PRIMARY KEY (id);
alter table only public.kb_reads add constraint kb_reads_pkey PRIMARY KEY (id);
alter table only public.kb_reads add constraint kb_reads_article_id_staff_id_key UNIQUE (article_id, staff_id);
alter table only public.loyalty_ledger add constraint loyalty_ledger_pkey PRIMARY KEY (id);
alter table only public.loyalty_ledger add constraint loyalty_ledger_kind_check CHECK ((kind = ANY (ARRAY['earn'::text, 'reverse'::text, 'convert'::text, 'restore'::text, 'adjust'::text, 'expire'::text])));
alter table only public.loyalty_rewards add constraint loyalty_rewards_pkey PRIMARY KEY (id);
alter table only public.modifier_options add constraint modifier_options_pkey PRIMARY KEY (id);
alter table only public.modifiers add constraint modifiers_pkey PRIMARY KEY (id);
alter table only public.order_sources add constraint order_sources_pkey PRIMARY KEY (id);
alter table only public.order_transactions add constraint order_transactions_pkey PRIMARY KEY (id);
alter table only public.order_transactions add constraint order_transactions_kind_check CHECK ((kind = ANY (ARRAY['consumption'::text, 'return'::text, 'waste'::text])));
alter table only public.orders add constraint orders_pkey PRIMARY KEY (id);
alter table only public.orders add constraint orders_channel_check CHECK ((channel = ANY (ARRAY['pos'::text, 'callcenter'::text, 'online'::text])));
alter table only public.orders add constraint orders_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'review'::text, 'pending'::text, 'active'::text, 'declined'::text, 'closed'::text, 'void'::text, 'returned'::text, 'refund'::text, 'merged'::text])));
alter table only public.orders add constraint orders_type_check CHECK ((type = ANY (ARRAY['dinein'::text, 'pickup'::text, 'delivery'::text])));
alter table only public.payment_methods add constraint payment_methods_pkey PRIMARY KEY (id);
alter table only public.payment_methods add constraint payment_methods_type_check CHECK ((type = ANY (ARRAY['cash'::text, 'card'::text, 'other'::text])));
alter table only public.platform_admins add constraint platform_admins_pkey PRIMARY KEY (user_id);
alter table only public.platform_settings add constraint platform_settings_pkey PRIMARY KEY (id);
alter table only public.platform_view add constraint platform_view_pkey PRIMARY KEY (user_id);
alter table only public.products add constraint products_pkey PRIMARY KEY (id);
alter table only public.roles add constraint roles_pkey PRIMARY KEY (id);
alter table only public.settings add constraint settings_pkey PRIMARY KEY (company_id, id);
alter table only public.shifts add constraint shifts_pkey PRIMARY KEY (id);
alter table only public.skwyd_act_fails add constraint skwyd_act_fails_pkey PRIMARY KEY (id);
alter table only public.skwyd_rt add constraint slick_rt_pkey PRIMARY KEY (id);
alter table only public.staff add constraint staff_pkey PRIMARY KEY (user_id);
alter table only public.staff add constraint staff_role_check CHECK ((role = ANY (ARRAY['owner'::text, 'admin'::text, 'agent'::text, 'cashier'::text])));
alter table only public.staff_documents add constraint staff_documents_pkey PRIMARY KEY (id);
alter table only public.staff_documents add constraint staff_documents_uid_key UNIQUE (uid);
alter table only public.staff_requests add constraint staff_requests_pkey PRIMARY KEY (id);
alter table only public.staff_requests add constraint staff_requests_uid_key UNIQUE (uid);
alter table only public.staff_shifts add constraint staff_shifts_pkey PRIMARY KEY (id);
alter table only public.staff_shifts add constraint staff_shifts_uid_key UNIQUE (uid);
alter table only public.staff_users add constraint staff_users_pkey PRIMARY KEY (id);
alter table only public.staff_users add constraint staff_users_user_id_key UNIQUE (user_id);
alter table only public.stock_counts add constraint stock_counts_pkey PRIMARY KEY (id);
alter table only public.sub_invoices add constraint sub_invoices_pkey PRIMARY KEY (id);
alter table only public.sub_invoices add constraint sub_invoices_number_key UNIQUE (number);
alter table only public.sub_invoices add constraint sub_invoices_status_check CHECK ((status = ANY (ARRAY['open'::text, 'paid'::text, 'void'::text])));
alter table only public.sub_products add constraint sub_products_pkey PRIMARY KEY (id);
alter table only public.sub_products add constraint sub_products_unit_check CHECK ((unit = ANY (ARRAY['device'::text, 'warehouse'::text, 'branch'::text, 'company'::text])));
alter table only public.subscriptions add constraint subscriptions_pkey PRIMARY KEY (company_id);
alter table only public.subscriptions add constraint subscriptions_cycle_check CHECK ((cycle = ANY (ARRAY['monthly'::text, 'yearly'::text])));
alter table only public.subscriptions add constraint subscriptions_discount_pct_check CHECK (((discount_pct >= (0)::numeric) AND (discount_pct <= (100)::numeric)));
alter table only public.subscriptions add constraint subscriptions_pos_devices_check CHECK ((pos_devices >= 0));
alter table only public.subscriptions add constraint subscriptions_status_check CHECK ((status = ANY (ARRAY['trial'::text, 'active'::text, 'cancelled'::text])));
alter table only public.suppliers add constraint suppliers_pkey PRIMARY KEY (id);
alter table only public.tasks add constraint tasks_pkey PRIMARY KEY (id);
alter table only public.tax_groups add constraint tax_groups_pkey PRIMARY KEY (id);
alter table only public.taxes add constraint taxes_pkey PRIMARY KEY (id);
alter table only public.taxes add constraint taxes_rate_check CHECK (((rate >= (0)::numeric) AND (rate <= (100)::numeric)));
alter table only public.variant_sets add constraint variant_sets_pkey PRIMARY KEY (id);
alter table only public.warehouses add constraint warehouses_pkey PRIMARY KEY (id);
alter table only public.web_customers add constraint web_customers_pkey PRIMARY KEY (id);

-- ======================================================================
-- foreign keys
-- ======================================================================
alter table only public.branches add constraint branches_brand_id_fkey FOREIGN KEY (brand_id) REFERENCES public.brands(id);
alter table only public.branches add constraint branches_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.brands add constraint brands_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.categories add constraint categories_brand_id_fkey FOREIGN KEY (brand_id) REFERENCES public.brands(id);
alter table only public.categories add constraint categories_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.charges add constraint charges_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.chat_messages add constraint chat_messages_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.chat_groups(id);
alter table only public.customers add constraint customers_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.day_closes add constraint day_closes_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE CASCADE;
alter table only public.day_closes add constraint day_closes_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.delivery_zones add constraint delivery_zones_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id);
alter table only public.delivery_zones add constraint delivery_zones_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.devices add constraint devices_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id);
alter table only public.devices add constraint devices_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.house_account_txns add constraint house_account_txns_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.house_account_txns add constraint house_account_txns_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;
alter table only public.inventory_categories add constraint inventory_categories_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.inventory_docs add constraint inventory_docs_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.inventory_items add constraint inventory_items_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.kb_reads add constraint kb_reads_article_id_fkey FOREIGN KEY (article_id) REFERENCES public.kb_articles(id) ON DELETE CASCADE;
alter table only public.loyalty_ledger add constraint loyalty_ledger_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;
alter table only public.loyalty_rewards add constraint loyalty_rewards_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;
alter table only public.modifier_options add constraint modifier_options_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.modifier_options add constraint modifier_options_modifier_id_fkey FOREIGN KEY (modifier_id) REFERENCES public.modifiers(id) ON DELETE CASCADE;
alter table only public.modifiers add constraint modifiers_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.order_sources add constraint order_sources_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.order_transactions add constraint order_transactions_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.orders add constraint orders_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id);
alter table only public.orders add constraint orders_brand_id_fkey FOREIGN KEY (brand_id) REFERENCES public.brands(id);
alter table only public.orders add constraint orders_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.orders add constraint orders_device_id_fkey FOREIGN KEY (device_id) REFERENCES public.devices(id);
alter table only public.orders add constraint orders_shift_id_fkey FOREIGN KEY (shift_id) REFERENCES public.shifts(id);
alter table only public.orders add constraint orders_zone_id_fkey FOREIGN KEY (zone_id) REFERENCES public.delivery_zones(id);
alter table only public.payment_methods add constraint payment_methods_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.platform_admins add constraint platform_admins_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table only public.platform_view add constraint platform_view_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;
alter table only public.products add constraint products_brand_id_fkey FOREIGN KEY (brand_id) REFERENCES public.brands(id);
alter table only public.products add constraint products_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.categories(id);
alter table only public.products add constraint products_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.roles add constraint roles_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.settings add constraint settings_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.shifts add constraint shifts_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id);
alter table only public.shifts add constraint shifts_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.shifts add constraint shifts_device_id_fkey FOREIGN KEY (device_id) REFERENCES public.devices(id);
alter table only public.staff add constraint staff_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id);
alter table only public.staff add constraint staff_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.staff add constraint staff_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table only public.staff_users add constraint staff_users_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.staff_users add constraint staff_users_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.roles(id) ON DELETE SET NULL;
alter table only public.staff_users add constraint staff_users_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table only public.stock_counts add constraint stock_counts_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.stock_counts add constraint stock_counts_item_id_fkey FOREIGN KEY (item_id) REFERENCES public.inventory_items(id) ON DELETE CASCADE;
alter table only public.sub_invoices add constraint sub_invoices_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;
alter table only public.subscriptions add constraint subscriptions_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;
alter table only public.suppliers add constraint suppliers_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.tax_groups add constraint tax_groups_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.taxes add constraint taxes_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.variant_sets add constraint variant_sets_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.warehouses add constraint warehouses_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);
alter table only public.web_customers add constraint web_customers_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- ======================================================================
-- functions
-- ======================================================================
CREATE OR REPLACE FUNCTION public.skwyd_activate_device(p_code text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare d record;
begin
  if auth.uid() is null then return json_build_object('error', 'auth'); end if;
  select * into d from public.devices where code = p_code and coalesce(deleted, false) = false limit 1;
  if not found then return json_build_object('error', 'invalid'); end if;
  if d.activated_at is not null and d.auth_uid is distinct from auth.uid() then return json_build_object('error', 'used'); end if;
  update public.devices set activated_at = now(), last_seen = now(), auth_uid = auth.uid() where id = d.id;
  return json_build_object('id', d.id);
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_activate_device_key(p_code text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare d record; k text; hs jsonb := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
        who text := coalesce(hs->>'cf-connecting-ip', split_part(hs->>'x-forwarded-for', ',', 1), auth.uid()::text, '?');
begin
  if (select count(*) from public.skwyd_act_fails where at > now() - interval '10 minutes' and who = skwyd_activate_device_key.who) >= 20
     or (select count(*) from public.skwyd_act_fails where at > now() - interval '10 minutes') >= 500 then
    return json_build_object('error', 'wait');
  end if;
  if coalesce(p_code, '') !~ '^[0-9]{6}$' then d := null; else
    select * into d from public.devices where code = p_code and coalesce(deleted, false) = false and activated_at is null order by created_at desc limit 1;
  end if;
  if d.id is null then
    if exists (select 1 from public.devices where code = p_code and coalesce(deleted, false) = false) then return json_build_object('error', 'used'); end if;
    insert into public.skwyd_act_fails (who) values (who);
    delete from public.skwyd_act_fails where at < now() - interval '1 day';
    return json_build_object('error', 'invalid');
  end if;
  k := encode(extensions.gen_random_bytes(32), 'hex');
  begin
    update public.devices set activated_at = now(), last_seen = now(), key_hash = encode(extensions.digest(k, 'sha256'), 'hex') where id = d.id;
  exception when others then
    return json_build_object('error', 'plan', 'message', sqlerrm);
  end;
  return json_build_object('id', d.id, 'key', k, 'topic', (select topic from public.skwyd_rt where id = 1));
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_branch_numbers()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare since timestamptz; n bigint; prev orders%rowtype; bkey text; grp text;
begin
  if tg_op = 'INSERT' then
    select * into prev from orders where id = new.id;
    if found then
      new.ref := coalesce(prev.ref, new.ref); new.invoice_no := coalesce(prev.invoice_no, new.invoice_no); new.return_no := coalesce(prev.return_no, new.return_no); new.no := coalesce(prev.no, new.no);
      return new;
    end if;
  end if;
  if coalesce(new.status, '') = 'draft' then
    if tg_op = 'INSERT' then new.ref := null; end if;
  elsif new.ref is null or (tg_op = 'INSERT') or (coalesce(old.status, '') = 'draft' and old.ref is null) then
    if tg_op = 'INSERT' or new.ref is null then
      bkey := coalesce(new.brand_id::text, (select b.brand_id::text from branches b where b.id::text = new.branch_id::text), 'none');
      perform pg_advisory_xact_lock(hashtext('skwyd_brand_ref:' || bkey));
      insert into brand_counters (brand_id, ref) values (bkey, 100001)
        on conflict (brand_id) do update set ref = greatest(brand_counters.ref, 100000) + 1
        returning ref into n;
      new.ref := n::text;
    end if;
  end if;

  if new.branch_id is null then return new; end if;
  perform pg_advisory_xact_lock(hashtext('skwyd_branch_numbers:' || new.branch_id::text));

  if new.status = 'refund' then
    if new.return_no is not null and (tg_op = 'INSERT' or old.return_no is null) then
      insert into branch_counters (branch_id, ret) values (new.branch_id::text, 100001)
        on conflict (branch_id) do update set ret = greatest(coalesce(branch_counters.ret, 0), 100000) + 1
        returning ret into n;
      new.return_no := n;
    end if;
  end if;

  -- check number: when the order or return first gets one, this store's next number
  if new.invoice_no is not null and (tg_op = 'INSERT' or old.invoice_no is null) then
    insert into branch_counters (branch_id, invoice) values (new.branch_id::text, 100001)
      on conflict (branch_id) do update set invoice = greatest(coalesce(branch_counters.invoice, 0), 100000) + 1
      returning invoice into n;
    new.invoice_no := n;
  end if;

  -- order (call) number: unique in the store since its last end of day; a return takes the next one too
  select max(closed_at) into since from day_closes where branch_id::text = new.branch_id::text;
  if new.status = 'refund' and tg_op = 'INSERT' and new.no is null then
    select coalesce(max(nullif(regexp_replace(o.no::text, '\D', '', 'g'), '')::bigint), 0) + 1 into n
      from orders o where o.branch_id = new.branch_id and o.id <> new.id and o.created_at > coalesce(since, '-infinity'::timestamptz);
    new.no := n;
    return new;
  end if;
  grp := nullif(new.payment->'split'->>'group', '');
  if new.no is not null and (tg_op = 'INSERT' or old.no is distinct from new.no) then
    if exists (select 1 from orders o where o.branch_id = new.branch_id and o.id <> new.id
               and o.no::text = new.no::text and o.created_at > coalesce(since, '-infinity'::timestamptz)
               and (grp is null or coalesce(o.payment->'split'->>'group', '') <> grp)) then
      select coalesce(max(nullif(regexp_replace(o.no::text, '\D', '', 'g'), '')::bigint), 0) + 1 into n
        from orders o where o.branch_id = new.branch_id and o.id <> new.id and o.created_at > coalesce(since, '-infinity'::timestamptz);
      new.no := n;
    end if;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_charge_zone_fees()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare f numeric;
begin
  f := case when coalesce(new.deleted,false) or new.active = false or coalesce(new.type,'fixed') <> 'fixed' then 0 else coalesce(new.value,0) end;
  update delivery_zones z set fee = f, updated_at = now()
   where z.company_id is not distinct from new.company_id and coalesce(z.fee,0) <> f
     and exists (select 1 from settings s where s.id = 'dcharges' and s.company_id is not distinct from new.company_id and s.data->'map'->>z.id = new.id);
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_chat_member(g public.chat_groups, e public.staff_users)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select e.id = any(g.member_ids)
    or (coalesce(cardinality(g.role_ids),0) > 0 and (e.role_id = any(g.role_ids) or exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(e.role_ids) = 'array' then e.role_ids else '[]'::jsonb end) r where r = any(g.role_ids))))
    or (coalesce(cardinality(g.branch_ids),0) > 0 and coalesce(e.branch_ids,'{}') && g.branch_ids);
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_claim_login()
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare u staff_users; lvl text; em text;
begin
  if auth.uid() is null then return null; end if;
  if exists(select 1 from staff where user_id = auth.uid()) then return (select role from staff where user_id = auth.uid()); end if;
  select email into em from auth.users where id = auth.uid() and email_confirmed_at is not null;
  if em is null then return null; end if;
  if (select count(distinct company_id) from staff_users where lower(email) = lower(em) and active and not deleted and (user_id is null or user_id = auth.uid())) <> 1 then return null; end if;
  select * into u from staff_users where lower(email) = lower(em) and active and not deleted and (user_id is null or user_id = auth.uid()) order by created_at limit 1;
  if u.id is null then return null; end if;
  if u.role = 'owner' and not exists (select 1 from staff where company_id = u.company_id and role = 'owner') then
    lvl := 'owner';
  else
    select case when 'bo_manage' = any(r.permissions) then 'admin' when exists(select 1 from unnest(r.permissions) p where p like 'bo_%') then 'agent' else null end
      into lvl from roles r where r.id = u.role_id and not r.deleted and r.company_id = u.company_id;
  end if;
  if lvl is null then return null; end if;
  update staff_users set user_id = auth.uid() where id = u.id;
  insert into staff (company_id, user_id, name, role, branch_id) values (u.company_id, auth.uid(), u.name, lvl, u.branch_ids[1]);
  return lvl;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_close_inv_doc(p_id text, p_by text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare d inventory_docs; ln jsonb; ing jsonb; it inventory_items; sub inventory_items; cur numeric; n int := 0;
        use_qty numeric; batch_cost numeric; unit_cost numeric; used jsonb := '{}'::jsonb; k text; v_consumed jsonb := '[]'::jsonb;
begin
  select * into d from inventory_docs where id = p_id for update;
  if d.id is null then raise exception 'Document not found'; end if;
  if coalesce(d.ref, '') = '' and d.kind <> 'sheet' then d.ref := skwyd_inv_next_ref(d.kind, d.reason); update inventory_docs set ref = d.ref where id = d.id; end if;
  if d.status = 'closed' then raise exception 'Already closed'; end if;
  if d.kind = 'sheet' then raise exception 'Count sheets are not closed'; end if;
  if jsonb_array_length(d.items) = 0 then raise exception 'Add at least one item'; end if;
  if d.kind in ('quantity','spot','production') and coalesce(d.location_id,'') = '' then raise exception 'Choose a branch or warehouse'; end if;

  for ln in select * from jsonb_array_elements(d.items) loop
    if d.kind = 'quantity' then
      select qty into cur from stock_counts where branch_id = d.location_id and item_id = ln->>'itemId' order by counted_at desc limit 1;
      insert into stock_counts(branch_id, item_id, qty, counted_by, batch, note)
      values (d.location_id, ln->>'itemId',
              greatest(0, coalesce(cur,0) + case when d.direction = 'add' then 1 else -1 end * coalesce((ln->>'qty')::numeric,0)),
              p_by, d.ref, 'Quantity adjustment' || coalesce(': ' || d.reason, ''));
    elsif d.kind = 'cost' then
      update inventory_items set cost = (ln->>'cost')::numeric where id = ln->>'itemId';
    elsif d.kind = 'production' then
      select * into it from inventory_items where id = ln->>'itemId';
      if it.id is null then raise exception 'Item not found'; end if;
      if jsonb_array_length(coalesce(it.ingredients,'[]')) = 0 then raise exception '% has no ingredients. Add them on the item first.', it.name; end if;
      batch_cost := 0;
      for ing in select * from jsonb_array_elements(it.ingredients) loop
        select * into sub from inventory_items where id = ing->>'itemId';
        if sub.id is null then continue; end if;
        -- recipe quantity is in the ingredient unit, stock is kept in the storage unit
        use_qty := coalesce((ing->>'qty')::numeric,0) * coalesce((ln->>'qty')::numeric,0) / nullif(coalesce(sub.factor,1),0);
        used := jsonb_set(used, array[sub.id], to_jsonb(coalesce((used->>sub.id)::numeric,0) + use_qty));
        batch_cost := batch_cost + use_qty * coalesce(sub.cost,0);
      end loop;
      -- add what was produced
      select qty into cur from stock_counts where branch_id = d.location_id and item_id = it.id order by counted_at desc limit 1;
      insert into stock_counts(branch_id, item_id, qty, counted_by, batch, note)
      values (d.location_id, it.id, coalesce(cur,0) + coalesce((ln->>'qty')::numeric,0), p_by, d.ref, 'Production');
      unit_cost := batch_cost / nullif((ln->>'qty')::numeric, 0);
      if unit_cost is not null and coalesce(it.costing_method,'fixed') = 'transactions' then
        update inventory_items set cost = round(unit_cost, 5) where id = it.id;
      end if;
    end if;
    n := n + 1;
  end loop;

  -- production: take the ingredients out of stock (one movement per ingredient)
  if d.kind = 'production' then
    for k in select jsonb_object_keys(used) loop
      select * into sub from inventory_items where id = k;
      select qty into cur from stock_counts where branch_id = d.location_id and item_id = k order by counted_at desc limit 1;
      insert into stock_counts(branch_id, item_id, qty, counted_by, batch, note)
      values (d.location_id, k, greatest(0, coalesce(cur,0) - (used->>k)::numeric), p_by, d.ref, 'Consumption from production');
      v_consumed := v_consumed || jsonb_build_object('itemId', k, 'qty', round((used->>k)::numeric, 5), 'cost', coalesce(sub.cost,0));
    end loop;
  end if;

  update inventory_docs set status = 'closed', submitted_by = p_by, submitted_at = now(), consumed = v_consumed where id = p_id;
  return jsonb_build_object('ref', d.ref, 'items', n, 'consumed', jsonb_array_length(v_consumed));
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_company()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(
    public.slick_view_company(),
    (select s.company_id from public.staff s where s.user_id = auth.uid()),
    (select d.company_id from public.devices d
      where d.auth_uid = auth.uid() and d.activated_at is not null and coalesce(d.deleted, false) = false limit 1),
    (select d.company_id from public.devices d where d.id = public.skwyd_device_id())
  );
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_company_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare k text;
begin
  if new.id <> 'company' or pg_trigger_depth() > 1 or slick_is_platform_admin() then return new; end if;
  foreach k in array array['name','accountNo','bizCategory','bizSubcategory','country','currency'] loop
    if coalesce(old.data->>k, '') <> '' then new.data := jsonb_set(coalesce(new.data, '{}'::jsonb), array[k], old.data->k); end if;
  end loop;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_company_of(j jsonb)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(
    (select company_id from public.branches  where id = j->>'branch_id'),
    (select company_id from public.brands    where id = j->>'brand_id'),
    (select company_id from public.modifiers where id = j->>'modifier_id'),
    (select company_id from public.customers where id = j->>'customer_id'),
    (select company_id from public.orders    where id = j->>'order_id'));
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_company_to_settings()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  update settings set data = coalesce(data, '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object(
      'name', nullif(new.name, ''), 'accountNo', nullif(new.account_no, ''), 'bizCategory', nullif(new.category, ''),
      'bizSubcategory', nullif(new.subcategory, ''), 'country', nullif(new.country, ''), 'currency', nullif(new.currency, '')))
  where id = 'company' and company_id = new.id;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_coupon_counts()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_object_agg(coupon_id, n), '{}'::jsonb) from (select coupon_id, count(*) n from coupon_uses where company_id = skwyd_company() group by coupon_id) t;
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_coupon_find(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me text := skwyd_company(); cp jsonb; used int;
begin
  if me is null then raise exception 'Not allowed'; end if;
  select x into cp from settings s, jsonb_array_elements(coalesce(s.data->'list','[]'::jsonb)) x
    where s.company_id = me and s.id = 'coupons' and upper(x->>'code') = upper(trim(p_code)) and coalesce((x->>'deleted')::boolean, false) = false limit 1;
  if cp is null then return jsonb_build_object('ok', false, 'msg', 'Coupon not found'); end if;
  if coalesce((cp->>'active')::boolean, true) = false then return jsonb_build_object('ok', false, 'msg', 'This coupon is not active'); end if;
  if nullif(cp->>'start','') is not null and (cp->>'start')::date > (now() at time zone 'Asia/Beirut')::date then return jsonb_build_object('ok', false, 'msg', 'This coupon is not usable yet'); end if;
  if nullif(cp->>'end','') is not null and (cp->>'end')::date < (now() at time zone 'Asia/Beirut')::date then return jsonb_build_object('ok', false, 'msg', 'This coupon has expired'); end if;
  select count(*) into used from coupon_uses where company_id = me and coupon_id = cp->>'id';
  if nullif(cp->>'maxUses','') is not null and used >= (cp->>'maxUses')::int then return jsonb_build_object('ok', false, 'msg', 'This coupon has reached its maximum uses'); end if;
  return jsonb_build_object('ok', true, 'coupon', cp, 'used', used);
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_coupon_release()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.status in ('void','declined') and old.status is distinct from new.status then
    delete from coupon_uses where company_id = new.company_id and order_id = new.id;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_coupon_use(p_coupon text, p_order text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me text := skwyd_company(); cp jsonb; used int;
begin
  if me is null or staff_role() is null then raise exception 'Not allowed'; end if;
  perform pg_advisory_xact_lock(hashtext('cpn:' || me || ':' || p_coupon));
  if exists(select 1 from coupon_uses where company_id = me and coupon_id = p_coupon and order_id = p_order) then return jsonb_build_object('ok', true); end if;
  select x into cp from settings s, jsonb_array_elements(coalesce(s.data->'list','[]'::jsonb)) x where s.company_id = me and s.id = 'coupons' and x->>'id' = p_coupon limit 1;
  if cp is null then return jsonb_build_object('ok', false, 'msg', 'Coupon not found'); end if;
  select count(*) into used from coupon_uses where company_id = me and coupon_id = p_coupon;
  if nullif(cp->>'maxUses','') is not null and used >= (cp->>'maxUses')::int then return jsonb_build_object('ok', false, 'msg', 'This coupon has reached its maximum uses'); end if;
  insert into coupon_uses(company_id, coupon_id, order_id) values (me, p_coupon, p_order);
  return jsonb_build_object('ok', true);
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_customers(p_q text DEFAULT ''::text, p_filter text DEFAULT 'all'::text, p_sort text DEFAULT 'last'::text, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0, p_f jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
with st as (
  select customer_id, count(*) n, sum(total) spent, max(created_at) last_at, min(created_at) first_at
  from orders where customer_id is not null and status in ('pending','active','closed') group by customer_id
), ha as (
  select customer_id, sum(case when kind = 'payment' then amount else -amount end) bal
  from house_account_txns where customer_id is not null group by customer_id
), c as (
  select c.*, coalesce(st.n,0) n, coalesce(st.spent,0) spent, st.last_at, st.first_at, coalesce(ha.bal,0) bal
  from customers c left join st on st.customer_id = c.id left join ha on ha.customer_id = c.id
), f as (
  select * from c
  where (coalesce(p_q,'') = '' or c.name ilike '%'||p_q||'%' or c.phone ilike '%'||regexp_replace(p_q,'[^0-9+]','','g')||'%' and regexp_replace(p_q,'[^0-9+]','','g') <> '' or c.email ilike '%'||p_q||'%')
    and case p_filter
      when 'deleted' then deleted_at is not null
      when 'blacklisted' then blacklisted and deleted_at is null
      when 'orders' then n >= 1 and deleted_at is null
      when 'negative' then bal < 0 and deleted_at is null
      when 'repeat' then n >= 2 and deleted_at is null
      when 'new' then first_at >= now() - interval '30 days' and deleted_at is null
      when 'inactive' then last_at < now() - interval '60 days' and deleted_at is null
      else deleted_at is null end
    and (coalesce(p_f->>'name','') = '' or c.name ilike '%'||(p_f->>'name')||'%')
    and (coalesce(p_f->>'phone','') = '' or c.phone ilike '%'||regexp_replace(p_f->>'phone','[^0-9+]','','g')||'%')
    and (coalesce(p_f->>'email','') = '' or c.email ilike '%'||(p_f->>'email')||'%')
    and (coalesce(p_f->>'tag','') = '' or (p_f->>'tag') = any(coalesce(c.tags, '{}')))
    and (coalesce(p_f->>'orders','') = '' or (n >= 1) = ((p_f->>'orders') = 'yes'))
    and (coalesce(p_f->>'black','') = '' or coalesce(blacklisted,false) = ((p_f->>'black') = 'yes'))
    and (coalesce(p_f->>'loyalty','') = '' or coalesce(loyalty,false) = ((p_f->>'loyalty') = 'yes'))
    and (coalesce(p_f->>'house','') = '' or coalesce(house_account,false) = ((p_f->>'house') = 'yes'))
    and (coalesce(p_f->>'updated','') = '' or coalesce(c.updated_at, c.created_at) >= (p_f->>'updated')::date)
)
select jsonb_build_object(
  'count', (select count(*) from f),
  'summary', (select jsonb_build_object('total', count(*), 'new30', count(*) filter (where first_at >= now() - interval '30 days'),
                 'repeat', count(*) filter (where n >= 2), 'withOrders', count(*) filter (where n >= 1),
                 'avgSpend', coalesce(avg(spent) filter (where n >= 1), 0), 'blacklisted', count(*) filter (where blacklisted)) from c where deleted_at is null),
  'rows', (select coalesce(jsonb_agg(x), '[]') from (
      select id, phone, name, email, tags, blacklisted, n, spent, last_at, first_at, deleted_at, bal from f
      order by case when p_sort = 'spent' then spent end desc nulls last,
               case when p_sort = 'orders' then n end desc nulls last,
               case when p_sort = 'name' then lower(coalesce(name, phone)) end asc,
               case when p_sort = 'new' then created_at end desc,
               last_at desc nulls last, created_at desc
      limit p_limit offset p_offset) x)
);
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_dashboard(p_day date, p_days integer DEFAULT 1, p_branches text[] DEFAULT NULL::text[], p_brand text DEFAULT NULL::text, p_tz text DEFAULT 'Asia/Beirut'::text, p_cut integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
with rng as (
  select (((p_day - (p_days - 1))::timestamp + make_interval(mins => p_cut)) at time zone p_tz) as t0, (((p_day + 1)::timestamp + make_interval(mins => p_cut)) at time zone p_tz) as t1
), o as (
  select o.*, ((case when o.status = 'closed' then coalesce(o.closed_at, o.created_at) else o.created_at end) at time zone p_tz) as lt,
         coalesce(o.total, 0) - coalesce(o.tax, 0) as net,
         case when o.status = 'closed' then 1 else 0 end as sale
  from orders o, rng
  where (case when o.status = 'closed' then coalesce(o.closed_at, o.created_at) else o.created_at end) >= rng.t0 and (case when o.status = 'closed' then coalesce(o.closed_at, o.created_at) else o.created_at end) < rng.t1
    and (p_branches is null or o.branch_id = any(p_branches))
    and (p_brand is null or o.brand_id = p_brand)
), ok as (select * from o where status in ('closed','refund'))
select jsonb_build_object(
  'orders',    (select count(*) from ok where sale = 1),
  'net',       (select coalesce(sum(net),0) from ok),
  'discount',  (select coalesce(sum(discount),0) from ok where sale = 1),
  'payments',  (select coalesce(sum(total),0) from ok),
  'tax',       (select coalesce(sum(tax),0) from ok),
  'deliveryFees', (select coalesce(sum(delivery_fee),0) from ok where sale = 1),
  'refunds',   (select jsonb_build_object('n', count(*), 'v', coalesce(-sum(total),0), 'tax', coalesce(-sum(tax),0)) from ok where status = 'refund'),
  'declined',  (select jsonb_build_object('n', count(*), 'v', coalesce(sum(total),0)) from o where status = 'declined'),
  'voids',     (select jsonb_build_object('n', count(*), 'v', coalesce(sum(total),0)) from o where status = 'void'),
  'voidItems', (select coalesce(sum(coalesce((v->>'qty')::numeric,1) * coalesce((v->>'price')::numeric,0) - coalesce((v->>'disc')::numeric,0)),0)
                  from o, jsonb_array_elements(case when jsonb_typeof(o.voided_items) = 'array' then o.voided_items else '[]'::jsonb end) v where o.status <> 'void'),
  'open',      (select count(*) from o where status in ('pending','active')),
  'hours',     (select coalesce(jsonb_agg(x order by x.h), '[]') from (
                  select extract(hour from lt)::int h, sum(sale) n, sum(net) net, sum(total) pay, sum(discount*sale) disc, coalesce(-sum(total) filter (where status = 'refund'),0) ret from ok group by 1) x),
  'days',      (select coalesce(jsonb_agg(x order by x.d), '[]') from (
                  select (lt - make_interval(mins => p_cut))::date d, sum(sale) n, sum(net) net, sum(total) pay, sum(discount*sale) disc, coalesce(-sum(total) filter (where status = 'refund'),0) ret from ok group by 1) x),
  'branches',  (select coalesce(jsonb_agg(x), '[]') from (
                  select branch_id id, sum(sale) n, sum(net) net, sum(discount) disc, sum(total) pay from ok group by 1) x),
  'types',     (select coalesce(jsonb_agg(x), '[]') from (
                  select coalesce(type,'other') k, sum(sale) n, sum(net) net from ok group by 1) x),
  'channels',  (select coalesce(jsonb_agg(x), '[]') from (
                  select coalesce(channel,'other') k, sum(sale) n, sum(net) net from ok group by 1) x),
  'payMethods',(select coalesce(jsonb_agg(x), '[]') from (
                  select coalesce(payment->>'method', case when channel = 'pos' then 'cash' else 'on delivery' end) k, sum(sale) n, sum(total) v from ok group by 1) x),
  'products',  (select coalesce(jsonb_agg(x order by x.v desc), '[]') from (
                  select i->>'name' name, sum(coalesce((i->>'qty')::numeric,1) * case when ok.sale = 1 then 1 else -1 end) qty,
                         sum(coalesce((i->>'qty')::numeric,1) * coalesce((i->>'price')::numeric,0) * case when ok.sale = 1 then 1 else -1 end) v
                  from ok, jsonb_array_elements(case when jsonb_typeof(ok.items) = 'array' then ok.items else '[]'::jsonb end) i
                  where i->>'name' is not null group by 1 order by 3 desc limit 10) x),
  'callcenter',(select jsonb_build_object(
                  'byStatus', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from o where channel = 'callcenter' group by 1) s),
                  'byAgent',  (select coalesce(jsonb_agg(a), '[]') from (select coalesce(agent,'-') k, count(*) n, sum(net) net from ok where channel = 'callcenter' and sale = 1 group by 1 order by 2 desc) a),
                  'byBranch', (select coalesce(jsonb_agg(b), '[]') from (select branch_id id, count(*) n, sum(net) net from ok where channel = 'callcenter' and sale = 1 group by 1) b)))
);
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_declined_no_numbers()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.status = 'declined' then new.invoice_no := null; new.no := null; end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_default_company()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case when (select count(*) from public.companies) = 1 then (select id from public.companies limit 1) end;
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_device_id()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select d.id::text from public.devices d
  where d.key_hash is not null
    and d.key_hash = encode(extensions.digest(coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'x-skwyd-device', nullif(current_setting('request.headers', true), '')::json ->> 'x-slick-device', ''), 'sha256'), 'hex')
    and d.activated_at is not null and coalesce(d.deleted, false) = false
  limit 1;
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_device_ok()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ select public.skwyd_device_id() is not null; $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_doc_action(p_id text, p_action text, p_by text DEFAULT NULL::text, p_lines jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare d inventory_docs; ln jsonb; it inventory_items; cur numeric; q numeric; c numeric; new_id text; lines jsonb;
begin
  select * into d from inventory_docs where id = p_id for update;
  if d.id is null then raise exception 'Document not found'; end if;
  if coalesce(d.ref, '') = '' and d.kind <> 'sheet' then d.ref := skwyd_inv_next_ref(d.kind, d.reason); update inventory_docs set ref = d.ref where id = d.id; end if;
  if d.kind not in ('purchase','torder','transfer') then raise exception 'Not a purchase or transfer document'; end if;

  if p_action in ('submit','send') then
    if d.status <> 'draft' then raise exception 'Only drafts can be submitted'; end if;
    if jsonb_array_length(d.items) = 0 then raise exception 'Add at least one item'; end if;
    if coalesce(d.location_id,'') = '' then raise exception 'Choose the branch or warehouse'; end if;
    if d.kind = 'purchase' and coalesce(d.supplier_id,'') = '' then raise exception 'Choose a supplier'; end if;
    if d.kind in ('transfer','torder') and coalesce(d.dest_id,'') = '' then raise exception 'Choose where it goes'; end if;
    if d.kind in ('transfer','torder') and d.dest_id = d.location_id then raise exception 'Source and destination must be different'; end if;
    if d.kind = 'transfer' then
      for ln in select * from jsonb_array_elements(d.items) loop
        perform skwyd_move(d.location_id, ln->>'itemId', -coalesce((ln->>'qty')::numeric,0), p_by, d.ref, 'Transfer out to ' || d.dest_id);
      end loop;
    end if;
    update inventory_docs set status = 'pending', submitted_by = p_by, submitted_at = now() where id = p_id;
    return jsonb_build_object('ref', d.ref, 'status', 'pending');

  elsif p_action = 'receive' then
    if d.status <> 'pending' then raise exception 'Only pending documents can be received'; end if;
    if d.kind = 'torder' then raise exception 'Fulfil a transfer order by creating its transfer'; end if;
    lines := coalesce(p_lines, d.items);
    for ln in select * from jsonb_array_elements(lines) loop
      q := coalesce((ln->>'qty')::numeric, 0);
      if q <= 0 then continue; end if;
      if d.kind = 'purchase' then
        select * into it from inventory_items where id = ln->>'itemId';
        c := coalesce((ln->>'cost')::numeric, it.cost, 0);
        select qty into cur from stock_counts where branch_id = d.location_id and item_id = it.id order by counted_at desc limit 1;
        if coalesce(it.costing_method,'fixed') = 'transactions' or coalesce(it.cost,0) = 0 then
          update inventory_items set cost = round(((greatest(coalesce(cur,0),0) * coalesce(it.cost,0)) + q * c) / nullif(greatest(coalesce(cur,0),0) + q, 0), 5) where id = it.id;
        end if;
        perform skwyd_move(d.location_id, it.id, q, p_by, d.ref, 'Purchase received');
      else
        perform skwyd_move(d.dest_id, ln->>'itemId', q, p_by, d.ref, 'Transfer in from ' || d.location_id);
      end if;
    end loop;
    update inventory_docs set status = 'closed', items = lines, received_by = p_by, received_at = now() where id = p_id;
    return jsonb_build_object('ref', d.ref, 'status', 'closed');

  elsif p_action = 'fulfil' then
    if d.kind <> 'torder' or d.status <> 'pending' then raise exception 'Only pending transfer orders can be fulfilled'; end if;
    -- the warehouse (dest_id) sends to the branch that asked (location_id); the link shows as TO Reference, notes stay empty
    insert into inventory_docs(kind, location_id, dest_id, items, status, created_by, notes, linked_id, business_date)
    values ('transfer', d.dest_id, d.location_id, coalesce(p_lines, d.items), 'draft', p_by, null, d.id, current_date)
    returning id into new_id;
    update inventory_docs set status = 'closed', linked_id = new_id, received_by = p_by, received_at = now() where id = p_id;
    return jsonb_build_object('ref', d.ref, 'transfer', new_id);

  elsif p_action = 'reject' then
    if d.status <> 'pending' then raise exception 'Only pending documents can be rejected'; end if;
    if d.kind = 'transfer' then raise exception 'A sent transfer has to be received'; end if;
    update inventory_docs set status = 'rejected', received_by = p_by, received_at = now() where id = p_id;
    return jsonb_build_object('ref', d.ref, 'status', 'rejected');
  end if;
  raise exception 'Unknown action %', p_action;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_drv_action(p_order text, p_action text, p_photo text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare e staff_users; o orders; pm record; sh text;
begin
  e := skwyd_team_emp(); if e.id is null then return jsonb_build_object('error', 'Sign in again.'); end if;
  select * into o from orders where id = p_order and company_id = e.company_id and driver_id = e.id for update;
  if o.id is null then return jsonb_build_object('error', 'This order is no longer assigned to you.'); end if;
  if p_action = 'accept' then
    if o.driver_status <> 'assigned' then return jsonb_build_object('error', 'Already answered.'); end if;
    update orders set driver_status = 'accepted', driver_accepted_at = now(), updated_at = now() where id = o.id;
  elsif p_action = 'decline' then
    if o.driver_status not in ('assigned','accepted') then return jsonb_build_object('error', 'The order already left the branch.'); end if;
    update orders set driver_status = 'declined', driver_id = null, driver_name = e.name || ' (declined)', updated_at = now() where id = o.id;
  elsif p_action = 'picked' then
    if o.driver_status <> 'accepted' then return jsonb_build_object('error', 'Accept the order first.'); end if;
    if coalesce(p_photo, '') = '' then return jsonb_build_object('error', 'Take a picture of the order.'); end if;
    update orders set driver_status = 'picked', picked_at = now(), pickup_photo = p_photo, dispatched_at = coalesce(dispatched_at, now()), dispatched_by = coalesce(dispatched_by, e.name), updated_at = now() where id = o.id;
  elsif p_action = 'delivered' then
    if o.driver_status <> 'picked' then return jsonb_build_object('error', 'Mark the order picked up first.'); end if;
    select id, name, type into pm from payment_methods where company_id = e.company_id and type = 'cash' and coalesce(deleted,false) = false order by sort nulls last limit 1;
    select id into sh from shifts where branch_id = o.branch_id and closed_at is null order by opened_at desc limit 1;
    update orders set driver_status = 'delivered', delivered_at = now(), status = 'closed', closed_at = now(), done_at = now(), updated_at = now(),
      shift_id = coalesce(shift_id, sh),
      payment = case when o.status = 'closed' then payment else jsonb_build_object('method', coalesce(pm.name, 'Cash'), 'type', 'cash', 'methodId', pm.id, 'tendered', o.total, 'change', 0, 'by', 'driver', 'driver', e.name) end
      where id = o.id;
  else return jsonb_build_object('error', 'Unknown action.'); end if;
  return jsonb_build_object('ok', true);
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_drv_location(p_lat double precision, p_lng double precision)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  update orders o set driver_lat = p_lat, driver_lng = p_lng, driver_loc_at = now()
  from skwyd_team_emp() e where e.id is not null and o.company_id = e.company_id and o.driver_id = e.id and o.driver_status = 'picked' and o.status <> 'closed';
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_drv_orders()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'no', o.no, 'ref', o.ref, 'status', o.status, 'driverStatus', o.driver_status, 'assignedAt', o.driver_assigned_at,
      'acceptedAt', o.driver_accepted_at, 'pickedAt', o.picked_at, 'deliveredAt', o.delivered_at, 'customerName', o.customer_name, 'phone', o.phone, 'address', o.address,
      'lat', o.lat, 'lng', o.lng, 'items', case when o.driver_status in ('accepted','picked','delivered') then o.items else null end, 'total', o.total, 'deliveryFee', o.delivery_fee,
      'notes', o.notes, 'payment', o.payment, 'createdAt', o.created_at, 'channel', o.channel, 'track', o.track_token,
      'branch', (select jsonb_build_object('name', b.name, 'lat', b.lat, 'lng', b.lng, 'phone', b.phone) from branches b where b.id = o.branch_id))
    order by coalesce(o.driver_assigned_at, o.created_at) desc), '[]'::jsonb)
  from orders o, skwyd_team_emp() e
  where e.id is not null and o.company_id = e.company_id and o.driver_id = e.id and o.type = 'delivery'
    and (o.status in ('pending','active') or (o.delivered_at > now() - interval '24 hours'));
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_fill_company()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare me text := public.skwyd_company(); cid text; outside boolean := current_user in ('anon', 'authenticated');
begin
  if tg_op = 'UPDATE' then
    new.company_id := old.company_id;
    return new;
  end if;
  if me is not null and outside then
    cid := me;
  elsif outside then
    cid := null;
  else
    cid := coalesce(new.company_id, me);
  end if;
  cid := coalesce(cid, public.skwyd_company_of(to_jsonb(new)), case when not outside then public.skwyd_default_company() end);
  if cid is null then raise exception 'Slick: could not tell which company this % record belongs to', tg_table_name; end if;
  new.company_id := cid;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_gift_adjust(p_code text, p_amount numeric, p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me text := skwyd_company(); c text := skwyd_gift_norm(p_code);
begin
  if coalesce(staff_role(), '') not in ('owner','admin','manager') then raise exception 'Not allowed'; end if;
  if not exists(select 1 from gift_card_codes where company_id = me and code = c) then raise exception 'Gift card not found'; end if;
  insert into gift_card_ledger(company_id, code, kind, amount, by_name) values (me, c, 'adjust', p_amount, (select name from staff where user_id = auth.uid() limit 1));
  return skwyd_gift_info(c);
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_gift_info(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me text := skwyd_company(); g record; bal numeric;
begin
  if me is null then raise exception 'Not allowed'; end if;
  select * into g from gift_card_codes where company_id = me and code = skwyd_gift_norm(p_code);
  if not found then return jsonb_build_object('found', false); end if;
  select coalesce(sum(amount), 0) into bal from gift_card_ledger where company_id = me and code = g.code;
  return jsonb_build_object('found', true, 'code', g.code, 'name', g.name, 'giftCardId', g.gift_card_id, 'balance', bal, 'initial', g.initial, 'createdAt', g.created_at);
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_gift_issue(p_code text, p_gift_card_id text, p_name text, p_amount numeric, p_order text, p_branch text DEFAULT NULL::text, p_customer text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me text := skwyd_company(); c text := skwyd_gift_norm(p_code);
begin
  if me is null or staff_role() is null then raise exception 'Not allowed'; end if;
  if c = '' then raise exception 'Enter the gift card code'; end if;
  if coalesce(p_amount, 0) <= 0 then raise exception 'The gift card amount must be more than 0'; end if;
  if exists(select 1 from gift_card_codes where company_id = me and code = c) then
    if exists(select 1 from gift_card_ledger where company_id = me and code = c and order_id = p_order and kind = 'issue') then return skwyd_gift_info(c); end if;
    raise exception 'This gift card code is already used';
  end if;
  insert into gift_card_codes(company_id, code, gift_card_id, name, initial, customer_id, order_id, branch_id) values (me, c, p_gift_card_id, p_name, p_amount, p_customer, p_order, p_branch);
  insert into gift_card_ledger(company_id, code, kind, amount, order_id) values (me, c, 'issue', p_amount, p_order);
  return skwyd_gift_info(c);
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_gift_norm(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$ select upper(regexp_replace(coalesce(p,''), '[^A-Za-z0-9]', '', 'g')) $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_gift_redeem(p_code text, p_amount numeric, p_order text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me text := skwyd_company(); c text := skwyd_gift_norm(p_code); bal numeric;
begin
  if me is null or staff_role() is null then raise exception 'Not allowed'; end if;
  if not exists(select 1 from gift_card_codes where company_id = me and code = c) then raise exception 'Gift card not found'; end if;
  perform pg_advisory_xact_lock(hashtext('gift:' || me || ':' || c));
  if exists(select 1 from gift_card_ledger where company_id = me and code = c and order_id = p_order and kind = 'redeem') then return skwyd_gift_info(c); end if;
  select coalesce(sum(amount), 0) into bal from gift_card_ledger where company_id = me and code = c;
  if coalesce(p_amount, 0) <= 0 then raise exception 'Enter the amount'; end if;
  if p_amount > bal + 0.0001 then raise exception 'Not enough balance on this gift card (%)', round(bal, 2); end if;
  insert into gift_card_ledger(company_id, code, kind, amount, order_id) values (me, c, 'redeem', -p_amount, p_order);
  return skwyd_gift_info(c);
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_inv_doc_ref()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if coalesce(new.ref, '') = '' and (new.kind = 'sheet' or new.status <> 'draft') then
    new.ref := skwyd_inv_next_ref(new.kind, new.reason);
  end if;
  if tg_op = 'UPDATE' and old.status = 'closed' and (new.items is distinct from old.items or new.location_id is distinct from old.location_id or new.status <> 'closed') then
    raise exception 'This document is closed and can''t be changed';
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_inv_history(p_from timestamp with time zone, p_to timestamp with time zone, p_loc text DEFAULT NULL::text, p_item text DEFAULT NULL::text)
 RETURNS TABLE(id text, branch_id text, item_id text, qty numeric, delta numeric, counted_at timestamp with time zone, counted_by text, batch text, note text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select x.id, x.branch_id, x.item_id, x.qty, x.delta, x.counted_at, x.counted_by, x.batch, x.note from (
    select s.id::text id, s.branch_id::text branch_id, s.item_id::text item_id, s.qty,
           s.qty - coalesce(lag(s.qty) over (partition by s.branch_id, s.item_id order by s.counted_at, s.id), 0) delta,
           s.counted_at, s.counted_by::text counted_by, s.batch::text batch, s.note::text note
      from stock_counts s
     where s.company_id = skwyd_company()
       and (p_loc is null or s.branch_id::text = p_loc) and (p_item is null or s.item_id::text = p_item) and s.counted_at <= p_to
  ) x
  where x.counted_at >= p_from and staff_role() is not null
  order by x.counted_at desc
  limit 3000
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_inv_next_ref(p_kind text, p_reason text)
 RETURNS text
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case p_kind
    when 'quantity'   then 'QA-'  || lpad(nextval('inv_doc_qa')::text, 6, '0')
    when 'cost'       then 'CA-'  || lpad(nextval('inv_doc_ca')::text, 6, '0')
    when 'spot'       then case when p_reason = 'count' then 'IC-' || lpad(nextval('inv_doc_ic')::text, 6, '0') else 'SP-' || lpad(nextval('inv_doc_sp')::text, 6, '0') end
    when 'production' then 'PRD-' || lpad(nextval('inv_doc_pr')::text, 6, '0')
    when 'purchase'   then 'PO-'  || lpad(nextval('inv_doc_po')::text, 6, '0')
    when 'torder'     then 'TO-'  || lpad(nextval('inv_doc_to')::text, 6, '0')
    when 'transfer'   then 'TR-'  || lpad(nextval('inv_doc_tr')::text, 6, '0')
    else                   'CS-'  || lpad(nextval('inv_doc_cs')::text, 6, '0') end;
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_inventory(p_branches text[] DEFAULT NULL::text[])
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
with items as (select * from inventory_items where not coalesce(deleted,false)),
br as (select id from branches where coalesce(active,true) and (p_branches is null or id = any(p_branches))),
latest as (
  select distinct on (s.branch_id, s.item_id) s.branch_id, s.item_id, s.qty, s.counted_at
  from stock_counts s join br on br.id = s.branch_id
  order by s.branch_id, s.item_id, s.counted_at desc
), l as (
  select latest.*, i.name, i.category, i.storage_unit unit, coalesce(i.cost,0) cost, i.min_level, i.par_level,
         latest.qty * coalesce(i.cost,0) value
  from latest join items i on i.id = latest.item_id
)
select jsonb_build_object(
  'items',      (select count(*) from items),
  'withCost',   (select count(*) from items where coalesce(cost,0) > 0),
  'withMin',    (select count(*) from items where coalesce(min_level,0) > 0),
  'value',      (select coalesce(sum(value),0) from l),
  'counted',    (select count(distinct item_id) from l),
  'belowMin',   (select count(*) from l where min_level > 0 and qty < min_level),
  'outOfStock', (select count(*) from l where qty = 0),
  'branches',   (select coalesce(jsonb_agg(x), '[]') from (
                   select br.id, coalesce(sum(l.value),0) value, count(l.item_id) counted,
                          count(*) filter (where l.min_level > 0 and l.qty < l.min_level) below_min, max(l.counted_at) last_count
                   from br left join l on l.branch_id = br.id group by br.id) x),
  'categories', (select coalesce(jsonb_agg(x order by x.value desc), '[]') from (
                   select coalesce(category,'Uncategorized') k, sum(value) value, count(*) n from l group by 1) x),
  'low',        (select coalesce(jsonb_agg(x order by x.ratio), '[]') from (
                   select branch_id, item_id, name, unit, qty, min_level, par_level, counted_at,
                          case when min_level > 0 then qty / min_level else 1 end ratio
                   from l where min_level > 0 and qty < min_level order by ratio limit 50) x)
);
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_item_recipe(p public.products, li jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select coalesce(case when coalesce(li->>'variant','') <> '' and jsonb_typeof(p.variant_recipes->(li->>'variant')) = 'array' then p.variant_recipes->(li->>'variant') end, p.ingredients, '[]'::jsonb) $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_items_tax(p_items jsonb, p_discount numeric)
 RETURNS numeric
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare it jsonb; r numeric; line numeric; gross numeric := 0; t numeric := 0; co text; incl boolean;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' then return 0; end if;
  co := coalesce(skwyd_company(),
                 (select p.company_id from products p where p.id = (select x->>'productId' from jsonb_array_elements(p_items) x where x ? 'productId' limit 1)),
                 skwyd_default_company());
  incl := coalesce((select (data->>'taxInclusive')::boolean from settings where id = 'company' and company_id = co), true);
  for it in select * from jsonb_array_elements(p_items) loop
    line := greatest(0, coalesce((it->>'price')::numeric, 0) * coalesce((it->>'qty')::numeric, 1) - coalesce((it->>'disc')::numeric, 0));
    select coalesce(sum(x.rate), 0) / 100 into r
      from products p join tax_groups g on g.id = p.tax_group and not g.deleted
      join taxes x on x.id = any(g.tax_ids) and not x.deleted
      where p.id = it->>'productId';
    gross := gross + line;
    t := t + case when incl then line * coalesce(r, 0) / (1 + coalesce(r, 0)) else line * coalesce(r, 0) end;
  end loop;
  if gross > 0 and coalesce(p_discount, 0) > 0 then t := t * (1 - least(p_discount, gross) / gross); end if;
  return round(t, 2);
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_kb_sees(a public.kb_articles, e public.staff_users)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select a.company_id = e.company_id and not a.deleted and coalesce(a.status,'published') = 'published' and not coalesce(a.archived,false) and (
    e.id = any(a.employee_ids)
    or ((coalesce(cardinality(a.employee_ids),0) = 0 or coalesce(cardinality(a.role_ids),0) > 0 or coalesce(cardinality(a.branch_ids),0) > 0)
      and (coalesce(cardinality(a.role_ids),0) = 0 or e.role_id = any(a.role_ids) or exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(e.role_ids) = 'array' then e.role_ids else '[]'::jsonb end) r where r = any(a.role_ids)))
      and (coalesce(cardinality(a.branch_ids),0) = 0 or coalesce(cardinality(e.branch_ids),0) = 0 or e.branch_ids && a.branch_ids)));
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_keep_numbered_orders()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if coalesce(current_setting('skwyd.reset', true), '') = 'on' then return old; end if;
  if old.ref is not null or old.invoice_no is not null or old.return_no is not null then
    raise exception 'Order % has a number and can''t be deleted. Void it instead.', coalesce(old.ref, old.id::text);
  end if;
  return old;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_kitchen(p_day date, p_days integer DEFAULT 1, p_branches text[] DEFAULT NULL::text[], p_brand text DEFAULT NULL::text, p_tz text DEFAULT 'Asia/Beirut'::text, p_cut integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
with rng as (
  select (((p_day - (p_days - 1))::timestamp + make_interval(mins => p_cut)) at time zone p_tz) as t0, (((p_day + 1)::timestamp + make_interval(mins => p_cut)) at time zone p_tz) as t1
), o as (
  select o.*, extract(epoch from (o.accepted_at - o.created_at))/60 as acc_min,
         extract(epoch from (o.done_at - coalesce(o.accepted_at, o.created_at)))/60 as prep_min,
         extract(epoch from (o.done_at - o.created_at))/60 as total_min
  from orders o, rng
  where o.created_at >= rng.t0 and o.created_at < rng.t1 and o.status <> 'draft'
    and (p_branches is null or o.branch_id = any(p_branches))
    and (p_brand is null or o.brand_id = p_brand)
), inc as (select * from o where channel <> 'pos'),
q as (  -- live queue right now (last 24h), ignores the date filter
  select branch_id, status, created_at, accepted_at from orders
  where status in ('pending','active') and channel <> 'pos' and created_at > now() - interval '24 hours'
    and (p_branches is null or branch_id = any(p_branches)) and (p_brand is null or brand_id = p_brand)
)
select jsonb_build_object(
  'tickets',   (select count(*) from o where status <> 'declined'),
  'incoming',  (select count(*) from inc),
  'accepted',  (select count(*) from inc where accepted_at is not null),
  'declined',  (select count(*) from inc where status = 'declined'),
  'avgAccept', (select round(avg(acc_min)::numeric, 1) from inc where acc_min is not null),
  'avgPrep',   (select round(avg(prep_min)::numeric, 1) from inc where status = 'closed' and prep_min is not null),
  'avgTotal',  (select round(avg(total_min)::numeric, 1) from inc where status = 'closed' and total_min is not null),
  'slowAccept',(select count(*) from inc where acc_min > 5),
  'late',      (select count(*) from inc where status = 'closed' and total_min > 45),
  'hours',     (select coalesce(jsonb_agg(x order by x.h), '[]') from (
                  select extract(hour from created_at at time zone p_tz)::int h, count(*) n,
                         round(avg(prep_min) filter (where channel <> 'pos' and status = 'closed')::numeric, 1) prep
                  from o where status <> 'declined' group by 1) x),
  'branches',  (select coalesce(jsonb_agg(x), '[]') from (
                  select branch_id id, count(*) n, count(*) filter (where status = 'declined') declined,
                         round(avg(acc_min)::numeric, 1) acc, round(avg(prep_min) filter (where status = 'closed')::numeric, 1) prep,
                         count(*) filter (where status = 'closed' and total_min > 45) late
                  from inc group by 1) x),
  'queue',     (select coalesce(jsonb_agg(x), '[]') from (
                  select branch_id id, count(*) filter (where status = 'pending') pending, count(*) filter (where status = 'active') active,
                         round(max(extract(epoch from (now() - created_at))/60) filter (where status = 'pending')::numeric, 0) oldest_pending,
                         round(max(extract(epoch from (now() - coalesce(accepted_at, created_at)))/60) filter (where status = 'active')::numeric, 0) oldest_active
                  from q group by 1) x)
);
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_line_usage(li jsonb, p_type text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p products; mo modifier_options; g jsonb; op jsonb; base jsonb := '{}'::jsonb; adds jsonb := '[]'::jsonb;
        k text; amt numeric; n numeric; lq numeric := coalesce((li->>'qty')::numeric, 1); out jsonb := '{}'::jsonb;
begin
  select * into p from products where id = li->>'productId';
  if p.id is not null and coalesce(p.costing_method,'ingredients') = 'ingredients' then
    for g in select * from jsonb_array_elements(skwyd_item_recipe(p, li)) loop
      if g ? 'types' and not (g->'types') ? p_type then continue; end if;
      base := jsonb_set(base, array[g->>'itemId'], to_jsonb(coalesce((base->>(g->>'itemId'))::numeric,0) + coalesce((g->>'qty')::numeric,0)));
    end loop;
  end if;
  for op in select * from jsonb_array_elements(coalesce(li->'options','[]'::jsonb)) loop
    select * into mo from modifier_options where id = op->>'id';
    if mo.id is null or coalesce(mo.costing_method,'ingredients') <> 'ingredients' then continue; end if;
    n := greatest(coalesce((op->>'qty')::numeric, 1), 0);
    for g in select * from jsonb_array_elements(coalesce(mo.ingredients,'[]'::jsonb)) loop
      if g ? 'types' and not (g->'types') ? p_type then continue; end if;
      if coalesce(g->>'action','add') in ('remove','replace') then
        amt := coalesce((base->>(g->>'itemId'))::numeric, 0);
        base := base - (g->>'itemId');
        if g->>'action' = 'replace' and coalesce(g->>'withId','') <> '' then
          adds := adds || jsonb_build_object('itemId', g->>'withId',
                    'qty', case when coalesce((g->>'qty')::numeric,0) > 0 then (g->>'qty')::numeric else amt end);
        end if;
      else
        adds := adds || jsonb_build_object('itemId', g->>'itemId', 'qty', coalesce((g->>'qty')::numeric,0) * n);
      end if;
    end loop;
  end loop;
  for g in select * from jsonb_array_elements(adds) loop
    base := jsonb_set(base, array[g->>'itemId'], to_jsonb(coalesce((base->>(g->>'itemId'))::numeric,0) + (g->>'qty')::numeric));
  end loop;
  for k in select jsonb_object_keys(base) loop
    amt := greatest((base->>k)::numeric, 0) * lq;
    if amt > 0 then out := jsonb_set(out, array[k], to_jsonb(amt)); end if;
  end loop;
  return out;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_lock_user_id()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare who text := coalesce(current_setting('request.jwt.claims', true)::jsonb->>'role', '');
begin
  if who not in ('anon', 'authenticated') or new.user_id is null then return new; end if;
  if tg_op = 'UPDATE' and new.user_id is not distinct from old.user_id then return new; end if;
  if not exists (select 1 from auth.users u where u.id = new.user_id and lower(u.email) = lower(coalesce(new.email, ''))
                   and u.created_at > now() - interval '30 minutes')
     or exists (select 1 from web_customers w where w.id = new.user_id)
     or exists (select 1 from platform_admins a where a.user_id = new.user_id)
     or exists (select 1 from staff s where s.user_id = new.user_id) then
    raise exception 'This login can''t be linked to an employee here';
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_loyalty_adjust(p_customer text, p_points numeric, p_note text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare c record;
begin
  if coalesce(staff_role(), '') not in ('owner','admin','manager') then raise exception 'Not allowed'; end if;
  select * into c from customers where id = p_customer and company_id = skwyd_company(); if not found then raise exception 'Customer not found'; end if;
  insert into loyalty_ledger(company_id, customer_id, kind, points, note, by_name)
  values (c.company_id, c.id, 'adjust', p_points, nullif(trim(p_note), ''), (select name from staff where user_id = auth.uid() limit 1));
  return skwyd_loyalty_info(c.id);
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_loyalty_cfg(p_company text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((select data from settings where company_id = p_company and id = 'loyalty'), '{}'::jsonb);
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_loyalty_info(p_customer text DEFAULT NULL::text, p_phone text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare c record; cfg jsonb; me text := skwyd_company(); bal numeric; pend numeric;
begin
  if p_customer is not null then select * into c from customers where id = p_customer;
  elsif p_phone is not null then select * into c from customers where company_id = me and phone = skwyd_norm_phone(p_phone);
  else select * into c from customers where web_customer_id = auth.uid() order by updated_at desc nulls last limit 1; end if;
  if not found then return jsonb_build_object('found', false); end if;
  if not ((me is not null and c.company_id = me) or (auth.uid() is not null and c.web_customer_id = auth.uid())) then
    return jsonb_build_object('found', false);
  end if;
  cfg := skwyd_loyalty_cfg(c.company_id);
  perform skwyd_loyalty_issue(c.id);
  select coalesce(sum(points) filter (where available_at <= now()), 0), coalesce(sum(points) filter (where available_at > now()), 0)
    into bal, pend from loyalty_ledger where customer_id = c.id;
  return jsonb_build_object('found', true, 'customerId', c.id, 'on', coalesce((cfg->>'enabled')::boolean, false) and c.loyalty is not false,
    'method', coalesce(cfg->>'method', 'points'), 'points', bal, 'pending', pend, 'required', (cfg->>'required')::numeric,
    'rewards', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'type', r.type, 'value', r.value, 'max', r.max_discount, 'expires', r.expires_at) order by r.expires_at nulls last)
      from loyalty_rewards r where r.customer_id = c.id and r.used_order_id is null and (r.expires_at is null or r.expires_at > now())), '[]'::jsonb));
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_loyalty_issue(p_customer text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare c record; cfg jsonb; req numeric; bal numeric; rid bigint; n int := 0;
begin
  select * into c from customers where id = p_customer; if not found then return; end if;
  cfg := skwyd_loyalty_cfg(c.company_id);
  if coalesce((cfg->>'enabled')::boolean, false) is false or c.loyalty is false then return; end if;
  req := nullif((cfg->>'required')::numeric, 0); if req is null then return; end if;
  perform pg_advisory_xact_lock(hashtext('loy:' || p_customer));
  select coalesce(sum(points), 0) into bal from loyalty_ledger where customer_id = p_customer and available_at <= now();
  while bal >= req and n < 20 loop
    insert into loyalty_rewards(company_id, customer_id, points, type, value, max_discount, expires_at)
    values (c.company_id, p_customer, req, coalesce(cfg->>'rewardType', 'pct'), coalesce((cfg->>'rewardValue')::numeric, 0),
            nullif((cfg->>'maxDiscount')::numeric, 0),
            case when coalesce((cfg->>'validityDays')::int, 0) > 0 then now() + make_interval(days => (cfg->>'validityDays')::int) end)
    returning id into rid;
    insert into loyalty_ledger(company_id, customer_id, reward_id, kind, points) values (c.company_id, p_customer, rid, 'convert', -req);
    bal := bal - req; n := n + 1;
  end loop;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_loyalty_order()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare cfg jsonb; c record; per numeric; pts numeric; ch text; rid bigint; earned numeric; was_closed boolean; live boolean;
begin
  if new.customer_id is null then return new; end if;
  select * into c from customers where id = new.customer_id; if not found then return new; end if;
  cfg := skwyd_loyalty_cfg(new.company_id);
  live := new.status not in ('void','declined');

  rid := nullif(new.payment->'loyalty'->>'rewardId', '')::bigint;
  if rid is not null then
    if live then
      update loyalty_rewards set used_order_id = new.id, used_at = now()
        where id = rid and customer_id = new.customer_id and used_order_id is null;
    else
      update loyalty_rewards set used_order_id = null, used_at = null where id = rid and used_order_id = new.id;
    end if;
  end if;

  if coalesce((cfg->>'enabled')::boolean, false) is false or c.loyalty is false then return new; end if;
  ch := case new.channel when 'callcenter' then 'cc' when 'online' then 'web' else 'pos' end;
  was_closed := tg_op = 'UPDATE' and old.status = 'closed';

  if new.status = 'closed' and not was_closed and coalesce(new.total, 0) > 0 and new.refund_of is null
     and coalesce((cfg->'channels'->>ch)::boolean, true)
     and (jsonb_array_length(coalesce(cfg->'branchIds', '[]'::jsonb)) = 0 or cfg->'branchIds' ? coalesce(new.branch_id, ''))
     and new.total >= coalesce((cfg->>'minOrder')::numeric, 0) then
    if coalesce(cfg->>'method', 'points') = 'punches' then
      pts := case when exists(select 1 from loyalty_ledger where customer_id = new.customer_id and kind = 'earn' and (created_at at time zone 'Asia/Beirut')::date = (now() at time zone 'Asia/Beirut')::date) then 0 else 1 end;   -- at most 1 punch a day
    else
      per := coalesce(nullif((cfg->>'earnPer')::numeric, 0), 1);
      pts := floor(new.total / per);
    end if;
    if pts > 0 then
      insert into loyalty_ledger(company_id, customer_id, order_id, kind, points, available_at)
      values (new.company_id, new.customer_id, new.id, 'earn', pts, now() + make_interval(mins => coalesce((cfg->>'delayMin')::int, 0)))
      on conflict do nothing;
    end if;
  end if;

  if was_closed and new.status in ('void','declined') then
    select points into earned from loyalty_ledger where order_id = new.id and kind = 'earn';
    if earned is not null then
      insert into loyalty_ledger(company_id, customer_id, order_id, kind, points) values (new.company_id, new.customer_id, new.id, 'reverse', -earned) on conflict do nothing;
    end if;
  end if;

  if new.refund_of is not null and new.status = 'refund' and (tg_op = 'INSERT' or old.status is distinct from 'refund')
     and coalesce(cfg->>'method', 'points') = 'points' then
    select points into earned from loyalty_ledger where order_id = new.refund_of and kind = 'earn';
    if earned is not null then
      per := coalesce(nullif((cfg->>'earnPer')::numeric, 0), 1);
      pts := least(earned, ceil(abs(coalesce(new.total, 0)) / per));
      if pts > 0 then
        insert into loyalty_ledger(company_id, customer_id, order_id, kind, points) values (new.company_id, new.customer_id, new.id, 'reverse', -pts) on conflict do nothing;
      end if;
    end if;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_move(p_loc text, p_item text, p_delta numeric, p_by text, p_batch text, p_note text)
 RETURNS numeric
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare cur numeric;
begin
  if coalesce(p_delta,0) = 0 then return null; end if;
  select qty into cur from stock_counts where branch_id = p_loc and item_id = p_item order by counted_at desc limit 1;
  insert into stock_counts(branch_id, item_id, qty, counted_by, batch, note) values (p_loc, p_item, coalesce(cur,0) + p_delta, p_by, p_batch, p_note);
  return coalesce(cur,0) + p_delta;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_my_orders(p_brand text DEFAULT NULL::text)
 RETURNS SETOF json
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select json_build_object('id', o.id, 'no', o.no, 'created_at', o.created_at, 'status', o.status, 'type', o.type,
                           'branch_id', o.branch_id, 'brand_id', o.brand_id, 'items', o.items, 'total', o.total,
                           'dispatched_at', o.dispatched_at, 'driver_name', o.driver_name, 'driver_status', o.driver_status, 'track', o.track_token,
                           'picked_at', o.picked_at, 'delivered_at', o.delivered_at, 'rated', o.rated_at is not null)
  from orders o
  where o.customer_user_id = auth.uid() and (p_brand is null or o.brand_id::text = p_brand)
  order by o.created_at desc
  limit 50;
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_my_points(p_brand text DEFAULT NULL::text)
 RETURNS numeric
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(floor(sum(total)), 0) from orders
  where customer_user_id = auth.uid() and status = 'closed'
    and (p_brand is null or company_id = (select company_id from brands where id = p_brand)) $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_norm_phone(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select nullif(regexp_replace(coalesce(p,''), '[^0-9+]', '', 'g'), '')
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_order_check()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare cid text := new.company_id; who text := coalesce(current_setting('request.jwt.claims', true)::jsonb->>'role', '');
        ty text := new.type; b text := new.branch_id; dec int; it jsonb; p products; q numeric; unit numeric; base numeric; opts jsonb; nopt int; charged numeric;
        items jsonb := '[]'::jsonb; s numeric := 0; fee numeric := 0; d numeric; dmax numeric; inc numeric; exc numeric; ln numeric; addx numeric := 0; f numeric;
begin
  if new.branch_id is not null and (tg_op = 'INSERT' or new.branch_id is distinct from old.branch_id)
     and not exists (select 1 from branches where id = new.branch_id and company_id = cid) then
    raise exception 'This store belongs to another business';
  end if;
  if new.brand_id is not null and (tg_op = 'INSERT' or new.brand_id is distinct from old.brand_id)
     and not exists (select 1 from brands where id = new.brand_id and company_id = cid) then
    raise exception 'This brand belongs to another business';
  end if;
  if new.zone_id is not null and (tg_op = 'INSERT' or new.zone_id is distinct from old.zone_id)
     and not exists (select 1 from delivery_zones where id = new.zone_id and company_id = cid) then
    raise exception 'This delivery zone belongs to another business';
  end if;

  if tg_op <> 'INSERT' or new.channel <> 'online' or who not in ('anon', 'authenticated') or staff_role() is not null then return new; end if;
  if jsonb_typeof(new.items) <> 'array' or jsonb_array_length(new.items) = 0 then raise exception 'The order has no items'; end if;
  dec := coalesce((select case when (data->>'priceDecimals') ~ '^[0-4]$' then (data->>'priceDecimals')::int end from settings where id = 'company' and company_id = cid), 2);
  for it in select * from jsonb_array_elements(new.items) loop
    select * into p from products where id = it->>'productId' and company_id = cid and not coalesce(deleted, false);
    if p.id is null or p.pricing_method = 'open' then raise exception 'An item in this order isn''t available anymore'; end if;
    q := skwyd_price_val(it->'qty');
    if q is null or q < 1 or q <> trunc(q) or q > 999 then raise exception 'An item in this order has a wrong quantity'; end if;
    base := coalesce(skwyd_price_val(p.custom_prices->(b || ':online:' || ty)), skwyd_price_val(p.custom_prices->(b || ':online')),
                     skwyd_price_val(p.custom_prices->b), p.price, 0);
    select coalesce(jsonb_agg(x.o || jsonb_build_object('price', x.charged) order by x.ord), '[]'::jsonb), count(*), coalesce(sum(x.charged), 0)
      into opts, nopt, charged
      from (select e.o, e.ord,
              case when row_number() over (partition by l.ord order by coalesce(mo.sort, 999), mo.name, e.ord) <= coalesce(skwyd_price_val(l.l->'free'), 0) then 0
                   else coalesce(skwyd_price_val(l.l->'opts'->mo.id->'price'->(b || ':online:' || ty)), skwyd_price_val(l.l->'opts'->mo.id->'price'->(b || ':online')),
                                 skwyd_price_val(coalesce(mo.custom_prices->(b || ':online'), mo.custom_prices->b)), mo.price, 0) end charged
            from jsonb_array_elements(case when jsonb_typeof(it->'options') = 'array' then it->'options' else '[]'::jsonb end) with ordinality e(o, ord)
            join modifier_options mo on mo.id = e.o->>'id' and mo.company_id = cid and not coalesce(mo.deleted, false)
            join modifiers m on m.id = mo.modifier_id and not coalesce(m.deleted, false)
            join jsonb_array_elements(case when jsonb_typeof(p.modifiers) = 'array' then p.modifiers else '[]'::jsonb end) with ordinality l(l, ord)
              on l.l->>'modifierId' = mo.modifier_id and not coalesce(l.l->'excluded', '[]'::jsonb) ? mo.id) x;
    if nopt <> coalesce(jsonb_array_length(case when jsonb_typeof(it->'options') = 'array' then it->'options' end), 0) then
      raise exception 'An option in this order isn''t available anymore';
    end if;
    unit := round(base + charged, dec);
    it := (it - 'disc' - 'discPct' - 'discs') || jsonb_build_object('price', unit, 'qty', q)
          || case when nopt > 0 then jsonb_build_object('options', opts, 'optPrice', round(unit - base, dec)) else '{}'::jsonb end;
    items := items || it;
    s := s + unit * q;
    select coalesce(sum(t.rate) filter (where t.inclusive is not false), 0) / 100, coalesce(sum(t.rate) filter (where t.inclusive is false), 0) / 100 into inc, exc
      from tax_groups g join taxes t on t.id = any(g.tax_ids) and not coalesce(t.deleted, false)
      where g.id = p.tax_group and not coalesce(g.deleted, false)
        and (t.order_types is null or jsonb_typeof(t.order_types) <> 'array' or jsonb_array_length(t.order_types) = 0 or t.order_types ? ty);
    ln := unit * q; addx := addx + ln / (1 + inc) * exc;
  end loop;
  if ty = 'delivery' then
    select coalesce(z.fee, 0) into fee from delivery_zones z where z.id = new.zone_id and z.company_id = cid and not coalesce(z.deleted, false);
    if not found then raise exception 'Choose where to deliver the order'; end if;
  end if;
  dmax := skwyd_promo_max(cid, new.brand_id, b, ty, items);
  d := least(greatest(coalesce(new.discount, 0), 0), dmax);
  f := case when s > 0 then greatest(0, 1 - d / s) else 1 end;
  new.items := items; new.subtotal := round(s, dec); new.delivery_fee := fee; new.discount := d;
  new.total := round(greatest(0, s + fee + addx * f - d), dec);
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_order_customer()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare ph text := skwyd_norm_phone(new.phone); cid text;
begin
  if ph is null or length(ph) < 6 then return new; end if;
  insert into customers(company_id, phone, name, addresses)
  values (new.company_id, ph, nullif(trim(new.customer_name),''),
          case when coalesce(trim(new.address),'') <> '' then jsonb_build_array(jsonb_build_object('address', trim(new.address), 'lat', new.lat, 'lng', new.lng)) else '[]'::jsonb end)
  on conflict (company_id, phone) do update set
    name = coalesce(nullif(customers.name,''), excluded.name),
    addresses = case
      when coalesce(trim(new.address),'') = '' or customers.addresses @> jsonb_build_array(jsonb_build_object('address', trim(new.address))) then customers.addresses
      else (jsonb_build_array(jsonb_build_object('address', trim(new.address), 'lat', new.lat, 'lng', new.lng)) || customers.addresses) end,
    updated_at = now()
  returning id into cid;
  new.customer_id := cid;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_order_no()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.channel <> 'pos' then new.no := null; end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_order_numbers()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if tg_op = 'INSERT' then
    new.ref := skwyd_ref_prefix(new.channel) || '-' || lpad(nextval('order_ref_seq')::text, 6, '0');
  else
    new.ref := old.ref;                       -- a reference never changes
  end if;
  if new.status = 'refund' then
    if new.return_no is null then new.return_no := nextval('return_no_seq'); end if;
    if new.invoice_no is null and (tg_op = 'INSERT' or old.invoice_no is null) then new.invoice_no := nextval('invoice_no_seq'); end if;   -- a return is a completed sale too: it gets a check number
  elsif new.status in ('active','closed','returned') then
    -- the check number comes as soon as the order is active: accepted, sent to the kitchen or saved; it is kept afterwards (also when voided)
    if new.invoice_no is null then new.invoice_no := nextval('invoice_no_seq'); end if;
  elsif tg_op = 'INSERT' or old.invoice_no is null then
    new.invoice_no := null;                   -- pending, draft, declined: a reference only, no check yet
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_order_stock()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare li jsonb; it inventory_items; used jsonb; k text; q numeric; out_items jsonb := '[]'::jsonb; total numeric := 0; ot order_transactions; typ text;
begin
  if new.branch_id is null then return new; end if;
  typ := case when new.type in ('dinein','pickup','delivery') then new.type else 'pickup' end;
  if new.status = 'closed' and (tg_op = 'INSERT' or old.status is distinct from 'closed')
     and not exists (select 1 from order_transactions where order_id = new.id and kind = 'consumption') then
    used := skwyd_order_usage(new.items, typ);
    if used = '{}'::jsonb then return new; end if;
    for k in select jsonb_object_keys(used) loop
      select * into it from inventory_items where id = k;
      if it.id is null then continue; end if;
      q := (used->>k)::numeric / nullif(coalesce(it.factor,1),0);
      perform skwyd_move(new.branch_id, k, -q, 'Sales', 'OC-' || coalesce(new.no::text, new.id), 'Consumption from order');
      out_items := out_items || jsonb_build_object('itemId', k, 'qty', round(q, 5), 'cost', coalesce(it.cost,0));
      total := total + q * coalesce(it.cost,0);
    end loop;
    insert into order_transactions(ref, kind, order_id, order_no, branch_id, items, total_cost)
    values ('OC-' || coalesce(new.no::text, new.id), 'consumption', new.id, new.no::text, new.branch_id, out_items, round(total, 5))
    on conflict do nothing;
  elsif new.status = 'void' and tg_op = 'UPDATE' and old.status is distinct from 'void' then
    select * into ot from order_transactions where order_id = new.id and kind = 'consumption';
    if ot.id is null or exists (select 1 from order_transactions where order_id = new.id and kind = 'return') then return new; end if;
    for li in select * from jsonb_array_elements(ot.items) loop
      perform skwyd_move(ot.branch_id, li->>'itemId', (li->>'qty')::numeric, 'Sales', 'OR-' || coalesce(new.no::text, new.id), 'Return from voided order');
    end loop;
    insert into order_transactions(ref, kind, order_id, order_no, branch_id, items, total_cost)
    values ('OR-' || coalesce(new.no::text, new.id), 'return', new.id, new.no::text, ot.branch_id, ot.items, ot.total_cost)
    on conflict do nothing;
  end if;
  return new;
exception when others then
  raise warning 'skwyd_order_stock: %', sqlerrm;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_order_tax()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin new.tax := skwyd_items_tax(new.items, abs(coalesce(new.discount,0))) * case when new.status = 'refund' then -1 else 1 end; return new; end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_order_times()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if tg_op = 'INSERT' then
    if new.status = 'active' then new.accepted_at := coalesce(new.accepted_at, now()); end if;
    if new.status in ('closed','declined') and new.channel <> 'pos' then new.done_at := coalesce(new.done_at, now()); end if;
  elsif new.status is distinct from old.status then
    if new.status = 'active' and new.accepted_at is null then new.accepted_at := now(); end if;
    if new.status in ('closed','declined') and new.done_at is null then new.done_at := now(); end if;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_order_type_fast()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$ begin if new.type = 'fast' then new.type := 'dinein'; end if; return new; end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_order_usage(p_items jsonb, p_type text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare li jsonb; u jsonb; k text; used jsonb := '{}'::jsonb;
begin
  for li in select * from jsonb_array_elements(coalesce(p_items,'[]'::jsonb)) loop
    u := skwyd_line_usage(li, p_type);
    for k in select jsonb_object_keys(u) loop
      used := jsonb_set(used, array[k], to_jsonb(coalesce((used->>k)::numeric,0) + (u->>k)::numeric));
    end loop;
  end loop;
  return used;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_order_void()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.status = 'void' and old.status is distinct from 'void' then
    if coalesce(staff_role(), '') not in ('owner','admin')
       and not (coalesce(new.approved_by, '') <> ''
            and (public.slick_device_id() is not null
                 or exists (select 1 from public.devices d where d.auth_uid = auth.uid() and d.activated_at is not null and coalesce(d.deleted, false) = false))
            and exists (select 1 from public.staff_users u where u.company_id = new.company_id and lower(trim(u.name)) = lower(trim(new.approved_by))
                        and coalesce(u.active, true) and not coalesce(u.deleted, false))) then
      raise exception 'Only an owner or admin can void orders';
    end if;
    new.voided_at := now();
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_perm(e public.staff_users, p text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from roles r where r.company_id = e.company_id and coalesce(r.deleted,false) = false and p = any(r.permissions)
    and (r.id = e.role_id or r.id in (select jsonb_array_elements_text(case when jsonb_typeof(e.role_ids) = 'array' then e.role_ids else '[]'::jsonb end))));
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_price_val(v jsonb)
 RETURNS numeric
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case when v is null or jsonb_typeof(v) not in ('number', 'string') or (v #>> '{}') !~ '^\s*-?[0-9]+(\.[0-9]+)?\s*$' then null else (v #>> '{}')::numeric end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_promo_max(p_company text, p_brand text, p_branch text, p_type text, p_items jsonb)
 RETURNS numeric
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p jsonb; s numeric; best numeric := 0; a numeric; fixed boolean; v numeric; mx numeric; base numeric; bq int; gq int; pct numeric;
        u numeric[]; buy text[]; get text[]; buyonly text[]; sets int; ids text[]; per numeric[]; nmin int; tot numeric;
begin
  select coalesce(sum((i->>'price')::numeric * (i->>'qty')::numeric), 0) into s from jsonb_array_elements(p_items) i;
  if s <= 0 then return 0; end if;
  for p in select e from settings st, jsonb_array_elements(case when jsonb_typeof(st.data->'list') = 'array' then st.data->'list' else '[]'::jsonb end) e
           where st.id = 'promotions' and st.company_id = p_company
             and not coalesce((e->>'deleted')::boolean, false) and coalesce((e->>'active')::boolean, true) loop
    if coalesce(p->>'start', '') <> '' and (p->>'start') > to_char(now() + interval '1 day', 'YYYY-MM-DD') then continue; end if;
    if coalesce(p->>'end', '') <> '' and (p->>'end') < to_char(now() - interval '1 day', 'YYYY-MM-DD') then continue; end if;
    if jsonb_typeof(p->'orderTypes') = 'array' and jsonb_array_length(p->'orderTypes') > 0 and not (p->'orderTypes') ? p_type then continue; end if;
    if jsonb_typeof(p->'branchIds') = 'array' and jsonb_array_length(p->'branchIds') > 0 and not (p->'branchIds') ? coalesce(p_branch, '') then continue; end if;
    if coalesce(skwyd_price_val(p->'minOrder'), 0) > 0 and s < skwyd_price_val(p->'minOrder') then continue; end if;
    fixed := p->>'valueType' = 'fixed'; v := coalesce(skwyd_price_val(p->'value'), 0); mx := coalesce(skwyd_price_val(p->'maxDiscount'), 0);
    a := 0;
    if p->>'type' = 'disc' then
      a := case when fixed then least(v, s) else least(s * v / 100, case when mx > 0 then mx else s end) end;
    elsif p->>'type' = 'itemdisc' then
      select coalesce(sum((i->>'price')::numeric * (i->>'qty')::numeric), 0) into base from jsonb_array_elements(p_items) i
        where coalesce(p->'itemIds', '[]'::jsonb) ? (i->>'productId')
           or coalesce(p->'categoryIds', '[]'::jsonb) ? coalesce((select pr.category_id from products pr where pr.id = i->>'productId'), '');
      a := case when base = 0 then 0 when fixed then least(v, base) else base * v / 100 end;
    elsif p->>'type' in ('bxgy', 'freeitem', 'bundle') then
      if p->>'type' = 'bxgy' then
        bq := greatest(1, coalesce(skwyd_price_val(p->'buyQty'), 1)::int); gq := greatest(1, coalesce(skwyd_price_val(p->'getQty'), 1)::int);
        pct := coalesce(skwyd_price_val(p->'getPct'), 100) / 100;
        buy := array(select jsonb_array_elements_text(coalesce(p->'buyIds', '[]'::jsonb)));
        get := array(select jsonb_array_elements_text(coalesce(p->'getIds', '[]'::jsonb)));
        buyonly := array(select x from unnest(buy) x where not x = any(get));
        if coalesce(array_length(buyonly, 1), 0) = 0 then
          u := skwyd_promo_units(p_items, buy || get); sets := coalesce(array_length(u, 1), 0) / (bq + gq);
          a := coalesce((select sum(x) from unnest(u[1:sets * gq]) x), 0) * pct;
        else
          sets := coalesce(array_length(skwyd_promo_units(p_items, buyonly), 1), 0) / bq;
          a := coalesce((select sum(x) from unnest((skwyd_promo_units(p_items, get))[1:sets * gq]) x), 0) * pct;
        end if;
      elsif p->>'type' = 'freeitem' then
        u := skwyd_promo_units(p_items, array(select jsonb_array_elements_text(coalesce(p->'freeIds', '[]'::jsonb))));
        a := coalesce((select sum(x) from unnest(u[1:greatest(1, coalesce(skwyd_price_val(p->'freeQty'), 1)::int)]) x), 0);
      else
        ids := array(select jsonb_array_elements_text(coalesce(p->'bundleIds', '[]'::jsonb)));
        if coalesce(array_length(ids, 1), 0) >= 2 then
          select min(coalesce(array_length(skwyd_promo_units(p_items, array[x]), 1), 0)) into nmin from unnest(ids) x;
          if nmin > 0 then
            select sum((select coalesce(sum(y), 0) from unnest((skwyd_promo_units(p_items, array[x]))[1:nmin]) y)) into tot from unnest(ids) x;
            a := greatest(0, tot - nmin * coalesce(skwyd_price_val(p->'bundlePrice'), 0));
          end if;
        end if;
      end if;
    end if;
    a := round(least(a, s), 2);
    if a > best then best := a; end if;
  end loop;
  return best;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_promo_units(p_items jsonb, p_ids text[])
 RETURNS numeric[]
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select coalesce(array_agg(pr order by pr), '{}') from (
    select (i->>'price')::numeric pr from jsonb_array_elements(p_items) i, generate_series(1, greatest(1, round(coalesce((i->>'qty')::numeric, 1))::int))
    where i->>'productId' = any(p_ids)) x $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_public_promotions(p_brand text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(e), '[]'::jsonb)
  from settings s, jsonb_array_elements(case when jsonb_typeof(s.data->'list')='array' then s.data->'list' else '[]'::jsonb end) e
  where s.id = 'promotions'
    and s.company_id = (select company_id from brands where id = p_brand)
    and coalesce((e->>'deleted')::boolean, false) = false
    and coalesce((e->>'active')::boolean, true) = true
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_public_settings(p_brand text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object( 'taxInclusive', coalesce((data->>'taxInclusive')::boolean, true), 'decimals', coalesce((data->>'priceDecimals')::int, 2),
    'currency', coalesce(data->>'currency', 'USD'), 'currency2', data->>'currency2', 'rate2', (data->>'rate2')::numeric,
    'decimals2', coalesce((data->>'decimals2')::int, 0), 'country', coalesce(data->>'country', 'Lebanon'),
    'symbol', coalesce(data->>'currencySymbol', ''), 'symbol2', coalesce(data->>'currencySymbol2', ''))
  from settings
  where id = 'company'
    and company_id = coalesce((select company_id from brands where id = p_brand), skwyd_company(), skwyd_default_company())
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_rate(p_token uuid, p_driver integer, p_order integer, p_note text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare o orders;
begin
  select * into o from orders where track_token = p_token for update;
  if o.id is null then return jsonb_build_object('error', 'Order not found.'); end if;
  if o.delivered_at is null then return jsonb_build_object('error', 'You can rate once the order is delivered.'); end if;
  if o.rated_at is not null then return jsonb_build_object('error', 'Thanks, you already rated this order.'); end if;
  if p_driver not between 1 and 5 or p_order not between 1 and 5 then return jsonb_build_object('error', 'Choose 1 to 5 stars.'); end if;
  update orders set rating_driver = p_driver, rating_order = p_order, rating_note = left(nullif(trim(p_note), ''), 1000), rated_at = now() where id = o.id;
  return jsonb_build_object('ok', true);
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_ref_prefix(ch text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$ select 'REF'::text $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_rename_lookup()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.name is not distinct from old.name or old.name is null then return new; end if;
  if tg_table_name = 'order_sources' then
    update orders set source = new.name where source = old.name and company_id = new.company_id;
    update settings set data = jsonb_set(data::jsonb, '{ccDefaultSource}', to_jsonb(new.name))
      where id = 'app' and company_id = new.company_id and data::jsonb->>'ccDefaultSource' = old.name;
  elsif tg_table_name = 'payment_methods' then
    update orders set payment = jsonb_set(payment::jsonb, '{method}', to_jsonb(new.name))
      where company_id = new.company_id and payment is not null
        and (payment::jsonb->>'methodId' = new.id::text or (coalesce(payment::jsonb->>'methodId', '') = '' and payment::jsonb->>'method' = old.name));
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_ring()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform realtime.send(jsonb_build_object('t', TG_TABLE_NAME), 'chg', (select topic from public.skwyd_rt where id = 1), false);
  return null;
exception when others then return null;                         -- never block a save because of the bell
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_set_user_password(p_user uuid, p_password text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare my text := coalesce(public.staff_role_user(), '');
begin
  if my not in ('owner', 'admin') then return json_build_object('error', 'forbidden'); end if;
  if length(coalesce(p_password, '')) < 8 then return json_build_object('error', 'short'); end if;
  if not exists (select 1 from public.staff_users s where s.user_id = p_user and coalesce(s.deleted, false) = false
                 and s.company_id = public.skwyd_company())
     or exists (select 1 from public.platform_admins a where a.user_id = p_user)
     or exists (select 1 from public.web_customers w where w.id = p_user)
     or exists (select 1 from public.staff s where s.user_id = p_user and s.company_id is distinct from public.skwyd_company())
     or (my = 'admin' and exists (select 1 from public.staff s where s.user_id = p_user and s.role in ('owner', 'admin'))) then
    return json_build_object('error', 'nouser');
  end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = p_user;
  if not found then return json_build_object('error', 'nouser'); end if;
  return json_build_object('ok', true);
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_slug_free(p_slug text, p_brand text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select not exists (select 1 from brands where lower(slug) = lower(p_slug) and id is distinct from p_brand);
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_stock_all()
 RETURNS TABLE(location_id text, item_id text, qty numeric, counted_at timestamp with time zone)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select distinct on (branch_id, item_id) branch_id, item_id, qty, counted_at
  from stock_counts order by branch_id, item_id, counted_at desc;
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_stock_items(p_order text, p_items jsonb, p_mode text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare o orders; used jsonb; k text; it inventory_items; q numeric; out_items jsonb := '[]'::jsonb; total numeric := 0; typ text; n int := 0; tag text;
begin
  if staff_role() is null then raise exception 'not allowed'; end if;
  if p_mode not in ('waste','restock') then raise exception 'mode must be waste or restock'; end if;
  select * into o from orders where id = p_order and company_id = skwyd_company();
  if o.id is null or o.branch_id is null then return 0; end if;
  typ := case when o.type in ('dinein','pickup','delivery') then o.type else 'pickup' end;
  used := skwyd_order_usage(coalesce((select jsonb_agg(li) from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) li
                                     where exists (select 1 from products p where p.id = li->>'productId' and p.company_id = o.company_id)), '[]'::jsonb), typ);
  tag := case when p_mode = 'waste' then 'OW-' else 'OR-' end || coalesce(o.no::text, o.invoice_no::text, o.id);
  for k in select jsonb_object_keys(used) loop
    select * into it from inventory_items where id = k and company_id = o.company_id;
    if it.id is null then continue; end if;
    q := (used->>k)::numeric / nullif(coalesce(it.factor,1),0);
    perform skwyd_move(o.branch_id, k, case when p_mode = 'waste' then -q else q end, case when p_mode = 'waste' then 'Waste' else 'Sales' end, tag,
                       case when p_mode = 'waste' then 'Wasted from voided order' else 'Returned to stock from order' end);
    out_items := out_items || jsonb_build_object('itemId', k, 'qty', round(q, 5), 'cost', coalesce(it.cost,0));
    total := total + q * coalesce(it.cost,0); n := n + 1;
  end loop;
  if n > 0 then
    insert into order_transactions(company_id, ref, kind, order_id, order_no, branch_id, items, total_cost)
    values (o.company_id, tag, case when p_mode = 'waste' then 'waste' else 'return' end, o.id, o.no::text, o.branch_id, out_items, round(total, 5));
  end if;
  return n;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_stock_levels(p_branch text)
 RETURNS TABLE(item_id text, qty numeric, counted_at timestamp with time zone, counted_by text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select distinct on (item_id) item_id, qty, counted_at, counted_by
  from stock_counts where branch_id = p_branch order by item_id, counted_at desc;
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_store_live(p_branches text[] DEFAULT NULL::text[], p_brand text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
with b as (select id from branches where (p_branches is null or id = any(p_branches)) and (p_brand is null or brand_id = p_brand)),
a as (select branch_id, count(*) n, coalesce(sum(total), 0) v,
             count(distinct table_no) filter (where coalesce(table_no, '') <> '') t,
             count(*) filter (where channel = 'callcenter') cc
      from orders where status in ('pending', 'active') and branch_id in (select id from b) group by 1),
d as (select branch_id, count(*) n, count(*) filter (where last_seen is null or last_seen < now() - interval '10 minutes') off, max(last_seen) seen
      from devices where coalesce(deleted, false) = false and type in ('cashier', 'sub_cashier') and branch_id in (select id from b) group by 1),
s as (select branch_id, count(*) n from shifts where closed_at is null and branch_id in (select id from b) group by 1),
l as (select branch_id, max(created_at) at from orders where branch_id in (select id from b) group by 1)
select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'active', coalesce(a.n, 0), 'amount', coalesce(a.v, 0), 'tables', coalesce(a.t, 0), 'cc', coalesce(a.cc, 0),
  'cashiers', coalesce(d.n, 0), 'offline', coalesce(d.off, 0), 'tills', coalesce(s.n, 0), 'sync', d.seen, 'last', l.at)), '[]'::jsonb)
from b left join a on a.branch_id = b.id left join d on d.branch_id = b.id left join s on s.branch_id = b.id left join l on l.branch_id = b.id;
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_sync_staff()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare lvl text;
begin
  if new.user_id is null then return new; end if;
  if exists(select 1 from staff where user_id = new.user_id and role = 'owner') then return new; end if;
  select case when 'bo_manage' = any(r.permissions) then 'admin' when exists(select 1 from unnest(r.permissions) p where p like 'bo_%') then 'agent' else null end
    into lvl from roles r where r.id = new.role_id and not r.deleted;
  if not new.active or new.deleted or lvl is null then delete from staff where user_id = new.user_id;
  else update staff set role = lvl, name = new.name where user_id = new.user_id; end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_sync_web_customer()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare nm text; ad jsonb;
begin
  nm := nullif(trim(coalesce(new.first_name, '') || ' ' || coalesce(new.last_name, '')), '');
  ad := coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
          'address', trim(case when coalesce(a->>'label', '') <> '' then '[' || (a->>'label') || '] ' else '' end
                   || concat_ws(' · ', nullif(a->>'street', ''), 'Bldg: ' || nullif(a->>'building', ''), 'Floor: ' || nullif(a->>'floor', ''), 'Info: ' || nullif(a->>'extra', ''))),
          'lat', a->'lat', 'lng', a->'lng', 'webId', a->>'id', 'createdAt', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))))
        from jsonb_array_elements(case when jsonb_typeof(new.addresses) = 'array' then new.addresses else '[]'::jsonb end) a), '[]'::jsonb);
  update customers c set name = coalesce(nm, c.name), email = coalesce(new.email, c.email), birthday = coalesce(new.dob, c.birthday),
    addresses = coalesce((select jsonb_agg(x) from jsonb_array_elements(case when jsonb_typeof(c.addresses) = 'array' then c.addresses else '[]'::jsonb end) x where x->>'webId' is null), '[]'::jsonb) || ad,
    updated_at = now()
  where c.web_customer_id = new.id;
  return new;
exception when others then
  raise warning 'skwyd_sync_web_customer: %', sqlerrm;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_tax_inclusive()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((select (data->>'taxInclusive')::boolean from settings
                   where id = 'company' and company_id = coalesce(skwyd_company(), skwyd_default_company())), true)
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_team_chats()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'direct', g.kind = 'direct', 'channel', g.kind = 'channel', 'canPost', g.kind <> 'channel' or g.owner_id = e.id,
      'name', case when g.kind = 'direct' then coalesce((select u.name from staff_users u where u.id = any(g.member_ids) and u.id <> e.id limit 1), g.name) else g.name end,
      'members', (select count(*) from staff_users u where u.company_id = g.company_id and coalesce(u.deleted,false) = false and u.active is not false and skwyd_chat_member(g, u)),
      'last', (select jsonb_build_object('body', m.body, 'at', m.created_at, 'by', m.sender_name, 'mine', m.sender_id = e.id) from chat_messages m where m.group_id = g.id and not m.deleted order by m.created_at desc limit 1))
    order by coalesce((select max(created_at) from chat_messages m where m.group_id = g.id), g.created_at) desc), '[]'::jsonb)
  from chat_groups g, skwyd_team_emp() e
  where e.id is not null and g.company_id = e.company_id and not g.deleted and skwyd_chat_member(g, e)
    and (g.kind <> 'direct' or exists (select 1 from chat_messages m where m.group_id = g.id) or g.owner_id = e.id);
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_team_clock(p_lat double precision, p_lng double precision, p_acc double precision DEFAULT NULL::double precision)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare e staff_users; d jsonb; o jsonb; br record; best_id text; best_name text; best_m double precision; m double precision;
  sh staff_shifts; late int; n jsonb; ent jsonb; nowt timestamptz := now(); loc timestamp := now() at time zone 'Asia/Beirut'; lg jsonb;
begin
  e := skwyd_team_emp(); if e.id is null then return jsonb_build_object('error', 'Sign in again.'); end if;
  if p_lat is null or p_lng is null then return jsonb_build_object('error', 'Turn on location to clock in.'); end if;
  for br in select b.id, b.name, b.lat, b.lng from branches b where b.company_id = e.company_id and b.active is not false and b.lat is not null and b.lng is not null
      and (coalesce(cardinality(e.branch_ids),0) = 0 or b.id = any(e.branch_ids)) loop
    m := 6371000 * 2 * asin(sqrt(power(sin(radians(br.lat - p_lat)/2),2) + cos(radians(p_lat)) * cos(radians(br.lat)) * power(sin(radians(br.lng - p_lng)/2),2)));
    if best_m is null or m < best_m then best_m := m; best_id := br.id; best_name := br.name; end if;
  end loop;
  if best_id is null then return jsonb_build_object('error', 'Your branch has no location yet. Ask your manager to set it in Manage → Branches.'); end if;
  if best_m > 150 + least(coalesce(p_acc, 0), 100) then return jsonb_build_object('error', 'You are ' || round(best_m) || ' m from ' || best_name || '. Clock in at the branch.', 'distance', round(best_m)); end if;
  select data into d from settings where id = 'timeclock' and company_id = e.company_id for update;
  d := coalesce(d, '{}'::jsonb); o := d->'open'->e.id; lg := coalesce(d->'log', '[]'::jsonb);
  if o is not null then
    ent := jsonb_build_object('userId', e.id, 'name', e.name, 'branchId', o->>'branchId', 'deviceId', 'team-app', 'in', o->>'at', 'out', to_jsonb(nowt), 'source', 'app')
      || jsonb_strip_nulls(jsonb_build_object('shiftId', o->'shiftId', 'late', o->'late', 'unscheduled', o->'unscheduled'));
    if o ? 'shiftId' then select * into sh from staff_shifts where id = o->>'shiftId';
      if sh.id is not null then late := round(extract(epoch from ((sh.day + sh.end_time::time + case when sh.end_time::time <= sh.start_time::time then interval '1 day' else interval '0' end) - loc))/60);
        if late > 5 then ent := ent || jsonb_build_object('earlyOut', late); end if; late := null; end if; end if;
    lg := lg || jsonb_build_array(ent);
    if jsonb_array_length(lg) > 2000 then lg := (select jsonb_agg(v order by i) from (select v, i from jsonb_array_elements(lg) with ordinality t(v, i) order by i desc limit 2000) z); end if;
    d := jsonb_set(d, '{open}', coalesce(d->'open','{}'::jsonb) - e.id) || jsonb_build_object('log', lg);
  else
    n := jsonb_build_object('at', to_jsonb(nowt), 'branchId', best_id, 'deviceId', 'team-app', 'name', e.name, 'source', 'app');
    select * into sh from staff_shifts s where s.employee_id = e.id and s.published and coalesce(s.deleted,false) = false
      and s.day between (loc::date - 1) and (loc::date + 1)
      and loc between (s.day + s.start_time::time - interval '3 hours') and (s.day + s.end_time::time + case when s.end_time::time <= s.start_time::time then interval '1 day' else interval '0' end)
      order by (s.branch_id = best_id) desc, s.day, s.start_time limit 1;
    if sh.id is not null then n := n || jsonb_build_object('shiftId', sh.id);
      late := round(extract(epoch from (loc - (sh.day + sh.start_time::time)))/60);
      if late > 5 then n := n || jsonb_build_object('late', late); else late := null; end if;
    else n := n || jsonb_build_object('unscheduled', true); end if;
    d := jsonb_set(d, '{open}', coalesce(d->'open','{}'::jsonb) || jsonb_build_object(e.id, n));
  end if;
  insert into settings (id, company_id, data) values ('timeclock', e.company_id, d)
    on conflict (company_id, id) do update set data = excluded.data, updated_at = now();
  return jsonb_build_object('ok', true, 'clockedIn', o is null, 'branch', best_name, 'late', late);
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_team_colleagues()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'name', u.name, 'jobTitle', u.job_title) order by u.name), '[]'::jsonb)
  from staff_users u, skwyd_team_emp() e
  where e.id is not null and u.company_id = e.company_id and u.id <> e.id and coalesce(u.deleted,false) = false and u.active is not false
    and (coalesce(cardinality(e.branch_ids),0) = 0 or coalesce(cardinality(u.branch_ids),0) = 0 or u.branch_ids && e.branch_ids);
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_team_dm(p_with text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare e staff_users := skwyd_team_emp(); o staff_users; gid text;
begin
  if e.id is null then return jsonb_build_object('error','Sign in again.'); end if;
  if not skwyd_perm(e, 'app_chat') then return jsonb_build_object('error','Private chats are turned off for you.'); end if;
  select * into o from staff_users where id = p_with and company_id = e.company_id and coalesce(deleted,false) = false and active is not false;
  if o.id is null or o.id = e.id or not skwyd_perm(o, 'app_chat') then return jsonb_build_object('error','You can''t chat with this person.'); end if;
  select id into gid from chat_groups where company_id = e.company_id and kind = 'direct' and not deleted and member_ids @> array[e.id, o.id] and cardinality(member_ids) = 2 limit 1;
  if gid is null then insert into chat_groups(company_id, name, kind, member_ids, created_by, owner_id) values (e.company_id, e.name || ' & ' || o.name, 'direct', array[e.id, o.id], e.name, e.id) returning id into gid; end if;
  return jsonb_build_object('id', gid, 'name', o.name);
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_team_emp()
 RETURNS public.staff_users
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select * from staff_users where app_uid = auth.uid() and auth.uid() is not null and coalesce(deleted,false) = false and active is not false limit 1;
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_team_group(p_name text, p_members text[], p_kind text DEFAULT 'group'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare e staff_users := skwyd_team_emp(); n text := left(trim(coalesce(p_name,'')), 80); m text[]; gid text; k text := case when p_kind = 'channel' then 'channel' else 'group' end;
begin
  if e.id is null then return jsonb_build_object('error','Sign in again.'); end if;
  if k = 'channel' and not skwyd_perm(e, 'app_channels') then return jsonb_build_object('error','Creating channels is turned off for you.'); end if;
  if k = 'group' and not skwyd_perm(e, 'app_groups') then return jsonb_build_object('error','Creating groups is turned off for you.'); end if;
  if n = '' then return jsonb_build_object('error','Enter a name.'); end if;
  select coalesce(array_agg(u.id), '{}') into m from staff_users u where u.id = any(coalesce(p_members,'{}')) and u.company_id = e.company_id and coalesce(u.deleted,false) = false and u.id <> e.id;
  if cardinality(m) = 0 then return jsonb_build_object('error','Choose at least one coworker.'); end if;
  insert into chat_groups(company_id, name, kind, member_ids, created_by, owner_id) values (e.company_id, n, k, array_append(m, e.id), e.name, e.id) returning id into gid;
  return jsonb_build_object('id', gid, 'name', n, 'members', cardinality(m) + 1);
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_team_kb()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'category', coalesce(a.category,'Other'), 'body', a.body, 'files', a.files,
      'pinned', a.pinned, 'ack', a.ack, 'updatedAt', a.updated_at, 'readAt', (select r.read_at from kb_reads r where r.article_id = a.id and r.staff_id = e.id))
    order by a.pinned desc, a.updated_at desc), '[]'::jsonb)
  from kb_articles a, skwyd_team_emp() e where e.id is not null and skwyd_kb_sees(a, e);
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_team_kb_read(p_article text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare e staff_users := skwyd_team_emp(); a kb_articles;
begin
  if e.id is null then return jsonb_build_object('error','Sign in again.'); end if;
  select * into a from kb_articles where id = p_article;
  if a.id is null or not skwyd_kb_sees(a, e) then return jsonb_build_object('error','This article is no longer available.'); end if;
  insert into kb_reads(company_id, article_id, staff_id) values (e.company_id, a.id, e.id)
    on conflict (article_id, staff_id) do update set views = kb_reads.views + 1, last_viewed_at = now();
  return jsonb_build_object('ok', true, 'readAt', now());
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_team_me()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare e staff_users; tc jsonb; used numeric;
begin
  e := skwyd_team_emp(); if e.id is null then return null; end if;
  select data into tc from settings where id = 'timeclock' and company_id = e.company_id;
  select coalesce(sum(greatest(1, (to_day - from_day) + 1)), 0) into used from staff_requests
    where employee_id = e.id and kind = 'leave' and status = 'approved' and coalesce(deleted,false) = false and extract(year from from_day) = extract(year from now());
  return jsonb_build_object('id', e.id, 'name', e.name, 'jobTitle', e.job_title, 'employeeNo', e.employee_no, 'username', e.username,
    'leaveDays', e.leave_days, 'leaveUsed', used, 'canChat', skwyd_perm(e, 'app_chat'), 'canGroup', skwyd_perm(e, 'app_groups'), 'canChannel', skwyd_perm(e, 'app_channels'),
    'company', (select data->>'name' from settings where id = 'company' and company_id = e.company_id),
    'open', tc->'open'->e.id,
    'branches', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name, 'lat', b.lat, 'lng', b.lng) order by b.name) from branches b
       where b.company_id = e.company_id and b.active is not false and (coalesce(cardinality(e.branch_ids),0) = 0 or b.id = any(e.branch_ids))), '[]'::jsonb));
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_team_messages(p_group text, p_after timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(x order by x->>'at'), '[]'::jsonb) from (
    select jsonb_build_object('id', m.id, 'body', m.body, 'at', m.created_at, 'by', m.sender_name, 'mine', m.sender_id = e.id, 'office', m.from_office) x
    from chat_messages m, chat_groups g, skwyd_team_emp() e
    where e.id is not null and g.id = p_group and g.company_id = e.company_id and not g.deleted and skwyd_chat_member(g, e)
      and m.group_id = g.id and not m.deleted and (p_after is null or m.created_at > p_after)
    order by m.created_at desc limit 200) q;
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_team_people(p_for text DEFAULT 'dm'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare e staff_users := skwyd_team_emp();
begin
  if e.id is null then return '[]'::jsonb; end if;
  if p_for = 'group' and not (skwyd_perm(e, 'app_groups') or skwyd_perm(e, 'app_channels')) then return '[]'::jsonb; end if;
  if p_for <> 'group' and not skwyd_perm(e, 'app_chat') then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'name', u.name, 'jobTitle', u.job_title,
      'branch', (select string_agg(b.name, ', ' order by b.name) from branches b where b.id = any(u.branch_ids))) order by u.name)
    from staff_users u where u.company_id = e.company_id and u.id <> e.id and u.app_uid is not null and coalesce(u.deleted,false) = false and u.active is not false
      and (p_for = 'group' or skwyd_perm(u, 'app_chat'))), '[]'::jsonb);
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_team_punch(p_lat double precision, p_lng double precision, p_acc double precision, p_at timestamp with time zone, p_in boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare e staff_users; d jsonb; o jsonb; br record; best_id text; best_name text; best_m double precision; m double precision;
  sh staff_shifts; late int; n jsonb; ent jsonb; nowt timestamptz; loc timestamp; lg jsonb; offl boolean;
begin
  e := skwyd_team_emp(); if e.id is null then return jsonb_build_object('error', 'Sign in again.'); end if;
  if p_lat is null or p_lng is null then return jsonb_build_object('error', 'Turn on location to clock in.'); end if;
  nowt := coalesce(p_at, now());
  if nowt > now() + interval '2 minutes' then nowt := now(); end if;                       -- a phone clock that runs ahead
  if nowt < now() - interval '48 hours' then return jsonb_build_object('error', 'This punch is more than 2 days old. Ask your manager to add it.', 'drop', true); end if;
  offl := now() - nowt > interval '2 minutes';
  loc := nowt at time zone 'Asia/Beirut';
  for br in select b.id, b.name, b.lat, b.lng from branches b where b.company_id = e.company_id and b.active is not false and b.lat is not null and b.lng is not null
      and (coalesce(cardinality(e.branch_ids),0) = 0 or b.id = any(e.branch_ids)) loop
    m := 6371000 * 2 * asin(sqrt(power(sin(radians(br.lat - p_lat)/2),2) + cos(radians(p_lat)) * cos(radians(br.lat)) * power(sin(radians(br.lng - p_lng)/2),2)));
    if best_m is null or m < best_m then best_m := m; best_id := br.id; best_name := br.name; end if;
  end loop;
  if best_id is null then return jsonb_build_object('error', 'Your branch has no location yet. Ask your manager to set it in Manage → Branches.'); end if;
  if best_m > 150 + least(coalesce(p_acc, 0), 100) then return jsonb_build_object('error', 'You were ' || round(best_m) || ' m from ' || best_name || '. Clock in at the branch.', 'distance', round(best_m), 'drop', offl); end if;
  select data into d from settings where id = 'timeclock' and company_id = e.company_id for update;
  d := coalesce(d, '{}'::jsonb); o := d->'open'->e.id; lg := coalesce(d->'log', '[]'::jsonb);
  if p_in is not null and p_in = (o is not null) then   -- already in that state (sent twice): nothing to do
    return jsonb_build_object('ok', true, 'clockedIn', o is not null, 'branch', best_name, 'same', true); end if;
  if o is not null then
    if nowt < (o->>'at')::timestamptz then nowt := (o->>'at')::timestamptz + interval '1 minute'; end if;
    ent := jsonb_build_object('userId', e.id, 'name', e.name, 'branchId', o->>'branchId', 'deviceId', 'team-app', 'in', o->>'at', 'out', to_jsonb(nowt), 'source', 'app')
      || jsonb_strip_nulls(jsonb_build_object('shiftId', o->'shiftId', 'late', o->'late', 'unscheduled', o->'unscheduled', 'offline', case when offl or (o->>'offline')::boolean then true end));
    if o ? 'shiftId' then select * into sh from staff_shifts where id = o->>'shiftId';
      if sh.id is not null then late := round(extract(epoch from ((sh.day + sh.end_time::time + case when sh.end_time::time <= sh.start_time::time then interval '1 day' else interval '0' end) - loc))/60);
        if late > 5 then ent := ent || jsonb_build_object('earlyOut', late); end if; late := null; end if; end if;
    lg := lg || jsonb_build_array(ent);
    if jsonb_array_length(lg) > 2000 then lg := (select jsonb_agg(v order by i) from (select v, i from jsonb_array_elements(lg) with ordinality t(v, i) order by i desc limit 2000) z); end if;
    d := jsonb_set(d, '{open}', coalesce(d->'open','{}'::jsonb) - e.id) || jsonb_build_object('log', lg);
  else
    n := jsonb_build_object('at', to_jsonb(nowt), 'branchId', best_id, 'deviceId', 'team-app', 'name', e.name, 'source', 'app') || case when offl then jsonb_build_object('offline', true) else '{}'::jsonb end;
    select * into sh from staff_shifts s where s.employee_id = e.id and s.published and coalesce(s.deleted,false) = false
      and s.day between (loc::date - 1) and (loc::date + 1)
      and loc between (s.day + s.start_time::time - interval '3 hours') and (s.day + s.end_time::time + case when s.end_time::time <= s.start_time::time then interval '1 day' else interval '0' end)
      order by (s.branch_id = best_id) desc, s.day, s.start_time limit 1;
    if sh.id is not null then n := n || jsonb_build_object('shiftId', sh.id);
      late := round(extract(epoch from (loc - (sh.day + sh.start_time::time)))/60);
      if late > 5 then n := n || jsonb_build_object('late', late); else late := null; end if;
    else n := n || jsonb_build_object('unscheduled', true); end if;
    d := jsonb_set(d, '{open}', coalesce(d->'open','{}'::jsonb) || jsonb_build_object(e.id, n));
  end if;
  insert into settings (id, company_id, data) values ('timeclock', e.company_id, d)
    on conflict (company_id, id) do update set data = excluded.data, updated_at = now();
  return jsonb_build_object('ok', true, 'clockedIn', o is null, 'branch', best_name, 'late', late);
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_team_request(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare e staff_users; k text := p->>'kind'; sh staff_shifts;
begin
  e := skwyd_team_emp(); if e.id is null then return jsonb_build_object('error', 'Sign in again.'); end if;
  if k not in ('leave','swap','other') then return jsonb_build_object('error', 'Choose a request type.'); end if;
  if k = 'swap' then
    select * into sh from staff_shifts where id = p->>'shiftId' and employee_id = e.id and coalesce(deleted,false) = false;
    if sh.id is null then return jsonb_build_object('error', 'Choose one of your shifts.'); end if;
    if not exists (select 1 from staff_users where id = p->>'swapWith' and company_id = e.company_id and coalesce(deleted,false) = false) then return jsonb_build_object('error', 'Choose a colleague.'); end if;
    if exists (select 1 from staff_requests where shift_id = sh.id and status = 'pending' and coalesce(deleted,false) = false) then return jsonb_build_object('error', 'This shift already has a swap waiting for approval.'); end if;
  end if;
  if k = 'leave' and (nullif(p->>'from','') is null or nullif(p->>'to','') is null or (p->>'to')::date < (p->>'from')::date) then return jsonb_build_object('error', 'Choose the dates.'); end if;
  insert into staff_requests (id, company_id, employee_id, kind, leave_type, from_day, to_day, shift_id, swap_with, note, status, branch_id, deleted)
  values ('rq_' || replace(gen_random_uuid()::text,'-',''), e.company_id, e.id, k, nullif(p->>'leaveType',''),
    case when k = 'swap' then sh.day else nullif(p->>'from','')::date end, case when k = 'swap' then sh.day else nullif(p->>'to','')::date end,
    case when k = 'swap' then sh.id end, case when k = 'swap' then p->>'swapWith' end, left(nullif(trim(p->>'note'),''), 500), 'pending',
    coalesce(sh.branch_id, e.branch_ids[1]), false);
  return jsonb_build_object('ok', true);
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_team_requests()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'leaveType', r.leave_type, 'from', r.from_day, 'to', r.to_day, 'shiftId', r.shift_id,
      'swapWith', (select name from staff_users where id = r.swap_with), 'note', r.note, 'status', r.status, 'decisionNote', r.decision_note, 'decidedAt', r.decided_at, 'createdAt', r.created_at) order by r.created_at desc), '[]'::jsonb)
  from staff_requests r, skwyd_team_emp() e
  where e.id is not null and r.employee_id = e.id and coalesce(r.deleted,false) = false;
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_team_send(p_group text, p_body text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare e staff_users; g chat_groups; b text := left(trim(coalesce(p_body,'')), 2000);
begin
  e := skwyd_team_emp(); if e.id is null then return jsonb_build_object('error', 'Sign in again.'); end if;
  select * into g from chat_groups where id = p_group and company_id = e.company_id and not deleted;
  if g.id is null or not skwyd_chat_member(g, e) then return jsonb_build_object('error', 'You are not in this chat.'); end if;
  if g.kind = 'direct' and not skwyd_perm(e, 'app_chat') then return jsonb_build_object('error', 'Private chats are turned off for you.'); end if;
  if g.kind = 'channel' and g.owner_id is distinct from e.id then return jsonb_build_object('error', 'Only the channel''s admins can post here.'); end if;
  if b = '' then return jsonb_build_object('error', 'Write a message.'); end if;
  insert into chat_messages (company_id, group_id, sender_id, sender_name, body) values (e.company_id, g.id, e.id, e.name, b);
  return jsonb_build_object('ok', true);
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_team_shifts(p_from date, p_to date)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'day', s.day, 'start', s.start_time, 'end', s.end_time, 'breakMin', s.break_min, 'jobTitle', s.job_title, 'note', s.note,
      'branch', (select name from branches where id = s.branch_id), 'branchId', s.branch_id) order by s.day, s.start_time), '[]'::jsonb)
  from staff_shifts s, skwyd_team_emp() e
  where e.id is not null and s.employee_id = e.id and s.published and coalesce(s.deleted,false) = false and s.day between p_from and p_to;
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_team_task_done(p_task text, p_done boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare e staff_users := skwyd_team_emp(); t tasks;
begin
  if e.id is null then return jsonb_build_object('error','Sign in again.'); end if;
  select * into t from tasks where id = p_task and company_id = e.company_id and not deleted;
  if t.id is null or not (e.id = any(t.assignee_ids) or (coalesce(cardinality(t.assignee_ids),0) = 0 and (t.branch_id is null or coalesce(cardinality(e.branch_ids),0) = 0 or t.branch_id = any(e.branch_ids)))) then
    return jsonb_build_object('error','This task is no longer available.'); end if;
  update tasks set status = case when p_done then 'done' else 'open' end, done_at = case when p_done then now() else null end, done_by = case when p_done then e.name else null end where id = t.id;
  return jsonb_build_object('ok', true);
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_team_tasks()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'notes', t.notes, 'dueDay', t.due_day, 'status', t.status, 'doneAt', t.done_at, 'doneBy', t.done_by, 'createdAt', t.created_at)
    order by (t.status = 'done'), t.due_day nulls last, t.created_at desc), '[]'::jsonb)
  from tasks t, skwyd_team_emp() e
  where e.id is not null and t.company_id = e.company_id and not t.deleted
    and (e.id = any(t.assignee_ids) or (coalesce(cardinality(t.assignee_ids),0) = 0 and (t.branch_id is null or coalesce(cardinality(e.branch_ids),0) = 0 or t.branch_id = any(e.branch_ids))))
    and (t.status <> 'done' or t.done_at > now() - interval '7 days');
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_team_timesheet(p_from date, p_to date)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(x order by x->>'in' desc), '[]'::jsonb) from (
    select l || jsonb_build_object('branch', (select name from branches where id = l->>'branchId')) x
    from settings s, skwyd_team_emp() e, jsonb_array_elements(coalesce(s.data->'log','[]'::jsonb)) l
    where e.id is not null and s.id = 'timeclock' and s.company_id = e.company_id and l->>'userId' = e.id
      and (l->>'in')::timestamptz >= p_from and (l->>'in')::timestamptz < p_to + 1) q;
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_track(p_token uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object('no', o.no, 'status', o.status, 'driverStatus', o.driver_status, 'type', o.type, 'createdAt', o.created_at, 'pickedAt', o.picked_at, 'deliveredAt', o.delivered_at,
    'driver', case when o.driver_status in ('accepted','picked','delivered') then split_part(o.driver_name, ' ', 1) end,
    'driverLat', case when o.driver_status = 'picked' then o.driver_lat end, 'driverLng', case when o.driver_status = 'picked' then o.driver_lng end, 'driverAt', o.driver_loc_at,
    'lat', o.lat, 'lng', o.lng, 'total', o.total, 'items', o.items,
    'brand', (select name from brands where id = o.brand_id), 'branch', (select name from branches where id = o.branch_id),
    'rated', o.rated_at is not null, 'canRate', o.delivered_at is not null and o.rated_at is null and o.delivered_at < now() - interval '20 minutes', 'rateAt', o.delivered_at + interval '20 minutes')
  from orders o where o.track_token = p_token;
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_undelete_customer()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.customer_id is not null then update customers set deleted_at = null where id = new.customer_id and deleted_at is not null; end if;
  return new;
exception when others then return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_web_channel(p_brand text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((
    select jsonb_build_object('on', true, 'types', c->'types')
    from settings s, jsonb_array_elements(coalesce(s.data->'list', '[]'::jsonb)) c
    where s.id = 'sales_channels' and c->>'kind' = 'online' and coalesce(c->>'brandId', '') = coalesce(p_brand, '')
      and coalesce((c->>'deleted')::boolean, false) = false
    limit 1), jsonb_build_object('on', false));
$function$
;

CREATE OR REPLACE FUNCTION public.skwyd_web_route()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare d jsonb; bd jsonb; can_review boolean; cid text; route text; auto boolean;
begin
  if new.channel = 'online' and new.status in ('pending','review') then
    cid := coalesce(new.company_id, (select b.company_id from brands b where b.id = new.brand_id));
    select s.data into d from settings s where s.id = 'company' and s.company_id = cid limit 1;
    if new.brand_id is not null then
      select s.data into bd from settings s where s.id = 'brand_' || new.brand_id and s.company_id = cid limit 1;
    end if;
    route := coalesce(nullif(bd->>'webOrderRoute',''), d->>'webOrderRoute', 'branch');
    auto := coalesce((bd->>'webCcAutoAccept')::boolean, (d->>'webCcAutoAccept')::boolean, false);
    select coalesce(bool_or(pg_get_constraintdef(c.oid) like '%review%'), false) into can_review
      from pg_constraint c where c.conrelid = 'public.orders'::regclass and c.conname = 'orders_status_check';
    if route = 'callcenter' then
      if auto or not can_review then
        new.status := 'pending'; new.agent := coalesce(new.agent, 'Call Center (auto)');
      else
        new.status := 'review';
      end if;
    else
      new.status := 'pending';
    end if;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.skwyd_wipe_branch_orders(p_branch text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare n integer;
begin
  if not exists (select 1 from staff where user_id = auth.uid() and role in ('owner','admin')) then
    raise exception 'Only the owner or an admin can delete a branch''s orders.';
  end if;
  if not exists (select 1 from branches where id = p_branch and company_id = skwyd_company()) then
    raise exception 'Branch not found.';
  end if;
  perform set_config('skwyd.reset', 'on', true);
  delete from orders where branch_id::text = p_branch;
  get diagnostics n = row_count;
  if to_regclass('public.shifts') is not null then delete from shifts where branch_id::text = p_branch; end if;
  if to_regclass('public.day_closes') is not null then delete from day_closes where branch_id::text = p_branch; end if;
  delete from branch_counters where branch_id = p_branch;
  return n;
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_activate_device(p_code text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare d record;
begin
  if auth.uid() is null then return json_build_object('error', 'auth'); end if;
  select * into d from public.devices where code = p_code and coalesce(deleted, false) = false limit 1;
  if not found then return json_build_object('error', 'invalid'); end if;
  if d.activated_at is not null and d.auth_uid is distinct from auth.uid() then return json_build_object('error', 'used'); end if;
  update public.devices set activated_at = now(), last_seen = now(), auth_uid = auth.uid() where id = d.id;
  return json_build_object('id', d.id);
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_activate_device_key(p_code text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare d record; k text; hs jsonb := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
        who text := coalesce(hs->>'cf-connecting-ip', split_part(hs->>'x-forwarded-for', ',', 1), auth.uid()::text, '?');
begin
  if (select count(*) from public.skwyd_act_fails where at > now() - interval '10 minutes' and who = slick_activate_device_key.who) >= 20
     or (select count(*) from public.skwyd_act_fails where at > now() - interval '10 minutes') >= 500 then
    return json_build_object('error', 'wait');
  end if;
  if coalesce(p_code, '') !~ '^[0-9]{6}$' then d := null; else
    select * into d from public.devices where code = p_code and coalesce(deleted, false) = false and activated_at is null order by created_at desc limit 1;
  end if;
  if d.id is null then
    if exists (select 1 from public.devices where code = p_code and coalesce(deleted, false) = false) then return json_build_object('error', 'used'); end if;
    insert into public.skwyd_act_fails (who) values (who);
    delete from public.skwyd_act_fails where at < now() - interval '1 day';
    return json_build_object('error', 'invalid');
  end if;
  k := encode(extensions.gen_random_bytes(32), 'hex');
  begin
    update public.devices set activated_at = now(), last_seen = now(), key_hash = encode(extensions.digest(k, 'sha256'), 'hex') where id = d.id;
  exception when others then
    return json_build_object('error', 'plan', 'message', sqlerrm);
  end;
  return json_build_object('id', d.id, 'key', k, 'topic', (select topic from public.slick_rt where id = 1));
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_claim_login()
 RETURNS text
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ select public.skwyd_claim_login(); $function$
;

CREATE OR REPLACE FUNCTION public.slick_close_inv_doc(p_id text, p_by text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare d inventory_docs; ln jsonb; ing jsonb; it inventory_items; sub inventory_items; cur numeric; n int := 0;
        use_qty numeric; batch_cost numeric; unit_cost numeric; used jsonb := '{}'::jsonb; k text; v_consumed jsonb := '[]'::jsonb;
begin
  select * into d from inventory_docs where id = p_id for update;
  if d.id is null then raise exception 'Document not found'; end if;
  if coalesce(d.ref, '') = '' and d.kind <> 'sheet' then d.ref := slick_inv_next_ref(d.kind, d.reason); update inventory_docs set ref = d.ref where id = d.id; end if;
  if d.status = 'closed' then raise exception 'Already closed'; end if;
  if d.kind = 'sheet' then raise exception 'Count sheets are not closed'; end if;
  if jsonb_array_length(d.items) = 0 then raise exception 'Add at least one item'; end if;
  if d.kind in ('quantity','spot','production') and coalesce(d.location_id,'') = '' then raise exception 'Choose a branch or warehouse'; end if;

  for ln in select * from jsonb_array_elements(d.items) loop
    if d.kind = 'quantity' then
      select qty into cur from stock_counts where branch_id = d.location_id and item_id = ln->>'itemId' order by counted_at desc limit 1;
      insert into stock_counts(branch_id, item_id, qty, counted_by, batch, note)
      values (d.location_id, ln->>'itemId',
              greatest(0, coalesce(cur,0) + case when d.direction = 'add' then 1 else -1 end * coalesce((ln->>'qty')::numeric,0)),
              p_by, d.ref, 'Quantity adjustment' || coalesce(': ' || d.reason, ''));
    elsif d.kind = 'cost' then
      update inventory_items set cost = (ln->>'cost')::numeric where id = ln->>'itemId';
    elsif d.kind = 'production' then
      select * into it from inventory_items where id = ln->>'itemId';
      if it.id is null then raise exception 'Item not found'; end if;
      if jsonb_array_length(coalesce(it.ingredients,'[]')) = 0 then raise exception '% has no ingredients. Add them on the item first.', it.name; end if;
      batch_cost := 0;
      for ing in select * from jsonb_array_elements(it.ingredients) loop
        select * into sub from inventory_items where id = ing->>'itemId';
        if sub.id is null then continue; end if;
        -- recipe quantity is in the ingredient unit, stock is kept in the storage unit
        use_qty := coalesce((ing->>'qty')::numeric,0) * coalesce((ln->>'qty')::numeric,0) / nullif(coalesce(sub.factor,1),0);
        used := jsonb_set(used, array[sub.id], to_jsonb(coalesce((used->>sub.id)::numeric,0) + use_qty));
        batch_cost := batch_cost + use_qty * coalesce(sub.cost,0);
      end loop;
      -- add what was produced
      select qty into cur from stock_counts where branch_id = d.location_id and item_id = it.id order by counted_at desc limit 1;
      insert into stock_counts(branch_id, item_id, qty, counted_by, batch, note)
      values (d.location_id, it.id, coalesce(cur,0) + coalesce((ln->>'qty')::numeric,0), p_by, d.ref, 'Production');
      unit_cost := batch_cost / nullif((ln->>'qty')::numeric, 0);
      if unit_cost is not null and coalesce(it.costing_method,'fixed') = 'transactions' then
        update inventory_items set cost = round(unit_cost, 5) where id = it.id;
      end if;
    end if;
    n := n + 1;
  end loop;

  -- production: take the ingredients out of stock (one movement per ingredient)
  if d.kind = 'production' then
    for k in select jsonb_object_keys(used) loop
      select * into sub from inventory_items where id = k;
      select qty into cur from stock_counts where branch_id = d.location_id and item_id = k order by counted_at desc limit 1;
      insert into stock_counts(branch_id, item_id, qty, counted_by, batch, note)
      values (d.location_id, k, greatest(0, coalesce(cur,0) - (used->>k)::numeric), p_by, d.ref, 'Consumption from production');
      v_consumed := v_consumed || jsonb_build_object('itemId', k, 'qty', round((used->>k)::numeric, 5), 'cost', coalesce(sub.cost,0));
    end loop;
  end if;

  update inventory_docs set status = 'closed', submitted_by = p_by, submitted_at = now(), consumed = v_consumed where id = p_id;
  return jsonb_build_object('ref', d.ref, 'items', n, 'consumed', jsonb_array_length(v_consumed));
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_company()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(
    public.slick_view_company(),
    (select s.company_id from public.staff s where s.user_id = auth.uid()),
    (select d.company_id from public.devices d
      where d.auth_uid = auth.uid() and d.activated_at is not null and coalesce(d.deleted, false) = false limit 1),
    (select d.company_id from public.devices d where d.id = public.slick_device_id())
  );
$function$
;

CREATE OR REPLACE FUNCTION public.slick_company_locks()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare k text;
begin
  if new.id <> 'company' or current_user not in ('authenticated', 'anon') then return new; end if;
  foreach k in array array['name','accountNo','email','ownerPhone','bizCategory','bizSubcategory'] loop
    if coalesce(old.data->>k, '') <> '' then new.data := jsonb_set(new.data, array[k], old.data->k); end if;
  end loop;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_company_of(j jsonb)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(
    (select company_id from public.branches  where id = j->>'branch_id'),
    (select company_id from public.brands    where id = j->>'brand_id'),
    (select company_id from public.modifiers where id = j->>'modifier_id'),
    (select company_id from public.customers where id = j->>'customer_id'),
    (select company_id from public.orders    where id = j->>'order_id'));
$function$
;

CREATE OR REPLACE FUNCTION public.slick_coupon_counts()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_object_agg(coupon_id, n), '{}'::jsonb) from (select coupon_id, count(*) n from coupon_uses where company_id = slick_company() group by coupon_id) t;
$function$
;

CREATE OR REPLACE FUNCTION public.slick_coupon_find(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me text := slick_company(); cp jsonb; used int;
begin
  if me is null then raise exception 'Not allowed'; end if;
  select x into cp from settings s, jsonb_array_elements(coalesce(s.data->'list','[]'::jsonb)) x
    where s.company_id = me and s.id = 'coupons' and upper(x->>'code') = upper(trim(p_code)) and coalesce((x->>'deleted')::boolean, false) = false limit 1;
  if cp is null then return jsonb_build_object('ok', false, 'msg', 'Coupon not found'); end if;
  if coalesce((cp->>'active')::boolean, true) = false then return jsonb_build_object('ok', false, 'msg', 'This coupon is not active'); end if;
  if nullif(cp->>'start','') is not null and (cp->>'start')::date > (now() at time zone 'Asia/Beirut')::date then return jsonb_build_object('ok', false, 'msg', 'This coupon is not usable yet'); end if;
  if nullif(cp->>'end','') is not null and (cp->>'end')::date < (now() at time zone 'Asia/Beirut')::date then return jsonb_build_object('ok', false, 'msg', 'This coupon has expired'); end if;
  select count(*) into used from coupon_uses where company_id = me and coupon_id = cp->>'id';
  if nullif(cp->>'maxUses','') is not null and used >= (cp->>'maxUses')::int then return jsonb_build_object('ok', false, 'msg', 'This coupon has reached its maximum uses'); end if;
  return jsonb_build_object('ok', true, 'coupon', cp, 'used', used);
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_coupon_use(p_coupon text, p_order text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me text := slick_company(); cp jsonb; used int;
begin
  if me is null or staff_role() is null then raise exception 'Not allowed'; end if;
  perform pg_advisory_xact_lock(hashtext('cpn:' || me || ':' || p_coupon));
  if exists(select 1 from coupon_uses where company_id = me and coupon_id = p_coupon and order_id = p_order) then return jsonb_build_object('ok', true); end if;
  select x into cp from settings s, jsonb_array_elements(coalesce(s.data->'list','[]'::jsonb)) x where s.company_id = me and s.id = 'coupons' and x->>'id' = p_coupon limit 1;
  if cp is null then return jsonb_build_object('ok', false, 'msg', 'Coupon not found'); end if;
  select count(*) into used from coupon_uses where company_id = me and coupon_id = p_coupon;
  if nullif(cp->>'maxUses','') is not null and used >= (cp->>'maxUses')::int then return jsonb_build_object('ok', false, 'msg', 'This coupon has reached its maximum uses'); end if;
  insert into coupon_uses(company_id, coupon_id, order_id) values (me, p_coupon, p_order);
  return jsonb_build_object('ok', true);
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_customers(p_q text DEFAULT ''::text, p_filter text DEFAULT 'all'::text, p_sort text DEFAULT 'last'::text, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
with st as (
  select customer_id, count(*) n, sum(total) spent, max(created_at) last_at, min(created_at) first_at
  from orders where customer_id is not null and status in ('pending','active','closed') group by customer_id
), c as (
  select c.*, coalesce(st.n,0) n, coalesce(st.spent,0) spent, st.last_at, st.first_at
  from customers c left join st on st.customer_id = c.id
), f as (
  select * from c
  where (coalesce(p_q,'') = '' or c.name ilike '%'||p_q||'%' or c.phone ilike '%'||regexp_replace(p_q,'[^0-9+]','','g')||'%' and regexp_replace(p_q,'[^0-9+]','','g') <> '' or c.email ilike '%'||p_q||'%')
    and case p_filter
      when 'deleted' then deleted_at is not null
      when 'blacklisted' then blacklisted and deleted_at is null
      when 'repeat' then n >= 2 and deleted_at is null
      when 'new' then first_at >= now() - interval '30 days' and deleted_at is null
      when 'inactive' then last_at < now() - interval '60 days' and deleted_at is null
      else deleted_at is null end
)
select jsonb_build_object(
  'count', (select count(*) from f),
  'summary', (select jsonb_build_object('total', count(*), 'new30', count(*) filter (where first_at >= now() - interval '30 days'),
                 'repeat', count(*) filter (where n >= 2), 'withOrders', count(*) filter (where n >= 1),
                 'avgSpend', coalesce(avg(spent) filter (where n >= 1), 0), 'blacklisted', count(*) filter (where blacklisted)) from c where deleted_at is null),
  'rows', (select coalesce(jsonb_agg(x), '[]') from (
      select id, phone, name, email, tags, blacklisted, n, spent, last_at, first_at, deleted_at from f
      order by case when p_sort = 'spent' then spent end desc nulls last,
               case when p_sort = 'orders' then n end desc nulls last,
               case when p_sort = 'name' then lower(coalesce(name, phone)) end asc,
               case when p_sort = 'new' then created_at end desc,
               last_at desc nulls last, created_at desc
      limit p_limit offset p_offset) x)
);
$function$
;

CREATE OR REPLACE FUNCTION public.slick_dashboard(p_day date, p_days integer DEFAULT 1, p_branches text[] DEFAULT NULL::text[], p_brand text DEFAULT NULL::text, p_tz text DEFAULT 'Asia/Beirut'::text, p_cut integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
with rng as (
  select (((p_day - (p_days - 1))::timestamp + make_interval(mins => p_cut)) at time zone p_tz) as t0, (((p_day + 1)::timestamp + make_interval(mins => p_cut)) at time zone p_tz) as t1
), o as (
  select o.*, (o.created_at at time zone p_tz) as lt,
         coalesce(o.total, 0) - coalesce(o.tax, 0) as net,          -- net sales = payments minus tax
         case when o.status = 'closed' then 1 else 0 end as sale
  from orders o, rng
  where o.created_at >= rng.t0 and o.created_at < rng.t1
    and (p_branches is null or o.branch_id = any(p_branches))
    and (p_brand is null or o.brand_id = p_brand)
), ok as (select * from o where status in ('closed','refund'))
select jsonb_build_object(
  'orders',    (select count(*) from ok where sale = 1),
  'net',       (select coalesce(sum(net),0) from ok),
  'discount',  (select coalesce(sum(discount),0) from ok where sale = 1),
  'payments',  (select coalesce(sum(total),0) from ok),
  'tax',       (select coalesce(sum(tax),0) from ok),
  'deliveryFees', (select coalesce(sum(delivery_fee),0) from ok where sale = 1),
  'refunds',   (select jsonb_build_object('n', count(*), 'v', coalesce(-sum(total),0), 'tax', coalesce(-sum(tax),0)) from ok where status = 'refund'),
  'declined',  (select jsonb_build_object('n', count(*), 'v', coalesce(sum(total),0)) from o where status = 'declined'),
  'open',      (select count(*) from o where status in ('pending','active')),
  'hours',     (select coalesce(jsonb_agg(x order by x.h), '[]') from (
                  select extract(hour from lt)::int h, sum(sale) n, sum(net) net, sum(total) pay, sum(discount) disc from ok group by 1) x),
  'days',      (select coalesce(jsonb_agg(x order by x.d), '[]') from (
                  select (lt - make_interval(mins => p_cut))::date d, sum(sale) n, sum(net) net from ok group by 1) x),
  'branches',  (select coalesce(jsonb_agg(x), '[]') from (
                  select branch_id id, sum(sale) n, sum(net) net, sum(discount) disc, sum(total) pay from ok group by 1) x),
  'types',     (select coalesce(jsonb_agg(x), '[]') from (
                  select coalesce(type,'other') k, sum(sale) n, sum(net) net from ok group by 1) x),
  'channels',  (select coalesce(jsonb_agg(x), '[]') from (
                  select coalesce(channel,'other') k, sum(sale) n, sum(net) net from ok group by 1) x),
  'payMethods',(select coalesce(jsonb_agg(x), '[]') from (
                  select coalesce(payment->>'method', case when channel = 'pos' then 'cash' else 'on delivery' end) k, sum(sale) n, sum(total) v from ok group by 1) x),
  'products',  (select coalesce(jsonb_agg(x order by x.v desc), '[]') from (
                  select i->>'name' name, sum(coalesce((i->>'qty')::numeric,1) * case when ok.sale = 1 then 1 else -1 end) qty,
                         sum(coalesce((i->>'qty')::numeric,1) * coalesce((i->>'price')::numeric,0) * case when ok.sale = 1 then 1 else -1 end) v
                  from ok, jsonb_array_elements(case when jsonb_typeof(ok.items) = 'array' then ok.items else '[]'::jsonb end) i
                  where i->>'name' is not null group by 1 order by 3 desc limit 10) x),
  'callcenter',(select jsonb_build_object(
                  'byStatus', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from o where channel = 'callcenter' group by 1) s),
                  'byAgent',  (select coalesce(jsonb_agg(a), '[]') from (select coalesce(agent,'-') k, count(*) n, sum(net) net from ok where channel = 'callcenter' and sale = 1 group by 1 order by 2 desc) a),
                  'byBranch', (select coalesce(jsonb_agg(b), '[]') from (select branch_id id, count(*) n, sum(net) net from ok where channel = 'callcenter' and sale = 1 group by 1) b)))
);
$function$
;

CREATE OR REPLACE FUNCTION public.slick_default_company()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case when (select count(*) from public.companies) = 1 then (select id from public.companies limit 1) end;
$function$
;

CREATE OR REPLACE FUNCTION public.slick_device_id()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select d.id::text from public.devices d
  where d.key_hash is not null
    and d.key_hash = encode(extensions.digest(coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'x-skwyd-device', nullif(current_setting('request.headers', true), '')::json ->> 'x-slick-device', ''), 'sha256'), 'hex')
    and d.activated_at is not null and coalesce(d.deleted, false) = false
  limit 1;
$function$
;

CREATE OR REPLACE FUNCTION public.slick_device_ok()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ select public.slick_device_id() is not null; $function$
;

CREATE OR REPLACE FUNCTION public.slick_doc_action(p_id text, p_action text, p_by text DEFAULT NULL::text, p_lines jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare d inventory_docs; ln jsonb; it inventory_items; cur numeric; q numeric; c numeric; new_id text; lines jsonb;
begin
  select * into d from inventory_docs where id = p_id for update;
  if d.id is null then raise exception 'Document not found'; end if;
  if coalesce(d.ref, '') = '' and d.kind <> 'sheet' then d.ref := slick_inv_next_ref(d.kind, d.reason); update inventory_docs set ref = d.ref where id = d.id; end if;
  if d.kind not in ('purchase','torder','transfer') then raise exception 'Not a purchase or transfer document'; end if;

  if p_action in ('submit','send') then
    if d.status <> 'draft' then raise exception 'Only drafts can be submitted'; end if;
    if jsonb_array_length(d.items) = 0 then raise exception 'Add at least one item'; end if;
    if coalesce(d.location_id,'') = '' then raise exception 'Choose the branch or warehouse'; end if;
    if d.kind = 'purchase' and coalesce(d.supplier_id,'') = '' then raise exception 'Choose a supplier'; end if;
    if d.kind in ('transfer','torder') and coalesce(d.dest_id,'') = '' then raise exception 'Choose where it goes'; end if;
    if d.kind in ('transfer','torder') and d.dest_id = d.location_id then raise exception 'Source and destination must be different'; end if;
    if d.kind = 'transfer' then
      for ln in select * from jsonb_array_elements(d.items) loop
        perform slick_move(d.location_id, ln->>'itemId', -coalesce((ln->>'qty')::numeric,0), p_by, d.ref, 'Transfer out to ' || d.dest_id);
      end loop;
    end if;
    update inventory_docs set status = 'pending', submitted_by = p_by, submitted_at = now() where id = p_id;
    return jsonb_build_object('ref', d.ref, 'status', 'pending');

  elsif p_action = 'receive' then
    if d.status <> 'pending' then raise exception 'Only pending documents can be received'; end if;
    if d.kind = 'torder' then raise exception 'Fulfil a transfer order by creating its transfer'; end if;
    lines := coalesce(p_lines, d.items);
    for ln in select * from jsonb_array_elements(lines) loop
      q := coalesce((ln->>'qty')::numeric, 0);
      if q <= 0 then continue; end if;
      if d.kind = 'purchase' then
        select * into it from inventory_items where id = ln->>'itemId';
        c := coalesce((ln->>'cost')::numeric, it.cost, 0);
        select qty into cur from stock_counts where branch_id = d.location_id and item_id = it.id order by counted_at desc limit 1;
        if coalesce(it.costing_method,'fixed') = 'transactions' or coalesce(it.cost,0) = 0 then
          update inventory_items set cost = round(((greatest(coalesce(cur,0),0) * coalesce(it.cost,0)) + q * c) / nullif(greatest(coalesce(cur,0),0) + q, 0), 5) where id = it.id;
        end if;
        perform slick_move(d.location_id, it.id, q, p_by, d.ref, 'Purchase received');
      else
        perform slick_move(d.dest_id, ln->>'itemId', q, p_by, d.ref, 'Transfer in from ' || d.location_id);
      end if;
    end loop;
    update inventory_docs set status = 'closed', items = lines, received_by = p_by, received_at = now() where id = p_id;
    return jsonb_build_object('ref', d.ref, 'status', 'closed');

  elsif p_action = 'fulfil' then
    if d.kind <> 'torder' or d.status <> 'pending' then raise exception 'Only pending transfer orders can be fulfilled'; end if;
    -- the warehouse (dest_id) sends to the branch that asked (location_id); the link shows as TO Reference, notes stay empty
    insert into inventory_docs(kind, location_id, dest_id, items, status, created_by, notes, linked_id, business_date)
    values ('transfer', d.dest_id, d.location_id, coalesce(p_lines, d.items), 'draft', p_by, null, d.id, current_date)
    returning id into new_id;
    update inventory_docs set status = 'closed', linked_id = new_id, received_by = p_by, received_at = now() where id = p_id;
    return jsonb_build_object('ref', d.ref, 'transfer', new_id);

  elsif p_action = 'reject' then
    if d.status <> 'pending' then raise exception 'Only pending documents can be rejected'; end if;
    if d.kind = 'transfer' then raise exception 'A sent transfer has to be received'; end if;
    update inventory_docs set status = 'rejected', received_by = p_by, received_at = now() where id = p_id;
    return jsonb_build_object('ref', d.ref, 'status', 'rejected');
  end if;
  raise exception 'Unknown action %', p_action;
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_gift_adjust(p_code text, p_amount numeric, p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me text := slick_company(); c text := slick_gift_norm(p_code);
begin
  if coalesce(staff_role(), '') not in ('owner','admin','manager') then raise exception 'Not allowed'; end if;
  if not exists(select 1 from gift_card_codes where company_id = me and code = c) then raise exception 'Gift card not found'; end if;
  insert into gift_card_ledger(company_id, code, kind, amount, by_name) values (me, c, 'adjust', p_amount, (select name from staff where user_id = auth.uid() limit 1));
  return slick_gift_info(c);
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_gift_info(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me text := slick_company(); g record; bal numeric;
begin
  if me is null then raise exception 'Not allowed'; end if;
  select * into g from gift_card_codes where company_id = me and code = slick_gift_norm(p_code);
  if not found then return jsonb_build_object('found', false); end if;
  select coalesce(sum(amount), 0) into bal from gift_card_ledger where company_id = me and code = g.code;
  return jsonb_build_object('found', true, 'code', g.code, 'name', g.name, 'giftCardId', g.gift_card_id, 'balance', bal, 'initial', g.initial, 'createdAt', g.created_at);
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_gift_issue(p_code text, p_gift_card_id text, p_name text, p_amount numeric, p_order text, p_branch text DEFAULT NULL::text, p_customer text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me text := slick_company(); c text := slick_gift_norm(p_code);
begin
  if me is null or staff_role() is null then raise exception 'Not allowed'; end if;
  if c = '' then raise exception 'Enter the gift card code'; end if;
  if coalesce(p_amount, 0) <= 0 then raise exception 'The gift card amount must be more than 0'; end if;
  if exists(select 1 from gift_card_codes where company_id = me and code = c) then
    if exists(select 1 from gift_card_ledger where company_id = me and code = c and order_id = p_order and kind = 'issue') then return slick_gift_info(c); end if;
    raise exception 'This gift card code is already used';
  end if;
  insert into gift_card_codes(company_id, code, gift_card_id, name, initial, customer_id, order_id, branch_id) values (me, c, p_gift_card_id, p_name, p_amount, p_customer, p_order, p_branch);
  insert into gift_card_ledger(company_id, code, kind, amount, order_id) values (me, c, 'issue', p_amount, p_order);
  return slick_gift_info(c);
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_gift_norm(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$ select upper(regexp_replace(coalesce(p,''), '[^A-Za-z0-9]', '', 'g')) $function$
;

CREATE OR REPLACE FUNCTION public.slick_gift_redeem(p_code text, p_amount numeric, p_order text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me text := slick_company(); c text := slick_gift_norm(p_code); bal numeric;
begin
  if me is null or staff_role() is null then raise exception 'Not allowed'; end if;
  if not exists(select 1 from gift_card_codes where company_id = me and code = c) then raise exception 'Gift card not found'; end if;
  perform pg_advisory_xact_lock(hashtext('gift:' || me || ':' || c));
  if exists(select 1 from gift_card_ledger where company_id = me and code = c and order_id = p_order and kind = 'redeem') then return slick_gift_info(c); end if;
  select coalesce(sum(amount), 0) into bal from gift_card_ledger where company_id = me and code = c;
  if coalesce(p_amount, 0) <= 0 then raise exception 'Enter the amount'; end if;
  if p_amount > bal + 0.0001 then raise exception 'Not enough balance on this gift card (%)', round(bal, 2); end if;
  insert into gift_card_ledger(company_id, code, kind, amount, order_id) values (me, c, 'redeem', -p_amount, p_order);
  return slick_gift_info(c);
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_inv_history(p_from timestamp with time zone, p_to timestamp with time zone, p_loc text DEFAULT NULL::text, p_item text DEFAULT NULL::text)
 RETURNS TABLE(id text, branch_id text, item_id text, qty numeric, delta numeric, counted_at timestamp with time zone, counted_by text, batch text, note text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select x.id, x.branch_id, x.item_id, x.qty, x.delta, x.counted_at, x.counted_by, x.batch, x.note from (
    select s.id::text id, s.branch_id::text branch_id, s.item_id::text item_id, s.qty,
           s.qty - coalesce(lag(s.qty) over (partition by s.branch_id, s.item_id order by s.counted_at, s.id), 0) delta,
           s.counted_at, s.counted_by::text counted_by, s.batch::text batch, s.note::text note
      from stock_counts s
     where s.company_id = slick_company()
       and (p_loc is null or s.branch_id::text = p_loc) and (p_item is null or s.item_id::text = p_item) and s.counted_at <= p_to
  ) x
  where x.counted_at >= p_from and staff_role() is not null
  order by x.counted_at desc
  limit 3000
$function$
;

CREATE OR REPLACE FUNCTION public.slick_inv_next_ref(p_kind text, p_reason text)
 RETURNS text
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case p_kind
    when 'quantity'   then 'QA-'  || lpad(nextval('inv_doc_qa')::text, 6, '0')
    when 'cost'       then 'CA-'  || lpad(nextval('inv_doc_ca')::text, 6, '0')
    when 'spot'       then case when p_reason = 'count' then 'IC-' || lpad(nextval('inv_doc_ic')::text, 6, '0') else 'SP-' || lpad(nextval('inv_doc_sp')::text, 6, '0') end
    when 'production' then 'PRD-' || lpad(nextval('inv_doc_pr')::text, 6, '0')
    when 'purchase'   then 'PO-'  || lpad(nextval('inv_doc_po')::text, 6, '0')
    when 'torder'     then 'TO-'  || lpad(nextval('inv_doc_to')::text, 6, '0')
    when 'transfer'   then 'TR-'  || lpad(nextval('inv_doc_tr')::text, 6, '0')
    else                   'CS-'  || lpad(nextval('inv_doc_cs')::text, 6, '0') end;
$function$
;

CREATE OR REPLACE FUNCTION public.slick_inventory(p_branches text[] DEFAULT NULL::text[])
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
with items as (select * from inventory_items where not coalesce(deleted,false)),
br as (select id from branches where coalesce(active,true) and (p_branches is null or id = any(p_branches))),
latest as (
  select distinct on (s.branch_id, s.item_id) s.branch_id, s.item_id, s.qty, s.counted_at
  from stock_counts s join br on br.id = s.branch_id
  order by s.branch_id, s.item_id, s.counted_at desc
), l as (
  select latest.*, i.name, i.category, i.storage_unit unit, coalesce(i.cost,0) cost, i.min_level, i.par_level,
         latest.qty * coalesce(i.cost,0) value
  from latest join items i on i.id = latest.item_id
)
select jsonb_build_object(
  'items',      (select count(*) from items),
  'withCost',   (select count(*) from items where coalesce(cost,0) > 0),
  'withMin',    (select count(*) from items where coalesce(min_level,0) > 0),
  'value',      (select coalesce(sum(value),0) from l),
  'counted',    (select count(distinct item_id) from l),
  'belowMin',   (select count(*) from l where min_level > 0 and qty < min_level),
  'outOfStock', (select count(*) from l where qty = 0),
  'branches',   (select coalesce(jsonb_agg(x), '[]') from (
                   select br.id, coalesce(sum(l.value),0) value, count(l.item_id) counted,
                          count(*) filter (where l.min_level > 0 and l.qty < l.min_level) below_min, max(l.counted_at) last_count
                   from br left join l on l.branch_id = br.id group by br.id) x),
  'categories', (select coalesce(jsonb_agg(x order by x.value desc), '[]') from (
                   select coalesce(category,'Uncategorized') k, sum(value) value, count(*) n from l group by 1) x),
  'low',        (select coalesce(jsonb_agg(x order by x.ratio), '[]') from (
                   select branch_id, item_id, name, unit, qty, min_level, par_level, counted_at,
                          case when min_level > 0 then qty / min_level else 1 end ratio
                   from l where min_level > 0 and qty < min_level order by ratio limit 50) x)
);
$function$
;

CREATE OR REPLACE FUNCTION public.slick_is_platform_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.platform_admins where user_id = auth.uid());
$function$
;

CREATE OR REPLACE FUNCTION public.slick_item_recipe(p public.products, li jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select coalesce(case when coalesce(li->>'variant','') <> '' and jsonb_typeof(p.variant_recipes->(li->>'variant')) = 'array' then p.variant_recipes->(li->>'variant') end, p.ingredients, '[]'::jsonb) $function$
;

CREATE OR REPLACE FUNCTION public.slick_items_tax(p_items jsonb, p_discount numeric)
 RETURNS numeric
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare it jsonb; r numeric; line numeric; gross numeric := 0; t numeric := 0; co text; incl boolean;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' then return 0; end if;
  co := coalesce(slick_company(),
                 (select p.company_id from products p where p.id = (select x->>'productId' from jsonb_array_elements(p_items) x where x ? 'productId' limit 1)),
                 slick_default_company());
  incl := coalesce((select (data->>'taxInclusive')::boolean from settings where id = 'company' and company_id = co), true);
  for it in select * from jsonb_array_elements(p_items) loop
    line := greatest(0, coalesce((it->>'price')::numeric, 0) * coalesce((it->>'qty')::numeric, 1) - coalesce((it->>'disc')::numeric, 0));
    select coalesce(sum(x.rate), 0) / 100 into r
      from products p join tax_groups g on g.id = p.tax_group and not g.deleted
      join taxes x on x.id = any(g.tax_ids) and not x.deleted
      where p.id = it->>'productId';
    gross := gross + line;
    t := t + case when incl then line * coalesce(r, 0) / (1 + coalesce(r, 0)) else line * coalesce(r, 0) end;
  end loop;
  if gross > 0 and coalesce(p_discount, 0) > 0 then t := t * (1 - least(p_discount, gross) / gross); end if;
  return round(t, 2);
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_kitchen(p_day date, p_days integer DEFAULT 1, p_branches text[] DEFAULT NULL::text[], p_brand text DEFAULT NULL::text, p_tz text DEFAULT 'Asia/Beirut'::text, p_cut integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
with rng as (
  select (((p_day - (p_days - 1))::timestamp + make_interval(mins => p_cut)) at time zone p_tz) as t0, (((p_day + 1)::timestamp + make_interval(mins => p_cut)) at time zone p_tz) as t1
), o as (
  select o.*, extract(epoch from (o.accepted_at - o.created_at))/60 as acc_min,
         extract(epoch from (o.done_at - coalesce(o.accepted_at, o.created_at)))/60 as prep_min,
         extract(epoch from (o.done_at - o.created_at))/60 as total_min
  from orders o, rng
  where o.created_at >= rng.t0 and o.created_at < rng.t1 and o.status <> 'draft'
    and (p_branches is null or o.branch_id = any(p_branches))
    and (p_brand is null or o.brand_id = p_brand)
), inc as (select * from o where channel <> 'pos'),
q as (  -- live queue right now (last 24h), ignores the date filter
  select branch_id, status, created_at, accepted_at from orders
  where status in ('pending','active') and channel <> 'pos' and created_at > now() - interval '24 hours'
    and (p_branches is null or branch_id = any(p_branches)) and (p_brand is null or brand_id = p_brand)
)
select jsonb_build_object(
  'tickets',   (select count(*) from o where status <> 'declined'),
  'incoming',  (select count(*) from inc),
  'accepted',  (select count(*) from inc where accepted_at is not null),
  'declined',  (select count(*) from inc where status = 'declined'),
  'avgAccept', (select round(avg(acc_min)::numeric, 1) from inc where acc_min is not null),
  'avgPrep',   (select round(avg(prep_min)::numeric, 1) from inc where status = 'closed' and prep_min is not null),
  'avgTotal',  (select round(avg(total_min)::numeric, 1) from inc where status = 'closed' and total_min is not null),
  'slowAccept',(select count(*) from inc where acc_min > 5),
  'late',      (select count(*) from inc where status = 'closed' and total_min > 45),
  'hours',     (select coalesce(jsonb_agg(x order by x.h), '[]') from (
                  select extract(hour from created_at at time zone p_tz)::int h, count(*) n,
                         round(avg(prep_min) filter (where channel <> 'pos' and status = 'closed')::numeric, 1) prep
                  from o where status <> 'declined' group by 1) x),
  'branches',  (select coalesce(jsonb_agg(x), '[]') from (
                  select branch_id id, count(*) n, count(*) filter (where status = 'declined') declined,
                         round(avg(acc_min)::numeric, 1) acc, round(avg(prep_min) filter (where status = 'closed')::numeric, 1) prep,
                         count(*) filter (where status = 'closed' and total_min > 45) late
                  from inc group by 1) x),
  'queue',     (select coalesce(jsonb_agg(x), '[]') from (
                  select branch_id id, count(*) filter (where status = 'pending') pending, count(*) filter (where status = 'active') active,
                         round(max(extract(epoch from (now() - created_at))/60) filter (where status = 'pending')::numeric, 0) oldest_pending,
                         round(max(extract(epoch from (now() - coalesce(accepted_at, created_at)))/60) filter (where status = 'active')::numeric, 0) oldest_active
                  from q group by 1) x)
);
$function$
;

CREATE OR REPLACE FUNCTION public.slick_loyalty_adjust(p_customer text, p_points numeric, p_note text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare c record;
begin
  if coalesce(staff_role(), '') not in ('owner','admin','manager') then raise exception 'Not allowed'; end if;
  select * into c from customers where id = p_customer and company_id = slick_company(); if not found then raise exception 'Customer not found'; end if;
  insert into loyalty_ledger(company_id, customer_id, kind, points, note, by_name)
  values (c.company_id, c.id, 'adjust', p_points, nullif(trim(p_note), ''), (select name from staff where user_id = auth.uid() limit 1));
  return slick_loyalty_info(c.id);
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_loyalty_cfg(p_company text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((select data from settings where company_id = p_company and id = 'loyalty'), '{}'::jsonb);
$function$
;

CREATE OR REPLACE FUNCTION public.slick_loyalty_info(p_customer text DEFAULT NULL::text, p_phone text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare c record; cfg jsonb; me text := slick_company(); bal numeric; pend numeric;
begin
  if p_customer is not null then select * into c from customers where id = p_customer;
  elsif p_phone is not null then select * into c from customers where company_id = me and phone = slick_norm_phone(p_phone);
  else select * into c from customers where web_customer_id = auth.uid() order by updated_at desc nulls last limit 1; end if;
  if not found then return jsonb_build_object('found', false); end if;
  if not ((me is not null and c.company_id = me) or (auth.uid() is not null and c.web_customer_id = auth.uid())) then
    return jsonb_build_object('found', false);
  end if;
  cfg := slick_loyalty_cfg(c.company_id);
  perform slick_loyalty_issue(c.id);
  select coalesce(sum(points) filter (where available_at <= now()), 0), coalesce(sum(points) filter (where available_at > now()), 0)
    into bal, pend from loyalty_ledger where customer_id = c.id;
  return jsonb_build_object('found', true, 'customerId', c.id, 'on', coalesce((cfg->>'enabled')::boolean, false) and c.loyalty is not false,
    'method', coalesce(cfg->>'method', 'points'), 'points', bal, 'pending', pend, 'required', (cfg->>'required')::numeric,
    'rewards', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'type', r.type, 'value', r.value, 'max', r.max_discount, 'expires', r.expires_at) order by r.expires_at nulls last)
      from loyalty_rewards r where r.customer_id = c.id and r.used_order_id is null and (r.expires_at is null or r.expires_at > now())), '[]'::jsonb));
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_loyalty_issue(p_customer text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare c record; cfg jsonb; req numeric; bal numeric; rid bigint; n int := 0;
begin
  select * into c from customers where id = p_customer; if not found then return; end if;
  cfg := slick_loyalty_cfg(c.company_id);
  if coalesce((cfg->>'enabled')::boolean, false) is false or c.loyalty is false then return; end if;
  req := nullif((cfg->>'required')::numeric, 0); if req is null then return; end if;
  perform pg_advisory_xact_lock(hashtext('loy:' || p_customer));
  select coalesce(sum(points), 0) into bal from loyalty_ledger where customer_id = p_customer and available_at <= now();
  while bal >= req and n < 20 loop
    insert into loyalty_rewards(company_id, customer_id, points, type, value, max_discount, expires_at)
    values (c.company_id, p_customer, req, coalesce(cfg->>'rewardType', 'pct'), coalesce((cfg->>'rewardValue')::numeric, 0),
            nullif((cfg->>'maxDiscount')::numeric, 0),
            case when coalesce((cfg->>'validityDays')::int, 0) > 0 then now() + make_interval(days => (cfg->>'validityDays')::int) end)
    returning id into rid;
    insert into loyalty_ledger(company_id, customer_id, reward_id, kind, points) values (c.company_id, p_customer, rid, 'convert', -req);
    bal := bal - req; n := n + 1;
  end loop;
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_move(p_loc text, p_item text, p_delta numeric, p_by text, p_batch text, p_note text)
 RETURNS numeric
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare cur numeric;
begin
  if coalesce(p_delta,0) = 0 then return null; end if;
  select qty into cur from stock_counts where branch_id = p_loc and item_id = p_item order by counted_at desc limit 1;
  insert into stock_counts(branch_id, item_id, qty, counted_by, batch, note) values (p_loc, p_item, coalesce(cur,0) + p_delta, p_by, p_batch, p_note);
  return coalesce(cur,0) + p_delta;
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_my_orders(p_brand text DEFAULT NULL::text)
 RETURNS SETOF json
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select json_build_object('id', o.id, 'no', o.no, 'created_at', o.created_at, 'status', o.status, 'type', o.type,
                           'branch_id', o.branch_id, 'brand_id', o.brand_id, 'items', o.items, 'total', o.total)
  from orders o
  where o.customer_user_id = auth.uid() and (p_brand is null or o.brand_id::text = p_brand)
  order by o.created_at desc
  limit 50;
$function$
;

CREATE OR REPLACE FUNCTION public.slick_my_points()
 RETURNS numeric
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(floor(sum(total)), 0) from orders where customer_user_id = auth.uid() and status = 'closed';
$function$
;

CREATE OR REPLACE FUNCTION public.slick_my_subscription()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me text := slick_company(); cfg jsonb := (select data from platform_settings where id = 'billing');
begin
  if me is null then return null; end if;
  return slick_sub_state(me) || jsonb_build_object(
    'company', (select jsonb_build_object('name', name, 'accountNo', account_no, 'createdAt', created_at, 'phone', phone, 'country', country,
        'email', coalesce(nullif(email, ''), (select su.email from staff_users su where su.company_id = companies.id and su.role = 'owner' and not su.deleted order by su.created_at limit 1)))
      from companies where id = me),
    'quote', slick_sub_quote(me),
    'yearlyQuote', slick_sub_quote(me, 'yearly'),
    'monthlyQuote', slick_sub_quote(me, 'monthly'),
    'billing', jsonb_build_object('currency', coalesce(cfg->>'currency', 'USD'), 'supportPhone', cfg->>'supportPhone', 'supportEmail', cfg->>'supportEmail', 'billingName', cfg->>'billingName',
      'billingAddress', cfg->>'billingAddress', 'billingTaxNo', cfg->>'billingTaxNo', 'paymentInstructions', cfg->>'paymentInstructions', 'invoiceFooter', cfg->>'invoiceFooter'),
    'products', (select coalesce(jsonb_agg(to_jsonb(p) order by p.sort), '[]') from sub_products p where p.active),
    'invoices', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'number', i.number, 'periodStart', i.period_start, 'periodEnd', i.period_end,
                   'lines', i.lines, 'subtotal', i.subtotal, 'discount', i.discount, 'total', i.total, 'currency', i.currency, 'status', i.status,
                   'dueAt', i.due_at, 'notes', i.notes, 'createdAt', i.created_at, 'paidAt', i.paid_at, 'method', i.method)
                   order by i.created_at desc), '[]') from sub_invoices i where i.company_id = me and i.status <> 'void'));
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_my_view()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object('companyId', c.id, 'name', c.name, 'accountNo', c.account_no, 'until', v.until)
  from platform_view v join companies c on c.id = v.company_id
  where v.user_id = auth.uid() and v.until > now() and exists (select 1 from platform_admins a where a.user_id = auth.uid());
$function$
;

CREATE OR REPLACE FUNCTION public.slick_norm_phone(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select nullif(regexp_replace(coalesce(p,''), '[^0-9+]', '', 'g'), '')
$function$
;

CREATE OR REPLACE FUNCTION public.slick_order_usage(p_items jsonb, p_type text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ select skwyd_order_usage(p_items, p_type) $function$
;

CREATE OR REPLACE FUNCTION public.slick_pa_all_invoices()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform slick_pa_check();
  return (select coalesce(jsonb_agg(to_jsonb(i) || jsonb_build_object('company', c.name, 'accountNo', c.account_no) order by i.created_at desc), '[]')
          from sub_invoices i join companies c on c.id = i.company_id);
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_pa_check()
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin if not slick_is_platform_admin() then raise exception 'Not allowed'; end if; end $function$
;

CREATE OR REPLACE FUNCTION public.slick_pa_create_company(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare cid text := 'co_' || replace(gen_random_uuid()::text, '-', ''); acct text; tries int := 0; nm text; bd text; days int; st text; em text;
begin
  perform slick_pa_check();
  nm := left(nullif(trim(p->>'name'), ''), 80);
  if nm is null then raise exception 'Write the business name.'; end if;
  em := lower(nullif(trim(p->>'email'), ''));
  if em is not null and exists (select 1 from staff_users where lower(email) = em and not deleted) then
    raise exception 'This email is already a user of another business.';
  end if;
  loop
    acct := lpad((100000 + floor(random() * 900000))::int::text, 6, '0');
    exit when not exists (select 1 from companies where account_no = acct) or tries > 50;
    tries := tries + 1;
  end loop;
  st := case when p->>'status' = 'active' then 'active' else 'trial' end;
  days := coalesce((p->>'trialDays')::int, (select (data->>'trialDays')::int from platform_settings where id = 'billing'), 14);
  insert into companies (id, name, account_no, email, phone, contact_name, country)
    values (cid, nm, acct, em, left(p->>'phone', 30), left(p->>'contactName', 80), left(coalesce(nullif(p->>'country', ''), 'Lebanon'), 60));
  update companies set category = left(nullif(trim(p->>'category'), ''), 60), subcategory = left(nullif(trim(p->>'subcategory'), ''), 60) where id = cid;
  insert into subscriptions (company_id, status, cycle, trial_ends_at, paid_until, pos_devices, modules, complimentary)
    values (cid, st, case when p->>'cycle' = 'yearly' then 'yearly' else 'monthly' end,
            case when st = 'trial' then now() + make_interval(days => days) end,
            case when st = 'active' then coalesce((p->>'paidUntil')::timestamptz, now() + interval '1 month') end,
            coalesce((p->>'posDevices')::int, 2),
            coalesce((select array_agg(x) from jsonb_array_elements_text(p->'modules') x), array['inventory','marketing','online_ordering','marketplace','call_center']),
            coalesce((p->>'complimentary')::boolean, false));
  update subscriptions set warehouses = coalesce((p->>'warehouses')::int, 1) where company_id = cid;
  insert into settings (company_id, id, data)
    values (cid, 'company', jsonb_build_object('name', nm, 'accountNo', acct, 'currency', coalesce(nullif(left(upper(p->>'currency'), 3), ''), 'USD'), 'country', coalesce(nullif(p->>'country', ''), 'Lebanon'), 'taxInclusive', true, 'email', em, 'ownerPhone', left(p->>'phone', 30), 'bizCategory', nullif(trim(p->>'category'), ''), 'bizSubcategory', nullif(trim(p->>'subcategory'), '')));
  insert into brands (company_id, name) values (cid, nm) returning id into bd;
  insert into branches (company_id, brand_id, name, code) values (cid, bd, 'Main Branch', 'B01');
  insert into payment_methods (company_id, name, type, open_drawer, sort) values (cid, 'Cash', 'cash', true, 1);
  if em is not null then
    insert into staff_users (company_id, name, email, phone, role, branch_ids, active)
      values (cid, left(coalesce(nullif(trim(p->>'contactName'), ''), 'Owner'), 80), em, left(p->>'phone', 30), 'owner', '{}', true);
  end if;
  return jsonb_build_object('id', cid, 'accountNo', acct);
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_pa_create_invoice(p_company text, p_due_days integer DEFAULT 7, p_extra jsonb DEFAULT '[]'::jsonb, p_notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform slick_pa_check();
  return slick_sub_make_invoice(p_company, p_due_days, p_extra, p_notes, false);
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_pa_invoices(p_company text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform slick_pa_check();
  return (select coalesce(jsonb_agg(to_jsonb(i) order by i.created_at desc), '[]') from sub_invoices i where i.company_id = p_company);
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_pa_mark_paid(p_invoice text, p_method text DEFAULT NULL::text, p_reference text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare inv sub_invoices;
begin
  perform slick_pa_check();
  update sub_invoices set status = 'paid', paid_at = now(), method = p_method, reference = p_reference
    where id = p_invoice and status = 'open' returning * into inv;
  if inv.id is null then raise exception 'Invoice not found or not open'; end if;
  update subscriptions set status = 'active', locked = false, paid_until = greatest(coalesce(paid_until, inv.period_end), inv.period_end)
    where company_id = inv.company_id;
  return to_jsonb(inv);
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_pa_overview()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform slick_pa_check();
  return jsonb_build_object(
    'settings', (select data from platform_settings where id = 'billing'),
    'products', (select coalesce(jsonb_agg(to_jsonb(p) order by p.sort), '[]') from sub_products p),
    'companies', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]') from (
       select c.id, c.name, c.account_no, c.email, c.phone, c.contact_name, c.country, c.currency, c.category, c.subcategory, c.created_at,
              slick_sub_state(c.id) as sub, to_jsonb(s) as subscription, slick_sub_quote(c.id) as quote,
              (select count(*) from orders o where o.company_id = c.id and o.created_at > now() - interval '30 days') as orders30
       from companies c left join subscriptions s on s.company_id = c.id) x));
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_pa_save_products(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare x jsonb;
begin
  perform slick_pa_check();
  for x in select * from jsonb_array_elements(p) loop
    insert into sub_products (id, name, name_ar, description, unit, monthly, yearly, required, active, sort)
    values (x->>'id', x->>'name', x->>'name_ar', x->>'description', coalesce(x->>'unit', 'branch'), coalesce((x->>'monthly')::numeric, 0),
            coalesce((x->>'yearly')::numeric, 0), coalesce((x->>'required')::boolean, false), coalesce((x->>'active')::boolean, true), coalesce((x->>'sort')::int, 0))
    on conflict (id) do update set name = excluded.name, name_ar = excluded.name_ar, description = excluded.description, unit = excluded.unit,
      monthly = excluded.monthly, yearly = excluded.yearly, required = excluded.required, active = excluded.active, sort = excluded.sort;
  end loop;
  return (select coalesce(jsonb_agg(to_jsonb(s) order by s.sort), '[]') from sub_products s);
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_pa_save_settings(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform slick_pa_check();
  update platform_settings set data = data || p where id = 'billing';
  return (select data from platform_settings where id = 'billing');
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_pa_update_subscription(p_company text, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform slick_pa_check();
  insert into subscriptions (company_id) values (p_company) on conflict do nothing;
  update subscriptions set
    status        = coalesce(p->>'status', status),
    complimentary = coalesce((p->>'complimentary')::boolean, complimentary),
    cycle         = coalesce(p->>'cycle', cycle),
    trial_ends_at = case when p ? 'trialEndsAt' then (p->>'trialEndsAt')::timestamptz else trial_ends_at end,
    paid_until    = case when p ? 'paidUntil' then (p->>'paidUntil')::timestamptz else paid_until end,
    grace_days    = case when p ? 'graceDays' then (p->>'graceDays')::int else grace_days end,
    pos_devices   = coalesce((p->>'posDevices')::int, pos_devices),
    warehouses    = coalesce((p->>'warehouses')::int, warehouses),
    modules       = case when p ? 'modules' then array(select jsonb_array_elements_text(p->'modules')) else modules end,
    discount_pct  = coalesce((p->>'discountPct')::numeric, discount_pct),
    custom_prices = coalesce(p->'customPrices', custom_prices),
    locked        = coalesce((p->>'locked')::boolean, locked),
    notes         = case when p ? 'notes' then p->>'notes' else notes end
  where company_id = p_company;
  if p ? 'company' then
    update companies set name = coalesce(p->'company'->>'name', name), email = coalesce(p->'company'->>'email', email),
      phone = coalesce(p->'company'->>'phone', phone), contact_name = coalesce(p->'company'->>'contactName', contact_name),
      category = coalesce(p->'company'->>'category', category), subcategory = coalesce(p->'company'->>'subcategory', subcategory),
      country = coalesce(nullif(p->'company'->>'country', ''), country), currency = coalesce(nullif(left(upper(p->'company'->>'currency'), 3), ''), currency)
    where id = p_company;
  end if;
  if p ? 'company' then   -- keep the back office's Business page in step
    update settings set data = data || jsonb_strip_nulls(jsonb_build_object('name', nullif(trim(p->'company'->>'name'), ''),
      'email', nullif(trim(p->'company'->>'email'), ''), 'ownerPhone', nullif(trim(p->'company'->>'phone'), ''),
      'bizCategory', nullif(p->'company'->>'category', ''), 'bizSubcategory', nullif(p->'company'->>'subcategory', ''),
      'country', nullif(p->'company'->>'country', ''), 'currency', nullif(left(upper(p->'company'->>'currency'), 3), '')))
    where company_id = p_company and id = 'company';
  end if;
  return slick_sub_state(p_company);
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_pa_view_as(p_company text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform slick_pa_check();
  if not exists (select 1 from companies where id = p_company) then raise exception 'Company not found'; end if;
  insert into platform_view (user_id, company_id, until) values (auth.uid(), p_company, now() + interval '4 hours')
    on conflict (user_id) do update set company_id = excluded.company_id, until = excluded.until;
  return (select jsonb_build_object('companyId', id, 'name', name, 'accountNo', account_no) from companies where id = p_company);
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_pa_void_invoice(p_invoice text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare inv sub_invoices;
begin
  perform slick_pa_check();
  update sub_invoices set status = 'void' where id = p_invoice and status = 'open' returning * into inv;
  if inv.id is null then raise exception 'Invoice not found or not open'; end if;
  return to_jsonb(inv);
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_public_settings(p_brand text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object( 'taxInclusive', coalesce((data->>'taxInclusive')::boolean, true), 'decimals', coalesce((data->>'priceDecimals')::int, 2),
    'currency', coalesce(data->>'currency', 'USD'), 'currency2', data->>'currency2', 'rate2', (data->>'rate2')::numeric,
    'decimals2', coalesce((data->>'decimals2')::int, 0), 'country', coalesce(data->>'country', 'Lebanon'))
  from settings
  where id = 'company'
    and company_id = coalesce((select company_id from brands where id = p_brand), slick_company(), slick_default_company())
$function$
;

CREATE OR REPLACE FUNCTION public.slick_ref_prefix(ch text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$ select 'REF'::text $function$
;

CREATE OR REPLACE FUNCTION public.slick_set_user_password(p_user uuid, p_password text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare my text := coalesce(public.staff_role_user(), '');
begin
  if my not in ('owner', 'admin') then return json_build_object('error', 'forbidden'); end if;
  if length(coalesce(p_password, '')) < 8 then return json_build_object('error', 'short'); end if;
  if not exists (select 1 from public.staff_users s where s.user_id = p_user and coalesce(s.deleted, false) = false
                 and s.company_id = public.slick_company())
     or exists (select 1 from public.platform_admins a where a.user_id = p_user)
     or exists (select 1 from public.web_customers w where w.id = p_user)
     or exists (select 1 from public.staff s where s.user_id = p_user and s.company_id is distinct from public.slick_company())
     or (my = 'admin' and exists (select 1 from public.staff s where s.user_id = p_user and s.role in ('owner', 'admin'))) then
    return json_build_object('error', 'nouser');
  end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = p_user;
  if not found then return json_build_object('error', 'nouser'); end if;
  return json_build_object('ok', true);
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_signup_company()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare m jsonb := new.raw_user_meta_data; cid text; nm text; days int; br text; bd text;
begin
  if coalesce(m->>'signup', '') <> 'company' or coalesce(m->>'company_id', '') = '' then return new; end if;
  cid := m->>'company_id';
  nm := left(coalesce(nullif(trim(m->>'company'), ''), 'My Restaurant'), 80);
  days := coalesce((select (data->>'trialDays')::int from platform_settings where id = 'billing'), 14);
  insert into companies (id, name, account_no, email, phone, contact_name, country)
    values (cid, nm, m->>'account_no', new.email, left(m->>'phone', 30), left(m->>'name', 80), left(coalesce(m->>'country', 'Lebanon'), 60));
  update companies set category = left(nullif(trim(m->>'category'), ''), 60), subcategory = left(nullif(trim(m->>'subcategory'), ''), 60) where id = cid;
  insert into subscriptions (company_id, status, trial_ends_at, pos_devices, modules)
    values (cid, 'trial', now() + make_interval(days => days), 2, array['inventory','marketing','online_ordering','marketplace','call_center']);
  insert into staff (company_id, user_id, name, role) values (cid, new.id, left(coalesce(nullif(trim(m->>'name'), ''), 'Owner'), 80), 'owner');
  insert into staff_users (company_id, name, email, phone, user_id, branch_ids)
    values (cid, left(coalesce(nullif(trim(m->>'name'), ''), 'Owner'), 80), new.email, left(m->>'phone', 30), new.id, '{}');
  insert into settings (company_id, id, data)
    values (cid, 'company', jsonb_build_object('name', nm, 'accountNo', m->>'account_no', 'currency', coalesce(nullif(left(upper(m->>'currency'), 3), ''), 'USD'), 'country', coalesce(m->>'country', 'Lebanon'), 'taxInclusive', true, 'email', new.email, 'ownerPhone', left(m->>'phone', 30), 'bizCategory', nullif(trim(m->>'category'), ''), 'bizSubcategory', nullif(trim(m->>'subcategory'), '')));
  insert into brands (company_id, name) values (cid, nm) returning id into bd;
  insert into branches (company_id, brand_id, name, code) values (cid, bd, 'Main Branch', 'B01') returning id into br;
  insert into payment_methods (company_id, name, type, open_drawer, sort) values (cid, 'Cash', 'cash', true, 1);
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_signup_prepare()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare acct text; tries int := 0;
begin
  if coalesce(new.raw_user_meta_data->>'signup', '') <> 'company' then return new; end if;
  loop
    acct := lpad((100000 + floor(random() * 900000))::int::text, 6, '0');
    exit when not exists (select 1 from public.companies where account_no = acct) or tries > 50;
    tries := tries + 1;
  end loop;
  new.raw_user_meta_data := new.raw_user_meta_data
    || jsonb_build_object('account_no', acct, 'company_id', 'co_' || replace(gen_random_uuid()::text, '-', ''));
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_stock_all()
 RETURNS TABLE(location_id text, item_id text, qty numeric, counted_at timestamp with time zone)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select distinct on (branch_id, item_id) branch_id, item_id, qty, counted_at
  from stock_counts order by branch_id, item_id, counted_at desc;
$function$
;

CREATE OR REPLACE FUNCTION public.slick_stock_items(p_order text, p_items jsonb, p_mode text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare o orders; used jsonb; k text; it inventory_items; q numeric; out_items jsonb := '[]'::jsonb; total numeric := 0; typ text; n int := 0; tag text;
begin
  if staff_role() is null then raise exception 'not allowed'; end if;
  if p_mode not in ('waste','restock') then raise exception 'mode must be waste or restock'; end if;
  select * into o from orders where id = p_order and company_id = slick_company();
  if o.id is null or o.branch_id is null then return 0; end if;
  typ := case when o.type in ('dinein','pickup','delivery') then o.type else 'pickup' end;
  used := slick_order_usage(coalesce((select jsonb_agg(li) from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) li
                                     where exists (select 1 from products p where p.id = li->>'productId' and p.company_id = o.company_id)), '[]'::jsonb), typ);
  tag := case when p_mode = 'waste' then 'OW-' else 'OR-' end || coalesce(o.no::text, o.invoice_no::text, o.id);
  for k in select jsonb_object_keys(used) loop
    select * into it from inventory_items where id = k and company_id = o.company_id;
    if it.id is null then continue; end if;
    q := (used->>k)::numeric / nullif(coalesce(it.factor,1),0);
    perform slick_move(o.branch_id, k, case when p_mode = 'waste' then -q else q end, case when p_mode = 'waste' then 'Waste' else 'Sales' end, tag,
                       case when p_mode = 'waste' then 'Wasted from voided order' else 'Returned to stock from order' end);
    out_items := out_items || jsonb_build_object('itemId', k, 'qty', round(q, 5), 'cost', coalesce(it.cost,0));
    total := total + q * coalesce(it.cost,0); n := n + 1;
  end loop;
  if n > 0 then
    insert into order_transactions(company_id, ref, kind, order_id, order_no, branch_id, items, total_cost)
    values (o.company_id, tag, case when p_mode = 'waste' then 'waste' else 'return' end, o.id, o.no::text, o.branch_id, out_items, round(total, 5));
  end if;
  return n;
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_stock_levels(p_branch text)
 RETURNS TABLE(item_id text, qty numeric, counted_at timestamp with time zone, counted_by text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select distinct on (item_id) item_id, qty, counted_at, counted_by
  from stock_counts where branch_id = p_branch order by item_id, counted_at desc;
$function$
;

CREATE OR REPLACE FUNCTION public.slick_stop_view()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  delete from platform_view where user_id = auth.uid();
$function$
;

CREATE OR REPLACE FUNCTION public.slick_sub_auto_invoice()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare cfg jsonb := (select data from platform_settings where id = 'billing'); days int; s record; n int := 0; r jsonb;
begin
  if coalesce((cfg->>'autoInvoice')::boolean, true) = false then return 0; end if;
  days := coalesce((cfg->>'invoiceDaysBefore')::int, 7);
  for s in select * from subscriptions where not complimentary and status <> 'cancelled'
             and (case when status = 'trial' then trial_ends_at else paid_until end) between now() - interval '60 days' and now() + make_interval(days => days) loop
    begin
      if exists (select 1 from sub_invoices where company_id = s.company_id and status = 'open') then continue; end if;
      r := slick_sub_make_invoice(s.company_id, 0, '[]'::jsonb, null, true);
      if r is not null and (r->>'auto')::boolean and (r->>'created_at')::timestamptz > now() - interval '1 minute' then n := n + 1; end if;
    exception when others then null;
    end;
  end loop;
  return n;
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_sub_device_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare lim int; used int;
begin
  if new.activated_at is null or (tg_op = 'UPDATE' and old.activated_at is not null) or coalesce(new.deleted, false) then return new; end if;
  if public.slick_sub_locked(new.company_id) then raise exception 'Your Skwyd Hub subscription is locked. Pay the open invoice to use your POS devices.'; end if;
  select pos_devices into lim from subscriptions where company_id = new.company_id and not complimentary;
  if lim is null then return new; end if;
  select count(*) into used from devices where company_id = new.company_id and id <> new.id and activated_at is not null and not coalesce(deleted, false);
  if used >= lim then
    raise exception 'Your plan includes % POS device%. Add more devices to your subscription to activate this one.', lim, case when lim = 1 then '' else 's' end;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_sub_locked(p_company text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((select not s.complimentary and (s.locked or s.status = 'cancelled' or
                     coalesce(case when s.status = 'trial' then s.trial_ends_at else s.paid_until end, '-infinity'::timestamptz)
                       + make_interval(days => coalesce(s.grace_days, (select (data->>'graceDays')::int from platform_settings where id = 'billing'), 7)) <= now())
                   from subscriptions s where s.company_id = p_company), false);
$function$
;

CREATE OR REPLACE FUNCTION public.slick_sub_make_invoice(p_company text, p_due_days integer DEFAULT 7, p_extra jsonb DEFAULT '[]'::jsonb, p_notes text DEFAULT NULL::text, p_auto boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s subscriptions; q jsonb; st timestamptz; en timestamptz; inv sub_invoices; extra jsonb := '[]'::jsonb; x jsonb; amt numeric; add numeric := 0;
begin
  select * into s from subscriptions where company_id = p_company;
  if s.company_id is null then raise exception 'This business has no subscription.'; end if;
  if s.complimentary then raise exception 'This business is free: it is never billed.'; end if;
  st := case when s.status = 'trial' then coalesce(s.trial_ends_at, now()) else s.paid_until end;
  if st is null or st < now() - interval '60 days' then st := now(); end if;
  select * into inv from sub_invoices where company_id = p_company and status <> 'void' and period_start = st limit 1;
  if inv.id is not null then return to_jsonb(inv); end if;
  en := st + case when s.cycle = 'yearly' then interval '1 year' else interval '1 month' end;
  q := slick_sub_quote(p_company);
  for x in select * from jsonb_array_elements(coalesce(p_extra, '[]'::jsonb)) loop
    amt := round(coalesce((x->>'amount')::numeric, 0), 2);
    if nullif(trim(x->>'name'), '') is null or amt = 0 then continue; end if;
    extra := extra || jsonb_build_object('id', 'extra', 'name', left(trim(x->>'name'), 120), 'unit', 'once', 'qty', 1, 'price', amt, 'amount', amt);
    add := add + amt;
  end loop;
  if (q->>'total')::numeric + add <= 0 and p_auto then return null; end if;
  insert into sub_invoices (company_id, period_start, period_end, cycle, lines, subtotal, discount, total, currency, due_at, notes, auto)
    values (p_company, st, en, s.cycle, (q->'lines') || extra, (q->>'subtotal')::numeric + add, (q->>'discount')::numeric,
            (q->>'total')::numeric + add, q->>'currency', greatest(st, now() + make_interval(days => greatest(coalesce(p_due_days, 0), 0))),
            nullif(trim(p_notes), ''), p_auto)
    returning * into inv;
  return to_jsonb(inv);
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_sub_order_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if public.slick_sub_locked(new.company_id) then
    raise exception 'This restaurant can''t take orders right now.';
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_sub_quote(p_company text, p_cycle text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s subscriptions; p sub_products; cyc text; qty numeric; price numeric; lines jsonb := '[]'::jsonb; sub numeric := 0; br int; disc numeric;
begin
  select * into s from subscriptions where company_id = p_company;
  if s.company_id is null then return null; end if;
  cyc := coalesce(p_cycle, s.cycle);
  select greatest(count(*), 1) into br from branches where company_id = p_company and coalesce(active, true);
  for p in select * from sub_products where active order by sort loop
    if not (p.required or p.id = any(s.modules) or (p.unit = 'warehouse' and coalesce(s.warehouses, 0) > 0)) then continue; end if;
    qty := case p.unit when 'device' then s.pos_devices when 'warehouse' then coalesce(s.warehouses, 0) when 'branch' then br else 1 end;
    price := coalesce((s.custom_prices->p.id->>cyc)::numeric, case when cyc = 'yearly' then p.yearly else p.monthly end);
    lines := lines || jsonb_build_object('id', p.id, 'name', p.name, 'unit', p.unit, 'qty', qty, 'price', price, 'amount', round(qty * price, 2));
    sub := sub + round(qty * price, 2);
  end loop;
  disc := round(sub * s.discount_pct / 100, 2);
  return jsonb_build_object('cycle', cyc, 'lines', lines, 'subtotal', sub, 'discount', disc, 'total', sub - disc,
                            'currency', coalesce((select data->>'currency' from platform_settings where id = 'billing'), 'USD'));
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_sub_state(p_company text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s subscriptions; cfg jsonb := (select data from platform_settings where id = 'billing');
        grace int; ends timestamptz; st text; lock_at timestamptz; used int; br int; owe numeric; nopen int;
begin
  select * into s from subscriptions where company_id = p_company;
  if s.company_id is null then return jsonb_build_object('state', 'none'); end if;
  grace := coalesce(s.grace_days, (cfg->>'graceDays')::int, 7);
  if s.complimentary then st := 'active';
  elsif s.locked or s.status = 'cancelled' then st := 'locked';
  else
    ends := case when s.status = 'trial' then s.trial_ends_at else s.paid_until end;
    lock_at := ends + make_interval(days => grace);
    st := case when ends is null then 'locked'
               when now() < ends then s.status
               when now() < lock_at then 'grace'
               else 'locked' end;
  end if;
  select count(*) into used from devices where company_id = p_company and activated_at is not null and not coalesce(deleted, false);
  select count(*) into br from branches where company_id = p_company and coalesce(active, true);
  select coalesce(sum(total), 0), count(*) into owe, nopen from sub_invoices where company_id = p_company and status = 'open';
  return jsonb_build_object(
    'state', st, 'status', s.status, 'complimentary', s.complimentary, 'cycle', s.cycle,
    'trialEndsAt', s.trial_ends_at, 'paidUntil', s.paid_until, 'lockAt', lock_at,
    'daysLeft', case when st in ('trial','active') and ends is not null then ceil(extract(epoch from ends - now()) / 86400)
                     when st = 'grace' then ceil(extract(epoch from lock_at - now()) / 86400) end,
    'posDevices', s.pos_devices, 'posUsed', used, 'warehouses', s.warehouses,
    'warehousesUsed', (select count(*) from warehouses w where w.company_id = p_company and not coalesce(w.deleted, false)), 'branches', br, 'modules', to_jsonb(s.modules),
    'owed', owe, 'openInvoices', nopen);
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_sub_warehouse_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare lim int; used int;
begin
  if coalesce(new.deleted, false) or (tg_op = 'UPDATE' and not coalesce(old.deleted, false)) then return new; end if;
  select warehouses into lim from subscriptions where company_id = new.company_id and not complimentary;
  if lim is null then return new; end if;
  select count(*) into used from warehouses where company_id = new.company_id and id <> new.id and not coalesce(deleted, false);
  if used >= lim then
    raise exception 'Your plan includes % warehouse%. Add more warehouses to your Skwyd Hub subscription to create this one.', lim, case when lim = 1 then '' else 's' end;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.slick_tax_inclusive()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((select (data->>'taxInclusive')::boolean from settings
                   where id = 'company' and company_id = coalesce(slick_company(), slick_default_company())), true)
$function$
;

CREATE OR REPLACE FUNCTION public.slick_view_company()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select v.company_id from platform_view v
  where v.user_id = auth.uid() and v.until > now() and exists (select 1 from platform_admins a where a.user_id = auth.uid());
$function$
;

CREATE OR REPLACE FUNCTION public.slick_wipe_branch_orders(p_branch text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare n integer;
begin
  if not exists (select 1 from staff where user_id = auth.uid() and role in ('owner','admin')) then
    raise exception 'Only the owner or an admin can delete a branch''s orders.';
  end if;
  if not exists (select 1 from branches where id = p_branch and company_id = slick_company()) then
    raise exception 'Branch not found.';
  end if;
  perform set_config('slick.reset', 'on', true);
  delete from orders where branch_id::text = p_branch;
  get diagnostics n = row_count;
  if to_regclass('public.shifts') is not null then delete from shifts where branch_id::text = p_branch; end if;
  if to_regclass('public.day_closes') is not null then delete from day_closes where branch_id::text = p_branch; end if;
  delete from branch_counters where branch_id = p_branch;
  return n;
end $function$
;

CREATE OR REPLACE FUNCTION public.staff_role()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case when public.slick_view_company() is not null then 'owner'
              when public.slick_sub_locked(public.slick_company()) then null
              else coalesce(
    public.staff_role_user(),
    (select 'cashier'::text from public.devices d
      where d.auth_uid = auth.uid() and d.activated_at is not null and coalesce(d.deleted, false) = false limit 1),
    (select 'cashier'::text where public.slick_device_id() is not null)
  ) end;
$function$
;

CREATE OR REPLACE FUNCTION public.staff_role_user()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ select role from staff where user_id = auth.uid() $function$
;

CREATE OR REPLACE FUNCTION public.touch()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$ begin new.updated_at = now(); return new; end $function$
;


-- ======================================================================
-- views
-- ======================================================================
create view public.slick_rt as
 SELECT id,
    topic
   FROM public.skwyd_rt;

create view public.slick_act_fails as
 SELECT at
   FROM public.skwyd_act_fails;


-- ======================================================================
-- indexes (not backing constraints)
-- ======================================================================
CREATE UNIQUE INDEX branches_brand_name ON public.branches USING btree (brand_id, name);
CREATE INDEX branches_company ON public.branches USING btree (company_id);
CREATE UNIQUE INDEX branches_company_code ON public.branches USING btree (company_id, code);
CREATE UNIQUE INDEX branches_uid_key ON public.branches USING btree (uid);
CREATE INDEX brands_company ON public.brands USING btree (company_id);
CREATE UNIQUE INDEX brands_company_name ON public.brands USING btree (company_id, name);
CREATE UNIQUE INDEX brands_slug_key ON public.brands USING btree (lower(slug)) WHERE (slug IS NOT NULL);
CREATE UNIQUE INDEX brands_uid_key ON public.brands USING btree (uid);
CREATE INDEX categories_brand_id_idx ON public.categories USING btree (brand_id);
CREATE INDEX categories_company ON public.categories USING btree (company_id);
CREATE UNIQUE INDEX categories_uid_key ON public.categories USING btree (uid);
CREATE INDEX charges_company ON public.charges USING btree (company_id);
CREATE UNIQUE INDEX charges_uid_key ON public.charges USING btree (uid);
CREATE INDEX chat_groups_company ON public.chat_groups USING btree (company_id);
CREATE INDEX chat_groups_direct ON public.chat_groups USING btree (company_id) WHERE (kind = 'direct'::text);
CREATE INDEX chat_messages_group_time ON public.chat_messages USING btree (group_id, created_at);
CREATE UNIQUE INDEX coupon_uses_once ON public.coupon_uses USING btree (company_id, coupon_id, order_id);
CREATE INDEX customers_company ON public.customers USING btree (company_id);
CREATE UNIQUE INDEX customers_company_web ON public.customers USING btree (company_id, web_customer_id);
CREATE UNIQUE INDEX customers_uid_key ON public.customers USING btree (uid);
CREATE INDEX day_closes_company ON public.day_closes USING btree (company_id);
CREATE UNIQUE INDEX day_closes_uid_key ON public.day_closes USING btree (uid);
CREATE INDEX delivery_zones_branch_id_idx ON public.delivery_zones USING btree (branch_id);
CREATE INDEX delivery_zones_company ON public.delivery_zones USING btree (company_id);
CREATE UNIQUE INDEX delivery_zones_uid_key ON public.delivery_zones USING btree (uid);
CREATE INDEX devices_branch_id_idx ON public.devices USING btree (branch_id);
CREATE INDEX devices_company ON public.devices USING btree (company_id);
CREATE UNIQUE INDEX devices_pending_code ON public.devices USING btree (code) WHERE ((code IS NOT NULL) AND (activated_at IS NULL) AND (NOT COALESCE(deleted, false)));
CREATE UNIQUE INDEX devices_uid_key ON public.devices USING btree (uid);
CREATE UNIQUE INDEX gift_card_codes_uid_key ON public.gift_card_codes USING btree (uid);
CREATE INDEX gift_card_ledger_code ON public.gift_card_ledger USING btree (company_id, code);
CREATE UNIQUE INDEX gift_card_ledger_once ON public.gift_card_ledger USING btree (company_id, code, order_id, kind) WHERE ((order_id IS NOT NULL) AND (kind = ANY (ARRAY['issue'::text, 'redeem'::text])));
CREATE INDEX house_account_txns_company ON public.house_account_txns USING btree (company_id);
CREATE INDEX house_account_txns_customer ON public.house_account_txns USING btree (customer_id, created_at DESC);
CREATE UNIQUE INDEX house_account_txns_uid_key ON public.house_account_txns USING btree (uid);
CREATE INDEX inventory_categories_company ON public.inventory_categories USING btree (company_id);
CREATE UNIQUE INDEX inventory_categories_uid_key ON public.inventory_categories USING btree (uid);
CREATE INDEX inventory_docs_company ON public.inventory_docs USING btree (company_id);
CREATE INDEX inventory_docs_kind ON public.inventory_docs USING btree (kind, created_at DESC);
CREATE UNIQUE INDEX inventory_docs_uid_key ON public.inventory_docs USING btree (uid);
CREATE INDEX inventory_items_company ON public.inventory_items USING btree (company_id);
CREATE UNIQUE INDEX inventory_items_company_sku ON public.inventory_items USING btree (company_id, sku);
CREATE UNIQUE INDEX inventory_items_uid_key ON public.inventory_items USING btree (uid);
CREATE INDEX loyalty_ledger_cust ON public.loyalty_ledger USING btree (customer_id);
CREATE UNIQUE INDEX loyalty_ledger_one_earn ON public.loyalty_ledger USING btree (order_id, kind) WHERE (kind = ANY (ARRAY['earn'::text, 'reverse'::text]));
CREATE INDEX loyalty_rewards_cust ON public.loyalty_rewards USING btree (customer_id);
CREATE UNIQUE INDEX loyalty_rewards_uid_key ON public.loyalty_rewards USING btree (uid);
CREATE INDEX modifier_options_company ON public.modifier_options USING btree (company_id);
CREATE INDEX modifier_options_mod ON public.modifier_options USING btree (modifier_id);
CREATE UNIQUE INDEX modifier_options_uid_key ON public.modifier_options USING btree (uid);
CREATE INDEX modifiers_company ON public.modifiers USING btree (company_id);
CREATE UNIQUE INDEX modifiers_uid_key ON public.modifiers USING btree (uid);
CREATE INDEX order_sources_company ON public.order_sources USING btree (company_id);
CREATE UNIQUE INDEX order_sources_uid_key ON public.order_sources USING btree (uid);
CREATE INDEX order_transactions_company ON public.order_transactions USING btree (company_id);
CREATE UNIQUE INDEX order_transactions_consumed_once ON public.order_transactions USING btree (order_id) WHERE (kind = 'consumption'::text);
CREATE INDEX order_transactions_recent ON public.order_transactions USING btree (created_at DESC);
CREATE UNIQUE INDEX order_transactions_uid_key ON public.order_transactions USING btree (uid);
CREATE INDEX orders_branch_created ON public.orders USING btree (branch_id, created_at DESC);
CREATE UNIQUE INDEX orders_branch_invoice_no ON public.orders USING btree (branch_id, invoice_no) WHERE (invoice_no IS NOT NULL);
CREATE UNIQUE INDEX orders_branch_return_no ON public.orders USING btree (branch_id, return_no) WHERE (return_no IS NOT NULL);
CREATE INDEX orders_branch_status ON public.orders USING btree (branch_id, status);
CREATE UNIQUE INDEX orders_brand_ref ON public.orders USING btree (brand_id, ref);
CREATE INDEX orders_company ON public.orders USING btree (company_id);
CREATE INDEX orders_created ON public.orders USING btree (created_at DESC);
CREATE INDEX orders_customer ON public.orders USING btree (customer_id, created_at DESC);
CREATE INDEX orders_device_id_idx ON public.orders USING btree (device_id);
CREATE INDEX orders_shift_id_idx ON public.orders USING btree (shift_id);
CREATE UNIQUE INDEX orders_track_token_uq ON public.orders USING btree (track_token);
CREATE UNIQUE INDEX orders_uid_key ON public.orders USING btree (uid);
CREATE INDEX orders_zone_id_idx ON public.orders USING btree (zone_id);
CREATE INDEX payment_methods_company ON public.payment_methods USING btree (company_id);
CREATE UNIQUE INDEX payment_methods_uid_key ON public.payment_methods USING btree (uid);
CREATE INDEX platform_view_company_id_idx ON public.platform_view USING btree (company_id);
CREATE INDEX products_brand_id_idx ON public.products USING btree (brand_id);
CREATE INDEX products_category_id_idx ON public.products USING btree (category_id);
CREATE INDEX products_company ON public.products USING btree (company_id);
CREATE UNIQUE INDEX products_company_sku ON public.products USING btree (company_id, sku);
CREATE UNIQUE INDEX products_uid_key ON public.products USING btree (uid);
CREATE INDEX roles_company ON public.roles USING btree (company_id);
CREATE UNIQUE INDEX roles_uid_key ON public.roles USING btree (uid);
CREATE INDEX settings_company ON public.settings USING btree (company_id);
CREATE INDEX shifts_branch_id_idx ON public.shifts USING btree (branch_id);
CREATE INDEX shifts_company ON public.shifts USING btree (company_id);
CREATE INDEX shifts_device_id_idx ON public.shifts USING btree (device_id);
CREATE UNIQUE INDEX shifts_uid_key ON public.shifts USING btree (uid);
CREATE INDEX staff_branch_id_idx ON public.staff USING btree (branch_id);
CREATE INDEX staff_company ON public.staff USING btree (company_id);
CREATE INDEX staff_documents_co ON public.staff_documents USING btree (company_id, employee_id);
CREATE INDEX staff_requests_co ON public.staff_requests USING btree (company_id, status);
CREATE INDEX staff_shifts_day ON public.staff_shifts USING btree (company_id, day);
CREATE UNIQUE INDEX staff_users_app_uid_uq ON public.staff_users USING btree (app_uid) WHERE (app_uid IS NOT NULL);
CREATE INDEX staff_users_company ON public.staff_users USING btree (company_id);
CREATE INDEX staff_users_role_id_idx ON public.staff_users USING btree (role_id);
CREATE UNIQUE INDEX staff_users_uid_key ON public.staff_users USING btree (uid);
CREATE UNIQUE INDEX staff_users_username_uq ON public.staff_users USING btree (lower(username)) WHERE ((username IS NOT NULL) AND (COALESCE(deleted, false) = false));
CREATE INDEX stock_counts_company ON public.stock_counts USING btree (company_id);
CREATE INDEX stock_counts_item_id_idx ON public.stock_counts USING btree (item_id);
CREATE INDEX stock_counts_latest ON public.stock_counts USING btree (branch_id, item_id, counted_at DESC);
CREATE INDEX sub_invoices_company ON public.sub_invoices USING btree (company_id, created_at DESC);
CREATE INDEX suppliers_company ON public.suppliers USING btree (company_id);
CREATE UNIQUE INDEX suppliers_uid_key ON public.suppliers USING btree (uid);
CREATE INDEX tax_groups_company ON public.tax_groups USING btree (company_id);
CREATE UNIQUE INDEX tax_groups_uid_key ON public.tax_groups USING btree (uid);
CREATE INDEX taxes_company ON public.taxes USING btree (company_id);
CREATE UNIQUE INDEX taxes_uid_key ON public.taxes USING btree (uid);
CREATE INDEX variant_sets_company ON public.variant_sets USING btree (company_id);
CREATE UNIQUE INDEX variant_sets_uid_key ON public.variant_sets USING btree (uid);
CREATE INDEX warehouses_company ON public.warehouses USING btree (company_id);
CREATE UNIQUE INDEX warehouses_uid_key ON public.warehouses USING btree (uid);

-- ======================================================================
-- triggers
-- ======================================================================
CREATE TRIGGER slick_signup_company AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.slick_signup_company();

CREATE TRIGGER slick_signup_prepare BEFORE INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.slick_signup_prepare();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.branches FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER skwyd_ring AFTER INSERT OR DELETE OR UPDATE ON public.branches FOR EACH STATEMENT EXECUTE FUNCTION public.skwyd_ring();

CREATE TRIGGER touch_branches BEFORE UPDATE ON public.branches FOR EACH ROW EXECUTE FUNCTION public.touch();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.brands FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER skwyd_ring AFTER INSERT OR DELETE OR UPDATE ON public.brands FOR EACH STATEMENT EXECUTE FUNCTION public.skwyd_ring();

CREATE TRIGGER touch_brands BEFORE UPDATE ON public.brands FOR EACH ROW EXECUTE FUNCTION public.touch();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.categories FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER skwyd_ring AFTER INSERT OR DELETE OR UPDATE ON public.categories FOR EACH STATEMENT EXECUTE FUNCTION public.skwyd_ring();

CREATE TRIGGER touch_categories BEFORE UPDATE ON public.categories FOR EACH ROW EXECUTE FUNCTION public.touch();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.charges FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER skwyd_charge_zone_fees AFTER UPDATE OF deleted, active, value, type ON public.charges FOR EACH ROW EXECUTE FUNCTION public.skwyd_charge_zone_fees();

CREATE TRIGGER skwyd_ring AFTER INSERT OR DELETE OR UPDATE ON public.charges FOR EACH STATEMENT EXECUTE FUNCTION public.skwyd_ring();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.chat_groups FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER touch_chat_groups BEFORE UPDATE ON public.chat_groups FOR EACH ROW EXECUTE FUNCTION public.touch();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.chat_messages FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER touch_chat_messages BEFORE UPDATE ON public.chat_messages FOR EACH ROW EXECUTE FUNCTION public.touch();

CREATE TRIGGER skwyd_company_sync AFTER INSERT OR UPDATE OF name, account_no, category, subcategory, country, currency ON public.companies FOR EACH ROW EXECUTE FUNCTION public.skwyd_company_to_settings();

CREATE TRIGGER touch_companies BEFORE UPDATE ON public.companies FOR EACH ROW EXECUTE FUNCTION public.touch();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.customers FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.day_closes FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER skwyd_ring AFTER INSERT OR DELETE OR UPDATE ON public.day_closes FOR EACH STATEMENT EXECUTE FUNCTION public.skwyd_ring();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.delivery_zones FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER touch_delivery_zones BEFORE UPDATE ON public.delivery_zones FOR EACH ROW EXECUTE FUNCTION public.touch();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.devices FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER b_slick_sub_devices BEFORE INSERT OR UPDATE OF activated_at ON public.devices FOR EACH ROW EXECUTE FUNCTION public.slick_sub_device_guard();

CREATE TRIGGER skwyd_ring AFTER INSERT OR DELETE OR UPDATE ON public.devices FOR EACH STATEMENT EXECUTE FUNCTION public.skwyd_ring();

CREATE TRIGGER touch_devices BEFORE UPDATE ON public.devices FOR EACH ROW EXECUTE FUNCTION public.touch();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.house_account_txns FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.inventory_categories FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.inventory_docs FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER skwyd_inv_doc_ref BEFORE INSERT OR UPDATE ON public.inventory_docs FOR EACH ROW EXECUTE FUNCTION public.skwyd_inv_doc_ref();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.inventory_items FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER touch_inventory_items BEFORE UPDATE ON public.inventory_items FOR EACH ROW EXECUTE FUNCTION public.touch();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.kb_articles FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER touch_kb_articles BEFORE UPDATE ON public.kb_articles FOR EACH ROW EXECUTE FUNCTION public.touch();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.kb_reads FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.modifier_options FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER skwyd_ring AFTER INSERT OR DELETE OR UPDATE ON public.modifier_options FOR EACH STATEMENT EXECUTE FUNCTION public.skwyd_ring();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.modifiers FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER skwyd_ring AFTER INSERT OR DELETE OR UPDATE ON public.modifiers FOR EACH STATEMENT EXECUTE FUNCTION public.skwyd_ring();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.order_sources FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER skwyd_rename_source AFTER UPDATE OF name ON public.order_sources FOR EACH ROW EXECUTE FUNCTION public.skwyd_rename_lookup();

CREATE TRIGGER skwyd_ring AFTER INSERT OR DELETE OR UPDATE ON public.order_sources FOR EACH STATEMENT EXECUTE FUNCTION public.skwyd_ring();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.order_transactions FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER a0_skwyd_order_type_fast BEFORE INSERT OR UPDATE OF type ON public.orders FOR EACH ROW EXECUTE FUNCTION public.skwyd_order_type_fast();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.orders FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER a_skwyd_order_check BEFORE INSERT OR UPDATE OF branch_id, brand_id, zone_id, items ON public.orders FOR EACH ROW EXECUTE FUNCTION public.skwyd_order_check();

CREATE TRIGGER a_skwyd_web_route BEFORE INSERT ON public.orders FOR EACH ROW EXECUTE FUNCTION public.skwyd_web_route();

CREATE TRIGGER b_slick_sub_guard BEFORE INSERT ON public.orders FOR EACH ROW EXECUTE FUNCTION public.slick_sub_order_guard();

CREATE TRIGGER skwyd_coupon_release AFTER UPDATE OF status ON public.orders FOR EACH ROW EXECUTE FUNCTION public.skwyd_coupon_release();

CREATE TRIGGER skwyd_keep_numbered_orders BEFORE DELETE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.skwyd_keep_numbered_orders();

CREATE TRIGGER skwyd_loyalty AFTER INSERT OR UPDATE OF status, payment, customer_id ON public.orders FOR EACH ROW EXECUTE FUNCTION public.skwyd_loyalty_order();

CREATE TRIGGER skwyd_order_customer BEFORE INSERT OR UPDATE OF phone, customer_name, address ON public.orders FOR EACH ROW EXECUTE FUNCTION public.skwyd_order_customer();

CREATE TRIGGER skwyd_order_no BEFORE INSERT ON public.orders FOR EACH ROW EXECUTE FUNCTION public.skwyd_order_no();

CREATE TRIGGER skwyd_order_numbers BEFORE INSERT OR UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.skwyd_order_numbers();

CREATE TRIGGER skwyd_order_numbers_za_declined BEFORE INSERT OR UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.skwyd_declined_no_numbers();

CREATE TRIGGER skwyd_order_numbers_zb BEFORE INSERT OR UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.skwyd_branch_numbers();

CREATE TRIGGER skwyd_order_stock AFTER INSERT OR UPDATE OF status ON public.orders FOR EACH ROW EXECUTE FUNCTION public.skwyd_order_stock();

CREATE TRIGGER skwyd_order_tax BEFORE INSERT OR UPDATE OF items, discount ON public.orders FOR EACH ROW EXECUTE FUNCTION public.skwyd_order_tax();

CREATE TRIGGER skwyd_order_times BEFORE INSERT OR UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.skwyd_order_times();

CREATE TRIGGER skwyd_order_void BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.skwyd_order_void();

CREATE TRIGGER skwyd_ring AFTER INSERT OR DELETE OR UPDATE ON public.orders FOR EACH STATEMENT EXECUTE FUNCTION public.skwyd_ring();

CREATE TRIGGER skwyd_undelete_customer AFTER INSERT ON public.orders FOR EACH ROW EXECUTE FUNCTION public.skwyd_undelete_customer();

CREATE TRIGGER touch_orders BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.touch();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.payment_methods FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER skwyd_rename_payment AFTER UPDATE OF name ON public.payment_methods FOR EACH ROW EXECUTE FUNCTION public.skwyd_rename_lookup();

CREATE TRIGGER skwyd_ring AFTER INSERT OR DELETE OR UPDATE ON public.payment_methods FOR EACH STATEMENT EXECUTE FUNCTION public.skwyd_ring();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.products FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER skwyd_ring AFTER INSERT OR DELETE OR UPDATE ON public.products FOR EACH STATEMENT EXECUTE FUNCTION public.skwyd_ring();

CREATE TRIGGER touch_products BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.touch();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.roles FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER skwyd_ring AFTER INSERT OR DELETE OR UPDATE ON public.roles FOR EACH STATEMENT EXECUTE FUNCTION public.skwyd_ring();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.settings FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER b_slick_company_locks BEFORE UPDATE ON public.settings FOR EACH ROW EXECUTE FUNCTION public.slick_company_locks();

CREATE TRIGGER skwyd_company_guard BEFORE UPDATE ON public.settings FOR EACH ROW EXECUTE FUNCTION public.skwyd_company_guard();

CREATE TRIGGER skwyd_ring AFTER INSERT OR DELETE OR UPDATE ON public.settings FOR EACH STATEMENT EXECUTE FUNCTION public.skwyd_ring();

CREATE TRIGGER touch_settings BEFORE UPDATE ON public.settings FOR EACH ROW EXECUTE FUNCTION public.touch();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.shifts FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER skwyd_ring AFTER INSERT OR DELETE OR UPDATE ON public.shifts FOR EACH STATEMENT EXECUTE FUNCTION public.skwyd_ring();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.staff FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.staff_documents FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER touch_staff_documents BEFORE UPDATE ON public.staff_documents FOR EACH ROW EXECUTE FUNCTION public.touch();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.staff_requests FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER touch_staff_requests BEFORE UPDATE ON public.staff_requests FOR EACH ROW EXECUTE FUNCTION public.touch();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.staff_shifts FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER touch_staff_shifts BEFORE UPDATE ON public.staff_shifts FOR EACH ROW EXECUTE FUNCTION public.touch();

CREATE TRIGGER a1_skwyd_lock_user_id BEFORE INSERT OR UPDATE OF user_id ON public.staff_users FOR EACH ROW EXECUTE FUNCTION public.skwyd_lock_user_id();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.staff_users FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER skwyd_ring AFTER INSERT OR DELETE OR UPDATE ON public.staff_users FOR EACH STATEMENT EXECUTE FUNCTION public.skwyd_ring();

CREATE TRIGGER skwyd_sync_staff AFTER UPDATE ON public.staff_users FOR EACH ROW EXECUTE FUNCTION public.skwyd_sync_staff();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.stock_counts FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER touch_subscriptions BEFORE UPDATE ON public.subscriptions FOR EACH ROW EXECUTE FUNCTION public.touch();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.suppliers FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER touch_tasks BEFORE UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.touch();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.tax_groups FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER skwyd_ring AFTER INSERT OR DELETE OR UPDATE ON public.tax_groups FOR EACH STATEMENT EXECUTE FUNCTION public.skwyd_ring();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.taxes FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER skwyd_ring AFTER INSERT OR DELETE OR UPDATE ON public.taxes FOR EACH STATEMENT EXECUTE FUNCTION public.skwyd_ring();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.variant_sets FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER a_skwyd_company BEFORE INSERT OR UPDATE OF company_id ON public.warehouses FOR EACH ROW EXECUTE FUNCTION public.skwyd_fill_company();

CREATE TRIGGER b_slick_sub_warehouses BEFORE INSERT OR UPDATE OF deleted ON public.warehouses FOR EACH ROW EXECUTE FUNCTION public.slick_sub_warehouse_guard();

CREATE TRIGGER skwyd_web_customer_sync AFTER INSERT OR UPDATE ON public.web_customers FOR EACH ROW EXECUTE FUNCTION public.skwyd_sync_web_customer();


-- ======================================================================
-- row level security
-- ======================================================================
alter table public.branch_counters enable row level security;
alter table public.branches enable row level security;
alter table public.brand_counters enable row level security;
alter table public.brands enable row level security;
alter table public.categories enable row level security;
alter table public.charges enable row level security;
alter table public.chat_groups enable row level security;
alter table public.chat_messages enable row level security;
alter table public.companies enable row level security;
alter table public.coupon_uses enable row level security;
alter table public.customers enable row level security;
alter table public.day_closes enable row level security;
alter table public.delivery_zones enable row level security;
alter table public.devices enable row level security;
alter table public.gift_card_codes enable row level security;
alter table public.gift_card_ledger enable row level security;
alter table public.house_account_txns enable row level security;
alter table public.inventory_categories enable row level security;
alter table public.inventory_docs enable row level security;
alter table public.inventory_items enable row level security;
alter table public.kb_articles enable row level security;
alter table public.kb_reads enable row level security;
alter table public.loyalty_ledger enable row level security;
alter table public.loyalty_rewards enable row level security;
alter table public.modifier_options enable row level security;
alter table public.modifiers enable row level security;
alter table public.order_sources enable row level security;
alter table public.order_transactions enable row level security;
alter table public.orders enable row level security;
alter table public.payment_methods enable row level security;
alter table public.platform_admins enable row level security;
alter table public.platform_settings enable row level security;
alter table public.platform_view enable row level security;
alter table public.products enable row level security;
alter table public.roles enable row level security;
alter table public.settings enable row level security;
alter table public.shifts enable row level security;
alter table public.skwyd_act_fails enable row level security;
alter table public.skwyd_rt enable row level security;
alter table public.staff enable row level security;
alter table public.staff_documents enable row level security;
alter table public.staff_requests enable row level security;
alter table public.staff_shifts enable row level security;
alter table public.staff_users enable row level security;
alter table public.stock_counts enable row level security;
alter table public.sub_invoices enable row level security;
alter table public.sub_products enable row level security;
alter table public.subscriptions enable row level security;
alter table public.suppliers enable row level security;
alter table public.tasks enable row level security;
alter table public.tax_groups enable row level security;
alter table public.taxes enable row level security;
alter table public.variant_sets enable row level security;
alter table public.warehouses enable row level security;
alter table public.web_customers enable row level security;

-- ======================================================================
-- policies
-- ======================================================================
create policy "add branches" on public.branches as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "delete branches" on public.branches as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "edit branches" on public.branches as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])))
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "own company only" on public.branches as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read branches" on public.branches as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR active));

create policy "add brands" on public.brands as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "delete brands" on public.brands as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "edit brands" on public.brands as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])))
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "own company only" on public.brands as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read brands" on public.brands as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR (( SELECT public.staff_role() AS staff_role) IS NOT NULL) OR (active AND (NOT deleted))));

create policy "add categories" on public.categories as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "delete categories" on public.categories as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "edit categories" on public.categories as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])))
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "own company only" on public.categories as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read categories" on public.categories as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR (NOT deleted)));

create policy "add charges" on public.charges as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "delete charges" on public.charges as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "edit charges" on public.charges as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])))
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "own company only" on public.charges as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read charges" on public.charges as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR (( SELECT public.staff_role() AS staff_role) IS NOT NULL)));

create policy "add chat_groups" on public.chat_groups as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "delete chat_groups" on public.chat_groups as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "edit chat_groups" on public.chat_groups as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) IS NOT NULL))
  with check ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "own company only" on public.chat_groups as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read chat_groups" on public.chat_groups as permissive for select to public
  using ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "add chat_messages" on public.chat_messages as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "delete chat_messages" on public.chat_messages as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "edit chat_messages" on public.chat_messages as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) IS NOT NULL))
  with check ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "own company only" on public.chat_messages as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read chat_messages" on public.chat_messages as permissive for select to public
  using ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "owner edits own company" on public.companies as permissive for update to public
  using (((id = ( SELECT public.skwyd_company() AS skwyd_company)) AND (( SELECT public.staff_role() AS staff_role) = 'owner'::text)))
  with check ((id = ( SELECT public.skwyd_company() AS skwyd_company)));

create policy "staff read own company" on public.companies as permissive for select to public
  using ((id = ( SELECT public.skwyd_company() AS skwyd_company)));

create policy "staff read coupon uses" on public.coupon_uses as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) IS NOT NULL) AND (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "admin delete customers" on public.customers as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "own company only" on public.customers as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "staff add customers" on public.customers as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "staff edit customers" on public.customers as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) IS NOT NULL))
  with check ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "staff read customers" on public.customers as permissive for select to public
  using ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "add day_closes" on public.day_closes as permissive for insert to public
  with check (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR (( SELECT public.staff_role() AS staff_role) IS NOT NULL)));

create policy "delete day_closes" on public.day_closes as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "edit day_closes" on public.day_closes as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])))
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "own company only" on public.day_closes as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read day_closes" on public.day_closes as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR (( SELECT public.staff_role() AS staff_role) IS NOT NULL)));

create policy "add delivery_zones" on public.delivery_zones as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "delete delivery_zones" on public.delivery_zones as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "edit delivery_zones" on public.delivery_zones as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])))
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "own company only" on public.delivery_zones as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read delivery_zones" on public.delivery_zones as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR (active AND (NOT deleted))));

create policy "add devices" on public.devices as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "delete devices" on public.devices as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "edit devices" on public.devices as permissive for update to public
  using (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR ((id = ( SELECT public.skwyd_device_id() AS skwyd_device_id)) OR (auth_uid = ( SELECT auth.uid() AS uid)))))
  with check (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR ((id = ( SELECT public.skwyd_device_id() AS skwyd_device_id)) OR (auth_uid = ( SELECT auth.uid() AS uid)))));

create policy "own company only" on public.devices as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read devices" on public.devices as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR (( SELECT public.staff_role() AS staff_role) IS NOT NULL)));

create policy "staff read gift codes" on public.gift_card_codes as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) IS NOT NULL) AND (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "staff read gift ledger" on public.gift_card_ledger as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) IS NOT NULL) AND (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "admin delete house txns" on public.house_account_txns as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "admin edit house txns" on public.house_account_txns as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])))
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "own company only" on public.house_account_txns as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "staff add house txns" on public.house_account_txns as permissive for insert to public
  with check (((( SELECT public.staff_role() AS staff_role) IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM public.customers c
  WHERE (c.id = house_account_txns.customer_id)))));

create policy "staff read house txns" on public.house_account_txns as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM public.customers c
  WHERE (c.id = house_account_txns.customer_id)))));

create policy "add inventory_categories" on public.inventory_categories as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "delete inventory_categories" on public.inventory_categories as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "edit inventory_categories" on public.inventory_categories as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])))
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "own company only" on public.inventory_categories as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read inventory_categories" on public.inventory_categories as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR (( SELECT public.staff_role() AS staff_role) IS NOT NULL)));

create policy "admin delete inv docs" on public.inventory_docs as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "own company only" on public.inventory_docs as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "staff add inv docs" on public.inventory_docs as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "staff edit inv docs" on public.inventory_docs as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) IS NOT NULL))
  with check ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "staff read inv docs" on public.inventory_docs as permissive for select to public
  using ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "add inventory_items" on public.inventory_items as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "delete inventory_items" on public.inventory_items as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "edit inventory_items" on public.inventory_items as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])))
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "own company only" on public.inventory_items as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read inventory_items" on public.inventory_items as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR (( SELECT public.staff_role() AS staff_role) IS NOT NULL)));

create policy "add kb_articles" on public.kb_articles as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "delete kb_articles" on public.kb_articles as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "edit kb_articles" on public.kb_articles as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) IS NOT NULL))
  with check ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "own company only" on public.kb_articles as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read kb_articles" on public.kb_articles as permissive for select to public
  using ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "own company only" on public.kb_reads as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "staff read kb_reads" on public.kb_reads as permissive for select to public
  using ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "staff read ledger" on public.loyalty_ledger as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) IS NOT NULL) AND (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "staff read rewards" on public.loyalty_rewards as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) IS NOT NULL) AND (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "add modifier_options" on public.modifier_options as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "delete modifier_options" on public.modifier_options as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "edit modifier_options" on public.modifier_options as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])))
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "own company only" on public.modifier_options as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read modifier_options" on public.modifier_options as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR ((active AND (NOT deleted)) OR (( SELECT public.staff_role() AS staff_role) IS NOT NULL))));

create policy "add modifiers" on public.modifiers as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "delete modifiers" on public.modifiers as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "edit modifiers" on public.modifiers as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])))
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "own company only" on public.modifiers as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read modifiers" on public.modifiers as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR ((NOT deleted) OR (( SELECT public.staff_role() AS staff_role) IS NOT NULL))));

create policy "add order_sources" on public.order_sources as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "delete order_sources" on public.order_sources as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "edit order_sources" on public.order_sources as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])))
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "own company only" on public.order_sources as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read order_sources" on public.order_sources as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR (( SELECT public.staff_role() AS staff_role) IS NOT NULL)));

create policy "own company only" on public.order_transactions as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "staff read order tx" on public.order_transactions as permissive for select to public
  using ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "add orders" on public.orders as permissive for insert to public
  with check (((( SELECT public.staff_role() AS staff_role) IS NOT NULL) OR ((CURRENT_USER = 'anon'::name) AND ((channel = 'online'::text) AND (status = ANY (ARRAY['pending'::text, 'review'::text])) AND (customer_user_id IS NULL) AND (refund_of IS NULL) AND (payment IS NULL))) OR ((CURRENT_USER = 'authenticated'::name) AND ((channel = 'online'::text) AND (status = ANY (ARRAY['pending'::text, 'review'::text])) AND (customer_user_id = ( SELECT auth.uid() AS uid))))));

create policy "delete orders" on public.orders as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "edit orders" on public.orders as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) IS NOT NULL))
  with check ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "own company only" on public.orders as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read orders" on public.orders as permissive for select to public
  using ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "add payment_methods" on public.payment_methods as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "delete payment_methods" on public.payment_methods as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "edit payment_methods" on public.payment_methods as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])))
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "own company only" on public.payment_methods as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read payment_methods" on public.payment_methods as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR (( SELECT public.staff_role() AS staff_role) IS NOT NULL)));

create policy "add products" on public.products as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "delete products" on public.products as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "edit products" on public.products as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])))
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "own company only" on public.products as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read products" on public.products as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR (active AND (NOT deleted))));

create policy "add roles" on public.roles as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "delete roles" on public.roles as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "edit roles" on public.roles as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])))
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "own company only" on public.roles as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read roles" on public.roles as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR (( SELECT public.staff_role() AS staff_role) IS NOT NULL)));

create policy "add settings" on public.settings as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "delete settings" on public.settings as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "edit settings" on public.settings as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])))
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "own company only" on public.settings as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read settings" on public.settings as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR (( SELECT public.staff_role() AS staff_role) IS NOT NULL) OR (id ~~ 'online%'::text)));

create policy "add shifts" on public.shifts as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "delete shifts" on public.shifts as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "edit shifts" on public.shifts as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) IS NOT NULL))
  with check ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "own company only" on public.shifts as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read shifts" on public.shifts as permissive for select to public
  using ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "add staff" on public.staff as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) = 'owner'::text));

create policy "delete staff" on public.staff as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = 'owner'::text));

create policy "edit staff" on public.staff as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) = 'owner'::text))
  with check ((( SELECT public.staff_role() AS staff_role) = 'owner'::text));

create policy "own company only" on public.staff as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read staff" on public.staff as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) = 'owner'::text) OR (( SELECT public.staff_role() AS staff_role) IS NOT NULL)));

create policy "admin all staff_documents" on public.staff_documents as permissive for all to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])))
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "own company only" on public.staff_documents as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "add staff_requests" on public.staff_requests as permissive for insert to public
  with check (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR ((( SELECT public.staff_role() AS staff_role) IS NOT NULL) AND (status = 'pending'::text))));

create policy "delete staff_requests" on public.staff_requests as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "edit staff_requests" on public.staff_requests as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])))
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "own company only" on public.staff_requests as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read staff_requests" on public.staff_requests as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR (( SELECT public.staff_role() AS staff_role) IS NOT NULL)));

create policy "add staff_shifts" on public.staff_shifts as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "delete staff_shifts" on public.staff_shifts as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "edit staff_shifts" on public.staff_shifts as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])))
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "own company only" on public.staff_shifts as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read staff_shifts" on public.staff_shifts as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR ((( SELECT public.staff_role() AS staff_role) IS NOT NULL) AND published AND (NOT deleted))));

create policy "add staff_users" on public.staff_users as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "delete staff_users" on public.staff_users as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "edit staff_users" on public.staff_users as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])))
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "own company only" on public.staff_users as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read staff_users" on public.staff_users as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR (( SELECT public.staff_role() AS staff_role) IS NOT NULL)));

create policy "add stock_counts" on public.stock_counts as permissive for insert to public
  with check (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR (( SELECT public.staff_role() AS staff_role) IS NOT NULL)));

create policy "delete stock_counts" on public.stock_counts as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "edit stock_counts" on public.stock_counts as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])))
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "own company only" on public.stock_counts as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read stock_counts" on public.stock_counts as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR (( SELECT public.staff_role() AS staff_role) IS NOT NULL)));

create policy "anyone reads the price list" on public.sub_products as permissive for select to public
  using (active);

create policy "add suppliers" on public.suppliers as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "delete suppliers" on public.suppliers as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "edit suppliers" on public.suppliers as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])))
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "own company only" on public.suppliers as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read suppliers" on public.suppliers as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR (( SELECT public.staff_role() AS staff_role) IS NOT NULL)));

create policy "add tasks" on public.tasks as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "delete tasks" on public.tasks as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "edit tasks" on public.tasks as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) IS NOT NULL))
  with check ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "own company only" on public.tasks as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read tasks" on public.tasks as permissive for select to public
  using ((( SELECT public.staff_role() AS staff_role) IS NOT NULL));

create policy "add tax_groups" on public.tax_groups as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "delete tax_groups" on public.tax_groups as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "edit tax_groups" on public.tax_groups as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])))
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "own company only" on public.tax_groups as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read tax_groups" on public.tax_groups as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR (( SELECT public.staff_role() AS staff_role) IS NOT NULL) OR ((CURRENT_USER = 'anon'::name) AND (NOT deleted)) OR ((CURRENT_USER = 'authenticated'::name) AND (NOT deleted))));

create policy "add taxes" on public.taxes as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "delete taxes" on public.taxes as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "edit taxes" on public.taxes as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])))
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "own company only" on public.taxes as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read taxes" on public.taxes as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR (( SELECT public.staff_role() AS staff_role) IS NOT NULL) OR ((CURRENT_USER = 'anon'::name) AND (NOT deleted)) OR ((CURRENT_USER = 'authenticated'::name) AND (NOT deleted))));

create policy "add variant_sets" on public.variant_sets as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "delete variant_sets" on public.variant_sets as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "edit variant_sets" on public.variant_sets as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])))
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "own company only" on public.variant_sets as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read variant_sets" on public.variant_sets as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR ((NOT deleted) OR (( SELECT public.staff_role() AS staff_role) IS NOT NULL))));

create policy "add warehouses" on public.warehouses as permissive for insert to public
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "delete warehouses" on public.warehouses as permissive for delete to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "edit warehouses" on public.warehouses as permissive for update to public
  using ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])))
  with check ((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])));

create policy "own company only" on public.warehouses as restrictive for all to public
  using (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))))
  with check (((( SELECT public.skwyd_company() AS skwyd_company) IS NULL) OR (company_id = ( SELECT public.skwyd_company() AS skwyd_company))));

create policy "read warehouses" on public.warehouses as permissive for select to public
  using (((( SELECT public.staff_role() AS staff_role) = ANY (ARRAY['owner'::text, 'admin'::text])) OR (( SELECT public.staff_role() AS staff_role) IS NOT NULL)));

create policy "add web_customers" on public.web_customers as permissive for insert to public
  with check ((id = ( SELECT auth.uid() AS uid)));

create policy "edit web_customers" on public.web_customers as permissive for update to public
  using ((id = ( SELECT auth.uid() AS uid)))
  with check ((id = ( SELECT auth.uid() AS uid)));

create policy "read web_customers" on public.web_customers as permissive for select to public
  using ((((( SELECT public.staff_role() AS staff_role) IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM public.customers c
  WHERE ((c.web_customer_id = web_customers.id) AND (c.company_id = ( SELECT public.skwyd_company() AS skwyd_company)))))) OR (id = ( SELECT auth.uid() AS uid))));


-- ======================================================================
-- grants on tables, views and sequences
-- ======================================================================
revoke all on table public.branch_counters from public, anon, authenticated, service_role;
grant all on table public.branch_counters to anon;
grant all on table public.branch_counters to authenticated;
grant all on table public.branch_counters to service_role;
revoke all on table public.branches from public, anon, authenticated, service_role;
grant all on table public.branches to anon;
grant all on table public.branches to authenticated;
grant all on table public.branches to service_role;
revoke all on table public.brand_counters from public, anon, authenticated, service_role;
grant all on table public.brand_counters to anon;
grant all on table public.brand_counters to authenticated;
grant all on table public.brand_counters to service_role;
revoke all on table public.brands from public, anon, authenticated, service_role;
grant all on table public.brands to anon;
grant all on table public.brands to authenticated;
grant all on table public.brands to service_role;
revoke all on table public.categories from public, anon, authenticated, service_role;
grant all on table public.categories to anon;
grant all on table public.categories to authenticated;
grant all on table public.categories to service_role;
revoke all on table public.charges from public, anon, authenticated, service_role;
grant all on table public.charges to anon;
grant all on table public.charges to authenticated;
grant all on table public.charges to service_role;
revoke all on table public.chat_groups from public, anon, authenticated, service_role;
grant all on table public.chat_groups to anon;
grant all on table public.chat_groups to authenticated;
grant all on table public.chat_groups to service_role;
revoke all on table public.chat_messages from public, anon, authenticated, service_role;
grant all on table public.chat_messages to anon;
grant all on table public.chat_messages to authenticated;
grant all on table public.chat_messages to service_role;
revoke all on table public.companies from public, anon, authenticated, service_role;
grant all on table public.companies to anon;
grant all on table public.companies to authenticated;
grant all on table public.companies to service_role;
revoke all on table public.coupon_uses from public, anon, authenticated, service_role;
grant all on table public.coupon_uses to anon;
grant all on table public.coupon_uses to authenticated;
grant all on table public.coupon_uses to service_role;
revoke all on sequence public.coupon_uses_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.coupon_uses_id_seq to anon;
grant select, update, usage on sequence public.coupon_uses_id_seq to authenticated;
grant select, update, usage on sequence public.coupon_uses_id_seq to service_role;
revoke all on table public.customers from public, anon, authenticated, service_role;
grant all on table public.customers to anon;
grant all on table public.customers to authenticated;
grant all on table public.customers to service_role;
revoke all on table public.day_closes from public, anon, authenticated, service_role;
grant all on table public.day_closes to anon;
grant all on table public.day_closes to authenticated;
grant all on table public.day_closes to service_role;
revoke all on table public.delivery_zones from public, anon, authenticated, service_role;
grant all on table public.delivery_zones to anon;
grant all on table public.delivery_zones to authenticated;
grant all on table public.delivery_zones to service_role;
revoke all on table public.devices from public, anon, authenticated, service_role;
grant all on table public.devices to anon;
grant all on table public.devices to authenticated;
grant all on table public.devices to service_role;
revoke all on table public.gift_card_codes from public, anon, authenticated, service_role;
grant all on table public.gift_card_codes to anon;
grant all on table public.gift_card_codes to authenticated;
grant all on table public.gift_card_codes to service_role;
revoke all on table public.gift_card_ledger from public, anon, authenticated, service_role;
grant all on table public.gift_card_ledger to anon;
grant all on table public.gift_card_ledger to authenticated;
grant all on table public.gift_card_ledger to service_role;
revoke all on sequence public.gift_card_ledger_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.gift_card_ledger_id_seq to anon;
grant select, update, usage on sequence public.gift_card_ledger_id_seq to authenticated;
grant select, update, usage on sequence public.gift_card_ledger_id_seq to service_role;
revoke all on table public.house_account_txns from public, anon, authenticated, service_role;
grant all on table public.house_account_txns to anon;
grant all on table public.house_account_txns to authenticated;
grant all on table public.house_account_txns to service_role;
revoke all on sequence public.inv_doc_ca from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.inv_doc_ca to anon;
grant select, update, usage on sequence public.inv_doc_ca to authenticated;
grant select, update, usage on sequence public.inv_doc_ca to service_role;
revoke all on sequence public.inv_doc_cs from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.inv_doc_cs to anon;
grant select, update, usage on sequence public.inv_doc_cs to authenticated;
grant select, update, usage on sequence public.inv_doc_cs to service_role;
revoke all on sequence public.inv_doc_ic from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.inv_doc_ic to anon;
grant select, update, usage on sequence public.inv_doc_ic to authenticated;
grant select, update, usage on sequence public.inv_doc_ic to service_role;
revoke all on sequence public.inv_doc_po from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.inv_doc_po to anon;
grant select, update, usage on sequence public.inv_doc_po to authenticated;
grant select, update, usage on sequence public.inv_doc_po to service_role;
revoke all on sequence public.inv_doc_pr from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.inv_doc_pr to anon;
grant select, update, usage on sequence public.inv_doc_pr to authenticated;
grant select, update, usage on sequence public.inv_doc_pr to service_role;
revoke all on sequence public.inv_doc_qa from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.inv_doc_qa to anon;
grant select, update, usage on sequence public.inv_doc_qa to authenticated;
grant select, update, usage on sequence public.inv_doc_qa to service_role;
revoke all on sequence public.inv_doc_sp from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.inv_doc_sp to anon;
grant select, update, usage on sequence public.inv_doc_sp to authenticated;
grant select, update, usage on sequence public.inv_doc_sp to service_role;
revoke all on sequence public.inv_doc_to from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.inv_doc_to to anon;
grant select, update, usage on sequence public.inv_doc_to to authenticated;
grant select, update, usage on sequence public.inv_doc_to to service_role;
revoke all on sequence public.inv_doc_tr from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.inv_doc_tr to anon;
grant select, update, usage on sequence public.inv_doc_tr to authenticated;
grant select, update, usage on sequence public.inv_doc_tr to service_role;
revoke all on table public.inventory_categories from public, anon, authenticated, service_role;
grant all on table public.inventory_categories to anon;
grant all on table public.inventory_categories to authenticated;
grant all on table public.inventory_categories to service_role;
revoke all on table public.inventory_docs from public, anon, authenticated, service_role;
grant all on table public.inventory_docs to anon;
grant all on table public.inventory_docs to authenticated;
grant all on table public.inventory_docs to service_role;
revoke all on table public.inventory_items from public, anon, authenticated, service_role;
grant all on table public.inventory_items to anon;
grant all on table public.inventory_items to authenticated;
grant all on table public.inventory_items to service_role;
revoke all on sequence public.invoice_no_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.invoice_no_seq to anon;
grant select, update, usage on sequence public.invoice_no_seq to authenticated;
grant select, update, usage on sequence public.invoice_no_seq to service_role;
revoke all on table public.kb_articles from public, anon, authenticated, service_role;
grant all on table public.kb_articles to anon;
grant all on table public.kb_articles to authenticated;
grant all on table public.kb_articles to service_role;
revoke all on table public.kb_reads from public, anon, authenticated, service_role;
grant all on table public.kb_reads to anon;
grant all on table public.kb_reads to authenticated;
grant all on table public.kb_reads to service_role;
revoke all on table public.loyalty_ledger from public, anon, authenticated, service_role;
grant all on table public.loyalty_ledger to anon;
grant all on table public.loyalty_ledger to authenticated;
grant all on table public.loyalty_ledger to service_role;
revoke all on sequence public.loyalty_ledger_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.loyalty_ledger_id_seq to anon;
grant select, update, usage on sequence public.loyalty_ledger_id_seq to authenticated;
grant select, update, usage on sequence public.loyalty_ledger_id_seq to service_role;
revoke all on table public.loyalty_rewards from public, anon, authenticated, service_role;
grant all on table public.loyalty_rewards to anon;
grant all on table public.loyalty_rewards to authenticated;
grant all on table public.loyalty_rewards to service_role;
revoke all on sequence public.loyalty_rewards_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.loyalty_rewards_id_seq to anon;
grant select, update, usage on sequence public.loyalty_rewards_id_seq to authenticated;
grant select, update, usage on sequence public.loyalty_rewards_id_seq to service_role;
revoke all on table public.modifier_options from public, anon, authenticated, service_role;
grant delete, insert, references, trigger, truncate, update on table public.modifier_options to anon;
do $m$ begin execute 'grant maintain on table public.modifier_options to anon'; exception when syntax_error or invalid_parameter_value or feature_not_supported then null; end $m$; -- MAINTAIN exists from Postgres 17
grant all on table public.modifier_options to authenticated;
grant all on table public.modifier_options to service_role;
revoke all on table public.modifiers from public, anon, authenticated, service_role;
grant delete, insert, references, trigger, truncate, update on table public.modifiers to anon;
do $m$ begin execute 'grant maintain on table public.modifiers to anon'; exception when syntax_error or invalid_parameter_value or feature_not_supported then null; end $m$; -- MAINTAIN exists from Postgres 17
grant all on table public.modifiers to authenticated;
grant all on table public.modifiers to service_role;
revoke all on sequence public.order_no_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.order_no_seq to anon;
grant select, update, usage on sequence public.order_no_seq to authenticated;
grant select, update, usage on sequence public.order_no_seq to service_role;
revoke all on sequence public.order_ref_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.order_ref_seq to anon;
grant select, update, usage on sequence public.order_ref_seq to authenticated;
grant select, update, usage on sequence public.order_ref_seq to service_role;
revoke all on table public.order_sources from public, anon, authenticated, service_role;
grant all on table public.order_sources to anon;
grant all on table public.order_sources to authenticated;
grant all on table public.order_sources to service_role;
revoke all on table public.order_transactions from public, anon, authenticated, service_role;
grant all on table public.order_transactions to anon;
grant all on table public.order_transactions to authenticated;
grant all on table public.order_transactions to service_role;
revoke all on table public.orders from public, anon, authenticated, service_role;
grant all on table public.orders to anon;
grant all on table public.orders to authenticated;
grant all on table public.orders to service_role;
revoke all on table public.payment_methods from public, anon, authenticated, service_role;
grant all on table public.payment_methods to anon;
grant all on table public.payment_methods to authenticated;
grant all on table public.payment_methods to service_role;
revoke all on table public.platform_admins from public, anon, authenticated, service_role;
grant all on table public.platform_admins to anon;
grant all on table public.platform_admins to authenticated;
grant all on table public.platform_admins to service_role;
revoke all on table public.platform_settings from public, anon, authenticated, service_role;
grant all on table public.platform_settings to anon;
grant all on table public.platform_settings to authenticated;
grant all on table public.platform_settings to service_role;
revoke all on table public.platform_view from public, anon, authenticated, service_role;
grant all on table public.platform_view to anon;
grant all on table public.platform_view to authenticated;
grant all on table public.platform_view to service_role;
revoke all on table public.products from public, anon, authenticated, service_role;
grant delete, insert, references, trigger, truncate, update on table public.products to anon;
do $m$ begin execute 'grant maintain on table public.products to anon'; exception when syntax_error or invalid_parameter_value or feature_not_supported then null; end $m$; -- MAINTAIN exists from Postgres 17
grant all on table public.products to authenticated;
grant all on table public.products to service_role;
revoke all on sequence public.return_no_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.return_no_seq to anon;
grant select, update, usage on sequence public.return_no_seq to authenticated;
grant select, update, usage on sequence public.return_no_seq to service_role;
revoke all on table public.roles from public, anon, authenticated, service_role;
grant all on table public.roles to anon;
grant all on table public.roles to authenticated;
grant all on table public.roles to service_role;
revoke all on table public.settings from public, anon, authenticated, service_role;
grant all on table public.settings to anon;
grant all on table public.settings to authenticated;
grant all on table public.settings to service_role;
revoke all on table public.shifts from public, anon, authenticated, service_role;
grant all on table public.shifts to anon;
grant all on table public.shifts to authenticated;
grant all on table public.shifts to service_role;
revoke all on table public.skwyd_act_fails from public, anon, authenticated, service_role;
grant all on table public.skwyd_act_fails to anon;
grant all on table public.skwyd_act_fails to authenticated;
grant all on table public.skwyd_act_fails to service_role;
revoke all on sequence public.skwyd_act_fails_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.skwyd_act_fails_id_seq to anon;
grant select, update, usage on sequence public.skwyd_act_fails_id_seq to authenticated;
grant select, update, usage on sequence public.skwyd_act_fails_id_seq to service_role;
revoke all on table public.skwyd_rt from public, anon, authenticated, service_role;
grant all on table public.skwyd_rt to anon;
grant all on table public.skwyd_rt to authenticated;
grant all on table public.skwyd_rt to service_role;
revoke all on table public.slick_act_fails from public, anon, authenticated, service_role;
grant all on table public.slick_act_fails to service_role;
revoke all on table public.slick_rt from public, anon, authenticated, service_role;
grant all on table public.slick_rt to service_role;
revoke all on table public.staff from public, anon, authenticated, service_role;
grant all on table public.staff to anon;
grant all on table public.staff to authenticated;
grant all on table public.staff to service_role;
revoke all on table public.staff_documents from public, anon, authenticated, service_role;
grant all on table public.staff_documents to anon;
grant all on table public.staff_documents to authenticated;
grant all on table public.staff_documents to service_role;
revoke all on table public.staff_requests from public, anon, authenticated, service_role;
grant all on table public.staff_requests to anon;
grant all on table public.staff_requests to authenticated;
grant all on table public.staff_requests to service_role;
revoke all on table public.staff_shifts from public, anon, authenticated, service_role;
grant all on table public.staff_shifts to anon;
grant all on table public.staff_shifts to authenticated;
grant all on table public.staff_shifts to service_role;
revoke all on table public.staff_users from public, anon, authenticated, service_role;
grant all on table public.staff_users to anon;
grant all on table public.staff_users to authenticated;
grant all on table public.staff_users to service_role;
revoke all on table public.stock_counts from public, anon, authenticated, service_role;
grant all on table public.stock_counts to anon;
grant all on table public.stock_counts to authenticated;
grant all on table public.stock_counts to service_role;
revoke all on sequence public.sub_invoice_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.sub_invoice_seq to anon;
grant select, update, usage on sequence public.sub_invoice_seq to authenticated;
grant select, update, usage on sequence public.sub_invoice_seq to service_role;
revoke all on table public.sub_invoices from public, anon, authenticated, service_role;
grant all on table public.sub_invoices to anon;
grant all on table public.sub_invoices to authenticated;
grant all on table public.sub_invoices to service_role;
revoke all on table public.sub_products from public, anon, authenticated, service_role;
grant all on table public.sub_products to anon;
grant all on table public.sub_products to authenticated;
grant all on table public.sub_products to service_role;
revoke all on table public.subscriptions from public, anon, authenticated, service_role;
grant all on table public.subscriptions to anon;
grant all on table public.subscriptions to authenticated;
grant all on table public.subscriptions to service_role;
revoke all on table public.suppliers from public, anon, authenticated, service_role;
grant all on table public.suppliers to anon;
grant all on table public.suppliers to authenticated;
grant all on table public.suppliers to service_role;
revoke all on table public.tasks from public, anon, authenticated, service_role;
grant all on table public.tasks to anon;
grant all on table public.tasks to authenticated;
grant all on table public.tasks to service_role;
revoke all on table public.tax_groups from public, anon, authenticated, service_role;
grant all on table public.tax_groups to anon;
grant all on table public.tax_groups to authenticated;
grant all on table public.tax_groups to service_role;
revoke all on table public.taxes from public, anon, authenticated, service_role;
grant all on table public.taxes to anon;
grant all on table public.taxes to authenticated;
grant all on table public.taxes to service_role;
revoke all on table public.variant_sets from public, anon, authenticated, service_role;
grant delete, insert, references, trigger, truncate, update on table public.variant_sets to anon;
do $m$ begin execute 'grant maintain on table public.variant_sets to anon'; exception when syntax_error or invalid_parameter_value or feature_not_supported then null; end $m$; -- MAINTAIN exists from Postgres 17
grant all on table public.variant_sets to authenticated;
grant all on table public.variant_sets to service_role;
revoke all on table public.warehouses from public, anon, authenticated, service_role;
grant all on table public.warehouses to anon;
grant all on table public.warehouses to authenticated;
grant all on table public.warehouses to service_role;
revoke all on table public.web_customers from public, anon, authenticated, service_role;
grant all on table public.web_customers to anon;
grant all on table public.web_customers to authenticated;
grant all on table public.web_customers to service_role;

-- ======================================================================
-- column grants
-- ======================================================================
grant select (inactive_branch_ids) on table public.categories to anon;
grant select (id, modifier_id, name, name_ar, price, custom_prices, inactive_branch_ids, out_of_stock_branch_ids, sort, active, deleted) on table public.modifier_options to anon;
grant select (id, name, name_ar, deleted, sort) on table public.modifiers to anon;
grant select (id, name, name_ar, sku, category_id, price, tax_group, description, image_url, channels, branch_ids, active, deleted, created_at, brand_id, pricing_method, selling_method, calories, custom_prices, inactive_branch_ids, out_of_stock_branch_ids, modifiers, sort, variant_set_id, variants, nutrition, allergens) on table public.products to anon;
grant select (nutrition, allergens) on table public.products to authenticated;
grant select (id, name, tax_ids, deleted) on table public.tax_groups to anon;
grant select (id, name, rate, deleted) on table public.taxes to anon;
grant select (id, name, name_ar, options, deleted) on table public.variant_sets to anon;

-- ======================================================================
-- function grants (only functions whose EXECUTE differs from the default)
-- ======================================================================
revoke all on function public.skwyd_activate_device(text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_activate_device(text) to service_role;
revoke all on function public.skwyd_activate_device_key(text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_activate_device_key(text) to public;
grant execute on function public.skwyd_activate_device_key(text) to anon;
grant execute on function public.skwyd_activate_device_key(text) to authenticated;
grant execute on function public.skwyd_activate_device_key(text) to service_role;
revoke all on function public.skwyd_branch_numbers() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_branch_numbers() to service_role;
revoke all on function public.skwyd_charge_zone_fees() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_charge_zone_fees() to service_role;
revoke all on function public.skwyd_chat_member(public.chat_groups,public.staff_users) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_chat_member(public.chat_groups,public.staff_users) to public;
grant execute on function public.skwyd_chat_member(public.chat_groups,public.staff_users) to anon;
grant execute on function public.skwyd_chat_member(public.chat_groups,public.staff_users) to authenticated;
grant execute on function public.skwyd_chat_member(public.chat_groups,public.staff_users) to service_role;
revoke all on function public.skwyd_claim_login() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_claim_login() to authenticated;
grant execute on function public.skwyd_claim_login() to service_role;
revoke all on function public.skwyd_close_inv_doc(text,text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_close_inv_doc(text,text) to authenticated;
grant execute on function public.skwyd_close_inv_doc(text,text) to service_role;
revoke all on function public.skwyd_company() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_company() to public;
grant execute on function public.skwyd_company() to anon;
grant execute on function public.skwyd_company() to authenticated;
grant execute on function public.skwyd_company() to service_role;
revoke all on function public.skwyd_company_guard() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_company_guard() to service_role;
revoke all on function public.skwyd_company_of(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_company_of(jsonb) to public;
grant execute on function public.skwyd_company_of(jsonb) to anon;
grant execute on function public.skwyd_company_of(jsonb) to authenticated;
grant execute on function public.skwyd_company_of(jsonb) to service_role;
revoke all on function public.skwyd_company_to_settings() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_company_to_settings() to service_role;
revoke all on function public.skwyd_coupon_counts() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_coupon_counts() to public;
grant execute on function public.skwyd_coupon_counts() to anon;
grant execute on function public.skwyd_coupon_counts() to authenticated;
grant execute on function public.skwyd_coupon_counts() to service_role;
revoke all on function public.skwyd_coupon_find(text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_coupon_find(text) to public;
grant execute on function public.skwyd_coupon_find(text) to anon;
grant execute on function public.skwyd_coupon_find(text) to authenticated;
grant execute on function public.skwyd_coupon_find(text) to service_role;
revoke all on function public.skwyd_coupon_release() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_coupon_release() to service_role;
revoke all on function public.skwyd_coupon_use(text,text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_coupon_use(text,text) to public;
grant execute on function public.skwyd_coupon_use(text,text) to anon;
grant execute on function public.skwyd_coupon_use(text,text) to authenticated;
grant execute on function public.skwyd_coupon_use(text,text) to service_role;
revoke all on function public.skwyd_customers(text,text,text,integer,integer,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_customers(text,text,text,integer,integer,jsonb) to authenticated;
grant execute on function public.skwyd_customers(text,text,text,integer,integer,jsonb) to service_role;
revoke all on function public.skwyd_dashboard(date,integer,text[],text,text,integer) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_dashboard(date,integer,text[],text,text,integer) to authenticated;
grant execute on function public.skwyd_dashboard(date,integer,text[],text,text,integer) to service_role;
revoke all on function public.skwyd_declined_no_numbers() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_declined_no_numbers() to service_role;
revoke all on function public.skwyd_default_company() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_default_company() to public;
grant execute on function public.skwyd_default_company() to anon;
grant execute on function public.skwyd_default_company() to authenticated;
grant execute on function public.skwyd_default_company() to service_role;
revoke all on function public.skwyd_device_id() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_device_id() to public;
grant execute on function public.skwyd_device_id() to anon;
grant execute on function public.skwyd_device_id() to authenticated;
grant execute on function public.skwyd_device_id() to service_role;
revoke all on function public.skwyd_device_ok() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_device_ok() to public;
grant execute on function public.skwyd_device_ok() to anon;
grant execute on function public.skwyd_device_ok() to authenticated;
grant execute on function public.skwyd_device_ok() to service_role;
revoke all on function public.skwyd_doc_action(text,text,text,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_doc_action(text,text,text,jsonb) to authenticated;
grant execute on function public.skwyd_doc_action(text,text,text,jsonb) to service_role;
revoke all on function public.skwyd_drv_action(text,text,text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_drv_action(text,text,text) to authenticated;
grant execute on function public.skwyd_drv_action(text,text,text) to service_role;
revoke all on function public.skwyd_drv_location(double precision,double precision) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_drv_location(double precision,double precision) to authenticated;
grant execute on function public.skwyd_drv_location(double precision,double precision) to service_role;
revoke all on function public.skwyd_drv_orders() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_drv_orders() to authenticated;
grant execute on function public.skwyd_drv_orders() to service_role;
revoke all on function public.skwyd_fill_company() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_fill_company() to service_role;
revoke all on function public.skwyd_gift_adjust(text,numeric,text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_gift_adjust(text,numeric,text) to authenticated;
grant execute on function public.skwyd_gift_adjust(text,numeric,text) to service_role;
revoke all on function public.skwyd_gift_info(text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_gift_info(text) to public;
grant execute on function public.skwyd_gift_info(text) to anon;
grant execute on function public.skwyd_gift_info(text) to authenticated;
grant execute on function public.skwyd_gift_info(text) to service_role;
revoke all on function public.skwyd_gift_issue(text,text,text,numeric,text,text,text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_gift_issue(text,text,text,numeric,text,text,text) to public;
grant execute on function public.skwyd_gift_issue(text,text,text,numeric,text,text,text) to anon;
grant execute on function public.skwyd_gift_issue(text,text,text,numeric,text,text,text) to authenticated;
grant execute on function public.skwyd_gift_issue(text,text,text,numeric,text,text,text) to service_role;
revoke all on function public.skwyd_gift_norm(text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_gift_norm(text) to public;
grant execute on function public.skwyd_gift_norm(text) to anon;
grant execute on function public.skwyd_gift_norm(text) to authenticated;
grant execute on function public.skwyd_gift_norm(text) to service_role;
revoke all on function public.skwyd_gift_redeem(text,numeric,text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_gift_redeem(text,numeric,text) to public;
grant execute on function public.skwyd_gift_redeem(text,numeric,text) to anon;
grant execute on function public.skwyd_gift_redeem(text,numeric,text) to authenticated;
grant execute on function public.skwyd_gift_redeem(text,numeric,text) to service_role;
revoke all on function public.skwyd_inv_doc_ref() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_inv_doc_ref() to service_role;
revoke all on function public.skwyd_inv_history(timestamp with time zone,timestamp with time zone,text,text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_inv_history(timestamp with time zone,timestamp with time zone,text,text) to anon;
grant execute on function public.skwyd_inv_history(timestamp with time zone,timestamp with time zone,text,text) to authenticated;
grant execute on function public.skwyd_inv_history(timestamp with time zone,timestamp with time zone,text,text) to service_role;
revoke all on function public.skwyd_inv_next_ref(text,text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_inv_next_ref(text,text) to authenticated;
grant execute on function public.skwyd_inv_next_ref(text,text) to service_role;
revoke all on function public.skwyd_inventory(text[]) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_inventory(text[]) to authenticated;
grant execute on function public.skwyd_inventory(text[]) to service_role;
revoke all on function public.skwyd_item_recipe(public.products,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_item_recipe(public.products,jsonb) to public;
grant execute on function public.skwyd_item_recipe(public.products,jsonb) to anon;
grant execute on function public.skwyd_item_recipe(public.products,jsonb) to authenticated;
grant execute on function public.skwyd_item_recipe(public.products,jsonb) to service_role;
revoke all on function public.skwyd_items_tax(jsonb,numeric) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_items_tax(jsonb,numeric) to public;
grant execute on function public.skwyd_items_tax(jsonb,numeric) to anon;
grant execute on function public.skwyd_items_tax(jsonb,numeric) to authenticated;
grant execute on function public.skwyd_items_tax(jsonb,numeric) to service_role;
revoke all on function public.skwyd_kb_sees(public.kb_articles,public.staff_users) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_kb_sees(public.kb_articles,public.staff_users) to public;
grant execute on function public.skwyd_kb_sees(public.kb_articles,public.staff_users) to anon;
grant execute on function public.skwyd_kb_sees(public.kb_articles,public.staff_users) to authenticated;
grant execute on function public.skwyd_kb_sees(public.kb_articles,public.staff_users) to service_role;
revoke all on function public.skwyd_keep_numbered_orders() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_keep_numbered_orders() to service_role;
revoke all on function public.skwyd_kitchen(date,integer,text[],text,text,integer) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_kitchen(date,integer,text[],text,text,integer) to authenticated;
grant execute on function public.skwyd_kitchen(date,integer,text[],text,text,integer) to service_role;
revoke all on function public.skwyd_line_usage(jsonb,text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_line_usage(jsonb,text) to service_role;
revoke all on function public.skwyd_lock_user_id() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_lock_user_id() to public;
grant execute on function public.skwyd_lock_user_id() to anon;
grant execute on function public.skwyd_lock_user_id() to authenticated;
grant execute on function public.skwyd_lock_user_id() to service_role;
revoke all on function public.skwyd_loyalty_adjust(text,numeric,text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_loyalty_adjust(text,numeric,text) to authenticated;
grant execute on function public.skwyd_loyalty_adjust(text,numeric,text) to service_role;
revoke all on function public.skwyd_loyalty_cfg(text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_loyalty_cfg(text) to public;
grant execute on function public.skwyd_loyalty_cfg(text) to anon;
grant execute on function public.skwyd_loyalty_cfg(text) to authenticated;
grant execute on function public.skwyd_loyalty_cfg(text) to service_role;
revoke all on function public.skwyd_loyalty_info(text,text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_loyalty_info(text,text) to public;
grant execute on function public.skwyd_loyalty_info(text,text) to anon;
grant execute on function public.skwyd_loyalty_info(text,text) to authenticated;
grant execute on function public.skwyd_loyalty_info(text,text) to service_role;
revoke all on function public.skwyd_loyalty_issue(text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_loyalty_issue(text) to authenticated;
grant execute on function public.skwyd_loyalty_issue(text) to service_role;
revoke all on function public.skwyd_loyalty_order() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_loyalty_order() to service_role;
revoke all on function public.skwyd_move(text,text,numeric,text,text,text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_move(text,text,numeric,text,text,text) to public;
grant execute on function public.skwyd_move(text,text,numeric,text,text,text) to anon;
grant execute on function public.skwyd_move(text,text,numeric,text,text,text) to authenticated;
grant execute on function public.skwyd_move(text,text,numeric,text,text,text) to service_role;
revoke all on function public.skwyd_my_orders(text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_my_orders(text) to authenticated;
grant execute on function public.skwyd_my_orders(text) to service_role;
revoke all on function public.skwyd_my_points(text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_my_points(text) to authenticated;
grant execute on function public.skwyd_my_points(text) to service_role;
revoke all on function public.skwyd_norm_phone(text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_norm_phone(text) to public;
grant execute on function public.skwyd_norm_phone(text) to anon;
grant execute on function public.skwyd_norm_phone(text) to authenticated;
grant execute on function public.skwyd_norm_phone(text) to service_role;
revoke all on function public.skwyd_order_check() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_order_check() to public;
grant execute on function public.skwyd_order_check() to anon;
grant execute on function public.skwyd_order_check() to authenticated;
grant execute on function public.skwyd_order_check() to service_role;
revoke all on function public.skwyd_order_customer() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_order_customer() to service_role;
revoke all on function public.skwyd_order_no() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_order_no() to service_role;
revoke all on function public.skwyd_order_numbers() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_order_numbers() to service_role;
revoke all on function public.skwyd_order_stock() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_order_stock() to service_role;
revoke all on function public.skwyd_order_tax() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_order_tax() to service_role;
revoke all on function public.skwyd_order_times() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_order_times() to service_role;
revoke all on function public.skwyd_order_type_fast() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_order_type_fast() to service_role;
revoke all on function public.skwyd_order_usage(jsonb,text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_order_usage(jsonb,text) to service_role;
revoke all on function public.skwyd_order_void() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_order_void() to service_role;
revoke all on function public.skwyd_perm(public.staff_users,text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_perm(public.staff_users,text) to authenticated;
grant execute on function public.skwyd_perm(public.staff_users,text) to service_role;
revoke all on function public.skwyd_price_val(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_price_val(jsonb) to public;
grant execute on function public.skwyd_price_val(jsonb) to anon;
grant execute on function public.skwyd_price_val(jsonb) to authenticated;
grant execute on function public.skwyd_price_val(jsonb) to service_role;
revoke all on function public.skwyd_promo_max(text,text,text,text,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_promo_max(text,text,text,text,jsonb) to service_role;
revoke all on function public.skwyd_promo_units(jsonb,text[]) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_promo_units(jsonb,text[]) to public;
grant execute on function public.skwyd_promo_units(jsonb,text[]) to anon;
grant execute on function public.skwyd_promo_units(jsonb,text[]) to authenticated;
grant execute on function public.skwyd_promo_units(jsonb,text[]) to service_role;
revoke all on function public.skwyd_public_promotions(text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_public_promotions(text) to anon;
grant execute on function public.skwyd_public_promotions(text) to authenticated;
grant execute on function public.skwyd_public_promotions(text) to service_role;
revoke all on function public.skwyd_public_settings(text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_public_settings(text) to public;
grant execute on function public.skwyd_public_settings(text) to anon;
grant execute on function public.skwyd_public_settings(text) to authenticated;
grant execute on function public.skwyd_public_settings(text) to service_role;
revoke all on function public.skwyd_rate(uuid,integer,integer,text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_rate(uuid,integer,integer,text) to public;
grant execute on function public.skwyd_rate(uuid,integer,integer,text) to anon;
grant execute on function public.skwyd_rate(uuid,integer,integer,text) to authenticated;
grant execute on function public.skwyd_rate(uuid,integer,integer,text) to service_role;
revoke all on function public.skwyd_ref_prefix(text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_ref_prefix(text) to public;
grant execute on function public.skwyd_ref_prefix(text) to anon;
grant execute on function public.skwyd_ref_prefix(text) to authenticated;
grant execute on function public.skwyd_ref_prefix(text) to service_role;
revoke all on function public.skwyd_rename_lookup() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_rename_lookup() to service_role;
revoke all on function public.skwyd_ring() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_ring() to service_role;
revoke all on function public.skwyd_set_user_password(uuid,text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_set_user_password(uuid,text) to authenticated;
grant execute on function public.skwyd_set_user_password(uuid,text) to service_role;
revoke all on function public.skwyd_slug_free(text,text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_slug_free(text,text) to anon;
grant execute on function public.skwyd_slug_free(text,text) to authenticated;
grant execute on function public.skwyd_slug_free(text,text) to service_role;
revoke all on function public.skwyd_stock_all() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_stock_all() to authenticated;
grant execute on function public.skwyd_stock_all() to service_role;
revoke all on function public.skwyd_stock_items(text,jsonb,text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_stock_items(text,jsonb,text) to public;
grant execute on function public.skwyd_stock_items(text,jsonb,text) to anon;
grant execute on function public.skwyd_stock_items(text,jsonb,text) to authenticated;
grant execute on function public.skwyd_stock_items(text,jsonb,text) to service_role;
revoke all on function public.skwyd_stock_levels(text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_stock_levels(text) to authenticated;
grant execute on function public.skwyd_stock_levels(text) to service_role;
revoke all on function public.skwyd_store_live(text[],text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_store_live(text[],text) to public;
grant execute on function public.skwyd_store_live(text[],text) to authenticated;
grant execute on function public.skwyd_store_live(text[],text) to service_role;
revoke all on function public.skwyd_sync_staff() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_sync_staff() to service_role;
revoke all on function public.skwyd_sync_web_customer() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_sync_web_customer() to service_role;
revoke all on function public.skwyd_tax_inclusive() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_tax_inclusive() to public;
grant execute on function public.skwyd_tax_inclusive() to anon;
grant execute on function public.skwyd_tax_inclusive() to authenticated;
grant execute on function public.skwyd_tax_inclusive() to service_role;
revoke all on function public.skwyd_team_chats() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_team_chats() to authenticated;
grant execute on function public.skwyd_team_chats() to service_role;
revoke all on function public.skwyd_team_clock(double precision,double precision,double precision) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_team_clock(double precision,double precision,double precision) to authenticated;
grant execute on function public.skwyd_team_clock(double precision,double precision,double precision) to service_role;
revoke all on function public.skwyd_team_colleagues() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_team_colleagues() to authenticated;
grant execute on function public.skwyd_team_colleagues() to service_role;
revoke all on function public.skwyd_team_dm(text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_team_dm(text) to authenticated;
grant execute on function public.skwyd_team_dm(text) to service_role;
revoke all on function public.skwyd_team_emp() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_team_emp() to authenticated;
grant execute on function public.skwyd_team_emp() to service_role;
revoke all on function public.skwyd_team_group(text,text[],text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_team_group(text,text[],text) to authenticated;
grant execute on function public.skwyd_team_group(text,text[],text) to service_role;
revoke all on function public.skwyd_team_kb() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_team_kb() to authenticated;
grant execute on function public.skwyd_team_kb() to service_role;
revoke all on function public.skwyd_team_kb_read(text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_team_kb_read(text) to authenticated;
grant execute on function public.skwyd_team_kb_read(text) to service_role;
revoke all on function public.skwyd_team_me() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_team_me() to authenticated;
grant execute on function public.skwyd_team_me() to service_role;
revoke all on function public.skwyd_team_messages(text,timestamp with time zone) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_team_messages(text,timestamp with time zone) to authenticated;
grant execute on function public.skwyd_team_messages(text,timestamp with time zone) to service_role;
revoke all on function public.skwyd_team_people(text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_team_people(text) to authenticated;
grant execute on function public.skwyd_team_people(text) to service_role;
revoke all on function public.skwyd_team_punch(double precision,double precision,double precision,timestamp with time zone,boolean) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_team_punch(double precision,double precision,double precision,timestamp with time zone,boolean) to authenticated;
grant execute on function public.skwyd_team_punch(double precision,double precision,double precision,timestamp with time zone,boolean) to service_role;
revoke all on function public.skwyd_team_request(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_team_request(jsonb) to authenticated;
grant execute on function public.skwyd_team_request(jsonb) to service_role;
revoke all on function public.skwyd_team_requests() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_team_requests() to authenticated;
grant execute on function public.skwyd_team_requests() to service_role;
revoke all on function public.skwyd_team_send(text,text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_team_send(text,text) to authenticated;
grant execute on function public.skwyd_team_send(text,text) to service_role;
revoke all on function public.skwyd_team_shifts(date,date) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_team_shifts(date,date) to authenticated;
grant execute on function public.skwyd_team_shifts(date,date) to service_role;
revoke all on function public.skwyd_team_task_done(text,boolean) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_team_task_done(text,boolean) to public;
grant execute on function public.skwyd_team_task_done(text,boolean) to anon;
grant execute on function public.skwyd_team_task_done(text,boolean) to authenticated;
grant execute on function public.skwyd_team_task_done(text,boolean) to service_role;
revoke all on function public.skwyd_team_tasks() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_team_tasks() to public;
grant execute on function public.skwyd_team_tasks() to anon;
grant execute on function public.skwyd_team_tasks() to authenticated;
grant execute on function public.skwyd_team_tasks() to service_role;
revoke all on function public.skwyd_team_timesheet(date,date) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_team_timesheet(date,date) to authenticated;
grant execute on function public.skwyd_team_timesheet(date,date) to service_role;
revoke all on function public.skwyd_track(uuid) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_track(uuid) to public;
grant execute on function public.skwyd_track(uuid) to anon;
grant execute on function public.skwyd_track(uuid) to authenticated;
grant execute on function public.skwyd_track(uuid) to service_role;
revoke all on function public.skwyd_undelete_customer() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_undelete_customer() to service_role;
revoke all on function public.skwyd_web_channel(text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_web_channel(text) to public;
grant execute on function public.skwyd_web_channel(text) to anon;
grant execute on function public.skwyd_web_channel(text) to authenticated;
grant execute on function public.skwyd_web_channel(text) to service_role;
revoke all on function public.skwyd_web_route() from public, anon, authenticated, service_role;
grant execute on function public.skwyd_web_route() to service_role;
revoke all on function public.skwyd_wipe_branch_orders(text) from public, anon, authenticated, service_role;
grant execute on function public.skwyd_wipe_branch_orders(text) to authenticated;
grant execute on function public.skwyd_wipe_branch_orders(text) to service_role;
revoke all on function public.slick_activate_device(text) from public, anon, authenticated, service_role;
grant execute on function public.slick_activate_device(text) to service_role;
revoke all on function public.slick_activate_device_key(text) from public, anon, authenticated, service_role;
grant execute on function public.slick_activate_device_key(text) to public;
grant execute on function public.slick_activate_device_key(text) to anon;
grant execute on function public.slick_activate_device_key(text) to authenticated;
grant execute on function public.slick_activate_device_key(text) to service_role;
revoke all on function public.slick_claim_login() from public, anon, authenticated, service_role;
grant execute on function public.slick_claim_login() to authenticated;
grant execute on function public.slick_claim_login() to service_role;
revoke all on function public.slick_close_inv_doc(text,text) from public, anon, authenticated, service_role;
grant execute on function public.slick_close_inv_doc(text,text) to authenticated;
grant execute on function public.slick_close_inv_doc(text,text) to service_role;
revoke all on function public.slick_company() from public, anon, authenticated, service_role;
grant execute on function public.slick_company() to public;
grant execute on function public.slick_company() to anon;
grant execute on function public.slick_company() to authenticated;
grant execute on function public.slick_company() to service_role;
revoke all on function public.slick_company_locks() from public, anon, authenticated, service_role;
grant execute on function public.slick_company_locks() to service_role;
revoke all on function public.slick_company_of(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.slick_company_of(jsonb) to public;
grant execute on function public.slick_company_of(jsonb) to anon;
grant execute on function public.slick_company_of(jsonb) to authenticated;
grant execute on function public.slick_company_of(jsonb) to service_role;
revoke all on function public.slick_coupon_counts() from public, anon, authenticated, service_role;
grant execute on function public.slick_coupon_counts() to public;
grant execute on function public.slick_coupon_counts() to anon;
grant execute on function public.slick_coupon_counts() to authenticated;
grant execute on function public.slick_coupon_counts() to service_role;
revoke all on function public.slick_coupon_find(text) from public, anon, authenticated, service_role;
grant execute on function public.slick_coupon_find(text) to public;
grant execute on function public.slick_coupon_find(text) to anon;
grant execute on function public.slick_coupon_find(text) to authenticated;
grant execute on function public.slick_coupon_find(text) to service_role;
revoke all on function public.slick_coupon_use(text,text) from public, anon, authenticated, service_role;
grant execute on function public.slick_coupon_use(text,text) to public;
grant execute on function public.slick_coupon_use(text,text) to anon;
grant execute on function public.slick_coupon_use(text,text) to authenticated;
grant execute on function public.slick_coupon_use(text,text) to service_role;
revoke all on function public.slick_customers(text,text,text,integer,integer) from public, anon, authenticated, service_role;
grant execute on function public.slick_customers(text,text,text,integer,integer) to authenticated;
grant execute on function public.slick_customers(text,text,text,integer,integer) to service_role;
revoke all on function public.slick_dashboard(date,integer,text[],text,text,integer) from public, anon, authenticated, service_role;
grant execute on function public.slick_dashboard(date,integer,text[],text,text,integer) to authenticated;
grant execute on function public.slick_dashboard(date,integer,text[],text,text,integer) to service_role;
revoke all on function public.slick_default_company() from public, anon, authenticated, service_role;
grant execute on function public.slick_default_company() to public;
grant execute on function public.slick_default_company() to anon;
grant execute on function public.slick_default_company() to authenticated;
grant execute on function public.slick_default_company() to service_role;
revoke all on function public.slick_device_id() from public, anon, authenticated, service_role;
grant execute on function public.slick_device_id() to public;
grant execute on function public.slick_device_id() to anon;
grant execute on function public.slick_device_id() to authenticated;
grant execute on function public.slick_device_id() to service_role;
revoke all on function public.slick_device_ok() from public, anon, authenticated, service_role;
grant execute on function public.slick_device_ok() to public;
grant execute on function public.slick_device_ok() to anon;
grant execute on function public.slick_device_ok() to authenticated;
grant execute on function public.slick_device_ok() to service_role;
revoke all on function public.slick_doc_action(text,text,text,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.slick_doc_action(text,text,text,jsonb) to authenticated;
grant execute on function public.slick_doc_action(text,text,text,jsonb) to service_role;
revoke all on function public.slick_gift_adjust(text,numeric,text) from public, anon, authenticated, service_role;
grant execute on function public.slick_gift_adjust(text,numeric,text) to authenticated;
grant execute on function public.slick_gift_adjust(text,numeric,text) to service_role;
revoke all on function public.slick_gift_info(text) from public, anon, authenticated, service_role;
grant execute on function public.slick_gift_info(text) to public;
grant execute on function public.slick_gift_info(text) to anon;
grant execute on function public.slick_gift_info(text) to authenticated;
grant execute on function public.slick_gift_info(text) to service_role;
revoke all on function public.slick_gift_issue(text,text,text,numeric,text,text,text) from public, anon, authenticated, service_role;
grant execute on function public.slick_gift_issue(text,text,text,numeric,text,text,text) to public;
grant execute on function public.slick_gift_issue(text,text,text,numeric,text,text,text) to anon;
grant execute on function public.slick_gift_issue(text,text,text,numeric,text,text,text) to authenticated;
grant execute on function public.slick_gift_issue(text,text,text,numeric,text,text,text) to service_role;
revoke all on function public.slick_gift_norm(text) from public, anon, authenticated, service_role;
grant execute on function public.slick_gift_norm(text) to public;
grant execute on function public.slick_gift_norm(text) to anon;
grant execute on function public.slick_gift_norm(text) to authenticated;
grant execute on function public.slick_gift_norm(text) to service_role;
revoke all on function public.slick_gift_redeem(text,numeric,text) from public, anon, authenticated, service_role;
grant execute on function public.slick_gift_redeem(text,numeric,text) to public;
grant execute on function public.slick_gift_redeem(text,numeric,text) to anon;
grant execute on function public.slick_gift_redeem(text,numeric,text) to authenticated;
grant execute on function public.slick_gift_redeem(text,numeric,text) to service_role;
revoke all on function public.slick_inv_history(timestamp with time zone,timestamp with time zone,text,text) from public, anon, authenticated, service_role;
grant execute on function public.slick_inv_history(timestamp with time zone,timestamp with time zone,text,text) to anon;
grant execute on function public.slick_inv_history(timestamp with time zone,timestamp with time zone,text,text) to authenticated;
grant execute on function public.slick_inv_history(timestamp with time zone,timestamp with time zone,text,text) to service_role;
revoke all on function public.slick_inv_next_ref(text,text) from public, anon, authenticated, service_role;
grant execute on function public.slick_inv_next_ref(text,text) to authenticated;
grant execute on function public.slick_inv_next_ref(text,text) to service_role;
revoke all on function public.slick_inventory(text[]) from public, anon, authenticated, service_role;
grant execute on function public.slick_inventory(text[]) to authenticated;
grant execute on function public.slick_inventory(text[]) to service_role;
revoke all on function public.slick_is_platform_admin() from public, anon, authenticated, service_role;
grant execute on function public.slick_is_platform_admin() to authenticated;
grant execute on function public.slick_is_platform_admin() to service_role;
revoke all on function public.slick_item_recipe(public.products,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.slick_item_recipe(public.products,jsonb) to public;
grant execute on function public.slick_item_recipe(public.products,jsonb) to anon;
grant execute on function public.slick_item_recipe(public.products,jsonb) to authenticated;
grant execute on function public.slick_item_recipe(public.products,jsonb) to service_role;
revoke all on function public.slick_items_tax(jsonb,numeric) from public, anon, authenticated, service_role;
grant execute on function public.slick_items_tax(jsonb,numeric) to public;
grant execute on function public.slick_items_tax(jsonb,numeric) to anon;
grant execute on function public.slick_items_tax(jsonb,numeric) to authenticated;
grant execute on function public.slick_items_tax(jsonb,numeric) to service_role;
revoke all on function public.slick_kitchen(date,integer,text[],text,text,integer) from public, anon, authenticated, service_role;
grant execute on function public.slick_kitchen(date,integer,text[],text,text,integer) to authenticated;
grant execute on function public.slick_kitchen(date,integer,text[],text,text,integer) to service_role;
revoke all on function public.slick_loyalty_adjust(text,numeric,text) from public, anon, authenticated, service_role;
grant execute on function public.slick_loyalty_adjust(text,numeric,text) to authenticated;
grant execute on function public.slick_loyalty_adjust(text,numeric,text) to service_role;
revoke all on function public.slick_loyalty_cfg(text) from public, anon, authenticated, service_role;
grant execute on function public.slick_loyalty_cfg(text) to public;
grant execute on function public.slick_loyalty_cfg(text) to anon;
grant execute on function public.slick_loyalty_cfg(text) to authenticated;
grant execute on function public.slick_loyalty_cfg(text) to service_role;
revoke all on function public.slick_loyalty_info(text,text) from public, anon, authenticated, service_role;
grant execute on function public.slick_loyalty_info(text,text) to public;
grant execute on function public.slick_loyalty_info(text,text) to anon;
grant execute on function public.slick_loyalty_info(text,text) to authenticated;
grant execute on function public.slick_loyalty_info(text,text) to service_role;
revoke all on function public.slick_loyalty_issue(text) from public, anon, authenticated, service_role;
grant execute on function public.slick_loyalty_issue(text) to authenticated;
grant execute on function public.slick_loyalty_issue(text) to service_role;
revoke all on function public.slick_move(text,text,numeric,text,text,text) from public, anon, authenticated, service_role;
grant execute on function public.slick_move(text,text,numeric,text,text,text) to public;
grant execute on function public.slick_move(text,text,numeric,text,text,text) to anon;
grant execute on function public.slick_move(text,text,numeric,text,text,text) to authenticated;
grant execute on function public.slick_move(text,text,numeric,text,text,text) to service_role;
revoke all on function public.slick_my_orders(text) from public, anon, authenticated, service_role;
grant execute on function public.slick_my_orders(text) to authenticated;
grant execute on function public.slick_my_orders(text) to service_role;
revoke all on function public.slick_my_points() from public, anon, authenticated, service_role;
grant execute on function public.slick_my_points() to authenticated;
grant execute on function public.slick_my_points() to service_role;
revoke all on function public.slick_my_subscription() from public, anon, authenticated, service_role;
grant execute on function public.slick_my_subscription() to public;
grant execute on function public.slick_my_subscription() to anon;
grant execute on function public.slick_my_subscription() to authenticated;
grant execute on function public.slick_my_subscription() to service_role;
revoke all on function public.slick_my_view() from public, anon, authenticated, service_role;
grant execute on function public.slick_my_view() to authenticated;
grant execute on function public.slick_my_view() to service_role;
revoke all on function public.slick_norm_phone(text) from public, anon, authenticated, service_role;
grant execute on function public.slick_norm_phone(text) to public;
grant execute on function public.slick_norm_phone(text) to anon;
grant execute on function public.slick_norm_phone(text) to authenticated;
grant execute on function public.slick_norm_phone(text) to service_role;
revoke all on function public.slick_order_usage(jsonb,text) from public, anon, authenticated, service_role;
grant execute on function public.slick_order_usage(jsonb,text) to service_role;
revoke all on function public.slick_pa_all_invoices() from public, anon, authenticated, service_role;
grant execute on function public.slick_pa_all_invoices() to authenticated;
grant execute on function public.slick_pa_all_invoices() to service_role;
revoke all on function public.slick_pa_check() from public, anon, authenticated, service_role;
grant execute on function public.slick_pa_check() to authenticated;
grant execute on function public.slick_pa_check() to service_role;
revoke all on function public.slick_pa_create_company(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.slick_pa_create_company(jsonb) to authenticated;
grant execute on function public.slick_pa_create_company(jsonb) to service_role;
revoke all on function public.slick_pa_create_invoice(text,integer,jsonb,text) from public, anon, authenticated, service_role;
grant execute on function public.slick_pa_create_invoice(text,integer,jsonb,text) to authenticated;
grant execute on function public.slick_pa_create_invoice(text,integer,jsonb,text) to service_role;
revoke all on function public.slick_pa_invoices(text) from public, anon, authenticated, service_role;
grant execute on function public.slick_pa_invoices(text) to authenticated;
grant execute on function public.slick_pa_invoices(text) to service_role;
revoke all on function public.slick_pa_mark_paid(text,text,text) from public, anon, authenticated, service_role;
grant execute on function public.slick_pa_mark_paid(text,text,text) to authenticated;
grant execute on function public.slick_pa_mark_paid(text,text,text) to service_role;
revoke all on function public.slick_pa_overview() from public, anon, authenticated, service_role;
grant execute on function public.slick_pa_overview() to authenticated;
grant execute on function public.slick_pa_overview() to service_role;
revoke all on function public.slick_pa_save_products(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.slick_pa_save_products(jsonb) to authenticated;
grant execute on function public.slick_pa_save_products(jsonb) to service_role;
revoke all on function public.slick_pa_save_settings(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.slick_pa_save_settings(jsonb) to authenticated;
grant execute on function public.slick_pa_save_settings(jsonb) to service_role;
revoke all on function public.slick_pa_update_subscription(text,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.slick_pa_update_subscription(text,jsonb) to authenticated;
grant execute on function public.slick_pa_update_subscription(text,jsonb) to service_role;
revoke all on function public.slick_pa_view_as(text) from public, anon, authenticated, service_role;
grant execute on function public.slick_pa_view_as(text) to authenticated;
grant execute on function public.slick_pa_view_as(text) to service_role;
revoke all on function public.slick_pa_void_invoice(text) from public, anon, authenticated, service_role;
grant execute on function public.slick_pa_void_invoice(text) to authenticated;
grant execute on function public.slick_pa_void_invoice(text) to service_role;
revoke all on function public.slick_public_settings(text) from public, anon, authenticated, service_role;
grant execute on function public.slick_public_settings(text) to public;
grant execute on function public.slick_public_settings(text) to anon;
grant execute on function public.slick_public_settings(text) to authenticated;
grant execute on function public.slick_public_settings(text) to service_role;
revoke all on function public.slick_ref_prefix(text) from public, anon, authenticated, service_role;
grant execute on function public.slick_ref_prefix(text) to public;
grant execute on function public.slick_ref_prefix(text) to anon;
grant execute on function public.slick_ref_prefix(text) to authenticated;
grant execute on function public.slick_ref_prefix(text) to service_role;
revoke all on function public.slick_set_user_password(uuid,text) from public, anon, authenticated, service_role;
grant execute on function public.slick_set_user_password(uuid,text) to authenticated;
grant execute on function public.slick_set_user_password(uuid,text) to service_role;
revoke all on function public.slick_signup_company() from public, anon, authenticated, service_role;
grant execute on function public.slick_signup_company() to service_role;
revoke all on function public.slick_signup_prepare() from public, anon, authenticated, service_role;
grant execute on function public.slick_signup_prepare() to service_role;
revoke all on function public.slick_stock_all() from public, anon, authenticated, service_role;
grant execute on function public.slick_stock_all() to authenticated;
grant execute on function public.slick_stock_all() to service_role;
revoke all on function public.slick_stock_items(text,jsonb,text) from public, anon, authenticated, service_role;
grant execute on function public.slick_stock_items(text,jsonb,text) to public;
grant execute on function public.slick_stock_items(text,jsonb,text) to anon;
grant execute on function public.slick_stock_items(text,jsonb,text) to authenticated;
grant execute on function public.slick_stock_items(text,jsonb,text) to service_role;
revoke all on function public.slick_stock_levels(text) from public, anon, authenticated, service_role;
grant execute on function public.slick_stock_levels(text) to authenticated;
grant execute on function public.slick_stock_levels(text) to service_role;
revoke all on function public.slick_stop_view() from public, anon, authenticated, service_role;
grant execute on function public.slick_stop_view() to authenticated;
grant execute on function public.slick_stop_view() to service_role;
revoke all on function public.slick_sub_auto_invoice() from public, anon, authenticated, service_role;
grant execute on function public.slick_sub_auto_invoice() to service_role;
revoke all on function public.slick_sub_device_guard() from public, anon, authenticated, service_role;
grant execute on function public.slick_sub_device_guard() to service_role;
revoke all on function public.slick_sub_locked(text) from public, anon, authenticated, service_role;
grant execute on function public.slick_sub_locked(text) to public;
grant execute on function public.slick_sub_locked(text) to anon;
grant execute on function public.slick_sub_locked(text) to authenticated;
grant execute on function public.slick_sub_locked(text) to service_role;
revoke all on function public.slick_sub_make_invoice(text,integer,jsonb,text,boolean) from public, anon, authenticated, service_role;
grant execute on function public.slick_sub_make_invoice(text,integer,jsonb,text,boolean) to service_role;
revoke all on function public.slick_sub_order_guard() from public, anon, authenticated, service_role;
grant execute on function public.slick_sub_order_guard() to service_role;
revoke all on function public.slick_sub_quote(text,text) from public, anon, authenticated, service_role;
grant execute on function public.slick_sub_quote(text,text) to service_role;
revoke all on function public.slick_sub_state(text) from public, anon, authenticated, service_role;
grant execute on function public.slick_sub_state(text) to service_role;
revoke all on function public.slick_sub_warehouse_guard() from public, anon, authenticated, service_role;
grant execute on function public.slick_sub_warehouse_guard() to service_role;
revoke all on function public.slick_tax_inclusive() from public, anon, authenticated, service_role;
grant execute on function public.slick_tax_inclusive() to public;
grant execute on function public.slick_tax_inclusive() to anon;
grant execute on function public.slick_tax_inclusive() to authenticated;
grant execute on function public.slick_tax_inclusive() to service_role;
revoke all on function public.slick_view_company() from public, anon, authenticated, service_role;
grant execute on function public.slick_view_company() to authenticated;
grant execute on function public.slick_view_company() to service_role;
revoke all on function public.slick_wipe_branch_orders(text) from public, anon, authenticated, service_role;
grant execute on function public.slick_wipe_branch_orders(text) to authenticated;
grant execute on function public.slick_wipe_branch_orders(text) to service_role;
revoke all on function public.staff_role() from public, anon, authenticated, service_role;
grant execute on function public.staff_role() to public;
grant execute on function public.staff_role() to anon;
grant execute on function public.staff_role() to authenticated;
grant execute on function public.staff_role() to service_role;
revoke all on function public.staff_role_user() from public, anon, authenticated, service_role;
grant execute on function public.staff_role_user() to authenticated;
grant execute on function public.staff_role_user() to service_role;
revoke all on function public.touch() from public, anon, authenticated, service_role;
grant execute on function public.touch() to service_role;

-- ======================================================================
-- realtime publication
-- ======================================================================
alter publication supabase_realtime add table public.branches;
alter publication supabase_realtime add table public.brands;
alter publication supabase_realtime add table public.categories;
alter publication supabase_realtime add table public.charges;
alter publication supabase_realtime add table public.chat_groups;
alter publication supabase_realtime add table public.chat_messages;
alter publication supabase_realtime add table public.day_closes;
alter publication supabase_realtime add table public.devices;
alter publication supabase_realtime add table public.inventory_categories;
alter publication supabase_realtime add table public.inventory_docs;
alter publication supabase_realtime add table public.kb_articles;
alter publication supabase_realtime add table public.kb_reads;
alter publication supabase_realtime add table public.modifier_options;
alter publication supabase_realtime add table public.modifiers;
alter publication supabase_realtime add table public.order_sources;
alter publication supabase_realtime add table public.orders;
alter publication supabase_realtime add table public.payment_methods;
alter publication supabase_realtime add table public.products;
alter publication supabase_realtime add table public.roles;
alter publication supabase_realtime add table public.shifts;
alter publication supabase_realtime add table public.staff_documents;
alter publication supabase_realtime add table public.staff_requests;
alter publication supabase_realtime add table public.staff_shifts;
alter publication supabase_realtime add table public.staff_users;
alter publication supabase_realtime add table public.tasks;
alter publication supabase_realtime add table public.tax_groups;
alter publication supabase_realtime add table public.taxes;
alter publication supabase_realtime add table public.variant_sets;
alter publication supabase_realtime add table public.warehouses;
