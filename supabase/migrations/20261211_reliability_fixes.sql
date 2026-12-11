-- SMUSCoin account and market reliability repair
-- Run once in Supabase SQL Editor on an existing installation.
-- Existing profiles and balances are never changed.

-- Ensure the singleton market row exists for installations where it was removed.
insert into public.market_state(id,pool_sb,pool_smus,total_supply)
values(1,100000,1000000,1000000) on conflict(id) do nothing;
insert into public.market_ticks(price_sb)
select pool_sb/pool_smus from public.market_state where id=1
and not exists(select 1 from public.market_ticks);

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
security invoker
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
security invoker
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
