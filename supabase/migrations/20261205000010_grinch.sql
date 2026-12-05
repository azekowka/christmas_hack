-- =====================================================================
-- "Гринч" — White Elephant bonus round after the main exchange.
-- Everyone brings a cheap funny gift (wrapped: only a teaser is visible).
-- Players take turns in random order: open a wrapped gift or steal an
-- opened one. The robbed player moves right away and can't steal the same
-- gift straight back. A gift stolen twice is frozen.
-- Who brought which gift is never returned by the API.
-- =====================================================================

create table public.grinch_games (
  group_id uuid primary key references public.groups (id) on delete cascade,
  status text not null default 'collecting' check (status in ('collecting', 'playing', 'done')),
  players uuid[] not null default '{}',
  current_player uuid,
  blocked_gift uuid,
  updated_at timestamptz not null default now()
);

create table public.grinch_gifts (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.grinch_games (group_id) on delete cascade,
  added_by uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  wrapping text not null check (char_length(btrim(wrapping)) between 1 and 80),
  holder_id uuid references public.profiles (id) on delete set null,
  opened_at timestamptz,
  steals integer not null default 0,
  unique (group_id, added_by),
  foreign key (group_id, added_by) references public.group_members (group_id, user_id) on delete cascade
);

revoke all on public.grinch_games, public.grinch_gifts from anon, authenticated;
grant select on public.grinch_games to authenticated;
grant all on public.grinch_games, public.grinch_gifts to service_role;
alter table public.grinch_games enable row level security;
alter table public.grinch_gifts enable row level security;

-- the game row holds nothing secret (turn order is public in the game);
-- clients subscribe to it via Realtime and refetch grinch_state() on change
create policy "grinch_games: members read" on public.grinch_games
  for select to authenticated
  using (private.is_group_member(group_id));

alter publication supabase_realtime add table public.grinch_games;

-- next player = first member in turn order who has no gift yet
create or replace function private.grinch_advance(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.grinch_games%rowtype;
  v_next uuid;
begin
  select * into v_game from public.grinch_games where group_id = p_group_id;
  if not exists (select 1 from public.grinch_gifts where group_id = p_group_id and opened_at is null) then
    update public.grinch_games set status = 'done', current_player = null, blocked_gift = null, updated_at = now()
    where group_id = p_group_id;
    return;
  end if;
  select p into v_next
  from unnest(v_game.players) with ordinality as o(p, i)
  where exists (select 1 from public.group_members m where m.group_id = p_group_id and m.user_id = o.p)
    and not exists (select 1 from public.grinch_gifts g where g.group_id = p_group_id and g.holder_id = o.p)
  order by o.i
  limit 1;
  if v_next is null then
    update public.grinch_games set status = 'done', current_player = null, blocked_gift = null, updated_at = now()
    where group_id = p_group_id;
    return;
  end if;
  update public.grinch_games set current_player = v_next, blocked_gift = null, updated_at = now()
  where group_id = p_group_id;
  perform private.notify(v_next, p_group_id, 'grinch_turn', '{}'::jsonb, false);
end;
$$;

create or replace function public.grinch_open_round(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_group_organizer(p_group_id) then
    raise exception 'not_organizer';
  end if;
  if private.group_is_open(p_group_id) then
    raise exception 'grinch_before_draw';
  end if;
  insert into public.grinch_games (group_id) values (p_group_id) on conflict do nothing;
  if found then
    insert into public.notifications (user_id, group_id, type, data)
    select m.user_id, p_group_id, 'grinch_open', jsonb_build_object('group_name', g.name)
    from public.group_members m join public.groups g on g.id = m.group_id
    where m.group_id = p_group_id and m.user_id <> auth.uid();
  end if;
end;
$$;

create or replace function public.grinch_add_gift(p_group_id uuid, p_title text, p_wrapping text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_group_member(p_group_id) then
    raise exception 'not_a_member';
  end if;
  perform 1 from public.grinch_games where group_id = p_group_id and status = 'collecting' for update;
  if not found then
    raise exception 'grinch_not_collecting';
  end if;
  insert into public.grinch_gifts (group_id, added_by, title, wrapping)
  values (p_group_id, auth.uid(), btrim(p_title), btrim(p_wrapping))
  on conflict (group_id, added_by) do update set title = excluded.title, wrapping = excluded.wrapping;
  update public.grinch_games set updated_at = now() where group_id = p_group_id;
end;
$$;

create or replace function public.grinch_remove_gift(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.grinch_games where group_id = p_group_id and status = 'collecting' for update;
  if not found then
    raise exception 'grinch_not_collecting';
  end if;
  delete from public.grinch_gifts where group_id = p_group_id and added_by = auth.uid();
  update public.grinch_games set updated_at = now() where group_id = p_group_id;
end;
$$;

create or replace function public.grinch_start(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_players uuid[];
begin
  if not private.is_group_organizer(p_group_id) then
    raise exception 'not_organizer';
  end if;
  perform 1 from public.grinch_games where group_id = p_group_id and status = 'collecting' for update;
  if not found then
    raise exception 'grinch_not_collecting';
  end if;
  select array_agg(added_by order by random()) into v_players
  from public.grinch_gifts where group_id = p_group_id;
  if coalesce(array_length(v_players, 1), 0) < 2 then
    raise exception 'grinch_not_enough_gifts';
  end if;
  update public.grinch_games set status = 'playing', players = v_players where group_id = p_group_id;
  perform private.grinch_advance(p_group_id);
end;
$$;

-- shared checks for a move; returns the locked game row
create or replace function private.grinch_my_turn(p_group_id uuid)
returns public.grinch_games
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.grinch_games%rowtype;
begin
  select * into v_game from public.grinch_games where group_id = p_group_id for update;
  if not found or v_game.status <> 'playing' then
    raise exception 'grinch_not_playing';
  end if;
  if v_game.current_player is distinct from auth.uid() then
    raise exception 'grinch_not_your_turn';
  end if;
  return v_game;
end;
$$;

create or replace function public.grinch_open_gift(p_group_id uuid, p_gift_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gift public.grinch_gifts%rowtype;
begin
  perform private.grinch_my_turn(p_group_id);
  select * into v_gift from public.grinch_gifts
  where id = p_gift_id and group_id = p_group_id and opened_at is null;
  if not found then
    raise exception 'grinch_bad_gift';
  end if;
  -- opening your own gift is allowed only when nothing else is left
  if v_gift.added_by = auth.uid() and exists (
    select 1 from public.grinch_gifts
    where group_id = p_group_id and opened_at is null and added_by <> auth.uid()
  ) then
    raise exception 'grinch_own_gift';
  end if;
  update public.grinch_gifts set holder_id = auth.uid(), opened_at = now() where id = p_gift_id;
  perform private.grinch_advance(p_group_id);
end;
$$;

create or replace function public.grinch_steal(p_group_id uuid, p_gift_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.grinch_games%rowtype;
  v_gift public.grinch_gifts%rowtype;
begin
  v_game := private.grinch_my_turn(p_group_id);
  select * into v_gift from public.grinch_gifts
  where id = p_gift_id and group_id = p_group_id and opened_at is not null and holder_id is not null;
  if not found or v_gift.holder_id = auth.uid() then
    raise exception 'grinch_bad_gift';
  end if;
  if v_gift.steals >= 2 then
    raise exception 'grinch_frozen';
  end if;
  if v_gift.id = v_game.blocked_gift then
    raise exception 'grinch_no_steal_back';
  end if;
  update public.grinch_gifts set holder_id = auth.uid(), steals = steals + 1 where id = p_gift_id;
  update public.grinch_games set current_player = v_gift.holder_id, blocked_gift = p_gift_id, updated_at = now()
  where group_id = p_group_id;
  perform private.notify(v_gift.holder_id, p_group_id, 'grinch_stolen',
    jsonb_build_object('name', private.display_name(auth.uid()), 'gift', v_gift.title), false);
end;
$$;

create or replace function public.grinch_finish(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_group_organizer(p_group_id) then
    raise exception 'not_organizer';
  end if;
  update public.grinch_games set status = 'done', current_player = null, blocked_gift = null, updated_at = now()
  where group_id = p_group_id;
end;
$$;

-- Everything the game screen needs. Never includes who brought a gift
-- (except `mine` for the caller's own) or the content of wrapped gifts.
create or replace function public.grinch_state(p_group_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_game public.grinch_games%rowtype;
begin
  if not private.is_group_member(p_group_id) then
    raise exception 'not_a_member';
  end if;
  select * into v_game from public.grinch_games where group_id = p_group_id;
  if not found then
    return null;
  end if;
  return jsonb_build_object(
    'status', v_game.status,
    'players', to_jsonb(v_game.players),
    'current_player', v_game.current_player,
    'blocked_gift', v_game.blocked_gift,
    'gifts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', g.id,
        'wrapping', g.wrapping,
        'title', case when g.opened_at is not null or g.added_by = auth.uid() then g.title end,
        'opened', g.opened_at is not null,
        'holder_id', g.holder_id,
        'steals', g.steals,
        'mine', g.added_by = auth.uid()
      ) order by g.opened_at nulls last, g.id)
      from public.grinch_gifts g where g.group_id = p_group_id
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function
  public.grinch_open_round(uuid),
  public.grinch_add_gift(uuid, text, text),
  public.grinch_remove_gift(uuid),
  public.grinch_start(uuid),
  public.grinch_open_gift(uuid, uuid),
  public.grinch_steal(uuid, uuid),
  public.grinch_finish(uuid),
  public.grinch_state(uuid)
  from public, anon;

grant execute on function
  public.grinch_open_round(uuid),
  public.grinch_add_gift(uuid, text, text),
  public.grinch_remove_gift(uuid),
  public.grinch_start(uuid),
  public.grinch_open_gift(uuid, uuid),
  public.grinch_steal(uuid, uuid),
  public.grinch_finish(uuid),
  public.grinch_state(uuid)
  to authenticated;

revoke all on function private.grinch_advance(uuid), private.grinch_my_turn(uuid) from public, anon, authenticated;
