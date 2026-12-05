-- =====================================================================
-- Gift swipe ("Тиндер подарков") and AI gift ideas, same security model
-- as the wishlist:
--   * gift_swipes: what a member liked / disliked in the swipe deck. The
--     owner reads and writes; the owner's Santa can read (like a wishlist).
--   * wishlists.swipe_summary: a short note for the Santa, written by the
--     owner (optionally drafted by AI from the swipes).
--   * gift_idea_runs: AI gift ideas a Santa generated for their recipient.
--     Only that Santa sees them, and only while the pair still exists.
--   * ai_requests: log of AI calls, written only by take_ai_slot(), which
--     enforces per-user hourly limits and a whole-app daily cap atomically.
--
-- Rollback (loses every swipe, note and idea run):
--   drop function public.take_ai_slot(text);
--   drop table public.ai_requests, public.gift_idea_runs, public.gift_swipes;
--   alter table public.wishlists drop column swipe_summary;
--   and restore purge_expired_personal_data() from 20261205000001.
-- =====================================================================

create table public.gift_swipes (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null,
  user_id uuid not null,
  card_key text not null check (char_length(card_key) between 1 and 120),
  source text not null check (source in ('bank', 'ai')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text check (description is null or char_length(description) <= 300),
  emoji text check (emoji is null or char_length(emoji) <= 16),
  category text not null check (char_length(category) between 1 and 30),
  price_min integer not null check (price_min >= 0 and price_min <= 100000000),
  price_max integer not null check (price_max >= price_min and price_max <= 100000000),
  verdict text not null check (verdict in ('like', 'superlike', 'dislike')),
  created_at timestamptz not null default now(),
  unique (group_id, user_id, card_key),
  foreign key (group_id, user_id)
    references public.group_members (group_id, user_id) on delete cascade
);

create index gift_swipes_owner_idx on public.gift_swipes (group_id, user_id, created_at);

alter table public.wishlists
  add column swipe_summary text
    check (swipe_summary is null or char_length(swipe_summary) <= 2000);

create table public.gift_idea_runs (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  giver_id uuid not null,
  receiver_id uuid not null,
  ideas jsonb not null check (jsonb_typeof(ideas) = 'array' and jsonb_array_length(ideas) <= 10),
  created_at timestamptz not null default now(),
  foreign key (group_id, giver_id)
    references public.group_members (group_id, user_id) on delete cascade,
  foreign key (group_id, receiver_id)
    references public.group_members (group_id, user_id) on delete cascade
);

create index gift_idea_runs_giver_idx on public.gift_idea_runs (group_id, giver_id, created_at desc);

create table public.ai_requests (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('swipe_cards', 'summary', 'gift_ideas', 'product_picks')),
  created_at timestamptz not null default now()
);

create index ai_requests_user_idx on public.ai_requests (user_id, kind, created_at desc);
create index ai_requests_created_idx on public.ai_requests (created_at);

-- ---------------------------------------------------------------------
-- Grants (default-deny, then the minimum each role needs)
-- ---------------------------------------------------------------------
revoke all on public.gift_swipes, public.gift_idea_runs, public.ai_requests
  from anon, authenticated;

grant select, insert, update (verdict, created_at), delete on public.gift_swipes to authenticated;
grant update (swipe_summary) on public.wishlists to authenticated;
grant select, insert on public.gift_idea_runs to authenticated;
grant select on public.ai_requests to authenticated;

grant all on public.gift_swipes, public.gift_idea_runs, public.ai_requests to service_role;

alter table public.gift_swipes enable row level security;
alter table public.gift_idea_runs enable row level security;
alter table public.ai_requests enable row level security;

-- gift_swipes: owner reads/writes; the owner's Santa can read.
create policy "gift_swipes: owner or santa reads" on public.gift_swipes
  for select to authenticated
  using (user_id = (select auth.uid()) or private.is_santa_of(group_id, user_id));

create policy "gift_swipes: owner inserts" on public.gift_swipes
  for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_group_member(group_id));

create policy "gift_swipes: owner updates" on public.gift_swipes
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "gift_swipes: owner deletes" on public.gift_swipes
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- gift_idea_runs: only the Santa who made them, only for their current recipient.
create policy "gift_idea_runs: santa reads" on public.gift_idea_runs
  for select to authenticated
  using (giver_id = (select auth.uid()) and private.is_santa_of(group_id, receiver_id));

create policy "gift_idea_runs: santa inserts" on public.gift_idea_runs
  for insert to authenticated
  with check (giver_id = (select auth.uid()) and private.is_santa_of(group_id, receiver_id));

-- ai_requests: own rows readable; rows are written only by take_ai_slot().
create policy "ai_requests: own reads" on public.ai_requests
  for select to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- One AI call = one slot. Count and insert happen under a lock, so
-- parallel requests cannot all slip under the limit. Limits live here,
-- not in the caller, so the browser cannot raise them.
-- ---------------------------------------------------------------------
create or replace function public.take_ai_slot(p_kind text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_limit integer;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  v_limit := case p_kind
    when 'swipe_cards' then 20
    when 'summary' then 10
    when 'gift_ideas' then 10
    -- web search on Kaspi / Wildberries: the most expensive call
    when 'product_picks' then 5
  end;
  if v_limit is null then
    raise exception 'invalid_kind';
  end if;

  perform pg_advisory_xact_lock(hashtext('ai_requests:' || v_uid::text));
  select count(*) into v_count
  from public.ai_requests
  where user_id = v_uid and kind = p_kind and created_at > now() - interval '1 hour';
  if v_count >= v_limit then
    return false;
  end if;

  -- whole-app daily cap: bounds what a shared API key can spend
  perform pg_advisory_xact_lock(hashtext('ai_requests:all'));
  select count(*) into v_count from public.ai_requests where created_at > now() - interval '1 day';
  if v_count >= 1000 then
    return false;
  end if;

  insert into public.ai_requests (user_id, kind) values (v_uid, p_kind);
  return true;
end;
$$;

revoke all on function public.take_ai_slot(text) from public, anon;
grant execute on function public.take_ai_slot(text) to authenticated;

-- ---------------------------------------------------------------------
-- Daily purge also drops AI call logs older than two days.
-- ---------------------------------------------------------------------
create or replace function public.purge_expired_personal_data()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_delivery integer;
  v_invites integer;
  v_ai integer;
begin
  with d as (
    delete from public.delivery_preferences p
    using public.groups g
    where g.id = p.group_id and g.exchange_date < private.local_today(g.timezone) - 7
    returning 1
  )
  select count(*) into v_delivery from d;

  update public.assignments a
  set delivery_note = null, pickup_code = null
  from public.groups g
  where g.id = a.group_id and g.exchange_date < private.local_today(g.timezone) - 7
    and (a.delivery_note is not null or a.pickup_code is not null);

  with i as (
    delete from public.group_invites v
    using public.groups g
    where g.id = v.group_id and g.exchange_date < private.local_today(g.timezone) - 30
    returning 1
  )
  select count(*) into v_invites from i;

  with r as (
    delete from public.ai_requests where created_at < now() - interval '2 days'
    returning 1
  )
  select count(*) into v_ai from r;

  return jsonb_build_object('delivery', v_delivery, 'invites', v_invites, 'ai_requests', v_ai);
end;
$$;
