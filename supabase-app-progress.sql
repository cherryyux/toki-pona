-- Learning app (/app/) progress: one row per user with the whole progress object.
-- Run once in the Supabase SQL Editor of the toki pona project.
create table if not exists public.app_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.app_progress enable row level security;

create policy "select own app progress" on public.app_progress
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "insert own app progress" on public.app_progress
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "update own app progress" on public.app_progress
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update on public.app_progress to authenticated;
