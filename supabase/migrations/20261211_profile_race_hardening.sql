-- SMUSCoin profile creation concurrency hardening.
-- Run once after schema.sql and 20261211_reliability_fixes.sql.
-- Existing balances and profiles are not modified.

create or replace function public.create_smus_profile()
returns trigger
language plpgsql
security definer
set search_path=''
as $$
declare
  v_handle text;
begin
  v_handle:=left(regexp_replace(coalesce(new.raw_user_meta_data->>'handle','trader'),'[^A-Za-z0-9_]','','g'),20);
  if length(v_handle)<3 then
    v_handle:='trader_'||left(replace(new.id::text,'-',''),8);
  end if;

  begin
    insert into public.profiles(id,handle,cash_balance,smus_balance)
    values(new.id,v_handle,10000,0)
    on conflict (id) do nothing;
  exception when unique_violation then
    -- The preferred handle belongs to another user. Use a stable
    -- user-specific fallback; an existing profile id remains untouched.
    v_handle:='trader_'||left(replace(new.id::text,'-',''),12);
    insert into public.profiles(id,handle,cash_balance,smus_balance)
    values(new.id,v_handle,10000,0)
    on conflict (id) do nothing;
  end;

  return new;
end;
$$;

revoke all on function public.create_smus_profile() from public,anon,authenticated;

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

  select * into v_profile
  from public.profiles
  where id=v_user;

  if found then
    return v_profile;
  end if;

  select raw_user_meta_data into v_meta
  from auth.users
  where id=v_user;

  v_handle:=left(regexp_replace(coalesce(v_meta->>'handle','trader'),'[^A-Za-z0-9_]','','g'),20);
  if length(v_handle)<3 then
    v_handle:='trader_'||left(replace(v_user::text,'-',''),8);
  end if;

  begin
    insert into public.profiles(id,handle,cash_balance,smus_balance)
    values(v_user,v_handle,10000,0)
    on conflict (id) do nothing;
  exception when unique_violation then
    -- Resolve handle collisions without ever resetting or overwriting an
    -- existing account. The id conflict is independently idempotent.
    v_handle:='trader_'||left(replace(v_user::text,'-',''),12);
    insert into public.profiles(id,handle,cash_balance,smus_balance)
    values(v_user,v_handle,10000,0)
    on conflict (id) do nothing;
  end;

  select * into v_profile
  from public.profiles
  where id=v_user;

  if not found then
    raise exception 'Your paper account could not be created.';
  end if;

  return v_profile;
end;
$$;

revoke all on function public.ensure_smus_profile() from public,anon;
grant execute on function public.ensure_smus_profile() to authenticated;

notify pgrst, 'reload schema';
