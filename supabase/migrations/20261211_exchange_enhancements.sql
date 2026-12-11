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

-- Refresh PostgREST so the browser RPC can discover the new function signature.
notify pgrst, 'reload schema';
