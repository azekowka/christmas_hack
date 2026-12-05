-- =====================================================================
-- Provably fair draw: a commitment to the pairs, timestamped in Bitcoin
-- through OpenTimestamps (key = group + version, value = root hash).
--
--   leaf = sha256("group:giver:receiver:salt")   one per pair, salt is
--          random and readable only by the giver, so leaves can't be
--          brute-forced back into pairs
--   root = sha256(sorted leaves joined by "\n")  = sha256 of the proof file
--
-- A giver can later check their own pair is in the committed set and that
-- the set was timestamped right after the draw, i.e. nobody swapped pairs.
-- A rebuilt chain (someone left) gets a new version.
-- =====================================================================

alter table public.assignments
  add column leaf_salt text not null default replace(gen_random_uuid()::text, '-', '');

create table public.draw_proofs (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  version integer not null,
  leaves text[] not null,
  root text not null,
  ots text, -- base64 .ots file, filled by the server after the calendar answers
  created_at timestamptz not null default now(),
  unique (group_id, version)
);

revoke all on public.draw_proofs from anon, authenticated;
grant select on public.draw_proofs to authenticated;
grant all on public.draw_proofs to service_role;
alter table public.draw_proofs enable row level security;

create policy "draw_proofs: members read" on public.draw_proofs
  for select to authenticated
  using (private.is_group_member(group_id));

create or replace function private.record_draw_proof()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group uuid := coalesce(new.group_id, old.group_id);
  v_leaves text[];
  v_root text;
begin
  if not exists (select 1 from public.groups where id = v_group) then
    return null;
  end if;
  select array_agg(l order by l) into v_leaves from (
    select encode(sha256(convert_to(a.group_id || ':' || a.giver_id || ':' || a.receiver_id || ':' || a.leaf_salt, 'UTF8')), 'hex') as l
    from public.assignments a where a.group_id = v_group
  ) s;
  if v_leaves is null then
    return null;
  end if;
  v_root := encode(sha256(convert_to(array_to_string(v_leaves, E'\n'), 'UTF8')), 'hex');
  -- deferred: fires once per changed row at commit, all see the final state
  if v_root is distinct from (select p.root from public.draw_proofs p where p.group_id = v_group order by p.version desc limit 1) then
    insert into public.draw_proofs (group_id, version, leaves, root)
    values (v_group, coalesce((select max(version) from public.draw_proofs where group_id = v_group), 0) + 1, v_leaves, v_root);
  end if;
  return null;
end;
$$;

create constraint trigger assignments_draw_proof
  after insert or delete on public.assignments
  deferrable initially deferred
  for each row execute function private.record_draw_proof();

revoke all on function private.record_draw_proof() from public, anon, authenticated;
