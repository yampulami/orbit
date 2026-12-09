-- Moves the 15 dummy accounts onto the real campus and gives them profiles, schedules, feed activity and club join requests.
-- Real students can see their posts. No events are created (that would notify the whole campus), and nothing is done to real people's content.
-- Run once, after dummy_seed.sql. dummy_cleanup.sql removes all of it.

create or replace function pg_temp.d(n int) returns uuid language sql immutable as $$ select ('d0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;

delete from public.campus_hosts where user_id = pg_temp.d(1); -- no pretend coordinator on the real campus
update public.campus_memberships set campus_key = 'caldwell-university',
  campus_name = (select campus_name from public.campus_memberships where campus_key = 'caldwell-university' limit 1)
where user_id::text like 'd0000000-0000-4000-8000-%';

update public.student_profiles p set campus_key = 'caldwell-university', bio = v.bio, major = v.major, tenure = v.tenure, living = v.living,
  academic_year = v.yr, interests = v.interests, hobbies = v.interests, nudges = '{"email": false}'::jsonb
from (values
 (1,'Transfer student. Usually found near the coffee line.','Business','third-year','commute','Junior',array['Coffee','Music','Volunteering']),
 (2,'I build small robots and break them again.','Computer Science','fourth-plus','residence','Senior',array['Robotics','Coding','Chess']),
 (3,'Hiking, maps and terrible puns.','Biology','third-year','residence','Junior',array['Hiking','Photography','Fitness']),
 (4,'Night owl. Looking for study partners for calculus.','Computer Science','second-year','residence','Sophomore',array['Coding','Reading','Art']),
 (5,'Commute from Montclair. Always have two spare seats.','Business','second-year','commute','Sophomore',array['Soccer','Music','Chess']),
 (6,'Pre-nursing. Runs on iced tea.','Nursing','first-year','residence','Freshman',array['Art','Fitness','Cooking']),
 (7,'Psych major who asks too many questions.','Psychology','third-year','off-campus','Junior',array['Gaming','Film','Chess']),
 (8,'Sketchbook in every bag.','Art','first-year','residence','Freshman',array['Art','Museums','Music']),
 (9,'Graduated. Junior developer now, happy to talk job searches.','Computer Science','graduate','off-campus','Alumni',array['Coding','Mentoring','Running']),
 (10,'Finished my business degree, waiting on confirmation.','Business','graduate','commute','Senior',array['Startups','Basketball','Film']),
 (11,'Planning the next trail. Ask me about boots.','Biology','fourth-plus','residence','Senior',array['Hiking','Robotics','Baking']),
 (12,'Bike commuter, rain or shine.','Psychology','second-year','commute','Sophomore',array['Cycling','Photography','Gaming']),
 (13,'Quiet study fan and puzzle collector.','Computer Science','first-year','residence','Freshman',array['Puzzles','Chess','Anime']),
 (14,'One year to go. Interested in design.','Art','fourth-plus','off-campus','Senior',array['Design','Art','Soccer']),
 (15,'Joining everything this year.','Nursing','first-year','residence','Freshman',array['Volunteering','Dance','Art'])
) as v(n,bio,major,tenure,living,yr,interests)
where p.user_id = pg_temp.d(v.n);

-- graduation dates for everyone: past and waiting ones keep their status
update public.graduations set campus_key = 'caldwell-university', reviewed_by = case when status = 'verified' then (select user_id from public.campus_hosts where campus_key = 'caldwell-university' and role = 'coordinator' limit 1) end
where user_id::text like 'd0000000-0000-4000-8000-%';
insert into public.graduations (user_id, campus_key, grad_month, grad_year, status, major)
select p.user_id, 'caldwell-university', 5,
  extract(year from now())::int + case p.academic_year when 'Freshman' then 4 when 'Sophomore' then 3 when 'Junior' then 2 else 1 end, 'expected', p.major
from public.student_profiles p
where p.user_id::text like 'd0000000-0000-4000-8000-%' and not exists (select 1 from public.graduations g where g.user_id = p.user_id);
update public.alumni_profiles set campus_key = 'caldwell-university' where user_id::text like 'd0000000-0000-4000-8000-%';

-- weekly class times, shared with friends
insert into public.busy_blocks (user_id, weekday, start_min, end_min)
select pg_temp.d(n), day, start, start + 75
from generate_series(1, 15) n
cross join lateral (values
  (1 + (n % 2), 540 + (n % 4) * 90), (3 + (n % 2), 540 + (n % 4) * 90),
  (2, 780 + (n % 3) * 90), (4, 780 + (n % 3) * 90), (5, 600 + (n % 5) * 60)) as c(day, start)
where n not in (9, 10);
insert into public.availability_sharing (user_id, enabled)
select pg_temp.d(n), true from generate_series(1, 15) n where n not in (9, 10)
on conflict (user_id) do update set enabled = true;

insert into public.friendships (user_low, user_high)
select pg_temp.d(a), pg_temp.d(b) from (values (1,5),(1,12),(2,4),(2,7),(3,11),(3,6),(4,8),(5,7),(6,15),(8,14),(11,13),(13,15),(7,12),(2,9),(5,10)) as v(a,b)
on conflict do nothing;

-- feed: the earlier posts move over, plus questions
update public.campus_posts set campus_key = 'caldwell-university' where author_id::text like 'd0000000-0000-4000-8000-%';
update public.campus_listings set campus_key = 'caldwell-university' where seller_id::text like 'd0000000-0000-4000-8000-%';
insert into public.campus_posts (id, campus_key, author_id, author_name, kind, community, payload, created_at)
select ('b0000000-0000-4000-8000-' || lpad(v.i::text, 12, '0'))::uuid, 'caldwell-university', pg_temp.d(v.u), split_part(p.display_name, ' ', 1), 'post', v.community,
  jsonb_build_object('body', v.body), now() - (v.mins || ' minutes')::interval
from (values
  (1,4,'Everyone','Does anyone have notes from the last calculus lecture? I missed the second half.',35),
  (2,6,'Everyone','Which dining option is open late on Sundays?',90),
  (3,13,'Residents','Is there a quiet place to study after 10 pm?',240),
  (4,12,'Commuters','Where do you lock your bike near the science building?',360),
  (5,15,'Everyone','Which club should a freshman try first?',520),
  (6,9,'Everyone','Graduate here: if you are writing your first resume, ask me anything.',700),
  (7,8,'Everyone','Put some new sketches up in the art hallway. Come say what you think.',900)
) as v(i,u,community,body,mins)
join public.student_profiles p on p.user_id = pg_temp.d(v.u);

insert into public.post_comments (id, post_id, user_id, author_name, body, parent_id, created_at)
select ('a0000000-0000-4000-8000-' || lpad(v.i::text, 12, '0'))::uuid, ('b0000000-0000-4000-8000-' || lpad(v.post::text, 12, '0'))::uuid, pg_temp.d(v.u),
  split_part(p.display_name, ' ', 1), v.body, case when v.parent is null then null else ('a0000000-0000-4000-8000-' || lpad(v.parent::text, 12, '0'))::uuid end,
  now() - ((30 - v.i) || ' minutes')::interval
from (values
  (1,1,2,'I have them. I can bring a copy to the library tomorrow.',null::int),
  (2,1,4,'You are a lifesaver. Around 2?',1),
  (3,1,2,'2 works.',1),
  (4,2,5,'The cafe by the student center, until 9 I think.',null),
  (5,2,6,'Thank you!',4),
  (6,3,4,'The library third floor is usually empty.',null),
  (7,3,13,'Is it open past midnight?',6),
  (8,4,5,'There is a rack behind the east entrance.',null),
  (9,5,3,'Outdoor trips are an easy way to meet people.',null),
  (10,5,2,'Come to a robotics night. No experience needed.',null),
  (11,5,15,'Both sound fun. What day is robotics?',10),
  (12,6,14,'How long should a first resume be?',null),
  (13,6,9,'One page. Put projects near the top.',12),
  (14,7,14,'The charcoal one is great.',null),
  (15,7,8,'Thanks, that one took forever.',14)
) as v(i,post,u,body,parent)
join public.student_profiles p on p.user_id = pg_temp.d(v.u)
order by v.i;

insert into public.post_likes (post_id, user_id)
select p.id, pg_temp.d(n) from public.campus_posts p cross join generate_series(1, 15) n
where p.author_id::text like 'd0000000-0000-4000-8000-%' and p.author_id <> pg_temp.d(n) and (n + length(p.payload ->> 'body')) % 4 = 0
on conflict do nothing;

-- ask to join the owner's clubs (not Martial Arts, which belongs to someone else)
do $j$
declare r record;
begin
  for r in
    select v.u, o.id as org from (values
      (1,'Student Engagement'),(5,'Student Engagement'),(9,'Student Engagement'),(15,'Student Engagement'),(6,'Student Engagement'),(12,'Student Engagement'),
      (2,'Robotics Club'),(4,'Robotics Club'),(11,'Robotics Club'),(13,'Robotics Club'),
      (2,'Chess Club'),(5,'Chess Club'),(7,'Chess Club'),(13,'Chess Club'),
      (8,'Art History'),(14,'Art History'),(15,'Art History'),(4,'Art History'),
      (3,'Student Engagement'),(10,'Student Engagement')) as v(u,club)
    join public.campus_orgs o on o.name = v.club and o.campus_key = 'caldwell-university' and o.status = 'active'
  loop
    perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.d(r.u), 'role', 'authenticated')::text, true);
    perform public.request_join_club(r.org, 'Hi, I would like to join. (test account)');
  end loop;
  perform set_config('request.jwt.claims', '', true);
end $j$;
