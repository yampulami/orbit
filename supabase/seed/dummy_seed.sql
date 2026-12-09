-- Dummy data for testing Orbit. Everything lives on a made-up campus, "Orbit Test University", which real students cannot see.
-- The accounts have example.com addresses, no password, and email switched off. Remove it all with dummy_cleanup.sql.

create temp table dummy (n int, id uuid, name text, username text, role text) on commit drop;
insert into dummy
select v.n, ('d0000000-0000-4000-8000-' || lpad(v.n::text, 12, '0'))::uuid, v.name, v.username, v.role
from (values
  (1,  'Jo Rivera',     'test_jo',     'coordinator'),
  (2,  'Sam Okafor',    'test_sam',    'club owner'),
  (3,  'Priya Nair',    'test_priya',  'club officer'),
  (4,  'Maya Chen',     'test_maya',   'student'),
  (5,  'Diego Santos',  'test_diego',  'student'),
  (6,  'Aisha Khan',    'test_aisha',  'student'),
  (7,  'Liam Walsh',    'test_liam',   'student'),
  (8,  'Nora Haddad',   'test_nora',   'student'),
  (9,  'Ria Mehta',     'test_ria',    'graduate, confirmed'),
  (10, 'Owen Brooks',   'test_owen',   'graduate, waiting'),
  (11, 'Elena Petrova', 'test_elena',  'club officer'),
  (12, 'Marcus Reed',   'test_marcus', 'student'),
  (13, 'Yuki Tanaka',   'test_yuki',   'student'),
  (14, 'Carlos Mendes', 'test_carlos', 'graduating next year'),
  (15, 'Hana Yusuf',    'test_hana',   'student')
) as v(n, name, username, role);

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', username || '@example.com', '', now(),
  '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(), '', '', '', ''
from dummy;

insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at)
select gen_random_uuid(), id, id::text, 'email', jsonb_build_object('sub', id::text, 'email', username || '@example.com', 'email_verified', true), now(), now()
from dummy;

insert into public.campuses (campus_key, name, center_lat, center_lng, zoom, reviewed)
values ('orbit-test-university', 'Orbit Test University', 40.8390, -74.2760, 16, true)
on conflict (campus_key) do nothing;

insert into public.campus_memberships (user_id, campus_key, campus_name)
select id, 'orbit-test-university', 'Orbit Test University' from dummy;

insert into public.student_profiles (user_id, campus_key, display_name, username, bio, major, tenure, living, interests, nudges, onboarded_at)
select id, 'orbit-test-university', name, username, 'Test account (' || role || ').',
  (array['Computer Science','Biology','Business','Psychology','Nursing'])[1 + n % 5],
  case when n in (9, 10) then 'graduate' when n = 14 then 'fourth-plus' else (array['first-year','second-year','third-year','fourth-plus'])[1 + n % 4] end,
  (array['residence','commute','off-campus'])[1 + n % 3],
  array['Music','Coding','Fitness'], '{"email": false}'::jsonb, now()
from dummy
on conflict (user_id) do update set campus_key = excluded.campus_key, display_name = excluded.display_name, username = excluded.username,
  nudges = excluded.nudges, onboarded_at = excluded.onboarded_at;

insert into public.campus_hosts (user_id, campus_key, label, role)
values ('d0000000-0000-4000-8000-000000000001', 'orbit-test-university', 'Student Life (test)', 'coordinator');

-- two clubs and one circle
insert into public.campus_orgs (id, campus_key, name, description, kind, created_by, purpose, category, advisor_name, advisor_email, meeting, contact) values
 ('c0000000-0000-4000-8000-000000000001', 'orbit-test-university', 'Robotics Club', 'Build nights and small competitions.', 'student', 'd0000000-0000-4000-8000-000000000002',
  'We build small robots together, teach beginners, and enter one competition each term.', 'Academic', 'Dr. Test Adviser', 'adviser@example.com', 'Thursdays 6 pm, Engineering Lab', 'test_sam@example.com'),
 ('c0000000-0000-4000-8000-000000000002', 'orbit-test-university', 'Outdoor Society', 'Weekend hikes and campus walks.', 'student', 'd0000000-0000-4000-8000-000000000003',
  'We organise easy weekend hikes and walks so students can get outside and meet each other.', 'Recreation', 'Prof. Test Adviser', 'adviser2@example.com', 'Saturdays 10 am, Main Gate', 'test_priya@example.com'),
 ('c0000000-0000-4000-8000-000000000003', 'orbit-test-university', 'Late Night Study', 'Quiet study together.', 'circle', 'd0000000-0000-4000-8000-000000000004', '', '', '', '', '', '');
update public.campus_orgs set status = 'active' where campus_key = 'orbit-test-university' and status <> 'active';

insert into public.campus_org_members (org_id, user_id, role)
select ('c0000000-0000-4000-8000-' || lpad(v.o::text, 12, '0'))::uuid, ('d0000000-0000-4000-8000-' || lpad(v.u::text, 12, '0'))::uuid, v.r
from (values (1,2,'owner'), (1,3,'officer'), (2,3,'owner'), (3,4,'owner'), (2,11,'officer')) as v(o,u,r)
on conflict do nothing;

insert into public.campus_club_posts (org_id, author_id, kind, title, body, pinned) values
 ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002', 'announcement', 'First build night', 'Thursday at 6 in the Engineering Lab. No experience needed.', true),
 ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000003', 'post', '', 'Who can bring a soldering kit this week?', false),
 ('c0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000003', 'announcement', 'Saturday hike', 'Meet at the Main Gate at 10. Bring water.', false);

insert into public.campus_events (id, campus_key, host_id, host_label, org_id, title, description, place_name, starts_at, ends_at)
select ('e0000000-0000-4000-8000-' || lpad(v.n::text, 12, '0'))::uuid, 'orbit-test-university', ('d0000000-0000-4000-8000-' || lpad(v.host::text, 12, '0'))::uuid, 'test',
  case when v.org = 0 then null else ('c0000000-0000-4000-8000-' || lpad(v.org::text, 12, '0'))::uuid end,
  v.title, v.about, v.place, date_trunc('day', now()) + (v.days || ' days')::interval + interval '22 hours', date_trunc('day', now()) + (v.days || ' days')::interval + interval '24 hours'
from (values
  (1, 2, 1, 'Robot Build Night', 'Make your first line follower.', 'Engineering Lab', 2),
  (2, 3, 2, 'Ridge Trail Hike', 'An easy two hour walk.', 'Main Gate', 4),
  (3, 1, 0, 'Club Fair', 'Meet every club in one afternoon.', 'Student Center', 6),
  (4, 3, 1, 'Intro to Soldering', 'Tools provided.', 'Engineering Lab', 9),
  (5, 1, 0, 'Finals Quiet Hours', 'Library stays open late.', 'Library', 12)
) as v(n, host, org, title, about, place, days);
update public.campus_events set status = 'published' where campus_key = 'orbit-test-university';

insert into public.campus_event_responses (event_id, user_id, answer)
select ('e0000000-0000-4000-8000-' || lpad(e::text, 12, '0'))::uuid, d.id, case when (d.n + e) % 3 = 0 then 'interested' else 'going' end
from dummy d, generate_series(1, 5) e where d.n in (4,5,6,7,8,11,12,13,15) and (d.n + e) % 2 = 0;

insert into public.campus_posts (id, campus_key, author_id, author_name, kind, community, payload, created_at)
select gen_random_uuid(), 'orbit-test-university', d.id, split_part(d.name, ' ', 1), 'post', v.community, jsonb_build_object('body', v.body), now() - (v.mins || ' minutes')::interval
from (values
  (4, 'Everyone', 'The library third floor is quiet right now if anyone needs a spot.', 20),
  (5, 'Commuters', 'Driving in tomorrow around 8:30, two open seats.', 95),
  (6, 'Everyone', 'Free coffee at the student center until 3.', 180),
  (7, 'Residents', 'Second floor laundry has two broken dryers again.', 300),
  (8, 'Roommates', 'Looking for one more roommate starting in January.', 600),
  (2, 'Everyone', 'Robotics build night is Thursday. Beginners welcome.', 800),
  (11, 'Everyone', 'Saturday hike has room for a few more people.', 45),
  (12, 'Commuters', 'Is the north lot shuttle running late today?', 130),
  (13, 'Residents', 'Quiet study in the lounge tonight if anyone wants to join.', 420),
  (15, 'Everyone', 'Lost a black water bottle with a mountain sticker.', 1000)
) as v(u, community, body, mins) join dummy d on d.n = v.u;

insert into public.campus_listings (campus_key, seller_id, seller_name, kind, title, description, price_cents, category, condition)
select 'orbit-test-university', d.id, split_part(d.name, ' ', 1), v.kind, v.title, v.about, v.price, v.cat, v.cond
from (values
  (5, 'sell', 'Calculus textbook', '8th edition, some highlighting.', 2500, 'Textbooks', 'Good'),
  (6, 'sell', 'Mini fridge', 'Works well, three years old.', 6000, 'Dorm and kitchen', 'Good'),
  (7, 'free', 'Desk lamp', 'Free to a good home.', null, 'Furniture', 'Fair'),
  (8, 'wanted', 'Graphing calculator', 'Needed before midterms.', null, 'Electronics', null),
  (12, 'sell', 'Commuter bike', 'New tyres, lock included.', 9000, 'Bikes and rides', 'Good'),
  (15, 'sell', 'Winter jacket', 'Size medium, worn one season.', 3000, 'Clothing', 'Like new')
) as v(u, kind, title, about, price, cat, cond) join dummy d on d.n = v.u;

insert into public.friendships (user_low, user_high)
select ('d0000000-0000-4000-8000-' || lpad(a::text, 12, '0'))::uuid, ('d0000000-0000-4000-8000-' || lpad(b::text, 12, '0'))::uuid
from (values (4,5), (4,6), (5,7), (6,8), (2,3), (4,9), (11,12), (4,13), (12,15), (9,14)) as v(a,b);

insert into public.graduations (user_id, campus_key, grad_month, grad_year, status, major, grad_name, claimed_at, reviewed_at, reviewed_by) values
 ('d0000000-0000-4000-8000-000000000009', 'orbit-test-university', 5, extract(year from now())::int, 'verified', 'Computer Science', 'Ria Mehta', now() - interval '3 days', now() - interval '2 days', 'd0000000-0000-4000-8000-000000000001'),
 ('d0000000-0000-4000-8000-000000000010', 'orbit-test-university', 5, extract(year from now())::int, 'claimed', 'Business', 'Owen Brooks', now() - interval '1 day', null, null),
 ('d0000000-0000-4000-8000-000000000014', 'orbit-test-university', 5, extract(year from now())::int + 1, 'expected', '', '', null, null, null);

insert into public.alumni_profiles (user_id, campus_key, grad_year, field, company, job_title, about, open_to, listed) values
 ('d0000000-0000-4000-8000-000000000009', 'orbit-test-university', extract(year from now())::int, 'Software', 'Test Labs', 'Junior developer', 'Happy to talk about first job searches.', array['chats','mentoring'], true);
