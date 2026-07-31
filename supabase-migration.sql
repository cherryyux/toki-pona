-- Run this once in the Supabase SQL Editor (Dashboard → SQL Editor → New query).
--
-- Admin status lives in auth.users.raw_app_meta_data ("app_metadata"), never
-- in user_metadata: user_metadata is client-settable at signup, so anyone
-- could set is_admin: true on themselves if policies trusted it.
-- app_metadata can only be changed here, from the SQL editor/dashboard.

-- Public read, admin-only write on existing content tables
alter table public.words enable row level security;
alter table public.sentences enable row level security;
alter table public.rules enable row level security;

create policy "public read words" on public.words for select using (true);
create policy "admin write words" on public.words for insert with check ((auth.jwt() -> 'app_metadata' ->> 'is_admin')::boolean = true);
create policy "admin update words" on public.words for update using ((auth.jwt() -> 'app_metadata' ->> 'is_admin')::boolean = true);
create policy "admin delete words" on public.words for delete using ((auth.jwt() -> 'app_metadata' ->> 'is_admin')::boolean = true);

create policy "public read sentences" on public.sentences for select using (true);
create policy "admin write sentences" on public.sentences for insert with check ((auth.jwt() -> 'app_metadata' ->> 'is_admin')::boolean = true);
create policy "admin update sentences" on public.sentences for update using ((auth.jwt() -> 'app_metadata' ->> 'is_admin')::boolean = true);
create policy "admin delete sentences" on public.sentences for delete using ((auth.jwt() -> 'app_metadata' ->> 'is_admin')::boolean = true);

create policy "public read rules" on public.rules for select using (true);
create policy "admin write rules" on public.rules for insert with check ((auth.jwt() -> 'app_metadata' ->> 'is_admin')::boolean = true);
create policy "admin update rules" on public.rules for update using ((auth.jwt() -> 'app_metadata' ->> 'is_admin')::boolean = true);
create policy "admin delete rules" on public.rules for delete using ((auth.jwt() -> 'app_metadata' ->> 'is_admin')::boolean = true);

-- Per-user progress tracking (every logged-in user gets their own progress
-- rows, regardless of admin status)
create table public.progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  card_type text not null check (card_type in ('word','sentence','rule')),
  card_id uuid not null,
  status text not null check (status in ('known','learning')),
  updated_at timestamptz not null default now(),
  unique (user_id, card_type, card_id)
);

alter table public.progress enable row level security;

create policy "select own progress" on public.progress for select using (auth.uid() = user_id);
create policy "insert own progress" on public.progress for insert with check (auth.uid() = user_id);
create policy "update own progress" on public.progress for update using (auth.uid() = user_id);
create policy "delete own progress" on public.progress for delete using (auth.uid() = user_id);

-- ── Granting yourself admin ──────────────────────────────────────────────
-- 1. Sign up for your own account through the app's new signup form first.
-- 2. Then run this (swap in your email) to flip your account's app_metadata:
--
-- update auth.users
-- set raw_app_meta_data = raw_app_meta_data || '{"is_admin": true}'::jsonb
-- where email = 'your-email@example.com';
--
-- 3. Log out and back in afterward so the client picks up a fresh JWT
--    containing the updated app_metadata.

-- ── Also check ────────────────────────────────────────────────────────────
-- Authentication → Providers → Email in the Supabase dashboard: if
-- "Confirm email" is on, new users must click an email link before they can
-- log in. Worth turning off for this small app to avoid signup friction.

-- ── Chapters ──────────────────────────────────────────────────────────────
-- Lets content be grouped into chapters so learners can study a subset.
-- Existing rows default to chapter 1; admin can re-assign via edit.
alter table public.words add column chapter integer not null default 1;
alter table public.sentences add column chapter integer not null default 1;
alter table public.rules add column chapter integer not null default 1;
