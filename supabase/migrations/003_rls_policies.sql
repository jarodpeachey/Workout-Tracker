-- =============================================================================
-- 003 — Row Level Security for every table the app uses
--
-- With RLS on, a table with no matching policy blocks ALL reads/writes from the
-- app (anon/authenticated keys). This guarantees each signed-in user can reach
-- exactly their own rows. Safe to run any time, any number of times, and safe
-- alongside policies you already have (policies are OR'ed together).
--
-- Server-side code (Netlify functions) uses the service role key, which
-- bypasses RLS, so billing and account deletion keep working.
-- =============================================================================

-- Core tables: owner = user_id
do $$
declare t text;
begin
  foreach t in array array['exercises', 'workouts', 'schedules', 'formats', 'workout_sessions', 'workout_exercises']
  loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I enable row level security', t);
      execute format('drop policy if exists "p1k_owner_all" on public.%I', t);
      execute format(
        'create policy "p1k_owner_all" on public.%I for all to authenticated
           using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    end if;
  end loop;
end $$;

-- Profiles: owner = id. Users read/create/update their own profile.
alter table public.profiles enable row level security;
drop policy if exists "p1k_profile_select" on public.profiles;
create policy "p1k_profile_select" on public.profiles for select to authenticated using ((select auth.uid()) = id);
drop policy if exists "p1k_profile_insert" on public.profiles;
create policy "p1k_profile_insert" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
drop policy if exists "p1k_profile_update" on public.profiles;
create policy "p1k_profile_update" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Weight history: written only by the database trigger; users read/delete their own
alter table public.lift_history enable row level security;
drop policy if exists "p1k_history_select" on public.lift_history;
create policy "p1k_history_select" on public.lift_history for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "p1k_history_delete" on public.lift_history;
create policy "p1k_history_delete" on public.lift_history for delete to authenticated using ((select auth.uid()) = user_id);

-- Subscriptions: users can only READ their own; only the Stripe webhook
-- (service role) writes, so nobody can grant themselves access.
alter table public.subscriptions enable row level security;
drop policy if exists "p1k_subscription_select" on public.subscriptions;
create policy "p1k_subscription_select" on public.subscriptions for select to authenticated using ((select auth.uid()) = user_id);

-- Report: every public table, whether RLS is on, and its policies.
-- Any row showing rls_on = true with "NO POLICIES" is blocked for the app.
select c.relname as table_name,
       c.relrowsecurity as rls_on,
       coalesce(string_agg(p.polname || ' (' ||
         case p.polcmd when '*' then 'all' when 'r' then 'select' when 'a' then 'insert' when 'w' then 'update' when 'd' then 'delete' end
         || ')', ', ' order by p.polname), 'NO POLICIES') as policies
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  left join pg_policy p on p.polrelid = c.oid
 where n.nspname = 'public' and c.relkind = 'r'
 group by c.relname, c.relrowsecurity
 order by c.relname;
