-- Turns the dummy accounts' "@name ..." channel messages into real replies to that person's latest earlier message.
-- Only dummy messages are changed. Run once, after the replies migration (20261203100000) and dummy_channels.sql.
with found as (
  select m.id, o.id as original, substring(m.body from '^@[A-Za-z]+ +(.*)$') as rest
  from public.campus_club_messages m
  cross join lateral (
    select e.id from public.campus_club_messages e
    join public.student_profiles p on p.user_id = e.author_id
    where e.channel_id = m.channel_id and e.created_at < m.created_at
      and lower(split_part(p.display_name, ' ', 1)) = lower(substring(m.body from '^@([A-Za-z]+) '))
    order by e.created_at desc limit 1
  ) o
  where m.author_id::text like 'd0000000-0000-4000-8000-0000000000%' and m.body ~ '^@[A-Za-z]+ ' and m.reply_to is null
)
update public.campus_club_messages m set reply_to = f.original, body = upper(left(f.rest, 1)) || substr(f.rest, 2)
from found f where m.id = f.id and trim(f.rest) <> '';
