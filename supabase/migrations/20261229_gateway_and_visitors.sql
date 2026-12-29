-- Safe, idempotent migration for KRYPTON API Gateway & Visitor Analytics
-- Does NOT modify or drop existing tables, auth, or RLS policies.

create table if not exists public.krypton_api_gateway_keys (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  key_prefix text not null,
  key_hash text not null unique,
  scopes text[] not null default array['freefire:read']::text[],
  rate_limit_per_minute integer not null default 60 check (rate_limit_per_minute between 1 and 600),
  enabled boolean not null default true,
  revoked_at timestamptz null,
  created_by uuid null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz null,
  total_requests bigint not null default 0,
  success_count bigint not null default 0,
  failure_count bigint not null default 0,
  total_latency_ms bigint not null default 0
);

create index if not exists idx_krypton_gw_keys_hash on public.krypton_api_gateway_keys (key_hash);

create table if not exists public.krypton_visitor_hashes (
  ip_hash text primary key,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  last_counted_unique_at timestamptz not null default now(),
  visit_count integer not null default 1,
  last_day_key text not null
);

create index if not exists idx_krypton_visitors_last_seen on public.krypton_visitor_hashes (last_seen_at desc);

create table if not exists public.krypton_visitor_daily_stats (
  day_key text not null,
  ip_hash text not null,
  primary key (day_key, ip_hash)
);

-- Enable Row Level Security (strict server-side service role access only)
alter table public.krypton_api_gateway_keys enable row level security;
alter table public.krypton_visitor_hashes enable row level security;
alter table public.krypton_visitor_daily_stats enable row level security;
