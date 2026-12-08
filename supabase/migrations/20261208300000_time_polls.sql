-- Voting on times: someone offers 2 or 3 times to a group, members tick the ones they can make, and the person who asked locks one in.
-- Options are not plans: they mark nobody busy until one is chosen, when it becomes an ordinary hangout and everyone who ticked it is marked going.

create table if not exists public.campus_time_polls (
  id uuid primary key,
  group_id uuid not null references public.campus_groups(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  place_name text not null check (char_length(place_name) between 1 and 120),
  duration_minutes integer not null check (duration_minutes between 15 and 720),
  options timestamptz[] not null check (cardinality(options) between 2 and 3),
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  hangout_id uuid references public.campus_hangouts(id) on delete set null
);
create index if not exists campus_time_polls_group_idx on public.campus_time_polls (group_id, created_at desc);

create table if not exists public.campus_time_poll_votes (
  poll_id uuid not null references public.campus_time_polls(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  -- which options this person can make, counted from 0
  picks smallint[] not null default '{}' check (cardinality(picks) <= 3 and picks <@ array[0, 1, 2]::smallint[]),
  updated_at timestamptz not null default now(),
  primary key (poll_id, user_id)
);

alter table public.campus_time_polls enable row level security;
alter table public.campus_time_poll_votes enable row level security;

create or replace function public.can_see_time_poll(pid uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.campus_time_polls p
    where p.id = pid and public.is_campus_group_member(p.group_id) and not public.is_blocked(auth.uid(), p.created_by)
  )
$$;
revoke all on function public.can_see_time_poll(uuid) from public, anon;
grant execute on function public.can_see_time_poll(uuid) to authenticated;

drop policy if exists "time polls read" on public.campus_time_polls;
create policy "time polls read" on public.campus_time_polls for select to authenticated
using (public.is_campus_group_member(group_id) and not public.is_blocked(auth.uid(), created_by));
drop policy if exists "time polls ask" on public.campus_time_polls;
create policy "time polls ask" on public.campus_time_polls for insert to authenticated
with check (created_by = auth.uid() and public.is_campus_group_member(group_id) and closed_at is null and hangout_id is null);
-- Withdraw your own. Closing happens only through close_time_poll below (there is no update policy).
drop policy if exists "time polls withdraw" on public.campus_time_polls;
create policy "time polls withdraw" on public.campus_time_polls for delete to authenticated using (created_by = auth.uid());

drop policy if exists "time votes read" on public.campus_time_poll_votes;
create policy "time votes read" on public.campus_time_poll_votes for select to authenticated using (public.can_see_time_poll(poll_id));
drop policy if exists "time votes cast" on public.campus_time_poll_votes;
create policy "time votes cast" on public.campus_time_poll_votes for insert to authenticated
with check (user_id = auth.uid() and public.can_see_time_poll(poll_id) and exists (select 1 from public.campus_time_polls p where p.id = poll_id and p.closed_at is null));
drop policy if exists "time votes change" on public.campus_time_poll_votes;
create policy "time votes change" on public.campus_time_poll_votes for update to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid() and public.can_see_time_poll(poll_id) and exists (select 1 from public.campus_time_polls p where p.id = poll_id and p.closed_at is null));

drop trigger if exists campus_time_polls_rate on public.campus_time_polls;
create trigger campus_time_polls_rate before insert on public.campus_time_polls for each row execute function public.enforce_insert_rate(10, 3600);

-- Lock one time in: make the hangout, mark everyone who ticked it as going, put it in the chat and close the vote. All or nothing.
create or replace function public.close_time_poll(poll uuid, choice integer)
returns uuid language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  p public.campus_time_polls;
  hid uuid := gen_random_uuid();
  starts timestamptz;
  my_name text;
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  select * into p from public.campus_time_polls where id = poll for update;
  if p.id is null or p.created_by <> me or not public.is_campus_group_member(p.group_id) then
    raise exception 'Only the person who asked can lock it in.' using errcode = 'P0001';
  end if;
  if p.closed_at is not null then raise exception 'That vote is already closed.' using errcode = 'P0001'; end if;
  starts := p.options[choice + 1];
  if starts is null then raise exception 'Pick one of the times.' using errcode = 'P0001'; end if;
  if starts <= now() then raise exception 'That time has passed.' using errcode = 'P0001'; end if;

  insert into public.campus_hangouts (id, campus_key, group_id, visibility, created_by, title, place_name, starts_at, duration_minutes)
  values (hid, public.my_campus_key(), p.group_id, 'group', me, p.title, p.place_name, starts, p.duration_minutes);

  insert into public.campus_hangout_rsvps (hangout_id, user_id, answer)
  select hid, v.user_id, 'yes'
  from public.campus_time_poll_votes v
  join public.campus_group_memberships m on m.group_id = p.group_id and m.user_id = v.user_id
  where v.poll_id = p.id and choice::smallint = any (v.picks)
  on conflict do nothing;

  select coalesce(nullif(left(display_name, 100), ''), 'Student') into my_name from public.student_profiles where user_id = me;
  insert into public.group_messages (id, group_id, sender_id, sender_name, body, hangout_id)
  values (gen_random_uuid(), p.group_id, me, coalesce(my_name, 'Student'), p.title, hid);

  update public.campus_time_polls set closed_at = now(), hangout_id = hid where id = p.id;
  return hid;
end;
$$;
revoke all on function public.close_time_poll(uuid, integer) from public, anon;
grant execute on function public.close_time_poll(uuid, integer) to authenticated;

do $$ begin alter publication supabase_realtime add table public.campus_time_polls; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.campus_time_poll_votes; exception when duplicate_object then null; end $$;
