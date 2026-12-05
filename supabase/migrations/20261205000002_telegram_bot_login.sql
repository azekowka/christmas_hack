-- Sign-in through the Telegram bot: the browser opens t.me/<bot>?start=<code>,
-- the bot webhook confirms the code with the user's Telegram id, the browser
-- (which alone knows the secret) then collects the session. Short-lived rows.
create table better_auth.telegram_login (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,          -- travels through Telegram (public)
  secret_hash text not null unique,   -- sha256 of the secret that stays in the browser
  ip text,
  telegram_id text,
  first_name text,
  username text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  confirmed_at timestamptz,
  consumed_at timestamptz
);
create index telegram_login_ip_idx on better_auth.telegram_login (ip, created_at);

revoke all on better_auth.telegram_login from public, anon, authenticated;
grant select, insert, update, delete on better_auth.telegram_login to better_auth_app;
