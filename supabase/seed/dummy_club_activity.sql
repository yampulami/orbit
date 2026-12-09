-- Club posts, questions, polls, comments and replies from the dummy accounts, in the clubs they were let into.
-- Nothing is an announcement (those notify every member) and nothing touches real people's content.
-- Run once, after the join requests are accepted. dummy_cleanup.sql removes all of it.

create or replace function pg_temp.d(n int) returns uuid language sql immutable as $$ select ('d0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create or replace function pg_temp.p(n int) returns uuid language sql immutable as $$ select ('f0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;

create temp table club_post (i int, club text, u int, kind text, title text, body text, mins int) on commit drop;
insert into club_post values
 (1,'Student Engagement',1,'post','','What kind of event would get you to come out on a weeknight?',2900),
 (2,'Student Engagement',15,'post','','First week in the club. Where do volunteers usually sign up?',1500),
 (3,'Student Engagement',5,'poll','Best time for a campus social?','Pick the one you could actually make.',620),
 (4,'Student Engagement',9,'post','','If anyone wants a second pair of eyes on a club budget or flyer, send it my way.',210),
 (5,'Robotics Club',2,'post','','My line follower keeps drifting left. Anyone fixed that before?',2500),
 (6,'Robotics Club',4,'post','','Is it fine to join if I have never soldered anything?',1100),
 (7,'Robotics Club',11,'poll','What should we build next?','Voting for the next small project.',480),
 (8,'Chess Club',7,'post','','Looking for someone to practise endgames with this week.',2000),
 (9,'Chess Club',13,'post','','Which opening would you teach a complete beginner first?',800),
 (10,'Chess Club',5,'post','','Played my first full game without hanging the queen. Progress.',150),
 (11,'Art History',8,'post','','Which museum should we visit first if we plan a trip?',2300),
 (12,'Art History',14,'post','','Sharing a tip: the library has a good shelf of exhibition catalogues.',950),
 (13,'Art History',4,'post','','Total beginner here. What is one painting everyone should look at closely?',300);

insert into public.campus_club_posts (id, org_id, author_id, kind, title, body, created_at)
select pg_temp.p(c.i), o.id, pg_temp.d(c.u), c.kind, c.title, c.body, now() - (c.mins || ' minutes')::interval
from club_post c
join public.campus_orgs o on o.name = c.club and o.campus_key = 'caldwell-university' and o.status = 'active'
where exists (select 1 from public.campus_club_members m where m.org_id = o.id and m.user_id = pg_temp.d(c.u) and m.status = 'member');

insert into public.campus_club_poll_options (post_id, label, position)
select pg_temp.p(v.post), v.label, v.pos
from (values
 (3,'Tuesday evening',0),(3,'Thursday evening',1),(3,'Friday afternoon',2),
 (7,'A line follower race',0),(7,'A small robot arm',1),(7,'A plant watering bot',2)
) as v(post,label,pos);

insert into public.campus_club_poll_votes (post_id, user_id, option_id)
select o.post_id, pg_temp.d(v.u), o.id
from (values
 (3,1,1),(3,5,2),(3,6,1),(3,9,2),(3,12,0),(3,15,1),(3,3,2),(3,10,1),
 (7,2,0),(7,4,2),(7,11,0),(7,13,1)
) as v(post,u,pos)
join public.campus_club_poll_options o on o.post_id = pg_temp.p(v.post) and o.position = v.pos;

insert into public.campus_club_post_comments (post_id, author_id, body, created_at)
select p.id, pg_temp.d(v.u), v.body, p.created_at + (v.after || ' minutes')::interval
from (values
 (1,12,'Something short with food. I leave for the train by 8.',14),
 (1,6,'Craft night. Low pressure and easy to drop in.',33),
 (1,1,'Both noted. A one hour craft night with snacks could work.',51),
 (2,3,'Ask at the Student Engagement desk, or come with me on Thursday.',22),
 (2,15,'Thursday works, thank you!',40),
 (3,10,'Thursday is the only evening I am free.',18),
 (4,15,'I might take you up on that for a flyer.',25),
 (4,9,'Send it over any time.',37),
 (5,11,'Check that both wheels get the same power. One motor is often weaker.',19),
 (5,2,'That was it. Slowed the right motor a little.',68),
 (6,2,'Completely fine. We can show you in ten minutes.',12),
 (6,4,'Great, I will come to the next build night.',30),
 (7,13,'The arm sounds hard but fun.',16),
 (8,13,'I am in. Library, Wednesday after class?',21),
 (8,7,'Wednesday is good.',34),
 (9,2,'The Italian Game. The ideas are easy to see.',15),
 (9,5,'That is what I started with too.',29),
 (9,13,'Will try it tonight.',47),
 (10,7,'A big day. Well done.',11),
 (11,14,'A design museum would be a good first one.',24),
 (11,15,'Any of them, as long as there is a group train ticket.',46),
 (12,8,'Which shelf? I have been looking for those.',17),
 (12,14,'Second floor, by the windows.',31),
 (13,8,'Pick any portrait and spend five full minutes on the hands.',13),
 (13,4,'Never thought of that. Trying it.',42)
) as v(post,u,body,after)
join public.campus_club_posts p on p.id = pg_temp.p(v.post);
