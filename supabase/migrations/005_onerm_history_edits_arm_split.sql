-- =============================================================================
-- 005 — Edit 1RM history from the app + split "Arms" into Biceps / Triceps
--
-- ADDITIVE and safe to run any time, before or after deploying the code that
-- uses it. Every statement is safe to re-run (the Supabase SQL editor may run
-- them one at a time).
--
-- Until it runs: 1RM changes are still logged automatically (the
-- exercises_log_history trigger is security definer), and deleting history
-- rows already works. Adding a back-dated 1RM or editing an entry's date/value
-- shows "Editing 1RM history needs database update 005".
-- =============================================================================

-- 1. Let people add and edit their own history rows (select + delete already
--    exist from 001). The row must belong to them AND point at one of their
--    own exercises.
drop policy if exists "lift_history_owner_insert" on public.lift_history;
create policy "lift_history_owner_insert" on public.lift_history
  for insert
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.exercises e where e.id = exercise_id and e.user_id = auth.uid())
  );

drop policy if exists "lift_history_owner_update" on public.lift_history;
create policy "lift_history_owner_update" on public.lift_history
  for update
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.exercises e where e.id = exercise_id and e.user_id = auth.uid())
  );

-- 2. Arms -> Biceps / Triceps. Same rule the app uses for any "Arms" it still
--    sees: triceps movements by name, everything else (curls etc.) is Biceps.
update public.exercises
set category = case
  when name ~* '(tricep|skull|push ?-?down|dip|close.?grip|kickback|overhead.*extension|french press|jm press)' then 'Triceps'
  else 'Biceps'
end
where category = 'Arms';
