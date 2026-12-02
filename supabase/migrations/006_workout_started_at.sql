-- =============================================================================
-- 006 — Workout timing
--
-- schedules.started_at: when the first set of the day's workout was checked off
-- (or live view started). With the existing completed_at it gives how long the
-- workout took (Progress -> Time training, the day view, workout history).
--
-- ADDITIVE and safe to run any time, before or after deploying the code that
-- uses it; safe to re-run. Until it runs, the start time is kept on the device
-- it was recorded on, so times only show there.
-- =============================================================================

alter table public.schedules add column if not exists started_at timestamptz;
