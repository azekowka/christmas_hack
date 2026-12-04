-- =====================================================================
-- Row Level Security, grants and policy helpers.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Policy helpers (SECURITY DEFINER so they can look at tables the caller
-- cannot read, e.g. assignments for the receiver). They only ever answer
-- questions about the *calling* user, so they cannot be used to probe
-- other people's pairs. The `private` schema is not exposed via the API.
-- ---------------------------------------------------------------------
create or replace function private.is_group_member(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.group_members m
    where m.group_id = p_group_id and m.user_id = auth.uid()
  );
$$;

create or replace function private.is_group_organizer(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.group_members m
    where m.group_id = p_group_id and m.user_id = auth.uid() and m.role = 'organizer'
  );
$$;

create or replace function private.shares_group_with(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.group_members mine
    join public.group_members theirs on theirs.group_id = mine.group_id
    where mine.user_id = auth.uid() and theirs.user_id = p_user_id
  );
$$;

-- Is the calling user the Santa of p_receiver_id in p_group_id?
create or replace function private.is_santa_of(p_group_id uuid, p_receiver_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.assignments a
    where a.group_id = p_group_id
      and a.receiver_id = p_receiver_id
      and a.giver_id = auth.uid()
  );
$$;

-- Is the calling user one of the two sides of this chat thread?
create or replace function private.is_thread_participant(p_assignment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.assignments a
    where a.id = p_assignment_id
      and (a.giver_id = auth.uid() or a.receiver_id = auth.uid())
  );
$$;

create or replace function private.group_is_open(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.groups g where g.id = p_group_id and g.status = 'open');
$$;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;

-- ---------------------------------------------------------------------
-- Table privileges: start from nothing, grant only what the app needs.
-- (Supabase grants ALL to anon/authenticated by default.)
-- ---------------------------------------------------------------------
revoke all on public.profiles, public.groups, public.group_members, public.wishlists,
  public.wishlist_items, public.exclusions, public.assignments, public.messages,
  public.notifications
  from anon, authenticated;

grant select, update (display_name, avatar_url, locale, email_notifications)
  on public.profiles to authenticated;
grant select, delete on public.groups to authenticated;
grant select on public.group_members to authenticated;
grant select, insert, update (dont_gift, sizes, interests) on public.wishlists to authenticated;
grant select, insert, update (title, comment, url, position), delete
  on public.wishlist_items to authenticated;
grant select, insert, delete on public.exclusions to authenticated;
grant select on public.assignments to authenticated;
grant select on public.messages to authenticated;
grant select, update (read_at) on public.notifications to authenticated;

grant all on public.profiles, public.groups, public.group_members, public.wishlists,
  public.wishlist_items, public.exclusions, public.assignments, public.messages,
  public.notifications
  to service_role;

-- ---------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.wishlists enable row level security;
alter table public.wishlist_items enable row level security;
alter table public.exclusions enable row level security;
alter table public.assignments enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;

-- profiles: yourself + people you share a group with (name/avatar only).
create policy "profiles: read self and group mates" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or private.shares_group_with(id));

create policy "profiles: update self" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- groups: members read; organizer may delete. Create/update via RPC.
create policy "groups: members read" on public.groups
  for select to authenticated
  using (private.is_group_member(id));

create policy "groups: organizer deletes" on public.groups
  for delete to authenticated
  using (private.is_group_organizer(id));

-- group_members: members of the same group can see the member list.
create policy "group_members: members read" on public.group_members
  for select to authenticated
  using (private.is_group_member(group_id));

-- wishlists: owner reads/writes; the owner's Santa can read.
create policy "wishlists: owner or santa reads" on public.wishlists
  for select to authenticated
  using (user_id = (select auth.uid()) or private.is_santa_of(group_id, user_id));

create policy "wishlists: owner inserts" on public.wishlists
  for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_group_member(group_id));

create policy "wishlists: owner updates" on public.wishlists
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "wishlist_items: owner or santa reads" on public.wishlist_items
  for select to authenticated
  using (user_id = (select auth.uid()) or private.is_santa_of(group_id, user_id));

create policy "wishlist_items: owner inserts" on public.wishlist_items
  for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_group_member(group_id));

create policy "wishlist_items: owner updates" on public.wishlist_items
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "wishlist_items: owner deletes" on public.wishlist_items
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- exclusions: organizer only, and only before the draw.
create policy "exclusions: organizer reads" on public.exclusions
  for select to authenticated
  using (private.is_group_organizer(group_id));

create policy "exclusions: organizer inserts before draw" on public.exclusions
  for insert to authenticated
  with check (private.is_group_organizer(group_id) and private.group_is_open(group_id));

create policy "exclusions: organizer deletes before draw" on public.exclusions
  for delete to authenticated
  using (private.is_group_organizer(group_id) and private.group_is_open(group_id));

-- assignments: ONLY the giver can see their own row. No write policies:
-- the draw and status changes go through checked functions.
create policy "assignments: giver reads own" on public.assignments
  for select to authenticated
  using (giver_id = (select auth.uid()));

-- messages: both sides of the thread can read. Writes via send_message().
create policy "messages: thread participants read" on public.messages
  for select to authenticated
  using (private.is_thread_participant(assignment_id));

-- notifications: own only; can only flip read_at (column grant above).
create policy "notifications: owner reads" on public.notifications
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "notifications: owner marks read" on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- Realtime: chat messages and notifications are streamed to clients.
-- Realtime evaluates the SELECT policies above for every subscriber.
-- ---------------------------------------------------------------------
alter publication supabase_realtime add table public.messages, public.notifications;

-- ---------------------------------------------------------------------
-- Storage: public-read avatars bucket; users write only into <uid>/...
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "avatars: owner uploads" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "avatars: owner updates" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "avatars: owner deletes" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
