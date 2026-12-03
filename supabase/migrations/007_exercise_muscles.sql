-- =============================================================================
-- 007 — Muscles inside muscle groups
--
-- exercises.muscles: the muscles an exercise works inside its group, for
-- Progress -> Sets by muscle group:
--   Arms: Biceps, Triceps      Legs: Quads, Hamstrings, Glutes
-- e.g. Squat = {Quads,Glutes,Hamstrings}, Leg Extension = {Quads}.
-- NULL = not picked yet: the app works them out from its exercise library and
-- the exercise's name. An empty list = the group in general (e.g. Calf Raise).
--
-- Biceps and Triceps (split out of "Arms" by 005) go back to being muscles in
-- Arms, so Arms is one group in the chart with biceps / triceps inside it.
--
-- ADDITIVE and safe to run any time, before or after deploying the code that
-- uses it; safe to re-run. Until it runs, muscles are still worked out by the
-- app, and muscle changes you make wait on the device and sync afterwards.
-- =============================================================================

alter table public.exercises add column if not exists muscles text[];

update public.exercises
set muscles = array[category], category = 'Arms'
where category in ('Biceps', 'Triceps');
