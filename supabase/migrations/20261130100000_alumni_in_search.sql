-- Alumni live inside Orbit now, with no page of their own: a verified graduate is an ordinary student account with a tag, found through search and
-- contacted with an ordinary message request. They owe nothing: work details are optional, and one switch keeps them out of alumni results.
-- Nothing is deleted: the old listings and requests stay in their tables.

-- 1. Work details are optional, so a listing no longer has to say anything or need a personal email. The year is still always the verified one.
drop policy if exists "alumni write" on public.alumni_profiles;
create policy "alumni write" on public.alumni_profiles for insert to authenticated
with check (user_id = auth.uid() and campus_key = public.my_campus_key() and public.is_verified_alum(auth.uid()));
drop policy if exists "alumni edit" on public.alumni_profiles;
create policy "alumni edit" on public.alumni_profiles for update to authenticated
using (user_id = auth.uid()) with check (user_id = auth.uid() and campus_key = public.my_campus_key() and public.is_verified_alum(auth.uid()));

create or replace function public.alumni_profile_year()
returns trigger language plpgsql security definer set search_path = public
as $$
declare y smallint;
begin
  select g.grad_year into y from public.graduations g where g.user_id = new.user_id and g.status = 'verified';
  if y is not null then new.grad_year := y; end if;
  return new;
end $$;

-- 2. What an alumni search can show: verified graduates on your campus who have not opted out. A graduate with no work details still appears.
--    The major and the name given for verification are never returned: they are for coordinators only.
create or replace function public.alumni_search()
returns table (user_id uuid, name text, grad_year smallint, field text, company text, job_title text, industry text, about text)
language sql stable security definer set search_path = public
as $$
  select g.user_id, coalesce(p.display_name, 'A graduate'), g.grad_year,
         coalesce(a.field, ''), coalesce(a.company, ''), coalesce(a.job_title, ''), coalesce(a.industry, ''), coalesce(a.about, '')
  from public.graduations g
  left join public.student_profiles p on p.user_id = g.user_id
  left join public.alumni_profiles a on a.user_id = g.user_id
  where g.status = 'verified' and g.campus_key = public.my_campus_key() and coalesce(a.listed, true)
    and g.user_id <> auth.uid() and not public.is_blocked(auth.uid(), g.user_id)
  order by g.grad_year desc, 2
  limit 500
$$;
revoke all on function public.alumni_search() from public, anon;
grant execute on function public.alumni_search() to authenticated;

-- 3. A daily limit, kept by the database: at most 5 new conversations a day with graduates who are not your friends.
create or replace function public.limit_alumni_messages()
returns trigger language plpgsql security definer set search_path = public
as $$
declare me uuid := auth.uid(); other uuid; n int;
begin
  if me is null or me not in (new.user_low, new.user_high) then return new; end if;
  other := case when new.user_low = me then new.user_high else new.user_low end;
  if not public.is_verified_alum(other) or public.are_friends(me, other) then return new; end if;
  select count(*) into n from public.direct_conversations c
   where c.initiator_id = me and c.created_at > now() - interval '1 day'
     and public.is_verified_alum(case when c.user_low = me then c.user_high else c.user_low end)
     and not public.are_friends(c.user_low, c.user_high);
  if n >= 5 then raise exception 'You have messaged 5 new graduates today. Try again tomorrow.' using errcode = '54000'; end if;
  return new;
end $$;
drop trigger if exists dm_alumni_limit on public.direct_conversations;
create trigger dm_alumni_limit before insert on public.direct_conversations for each row execute function public.limit_alumni_messages();
