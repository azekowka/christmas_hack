-- =====================================================================
-- Тайный Санта — core schema
--
-- Security model (summary):
--   * Every table has RLS enabled. anon has no access to anything.
--   * The draw result (public.assignments) is readable ONLY by the giver
--     (giver_id = auth.uid()). Nobody else — organizer included — can read
--     who gives to whom through the API.
--   * Everything a receiver needs about their Santa (chat thread, statuses,
--     reveal) is served through SECURITY DEFINER functions that never return
--     the giver id until the giver chooses to reveal themselves.
--   * Writes that touch sensitive state (draw, statuses, chat, membership)
--     only happen through functions that check permissions server-side.
--   * Helper functions used by policies live in the `private` schema, which
--     is not exposed through PostgREST.
-- =====================================================================

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------
create type public.group_status as enum ('open', 'drawn');
create type public.member_role as enum ('organizer', 'member');
create type public.chat_side as enum ('santa', 'recipient');

-- ---------------------------------------------------------------------
-- Generic helpers
-- ---------------------------------------------------------------------
create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- 8 chars from a 32-symbol alphabet without ambiguous symbols (no 0/O, 1/I/L).
-- 32^8 ≈ 1.1e12 combinations: not guessable by brute force.
create or replace function private.generate_invite_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ234567890';
  bytes bytea := extensions.gen_random_bytes(8);
  code text := '';
begin
  for i in 0..7 loop
    code := code || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
  end loop;
  return code;
end;
$$;

-- ---------------------------------------------------------------------
-- Profiles (minimal personal data: display name + optional avatar)
-- Email lives only in better_auth."user" and is never exposed to other users.
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references better_auth."user" (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 60),
  avatar_url text check (avatar_url is null or char_length(avatar_url) <= 500),
  locale text not null default 'ru' check (locale in ('ru', 'kk', 'en')),
  email_notifications boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  -- placeholder addresses (phone / Telegram sign-ups) end with ".invalid"
  v_name := coalesce(
    nullif(btrim(new.name), ''),
    case when new.email like '%.invalid' then null
         else nullif(split_part(coalesce(new.email, ''), '@', 1), '') end,
    'Санта'
  );
  insert into public.profiles (id, display_name, locale)
  values (new.id, left(v_name, 60), coalesce(new.locale, 'ru'));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on better_auth."user"
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------
-- Groups
-- ---------------------------------------------------------------------
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  description text check (description is null or char_length(description) <= 1000),
  budget integer not null check (budget > 0 and budget <= 100000000),
  currency text not null default 'KZT' check (currency in ('KZT', 'RUB', 'USD', 'EUR')),
  draw_at timestamptz not null,
  exchange_date date not null,
  timezone text not null default 'Asia/Almaty',
  invite_code text not null unique default private.generate_invite_code(),
  status public.group_status not null default 'open',
  drawn_at timestamptz,
  draw_error text,
  created_by uuid references better_auth."user" (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index groups_due_draw_idx on public.groups (draw_at) where status = 'open';

create trigger groups_touch before update on public.groups
  for each row execute function private.touch_updated_at();

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.member_role not null default 'member',
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create index group_members_user_idx on public.group_members (user_id);

-- ---------------------------------------------------------------------
-- Wishlists (per user per group). Visible to the owner and, after the
-- draw, to the owner's Santa only.
-- ---------------------------------------------------------------------
create table public.wishlists (
  group_id uuid not null,
  user_id uuid not null,
  dont_gift text check (dont_gift is null or char_length(dont_gift) <= 1000),
  sizes text check (sizes is null or char_length(sizes) <= 300),
  interests text check (interests is null or char_length(interests) <= 1000),
  updated_at timestamptz not null default now(),
  primary key (group_id, user_id),
  foreign key (group_id, user_id)
    references public.group_members (group_id, user_id) on delete cascade
);

create trigger wishlists_touch before update on public.wishlists
  for each row execute function private.touch_updated_at();

create table public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null,
  user_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  comment text check (comment is null or char_length(comment) <= 1000),
  url text check (url is null or (char_length(url) <= 2000 and url ~* '^https?://')),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  foreign key (group_id, user_id)
    references public.group_members (group_id, user_id) on delete cascade
);

create index wishlist_items_owner_idx on public.wishlist_items (group_id, user_id, position);

-- ---------------------------------------------------------------------
-- Exclusions: "these two must not gift each other" (symmetric).
-- Stored in canonical order user_a < user_b.
-- ---------------------------------------------------------------------
create table public.exclusions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  user_a uuid not null,
  user_b uuid not null,
  created_at timestamptz not null default now(),
  check (user_a < user_b),
  unique (group_id, user_a, user_b),
  foreign key (group_id, user_a)
    references public.group_members (group_id, user_id) on delete cascade,
  foreign key (group_id, user_b)
    references public.group_members (group_id, user_id) on delete cascade
);

-- ---------------------------------------------------------------------
-- Assignments: the draw result. THE sensitive table.
-- ---------------------------------------------------------------------
create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  giver_id uuid not null,
  receiver_id uuid not null,
  gift_bought_at timestamptz,
  gift_received_at timestamptz,
  revealed_at timestamptz,
  santa_last_read_at timestamptz not null default now(),
  recipient_last_read_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check (giver_id <> receiver_id),
  unique (group_id, giver_id),
  unique (group_id, receiver_id),
  foreign key (group_id, giver_id)
    references public.group_members (group_id, user_id) on delete cascade,
  foreign key (group_id, receiver_id)
    references public.group_members (group_id, user_id) on delete cascade
);

-- ---------------------------------------------------------------------
-- Anonymous chat. One thread per assignment. Messages carry only the
-- side of the sender, never a user id.
-- ---------------------------------------------------------------------
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  sender_side public.chat_side not null,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index messages_thread_idx on public.messages (assignment_id, created_at);

-- ---------------------------------------------------------------------
-- In-app notifications (+ e-mail queue flag)
-- ---------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  group_id uuid references public.groups (id) on delete cascade,
  type text not null,
  data jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  email_pending boolean not null default false,
  emailed_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_email_queue_idx on public.notifications (created_at) where email_pending;
