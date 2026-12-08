-- =============================================================================
-- 011 — Cycles (two or more exercises done back to back, round after round)
--
-- A cycle is made on the Exercises tab (Cycles) and goes into a workout like an
-- exercise: its id sits in workouts."exerciseIds" next to exercise ids.
--
-- members: [{ "exercise_id": "<exercise id>", "weight": 25, "reps": "12" }, ...]
--   in order. Each exercise keeps its own weight here, for this cycle only (it
--   never changes the exercise or adds a variation to it); every round uses the
--   same weight.
-- rounds:       how many times through the cycle
-- rest_between: seconds of rest between one exercise and the next in a round
-- rest_after:   seconds of rest after each round
--
-- ADDITIVE and safe to run any time, before or after deploying; safe to re-run.
-- Until it runs, the Cycles tab explains it needs this update.
-- =============================================================================

create table if not exists public.cycles (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 60),
  members      jsonb not null default '[]'::jsonb check (jsonb_typeof(members) = 'array' and jsonb_array_length(members) <= 8),
  rounds       smallint not null default 3 check (rounds between 1 and 20),
  rest_between integer not null default 0 check (rest_between between 0 and 600),
  rest_after   integer not null default 90 check (rest_after between 0 and 900),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz
);
create index if not exists cycles_user_id_idx on public.cycles (user_id);

-- Each user reaches only their own cycles (same rule as exercises and workouts)
alter table public.cycles enable row level security;
drop policy if exists "p1k_owner_all" on public.cycles;
create policy "p1k_owner_all" on public.cycles for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.cycles to authenticated;
