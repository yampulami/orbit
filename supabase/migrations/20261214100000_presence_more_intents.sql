-- Free now: two more things to be up for. Everything else about a status (friends you pick, at most 60 minutes, no location) is unchanged.
alter table public.presence_status drop constraint if exists presence_status_intent_check;
alter table public.presence_status add constraint presence_status_intent_check check (intent in ('coffee', 'study', 'lunch', 'hang', 'gym', 'other'));
