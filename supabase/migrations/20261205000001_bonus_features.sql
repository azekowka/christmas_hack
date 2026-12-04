-- =====================================================================
-- Bonus features, same security model as the core:
--   * thanks note + gift photo (private bucket, the pair only; the group
--     sees it once the Santa has revealed themselves)
--   * anonymous delivery: the recipient tells only their Santa how to get
--     the gift; the Santa marks it sent with a note and a pickup code,
--     still without a name. Delivery details are purged after the exchange.
--   * joint gifts: pooled gifts hidden from the person they are for
--   * corporate mode: departments, CSV import, bulk e-mail invites
--   * language chosen at sign-up
-- =====================================================================

-- ---------------------------------------------------------------------
-- Language from sign-up metadata
-- ---------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_locale text := coalesce(new.raw_user_meta_data ->> 'locale', 'ru');
begin
  v_name := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Санта'
  );
  if v_locale not in ('ru', 'kk', 'en') then
    v_locale := 'ru';
  end if;
  insert into public.profiles (id, display_name, locale)
  values (new.id, left(v_name, 60), v_locale);
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Thanks, gift photo and delivery status live on the pair itself
-- ---------------------------------------------------------------------
alter table public.assignments
  add column thanks_message text check (thanks_message is null or char_length(thanks_message) between 1 and 1000),
  add column thanks_at timestamptz,
  add column gift_photo_path text check (gift_photo_path is null or char_length(gift_photo_path) <= 200),
  add column gift_sent_at timestamptz,
  add column delivery_note text check (delivery_note is null or char_length(delivery_note) <= 500),
  add column pickup_code text check (pickup_code is null or pickup_code ~ '^[0-9]{4}$');

-- Gift photos: private bucket, path <assignment_id>/<random>.webp
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gift-photos', 'gift-photos', false, 3145728, array['image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Read: both sides of the pair, or the whole group once the Santa revealed.
-- Write: only the recipient (it is their photo of the gift they received).
create or replace function private.gift_photo_access(p_folder text, p_write boolean)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.assignments a
    where a.id::text = p_folder
      and (
        a.receiver_id = auth.uid()
        or (not p_write and (
          a.giver_id = auth.uid()
          or (a.revealed_at is not null and private.is_group_member(a.group_id))
        ))
      )
  );
$$;

create policy "gift-photos: read" on storage.objects
  for select to authenticated
  using (bucket_id = 'gift-photos' and private.gift_photo_access((storage.foldername(name))[1], false));

create policy "gift-photos: recipient uploads" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'gift-photos' and private.gift_photo_access((storage.foldername(name))[1], true));

create policy "gift-photos: recipient updates" on storage.objects
  for update to authenticated
  using (bucket_id = 'gift-photos' and private.gift_photo_access((storage.foldername(name))[1], true));

create policy "gift-photos: recipient deletes" on storage.objects
  for delete to authenticated
  using (bucket_id = 'gift-photos' and private.gift_photo_access((storage.foldername(name))[1], true));

-- The recipient thanks their (still anonymous) Santa. Thanking implies the
-- gift arrived. p_photo_path replaces the photo; null removes it.
create or replace function public.send_thanks(p_group_id uuid, p_message text, p_photo_path text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a public.assignments%rowtype;
  v_msg text := nullif(btrim(coalesce(p_message, '')), '');
  v_path text := nullif(btrim(coalesce(p_photo_path, '')), '');
begin
  select * into v_a from public.assignments
  where group_id = p_group_id and receiver_id = auth.uid()
  for update;
  if not found then
    raise exception 'no_assignment';
  end if;
  if v_msg is null and v_path is null then
    raise exception 'invalid_thanks';
  end if;
  if char_length(coalesce(v_msg, '')) > 1000 then
    raise exception 'invalid_thanks';
  end if;
  if v_path is not null and v_path !~ ('^' || v_a.id::text || '/[A-Za-z0-9-]{1,64}\.webp$') then
    raise exception 'invalid_thanks';
  end if;

  update public.assignments
  set thanks_message = v_msg,
      gift_photo_path = v_path,
      thanks_at = coalesce(thanks_at, now()),
      gift_received_at = coalesce(gift_received_at, now())
  where id = v_a.id;

  if v_a.thanks_at is null then
    -- the Santa knows who their recipient is, so the name is fine here
    perform private.notify(v_a.giver_id, p_group_id, 'thanks_received',
      jsonb_build_object('group_name', (select name from public.groups where id = p_group_id),
                         'name', private.display_name(v_a.receiver_id)), true);
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Anonymous delivery
-- ---------------------------------------------------------------------
create type public.delivery_method as enum ('in_person', 'office', 'pickup_point', 'address');

-- How the recipient wants to get the gift. Like the wishlist: visible to
-- the owner and to the owner's Santa only.
create table public.delivery_preferences (
  group_id uuid not null,
  user_id uuid not null,
  method public.delivery_method not null default 'in_person',
  details text check (details is null or char_length(details) <= 500),
  updated_at timestamptz not null default now(),
  primary key (group_id, user_id),
  foreign key (group_id, user_id)
    references public.group_members (group_id, user_id) on delete cascade
);

create trigger delivery_preferences_touch before update on public.delivery_preferences
  for each row execute function private.touch_updated_at();

-- The Santa marks the gift as sent / left somewhere. The recipient gets the
-- note and a 4-digit pickup code, never the Santa's name.
create or replace function public.mark_gift_sent(p_group_id uuid, p_sent boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a public.assignments%rowtype;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_bytes bytea := extensions.gen_random_bytes(2);
begin
  select * into v_a from public.assignments
  where group_id = p_group_id and giver_id = auth.uid()
  for update;
  if not found then
    raise exception 'no_assignment';
  end if;
  if char_length(coalesce(v_note, '')) > 500 then
    raise exception 'validation';
  end if;

  if not p_sent then
    update public.assignments
    set gift_sent_at = null, delivery_note = null, pickup_code = null
    where id = v_a.id;
    return;
  end if;

  update public.assignments
  set gift_sent_at = coalesce(gift_sent_at, now()),
      gift_bought_at = coalesce(gift_bought_at, now()),
      delivery_note = v_note,
      pickup_code = coalesce(pickup_code,
        lpad((((get_byte(v_bytes, 0) * 256) + get_byte(v_bytes, 1)) % 10000)::text, 4, '0'))
  where id = v_a.id;

  if v_a.gift_sent_at is null then
    perform private.notify(v_a.receiver_id, p_group_id, 'gift_sent',
      jsonb_build_object('group_name', (select name from public.groups where id = p_group_id)), true);
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- My exchange, now with thanks, photo and delivery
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
    'gift_sent_at', a.gift_sent_at,
    'delivery_note', a.delivery_note,
    'pickup_code', a.pickup_code,
    'gift_received_at', a.gift_received_at,
    'revealed_at', a.revealed_at,
    'thanks_message', a.thanks_message,
    'thanks_at', a.thanks_at,
    'gift_photo_path', a.gift_photo_path,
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
    'gift_sent_at', a.gift_sent_at,
    'delivery_note', a.delivery_note,
    'pickup_code', a.pickup_code,
    'gift_received_at', a.gift_received_at,
    'revealed_at', a.revealed_at,
    'santa_id', case when a.revealed_at is not null then a.giver_id end,
    'thanks_message', a.thanks_message,
    'thanks_at', a.thanks_at,
    'gift_photo_path', a.gift_photo_path,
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

-- Revealed pairs (+ thanks and photo, which become public with the reveal)
drop function public.get_reveals(uuid);
create function public.get_reveals(p_group_id uuid)
returns table (
  giver_id uuid,
  receiver_id uuid,
  revealed_at timestamptz,
  thanks_message text,
  gift_photo_path text
)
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
  select a.giver_id, a.receiver_id, a.revealed_at, a.thanks_message, a.gift_photo_path
  from public.assignments a
  where a.group_id = p_group_id and a.revealed_at is not null
  order by a.revealed_at;
end;
$$;

-- ---------------------------------------------------------------------
-- Joint gifts: a pool for a bigger present. If it is for a member, that
-- member cannot see the pool, its contributions or its notifications.
-- ---------------------------------------------------------------------
create table public.joint_gifts (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  for_user_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text check (description is null or char_length(description) <= 1000),
  url text check (url is null or (char_length(url) <= 2000 and url ~* '^https?://')),
  target_amount integer check (target_amount is null or (target_amount > 0 and target_amount <= 100000000)),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (group_id, for_user_id)
    references public.group_members (group_id, user_id) on delete cascade
);

create index joint_gifts_group_idx on public.joint_gifts (group_id, created_at desc);

create table public.joint_gift_contributions (
  gift_id uuid not null references public.joint_gifts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount integer not null check (amount > 0 and amount <= 100000000),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (gift_id, user_id)
);

create or replace function private.can_see_joint_gift(p_gift_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.joint_gifts g
    where g.id = p_gift_id
      and private.is_group_member(g.group_id)
      and g.for_user_id is distinct from auth.uid()
  );
$$;

create or replace function private.joint_gift_open(p_gift_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.joint_gifts g where g.id = p_gift_id and g.closed_at is null);
$$;

create or replace function public.create_joint_gift(
  p_group_id uuid,
  p_title text,
  p_description text default null,
  p_url text default null,
  p_target_amount integer default null,
  p_for_user_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
  v_group_name text;
begin
  if not private.is_group_member(p_group_id) then
    raise exception 'not_a_member';
  end if;
  if p_for_user_id = v_uid then
    raise exception 'validation';
  end if;
  if p_for_user_id is not null and not exists (
    select 1 from public.group_members where group_id = p_group_id and user_id = p_for_user_id
  ) then
    raise exception 'not_a_member';
  end if;
  if (select count(*) from public.joint_gifts g where g.group_id = p_group_id) >= 50 then
    raise exception 'rate_limited';
  end if;

  insert into public.joint_gifts (group_id, created_by, for_user_id, title, description, url, target_amount)
  values (p_group_id, v_uid, p_for_user_id, btrim(p_title), nullif(btrim(p_description), ''),
          nullif(btrim(p_url), ''), p_target_amount)
  returning id into v_id;

  select name into v_group_name from public.groups where id = p_group_id;
  insert into public.notifications (user_id, group_id, type, data, email_pending)
  select m.user_id, p_group_id, 'joint_gift_created',
         jsonb_build_object('group_name', v_group_name, 'name', private.display_name(v_uid),
                            'title', btrim(p_title)),
         false
  from public.group_members m
  where m.group_id = p_group_id and m.user_id <> v_uid
    and m.user_id is distinct from p_for_user_id;

  return v_id;
end;
$$;

-- Only the pool's creator confirms that money actually arrived.
create or replace function public.set_contribution_paid(p_gift_id uuid, p_user_id uuid, p_paid boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.joint_gifts g
    where g.id = p_gift_id and g.created_by = auth.uid() and private.is_group_member(g.group_id)
  ) then
    raise exception 'not_organizer';
  end if;
  update public.joint_gift_contributions
  set paid_at = case when p_paid then coalesce(paid_at, now()) else null end
  where gift_id = p_gift_id and user_id = p_user_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Corporate mode: departments and invites by e-mail
-- ---------------------------------------------------------------------
alter table public.group_members
  add column team text check (team is null or char_length(btrim(team)) between 1 and 60);

-- E-mails of people who may not have an account yet: visible to the
-- organizer only, deleted with the group or by the cleanup job.
create table public.group_invites (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  email text not null check (
    char_length(email) <= 254 and email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  ),
  name text check (name is null or char_length(btrim(name)) between 1 and 60),
  team text check (team is null or char_length(btrim(team)) between 1 and 60),
  invited_by uuid references public.profiles (id) on delete set null,
  sent_at timestamptz,
  send_count integer not null default 0,
  accepted_at timestamptz,
  user_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (group_id, email)
);

-- Imports parsed CSV rows: [{ "email": "...", "name": "...", "team": "..." }].
-- Existing members are matched by e-mail and only get their department.
create or replace function public.import_invites(p_group_id uuid, p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  r jsonb;
  v_email text;
  v_name text;
  v_team text;
  v_member uuid;
  v_added integer := 0;
  v_updated integer := 0;
  v_members integer := 0;
  v_invalid integer := 0;
begin
  if not private.is_group_organizer(p_group_id) then
    raise exception 'not_organizer';
  end if;
  if not private.group_is_open(p_group_id) then
    raise exception 'group_closed';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 500 then
    raise exception 'validation';
  end if;

  for r in select * from jsonb_array_elements(p_rows) loop
    v_email := lower(btrim(coalesce(r ->> 'email', '')));
    v_name := left(nullif(btrim(coalesce(r ->> 'name', '')), ''), 60);
    v_team := left(nullif(btrim(coalesce(r ->> 'team', '')), ''), 60);

    if char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
      v_invalid := v_invalid + 1;
      continue;
    end if;

    select m.user_id into v_member
    from public.group_members m
    join auth.users u on u.id = m.user_id
    where m.group_id = p_group_id and lower(u.email) = v_email;

    if found then
      if v_team is not null then
        update public.group_members set team = v_team where group_id = p_group_id and user_id = v_member;
      end if;
      v_members := v_members + 1;
      continue;
    end if;

    if exists (select 1 from public.group_invites where group_id = p_group_id and email = v_email) then
      update public.group_invites
      set name = coalesce(v_name, name), team = coalesce(v_team, team)
      where group_id = p_group_id and email = v_email;
      v_updated := v_updated + 1;
    else
      if (select count(*) from public.group_invites where group_id = p_group_id) >= 1000 then
        raise exception 'group_full';
      end if;
      insert into public.group_invites (group_id, email, name, team, invited_by)
      values (p_group_id, v_email, v_name, v_team, v_uid);
      v_added := v_added + 1;
    end if;
  end loop;

  return jsonb_build_object('added', v_added, 'updated', v_updated, 'members', v_members, 'invalid', v_invalid);
end;
$$;

-- Takes invites to e-mail now (not accepted, not mailed in the last
-- 10 minutes, at most 5 times) and marks them sent.
create or replace function public.claim_invites_to_send(p_group_id uuid, p_ids uuid[] default null)
returns table (id uuid, email text, name text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_group_organizer(p_group_id) then
    raise exception 'not_organizer';
  end if;
  if not private.group_is_open(p_group_id) then
    raise exception 'group_closed';
  end if;
  return query
  update public.group_invites i
  set sent_at = now(), send_count = i.send_count + 1
  where i.group_id = p_group_id
    and i.accepted_at is null
    and (p_ids is null or i.id = any (p_ids))
    and (i.sent_at is null or i.sent_at < now() - interval '10 minutes')
    and i.send_count < 5
  returning i.id, i.email, i.name;
end;
$$;

create or replace function public.set_member_team(p_group_id uuid, p_user_id uuid, p_team text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_group_organizer(p_group_id) then
    raise exception 'not_organizer';
  end if;
  update public.group_members
  set team = left(nullif(btrim(coalesce(p_team, '')), ''), 60)
  where group_id = p_group_id and user_id = p_user_id;
end;
$$;

-- "Colleagues from one department do not gift each other."
create or replace function public.exclude_within_teams(p_group_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if not private.is_group_organizer(p_group_id) then
    raise exception 'not_organizer';
  end if;
  if not private.group_is_open(p_group_id) then
    raise exception 'already_drawn';
  end if;
  with ins as (
    insert into public.exclusions (group_id, user_a, user_b)
    select p_group_id, a.user_id, b.user_id
    from public.group_members a
    join public.group_members b
      on b.group_id = a.group_id and b.team = a.team and a.user_id < b.user_id
    where a.group_id = p_group_id and a.team is not null
    on conflict (group_id, user_a, user_b) do nothing
    returning 1
  )
  select count(*) into v_count from ins;
  return v_count;
end;
$$;

-- join_group: same as before, plus matching an e-mail invite
create or replace function public.join_group(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_group public.groups%rowtype;
  v_invite public.group_invites%rowtype;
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

  select i.* into v_invite
  from public.group_invites i
  where i.group_id = v_group.id
    and i.email = (select lower(u.email) from auth.users u where u.id = v_uid);

  insert into public.group_members (group_id, user_id, role, team)
  values (v_group.id, v_uid, 'member', v_invite.team);
  insert into public.wishlists (group_id, user_id) values (v_group.id, v_uid);

  if v_invite.id is not null then
    update public.group_invites set accepted_at = now(), user_id = v_uid where id = v_invite.id;
  end if;

  insert into public.notifications (user_id, group_id, type, data, email_pending)
  select m.user_id, v_group.id, 'member_joined',
         jsonb_build_object('group_name', v_group.name, 'name', private.display_name(v_uid)),
         false
  from public.group_members m
  where m.group_id = v_group.id and m.role = 'organizer' and m.user_id <> v_uid;

  return v_group.id;
end;
$$;

-- ---------------------------------------------------------------------
-- Cleanup (cron): delivery details 7 days and invites 30 days after the
-- exchange date are no longer needed — delete them.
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

  return jsonb_build_object('delivery', v_delivery, 'invites', v_invites);
end;
$$;

-- ---------------------------------------------------------------------
-- Privileges and RLS
-- ---------------------------------------------------------------------
revoke all on public.delivery_preferences, public.joint_gifts, public.joint_gift_contributions,
  public.group_invites
  from anon, authenticated;

grant select, insert, update (method, details), delete on public.delivery_preferences to authenticated;
grant select, update (title, description, url, target_amount, closed_at), delete
  on public.joint_gifts to authenticated;
grant select, insert (gift_id, user_id, amount), update (amount), delete
  on public.joint_gift_contributions to authenticated;
grant select, delete on public.group_invites to authenticated;

grant all on public.delivery_preferences, public.joint_gifts, public.joint_gift_contributions,
  public.group_invites
  to service_role;

alter table public.delivery_preferences enable row level security;
alter table public.joint_gifts enable row level security;
alter table public.joint_gift_contributions enable row level security;
alter table public.group_invites enable row level security;

create policy "delivery: owner or santa reads" on public.delivery_preferences
  for select to authenticated
  using (user_id = (select auth.uid()) or private.is_santa_of(group_id, user_id));

create policy "delivery: owner inserts" on public.delivery_preferences
  for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_group_member(group_id));

create policy "delivery: owner updates" on public.delivery_preferences
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "delivery: owner deletes" on public.delivery_preferences
  for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "joint gifts: members except the beneficiary read" on public.joint_gifts
  for select to authenticated
  using (private.is_group_member(group_id) and for_user_id is distinct from (select auth.uid()));

create policy "joint gifts: creator updates" on public.joint_gifts
  for update to authenticated
  using (created_by = (select auth.uid()) and private.is_group_member(group_id))
  with check (created_by = (select auth.uid()));

create policy "joint gifts: creator or organizer deletes" on public.joint_gifts
  for delete to authenticated
  using (
    (created_by = (select auth.uid()) or private.is_group_organizer(group_id))
    and for_user_id is distinct from (select auth.uid())
  );

create policy "contributions: visible with the pool" on public.joint_gift_contributions
  for select to authenticated
  using (private.can_see_joint_gift(gift_id));

create policy "contributions: own, while open" on public.joint_gift_contributions
  for insert to authenticated
  with check (
    user_id = (select auth.uid()) and private.can_see_joint_gift(gift_id) and private.joint_gift_open(gift_id)
  );

create policy "contributions: change own, while open" on public.joint_gift_contributions
  for update to authenticated
  using (user_id = (select auth.uid()) and private.joint_gift_open(gift_id))
  with check (user_id = (select auth.uid()));

create policy "contributions: withdraw own, while open" on public.joint_gift_contributions
  for delete to authenticated
  using (user_id = (select auth.uid()) and private.joint_gift_open(gift_id));

create policy "invites: organizer reads" on public.group_invites
  for select to authenticated
  using (private.is_group_organizer(group_id));

create policy "invites: organizer deletes" on public.group_invites
  for delete to authenticated
  using (private.is_group_organizer(group_id));

-- ---------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------
revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;

revoke all on function
  public.send_thanks(uuid, text, text),
  public.mark_gift_sent(uuid, boolean, text),
  public.get_my_exchange(uuid),
  public.get_reveals(uuid),
  public.create_joint_gift(uuid, text, text, text, integer, uuid),
  public.set_contribution_paid(uuid, uuid, boolean),
  public.import_invites(uuid, jsonb),
  public.claim_invites_to_send(uuid, uuid[]),
  public.set_member_team(uuid, uuid, text),
  public.exclude_within_teams(uuid),
  public.join_group(text),
  public.purge_expired_personal_data()
  from public, anon, authenticated;

grant execute on function
  public.send_thanks(uuid, text, text),
  public.mark_gift_sent(uuid, boolean, text),
  public.get_my_exchange(uuid),
  public.get_reveals(uuid),
  public.create_joint_gift(uuid, text, text, text, integer, uuid),
  public.set_contribution_paid(uuid, uuid, boolean),
  public.import_invites(uuid, jsonb),
  public.claim_invites_to_send(uuid, uuid[]),
  public.set_member_team(uuid, uuid, text),
  public.exclude_within_teams(uuid),
  public.join_group(text)
  to authenticated;

grant execute on function public.purge_expired_personal_data() to service_role;
