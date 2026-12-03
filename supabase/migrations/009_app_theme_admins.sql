-- =============================================================================
-- 009 — Theme studio: app-wide theme overrides, editable only by app admins
--
-- app_admins: who may change app-wide settings. Users can only see their own
--   row (so the app can tell if you're an admin). There are NO insert/update
--   policies: admins are added only here, in the SQL editor, e.g.
--     insert into public.app_admins (user_id)
--     select id from auth.users where email = '<your email>'
--     on conflict do nothing;
-- app_theme: one row (id = 1) of token overrides (see src/theme/tokens.js).
--   Everyone (signed in or not) reads it; only app admins can write it.
--
-- ADDITIVE and safe to run any time, before or after deploying; safe to re-run.
-- Until it runs, the app uses the defaults and the Theme studio stays hidden.
-- =============================================================================

create table if not exists public.app_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.app_admins enable row level security;
drop policy if exists "p1k_admins_read_own" on public.app_admins;
create policy "p1k_admins_read_own" on public.app_admins
  for select to authenticated using ((select auth.uid()) = user_id);
grant select on public.app_admins to authenticated;

create or replace function public.is_app_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.app_admins where user_id = auth.uid());
$$;
revoke all on function public.is_app_admin() from public;
grant execute on function public.is_app_admin() to authenticated;

create table if not exists public.app_theme (
  id int primary key default 1 check (id = 1),
  tokens jsonb not null default '{}'::jsonb check (jsonb_typeof(tokens) = 'object'),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
insert into public.app_theme (id) values (1) on conflict (id) do nothing;

alter table public.app_theme enable row level security;
drop policy if exists "p1k_theme_read" on public.app_theme;
create policy "p1k_theme_read" on public.app_theme
  for select to anon, authenticated using (true);
drop policy if exists "p1k_theme_admin_insert" on public.app_theme;
create policy "p1k_theme_admin_insert" on public.app_theme
  for insert to authenticated with check ((select public.is_app_admin()));
drop policy if exists "p1k_theme_admin_update" on public.app_theme;
create policy "p1k_theme_admin_update" on public.app_theme
  for update to authenticated using ((select public.is_app_admin())) with check ((select public.is_app_admin()));
grant select on public.app_theme to anon, authenticated;
grant insert, update on public.app_theme to authenticated;
