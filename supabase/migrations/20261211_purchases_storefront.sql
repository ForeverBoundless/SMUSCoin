-- SMUSCoin digital purchases foundation
-- Run after schema.sql, 20261211_exchange_enhancements.sql,
-- 20261211_leaderboard.sql, and 20261211_reliability_fixes.sql.
-- This creates an empty catalogue. No products or balances are inserted or changed.

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+([a-z0-9-]*[a-z0-9])?$'),
  name text not null check (length(trim(name)) between 1 and 100),
  short_description text not null default '' check (length(short_description) <= 220),
  description text not null default '',
  category text,
  tags text[] not null default '{}',
  image_url text,
  image_alt text,
  gallery_images jsonb not null default '[]'::jsonb check (jsonb_typeof(gallery_images) = 'array'),
  price_sb numeric(18,2) not null check (price_sb > 0),
  is_featured boolean not null default false,
  popularity_score integer not null default 0 check (popularity_score >= 0 and popularity_score <= 1000),
  buyer_count bigint not null default 0 check (buyer_count >= 0),
  sort_order integer not null default 0,
  allow_repeat_purchase boolean not null default false,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists products_catalogue_order_idx
  on public.products(status, is_featured desc, sort_order asc, popularity_score desc, buyer_count desc);
create index if not exists products_category_idx
  on public.products(category) where status = 'published';

comment on column public.products.popularity_score is
  'Editorial catalogue ranking input (0–1000); buyer_count is the measured unique-buyer total.';
comment on column public.products.buyer_count is
  'Maintained by a database trigger; counts distinct users with at least one completed purchase.';

create or replace function public.set_smus_product_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  if new.status = 'published' and old.status is distinct from 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists set_smus_product_updated_at on public.products;
create trigger set_smus_product_updated_at
  before update on public.products
  for each row execute function public.set_smus_product_updated_at();

revoke all on function public.set_smus_product_updated_at() from public, anon, authenticated;

create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  amount_sb numeric(18,2) not null check (amount_sb > 0),
  product_snapshot jsonb not null check (jsonb_typeof(product_snapshot) = 'object'),
  idempotency_key uuid not null,
  status text not null default 'completed' check (status in ('completed','refunded')),
  created_at timestamptz not null default now(),
  unique(user_id, idempotency_key)
);

create index if not exists purchases_user_created_idx
  on public.purchases(user_id, created_at desc);
create index if not exists purchases_product_idx
  on public.purchases(product_id, status);

create table if not exists public.product_deliverables (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete restrict,
  delivery_type text not null check (delivery_type in ('file','link','instructions')),
  title text not null check (length(trim(title)) between 1 and 120),
  description text not null default '',
  storage_bucket text,
  storage_path text,
  file_name text,
  external_url text,
  instructions text,
  sort_order integer not null default 0,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  constraint product_deliverable_target_check check (
    (delivery_type = 'file' and storage_path is not null and storage_bucket is not null and external_url is null)
    or
    (delivery_type = 'link' and external_url like 'https://%' and storage_path is null)
    or
    (delivery_type = 'instructions' and length(trim(coalesce(instructions,''))) > 0 and storage_path is null and external_url is null)
  )
);

create index if not exists product_deliverables_product_idx
  on public.product_deliverables(product_id, sort_order);

alter table public.products enable row level security;
alter table public.purchases enable row level security;
alter table public.product_deliverables enable row level security;

drop policy if exists "Public can view published products" on public.products;
create policy "Public can view published products"
  on public.products for select to anon, authenticated
  using (status = 'published');

drop policy if exists "Users can view their own purchases" on public.purchases;
create policy "Users can view their own purchases"
  on public.purchases for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Purchasers can view product deliverables" on public.product_deliverables;
create policy "Purchasers can view product deliverables"
  on public.product_deliverables for select to authenticated
  using (
    exists (
      select 1
      from public.purchases p
      where p.product_id = product_deliverables.product_id
        and p.user_id = (select auth.uid())
        and p.status = 'completed'
    )
  );

grant usage on schema public to anon, authenticated;
grant select on public.products to anon, authenticated;
grant select on public.purchases, public.product_deliverables to authenticated;
revoke insert, update, delete on public.products, public.purchases, public.product_deliverables from anon, authenticated;

-- Catalogue thumbnails are public. Downloadable product files remain private.
insert into storage.buckets(id, name, public)
values ('smuscoin-product-images', 'smuscoin-product-images', true)
on conflict (id) do update set public = true;

insert into storage.buckets(id, name, public)
values ('smuscoin-deliverables', 'smuscoin-deliverables', false)
on conflict (id) do update set public = false;

drop policy if exists "Purchasers can create signed URLs for their digital files" on storage.objects;
create policy "Purchasers can create signed URLs for their digital files"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'smuscoin-deliverables'
    and exists (
      select 1
      from public.product_deliverables d
      join public.purchases p on p.product_id = d.product_id
      where d.storage_bucket = storage.objects.bucket_id
        and d.storage_path = storage.objects.name
        and p.user_id = (select auth.uid())
        and p.status = 'completed'
        and d.delivery_type = 'file'
    )
  );

-- Keep buyer_count equal to unique completed purchasers, not the number of downloads
-- or repeat orders. This also adjusts the count if an administrator later refunds one.
create or replace function public.refresh_smus_product_buyer_count()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_product_id uuid;
begin
  if tg_op = 'DELETE' then
    v_product_id := old.product_id;
    update public.products
      set buyer_count = (
        select count(distinct p.user_id)
        from public.purchases p
        where p.product_id = v_product_id and p.status = 'completed'
      )
      where id = v_product_id;
    return old;
  end if;

  if tg_op = 'UPDATE' and old.product_id is distinct from new.product_id then
    update public.products
      set buyer_count = (
        select count(distinct p.user_id)
        from public.purchases p
        where p.product_id = old.product_id and p.status = 'completed'
      )
      where id = old.product_id;
  end if;

  v_product_id := new.product_id;
  update public.products
    set buyer_count = (
      select count(distinct p.user_id)
      from public.purchases p
      where p.product_id = v_product_id and p.status = 'completed'
    )
    where id = v_product_id;
  return new;
end;
$$;

drop trigger if exists refresh_smus_product_buyer_count on public.purchases;
create trigger refresh_smus_product_buyer_count
  after insert or update or delete on public.purchases
  for each row execute function public.refresh_smus_product_buyer_count();

revoke all on function public.refresh_smus_product_buyer_count() from public, anon, authenticated;

-- One transaction debits the buyer's SB, snapshots the listing, and creates the entitlement.
-- The user's profile row is locked so trades and purchases cannot overspend concurrently.
create or replace function public.purchase_smus_product(
  p_product_id uuid,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_product public.products%rowtype;
  v_existing public.purchases%rowtype;
  v_purchase public.purchases%rowtype;
  v_balance numeric;
begin
  if v_user is null then
    raise exception 'Sign in before purchasing a digital item.';
  end if;
  if p_product_id is null or p_idempotency_key is null then
    raise exception 'A product and purchase request key are required.';
  end if;

  select * into v_profile
  from public.profiles
  where id = v_user
  for update;

  if not found then
    raise exception 'Your SMUSCoin profile could not be found. Sign out and sign in again.';
  end if;

  -- Repeated network requests with the same key return the original receipt without charging twice.
  select * into v_existing
  from public.purchases
  where user_id = v_user and idempotency_key = p_idempotency_key;

  if found then
    if v_existing.product_id <> p_product_id then
      raise exception 'This purchase request key has already been used for another product.';
    end if;
    return jsonb_build_object(
      'purchase_id', v_existing.id,
      'product_id', v_existing.product_id,
      'amount_sb', v_existing.amount_sb,
      'balance_after', v_profile.cash_balance,
      'already_processed', true
    );
  end if;

  select * into v_product
  from public.products
  where id = p_product_id and status = 'published'
  for update;

  if not found then
    raise exception 'This digital item is unavailable.';
  end if;

  if not v_product.allow_repeat_purchase and exists (
    select 1 from public.purchases p
    where p.user_id = v_user
      and p.product_id = p_product_id
      and p.status = 'completed'
  ) then
    raise exception 'You already own this item. Find it in My library.';
  end if;

  if v_profile.cash_balance < v_product.price_sb then
    raise exception 'You do not have enough SMUS Bucks for this purchase.';
  end if;

  update public.profiles
  set cash_balance = cash_balance - v_product.price_sb
  where id = v_user
  returning cash_balance into v_balance;

  insert into public.purchases(
    user_id, product_id, amount_sb, product_snapshot, idempotency_key, status
  )
  values (
    v_user,
    v_product.id,
    v_product.price_sb,
    jsonb_build_object(
      'id', v_product.id,
      'slug', v_product.slug,
      'name', v_product.name,
      'short_description', v_product.short_description,
      'description', v_product.description,
      'category', v_product.category,
      'tags', v_product.tags,
      'image_url', v_product.image_url,
      'image_alt', v_product.image_alt,
      'gallery_images', v_product.gallery_images,
      'price_sb', v_product.price_sb
    ),
    p_idempotency_key,
    'completed'
  )
  returning * into v_purchase;

  return jsonb_build_object(
    'purchase_id', v_purchase.id,
    'product_id', v_product.id,
    'product_name', v_product.name,
    'amount_sb', v_product.price_sb,
    'balance_after', v_balance,
    'already_processed', false
  );
end;
$$;

revoke all on function public.purchase_smus_product(uuid, uuid) from public, anon;
grant execute on function public.purchase_smus_product(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';
