-- New channels in the clubs, with conversations between the dummy members. Channel chat has no reply button,
-- so a reply is the next message, starting with @name where it answers someone further up. No one is notified.
-- Run once, after dummy_more.sql. dummy_cleanup.sql removes all of it.

create or replace function pg_temp.d(n int) returns uuid language sql immutable as $$ select ('d0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create or replace function pg_temp.ch(n int) returns uuid language sql immutable as $$ select ('50000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;

create temp table room (i int, club text, name text, about text, lead int) on commit drop;
insert into room values
 (1,'Student Engagement','event-ideas','Things we could run',1),
 (2,'Student Engagement','volunteers','Who can help, and when',15),
 (3,'Robotics Club','build-help','Stuck on a build? Ask here',2),
 (4,'Robotics Club','parts-swap','Spare parts and borrowing',13),
 (5,'Chess Club','puzzles','Share a position',7),
 (6,'Chess Club','find-a-game','Looking for an opponent',5),
 (7,'Art History','museum-trips','Planning a visit',8),
 (8,'Art History','recommendations','Books, films and shows',14);

insert into public.campus_club_channels (id, org_id, name, description, position, created_by)
select pg_temp.ch(r.i), o.id, r.name, r.about,
  coalesce((select max(position) from public.campus_club_channels c where c.org_id = o.id), 0) + row_number() over (partition by o.id order by r.i), pg_temp.d(r.lead)
from room r join public.campus_orgs o on o.name = r.club and o.campus_key = 'caldwell-university' and o.status = 'active'
where not exists (select 1 from public.campus_club_channels c where c.org_id = o.id and c.name = r.name);

insert into public.campus_club_messages (channel_id, org_id, author_id, body, created_at)
select c.id, c.org_id, pg_temp.d(v.u), v.body, now() - make_interval(mins => v.mins)
from (values
 (1,1,'Drop event ideas here. Small ones count.',1500),
 (1,6,'A craft table in the student center?',1480),
 (1,12,'@Aisha yes, if it runs past 5 so commuters can come.',1465),
 (1,6,'5 to 6:30 works for me.',1458),
 (1,10,'Board games night too.',700),
 (1,5,'@Owen I can bring two games.',684),
 (1,1,'Great. I will write both up and we can pick on Thursday.',670),
 (1,9,'@Jo happy to look over the write-up.',300),
 (1,1,'@Ria thank you, sending it tonight.',288),

 (2,15,'Who is free to help set up this week?',900),
 (2,3,'I can do Tuesday morning.',882),
 (2,15,'@Priya perfect, that is the gap we had.',871),
 (2,5,'Thursday after 3 for me.',640),
 (2,12,'I can carry things on Thursday too.',622),
 (2,15,'Thank you both. See you by the front desk.',610),

 (3,4,'My motor spins but the wheel does not move. Any ideas?',820),
 (3,2,'Check the set screw on the hub. It works loose.',806),
 (3,4,'@Sam that was it. Thank you!',790),
 (3,13,'Does anyone have a wiring diagram for the line sensor?',410),
 (3,11,'I drew one last week. I will bring it.',396),
 (3,13,'@Elena amazing.',390),
 (3,2,'Take a photo and put it here so we all have it.',381),

 (4,13,'I have spare jumper wires and two small breadboards.',760),
 (4,4,'Could I borrow a breadboard?',741),
 (4,13,'@Maya sure, bring it back whenever.',733),
 (4,11,'Looking for a 9 volt battery clip.',260),
 (4,2,'@Elena there is one in the blue box.',247),
 (4,11,'Found it, thanks.',230),

 (5,7,'Puzzle of the day: white to move, find the fork.',650),
 (5,5,'Is it the knight?',634),
 (5,7,'@Diego close. Which square?',627),
 (5,13,'The one that hits the king and the rook.',615),
 (5,7,'@Yuki that is the one.',608),
 (5,2,'Post another, harder this time.',240),
 (5,7,'Tomorrow morning. Get some sleep first.',228),

 (6,5,'Anyone up for a game after lunch?',540),
 (6,13,'I am free at 1:30.',526),
 (6,5,'@Yuki student center, back tables?',519),
 (6,13,'See you there.',512),
 (6,7,'I will play the winner.',500),
 (6,2,'Saving a seat to watch.',180),

 (7,8,'Where should the first trip go?',1100),
 (7,15,'Somewhere we can reach by train.',1082),
 (7,14,'A design museum would be great.',1070),
 (7,8,'@Carlos I like that. Saturday or Sunday?',1061),
 (7,4,'Saturday is better for me.',520),
 (7,15,'@Maya same.',507),
 (7,8,'Saturday it is. I will check ticket prices.',495),

 (8,14,'Share anything worth watching or reading.',980),
 (8,4,'Any good beginner book on art history?',350),
 (8,8,'@Maya start with a general survey from the library, then pick one period.',334),
 (8,4,'Will do, thank you.',326),
 (8,15,'The fresco restoration documentary is worth an evening.',140)
) as v(room,u,body,mins)
join public.campus_club_channels c on c.id = pg_temp.ch(v.room)
where exists (select 1 from public.campus_club_members m where m.org_id = c.org_id and m.user_id = pg_temp.d(v.u) and m.status = 'member');

-- answers in the main channels, to the conversations already there
insert into public.campus_club_messages (channel_id, org_id, author_id, body, created_at)
select c.id, o.id, pg_temp.d(v.u), v.body, now() - make_interval(mins => v.mins)
from (values
 ('Student Engagement',15,'@Aisha I will put my name on the sheet first.',90),
 ('Student Engagement',6,'@Hana sheet is ready, I will bring a printout.',72),
 ('Robotics Club',4,'@Elena I will take some wires too.',85),
 ('Robotics Club',13,'@Maya there are plenty.',66),
 ('Chess Club',5,'Good game earlier, rematch next week?',60),
 ('Chess Club',7,'@Diego any day but Friday.',48),
 ('Art History',8,'@Maya come to the planning pod, we will help you pick.',70),
 ('Art History',4,'@Nora I will be there.',52)
) as v(club,u,body,mins)
join public.campus_orgs o on o.name = v.club and o.campus_key = 'caldwell-university' and o.status = 'active'
join lateral (select id from public.campus_club_channels where org_id = o.id and not team_only and pod_id is null and not announce_only order by is_default desc, position limit 1) c on true
where exists (select 1 from public.campus_club_members m where m.org_id = o.id and m.user_id = pg_temp.d(v.u) and m.status = 'member');
