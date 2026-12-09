-- A phone push when a plan is made: the push sender now also records 'plan' so each person is told once.
-- Apply this before deploying send-due-pushes, or the sender cannot remember what it sent.
alter table public.push_sent drop constraint if exists push_sent_kind_check;
alter table public.push_sent add constraint push_sent_kind_check check (kind in ('reminder', 'hangout', 'plan'));
