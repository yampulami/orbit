-- Student or staff, as the person told us (web/src/lib/accountKind.ts). It only changes what the app shows; it grants nothing: staff powers stay in
-- campus_hosts. Null means they never chose, and the app then goes by whether their role came from the school's staff directory.
alter table public.student_profiles add column if not exists kind text check (kind in ('student', 'staff'));
