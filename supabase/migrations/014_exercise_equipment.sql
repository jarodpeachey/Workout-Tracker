-- =============================================================================
-- 014 — Each exercise stores its equipment
--
-- exercises.equipment: Barbell, Dumbbell, Kettlebell, Cable, Bodyweight, or your
-- own word (Custom, e.g. "Machine"). Barbell exercises get plate loading in the
-- day view. NULL = not picked yet: the app works it out from its exercise library
-- and the exercise's name, as before.
--
-- This replaces the per-exercise "Barbell exercise" switch, which was kept in
-- profiles.settings -> 'barbell' as { "<exercise id>": true | false }. Exercises
-- switched on there become Barbell. (Ones switched off stay NULL, and the app
-- still honors the old switch for them until you pick their equipment.)
--
-- ADDITIVE and safe to run any time, before or after deploying the code that
-- uses it; safe to re-run. Until it runs, equipment is worked out by the app, and
-- equipment you pick waits on the device and syncs afterwards.
-- =============================================================================

alter table public.exercises add column if not exists equipment text;

alter table public.exercises drop constraint if exists exercises_equipment_length;
alter table public.exercises
  add constraint exercises_equipment_length check (equipment is null or length(equipment) between 1 and 40);

update public.exercises e
set equipment = 'Barbell'
from public.profiles p
where p.id = e.user_id
  and e.equipment is null
  and (p.settings -> 'barbell' ->> e.id::text) = 'true';
