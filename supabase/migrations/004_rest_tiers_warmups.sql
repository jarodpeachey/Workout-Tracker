-- =============================================================================
-- 004 — Rest tiers (medium) + per-exercise warm-up count
--
-- ADDITIVE and safe to run any time, before or after deploying the code that
-- uses it. Until it runs, the app keeps "medium" rest and warm-up counts on
-- the user's device and uploads them automatically afterwards.
--
-- The Supabase SQL editor may run each statement separately, so every
-- statement is written to be safe to re-run.
-- =============================================================================

-- Rest timer for an exercise's working sets: light | medium | heavy
-- (NULL = app default from the exercise library; warm-up sets always use the
-- warm-up rest). Timer lengths live in profiles.settings:
-- restWarmupSeconds / restLightSeconds / restMediumSeconds / restHeavySeconds.
alter table public.exercises drop constraint if exists exercises_rest_timer_check;
alter table public.exercises add constraint exercises_rest_timer_check
  check (rest_timer in ('light', 'medium', 'heavy'));

-- Number of warm-up sets for this exercise (NULL = the format's own number).
-- Fewer drops the lightest warm-ups; more adds lighter ramp-up sets.
alter table public.exercises add column if not exists warmup_sets smallint;
alter table public.exercises drop constraint if exists exercises_warmup_sets_range;
alter table public.exercises add constraint exercises_warmup_sets_range
  check (warmup_sets is null or warmup_sets between 0 and 10);
