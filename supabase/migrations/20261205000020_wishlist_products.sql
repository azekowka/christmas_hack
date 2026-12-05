-- Product preview for wishlist links (Kaspi, Wildberries): photo and price.
-- The image is shown to the owner's Santa, so it may only come from the
-- marketplaces' own CDNs: an arbitrary URL would let a recipient log their
-- Santa's IP with a tracking pixel and unmask them.
alter table public.wishlist_items
  add column image_url text check (
    image_url is null
    or (char_length(image_url) <= 500 and image_url ~ '^https://(basket-[0-9]{2}\.wbbasket\.ru|resources\.cdn-kaspi\.kz)/[^\s"''<>]+$')
  ),
  add column price integer check (price is null or price between 1 and 100000000),
  add column currency text check (currency is null or currency in ('KZT', 'RUB'));
