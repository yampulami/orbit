-- Replies in club channels: a message can point at the one it answers. The answer stays if the original is deleted.
alter table public.campus_club_messages add column if not exists reply_to uuid references public.campus_club_messages(id) on delete set null;
create index if not exists campus_club_messages_reply_idx on public.campus_club_messages (reply_to) where reply_to is not null;

-- As before (a message takes its club from its channel, and a person cannot flood a channel), and a reply stays inside its own channel.
create or replace function public.campus_club_message_before_insert()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  select org_id into new.org_id from public.campus_club_channels where id = new.channel_id;
  if new.reply_to is not null and not exists (select 1 from public.campus_club_messages where id = new.reply_to and channel_id = new.channel_id) then
    new.reply_to := null;
  end if;
  if (select count(*) from public.campus_club_messages where author_id = new.author_id and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'Slow down a little, you are sending a lot of messages.' using errcode = 'P0001';
  end if;
  return new;
end $$;
