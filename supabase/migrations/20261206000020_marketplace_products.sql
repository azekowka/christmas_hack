-- =====================================================================
-- Real products from Wildberries and Ozon for gift ideas and wishlists.
--
--   * marketplace_products: shared catalog of products the server found
--     through Apify. Not personal data: any signed-in member may read it,
--     only the server (service role) writes.
--   * product_queries: cache "search query -> product keys" per marketplace,
--     plus the Apify run in progress. Server only.
--   * santa_product_saves: products a Santa set aside for their recipient.
--     Same rule as gift_idea_runs: only that Santa, only while the pair exists.
--   * private.is_marketplace_image(): the single list of image CDNs a product
--     photo may come from. A photo is shown to the owner's Santa, and an
--     arbitrary URL would be a tracking pixel that unmasks them.
--     wishlist_items now uses the same check.
--   * take_ai_slot('product_search'): limit for searches that start paid
--     Apify runs. Cache hits are free and do not take a slot.
--
-- Rollback (loses the product cache and every saved product):
--   drop table public.santa_product_saves, public.product_queries, public.marketplace_products;
--   drop function public.claim_product_query(text, text, interval);
--   restore wishlist_items_image_url_check from 20261205000020,
--   ai_requests_kind_check and take_ai_slot() from 20261206000001;
--   drop function private.is_marketplace_image(text);
-- =====================================================================

create or replace function private.is_marketplace_image(p_url text)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select p_url is not null
    and char_length(p_url) <= 500
    and p_url ~ '^https://(basket-[0-9]{2}\.wbbasket\.ru|[a-z0-9-]+\.geobasket\.net|ir(-[0-9]+)?\.ozone\.ru|cdn[0-9]*\.ozone\.ru|resources\.cdn-kaspi\.kz)/[^\s"''<>]+$'
$$;

revoke all on function private.is_marketplace_image(text) from public, anon;
grant execute on function private.is_marketplace_image(text) to authenticated, service_role;

alter table public.wishlist_items
  drop constraint wishlist_items_image_url_check,
  add constraint wishlist_items_image_url_check
    check (image_url is null or private.is_marketplace_image(image_url));

-- ---------------------------------------------------------------------
-- Catalog
-- ---------------------------------------------------------------------
create table public.marketplace_products (
  key text primary key check (key ~ '^(wb|ozon):[0-9]{1,20}$'),
  marketplace text not null check (marketplace in ('wb', 'ozon')),
  external_id text not null check (external_id ~ '^[0-9]{1,20}$'),
  title text not null check (char_length(btrim(title)) between 1 and 300),
  brand text check (brand is null or char_length(brand) <= 120),
  price integer check (price is null or price between 1 and 100000000),
  old_price integer check (old_price is null or old_price between 1 and 100000000),
  currency text not null check (currency in ('KZT', 'RUB')),
  rating numeric(2, 1) check (rating is null or rating between 0 and 5),
  reviews integer check (reviews is null or reviews >= 0),
  image_url text check (image_url is null or private.is_marketplace_image(image_url)),
  url text not null check (
    char_length(url) <= 600
    and url ~ '^https://(www\.|global\.)?(wildberries\.(ru|kz)|ozon\.(ru|kz))/[^\s"''<>]+$'
  ),
  updated_at timestamptz not null default now(),
  check (key = marketplace || ':' || external_id)
);

create table public.product_queries (
  query text not null check (char_length(query) between 1 and 120),
  marketplace text not null check (marketplace in ('wb', 'ozon')),
  status text not null check (status in ('running', 'ok', 'error')),
  run_id text check (run_id is null or run_id ~ '^[A-Za-z0-9]{5,40}$'),
  product_keys text[] not null default '{}' check (cardinality(product_keys) <= 60),
  error text check (error is null or char_length(error) <= 300),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  primary key (query, marketplace)
);

create table public.santa_product_saves (
  group_id uuid not null,
  giver_id uuid not null,
  receiver_id uuid not null,
  product_key text not null references public.marketplace_products (key) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (group_id, giver_id, product_key),
  foreign key (group_id, giver_id)
    references public.group_members (group_id, user_id) on delete cascade,
  foreign key (group_id, receiver_id)
    references public.group_members (group_id, user_id) on delete cascade
);

create index santa_product_saves_pair_idx on public.santa_product_saves (group_id, giver_id, created_at desc);

-- ---------------------------------------------------------------------
-- Grants (default-deny, then the minimum each role needs)
-- ---------------------------------------------------------------------
revoke all on public.marketplace_products, public.product_queries, public.santa_product_saves
  from anon, authenticated;

grant select on public.marketplace_products to authenticated;
grant select, insert, delete on public.santa_product_saves to authenticated;
grant all on public.marketplace_products, public.product_queries, public.santa_product_saves to service_role;

alter table public.marketplace_products enable row level security;
alter table public.product_queries enable row level security;
alter table public.santa_product_saves enable row level security;

-- The catalog is public marketplace data, the same for everyone.
create policy "marketplace_products: members read" on public.marketplace_products
  for select to authenticated
  using (true);

-- product_queries: no policies, the server reads and writes it with the service role.

-- santa_product_saves: only the Santa who saved them, only for their current recipient.
create policy "santa_product_saves: santa reads" on public.santa_product_saves
  for select to authenticated
  using (giver_id = (select auth.uid()) and private.is_santa_of(group_id, receiver_id));

create policy "santa_product_saves: santa inserts" on public.santa_product_saves
  for insert to authenticated
  with check (giver_id = (select auth.uid()) and private.is_santa_of(group_id, receiver_id));

create policy "santa_product_saves: santa deletes" on public.santa_product_saves
  for delete to authenticated
  using (giver_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- One paid search per query and marketplace at a time. Two people looking
-- for the same thing at once start one Apify run, not two. Returns false
-- while a run younger than p_stale_after is still in progress.
-- ---------------------------------------------------------------------
create or replace function public.claim_product_query(
  p_query text,
  p_marketplace text,
  p_stale_after interval default interval '5 minutes'
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_claimed boolean;
begin
  insert into public.product_queries as q (query, marketplace, status, started_at)
  values (p_query, p_marketplace, 'running', now())
  on conflict (query, marketplace) do update
    set status = 'running', run_id = null, error = null, started_at = now(), finished_at = null
    where q.status <> 'running' or q.started_at < now() - p_stale_after
  returning true into v_claimed;
  return coalesce(v_claimed, false);
end;
$$;

revoke all on function public.claim_product_query(text, text, interval) from public, anon, authenticated;
grant execute on function public.claim_product_query(text, text, interval) to service_role;

-- ---------------------------------------------------------------------
-- AI / paid-call limits: add 'product_search'.
-- ---------------------------------------------------------------------
alter table public.ai_requests
  drop constraint ai_requests_kind_check,
  add constraint ai_requests_kind_check
    check (kind in ('swipe_cards', 'summary', 'gift_ideas', 'product_picks', 'product_search'));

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
    -- a new marketplace search (Apify run); repeated queries come from the cache
    when 'product_search' then 20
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

  -- whole-app daily caps: bound what a shared API key (and the Apify budget) can spend
  perform pg_advisory_xact_lock(hashtext('ai_requests:all'));
  select count(*) into v_count from public.ai_requests where created_at > now() - interval '1 day';
  if v_count >= 1000 then
    return false;
  end if;
  if p_kind = 'product_search' then
    select count(*) into v_count
    from public.ai_requests
    where kind = 'product_search' and created_at > now() - interval '1 day';
    if v_count >= 150 then
      return false;
    end if;
  end if;

  insert into public.ai_requests (user_id, kind) values (v_uid, p_kind);
  return true;
end;
$$;

revoke all on function public.take_ai_slot(text) from public, anon;
grant execute on function public.take_ai_slot(text) to authenticated;
