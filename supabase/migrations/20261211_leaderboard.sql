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
