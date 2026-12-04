-- =====================================================================
-- Telegram: Mini App sign-in and a bot as one more notification channel.
--
--   * telegram_accounts links a Telegram user to a profile. Telegram ids
--     are personal data, so they are NOT columns of profiles (group mates
--     can read profiles): only the owner reads their own row.
--   * Rows are written only by the server (service role), after it has
--     checked the Mini App initData signature or a one-time link token
--     that the signed-in user requested from their profile.
--   * telegram_chat_id is where the bot delivers notifications; it is null
--     while the bot may not write to the user (never started or blocked).
--   * The notification queue hands out the chat id next to the e-mail, and
--     notifications.telegram_sent_at mirrors emailed_at.
--   * Accounts created through Telegram have no usable e-mail or password
--     (app_metadata.telegram_only): they cannot unlink their only login.
-- =====================================================================

create table public.telegram_accounts (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  telegram_user_id bigint not null unique check (telegram_user_id > 0),
  telegram_chat_id bigint,
  username text check (username is null or username ~ '^[A-Za-z0-9_]{1,32}$'),
  notifications boolean not null default true,
  linked_at timestamptz not null default now()
);

-- One-time tokens for "Connect Telegram" in the profile (t.me/<bot>?start=link_<token>).
-- Only a SHA-256 of the token is stored; it expires after 15 minutes.
create table public.telegram_link_tokens (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  user_id uuid not null references public.profiles (id) on delete cascade,
  expires_at timestamptz not null default now() + interval '15 minutes'
);

create index telegram_link_tokens_user_idx on public.telegram_link_tokens (user_id);

alter table public.notifications add column telegram_sent_at timestamptz;

-- ---------------------------------------------------------------------
-- Privileges and RLS
-- ---------------------------------------------------------------------
revoke all on public.telegram_accounts, public.telegram_link_tokens from anon, authenticated;

grant select, update (notifications), delete on public.telegram_accounts to authenticated;
grant all on public.telegram_accounts, public.telegram_link_tokens to service_role;

alter table public.telegram_accounts enable row level security;
alter table public.telegram_link_tokens enable row level security;

create policy "telegram: owner reads" on public.telegram_accounts
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "telegram: owner toggles notifications" on public.telegram_accounts
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Unlinking is allowed only for accounts that can still sign in by e-mail.
create policy "telegram: owner unlinks" on public.telegram_accounts
  for delete to authenticated
  using (
    user_id = (select auth.uid())
    and coalesce(((select auth.jwt()) -> 'app_metadata' ->> 'telegram_only')::boolean, false) = false
  );

-- telegram_link_tokens: no policies — service role only.

-- ---------------------------------------------------------------------
-- Notification queue: one claim, every channel. Return type changes, so
-- the function is recreated.
-- ---------------------------------------------------------------------
drop function public.claim_email_batch(integer);

create function public.claim_email_batch(p_limit integer default 50)
returns table (
  notification_id uuid,
  user_id uuid,
  group_id uuid,
  type text,
  data jsonb,
  email text,
  display_name text,
  locale text,
  email_notifications boolean,
  telegram_chat_id bigint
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
         u.email::text, p.display_name, p.locale, p.email_notifications,
         case when t.notifications then t.telegram_chat_id end
  from claimed c
  join public.profiles p on p.id = c.user_id
  join auth.users u on u.id = c.user_id
  left join public.telegram_accounts t on t.user_id = c.user_id
  where c.read_at is null;
end;
$$;

revoke all on function public.claim_email_batch(integer) from public, anon, authenticated;
grant execute on function public.claim_email_batch(integer) to service_role;
