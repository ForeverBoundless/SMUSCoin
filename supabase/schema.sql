-- SMUSCoin paper-market database
-- Run this entire file in Supabase Dashboard > SQL Editor.
-- Fictional game only: no blockchain, wallets, deposits, withdrawals, or real-money value.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  handle text not null unique check (handle ~ '^[A-Za-z0-9_]{3,20}$'),
  cash_balance numeric(28,8) not null default 10000 check (cash_balance >= 0),
  smus_balance numeric(28,8) not null default 0 check (smus_balance >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.market_state (
  id integer primary key check (id = 1),
  pool_sb numeric(28,8) not null check (pool_sb > 0),
  pool_smus numeric(28,8) not null check (pool_smus > 0),
  total_supply numeric(28,8) not null check (total_supply > 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.market_ticks (
  id bigint generated always as identity primary key,
  price_sb numeric(28,12) not null check (price_sb > 0),
  created_at timestamptz not null default now()
);

create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  trader_handle text not null,
  side text not null check (side in ('buy','sell')),
  smus_amount numeric(28,8) not null check (smus_amount > 0),
  sb_amount numeric(28,8) not null check (sb_amount > 0),
  price_sb numeric(28,12) not null check (price_sb > 0),
  fee_sb numeric(28,8) not null default 0 check (fee_sb >= 0),
  created_at timestamptz not null default now()
);

insert into public.market_state(id,pool_sb,pool_smus,total_supply)
values(1,100000,1000000,1000000) on conflict(id) do nothing;
insert into public.market_ticks(price_sb)
select pool_sb/pool_smus from public.market_state where id=1
and not exists(select 1 from public.market_ticks);

create index if not exists trades_created_at_idx on public.trades(created_at desc);
create index if not exists trades_user_id_idx on public.trades(user_id,created_at desc);
create index if not exists market_ticks_created_at_idx on public.market_ticks(created_at asc);

alter table public.profiles enable row level security;
alter table public.market_state enable row level security;
alter table public.market_ticks enable row level security;
alter table public.trades enable row level security;

drop policy if exists "Public can read trader profiles" on public.profiles;
create policy "Public can read trader profiles" on public.profiles for select to anon,authenticated using(true);
drop policy if exists "Public can read market state" on public.market_state;
create policy "Public can read market state" on public.market_state for select to anon,authenticated using(true);
drop policy if exists "Public can read market ticks" on public.market_ticks;
create policy "Public can read market ticks" on public.market_ticks for select to anon,authenticated using(true);
drop policy if exists "Public can read paper trades" on public.trades;
create policy "Public can read paper trades" on public.trades for select to anon,authenticated using(true);

grant usage on schema public to anon,authenticated;
grant select on public.profiles,public.market_state,public.market_ticks,public.trades to anon,authenticated;
revoke insert,update,delete on public.profiles,public.market_state,public.market_ticks,public.trades from anon,authenticated;

create or replace function public.create_smus_profile()
returns trigger language plpgsql security definer set search_path='' as $$
declare chosen_handle text;
begin
  chosen_handle:=left(regexp_replace(coalesce(new.raw_user_meta_data->>'handle','trader'),'[^A-Za-z0-9_]','','g'),20);
  if length(chosen_handle)<3 then chosen_handle:='trader_'||left(replace(new.id::text,'-',''),8); end if;
  begin
    insert into public.profiles(id,handle,cash_balance,smus_balance) values(new.id,chosen_handle,10000,0);
  exception when unique_violation then
    insert into public.profiles(id,handle,cash_balance,smus_balance)
    values(new.id,'trader_'||left(replace(new.id::text,'-',''),8),10000,0);
  end;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_smus on auth.users;
create trigger on_auth_user_created_smus after insert on auth.users
for each row execute procedure public.create_smus_profile();
revoke all on function public.create_smus_profile() from public,anon,authenticated;

create or replace function public.place_smus_trade(p_side text,p_amount numeric)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_user uuid:=auth.uid();
  v_profile public.profiles%rowtype;
  v_market public.market_state%rowtype;
  v_fee_rate constant numeric:=0.005;
  v_fee numeric;
  v_net numeric;
  v_smus numeric;
  v_cash numeric;
  v_price numeric;
  v_new_price numeric;
  v_execution_price numeric;
begin
  if v_user is null then raise exception 'Sign in before placing a paper trade.'; end if;
  if p_side is null or p_side not in ('buy','sell') then raise exception 'Trade side must be buy or sell.'; end if;
  if p_amount is null or p_amount<=0 or p_amount>1000000000000 then raise exception 'Enter a valid amount greater than zero.'; end if;

  select * into v_market from public.market_state where id=1 for update;
  select * into v_profile from public.profiles where id=v_user for update;
  if not found then raise exception 'Your paper account could not be found.'; end if;
  v_price:=v_market.pool_sb/v_market.pool_smus;

  if p_side='buy' then
    if p_amount>v_profile.cash_balance then raise exception 'Not enough SMUS Bucks for this purchase.'; end if;
    v_fee:=p_amount*v_fee_rate;
    v_net:=p_amount-v_fee;
    v_smus:=v_market.pool_smus*v_net/(v_market.pool_sb+v_net);
    if v_smus<=0 or v_smus>=v_market.pool_smus then raise exception 'Order is too small or too large for this market.'; end if;
    v_cash:=p_amount;
    v_execution_price:=p_amount/v_smus;
    update public.profiles set cash_balance=cash_balance-v_cash,smus_balance=smus_balance+v_smus where id=v_user;
    update public.market_state set pool_sb=pool_sb+v_cash,pool_smus=pool_smus-v_smus,updated_at=now() where id=1;
  else
    if p_amount>v_profile.smus_balance then raise exception 'You do not have enough SMUS to sell that amount.'; end if;
    v_net:=v_market.pool_sb*p_amount/(v_market.pool_smus+p_amount);
    v_fee:=v_net*v_fee_rate;
    v_cash:=v_net-v_fee;
    v_smus:=p_amount;
    if v_cash<=0 then raise exception 'Order is too small for this market.'; end if;
    v_execution_price:=v_cash/v_smus;
    update public.profiles set cash_balance=cash_balance+v_cash,smus_balance=smus_balance-v_smus where id=v_user;
    update public.market_state set pool_sb=pool_sb-v_cash,pool_smus=pool_smus+v_smus,updated_at=now() where id=1;
  end if;

  select pool_sb/pool_smus into v_new_price from public.market_state where id=1;
  insert into public.trades(user_id,trader_handle,side,smus_amount,sb_amount,price_sb,fee_sb)
  values(v_user,v_profile.handle,p_side,v_smus,case when p_side='buy' then p_amount else v_cash end,v_execution_price,v_fee);
  insert into public.market_ticks(price_sb) values(v_new_price);

  return jsonb_build_object('side',p_side,'smus_amount',v_smus,'sb_amount',case when p_side='buy' then p_amount else v_cash end,'execution_price',v_execution_price,'price_before',v_price,'price_after',v_new_price);
end;
$$;

revoke all on function public.place_smus_trade(text,numeric) from public,anon;
grant execute on function public.place_smus_trade(text,numeric) to authenticated;


-- Latest exchange safeguards for fresh installations.
-- SMUSCoin exchange safety upgrade
-- Apply once in Supabase SQL Editor after the original schema.sql.
-- Adds atomic minimum-received protection to the existing virtual AMM trade function.
drop function if exists public.place_smus_trade(text,numeric);

create or replace function public.place_smus_trade(
  p_side text,
  p_amount numeric,
  p_min_receive numeric default 0
)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  v_user uuid:=auth.uid();
  v_profile public.profiles%rowtype;
  v_market public.market_state%rowtype;
  v_fee_rate constant numeric:=0.005;
  v_fee numeric;
  v_net numeric;
  v_smus numeric;
  v_cash numeric;
  v_price numeric;
  v_new_price numeric;
  v_execution_price numeric;
  v_min_receive numeric:=coalesce(p_min_receive,0);
begin
  if v_user is null then raise exception 'Sign in before placing a paper trade.'; end if;
  if p_side is null or p_side not in ('buy','sell') then raise exception 'Trade side must be buy or sell.'; end if;
  if p_amount is null or p_amount<=0 or p_amount>1000000000000 then raise exception 'Enter a valid amount greater than zero.'; end if;
  if v_min_receive<0 then raise exception 'Minimum received amount cannot be negative.'; end if;

  select * into v_market from public.market_state where id=1 for update;
  select * into v_profile from public.profiles where id=v_user for update;
  if not found then raise exception 'Your paper account could not be found.'; end if;
  v_price:=v_market.pool_sb/v_market.pool_smus;

  if p_side='buy' then
    if p_amount>v_profile.cash_balance then raise exception 'Not enough SMUS Bucks for this purchase.'; end if;
    v_fee:=p_amount*v_fee_rate;
    v_net:=p_amount-v_fee;
    v_smus:=v_market.pool_smus*v_net/(v_market.pool_sb+v_net);
    if v_smus<=0 or v_smus>=v_market.pool_smus then raise exception 'Order is too small or too large for this market.'; end if;
    if v_smus<v_min_receive then raise exception 'Price moved beyond your slippage tolerance. Review the quote and try again.'; end if;
    v_cash:=p_amount;
    v_execution_price:=p_amount/v_smus;
    update public.profiles set cash_balance=cash_balance-v_cash,smus_balance=smus_balance+v_smus where id=v_user;
    update public.market_state set pool_sb=pool_sb+v_cash,pool_smus=pool_smus-v_smus,updated_at=now() where id=1;
  else
    if p_amount>v_profile.smus_balance then raise exception 'You do not have enough SMUS to sell that amount.'; end if;
    v_net:=v_market.pool_sb*p_amount/(v_market.pool_smus+p_amount);
    v_fee:=v_net*v_fee_rate;
    v_cash:=v_net-v_fee;
    v_smus:=p_amount;
    if v_cash<=0 then raise exception 'Order is too small for this market.'; end if;
    if v_cash<v_min_receive then raise exception 'Price moved beyond your slippage tolerance. Review the quote and try again.'; end if;
    v_execution_price:=v_cash/v_smus;
    update public.profiles set cash_balance=cash_balance+v_cash,smus_balance=smus_balance-v_smus where id=v_user;
    update public.market_state set pool_sb=pool_sb-v_cash,pool_smus=pool_smus+v_smus,updated_at=now() where id=1;
  end if;

  select pool_sb/pool_smus into v_new_price from public.market_state where id=1;
  insert into public.trades(user_id,trader_handle,side,smus_amount,sb_amount,price_sb,fee_sb)
  values(v_user,v_profile.handle,p_side,v_smus,case when p_side='buy' then p_amount else v_cash end,v_execution_price,v_fee);
  insert into public.market_ticks(price_sb) values(v_new_price);

  return jsonb_build_object(
    'side',p_side,
    'smus_amount',v_smus,
    'sb_amount',case when p_side='buy' then p_amount else v_cash end,
    'fee_sb',v_fee,
    'execution_price',v_execution_price,
    'price_before',v_price,
    'price_after',v_new_price,
    'minimum_received',v_min_receive
  );
end;
$$;

revoke all on function public.place_smus_trade(text,numeric,numeric) from public,anon;
grant execute on function public.place_smus_trade(text,numeric,numeric) to authenticated;


-- SMUSCoin full-market leaderboard
-- Safe to apply to an existing project after the base schema.
-- Calculates portfolio values from every profile on the server, ranks the
-- complete set, then returns the top N. No arbitrary first-100 client sample.

create or replace function public.get_smus_leaderboard(p_limit integer default 10)
returns table (
  id uuid,
  handle text,
  portfolio_value numeric,
  rank bigint
)
language sql
stable
security definer
set search_path=''
as $$
  with market_price as (
    select pool_sb / pool_smus as price_sb
    from public.market_state
    where id=1
  ),
  valued as (
    select
      p.id,
      p.handle,
      p.created_at,
      p.cash_balance + (p.smus_balance * mp.price_sb) as portfolio_value
    from public.profiles p
    cross join market_price mp
  ),
  ranked as (
    select
      v.id,
      v.handle,
      v.portfolio_value,
      row_number() over (
        order by v.portfolio_value desc, v.created_at asc, v.handle asc
      ) as rank
    from valued v
  )
  select r.id,r.handle,r.portfolio_value,r.rank
  from ranked r
  order by r.rank
  limit least(greatest(coalesce(p_limit,10),1),100);
$$;

revoke all on function public.get_smus_leaderboard(integer) from public;
grant execute on function public.get_smus_leaderboard(integer) to anon,authenticated;


-- SMUSCoin account and market reliability repair
-- Run once in Supabase SQL Editor on an existing installation.
-- Existing profiles and balances are never changed.

create or replace function public.ensure_smus_profile()
returns public.profiles
language plpgsql
security definer
set search_path=''
as $$
declare
  v_user uuid:=auth.uid();
  v_meta jsonb;
  v_handle text;
  v_profile public.profiles%rowtype;
begin
  if v_user is null then
    raise exception 'Sign in before preparing your paper account.';
  end if;

  select * into v_profile from public.profiles where id=v_user;
  if found then return v_profile; end if;

  select raw_user_meta_data into v_meta from auth.users where id=v_user;
  v_handle:=left(regexp_replace(coalesce(v_meta->>'handle','trader'),'[^A-Za-z0-9_]','','g'),20);
  if length(v_handle)<3 then
    v_handle:='trader_'||left(replace(v_user::text,'-',''),8);
  end if;

  begin
    insert into public.profiles(id,handle,cash_balance,smus_balance)
    values(v_user,v_handle,10000,0)
    returning * into v_profile;
  exception when unique_violation then
    v_handle:='trader_'||left(replace(v_user::text,'-',''),12);
    insert into public.profiles(id,handle,cash_balance,smus_balance)
    values(v_user,v_handle,10000,0)
    returning * into v_profile;
  end;
  return v_profile;
end;
$$;

revoke all on function public.ensure_smus_profile() from public,anon;
grant execute on function public.ensure_smus_profile() to authenticated;

-- Backfill any accounts created before the profile-creation trigger existed.
do $$
declare
  u record;
  h text;
begin
  for u in
    select au.id,au.raw_user_meta_data
    from auth.users au
    where not exists(select 1 from public.profiles p where p.id=au.id)
  loop
    h:=left(regexp_replace(coalesce(u.raw_user_meta_data->>'handle','trader'),'[^A-Za-z0-9_]','','g'),20);
    if length(h)<3 then h:='trader_'||left(replace(u.id::text,'-',''),8); end if;
    begin
      insert into public.profiles(id,handle,cash_balance,smus_balance)
      values(u.id,h,10000,0)
      on conflict(id) do nothing;
    exception when unique_violation then
      insert into public.profiles(id,handle,cash_balance,smus_balance)
      values(u.id,'trader_'||left(replace(u.id::text,'-',''),12),10000,0)
      on conflict(id) do nothing;
    end;
  end loop;
end;
$$;

-- Public, server-ranked leaderboard. No arbitrary first-100 sample.
create or replace function public.get_smus_leaderboard(p_limit integer default 10)
returns table(id uuid,handle text,portfolio_value numeric,rank bigint)
language sql
stable
security definer
set search_path=''
as $$
  with market_price as (
    select pool_sb/pool_smus as price_sb from public.market_state where id=1
  ),
  valued as (
    select p.id,p.handle,p.created_at,
           p.cash_balance+(p.smus_balance*mp.price_sb) as portfolio_value
    from public.profiles p cross join market_price mp
  ),
  ranked as (
    select v.id,v.handle,v.portfolio_value,
           row_number() over(order by v.portfolio_value desc,v.created_at asc,v.handle asc) as rank
    from valued v
  )
  select r.id,r.handle,r.portfolio_value,r.rank
  from ranked r order by r.rank
  limit least(greatest(coalesce(p_limit,10),1),100);
$$;
revoke all on function public.get_smus_leaderboard(integer) from public;
grant execute on function public.get_smus_leaderboard(integer) to anon,authenticated;

-- Aggregate 24-hour activity in Postgres, avoiding the PostgREST 1,000-row cap.
create or replace function public.get_smus_market_24h_stats()
returns table(volume_sb numeric,trade_count bigint,high_price numeric,low_price numeric)
language sql
stable
security definer
set search_path=''
as $$
  select
    coalesce(sum(t.sb_amount),0),
    count(*)::bigint,
    coalesce(max(t.price_sb),(select pool_sb/pool_smus from public.market_state where id=1)),
    coalesce(min(t.price_sb),(select pool_sb/pool_smus from public.market_state where id=1))
  from public.trades t
  where t.created_at>=now()-interval '24 hours';
$$;
revoke all on function public.get_smus_market_24h_stats() from public;
grant execute on function public.get_smus_market_24h_stats() to anon,authenticated;
