-- Profile pictures for the dummy accounts, and more activity from them: feed posts, replies, likes, listings,
-- club posts and chat, pods with meetups, and open plans. Real students can see it.
-- No events or announcements (those notify people), and nothing is done to real people's content.
-- Run once, after dummy_club_activity.sql. dummy_cleanup.sql removes all of it.

create or replace function pg_temp.d(n int) returns uuid language sql immutable as $$ select ('d0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create or replace function pg_temp.k(prefix text, n int) returns uuid language sql immutable as $$ select (prefix || '0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create or replace function pg_temp.ago(mins int) returns timestamptz language sql stable as $$ select now() - make_interval(mins => mins) $$;
create or replace function pg_temp.soon(days int, mins int) returns timestamptz language sql stable as $$
  select (date_trunc('day', now() at time zone 'America/New_York') + make_interval(days => days, mins => mins)) at time zone 'America/New_York' $$;

-- pictures: the app's own drawn critters
update public.student_profiles p set avatar = 'critter:' || v.seed
from (values (1,'Pip'),(2,'Mochi'),(3,'Bean'),(4,'Juniper'),(5,'Waffle'),(6,'Comet'),(7,'Pebble'),(8,'Sprout'),(9,'Noodle'),(10,'Maple'),(11,'Biscuit'),(12,'Orbit'),(13,'Tofu'),(14,'Clover'),(15,'Pretzel')) as v(n,seed)
where p.user_id = pg_temp.d(v.n);

-- feed
insert into public.campus_posts (id, campus_key, author_id, author_name, kind, community, payload, created_at)
select pg_temp.k('b', 100 + v.i), 'caldwell-university', pg_temp.d(v.u), split_part(p.display_name, ' ', 1), 'post', v.community, jsonb_build_object('body', v.body), pg_temp.ago(v.mins)
from (values
 (1,2,'Everyone','Finally got my robot to follow a line all the way round the table. Small victory.',55),
 (2,3,'Everyone','The trail behind campus looks great this week. Anyone up for a short walk Saturday?',140),
 (3,12,'Commuters','North lot filled up before 9 today. Leave a bit early tomorrow.',260),
 (4,6,'Residents','Is anyone else''s radiator making that knocking sound at night?',400),
 (5,10,'Everyone','Does anyone know how long graduation confirmation usually takes?',530),
 (6,8,'Everyone','Looking for two people to model for a quick figure sketch. Ten minutes, promise.',680),
 (7,7,'Everyone','Study group for statistics, Tuesday after 4. Bring your questions.',860),
 (8,15,'Roommates','Quiet, tidy, early riser looking for a room near campus for spring.',1100),
 (9,5,'Commuters','Anyone driving in from Montclair on Fridays? Happy to split gas.',1350),
 (10,14,'Everyone','Made a free poster template for club events. Ask me if you want it.',1600),
 (11,1,'Everyone','Best place to print in colour on campus?',1900),
 (12,13,'Residents','Puzzle table is set up in the second floor lounge. Join whenever.',2200),
 (13,9,'Everyone','Interview tip: write down two questions to ask them before you walk in.',2500),
 (14,4,'Everyone','Office hours were actually really useful today. Go before the exam week rush.',2900),
 (15,11,'Everyone','Found a set of keys with a green tag near the library steps. Left them at the front desk.',3300),
 (16,6,'Everyone','What is everyone listening to while studying?',3800),
 (17,12,'Commuters','Where do commuters usually eat lunch between classes?',4300),
 (18,3,'Residents','Borrowing a vacuum this weekend. I will trade snacks.',5000)
) as v(i,u,community,body,mins)
join public.student_profiles p on p.user_id = pg_temp.d(v.u);

insert into public.post_comments (id, post_id, user_id, author_name, body, parent_id, created_at)
select pg_temp.k('a', 100 + v.i), pg_temp.k('b', 100 + v.post), pg_temp.d(v.u), split_part(p.display_name, ' ', 1), v.body,
  case when v.parent is null then null else pg_temp.k('a', 100 + v.parent) end, b.created_at + make_interval(mins => v.after)
from (values
 (1,1,4,'Video or it did not happen.',null::int,6),
 (2,1,2,'Bringing it to the next build night.',1,14),
 (3,2,11,'I am in. Morning works best.',null,20),
 (4,2,3,'Ten at the main gate then.',3,31),
 (5,2,12,'Can I bring my bike?',null,44),
 (6,3,5,'Thanks for the warning.',null,12),
 (7,4,13,'Mine does it too. I put in a maintenance request.',null,35),
 (8,4,6,'Doing the same now.',7,52),
 (9,5,9,'Mine took a couple of days. Check your notifications.',null,25),
 (10,5,10,'Good to know, thank you.',9,47),
 (11,6,14,'I can do Thursday.',null,60),
 (12,7,15,'Count me in.',null,18),
 (13,7,4,'Same here, chapter six is rough.',null,33),
 (14,9,12,'I pass through on Fridays around 8.',null,41),
 (15,9,5,'Perfect, I will send a friend request.',14,55),
 (16,10,8,'Yes please.',null,22),
 (17,10,1,'This would save Student Engagement a lot of time.',null,70),
 (18,11,7,'The library desk. It is quick in the mornings.',null,16),
 (19,12,15,'On my way after dinner.',null,28),
 (20,13,10,'Using this next week.',null,90),
 (21,13,9,'Good luck. Tell us how it goes.',20,115),
 (22,16,13,'Rain sounds. Nothing with words.',null,19),
 (23,16,8,'Old film soundtracks.',null,37),
 (24,16,6,'Trying the rain tonight.',22,64),
 (25,17,5,'Tables by the student center, usually.',null,24),
 (26,18,11,'I have one. Snacks accepted.',null,40),
 (27,14,7,'Agreed. Went in confused, left less confused.',null,50)
) as v(i,post,u,body,parent,after)
join public.student_profiles p on p.user_id = pg_temp.d(v.u)
join public.campus_posts b on b.id = pg_temp.k('b', 100 + v.post)
order by v.i;

insert into public.post_likes (post_id, user_id)
select p.id, pg_temp.d(n) from public.campus_posts p cross join generate_series(1, 15) n
where p.id::text like 'b0000000-0000-4000-8000-0000000001%' and p.author_id <> pg_temp.d(n) and (n * 3 + length(p.payload ->> 'body')) % 5 < 2
on conflict do nothing;

-- marketplace
insert into public.campus_listings (id, campus_key, seller_id, seller_name, kind, title, description, price_cents, category, condition, created_at)
select pg_temp.k('7', v.i), 'caldwell-university', pg_temp.d(v.u), split_part(p.display_name, ' ', 1), v.kind, v.title, v.about, v.price, v.cat, v.cond, pg_temp.ago(v.mins)
from (values
 (1,2,'sell','Arduino starter kit','Board, sensors and wires. Everything works.',2800,'Electronics','Good',300),
 (2,3,'sell','Hiking backpack','30 litres, used on a handful of trips.',3500,'Other','Good',700),
 (3,4,'free','Spare notebooks','Three unused lined notebooks.',null,'Other','New',900),
 (4,9,'sell','Desk chair','Adjustable, one small scuff on the arm.',4000,'Furniture','Good',1300),
 (5,13,'sell','Wooden chess set','All pieces present.',1500,'Other','Like new',1800),
 (6,14,'sell','Drawing tablet','Includes pen and spare nibs.',5500,'Electronics','Good',2400),
 (7,1,'wanted','Electric kettle','Looking for one in working order.',null,'Dorm and kitchen',null,2900),
 (8,10,'sell','Intro marketing textbook','Clean copy.',2000,'Textbooks','Like new',3400),
 (9,11,'free','Moving boxes','Flattened, about eight of them.',null,'Other','Fair',4100),
 (10,7,'sell','Statistics tutoring hour','Friendly walkthrough of your problem set.',1200,'Services',null,4700)
) as v(i,u,kind,title,about,price,cat,cond,mins)
join public.student_profiles p on p.user_id = pg_temp.d(v.u);

insert into public.campus_listing_saves (user_id, listing_id)
select pg_temp.d(v.u), pg_temp.k('7', v.l) from (values (5,1),(11,1),(12,2),(8,6),(6,4),(15,4),(2,5),(7,5),(4,6),(13,8)) as v(u,l);

insert into public.friendships (user_low, user_high)
select pg_temp.d(a), pg_temp.d(b) from (values (1,6),(1,15),(2,11),(2,13),(3,15),(4,13),(5,13),(6,9),(8,13),(9,10),(11,14),(14,15)) as v(a,b)
on conflict do nothing;

-- more club posts and replies
insert into public.campus_club_posts (id, org_id, author_id, kind, title, body, created_at)
select pg_temp.k('f', 100 + v.i), o.id, pg_temp.d(v.u), 'post', '', v.body, pg_temp.ago(v.mins)
from (values
 (1,'Student Engagement',6,'Thank you to whoever set up the snack table last time. It helped a lot.',75),
 (2,'Student Engagement',12,'Could we have one event that starts after the last commuter-friendly class?',1900),
 (3,'Robotics Club',13,'I sketched a chassis idea on paper. Bringing it to the next meet.',95),
 (4,'Chess Club',2,'Anyone want to try a quick puzzle? I will bring a few on printouts.',380),
 (5,'Art History',15,'Saw a documentary on fresco restoration last night. Recommend it.',130)
) as v(i,club,u,body,mins)
join public.campus_orgs o on o.name = v.club and o.campus_key = 'caldwell-university' and o.status = 'active'
where exists (select 1 from public.campus_club_members m where m.org_id = o.id and m.user_id = pg_temp.d(v.u) and m.status = 'member');

insert into public.campus_club_post_comments (post_id, author_id, body, created_at)
select p.id, pg_temp.d(v.u), v.body, p.created_at + make_interval(mins => v.after)
from (values
 (1,15,'Happy to help with it next time.',12),
 (1,1,'Noted, thank you both.',27),
 (2,5,'Yes please. Five o''clock would work.',33),
 (3,2,'Show me, I can help cut the parts.',18),
 (3,11,'Excited to see it.',29),
 (4,7,'Bring the hard ones.',40),
 (5,8,'Adding it to my list.',22)
) as v(post,u,body,after)
join public.campus_club_posts p on p.id = pg_temp.k('f', 100 + v.post);

-- club chat, in each club's main channel
insert into public.campus_club_messages (channel_id, org_id, author_id, body, created_at)
select c.id, o.id, pg_temp.d(v.u), v.body, pg_temp.ago(v.mins)
from (values
 ('Student Engagement',1,'Morning all. Who is around this week?',600),
 ('Student Engagement',5,'Around Tuesday and Thursday.',588),
 ('Student Engagement',15,'I can help set up if someone shows me where things are.',560),
 ('Student Engagement',1,'I will show you. Meet by the front desk.',545),
 ('Student Engagement',12,'Is there a sign-up sheet?',200),
 ('Student Engagement',6,'I can make one tonight.',185),
 ('Robotics Club',4,'What should I bring to my first build night?',500),
 ('Robotics Club',2,'Just yourself. A laptop if you have one.',488),
 ('Robotics Club',13,'I have spare jumper wires.',470),
 ('Robotics Club',11,'Great, we were running low.',455),
 ('Chess Club',7,'Anyone free for a game around three?',320),
 ('Chess Club',5,'I can. Student center?',309),
 ('Chess Club',7,'See you there.',301),
 ('Chess Club',13,'I will watch and take notes.',290),
 ('Art History',8,'Which period is everyone most into?',420),
 ('Art History',14,'Bauhaus, no contest.',404),
 ('Art History',4,'Still finding out. Open to suggestions.',390),
 ('Art History',15,'Impressionism for me.',377)
) as v(club,u,body,mins)
join public.campus_orgs o on o.name = v.club and o.campus_key = 'caldwell-university' and o.status = 'active'
join lateral (select id from public.campus_club_channels where org_id = o.id and not team_only and pod_id is null and not announce_only order by is_default desc, position limit 1) c on true
where exists (select 1 from public.campus_club_members m where m.org_id = o.id and m.user_id = pg_temp.d(v.u) and m.status = 'member');

-- pods inside clubs, each with a meetup
create temp table pod (i int, club text, name text, about text, lead int, place text, title text, days int, mins int) on commit drop;
insert into pod values
 (1,'Robotics Club','Beginner Builders','First robots, no experience needed.',2,'Library study room','Wiring basics',3,1020),
 (2,'Chess Club','Opening Lab','Trying out openings together.',7,'Student center tables','Italian Game practice',4,960),
 (3,'Art History','Museum Planners','Putting a visit together.',8,'Art building lobby','Pick a museum',5,990),
 (4,'Student Engagement','Welcome Crew','Helping new people feel at home.',1,'Front desk','Plan the next welcome table',2,1050);

insert into public.campus_club_pods (id, org_id, name, description, created_by)
select pg_temp.k('8', p.i), o.id, p.name, p.about, pg_temp.d(p.lead)
from pod p join public.campus_orgs o on o.name = p.club and o.campus_key = 'caldwell-university' and o.status = 'active';

insert into public.campus_club_pod_members (pod_id, user_id)
select pg_temp.k('8', v.pod), pg_temp.d(v.u)
from (values (1,2),(1,4),(1,13),(2,7),(2,5),(2,13),(3,8),(3,14),(3,15),(4,1),(4,6),(4,15),(4,12)) as v(pod,u)
on conflict do nothing;

insert into public.campus_club_pod_meetups (id, pod_id, org_id, title, details, place, starts_at, created_by)
select pg_temp.k('9', p.i), pg_temp.k('8', p.i), o.org_id, p.title, 'Drop in, no preparation needed.', p.place, pg_temp.soon(p.days, p.mins), pg_temp.d(p.lead)
from pod p join public.campus_club_pods o on o.id = pg_temp.k('8', p.i);

insert into public.campus_club_pod_meetup_rsvps (meetup_id, user_id)
select pg_temp.k('9', v.pod), pg_temp.d(v.u)
from (values (1,4),(1,13),(2,5),(2,13),(3,14),(3,15),(4,6),(4,12)) as v(pod,u)
on conflict do nothing;

-- open plans anyone on campus can join
insert into public.campus_hangouts (id, campus_key, visibility, created_by, title, place_name, starts_at, duration_minutes)
select pg_temp.k('6', v.i), 'caldwell-university', 'campus', pg_temp.d(v.u), v.title, v.place, pg_temp.soon(v.days, v.mins), v.len
from (values
 (1,3,'Short trail walk','Main gate',2,600,90),
 (2,5,'Lunch between classes','Student center',1,750,60),
 (3,13,'Puzzle evening','Second floor lounge',1,1140,90),
 (4,7,'Statistics study group','Library',5,975,120),
 (5,8,'Sketch outside','Front lawn',3,900,75),
 (6,6,'Coffee and flashcards','Cafe',4,630,60)
) as v(i,u,title,place,days,mins,len);

insert into public.campus_hangout_rsvps (hangout_id, user_id, answer)
select pg_temp.k('6', v.h), pg_temp.d(v.u), 'yes'
from (values (1,11),(1,12),(1,6),(2,12),(2,1),(3,15),(3,4),(4,15),(4,4),(5,14),(5,15),(6,15),(6,9)) as v(h,u)
on conflict do nothing;
