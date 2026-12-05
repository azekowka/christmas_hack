-- =====================================================================
-- Better Auth storage.
--
-- Authentication is handled by Better Auth (not Supabase Auth). Its tables
-- live in their own schema, which is NOT exposed through the Data API and
-- has no grants for anon / authenticated: the browser can never read
-- sessions, password hashes or phone numbers. The app server connects as
-- `better_auth_app` (DATABASE_URL); set its password outside git:
--   alter role better_auth_app password '...';
--
-- Column names are Better Auth's defaults (camelCase, quoted).
-- The Supabase JWT used by RLS (auth.uid()) is minted by the server for
-- the signed-in Better Auth user — see src/lib/supabase/token.ts.
-- =====================================================================

create schema if not exists better_auth;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'better_auth_app') then
    create role better_auth_app login noinherit;
  end if;
end $$;

-- search_path is a role setting, so it also works behind a transaction pooler
alter role better_auth_app set search_path = better_auth;

create table better_auth."user" (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  "emailVerified" boolean not null default false,
  image text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  -- phoneNumber plugin
  "phoneNumber" text unique,
  "phoneNumberVerified" boolean,
  -- telegram plugin
  "telegramId" text,
  "telegramUsername" text,
  "telegramPhoneNumber" text,
  -- app field: language chosen at sign-up
  locale text not null default 'ru' check (locale in ('ru', 'kk', 'en'))
);
create unique index user_telegram_id_key on better_auth."user" ("telegramId") where "telegramId" is not null;

create table better_auth.session (
  id uuid primary key default gen_random_uuid(),
  "expiresAt" timestamptz not null,
  token text not null unique,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  "ipAddress" text,
  "userAgent" text,
  "userId" uuid not null references better_auth."user" (id) on delete cascade
);
create index session_user_id_idx on better_auth.session ("userId");

create table better_auth.account (
  id uuid primary key default gen_random_uuid(),
  "accountId" text not null,
  "providerId" text not null,
  "userId" uuid not null references better_auth."user" (id) on delete cascade,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  scope text,
  password text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  -- telegram plugin
  "telegramId" text,
  "telegramUsername" text,
  unique ("providerId", "accountId")
);
create index account_user_id_idx on better_auth.account ("userId");

create table better_auth.verification (
  id uuid primary key default gen_random_uuid(),
  identifier text not null,
  value text not null,
  "expiresAt" timestamptz not null,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create index verification_identifier_idx on better_auth.verification (identifier);

-- rate limiting must be shared between serverless instances → in the database
create table better_auth."rateLimit" (
  id text primary key default gen_random_uuid()::text,
  key text not null unique,
  count integer not null,
  "lastRequest" bigint not null
);

-- ---------------------------------------------------------------------
-- Privileges: only the app role may touch this schema.
-- ---------------------------------------------------------------------
revoke all on schema better_auth from public, anon, authenticated;
revoke all on all tables in schema better_auth from public, anon, authenticated;
grant usage on schema better_auth to better_auth_app;
grant select, insert, update, delete on all tables in schema better_auth to better_auth_app;
