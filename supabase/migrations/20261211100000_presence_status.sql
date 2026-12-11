-- Free now: a short-lived "I am up for something" status, shown only to the friends its owner picked.
--
-- Rules: off by default, one per person, lasts at most 60 minutes, never holds a location or anything about a schedule.
-- An expired or withdrawn status is never returned, even before anything deletes it. The table has no policies for others:
-- friends read only through friends_presence(), which checks friendship and blocks each time.

create table if not exists public.presence_status (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  intent text not null check (intent in ('coffee', 'study', 'lunch', 'hang')),
  audience uuid[] not null check (coalesce(array_length(audience, 1), 0) between 1 and 60),
  begins_at timestamptz not null default now(),
  expires_at timestamptz not null,
  check (expires_at > begins_at and expires_at - begins_at <= interval '60 minutes')
);
alter table public.presence_status enable row level security;

drop policy if exists "presence own read" on public.presence_status;
create policy "presence own read" on public.presence_status for select to authenticated using (owner_id = auth.uid());
-- No insert, update or delete policies: written only through the functions below.

create or replace function public.set_presence(intent_ text, minutes_ int, audience_ uuid[])
returns timestamptz language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  allowed uuid[];
  till timestamptz;
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if minutes_ not in (15, 30, 60) then raise exception 'Choose 15, 30 or 60 minutes.' using errcode = 'P0001'; end if;
  if not public.rate_limit_hit('presence-set:' || me::text, 20, 3600) then
    raise exception 'rate_limited' using errcode = 'P0001', hint = 'You have changed your status a lot. Wait a little.';
  end if;
  select array_agg(distinct a) into allowed
  from unnest(audience_) as a
  where a <> me and public.are_friends(me, a) and not public.is_blocked(me, a);
  if coalesce(array_length(allowed, 1), 0) = 0 then raise exception 'Pick at least one friend to show it to.' using errcode = 'P0001'; end if;
  till := now() + make_interval(mins => minutes_);
  insert into public.presence_status (owner_id, intent, audience, begins_at, expires_at)
  values (me, intent_, allowed, now(), till)
  on conflict (owner_id) do update set intent = excluded.intent, audience = excluded.audience, begins_at = excluded.begins_at, expires_at = excluded.expires_at;
  return till;
end;
$$;
revoke all on function public.set_presence(text, int, uuid[]) from public, anon;
grant execute on function public.set_presence(text, int, uuid[]) to authenticated;

create or replace function public.clear_presence()
returns void language sql security definer set search_path = public
as $$ delete from public.presence_status where owner_id = auth.uid(); $$;
revoke all on function public.clear_presence() from public, anon;
grant execute on function public.clear_presence() to authenticated;

create or replace function public.friends_presence()
returns table (owner_id uuid, intent text, expires_at timestamptz)
language plpgsql security definer set search_path = public
as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if not public.rate_limit_hit('presence-read:' || me::text, 240, 3600) then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  return query
    select p.owner_id, p.intent, p.expires_at
    from public.presence_status p
    where p.expires_at > now() and me = any (p.audience) and public.are_friends(me, p.owner_id) and not public.is_blocked(me, p.owner_id)
    limit 60;
end;
$$;
revoke all on function public.friends_presence() from public, anon;
grant execute on function public.friends_presence() to authenticated;
