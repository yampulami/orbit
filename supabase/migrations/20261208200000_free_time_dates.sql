-- Free time: dated busy times, so friends are not told you are free when you have a plan, an event, a pod meetup or a timed reminder.
--
-- Same rules as the weekly blocks (busy_blocks): nothing is stored unless sharing is on, only a start and an end (no names, no places),
-- turning sharing off deletes them, friends read only through a function that re-checks each person and limits how often they may ask.

create table if not exists public.busy_dates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  check (ends_at > starts_at and ends_at - starts_at <= interval '24 hours')
);
create index if not exists busy_dates_user_idx on public.busy_dates (user_id, ends_at);
alter table public.busy_dates enable row level security;

drop policy if exists "busy dates own read" on public.busy_dates;
create policy "busy dates own read" on public.busy_dates for select to authenticated using (user_id = auth.uid());
-- No insert, update or delete policies: written only through the function below.

-- Replace your own dated busy times in one go (at most 200, none further than 30 days ahead).
create or replace function public.set_busy_dates(items jsonb)
returns void language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  b jsonb;
  s timestamptz;
  e timestamptz;
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) > 200 then
    raise exception 'That is too many busy times.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.availability_sharing where user_id = me and enabled) then
    raise exception 'Turn on sharing first.' using errcode = 'P0001';
  end if;
  delete from public.busy_dates where user_id = me;
  for b in select * from jsonb_array_elements(items) loop
    s := (b->>'s')::timestamptz;
    e := (b->>'e')::timestamptz;
    if e > s and e - s <= interval '24 hours' and e > now() and s < now() + interval '30 days' then
      insert into public.busy_dates (user_id, starts_at, ends_at) values (me, s, e);
    end if;
  end loop;
end;
$$;
revoke all on function public.set_busy_dates(jsonb) from public, anon;
grant execute on function public.set_busy_dates(jsonb) to authenticated;

create or replace function public.friend_busy_dates(ids uuid[])
returns table (user_id uuid, starts_at timestamptz, ends_at timestamptz)
language plpgsql security definer set search_path = public
as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if coalesce(array_length(ids, 1), 0) = 0 then return; end if;
  if array_length(ids, 1) > 60 then raise exception 'That is too many people at once.' using errcode = 'P0001'; end if;
  if not public.rate_limit_hit('busy-dates:' || me::text, 120, 3600) then
    raise exception 'rate_limited' using errcode = 'P0001', hint = 'You are looking up free time too fast. Wait a little and try again.';
  end if;
  return query
    select d.user_id, d.starts_at, d.ends_at
    from public.busy_dates d
    where d.user_id = any (ids) and d.user_id <> me and d.ends_at > now() and public.can_see_free_time(d.user_id)
    limit 3000;
end;
$$;
revoke all on function public.friend_busy_dates(uuid[]) from public, anon;
grant execute on function public.friend_busy_dates(uuid[]) to authenticated;

-- Turning sharing off removes both kinds of busy time.
create or replace function public.set_free_time_sharing(on_ boolean)
returns void language plpgsql security definer set search_path = public
as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  insert into public.availability_sharing (user_id, enabled, updated_at) values (me, on_, now())
  on conflict (user_id) do update set enabled = excluded.enabled, updated_at = now();
  if not on_ then
    delete from public.busy_blocks where user_id = me;
    delete from public.busy_dates where user_id = me;
  end if;
end;
$$;
grant execute on function public.set_free_time_sharing(boolean) to authenticated;
