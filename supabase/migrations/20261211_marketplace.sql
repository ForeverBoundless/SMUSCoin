-- SMUSCoin peer-to-peer digital marketplace
-- Run after the base SMUSCoin schema and account/reliability migrations.
-- All listings represent digital files. No physical goods, real-money payment,
-- cash-out, wallet connection, or blockchain transfer is supported.

create table if not exists public.marketplace_assets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null check (length(trim(display_name)) between 1 and 120),
  created_at timestamptz not null default now()
);

create index if not exists marketplace_assets_owner_idx
  on public.marketplace_assets(owner_id, created_at desc);

create table if not exists public.marketplace_asset_files (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references public.marketplace_assets(id) on delete restrict,
  file_name text not null check (length(trim(file_name)) between 1 and 255),
  storage_path text not null unique,
  content_type text not null default 'application/octet-stream',
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 52428800),
  created_at timestamptz not null default now()
);

create index if not exists marketplace_asset_files_asset_idx
  on public.marketplace_asset_files(asset_id, created_at);

create table if not exists public.marketplace_listings (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references public.marketplace_assets(id) on delete restrict,
  seller_id uuid not null references auth.users(id) on delete restrict,
  seller_handle text not null,
  title text not null check (length(trim(title)) between 1 and 120),
  description text not null default '' check (length(description) <= 12000),
  category text not null default 'Other' check (length(trim(category)) between 1 and 60),
  tags text[] not null default '{}',
  image_url text check (image_url is null or image_url like 'https://%' or image_url like '/%'),
  image_alt text not null default '',
  price_sb numeric(18,2) not null check (price_sb > 0),
  allow_trade boolean not null default false,
  file_count integer not null default 0 check (file_count >= 0),
  status text not null default 'active'
    check (status in ('active','offer_only','sold','withdrawn','traded')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists marketplace_listings_public_idx
  on public.marketplace_listings(status, created_at desc);
create index if not exists marketplace_listings_seller_idx
  on public.marketplace_listings(seller_id, created_at desc);
create index if not exists marketplace_listings_asset_idx
  on public.marketplace_listings(asset_id, status);
create index if not exists marketplace_listings_category_idx
  on public.marketplace_listings(category) where status in ('active','offer_only');

create unique index if not exists marketplace_one_open_listing_per_asset
  on public.marketplace_listings(asset_id)
  where status in ('active','offer_only');

create table if not exists public.marketplace_offers (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.marketplace_listings(id) on delete restrict,
  proposer_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  offered_asset_id uuid not null references public.marketplace_assets(id) on delete restrict,
  listing_title text not null,
  offered_asset_title text not null,
  proposer_handle text not null,
  recipient_handle text not null,
  cash_offer_sb numeric(18,2) not null default 0 check (cash_offer_sb >= 0),
  message text not null default '' check (length(message) <= 1000),
  status text not null default 'pending'
    check (status in ('pending','accepted','declined','cancelled','expired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (proposer_id <> recipient_id)
);

create index if not exists marketplace_offers_proposer_idx
  on public.marketplace_offers(proposer_id, created_at desc);
create index if not exists marketplace_offers_recipient_idx
  on public.marketplace_offers(recipient_id, created_at desc);
create index if not exists marketplace_offers_listing_idx
  on public.marketplace_offers(listing_id, status);

create table if not exists public.marketplace_transactions (
  id uuid primary key default gen_random_uuid(),
  transaction_type text not null check (transaction_type in ('purchase','barter')),
  listing_id uuid not null references public.marketplace_listings(id) on delete restrict,
  offer_id uuid unique references public.marketplace_offers(id) on delete restrict,
  asset_id uuid not null references public.marketplace_assets(id) on delete restrict,
  offered_asset_id uuid references public.marketplace_assets(id) on delete restrict,
  buyer_id uuid not null references auth.users(id) on delete restrict,
  seller_id uuid not null references auth.users(id) on delete restrict,
  amount_sb numeric(18,2) not null default 0 check (amount_sb >= 0),
  idempotency_key uuid,
  created_at timestamptz not null default now(),
  check (buyer_id <> seller_id),
  check (
    (transaction_type = 'purchase' and idempotency_key is not null and offer_id is null and offered_asset_id is null and amount_sb > 0)
    or
    (transaction_type = 'barter' and offer_id is not null and offered_asset_id is not null)
  )
);

create unique index if not exists marketplace_purchase_idempotency_idx
  on public.marketplace_transactions(buyer_id, idempotency_key)
  where idempotency_key is not null;
create index if not exists marketplace_transactions_buyer_idx
  on public.marketplace_transactions(buyer_id, created_at desc);
create index if not exists marketplace_transactions_seller_idx
  on public.marketplace_transactions(seller_id, created_at desc);

alter table public.marketplace_assets enable row level security;
alter table public.marketplace_asset_files enable row level security;
alter table public.marketplace_listings enable row level security;
alter table public.marketplace_offers enable row level security;
alter table public.marketplace_transactions enable row level security;

drop policy if exists "Owners can read their digital assets" on public.marketplace_assets;
create policy "Owners can read their digital assets"
  on public.marketplace_assets for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "Users can create their own digital assets" on public.marketplace_assets;
create policy "Users can create their own digital assets"
  on public.marketplace_assets for insert to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists "Owners can rename their digital assets" on public.marketplace_assets;
create policy "Owners can rename their digital assets"
  on public.marketplace_assets for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists "Owners can read their digital asset files" on public.marketplace_asset_files;
create policy "Owners can read their digital asset files"
  on public.marketplace_asset_files for select to authenticated
  using (exists (
    select 1 from public.marketplace_assets a
    where a.id = marketplace_asset_files.asset_id
      and a.owner_id = (select auth.uid())
  ));

drop policy if exists "Owners can add files to their digital assets" on public.marketplace_asset_files;
create policy "Owners can add files to their digital assets"
  on public.marketplace_asset_files for insert to authenticated
  with check (exists (
    select 1 from public.marketplace_assets a
    where a.id = marketplace_asset_files.asset_id
      and a.owner_id = (select auth.uid())
  ));

drop policy if exists "Owners can remove files from their digital assets" on public.marketplace_asset_files;
create policy "Owners can remove files from their digital assets"
  on public.marketplace_asset_files for delete to authenticated
  using (exists (
    select 1 from public.marketplace_assets a
    where a.id = marketplace_asset_files.asset_id
      and a.owner_id = (select auth.uid())
  ));

drop policy if exists "Public can browse open digital listings" on public.marketplace_listings;
create policy "Public can browse open digital listings"
  on public.marketplace_listings for select to anon, authenticated
  using (status in ('active','offer_only') or seller_id = (select auth.uid()));

drop policy if exists "Owners can create listings for their digital assets" on public.marketplace_listings;
create policy "Owners can create listings for their digital assets"
  on public.marketplace_listings for insert to authenticated
  with check (
    seller_id = (select auth.uid())
    and exists (
      select 1 from public.marketplace_assets a
      join public.profiles p on p.id = a.owner_id
      where a.id = marketplace_listings.asset_id
        and a.owner_id = (select auth.uid())
        and p.handle = marketplace_listings.seller_handle
    )
  );

drop policy if exists "Sellers can edit their open listings" on public.marketplace_listings;
create policy "Sellers can edit their open listings"
  on public.marketplace_listings for update to authenticated
  using (
    seller_id = (select auth.uid())
    and status in ('active','offer_only','withdrawn')
  )
  with check (
    seller_id = (select auth.uid())
    and exists (
      select 1 from public.marketplace_assets a
      where a.id = marketplace_listings.asset_id
        and a.owner_id = (select auth.uid())
    )
  );

drop policy if exists "Offer participants can read their offers" on public.marketplace_offers;
create policy "Offer participants can read their offers"
  on public.marketplace_offers for select to authenticated
  using (
    proposer_id = (select auth.uid())
    or recipient_id = (select auth.uid())
  );

drop policy if exists "Transaction participants can read their transaction history" on public.marketplace_transactions;
create policy "Transaction participants can read their transaction history"
  on public.marketplace_transactions for select to authenticated
  using (
    buyer_id = (select auth.uid())
    or seller_id = (select auth.uid())
  );

grant usage on schema public to anon, authenticated;
grant select on public.marketplace_listings to anon, authenticated;
grant select, insert, update (display_name) on public.marketplace_assets to authenticated;
grant select, insert, delete on public.marketplace_asset_files to authenticated;
grant insert, update on public.marketplace_listings to authenticated;
grant select on public.marketplace_offers, public.marketplace_transactions to authenticated;
revoke insert, update, delete on public.marketplace_offers, public.marketplace_transactions from anon, authenticated;
revoke update, delete on public.marketplace_assets from anon, authenticated;
-- The table-wide revoke also removes the column grant above, so grant it again.
grant update (display_name) on public.marketplace_assets to authenticated;
revoke delete on public.marketplace_listings from anon, authenticated;

insert into storage.buckets(id, name, public, file_size_limit)
values ('smuscoin-marketplace-files','smuscoin-marketplace-files',false,52428800)
on conflict (id) do update set public = false, file_size_limit = 52428800;

insert into storage.buckets(id, name, public, file_size_limit)
values ('smuscoin-marketplace-images','smuscoin-marketplace-images',true,10485760)
on conflict (id) do update set public = true, file_size_limit = 10485760;

drop policy if exists "Owners can read their marketplace files" on storage.objects;
create policy "Owners can read their marketplace files"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'smuscoin-marketplace-files'
    and exists (
      select 1 from public.marketplace_assets a
      where a.id::text = split_part(storage.objects.name,'/',1)
        and a.owner_id = (select auth.uid())
    )
  );

drop policy if exists "Owners can upload their marketplace files" on storage.objects;
create policy "Owners can upload their marketplace files"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'smuscoin-marketplace-files'
    and exists (
      select 1 from public.marketplace_assets a
      where a.id::text = split_part(storage.objects.name,'/',1)
        and a.owner_id = (select auth.uid())
    )
  );

drop policy if exists "Owners can delete their marketplace files" on storage.objects;
create policy "Owners can delete their marketplace files"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'smuscoin-marketplace-files'
    and exists (
      select 1 from public.marketplace_assets a
      where a.id::text = split_part(storage.objects.name,'/',1)
        and a.owner_id = (select auth.uid())
        and not exists (
          select 1 from public.marketplace_listings l
          where l.asset_id = a.id
            and l.status in ('active','offer_only')
            and (select count(*) from public.marketplace_asset_files f where f.asset_id = a.id) <= 1
        )
    )
  );

drop policy if exists "Users can upload their marketplace images" on storage.objects;
create policy "Users can upload their marketplace images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'smuscoin-marketplace-images'
    and split_part(storage.objects.name,'/',1) = (select auth.uid())::text
  );

drop policy if exists "Users can delete their marketplace images" on storage.objects;
create policy "Users can delete their marketplace images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'smuscoin-marketplace-images'
    and split_part(storage.objects.name,'/',1) = (select auth.uid())::text
  );

create or replace function public.marketplace_listing_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_handle text;
  v_count integer;
begin
  select a.owner_id, p.handle
    into v_owner, v_handle
  from public.marketplace_assets a
  join public.profiles p on p.id = a.owner_id
  where a.id = new.asset_id;

  if v_owner is null then
    raise exception 'Your digital file item could not be found.';
  end if;
  if new.status in ('active','offer_only') then
    if v_owner <> new.seller_id then
      raise exception 'Only the current digital item owner can list it.';
    end if;
    if v_handle <> new.seller_handle then
      raise exception 'The seller handle does not match your account.';
    end if;
    select count(*)::integer into v_count
      from public.marketplace_asset_files f
      where f.asset_id = new.asset_id;
    if v_count < 1 then
      raise exception 'A marketplace listing must include at least one digital file.';
    end if;
    new.file_count := v_count;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists marketplace_listing_guard on public.marketplace_listings;
create trigger marketplace_listing_guard
  before insert or update on public.marketplace_listings
  for each row execute function public.marketplace_listing_guard();
revoke all on function public.marketplace_listing_guard() from public, anon, authenticated;

create or replace function public.refresh_marketplace_listing_file_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_asset_id uuid;
begin
  v_asset_id := case when tg_op = 'DELETE' then old.asset_id else new.asset_id end;
  update public.marketplace_listings l
    set file_count = (
      select count(*)::integer from public.marketplace_asset_files f
      where f.asset_id = v_asset_id
    )
    where l.asset_id = v_asset_id
      and l.status in ('active','offer_only','withdrawn');
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists refresh_marketplace_listing_file_count on public.marketplace_asset_files;
create trigger refresh_marketplace_listing_file_count
  after insert or delete on public.marketplace_asset_files
  for each row execute function public.refresh_marketplace_listing_file_count();
revoke all on function public.refresh_marketplace_listing_file_count() from public, anon, authenticated;

create or replace function public.purchase_marketplace_listing(
  p_listing_id uuid,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_listing public.marketplace_listings%rowtype;
  v_asset public.marketplace_assets%rowtype;
  v_buyer public.profiles%rowtype;
  v_seller public.profiles%rowtype;
  v_existing public.marketplace_transactions%rowtype;
  v_transaction public.marketplace_transactions%rowtype;
begin
  if v_user is null then raise exception 'Sign in before buying a digital item.'; end if;
  if p_listing_id is null or p_idempotency_key is null then
    raise exception 'A listing and purchase request key are required.';
  end if;

  select * into v_existing
  from public.marketplace_transactions
  where buyer_id = v_user and idempotency_key = p_idempotency_key;
  if found then
    if v_existing.listing_id <> p_listing_id then
      raise exception 'This purchase request key was already used for another listing.';
    end if;
    return jsonb_build_object(
      'transaction_id',v_existing.id,
      'listing_id',v_existing.listing_id,
      'amount_sb',v_existing.amount_sb,
      'already_processed',true
    );
  end if;

  select * into v_listing
  from public.marketplace_listings
  where id = p_listing_id
  for update;
  if not found then
    raise exception 'This listing is no longer available for purchase.';
  end if;

  -- A concurrent request may have completed while this request waited for the listing lock.
  select * into v_existing
  from public.marketplace_transactions
  where buyer_id = v_user and idempotency_key = p_idempotency_key;
  if found then
    if v_existing.listing_id <> p_listing_id then
      raise exception 'This purchase request key was already used for another listing.';
    end if;
    return jsonb_build_object(
      'transaction_id',v_existing.id,
      'listing_id',v_existing.listing_id,
      'amount_sb',v_existing.amount_sb,
      'already_processed',true
    );
  end if;

  if v_listing.status <> 'active' then
    raise exception 'This listing is no longer available for purchase.';
  end if;
  if v_listing.seller_id = v_user then
    raise exception 'You cannot purchase your own listing.';
  end if;

  select * into v_asset
  from public.marketplace_assets
  where id = v_listing.asset_id
  for update;
  if not found or v_asset.owner_id <> v_listing.seller_id then
    raise exception 'The digital item owner has changed. Refresh the marketplace.';
  end if;
  if not exists (
    select 1 from public.marketplace_asset_files f where f.asset_id = v_asset.id
  ) then
    raise exception 'This listing has no digital file attached and cannot be sold.';
  end if;

  perform p.id
  from public.profiles p
  where p.id in (v_user,v_listing.seller_id)
  order by p.id
  for update;

  select * into v_buyer from public.profiles where id = v_user;
  select * into v_seller from public.profiles where id = v_listing.seller_id;
  if not found or v_buyer.id is null or v_seller.id is null then
    raise exception 'A buyer or seller account profile is unavailable.';
  end if;
  if v_buyer.cash_balance < v_listing.price_sb then
    raise exception 'You do not have enough SMUSBucks for this listing.';
  end if;

  update public.profiles
    set cash_balance = cash_balance - v_listing.price_sb
    where id = v_user;
  update public.profiles
    set cash_balance = cash_balance + v_listing.price_sb
    where id = v_listing.seller_id;
  update public.marketplace_assets
    set owner_id = v_user
    where id = v_asset.id;
  update public.marketplace_listings
    set status = 'sold'
    where id = v_listing.id;

  insert into public.marketplace_transactions(
    transaction_type,listing_id,asset_id,buyer_id,seller_id,amount_sb,idempotency_key
  )
  values('purchase',v_listing.id,v_asset.id,v_user,v_listing.seller_id,v_listing.price_sb,p_idempotency_key)
  returning * into v_transaction;

  return jsonb_build_object(
    'transaction_id',v_transaction.id,
    'listing_id',v_listing.id,
    'asset_id',v_asset.id,
    'amount_sb',v_listing.price_sb,
    'buyer_balance_after',v_buyer.cash_balance-v_listing.price_sb,
    'already_processed',false
  );
end;
$$;

revoke all on function public.purchase_marketplace_listing(uuid,uuid) from public, anon;
grant execute on function public.purchase_marketplace_listing(uuid,uuid) to authenticated;

create or replace function public.make_marketplace_offer(
  p_listing_id uuid,
  p_offered_asset_id uuid,
  p_cash_offer_sb numeric default 0,
  p_message text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_listing public.marketplace_listings%rowtype;
  v_target_asset public.marketplace_assets%rowtype;
  v_offer_asset public.marketplace_assets%rowtype;
  v_profile public.profiles%rowtype;
  v_offer public.marketplace_offers%rowtype;
begin
  if v_user is null then raise exception 'Sign in before making a barter offer.'; end if;
  if p_listing_id is null or p_offered_asset_id is null then
    raise exception 'Choose a listing and one of your digital items.';
  end if;
  if coalesce(p_cash_offer_sb,0) < 0 then raise exception 'An additional SB offer cannot be negative.'; end if;
  if length(coalesce(p_message,'')) > 1000 then raise exception 'Offer notes must be 1,000 characters or fewer.'; end if;

  select * into v_listing from public.marketplace_listings
  where id = p_listing_id for update;
  if not found or v_listing.status not in ('active','offer_only') or not v_listing.allow_trade then
    raise exception 'This listing is not accepting barter offers.';
  end if;
  if v_listing.seller_id = v_user then raise exception 'You cannot make an offer on your own listing.'; end if;

  perform a.id
  from public.marketplace_assets a
  where a.id in (v_listing.asset_id,p_offered_asset_id)
  order by a.id
  for update;

  select * into v_target_asset from public.marketplace_assets
  where id = v_listing.asset_id;
  select * into v_offer_asset from public.marketplace_assets
  where id = p_offered_asset_id;
  if v_target_asset.owner_id <> v_listing.seller_id then
    raise exception 'The listed digital item has changed owners.';
  end if;
  if v_offer_asset.owner_id <> v_user then
    raise exception 'You can only offer a digital item that you currently own.';
  end if;
  if v_offer_asset.id = v_target_asset.id then raise exception 'Choose a different digital item to offer.'; end if;
  if not exists(select 1 from public.marketplace_asset_files where asset_id = v_offer_asset.id)
     or not exists(select 1 from public.marketplace_asset_files where asset_id = v_target_asset.id) then
    raise exception 'Both digital items must have at least one file attached.';
  end if;

  select * into v_profile from public.profiles where id = v_user for update;
  if not found then raise exception 'Your SMUSCoin account profile could not be found.'; end if;
  if v_profile.cash_balance < coalesce(p_cash_offer_sb,0) then
    raise exception 'You do not have enough SMUSBucks for the additional offer.';
  end if;

  insert into public.marketplace_offers(
    listing_id,proposer_id,recipient_id,offered_asset_id,
    listing_title,offered_asset_title,proposer_handle,recipient_handle,cash_offer_sb,message
  )
  values(
    v_listing.id,v_user,v_listing.seller_id,v_offer_asset.id,
    v_listing.title,v_offer_asset.display_name,v_profile.handle,v_listing.seller_handle,
    coalesce(p_cash_offer_sb,0),coalesce(p_message,'')
  )
  returning * into v_offer;

  return jsonb_build_object('offer_id',v_offer.id,'status',v_offer.status);
end;
$$;

revoke all on function public.make_marketplace_offer(uuid,uuid,numeric,text) from public, anon;
grant execute on function public.make_marketplace_offer(uuid,uuid,numeric,text) to authenticated;

create or replace function public.respond_marketplace_offer(
  p_offer_id uuid,
  p_accept boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_offer public.marketplace_offers%rowtype;
  v_listing public.marketplace_listings%rowtype;
  v_target_asset public.marketplace_assets%rowtype;
  v_offer_asset public.marketplace_assets%rowtype;
  v_proposer public.profiles%rowtype;
  v_recipient public.profiles%rowtype;
  v_transaction public.marketplace_transactions%rowtype;
begin
  if v_user is null then raise exception 'Sign in before responding to a barter offer.'; end if;
  select * into v_offer from public.marketplace_offers
  where id = p_offer_id for update;
  if not found or v_offer.recipient_id <> v_user then
    raise exception 'This offer is not addressed to your account.';
  end if;
  if v_offer.status <> 'pending' then raise exception 'This offer has already been resolved.'; end if;

  if not coalesce(p_accept,false) then
    update public.marketplace_offers set status='declined',updated_at=now() where id=v_offer.id;
    return jsonb_build_object('offer_id',v_offer.id,'status','declined');
  end if;

  select * into v_listing from public.marketplace_listings
  where id = v_offer.listing_id for update;
  if not found or v_listing.seller_id <> v_user or v_listing.status not in ('active','offer_only') then
    raise exception 'The listing is no longer available for this barter.';
  end if;

  perform a.id
  from public.marketplace_assets a
  where a.id in (v_listing.asset_id,v_offer.offered_asset_id)
  order by a.id
  for update;

  select * into v_target_asset from public.marketplace_assets where id=v_listing.asset_id;
  select * into v_offer_asset from public.marketplace_assets where id=v_offer.offered_asset_id;
  if v_target_asset.owner_id <> v_user or v_offer_asset.owner_id <> v_offer.proposer_id then
    raise exception 'One of the digital items has changed owners. The barter cannot be completed.';
  end if;
  if not exists(select 1 from public.marketplace_asset_files where asset_id=v_target_asset.id)
     or not exists(select 1 from public.marketplace_asset_files where asset_id=v_offer_asset.id) then
    raise exception 'Both digital items must still contain their files.';
  end if;

  perform p.id from public.profiles p
  where p.id in (v_user,v_offer.proposer_id)
  order by p.id
  for update;

  select * into v_recipient from public.profiles where id=v_user;
  select * into v_proposer from public.profiles where id=v_offer.proposer_id;
  if v_recipient.id is null or v_proposer.id is null then
    raise exception 'A barter participant profile is unavailable.';
  end if;
  if v_proposer.cash_balance < v_offer.cash_offer_sb then
    raise exception 'The offerer no longer has enough SB for the additional amount.';
  end if;

  if v_offer.cash_offer_sb > 0 then
    update public.profiles set cash_balance=cash_balance-v_offer.cash_offer_sb where id=v_offer.proposer_id;
    update public.profiles set cash_balance=cash_balance+v_offer.cash_offer_sb where id=v_user;
  end if;

  update public.marketplace_assets set owner_id=v_offer.proposer_id where id=v_target_asset.id;
  update public.marketplace_assets set owner_id=v_user where id=v_offer_asset.id;
  update public.marketplace_listings set status='traded' where id=v_listing.id;
  update public.marketplace_listings
    set status='withdrawn'
    where asset_id in (v_target_asset.id,v_offer_asset.id)
      and id <> v_listing.id
      and status in ('active','offer_only');
  update public.marketplace_offers
    set status='expired',updated_at=now()
    where listing_id=v_listing.id and id<>v_offer.id and status='pending';
  update public.marketplace_offers
    set status='accepted',updated_at=now()
    where id=v_offer.id;

  insert into public.marketplace_transactions(
    transaction_type,listing_id,offer_id,asset_id,offered_asset_id,buyer_id,seller_id,amount_sb
  )
  values(
    'barter',v_listing.id,v_offer.id,v_target_asset.id,v_offer_asset.id,
    v_offer.proposer_id,v_user,v_offer.cash_offer_sb
  )
  returning * into v_transaction;

  return jsonb_build_object(
    'transaction_id',v_transaction.id,
    'offer_id',v_offer.id,
    'status','accepted',
    'cash_offer_sb',v_offer.cash_offer_sb
  );
end;
$$;

revoke all on function public.respond_marketplace_offer(uuid,boolean) from public, anon;
grant execute on function public.respond_marketplace_offer(uuid,boolean) to authenticated;

create or replace function public.cancel_marketplace_offer(p_offer_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_offer public.marketplace_offers%rowtype;
begin
  if v_user is null then raise exception 'Sign in before cancelling an offer.'; end if;
  update public.marketplace_offers
    set status='cancelled',updated_at=now()
    where id=p_offer_id and proposer_id=v_user and status='pending'
    returning * into v_offer;
  if not found then raise exception 'This pending offer could not be found in your account.'; end if;
  return jsonb_build_object('offer_id',v_offer.id,'status','cancelled');
end;
$$;

revoke all on function public.cancel_marketplace_offer(uuid) from public, anon;
grant execute on function public.cancel_marketplace_offer(uuid) to authenticated;

-- Pending offers cannot be accepted after a listing is withdrawn, sold or traded.
create or replace function public.expire_marketplace_offers_for_closed_listing()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('sold','traded','withdrawn') and old.status is distinct from new.status then
    update public.marketplace_offers
      set status='expired',updated_at=now()
      where listing_id=new.id and status='pending';
  end if;
  return new;
end;
$$;

drop trigger if exists expire_marketplace_offers_for_closed_listing on public.marketplace_listings;
create trigger expire_marketplace_offers_for_closed_listing
  after update of status on public.marketplace_listings
  for each row execute function public.expire_marketplace_offers_for_closed_listing();
revoke all on function public.expire_marketplace_offers_for_closed_listing() from public, anon, authenticated;

notify pgrst, 'reload schema';
