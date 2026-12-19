-- =============================================================================
-- 013 — Weight history for every variation
--
-- lift_history logs the 1RM and each exercise's default weight, but not a
-- variation's own weight (exercises.set_overrides._vdata, migration 010). This
-- logs those too, so the Progress page can chart any variation. Their rows use
-- field = 'plan:<format id>'.
--
-- It also saves today's weight for every variation as its first entry, so the
-- next change shows as a change.
--
-- ADDITIVE and safe to run any time, before or after deploying; safe to re-run.
-- Until it runs, variation changes are kept on the device only.
-- =============================================================================

alter table public.lift_history drop constraint if exists lift_history_field_check;
alter table public.lift_history
  add constraint lift_history_field_check
  check (field in ('oneRM', 'sixRM', 'threeRM', 'weight') or (field like 'plan:_%' and length(field) <= 200));

-- A variation's weights: one row per plan with a usable number
create or replace function public.plan_weights(overrides jsonb)
returns table (plan_id text, weight numeric) language sql immutable set search_path = public as $$
  select d.key, (case when d.value ->> 'weight' ~ '^[0-9]{1,6}(\.[0-9]+)?$' then d.value ->> 'weight' end)::numeric
  from jsonb_each(case when jsonb_typeof(overrides -> '_vdata') = 'object' then overrides -> '_vdata' else '{}'::jsonb end) d
  where jsonb_typeof(d.value) = 'object'
    and d.value ->> 'weight' ~ '^[0-9]{1,6}(\.[0-9]+)?$'
    and d.value ->> 'weight' ~ '[1-9]'
    and length(d.key) between 1 and 190;
$$;

create or replace function public.exercises_log_plan_history()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into lift_history (user_id, exercise_id, field, value)
    select new.user_id, new.id, 'plan:' || n.plan_id, n.weight from plan_weights(new.set_overrides) n;
  elsif new.set_overrides is distinct from old.set_overrides then
    insert into lift_history (user_id, exercise_id, field, value)
    select new.user_id, new.id, 'plan:' || n.plan_id, n.weight
    from plan_weights(new.set_overrides) n
    left join plan_weights(old.set_overrides) o on o.plan_id = n.plan_id
    where o.weight is distinct from n.weight;
  end if;
  return null;
end $$;

drop trigger if exists exercises_log_plan_history on public.exercises;
create trigger exercises_log_plan_history
  after insert or update on public.exercises
  for each row execute function public.exercises_log_plan_history();

-- Today's weights, for variations with no history yet
insert into public.lift_history (user_id, exercise_id, field, value)
select e.user_id, e.id, 'plan:' || w.plan_id, w.weight
from public.exercises e
cross join lateral public.plan_weights(e.set_overrides) w
where e.user_id is not null
  and not exists (
    select 1 from public.lift_history h
    where h.exercise_id = e.id and h.field = 'plan:' || w.plan_id
  );

-- Verify (one row per variation with its own weight):
--   select e.name, h.field, h.value, h.recorded_at
--     from public.lift_history h join public.exercises e on e.id = h.exercise_id
--    where h.field like 'plan:%' order by e.name;
