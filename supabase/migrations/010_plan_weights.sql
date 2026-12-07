-- =============================================================================
-- 010 — Every plan keeps its own weight
--
-- A plan's working weight ("Bench 3x6-8 Weight") is stored per exercise, keyed
-- by the plan (format) id, in exercises.set_overrides._vdata:
--   { "_vdata": { "<format id>": { "weight": 185, ... } } }
-- The exercise's default plan keeps using its own column ("sixRM", "threeRM",
-- same_weight_value), so lift history and totals carry on unchanged. The 1RM
-- ("oneRM") stays one number per exercise, shared by every plan built on it.
--
-- Until now a variation without a weight of its own borrowed the exercise's
-- 6RM / 3RM / working-weight column, so two plans could silently share one
-- number. This copies that number into each such variation's own slot, so
-- from now on every plan has its own weight and changing one never changes
-- another.
--
-- Plans looked at: the exercise's variations (_variations) and any format a
-- workout runs it in (workouts.format_overrides). Skipped: the default plan,
-- 1RM test days, plans built on the 1RM or on no weight, and plans that already
-- have their own weight. Old "legacy:<key>" ids are matched to your own copy of
-- that format, like the app does.
--
-- ADDITIVE and safe to run any time, before or after deploying; safe to re-run
-- (it only fills weights that are missing). Nothing is deleted.
-- =============================================================================

with plan_ids as (
  -- the exercise's own list of variations
  select e.id as exercise_id, e.user_id, v ->> 'id' as plan_id
  from public.exercises e
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(e.set_overrides -> '_variations') = 'array' then e.set_overrides -> '_variations' else '[]'::jsonb end
  ) v
  union
  -- formats a workout runs it in
  select e.id, e.user_id, o.value #>> '{}'
  from public.exercises e
  join public.workouts w
    on w.user_id = e.user_id
   and e.id = any (w."exerciseIds")
  cross join lateral jsonb_each(
    case when jsonb_typeof(w.format_overrides) = 'object' then w.format_overrides else '{}'::jsonb end
  ) o
  where o.key = e.id::text
),
canonical as (
  -- "legacy:<key>" -> your own copy of that format, if you have one
  select p.exercise_id,
         p.user_id,
         coalesce(
           (select f.id::text from public.formats f
             where p.plan_id like 'legacy:%' and f.user_id = p.user_id and f.legacy_key = substr(p.plan_id, 8)
             limit 1),
           p.plan_id
         ) as plan_id
  from plan_ids p
  where coalesce(p.plan_id, '') not in ('', 'test:1rm')
),
defaults as (
  select e.id as exercise_id,
         coalesce(
           (select f.id::text from public.formats f
             where e.format_id like 'legacy:%' and f.user_id = e.user_id and f.legacy_key = substr(e.format_id, 8)
             limit 1),
           e.format_id
         ) as default_id
  from public.exercises e
),
based as (
  select distinct c.exercise_id,
         c.plan_id,
         case c.plan_id
           -- built-in plans (they live in the app, not in public.formats)
           when 'standard'             then 'weight'
           when 'fivebyfive'           then 'weight'
           when 'reverse'              then 'sixRM'
           when 'legacy:bench_reverse' then 'sixRM'
           when 'legacy:bench_threes'  then 'threeRM'
           when 'tensets'              then 'oneRM'
           when 'pyramid'              then 'oneRM'
           when 'bodyweight'           then 'none'
           else (select f.basis from public.formats f where f.id::text = c.plan_id and f.user_id = c.user_id)
         end as basis
  from canonical c
  join defaults d on d.exercise_id = c.exercise_id
  where c.plan_id is distinct from d.default_id
),
todo as (
  select b.exercise_id,
         b.plan_id,
         case b.basis
           when 'sixRM'   then case when e."sixRM"::text           ~ '^\s*[0-9]+(\.[0-9]+)?\s*$' then e."sixRM"::text::numeric end
           when 'threeRM' then case when e."threeRM"::text         ~ '^\s*[0-9]+(\.[0-9]+)?\s*$' then e."threeRM"::text::numeric end
           when 'weight'  then case when e.same_weight_value::text ~ '^\s*[0-9]+(\.[0-9]+)?\s*$' then e.same_weight_value::text::numeric end
         end as weight,
         case when jsonb_typeof(e.set_overrides -> '_vdata' -> b.plan_id) = 'object' then e.set_overrides -> '_vdata' -> b.plan_id else '{}'::jsonb end as details
  from based b
  join public.exercises e on e.id = b.exercise_id
  where b.basis in ('sixRM', 'threeRM', 'weight')
    -- no weight of its own yet
    and not coalesce((e.set_overrides #>> array['_vdata', b.plan_id, 'weight']) ~ '^\s*[0-9]*[1-9][0-9]*(\.[0-9]+)?\s*$', false)
),
patches as (
  select exercise_id, jsonb_object_agg(plan_id, details || jsonb_build_object('weight', weight)) as patch
  from todo
  where weight > 0
  group by exercise_id
)
update public.exercises e
set set_overrides = jsonb_set(
      e.set_overrides,
      '{_vdata}',
      (case when jsonb_typeof(e.set_overrides -> '_vdata') = 'object' then e.set_overrides -> '_vdata' else '{}'::jsonb end) || p.patch,
      true
    )
from patches p
where e.id = p.exercise_id;
