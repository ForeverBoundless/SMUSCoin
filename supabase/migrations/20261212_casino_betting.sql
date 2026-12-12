-- SMUSCoin Casino: SMUSBucks betting.
-- Run once in Supabase SQL Editor, after schema.sql. Safe to re-run.
-- Every shuffle, roll, rule and payout happens here. The browser only sends
-- a bet and a move, so it cannot choose an outcome or edit a balance.
-- Fictional game data only: SB has no real-money value.

create table if not exists public.casino_rounds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  game text not null check (game in ('twentyone','dice','baccarat','poker','craps')),
  stake numeric(28,8) not null check (stake > 0),
  payout numeric(28,8) not null default 0 check (payout >= 0),
  status text not null default 'active' check (status in ('active','done')),
  outcome text,
  state jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  settled_at timestamptz
);

-- One unfinished round per player per table.
create unique index if not exists casino_rounds_one_active
  on public.casino_rounds(user_id, game) where status = 'active';
create index if not exists casino_rounds_user_idx
  on public.casino_rounds(user_id, created_at desc);

-- No policies and no grants: active rounds hold hidden cards, so the table is
-- reachable only through the functions below.
alter table public.casino_rounds enable row level security;
revoke all on public.casino_rounds from public, anon, authenticated;

-- Random integer in 0..n-1. The first 32 bits of a v4 UUID are random.
create or replace function public.smus_casino_rand(n integer)
returns integer language sql volatile set search_path='' as $$
  select (('x'||substr(replace(gen_random_uuid()::text,'-',''),1,8))::bit(32)::bigint % n)::integer;
$$;

create or replace function public.smus_casino_deck()
returns jsonb language sql volatile set search_path='' as $$
  select jsonb_agg(jsonb_build_object('suit',s,'rank',r) order by gen_random_uuid())
  from unnest(array['♠','♥','♦','♣']) s cross join generate_series(1,13) r;
$$;

-- SMUS 21: aces 1/11, sevens 1/7, faces 10.
create or replace function public.smus_casino_21(cards jsonb, out total integer, out soft17 boolean)
language plpgsql immutable set search_path='' as $$
declare
  totals integer[]:=array[0];
  opts integer[];
  c jsonb;
  r integer;
begin
  for c in select * from jsonb_array_elements(cards) loop
    r:=(c->>'rank')::integer;
    opts:=case when r=1 then array[1,11] when r=7 then array[1,7] else array[least(r,10)] end;
    select array_agg(distinct t+o) into totals from unnest(totals) t cross join unnest(opts) o;
  end loop;
  select coalesce(max(t) filter (where t<=21), min(t)),
         coalesce(max(t) filter (where t<=21)=17 and bool_or(t<17), false)
    into total, soft17 from unnest(totals) t;
end;
$$;

-- Five-card hand score: category * 10^7 + tiebreakers (higher wins).
create or replace function public.smus_casino_poker(cards jsonb)
returns bigint language plpgsql immutable set search_path='' as $$
declare
  ranks integer[];
  grp_rank integer[];
  grp_count integer[];
  flush boolean;
  straight integer:=0;
  cat integer;
  tiebreak bigint:=0;
  i integer;
begin
  select array_agg(case when (c->>'rank')::integer=1 then 14 else (c->>'rank')::integer end),
         count(distinct c->>'suit')=1
    into ranks, flush from jsonb_array_elements(cards) c;
  select array_agg(r order by n desc, r desc), array_agg(n order by n desc, r desc)
    into grp_rank, grp_count
    from (select r, count(*)::integer n from unnest(ranks) r group by r) g;
  if cardinality(grp_rank)=5 then
    if grp_rank[1]-grp_rank[5]=4 then straight:=grp_rank[1];
    elsif grp_rank[1]=14 and grp_rank[2]=5 then straight:=5;
    end if;
  end if;
  cat:=case
    when flush and straight>0 then 8
    when grp_count[1]=4 then 7
    when grp_count[1]=3 and grp_count[2]=2 then 6
    when flush then 5
    when straight>0 then 4
    when grp_count[1]=3 then 3
    when grp_count[1]=2 and grp_count[2]=2 then 2
    when grp_count[1]=2 then 1
    else 0 end;
  if cat in (4,8) then return cat*10000000::bigint+straight; end if;
  for i in 1..5 loop
    tiebreak:=tiebreak*15+coalesce(grp_rank[i],0);
  end loop;
  return cat*10000000::bigint+tiebreak;
end;
$$;

-- Zero-based positions the dealer keeps.
create or replace function public.smus_casino_dealer_holds(cards jsonb)
returns integer[] language plpgsql immutable set search_path='' as $$
declare
  holds integer[];
begin
  if public.smus_casino_poker(cards)>=40000000 then return array[0,1,2,3,4]; end if;
  with c as (
    select (ord-1)::integer i, value->>'suit' suit,
           case when (value->>'rank')::integer=1 then 14 else (value->>'rank')::integer end r
    from jsonb_array_elements(cards) with ordinality as e(value,ord)
  )
  select array_agg(i) into holds from c
    where r in (select r from c group by r having count(*)>=2);
  if holds is not null then return holds; end if;
  with c as (
    select (ord-1)::integer i, value->>'suit' suit
    from jsonb_array_elements(cards) with ordinality as e(value,ord)
  )
  select array_agg(i) into holds from c
    where suit in (select suit from c group by suit having count(*)=4);
  if holds is not null then return holds; end if;
  select array[(ord-1)::integer] into holds
    from jsonb_array_elements(cards) with ordinality as e(value,ord)
    where (value->>'rank')::integer in (1,12,13)
    order by case when (value->>'rank')::integer=1 then 14 else (value->>'rank')::integer end desc
    limit 1;
  return coalesce(holds,'{}');
end;
$$;

-- Total returned per SB staked (the stake was already taken).
create or replace function public.smus_casino_dice_multiplier(vals jsonb, wild integer, out label text, out mult numeric)
language plpgsql immutable set search_path='' as $$
declare
  v integer[];
  u integer[];
  top integer;
  second integer;
begin
  select array_agg(x::integer order by x::integer) into v from jsonb_array_elements_text(vals) x;
  select array_agg(distinct x) into u from unnest(v) x;
  select max(n) into top from (select count(*)::integer n from unnest(v) x group by x) g;
  select n into second from (select count(*)::integer n from unnest(v) x group by x order by 1 desc offset 1 limit 1) g;
  if top=5 then label:='Five of a kind'; mult:=5;
  elsif v in (array[1,2,3,4,5],array[2,3,4,5,6]) then label:='Large straight'; mult:=2;
  elsif top=4 then label:='Four of a kind'; mult:=1.5;
  elsif top=3 and second=2 then label:='Full house'; mult:=1;
  elsif u @> array[1,2,3,4] or u @> array[2,3,4,5] or u @> array[3,4,5,6] then label:='Small straight'; mult:=0.5;
  elsif top=3 then label:='Three of a kind'; mult:=0;
  elsif top=2 and second=2 then label:='Two pairs'; mult:=0;
  elsif top=2 then label:='One pair'; mult:=0;
  else label:='Chance'; mult:=0;
  end if;
  if mult>0 and (select count(*) from unnest(v) x where x=wild)>=3 then mult:=mult+0.5; end if;
end;
$$;

-- What the player may see. Hidden cards and the deck never leave the database.
create or replace function public.smus_casino_view(p_id uuid)
returns jsonb language plpgsql stable set search_path='' as $$
declare
  r public.casino_rounds%rowtype;
  data jsonb;
  balance numeric;
begin
  select * into r from public.casino_rounds where id=p_id;
  select cash_balance into balance from public.profiles where id=r.user_id;
  data:=r.state-'deck';
  if r.status='active' and r.game='twentyone' then
    data:=jsonb_set(data,'{dealer}',jsonb_build_array(r.state->'dealer'->0));
  elsif r.status='active' and r.game='poker' then
    data:=data-'dealer';
  end if;
  return jsonb_build_object('id',r.id,'game',r.game,'status',r.status,'stake',r.stake,
    'payout',r.payout,'outcome',r.outcome,'balance',balance,'data',data);
end;
$$;

create or replace function public.smus_casino_settle(p_id uuid, p_outcome text, p_mult numeric)
returns void language plpgsql set search_path='' as $$
declare
  r public.casino_rounds%rowtype;
  v_payout numeric;
begin
  select * into r from public.casino_rounds where id=p_id and status='active' for update;
  if not found then return; end if;
  v_payout:=trunc(r.stake*p_mult,2);
  update public.casino_rounds
    set status='done', outcome=p_outcome, payout=v_payout, settled_at=now()
    where id=p_id;
  update public.profiles set cash_balance=cash_balance+v_payout where id=r.user_id;
end;
$$;

-- Dealer plays out, then the hands are compared.
create or replace function public.smus_casino_stand(p_id uuid)
returns void language plpgsql set search_path='' as $$
declare
  s jsonb;
  d record;
  p integer;
  n integer;
begin
  select state into s from public.casino_rounds where id=p_id;
  loop
    select * into d from public.smus_casino_21(s->'dealer');
    exit when not (d.total<17 or d.soft17);
    n:=jsonb_array_length(s->'deck')-1;
    s:=jsonb_set(s,'{dealer}',(s->'dealer')||jsonb_build_array(s->'deck'->n));
    s:=jsonb_set(s,'{deck}',(s->'deck')-n);
  end loop;
  update public.casino_rounds set state=s where id=p_id;
  select total into p from public.smus_casino_21(s->'player');
  if d.total>21 or p>d.total then perform public.smus_casino_settle(p_id,'wins',2);
  elsif p<d.total then perform public.smus_casino_settle(p_id,'losses',0);
  else perform public.smus_casino_settle(p_id,'ties',1);
  end if;
end;
$$;

-- Place a bet and open a round. p_choice is the baccarat side.
create or replace function public.smus_casino_start(p_game text, p_bet numeric, p_choice text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_user uuid:=auth.uid();
  v_balance numeric;
  v_id uuid;
  v_deck jsonb;
  s jsonb;
  cards jsonb[];
  player jsonb;
  dealer jsonb;
  p integer;
  d integer;
  pt integer:=null;
  bt integer:=null;
  draws boolean;
  natural_hand boolean;
  result text;
  i integer;
begin
  if v_user is null then raise exception 'Sign in to bet SMUSBucks.'; end if;
  if p_game is null or p_game not in ('twentyone','dice','baccarat','poker','craps') then
    raise exception 'That table does not take bets.';
  end if;
  if p_bet is null or not (p_bet>=1 and p_bet<=1000) or p_bet<>round(p_bet,2) then
    raise exception 'Bet between SB 1 and SB 1,000, with at most two decimals.';
  end if;
  if p_game='baccarat' and (p_choice is null or p_choice not in ('player','banker','ties')) then
    raise exception 'Choose Player, Banker or Tie.';
  end if;

  -- Locking the profile serialises this player's bets, trades and purchases.
  select cash_balance into v_balance from public.profiles where id=v_user for update;
  if not found then raise exception 'Your paper account could not be found.'; end if;
  if exists(select 1 from public.casino_rounds where user_id=v_user and game=p_game and status='active') then
    raise exception 'Finish your current round at this table first.';
  end if;
  if v_balance<p_bet then raise exception 'Not enough SMUSBucks for this bet.'; end if;
  update public.profiles set cash_balance=cash_balance-p_bet where id=v_user;

  if p_game='dice' then
    select jsonb_build_object(
      'values',jsonb_agg(public.smus_casino_rand(6)+1),
      'held',jsonb_build_array(false,false,false,false,false),
      'rolls',1,'wild',public.smus_casino_rand(6)+1)
      into s from generate_series(1,5);
  elsif p_game='craps' then
    s:=jsonb_build_object('point',null,'die1',null,'die2',null,'total',null,'rolls',0,'history','[]'::jsonb);
  else
    v_deck:=public.smus_casino_deck();
    select array_agg(value order by ord) into cards
      from jsonb_array_elements(v_deck) with ordinality as e(value,ord);
    if p_game='twentyone' then
      s:=jsonb_build_object('player',to_jsonb(cards[1:2]),'dealer',to_jsonb(cards[3:4]),'deck',to_jsonb(cards[5:52]));
    elsif p_game='poker' then
      s:=jsonb_build_object('player',to_jsonb(cards[1:5]),'dealer',to_jsonb(cards[6:10]),'deck',to_jsonb(cards[11:52]));
    else
      player:=to_jsonb(cards[1:2]);
      dealer:=to_jsonb(cards[3:4]);
      select sum(case when (c->>'rank')::integer>=10 then 0 else (c->>'rank')::integer end)%10
        into p from jsonb_array_elements(player) c;
      select sum(case when (c->>'rank')::integer>=10 then 0 else (c->>'rank')::integer end)%10
        into d from jsonb_array_elements(dealer) c;
      natural_hand:=p>=8 or d>=8;
      i:=5;
      if not natural_hand then
        if p<=5 then
          pt:=(cards[i]->>'rank')::integer; if pt>=10 then pt:=0; end if;
          player:=player||jsonb_build_array(cards[i]);
          p:=(p+pt)%10; i:=i+1;
        end if;
        draws:=case
          when pt is null then d<=5
          when d<=2 then true
          when d=3 then pt<>8
          when d=4 then pt between 2 and 7
          when d=5 then pt between 4 and 7
          when d=6 then pt in (6,7)
          else false end;
        if draws then
          bt:=(cards[i]->>'rank')::integer; if bt>=10 then bt:=0; end if;
          dealer:=dealer||jsonb_build_array(cards[i]);
          d:=(d+bt)%10;
        end if;
      end if;
      result:=case when p>d then 'player' when d>p then 'banker' else 'ties' end;
      s:=jsonb_build_object('player',player,'banker',dealer,'playerThird',pt,'bankerThird',bt,
        'natural',natural_hand,'choice',p_choice);
    end if;
  end if;

  insert into public.casino_rounds(user_id,game,stake,state)
  values(v_user,p_game,p_bet,s) returning id into v_id;

  if p_game='baccarat' then
    -- Player 1:1, Banker 0.95:1, Tie 8:1. A tie returns Player/Banker bets.
    perform public.smus_casino_settle(v_id,result,case
      when result=p_choice then case p_choice when 'player' then 2 when 'banker' then 1.95 else 9 end
      when result='ties' then 1
      else 0 end);
  elsif p_game='twentyone' then
    select total into p from public.smus_casino_21(s->'player');
    select total into d from public.smus_casino_21(s->'dealer');
    if p=21 and d=21 then perform public.smus_casino_settle(v_id,'ties',1);
    elsif p=21 then perform public.smus_casino_settle(v_id,'wins',2.5);
    elsif d=21 then perform public.smus_casino_settle(v_id,'losses',0);
    end if;
  end if;

  return public.smus_casino_view(v_id);
end;
$$;

-- Make a move: hit, stand (21); reroll, score (dice); draw (poker); roll (craps).
-- p_holds lists zero-based dice or cards to keep.
create or replace function public.smus_casino_action(p_round uuid, p_action text, p_holds integer[] default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_user uuid:=auth.uid();
  r public.casino_rounds%rowtype;
  s jsonb;
  n integer;
  i integer;
  total integer;
  holds integer[];
  die1 integer;
  die2 integer;
  point integer;
  dice record;
  mine bigint;
  house bigint;
begin
  if v_user is null then raise exception 'Sign in to bet SMUSBucks.'; end if;
  perform 1 from public.profiles where id=v_user for update;
  select * into r from public.casino_rounds where id=p_round and user_id=v_user for update;
  if not found or r.status<>'active' then raise exception 'That round is no longer open.'; end if;
  s:=r.state;

  if r.game='twentyone' and p_action='hit' then
    n:=jsonb_array_length(s->'deck')-1;
    s:=jsonb_set(s,'{player}',(s->'player')||jsonb_build_array(s->'deck'->n));
    s:=jsonb_set(s,'{deck}',(s->'deck')-n);
    update public.casino_rounds set state=s where id=r.id;
    select t.total into total from public.smus_casino_21(s->'player') t;
    if total>21 then perform public.smus_casino_settle(r.id,'losses',0);
    elsif total=21 then perform public.smus_casino_stand(r.id);
    end if;

  elsif r.game='twentyone' and p_action='stand' then
    perform public.smus_casino_stand(r.id);

  elsif r.game='dice' and p_action in ('reroll','score') then
    if p_action='reroll' then
      for i in 0..4 loop
        if i=any(coalesce(p_holds,'{}')) then
          s:=jsonb_set(s,array['held',i::text],'true'::jsonb);
        else
          s:=jsonb_set(s,array['held',i::text],'false'::jsonb);
          s:=jsonb_set(s,array['values',i::text],to_jsonb(public.smus_casino_rand(6)+1));
        end if;
      end loop;
      s:=jsonb_set(s,'{rolls}',to_jsonb((s->>'rolls')::integer+1));
      update public.casino_rounds set state=s where id=r.id;
    end if;
    -- The third roll is final, so it scores itself.
    if p_action='score' or (s->>'rolls')::integer>=3 then
      select * into dice from public.smus_casino_dice_multiplier(s->'values',(s->>'wild')::integer);
      update public.casino_rounds set state=s||jsonb_build_object('label',dice.label,'multiplier',dice.mult) where id=r.id;
      perform public.smus_casino_settle(r.id,case when dice.mult>1 then 'wins' when dice.mult=1 then 'ties' else 'losses' end,dice.mult);
    end if;

  elsif r.game='poker' and p_action='draw' then
    holds:=public.smus_casino_dealer_holds(s->'dealer');
    n:=jsonb_array_length(s->'deck')-1;
    for i in 0..4 loop
      if not (i=any(coalesce(p_holds,'{}'))) then
        s:=jsonb_set(s,array['player',i::text],s->'deck'->n); n:=n-1;
      end if;
    end loop;
    for i in 0..4 loop
      if not (i=any(holds)) then
        s:=jsonb_set(s,array['dealer',i::text],s->'deck'->n); n:=n-1;
      end if;
    end loop;
    update public.casino_rounds set state=s-'deck' where id=r.id;
    mine:=public.smus_casino_poker(s->'player');
    house:=public.smus_casino_poker(s->'dealer');
    -- Wins pay 0.95:1; ties return the stake.
    if mine>house then perform public.smus_casino_settle(r.id,'wins',1.95);
    elsif mine<house then perform public.smus_casino_settle(r.id,'losses',0);
    else perform public.smus_casino_settle(r.id,'ties',1);
    end if;

  elsif r.game='craps' and p_action='roll' then
    die1:=public.smus_casino_rand(6)+1;
    die2:=public.smus_casino_rand(6)+1;
    total:=die1+die2;
    point:=(s->>'point')::integer;
    s:=s||jsonb_build_object('die1',die1,'die2',die2,'total',total,
      'rolls',(s->>'rolls')::integer+1,
      'history',jsonb_path_query_array(
        jsonb_build_array(jsonb_build_object('die1',die1,'die2',die2,'total',total,
          'phase',case when point is null then 'comeout' else 'point' end))||(s->'history'),
        '$[0 to 7]'));
    -- Wins pay 0.95:1 because 12 pushes instead of losing on the come-out.
    if point is null then
      if total in (4,5,6,8,9,10) then s:=jsonb_set(s,'{point}',to_jsonb(total)); end if;
      update public.casino_rounds set state=s where id=r.id;
      if total in (7,11) then perform public.smus_casino_settle(r.id,'wins',1.95);
      elsif total in (2,3) then perform public.smus_casino_settle(r.id,'losses',0);
      elsif total=12 then perform public.smus_casino_settle(r.id,'pushes',1);
      end if;
    else
      update public.casino_rounds set state=s where id=r.id;
      if total=point then perform public.smus_casino_settle(r.id,'wins',1.95);
      elsif total=7 then perform public.smus_casino_settle(r.id,'losses',0);
      end if;
    end if;

  else
    raise exception 'That move is not available.';
  end if;

  return public.smus_casino_view(r.id);
end;
$$;

-- Balance plus any unfinished rounds, so a reload resumes where you left off.
create or replace function public.smus_casino_state()
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_user uuid:=auth.uid();
begin
  if v_user is null then raise exception 'Sign in to bet SMUSBucks.'; end if;
  return jsonb_build_object(
    'balance',(select cash_balance from public.profiles where id=v_user),
    'rounds',(select coalesce(jsonb_agg(public.smus_casino_view(id)),'[]'::jsonb)
              from public.casino_rounds where user_id=v_user and status='active'));
end;
$$;

-- Helpers are internal; only the three entry points are callable.
revoke all on function public.smus_casino_rand(integer) from public, anon, authenticated;
revoke all on function public.smus_casino_deck() from public, anon, authenticated;
revoke all on function public.smus_casino_21(jsonb) from public, anon, authenticated;
revoke all on function public.smus_casino_poker(jsonb) from public, anon, authenticated;
revoke all on function public.smus_casino_dealer_holds(jsonb) from public, anon, authenticated;
revoke all on function public.smus_casino_dice_multiplier(jsonb,integer) from public, anon, authenticated;
revoke all on function public.smus_casino_view(uuid) from public, anon, authenticated;
revoke all on function public.smus_casino_settle(uuid,text,numeric) from public, anon, authenticated;
revoke all on function public.smus_casino_stand(uuid) from public, anon, authenticated;
revoke all on function public.smus_casino_start(text,numeric,text) from public, anon;
revoke all on function public.smus_casino_action(uuid,text,integer[]) from public, anon;
revoke all on function public.smus_casino_state() from public, anon;
grant execute on function public.smus_casino_start(text,numeric,text) to authenticated;
grant execute on function public.smus_casino_action(uuid,text,integer[]) to authenticated;
grant execute on function public.smus_casino_state() to authenticated;

notify pgrst, 'reload schema';
