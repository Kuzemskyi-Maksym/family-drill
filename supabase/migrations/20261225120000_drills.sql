-- Practice links and the results that participants choose to share.
-- No names, email addresses, IP addresses or free text. Tokens are stored only as SHA-256 hashes.

create table public.drills (
  id                 uuid primary key default gen_random_uuid(),
  token_hash         text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  results_token_hash text not null unique check (results_token_hash ~ '^[0-9a-f]{64}$'),
  scenario_id        text not null check (scenario_id ~ '^[a-z][a-z0-9-]{0,63}$'),
  locale             text not null check (locale in ('en', 'uk')),
  created_at         timestamptz not null default now(),
  expires_at         timestamptz not null default now() + interval '7 days',
  check (token_hash <> results_token_hash),
  check (expires_at > created_at and expires_at <= created_at + interval '7 days')
);
create index drills_expires_at on public.drills (expires_at);

create table public.results (
  drill_id  uuid primary key references public.drills on delete cascade,
  outcome   text not null check (outcome in ('ended_safely', 'went_along')),
  flags     text[] not null check (
    cardinality(flags) between 1 and 6 and
    array_position(flags, null) is null and
    flags <@ array['urgency', 'authority', 'fear', 'secrecy', 'secret_request', 'money_request']
  ),
  shared_at timestamptz not null default now()
);

-- There are no policies on purpose: browsers get nothing. The server's key bypasses row level security,
-- so grants are what limit it to reading and adding rows.
alter table public.drills  enable row level security;
alter table public.results enable row level security;
revoke all on public.drills, public.results from public, anon, authenticated, service_role;
grant select, insert on public.drills, public.results to service_role;
