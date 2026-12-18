-- =============================================================================
-- 012 — Exercises added to one day (and one-time custom workouts)
--
-- schedules.extra_exercises: exercise / cycle ids added to that day only, after
-- the scheduled workout's own (the saved workout doesn't change). A day with
-- no workout and some added exercises is a one-time "Custom workout", so
-- workout_id may be empty.
--
-- ADDITIVE and safe to run any time, before or after deploying; safe to re-run.
-- Until it runs, added exercises are kept on the device only.
-- =============================================================================

alter table public.schedules
  add column if not exists extra_exercises jsonb not null default '[]'::jsonb;

alter table public.schedules drop constraint if exists schedules_extra_exercises_array;
alter table public.schedules
  add constraint schedules_extra_exercises_array
  check (jsonb_typeof(extra_exercises) = 'array' and jsonb_array_length(extra_exercises) <= 40);

-- A custom workout day has no saved workout
alter table public.schedules alter column workout_id drop not null;

-- Verify (should list the new column):
--   select column_name, data_type from information_schema.columns
--    where table_schema = 'public' and table_name = 'schedules' and column_name = 'extra_exercises';
