-- Item photos for the dummy listings (public domain / CC0, from Wikimedia Commons). The files are in the media bucket under each seller's folder.
-- dummy_cleanup.sql removes the listings; remove the files with: supabase storage rm (paths below).
-- CC0: File:Arduino Uno board.jpg
update public.campus_listings set photos = array['d0000000-0000-4000-8000-000000000002/listing-arduino-starter-kit.jpg'] where seller_id = 'd0000000-0000-4000-8000-000000000002' and title = 'Arduino starter kit';
-- CC0: File:Stack of multicolored books on a table.jpg
update public.campus_listings set photos = array['d0000000-0000-4000-8000-000000000005/listing-calculus-textbook.jpg'] where seller_id = 'd0000000-0000-4000-8000-000000000005' and title = 'Calculus textbook';
-- Public domain: File:Mountain Bike In The Snow.jpg
update public.campus_listings set photos = array['d0000000-0000-4000-8000-000000000012/listing-commuter-bike.jpg'] where seller_id = 'd0000000-0000-4000-8000-000000000012' and title = 'Commuter bike';
-- Public domain: File:Sanford Blue Fabric Chair.jpg
update public.campus_listings set photos = array['d0000000-0000-4000-8000-000000000009/listing-desk-chair.jpg'] where seller_id = 'd0000000-0000-4000-8000-000000000009' and title = 'Desk chair';
-- CC0: File:Laptop and lamp on table (Unsplash).jpg
update public.campus_listings set photos = array['d0000000-0000-4000-8000-000000000007/listing-desk-lamp.jpg'] where seller_id = 'd0000000-0000-4000-8000-000000000007' and title = 'Desk lamp';
-- CC0: File:Minimalistic workspace with tablet.jpg
update public.campus_listings set photos = array['d0000000-0000-4000-8000-000000000014/listing-drawing-tablet.jpg'] where seller_id = 'd0000000-0000-4000-8000-000000000014' and title = 'Drawing tablet';
-- Public domain: File:Electric kettle phillips white.JPG
update public.campus_listings set photos = array['d0000000-0000-4000-8000-000000000001/listing-electric-kettle.jpg'] where seller_id = 'd0000000-0000-4000-8000-000000000001' and title = 'Electric kettle';
-- Public domain: File:Graphing calculator.JPG
update public.campus_listings set photos = array['d0000000-0000-4000-8000-000000000008/listing-graphing-calculator.jpg'] where seller_id = 'd0000000-0000-4000-8000-000000000008' and title = 'Graphing calculator';
-- CC0: File:Hiking in Lacoste (Unsplash).jpg
update public.campus_listings set photos = array['d0000000-0000-4000-8000-000000000003/listing-hiking-backpack.jpg'] where seller_id = 'd0000000-0000-4000-8000-000000000003' and title = 'Hiking backpack';
-- CC0: File:Books in stack with lamps (Unsplash).jpg
update public.campus_listings set photos = array['d0000000-0000-4000-8000-000000000010/listing-intro-marketing-textbook.jpg'] where seller_id = 'd0000000-0000-4000-8000-000000000010' and title = 'Intro marketing textbook';
-- CC0: File:Mini buzdolabı (fridge) .jpg
update public.campus_listings set photos = array['d0000000-0000-4000-8000-000000000006/listing-mini-fridge-2.jpg'] where seller_id = 'd0000000-0000-4000-8000-000000000006' and title = 'Mini fridge';
-- CC0: File:Messy office (boxes).jpg
update public.campus_listings set photos = array['d0000000-0000-4000-8000-000000000011/listing-moving-boxes.jpg'] where seller_id = 'd0000000-0000-4000-8000-000000000011' and title = 'Moving boxes';
-- CC0: File:A notebook.jpg
update public.campus_listings set photos = array['d0000000-0000-4000-8000-000000000004/listing-spare-notebooks.jpg'] where seller_id = 'd0000000-0000-4000-8000-000000000004' and title = 'Spare notebooks';
-- CC0: File:White work table with notes, smartphone and laptop (Unsplash).jpg
update public.campus_listings set photos = array['d0000000-0000-4000-8000-000000000007/listing-statistics-tutoring-hour.jpg'] where seller_id = 'd0000000-0000-4000-8000-000000000007' and title = 'Statistics tutoring hour';
-- Public domain: File:Anorak01.jpg
update public.campus_listings set photos = array['d0000000-0000-4000-8000-000000000015/listing-winter-jacket.jpg'] where seller_id = 'd0000000-0000-4000-8000-000000000015' and title = 'Winter jacket';
-- CC0: File:Staunton chess set on a walnut and maple board.jpg
update public.campus_listings set photos = array['d0000000-0000-4000-8000-000000000013/listing-wooden-chess-set.jpg'] where seller_id = 'd0000000-0000-4000-8000-000000000013' and title = 'Wooden chess set';
