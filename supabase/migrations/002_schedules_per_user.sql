-- =============================================================================
-- 002 — Per-user schedules (CUTOVER: run together with deploying the new app)
--
-- Bug being fixed: schedules.id is the date string ("2026-11-30") and is the
-- primary key, so only ONE user in the whole database can have a workout on a
-- given day. A second paying user scheduling Nov 30 would either fail or (with
-- loose RLS) overwrite someone else's row.
--
-- After this migration the app identifies a day by (user_id, date) and new
-- rows get a random id. Existing rows keep their date-shaped ids (still unique).
--
-- ORDER: run this, then immediately deploy the saas-overhaul branch. The old
-- app (master) does not understand random ids, so don't run it earlier.
-- =============================================================================
begin;

-- Every row gets an explicit date (old rows stored it only in `id`)
update public.schedules set date = id where date is null;

alter table public.schedules alter column date set not null;

alter table public.schedules drop constraint if exists schedules_date_format;
alter table public.schedules add constraint schedules_date_format check (date ~ '^\d{4}-\d{2}-\d{2}$');

alter table public.schedules drop constraint if exists schedules_user_date_key;
alter table public.schedules add constraint schedules_user_date_key unique (user_id, date);

alter table public.schedules alter column id set default gen_random_uuid()::text;

-- Make sure RLS scopes rows to their owner
alter table public.schedules enable row level security;
drop policy if exists "schedules_owner_all" on public.schedules;
create policy "schedules_owner_all" on public.schedules
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

commit;

-- Verify (should return 0 rows):
--   select user_id, date, count(*) from public.schedules group by 1, 2 having count(*) > 1;
