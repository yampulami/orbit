-- Removes the test campus and the fifteen dummy accounts, with everything they made. Real accounts are not touched:
-- every line is limited to the made-up campus or to the dummy account ids.

-- Listing photos (dummy_listing_photos.sql) are files, which SQL cannot delete. Remove them first with:
--   npx supabase storage rm ss:///media/d0000000-0000-4000-8000-000000000002/listing-arduino-starter-kit.jpg ss:///media/d0000000-0000-4000-8000-000000000005/listing-calculus-textbook.jpg ss:///media/d0000000-0000-4000-8000-000000000012/listing-commuter-bike.jpg ss:///media/d0000000-0000-4000-8000-000000000009/listing-desk-chair.jpg ss:///media/d0000000-0000-4000-8000-000000000007/listing-desk-lamp.jpg ss:///media/d0000000-0000-4000-8000-000000000014/listing-drawing-tablet.jpg ss:///media/d0000000-0000-4000-8000-000000000001/listing-electric-kettle.jpg ss:///media/d0000000-0000-4000-8000-000000000008/listing-graphing-calculator.jpg ss:///media/d0000000-0000-4000-8000-000000000003/listing-hiking-backpack.jpg ss:///media/d0000000-0000-4000-8000-000000000010/listing-intro-marketing-textbook.jpg ss:///media/d0000000-0000-4000-8000-000000000006/listing-mini-fridge.jpg ss:///media/d0000000-0000-4000-8000-000000000006/listing-mini-fridge-2.jpg ss:///media/d0000000-0000-4000-8000-000000000011/listing-moving-boxes.jpg ss:///media/d0000000-0000-4000-8000-000000000004/listing-spare-notebooks.jpg ss:///media/d0000000-0000-4000-8000-000000000007/listing-statistics-tutoring-hour.jpg ss:///media/d0000000-0000-4000-8000-000000000015/listing-winter-jacket.jpg ss:///media/d0000000-0000-4000-8000-000000000013/listing-wooden-chess-set.jpg --remote=ywhoyolsbgjqgkfziyin --experimental

-- what they made after moving to the real campus (dummy_to_caldwell.sql, dummy_club_activity.sql, dummy_more.sql)
delete from public.campus_hangouts where created_by::text like 'd0000000-0000-4000-8000-0000000000%';
delete from public.campus_club_pods where created_by::text like 'd0000000-0000-4000-8000-0000000000%';
delete from public.campus_club_messages where author_id::text like 'd0000000-0000-4000-8000-0000000000%';
delete from public.campus_club_channels where created_by::text like 'd0000000-0000-4000-8000-0000000000%' and pod_id is null; -- dummy_channels.sql
delete from public.campus_club_posts where author_id::text like 'd0000000-0000-4000-8000-0000000000%';
delete from public.campus_posts where author_id::text like 'd0000000-0000-4000-8000-0000000000%';
delete from public.campus_listings where seller_id::text like 'd0000000-0000-4000-8000-0000000000%';
delete from public.graduations where user_id::text like 'd0000000-0000-4000-8000-0000000000%';
delete from public.alumni_profiles where user_id::text like 'd0000000-0000-4000-8000-0000000000%';
delete from public.notifications where actor_id::text like 'd0000000-0000-4000-8000-0000000000%';

delete from public.campus_events where campus_key = 'orbit-test-university';
delete from public.campus_orgs where campus_key = 'orbit-test-university';
delete from public.campus_posts where campus_key = 'orbit-test-university';
delete from public.campus_listings where campus_key = 'orbit-test-university';
delete from public.graduations where campus_key = 'orbit-test-university';
delete from public.alumni_profiles where campus_key = 'orbit-test-university';
delete from public.campus_hosts where campus_key = 'orbit-test-university';
delete from auth.users where id::text like 'd0000000-0000-4000-8000-0000000000%'; -- by id, so this still works after you change their emails
delete from public.campuses where campus_key = 'orbit-test-university';
