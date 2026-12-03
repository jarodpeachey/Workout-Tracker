-- =============================================================================
-- 008 — Save each exercise's variations
--
-- An exercise's variations (the other formats a workout may switch it to) live
-- in exercises.set_overrides._variations = [{"id": "<format id>"}, ...].
-- This fills that list for every exercise that doesn't have one yet, from the
-- formats its workouts already use (workouts.format_overrides), so existing
-- setups (e.g. 3x3-5 bench on Fridays) keep their variations.
--
-- Skips 1RM test days and the exercise's own default format. Exercises that
-- already have a list keep it. ADDITIVE and safe to run any time, before or
-- after deploying; safe to re-run. The app shows these variations either way.
-- =============================================================================

update public.exercises e
set set_overrides = e.set_overrides || jsonb_build_object('_variations', v.list)
from (
  select e2.id, jsonb_agg(distinct jsonb_build_object('id', o.value #>> '{}')) as list
  from public.exercises e2
  join public.workouts w
    on w.user_id = e2.user_id
   and e2.id = any (w."exerciseIds")
  cross join lateral jsonb_each(w.format_overrides) o
  where o.key = e2.id::text
    and coalesce(o.value #>> '{}', '') not in ('', 'test:1rm')
    and (o.value #>> '{}') is distinct from e2.format_id
    and not (e2.set_overrides ? '_variations')
  group by e2.id
) v
where e.id = v.id
  and not (e.set_overrides ? '_variations');
