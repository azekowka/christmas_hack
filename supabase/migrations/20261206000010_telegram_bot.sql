-- Telegram bot as one more notification channel (Mini App sign-in itself is the Better Auth plugin).
--
--   * telegram_chats: Telegram users the bot may write to. A row appears on /start in the bot
--     or when the Mini App was opened with "allow messages", and goes away when the bot is blocked.
--     Keyed by Telegram id; better_auth."user"."telegramId" ties it to an account.
--   * Written and read by the server only (service role): Telegram ids are personal data.
--   * The notification queue hands out the chat id next to the e-mail, so Telegram-only
--     accounts (placeholder e-mail) get notifications too.

create table public.telegram_chats (
  telegram_id text primary key check (telegram_id ~ '^[0-9]{1,20}$'),
  chat_id bigint not null,
  notifications boolean not null default true,
  updated_at timestamptz not null default now()
);

revoke all on public.telegram_chats from anon, authenticated;
grant all on public.telegram_chats to service_role;
alter table public.telegram_chats enable row level security;
-- no policies: service role only

alter table public.notifications add column telegram_sent_at timestamptz;

-- Who a Telegram user is in the app (bot replies in their language, by name).
create function public.telegram_user(p_telegram_id text)
returns table (user_id uuid, display_name text, locale text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.display_name, p.locale
  from better_auth."user" u
  join public.profiles p on p.id = u.id
  where u."telegramId" = p_telegram_id;
$$;

revoke all on function public.telegram_user(text) from public, anon, authenticated;
grant execute on function public.telegram_user(text) to service_role;

-- ---------------------------------------------------------------------
-- Notification queue: one claim, every channel. email is null when it cannot
-- receive mail (unverified or a placeholder), telegram_chat_id when the bot may
-- not write. The return type changes, so the function is recreated.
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
         case when u."emailVerified" and u.email not like '%.invalid' then u.email::text end,
         p.display_name, p.locale, p.email_notifications,
         case when tc.notifications then tc.chat_id end
  from claimed c
  join public.profiles p on p.id = c.user_id
  join better_auth."user" u on u.id = c.user_id
  left join public.telegram_chats tc on tc.telegram_id = u."telegramId"
  where c.read_at is null;
end;
$$;

revoke all on function public.claim_email_batch(integer) from public, anon, authenticated;
grant execute on function public.claim_email_batch(integer) to service_role;
