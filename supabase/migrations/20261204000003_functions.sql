-- =====================================================================
-- Business logic functions (RPC).
--
-- Conventions:
--   * public.* functions are callable through the API. Each one checks the
--     caller's rights itself (auth.uid()) and raises an exception whose
--     message is a stable machine code (e.g. 'not_organizer') that the app
--     translates for the user.
--   * Functions that must never be called by end users (draw commit, email
--     queue, account deletion prep) are granted to service_role only.
--   * No function ever returns a giver id to anyone but the giver, except
--     after the giver explicitly reveals themselves.
-- =====================================================================

-- groups are deleted through delete_group() (so members get notified)
drop policy if exists "groups: organizer deletes" on public.groups;
revoke delete on public.groups from authenticated;

-- owners may list their own avatar folder (needed to replace/delete files)
create policy "avatars: owner reads own folder" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------
-- Internal helpers
-- ---------------------------------------------------------------------
create or replace function private.notify(
  p_user_id uuid,
  p_group_id uuid,
  p_type text,
  p_data jsonb,
  p_email boolean
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, group_id, type, data, email_pending)
  values (p_user_id, p_group_id, p_type, coalesce(p_data, '{}'::jsonb), p_email);
$$;

create or replace function private.is_excluded(p_group_id uuid, p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.exclusions x
    where x.group_id = p_group_id
      and x.user_a = least(p_a, p_b)
      and x.user_b = greatest(p_a, p_b)
  );
$$;

create or replace function private.normalize_invite_code(p_code text)
returns text
language sql
immutable
set search_path = ''
as $$
  select replace(upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')), 'O', '0');
$$;

create or replace function private.local_today(p_timezone text)
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone p_timezone)::date;
$$;

create or replace function private.display_name(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.display_name from public.profiles p where p.id = p_user_id;
$$;

-- Removes a member from a group. If the draw already happened, the chain
-- is repaired so nobody is left without a recipient:
--   X leaves, A -> X -> B  becomes  A -> B.
-- If A -> B is forbidden by an exclusion, we look for another pair C -> D
-- to swap with (A -> D, C -> B). Messages of rebuilt threads are dropped
-- because the people on the other side changed.
create or replace function private.remove_member_internal(p_group_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group public.groups%rowtype;
  v_giver uuid;     -- who was giving to the leaving member
  v_receiver uuid;  -- whom the leaving member was giving to
  v_swap public.assignments%rowtype;
begin
  select * into v_group from public.groups where id = p_group_id for update;
  if not found then
    return;
  end if;

  if v_group.status = 'drawn' then
    select a.giver_id into v_giver from public.assignments a
      where a.group_id = p_group_id and a.receiver_id = p_user_id;
    select a.receiver_id into v_receiver from public.assignments a
      where a.group_id = p_group_id and a.giver_id = p_user_id;
  end if;

  -- cascades: wishlist, items, exclusions, both assignments + their chats
  delete from public.group_members where group_id = p_group_id and user_id = p_user_id;

  if v_giver is null or v_receiver is null then
    return;
  end if;

  if v_giver = v_receiver then
    -- it was a 2-person loop: the remaining person has nobody to pair with
    perform private.notify(v_giver, p_group_id, 'recipient_left',
      jsonb_build_object('group_name', v_group.name), true);
    return;
  end if;

  if not private.is_excluded(p_group_id, v_giver, v_receiver) then
    insert into public.assignments (group_id, giver_id, receiver_id)
    values (p_group_id, v_giver, v_receiver);
    perform private.notify(v_giver, p_group_id, 'recipient_changed',
      jsonb_build_object('group_name', v_group.name), true);
    return;
  end if;

  -- A -> B is excluded: find C -> D so that A -> D and C -> B are allowed.
  select a.* into v_swap
  from public.assignments a
  where a.group_id = p_group_id
    and a.receiver_id <> v_giver
    and a.giver_id <> v_receiver
    and not private.is_excluded(p_group_id, v_giver, a.receiver_id)
    and not private.is_excluded(p_group_id, a.giver_id, v_receiver)
  order by random()
  limit 1;

  if found then
    delete from public.assignments where id = v_swap.id;
    insert into public.assignments (group_id, giver_id, receiver_id)
    values (p_group_id, v_giver, v_swap.receiver_id),
           (p_group_id, v_swap.giver_id, v_receiver);
    perform private.notify(v_giver, p_group_id, 'recipient_changed',
      jsonb_build_object('group_name', v_group.name), true);
    perform private.notify(v_swap.giver_id, p_group_id, 'recipient_changed',
      jsonb_build_object('group_name', v_group.name), true);
  else
    perform private.notify(v_giver, p_group_id, 'recipient_left',
      jsonb_build_object('group_name', v_group.name), true);
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Groups
-- ---------------------------------------------------------------------
create or replace function public.create_group(
  p_name text,
  p_budget integer,
  p_currency text,
  p_draw_at timestamptz,
  p_exchange_date date,
  p_timezone text default 'Asia/Almaty',
  p_description text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_tz text := coalesce(nullif(btrim(p_timezone), ''), 'Asia/Almaty');
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = v_tz) then
    v_tz := 'Asia/Almaty';
  end if;
  if p_draw_at is null or p_exchange_date is null then
    raise exception 'invalid_dates';
  end if;
  if p_draw_at < now() - interval '5 minutes' then
    raise exception 'draw_in_past';
  end if;
  if (p_draw_at at time zone v_tz)::date > p_exchange_date then
    raise exception 'draw_after_exchange';
  end if;
  if (select count(*) from public.groups g
      where g.created_by = v_uid and g.created_at > now() - interval '1 day') >= 20 then
    raise exception 'rate_limited';
  end if;

  for i in 1..5 loop
    begin
      insert into public.groups (name, description, budget, currency, draw_at, exchange_date, timezone, created_by)
      values (btrim(p_name), nullif(btrim(p_description), ''), p_budget, coalesce(p_currency, 'KZT'),
              p_draw_at, p_exchange_date, v_tz, v_uid)
      returning id into v_id;
      exit;
    exception when unique_violation then
      if i = 5 then raise; end if; -- invite code collision: just retry
    end;
  end loop;

  insert into public.group_members (group_id, user_id, role) values (v_id, v_uid, 'organizer');
  insert into public.wishlists (group_id, user_id) values (v_id, v_uid);
  return v_id;
end;
$$;

create or replace function public.update_group(
  p_group_id uuid,
  p_name text,
  p_budget integer,
  p_currency text,
  p_draw_at timestamptz,
  p_exchange_date date,
  p_description text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group public.groups%rowtype;
  v_draw_at timestamptz;
begin
  if not private.is_group_organizer(p_group_id) then
    raise exception 'not_organizer';
  end if;
  select * into v_group from public.groups where id = p_group_id for update;

  -- after the draw the draw date is history and cannot change
  v_draw_at := case when v_group.status = 'open' then p_draw_at else v_group.draw_at end;

  if v_draw_at is null or p_exchange_date is null then
    raise exception 'invalid_dates';
  end if;
  if v_group.status = 'open' and v_draw_at <> v_group.draw_at and v_draw_at < now() - interval '5 minutes' then
    raise exception 'draw_in_past';
  end if;
  if (v_draw_at at time zone v_group.timezone)::date > p_exchange_date then
    raise exception 'draw_after_exchange';
  end if;

  update public.groups
  set name = btrim(p_name),
      description = nullif(btrim(p_description), ''),
      budget = p_budget,
      currency = coalesce(p_currency, currency),
      draw_at = v_draw_at,
      exchange_date = p_exchange_date,
      draw_error = case when v_draw_at <> v_group.draw_at then null else draw_error end
  where id = p_group_id;
end;
$$;

create or replace function public.delete_group(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  if not private.is_group_organizer(p_group_id) then
    raise exception 'not_organizer';
  end if;
  select name into v_name from public.groups where id = p_group_id;

  insert into public.notifications (user_id, group_id, type, data, email_pending)
  select m.user_id, null, 'group_deleted', jsonb_build_object('group_name', v_name), false
  from public.group_members m
  where m.group_id = p_group_id and m.user_id <> auth.uid();

  delete from public.groups where id = p_group_id;
end;
$$;

create or replace function public.regenerate_invite_code(p_group_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
begin
  if not private.is_group_organizer(p_group_id) then
    raise exception 'not_organizer';
  end if;
  for i in 1..5 loop
    begin
      update public.groups set invite_code = private.generate_invite_code()
      where id = p_group_id
      returning invite_code into v_code;
      exit;
    exception when unique_violation then
      if i = 5 then raise; end if;
    end;
  end loop;
  return v_code;
end;
$$;

-- What a logged-in user may see before joining: just enough to decide.
create or replace function public.get_invite_preview(p_code text)
returns table (
  group_id uuid,
  name text,
  budget integer,
  currency text,
  exchange_date date,
  status public.group_status,
  member_count integer,
  organizer_name text,
  is_member boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select g.id, g.name, g.budget, g.currency, g.exchange_date, g.status,
         (select count(*)::int from public.group_members m where m.group_id = g.id),
         (select p.display_name from public.group_members m
            join public.profiles p on p.id = m.user_id
            where m.group_id = g.id and m.role = 'organizer'
            order by m.joined_at limit 1),
         exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id = auth.uid())
  from public.groups g
  where auth.uid() is not null
    and g.invite_code = private.normalize_invite_code(p_code);
$$;

create or replace function public.join_group(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_group public.groups%rowtype;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  select * into v_group from public.groups
  where invite_code = private.normalize_invite_code(p_code)
  for update;
  if not found then
    raise exception 'invalid_code';
  end if;

  if exists (select 1 from public.group_members where group_id = v_group.id and user_id = v_uid) then
    return v_group.id;
  end if;
  if v_group.status <> 'open' then
    raise exception 'group_closed';
  end if;
  if (select count(*) from public.group_members where group_id = v_group.id) >= 500 then
    raise exception 'group_full';
  end if;

  insert into public.group_members (group_id, user_id, role) values (v_group.id, v_uid, 'member');
  insert into public.wishlists (group_id, user_id) values (v_group.id, v_uid);

  insert into public.notifications (user_id, group_id, type, data, email_pending)
  select m.user_id, v_group.id, 'member_joined',
         jsonb_build_object('group_name', v_group.name, 'name', private.display_name(v_uid)),
         false
  from public.group_members m
  where m.group_id = v_group.id and m.role = 'organizer' and m.user_id <> v_uid;

  return v_group.id;
end;
$$;

create or replace function public.leave_group(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_group_member(p_group_id) then
    raise exception 'not_a_member';
  end if;
  if private.is_group_organizer(p_group_id) then
    raise exception 'organizer_cannot_leave';
  end if;
  perform private.remove_member_internal(p_group_id, auth.uid());
end;
$$;

create or replace function public.remove_member(p_group_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  if not private.is_group_organizer(p_group_id) then
    raise exception 'not_organizer';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'cannot_remove_self';
  end if;
  if not exists (select 1 from public.group_members where group_id = p_group_id and user_id = p_user_id) then
    raise exception 'not_a_member';
  end if;
  select name into v_name from public.groups where id = p_group_id;
  perform private.remove_member_internal(p_group_id, p_user_id);
  perform private.notify(p_user_id, null, 'removed_from_group',
    jsonb_build_object('group_name', v_name), false);
end;
$$;

-- Organizer view: who has filled in a wishlist (no contents, no pairs).
create or replace function public.get_members_overview(p_group_id uuid)
returns table (user_id uuid, has_wishlist boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_group_organizer(p_group_id) then
    raise exception 'not_organizer';
  end if;
  return query
  select m.user_id,
         exists (select 1 from public.wishlist_items i where i.group_id = m.group_id and i.user_id = m.user_id)
         or exists (select 1 from public.wishlists w
                    where w.group_id = m.group_id and w.user_id = m.user_id
                      and (coalesce(w.dont_gift, '') <> '' or coalesce(w.sizes, '') <> ''
                           or coalesce(w.interests, '') <> ''))
  from public.group_members m
  where m.group_id = p_group_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Draw (service_role only — the algorithm runs on the server, the DB
-- re-validates the result before storing it).
-- ---------------------------------------------------------------------
create or replace function public.commit_draw(p_group_id uuid, p_pairs jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group public.groups%rowtype;
  v_members uuid[];
  v_n integer;
  v_ok boolean;
begin
  select * into v_group from public.groups where id = p_group_id for update;
  if not found then
    raise exception 'group_not_found';
  end if;
  if v_group.status <> 'open' then
    raise exception 'already_drawn';
  end if;

  select coalesce(array_agg(m.user_id), '{}') into v_members
  from public.group_members m where m.group_id = p_group_id;
  v_n := coalesce(array_length(v_members, 1), 0);
  if v_n < 3 then
    raise exception 'not_enough_members';
  end if;
  if p_pairs is null or jsonb_typeof(p_pairs) <> 'array' or jsonb_array_length(p_pairs) <> v_n then
    raise exception 'invalid_draw';
  end if;

  with pairs as (
    select (e ->> 'giver')::uuid as giver, (e ->> 'receiver')::uuid as receiver
    from jsonb_array_elements(p_pairs) e
  )
  select
    (select count(distinct giver) from pairs) = v_n
    and (select count(distinct receiver) from pairs) = v_n
    and not exists (select 1 from pairs where giver is null or receiver is null or giver = receiver)
    and not exists (select 1 from pairs where not (giver = any (v_members)) or not (receiver = any (v_members)))
    and not exists (
      select 1 from pairs p
      join public.exclusions x
        on x.group_id = p_group_id
       and x.user_a = least(p.giver, p.receiver)
       and x.user_b = greatest(p.giver, p.receiver)
    )
  into v_ok;

  if not v_ok then
    raise exception 'invalid_draw';
  end if;

  insert into public.assignments (group_id, giver_id, receiver_id)
  select p_group_id, (e ->> 'giver')::uuid, (e ->> 'receiver')::uuid
  from jsonb_array_elements(p_pairs) e;

  update public.groups
  set status = 'drawn', drawn_at = now(), draw_error = null
  where id = p_group_id;

  insert into public.notifications (user_id, group_id, type, data, email_pending)
  select m.user_id, p_group_id, 'draw_done', jsonb_build_object('group_name', v_group.name), true
  from public.group_members m where m.group_id = p_group_id;
end;
$$;

-- Records why an automatic draw could not run; notifies organizers once
-- per distinct reason.
create or replace function public.record_draw_failure(p_group_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  update public.groups
  set draw_error = p_reason
  where id = p_group_id and status = 'open' and draw_error is distinct from p_reason
  returning name into v_name;

  if found then
    insert into public.notifications (user_id, group_id, type, data, email_pending)
    select m.user_id, p_group_id, 'draw_failed',
           jsonb_build_object('group_name', v_name, 'reason', p_reason), true
    from public.group_members m
    where m.group_id = p_group_id and m.role = 'organizer';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- After the draw: my two roles in a group.
--   as_santa      — whom I give to (I know who it is)
--   as_recipient  — my Santa (anonymous until they reveal themselves)
-- ---------------------------------------------------------------------
create or replace function public.get_my_exchange(p_group_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_as_santa jsonb;
  v_as_recipient jsonb;
begin
  if not private.is_group_member(p_group_id) then
    raise exception 'not_a_member';
  end if;

  select jsonb_build_object(
    'thread_id', a.id,
    'receiver_id', a.receiver_id,
    'gift_bought_at', a.gift_bought_at,
    'gift_received_at', a.gift_received_at,
    'revealed_at', a.revealed_at,
    'unread', (select count(*) from public.messages m
               where m.assignment_id = a.id and m.sender_side = 'recipient'
                 and m.created_at > a.santa_last_read_at)
  )
  into v_as_santa
  from public.assignments a
  where a.group_id = p_group_id and a.giver_id = v_uid;

  select jsonb_build_object(
    'thread_id', a.id,
    'gift_bought', a.gift_bought_at is not null,
    'gift_received_at', a.gift_received_at,
    'revealed_at', a.revealed_at,
    'santa_id', case when a.revealed_at is not null then a.giver_id end,
    'unread', (select count(*) from public.messages m
               where m.assignment_id = a.id and m.sender_side = 'santa'
                 and m.created_at > a.recipient_last_read_at)
  )
  into v_as_recipient
  from public.assignments a
  where a.group_id = p_group_id and a.receiver_id = v_uid;

  return jsonb_build_object('as_santa', v_as_santa, 'as_recipient', v_as_recipient);
end;
$$;

-- Aggregated progress, no names attached.
create or replace function public.get_group_progress(p_group_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_group_member(p_group_id) then
    raise exception 'not_a_member';
  end if;
  return (
    select jsonb_build_object(
      'members', (select count(*) from public.group_members m where m.group_id = p_group_id),
      'pairs', count(*),
      'bought', count(*) filter (where a.gift_bought_at is not null),
      'received', count(*) filter (where a.gift_received_at is not null),
      'revealed', count(*) filter (where a.revealed_at is not null)
    )
    from public.assignments a
    where a.group_id = p_group_id
  );
end;
$$;

create or replace function public.mark_gift_bought(p_group_id uuid, p_value boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a public.assignments%rowtype;
  v_was_bought boolean;
begin
  select * into v_a from public.assignments
  where group_id = p_group_id and giver_id = auth.uid()
  for update;
  if not found then
    raise exception 'no_assignment';
  end if;
  v_was_bought := v_a.gift_bought_at is not null;

  update public.assignments
  set gift_bought_at = case when p_value then coalesce(gift_bought_at, now()) else null end
  where id = v_a.id;

  if p_value and not v_was_bought then
    perform private.notify(v_a.receiver_id, p_group_id, 'gift_bought',
      jsonb_build_object('group_name', (select name from public.groups where id = p_group_id)), false);
  end if;
end;
$$;

create or replace function public.mark_gift_received(p_group_id uuid, p_value boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a public.assignments%rowtype;
  v_was_received boolean;
begin
  select * into v_a from public.assignments
  where group_id = p_group_id and receiver_id = auth.uid()
  for update;
  if not found then
    raise exception 'no_assignment';
  end if;
  v_was_received := v_a.gift_received_at is not null;

  update public.assignments
  set gift_received_at = case when p_value then coalesce(gift_received_at, now()) else null end
  where id = v_a.id;

  if p_value and not v_was_received then
    -- the Santa knows who their recipient is, so the name is fine here
    perform private.notify(v_a.giver_id, p_group_id, 'gift_received',
      jsonb_build_object('group_name', (select name from public.groups where id = p_group_id),
                         'name', private.display_name(v_a.receiver_id)), false);
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Anonymous chat
--   p_as = 'santa'     → I write to my recipient (as their Santa)
--   p_as = 'recipient' → I write to my Santa
-- Notification data.chat says which chat page the *addressee* opens,
-- named after their counterpart: 'santa' or 'recipient'.
-- ---------------------------------------------------------------------
create or replace function public.send_message(p_group_id uuid, p_as public.chat_side, p_body text)
returns public.messages
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a public.assignments%rowtype;
  v_body text := btrim(coalesce(p_body, ''));
  v_msg public.messages;
  v_other uuid;
  v_data jsonb;
begin
  if p_as = 'santa' then
    select * into v_a from public.assignments where group_id = p_group_id and giver_id = auth.uid();
  else
    select * into v_a from public.assignments where group_id = p_group_id and receiver_id = auth.uid();
  end if;
  if not found then
    raise exception 'no_assignment';
  end if;
  if char_length(v_body) = 0 or char_length(v_body) > 2000 then
    raise exception 'invalid_message';
  end if;
  if (select count(*) from public.messages m
      where m.assignment_id = v_a.id and m.sender_side = p_as
        and m.created_at > now() - interval '1 minute') >= 20 then
    raise exception 'rate_limited';
  end if;

  insert into public.messages (assignment_id, sender_side, body)
  values (v_a.id, p_as, v_body)
  returning * into v_msg;

  if p_as = 'santa' then
    update public.assignments set santa_last_read_at = now() where id = v_a.id;
    v_other := v_a.receiver_id;
    -- the recipient must not learn who writes: no name
    v_data := jsonb_build_object('chat', 'santa');
  else
    update public.assignments set recipient_last_read_at = now() where id = v_a.id;
    v_other := v_a.giver_id;
    v_data := jsonb_build_object('chat', 'recipient', 'name', private.display_name(v_a.receiver_id));
  end if;
  v_data := v_data || jsonb_build_object('group_name', (select name from public.groups where id = p_group_id));

  -- one unread notification per chat: bump it instead of spamming
  update public.notifications
  set data = data || jsonb_build_object('count', coalesce((data ->> 'count')::int, 1) + 1),
      created_at = now()
  where user_id = v_other and group_id = p_group_id and type = 'new_message'
    and data ->> 'chat' = v_data ->> 'chat' and read_at is null;

  if not found then
    perform private.notify(v_other, p_group_id, 'new_message', v_data || '{"count": 1}'::jsonb, true);
  end if;

  return v_msg;
end;
$$;

create or replace function public.mark_thread_read(p_group_id uuid, p_as public.chat_side)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_as = 'santa' then
    update public.assignments set santa_last_read_at = now()
    where group_id = p_group_id and giver_id = auth.uid();
  else
    update public.assignments set recipient_last_read_at = now()
    where group_id = p_group_id and receiver_id = auth.uid();
  end if;

  update public.notifications
  set read_at = now()
  where user_id = auth.uid() and group_id = p_group_id and type = 'new_message' and read_at is null
    and data ->> 'chat' = case when p_as = 'santa' then 'recipient' else 'santa' end;
end;
$$;

-- ---------------------------------------------------------------------
-- Reveal: from the exchange date on, each Santa may reveal themselves.
-- Revealed pairs become visible to the whole group.
-- ---------------------------------------------------------------------
create or replace function public.reveal_myself(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group public.groups%rowtype;
  v_a public.assignments%rowtype;
begin
  select * into v_group from public.groups where id = p_group_id;
  if not found or not private.is_group_member(p_group_id) then
    raise exception 'not_a_member';
  end if;
  if private.local_today(v_group.timezone) < v_group.exchange_date then
    raise exception 'too_early_to_reveal';
  end if;

  select * into v_a from public.assignments
  where group_id = p_group_id and giver_id = auth.uid()
  for update;
  if not found then
    raise exception 'no_assignment';
  end if;
  if v_a.revealed_at is not null then
    return;
  end if;

  update public.assignments set revealed_at = now() where id = v_a.id;
  perform private.notify(v_a.receiver_id, p_group_id, 'santa_revealed',
    jsonb_build_object('group_name', v_group.name, 'name', private.display_name(auth.uid())), true);
end;
$$;

create or replace function public.get_reveals(p_group_id uuid)
returns table (giver_id uuid, receiver_id uuid, revealed_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_group_member(p_group_id) then
    raise exception 'not_a_member';
  end if;
  return query
  select a.giver_id, a.receiver_id, a.revealed_at
  from public.assignments a
  where a.group_id = p_group_id and a.revealed_at is not null
  order by a.revealed_at;
end;
$$;

-- ---------------------------------------------------------------------
-- Service jobs (cron / server only)
-- ---------------------------------------------------------------------

-- Reminders 3 days, 1 day before and on the exchange day (group's local
-- time). Idempotent: one reminder per user/group/day-offset.
create or replace function public.queue_exchange_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  with due as (
    select g.id as group_id, g.name, (g.exchange_date - private.local_today(g.timezone)) as days
    from public.groups g
    where g.status = 'drawn'
      and (g.exchange_date - private.local_today(g.timezone)) in (0, 1, 3)
  ),
  ins as (
    insert into public.notifications (user_id, group_id, type, data, email_pending)
    select m.user_id, d.group_id, 'exchange_soon',
           jsonb_build_object(
             'group_name', d.name,
             'days', d.days,
             'not_bought', exists (select 1 from public.assignments a
                                   where a.group_id = d.group_id and a.giver_id = m.user_id
                                     and a.gift_bought_at is null)),
           true
    from due d
    join public.group_members m on m.group_id = d.group_id
    where not exists (
      select 1 from public.notifications n
      where n.user_id = m.user_id and n.group_id = d.group_id and n.type = 'exchange_soon'
        and (n.data ->> 'days')::int = d.days
    )
    returning 1
  )
  select count(*) into v_count from ins;
  return v_count;
end;
$$;

-- Atomically takes a batch of pending e-mails off the queue.
create or replace function public.claim_email_batch(p_limit integer default 50)
returns table (
  notification_id uuid,
  user_id uuid,
  group_id uuid,
  type text,
  data jsonb,
  email text,
  display_name text,
  locale text,
  email_notifications boolean
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  with batch as (
    select n.id
    from public.notifications n
    where n.email_pending
    order by n.created_at
    limit greatest(1, least(p_limit, 200))
    for update skip locked
  ),
  claimed as (
    update public.notifications n
    set email_pending = false
    from batch
    where n.id = batch.id
    returning n.id, n.user_id, n.group_id, n.type, n.data, n.read_at
  )
  select c.id, c.user_id, c.group_id, c.type, c.data,
         u.email::text, p.display_name, p.locale, p.email_notifications
  from claimed c
  join public.profiles p on p.id = c.user_id
  join better_auth."user" u on u.id = c.user_id
  where c.read_at is null
    and u."emailVerified"
    and u.email not like '%.invalid';
end;
$$;

-- Prepares a user for deletion: hands over or deletes their groups and
-- repairs draw chains. The auth user itself is deleted afterwards by the
-- server through Better Auth (deleteUser), which cascades everything else.
create or replace function public.prepare_account_deletion(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_next uuid;
begin
  for r in
    select m.group_id, m.role from public.group_members m where m.user_id = p_user_id
  loop
    if r.role = 'organizer' and not exists (
      select 1 from public.group_members m
      where m.group_id = r.group_id and m.role = 'organizer' and m.user_id <> p_user_id
    ) then
      select m.user_id into v_next
      from public.group_members m
      where m.group_id = r.group_id and m.user_id <> p_user_id
      order by m.joined_at
      limit 1;

      if v_next is null then
        delete from public.groups where id = r.group_id;
        continue;
      end if;

      update public.group_members set role = 'organizer'
      where group_id = r.group_id and user_id = v_next;
      perform private.notify(v_next, r.group_id, 'organizer_transferred',
        jsonb_build_object('group_name', (select name from public.groups where id = r.group_id)), true);
    end if;

    perform private.remove_member_internal(r.group_id, p_user_id);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------
revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;

revoke all on function
  public.create_group(text, integer, text, timestamptz, date, text, text),
  public.update_group(uuid, text, integer, text, timestamptz, date, text),
  public.delete_group(uuid),
  public.regenerate_invite_code(uuid),
  public.get_invite_preview(text),
  public.join_group(text),
  public.leave_group(uuid),
  public.remove_member(uuid, uuid),
  public.get_members_overview(uuid),
  public.get_my_exchange(uuid),
  public.get_group_progress(uuid),
  public.mark_gift_bought(uuid, boolean),
  public.mark_gift_received(uuid, boolean),
  public.send_message(uuid, public.chat_side, text),
  public.mark_thread_read(uuid, public.chat_side),
  public.reveal_myself(uuid),
  public.get_reveals(uuid),
  public.commit_draw(uuid, jsonb),
  public.record_draw_failure(uuid, text),
  public.queue_exchange_reminders(),
  public.claim_email_batch(integer),
  public.prepare_account_deletion(uuid)
  from public, anon, authenticated;

grant execute on function
  public.create_group(text, integer, text, timestamptz, date, text, text),
  public.update_group(uuid, text, integer, text, timestamptz, date, text),
  public.delete_group(uuid),
  public.regenerate_invite_code(uuid),
  public.get_invite_preview(text),
  public.join_group(text),
  public.leave_group(uuid),
  public.remove_member(uuid, uuid),
  public.get_members_overview(uuid),
  public.get_my_exchange(uuid),
  public.get_group_progress(uuid),
  public.mark_gift_bought(uuid, boolean),
  public.mark_gift_received(uuid, boolean),
  public.send_message(uuid, public.chat_side, text),
  public.mark_thread_read(uuid, public.chat_side),
  public.reveal_myself(uuid),
  public.get_reveals(uuid)
  to authenticated;

grant execute on function
  public.commit_draw(uuid, jsonb),
  public.record_draw_failure(uuid, text),
  public.queue_exchange_reminders(),
  public.claim_email_batch(integer),
  public.prepare_account_deletion(uuid)
  to service_role;
