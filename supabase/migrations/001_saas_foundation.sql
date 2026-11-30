-- =============================================================================
-- 001 — SaaS foundation (ADDITIVE ONLY)
--
-- Safe to run while the current production site (master) is still live:
-- it only adds tables/columns/triggers and backfills new columns. Nothing the
-- old code reads is changed or removed.
--
-- Run in the Supabase SQL editor. Idempotent: running it twice is harmless.
-- The JS mirror of the backfill is src/lib/accountMigration.js (tested against
-- real data in src/lib/__tests__/formats.test.js). Keep them in sync.
-- =============================================================================
begin;

-- -----------------------------------------------------------------------------
-- 1. Custom workout formats
--    A format = which reference weight it's based on (`basis`) + a list of sets
--    as % of that weight. Built-in formats (reverse, standard, bodyweight,
--    tensets) live in app code; only user-made formats are stored here.
-- -----------------------------------------------------------------------------
create table if not exists public.formats (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 60),
  description  text,
  basis        text not null check (basis in ('oneRM', 'sixRM', 'threeRM', 'weight', 'none')),
  -- [{ "reps": 5 | "8-10" | null, "pct": 82, "kind": "warmup"|"work"|"top"|"backoff" }]
  sets         jsonb not null check (jsonb_typeof(sets) = 'array' and jsonb_array_length(sets) between 1 and 20),
  -- { "tip": "...", "increment": 5 }
  progression  jsonb not null default '{}'::jsonb,
  -- set when the format was created by this migration from a legacy type
  legacy_key   text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz
);
create index if not exists formats_user_id_idx on public.formats (user_id);
create unique index if not exists formats_user_legacy_key_idx on public.formats (user_id, legacy_key) where legacy_key is not null;

alter table public.formats enable row level security;
drop policy if exists "formats_owner_all" on public.formats;
create policy "formats_owner_all" on public.formats
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 2. New columns
-- -----------------------------------------------------------------------------
-- exercises.format_id: a built-in id ('reverse' | 'standard' | 'bodyweight' |
-- 'tensets') or a formats.id (uuid as text). The legacy `type`, `bodyweight`
-- and `same_weight` columns stay so the old app keeps working; new code keeps
-- them in sync for built-in formats.
alter table public.exercises add column if not exists format_id        text;
alter table public.exercises add column if not exists category         text;
alter table public.exercises add column if not exists starting_threerm numeric;
alter table public.exercises add column if not exists starting_weight  numeric;

-- Which rest timer working sets use. Warm-up sets always use 'light'.
-- NULL = app default from the exercise library (compound barbell lifts = heavy).
-- Timer lengths live in profiles.settings (restLightSeconds / restHeavySeconds).
alter table public.exercises add column if not exists rest_timer text;
alter table public.exercises drop constraint if exists exercises_rest_timer_check;
alter table public.exercises add constraint exercises_rest_timer_check check (rest_timer in ('light', 'heavy'));

-- "Advanced" tab: this exercise's own % / reps per set, kept per format so
-- switching formats doesn't lose tweaks. Only changed fields are stored:
--   { "<format id>": [ {"pct": 35}, null, {"pct": 80, "reps": "4"} ] }
alter table public.exercises add column if not exists set_overrides jsonb not null default '{}'::jsonb;
alter table public.exercises drop constraint if exists exercises_set_overrides_object;
alter table public.exercises add constraint exercises_set_overrides_object check (jsonb_typeof(set_overrides) = 'object');

-- Per-workout format overrides: { "<exercise id>": "<format id>" }.
-- Generalises the bench-only `bench_variant` column to any exercise.
alter table public.workouts add column if not exists format_overrides jsonb not null default '{}'::jsonb;

-- User preferences: { units, rounding, goalTotal, big3: {bench, squat, deadlift},
--   restSeconds, restTimerAuto, barWeight, onboardedAt }
alter table public.profiles add column if not exists settings jsonb not null default '{}'::jsonb;

-- -----------------------------------------------------------------------------
-- 3. Weight history — written by trigger whenever a tracked weight changes, so
--    every client (web, future native app, SQL edits) records progress the
--    same way. `field` is the format basis the value belongs to.
-- -----------------------------------------------------------------------------
create table if not exists public.lift_history (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  exercise_id  text not null references public.exercises(id) on delete cascade,
  field        text not null check (field in ('oneRM', 'sixRM', 'threeRM', 'weight')),
  value        numeric not null,
  recorded_at  timestamptz not null default now()
);
create index if not exists lift_history_user_exercise_idx on public.lift_history (user_id, exercise_id, recorded_at);

alter table public.lift_history enable row level security;
drop policy if exists "lift_history_owner_select" on public.lift_history;
create policy "lift_history_owner_select" on public.lift_history for select using (auth.uid() = user_id);
drop policy if exists "lift_history_owner_delete" on public.lift_history;
create policy "lift_history_owner_delete" on public.lift_history for delete using (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 4. Subscriptions — readable by the owner, writable ONLY by the service role
--    (the Stripe webhook). Kept out of `profiles` so users can't grant
--    themselves access by updating their own profile row.
-- -----------------------------------------------------------------------------
create table if not exists public.subscriptions (
  user_id                 uuid primary key references auth.users(id) on delete cascade,
  status                  text not null default 'trialing'
                          check (status in ('trialing', 'active', 'past_due', 'canceled', 'expired', 'lifetime')),
  trial_ends_at           timestamptz,
  current_period_end      timestamptz,
  cancel_at_period_end    boolean not null default false,
  stripe_customer_id      text unique,
  stripe_subscription_id  text unique,
  price_id                text,
  updated_at              timestamptz not null default now()
);
alter table public.subscriptions enable row level security;
drop policy if exists "subscriptions_owner_select" on public.subscriptions;
create policy "subscriptions_owner_select" on public.subscriptions for select using (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 5. Workout sessions — snapshot of what was lifted when a day is completed
--    (table already exists; make sure it's locked down and has an id default).
-- -----------------------------------------------------------------------------
alter table public.workout_sessions alter column id set default gen_random_uuid()::text;

-- The existing FK to workouts has no ON DELETE action, so deleting a workout
-- with saved history would fail. Keep the history; just unlink the workout.
do $$
declare c text;
begin
  select conname into c
    from pg_constraint
   where conrelid = 'public.workout_sessions'::regclass and contype = 'f'
     and conkey = array[(select attnum from pg_attribute
                          where attrelid = 'public.workout_sessions'::regclass and attname = 'workout_id')];
  if c is not null then
    execute format('alter table public.workout_sessions drop constraint %I', c);
  end if;
end $$;
alter table public.workout_sessions
  add constraint workout_sessions_workout_id_fkey
  foreign key (workout_id) references public.workouts(id) on delete set null;
alter table public.workout_sessions enable row level security;
drop policy if exists "workout_sessions_owner_all" on public.workout_sessions;
create policy "workout_sessions_owner_all" on public.workout_sessions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 6. Triggers
-- -----------------------------------------------------------------------------

-- 6a. Starting values: first non-null value of each tracked weight.
create or replace function public.exercises_set_starting_values()
returns trigger language plpgsql as $$
begin
  if new."oneRM"           is not null and new.starting_onerm   is null then new.starting_onerm   := new."oneRM";           end if;
  if new."sixRM"           is not null and new.starting_sixrm   is null then new.starting_sixrm   := new."sixRM";           end if;
  if new."threeRM"         is not null and new.starting_threerm is null then new.starting_threerm := new."threeRM";         end if;
  if new.same_weight_value is not null and new.starting_weight  is null then new.starting_weight  := new.same_weight_value; end if;
  return new;
end $$;

drop trigger if exists exercises_set_starting_values on public.exercises;
create trigger exercises_set_starting_values
  before insert or update on public.exercises
  for each row execute function public.exercises_set_starting_values();

-- 6b. History: one row per changed tracked weight.
create or replace function public.exercises_log_history()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new."oneRM" is not null and (tg_op = 'INSERT' or new."oneRM" is distinct from old."oneRM") then
    insert into lift_history (user_id, exercise_id, field, value) values (new.user_id, new.id, 'oneRM', new."oneRM");
  end if;
  if new."sixRM" is not null and (tg_op = 'INSERT' or new."sixRM" is distinct from old."sixRM") then
    insert into lift_history (user_id, exercise_id, field, value) values (new.user_id, new.id, 'sixRM', new."sixRM");
  end if;
  if new."threeRM" is not null and (tg_op = 'INSERT' or new."threeRM" is distinct from old."threeRM") then
    insert into lift_history (user_id, exercise_id, field, value) values (new.user_id, new.id, 'threeRM', new."threeRM");
  end if;
  if new.same_weight_value is not null and (tg_op = 'INSERT' or new.same_weight_value is distinct from old.same_weight_value) then
    insert into lift_history (user_id, exercise_id, field, value) values (new.user_id, new.id, 'weight', new.same_weight_value);
  end if;
  return null;
end $$;

drop trigger if exists exercises_log_history on public.exercises;
create trigger exercises_log_history
  after insert or update on public.exercises
  for each row execute function public.exercises_log_history();

-- 6c. profiles.lift_total stays correct no matter which client edits a 1RM.
--     Uses the big-3 picked in settings, falling back to exercise names.
create or replace function public.recompute_lift_total(uid uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  s jsonb;
  total numeric;
begin
  select coalesce(settings, '{}'::jsonb) into s from profiles where id = uid;
  select
      coalesce((select "oneRM" from exercises where user_id = uid and id = s #>> '{big3,bench}'),
               (select "oneRM" from exercises where user_id = uid and lower(trim(name)) in ('bench press', 'bench', 'barbell bench press', 'flat bench press') order by length(name) limit 1), 0)
    + coalesce((select "oneRM" from exercises where user_id = uid and id = s #>> '{big3,squat}'),
               (select "oneRM" from exercises where user_id = uid and lower(trim(name)) in ('squat', 'back squat', 'barbell squat') order by length(name) limit 1), 0)
    + coalesce((select "oneRM" from exercises where user_id = uid and id = s #>> '{big3,deadlift}'),
               (select "oneRM" from exercises where user_id = uid and lower(trim(name)) in ('deadlift', 'conventional deadlift') order by length(name) limit 1), 0)
  into total;
  update profiles set lift_total = round(total) where id = uid;
end $$;

create or replace function public.exercises_update_lift_total()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform recompute_lift_total(coalesce(new.user_id, old.user_id));
  return null;
end $$;

drop trigger if exists exercises_update_lift_total on public.exercises;
create trigger exercises_update_lift_total
  after insert or delete or update of "oneRM", name on public.exercises
  for each row execute function public.exercises_update_lift_total();

-- 6d. Deleting a custom format falls exercises/workouts back to their defaults
--     instead of leaving dangling ids. (The app also asks the user to pick a
--     replacement first; this is the safety net.)
create or replace function public.formats_cleanup_on_delete()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update exercises set format_id = null where user_id = old.user_id and format_id = old.id::text;
  update workouts w
     set format_overrides = (
       select coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
         from jsonb_each(w.format_overrides)
        where value #>> '{}' <> old.id::text)
   where w.user_id = old.user_id
     and exists (select 1 from jsonb_each(w.format_overrides) where value #>> '{}' = old.id::text);
  return old;
end $$;

drop trigger if exists formats_cleanup_on_delete on public.formats;
create trigger formats_cleanup_on_delete
  before delete on public.formats
  for each row execute function public.formats_cleanup_on_delete();

-- 6e. New sign-ups get a profile and a free-trial subscription row.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id) values (new.id) on conflict (id) do nothing;
  insert into subscriptions (user_id, status, trial_ends_at)
  values (new.id, 'trialing', now() + interval '14 days')
  on conflict (user_id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 7. Backfill existing data
-- -----------------------------------------------------------------------------

-- 7a. Legacy format templates (must match FORMAT_TEMPLATES in src/lib/formats.js)
create temporary table legacy_format_templates (
  legacy_key text primary key, name text, description text, basis text, sets jsonb, progression jsonb
) on commit drop;

insert into legacy_format_templates values
('topset', 'Top Set + Back-Off Sets',
 'Warm up, one heavy triple at 90%, two back-off sets of 6, then a volume set.', 'oneRM',
 '[{"reps":10,"pct":33,"kind":"warmup"},{"reps":10,"pct":56,"kind":"warmup"},{"reps":5,"pct":79,"kind":"warmup"},
   {"reps":3,"pct":90,"kind":"top"},{"reps":6,"pct":82,"kind":"backoff"},{"reps":6,"pct":82,"kind":"backoff"},
   {"reps":"8-10","pct":75,"kind":"backoff"}]',
 '{"tip":"If the top triple moves fast, retest or add 5 lbs to your 1RM.","increment":5}'),
('bench_reverse', 'Bench 3x6-8', '3 warm-ups, then 3 straight sets of 6-8 at your 6RM.', 'sixRM',
 '[{"reps":5,"pct":30,"kind":"warmup"},{"reps":5,"pct":50,"kind":"warmup"},{"reps":3,"pct":70,"kind":"warmup"},
   {"reps":"6-8","pct":100,"kind":"work"},{"reps":"6-8","pct":100,"kind":"work"},{"reps":"6-8","pct":100,"kind":"work"}]',
 '{"tip":"If you reach 8 reps on all 3 working sets, add 5 lbs to your 6RM.","increment":5}'),
('bench_threes', 'Bench 3x3-5', '3 warm-ups, then 3 straight sets of 3-5 at your 3RM.', 'threeRM',
 '[{"reps":5,"pct":40,"kind":"warmup"},{"reps":3,"pct":60,"kind":"warmup"},{"reps":1,"pct":80,"kind":"warmup"},
   {"reps":"3-5","pct":100,"kind":"work"},{"reps":"3-5","pct":100,"kind":"work"},{"reps":"3-5","pct":100,"kind":"work"}]',
 '{"tip":"If you reach 5 reps on all 3 working sets, add 5 lbs to your 3RM.","increment":5}'),
('tensetslight', 'UFpwrLifter (Light)', 'A lighter version of the UFpwrLifter ramp for recovery weeks.', 'oneRM',
 '[{"reps":10,"pct":5,"kind":"warmup"},{"reps":10,"pct":10,"kind":"warmup"},{"reps":5,"pct":33,"kind":"warmup"},
   {"reps":3,"pct":60,"kind":"work"},{"reps":1,"pct":85,"kind":"work"},{"reps":1,"pct":96,"kind":"top"},
   {"reps":1,"pct":85,"kind":"backoff"},{"reps":1,"pct":85,"kind":"backoff"},{"reps":3,"pct":60,"kind":"backoff"},
   {"reps":5,"pct":33,"kind":"backoff"}]',
 '{"tip":"Use this on lighter weeks; progress on your main format.","increment":0}');

-- 7b. Custom formats for exercises using a legacy type (e.g. Squat = topset)
insert into public.formats (user_id, name, description, basis, sets, progression, legacy_key)
select distinct e.user_id, t.name, t.description, t.basis, t.sets, t.progression, t.legacy_key
  from public.exercises e
  join legacy_format_templates t on t.legacy_key = e.type
 where not e.bodyweight and not e.same_weight and e.format_id is null
on conflict (user_id, legacy_key) where legacy_key is not null do nothing;

-- 7c. Custom formats for workouts using a bench variant
insert into public.formats (user_id, name, description, basis, sets, progression, legacy_key)
select distinct w.user_id, t.name, t.description, t.basis, t.sets, t.progression, t.legacy_key
  from public.workouts w
  join legacy_format_templates t
    on t.legacy_key = case w.bench_variant when 'reverse' then 'bench_reverse' when 'threes' then 'bench_threes' end
 where exists (
   select 1 from public.exercises e
    where e.user_id = w.user_id and e.id = any (w."exerciseIds")
      and lower(e.name) like '%bench press%' and not e.bodyweight and not e.same_weight)
on conflict (user_id, legacy_key) where legacy_key is not null do nothing;

-- 7d. exercises.format_id
update public.exercises e
   set format_id = case
     when e.bodyweight  then 'bodyweight'
     when e.same_weight then 'standard'
     when e.type = 'reverse' then 'reverse'
     when e.type in ('topset', 'tensetslight') then
       (select f.id::text from public.formats f where f.user_id = e.user_id and f.legacy_key = e.type)
     else 'tensets'
   end
 where e.format_id is null;

-- 7e. workouts.format_overrides from bench_variant
update public.workouts w
   set format_overrides = sub.overrides
  from (
    select w2.id, jsonb_object_agg(e.id, f.id::text) as overrides
      from public.workouts w2
      join public.exercises e
        on e.user_id = w2.user_id and e.id = any (w2."exerciseIds")
       and lower(e.name) like '%bench press%' and not e.bodyweight and not e.same_weight
      join public.formats f
        on f.user_id = w2.user_id
       and f.legacy_key = case w2.bench_variant when 'reverse' then 'bench_reverse' when 'threes' then 'bench_threes' end
     group by w2.id
  ) sub
 where w.id = sub.id and w.format_overrides = '{}'::jsonb;

-- 7f. Starting values for the new columns + a first history point for every tracked weight
update public.exercises set starting_threerm = "threeRM"         where starting_threerm is null and "threeRM" is not null;
update public.exercises set starting_weight  = same_weight_value where starting_weight  is null and same_weight_value is not null;

-- One statement so the NOT EXISTS guard sees the pre-backfill state (idempotent on re-run).
-- Dates (mirror of backfillHistory() in src/lib/accountMigration.js):
--   start point   = exercise created_at, else the account's creation date
--   current point = updated_at if it's after the start, else now()
--   (never the same instant, so progress charts span real time)
insert into public.lift_history (user_id, exercise_id, field, value, recorded_at)
select e.user_id, e.id, v.field, v.value, v.at
  from public.exercises e
  left join auth.users u on u.id = e.user_id
 cross join lateral (select coalesce(e.created_at, u.created_at, now()) as start_at) s
 cross join lateral (select case when e.updated_at > s.start_at then e.updated_at else now() end as current_at) c
 cross join lateral (values
   -- starting points (only when different from today's value)
   ('oneRM',   e.starting_onerm,    s.start_at, e."oneRM"           is distinct from e.starting_onerm),
   ('sixRM',   e.starting_sixrm,    s.start_at, e."sixRM"           is distinct from e.starting_sixrm),
   ('threeRM', e.starting_threerm,  s.start_at, e."threeRM"         is distinct from e.starting_threerm),
   ('weight',  e.starting_weight,   s.start_at, e.same_weight_value is distinct from e.starting_weight),
   -- current values
   ('oneRM',   e."oneRM",           c.current_at, true),
   ('sixRM',   e."sixRM",           c.current_at, true),
   ('threeRM', e."threeRM",         c.current_at, true),
   ('weight',  e.same_weight_value, c.current_at, true)
 ) v(field, value, at, include)
 where v.include and v.value is not null
   and not exists (select 1 from public.lift_history h where h.exercise_id = e.id);

-- 7g. Settings: pin the big 3 and mark existing users as onboarded (skips the welcome wizard)
update public.profiles p
   set settings = p.settings
     || jsonb_build_object('onboardedAt', to_jsonb(now()))
     || jsonb_build_object('big3', coalesce(p.settings -> 'big3', '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object(
          'bench',    (select id from public.exercises where user_id = p.id and lower(trim(name)) in ('bench press', 'bench', 'barbell bench press', 'flat bench press') order by length(name) limit 1),
          'squat',    (select id from public.exercises where user_id = p.id and lower(trim(name)) in ('squat', 'back squat', 'barbell squat') order by length(name) limit 1),
          'deadlift', (select id from public.exercises where user_id = p.id and lower(trim(name)) in ('deadlift', 'conventional deadlift') order by length(name) limit 1)
        )))
 where not (p.settings ? 'onboardedAt')
   and exists (select 1 from public.exercises e where e.user_id = p.id);

-- 7h. Subscriptions for existing users: a 30-day grace trial from launch.
--     (Change the interval, or set status = 'lifetime' to grandfather people.)
insert into public.subscriptions (user_id, status, trial_ends_at)
select u.id, 'trialing', now() + interval '30 days' from auth.users u
on conflict (user_id) do nothing;

-- 7i. Owner comp: the app owner's account never hits the paywall.
update public.subscriptions set status = 'lifetime', updated_at = now()
 where user_id = '044f4afc-0137-49d6-9177-0b91d6d8f2ea';

-- 7j. Recompute lift totals with the new logic
select public.recompute_lift_total(id) from public.profiles;

commit;
