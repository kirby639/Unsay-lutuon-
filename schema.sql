-- Run this once in Supabase: SQL Editor > New query > paste > Run

create table if not exists saved_recipes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  recipe jsonb not null,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table if not exists search_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  ingredients text not null,
  recipes jsonb not null,
  created_at timestamptz not null default now()
);

-- Shared cache of deterministic ML results (server-writable only via service role key)
create table if not exists recipe_cache (
  cache_key text primary key,
  recipes jsonb not null,
  created_at timestamptz not null default now()
);

alter table saved_recipes enable row level security;
alter table search_history enable row level security;
alter table recipe_cache enable row level security;

drop policy if exists "own saved select" on saved_recipes;
create policy "own saved select" on saved_recipes for select using (auth.uid() = user_id);
drop policy if exists "own saved insert" on saved_recipes;
create policy "own saved insert" on saved_recipes for insert with check (auth.uid() = user_id);
drop policy if exists "own saved delete" on saved_recipes;
create policy "own saved delete" on saved_recipes for delete using (auth.uid() = user_id);

drop policy if exists "own history select" on search_history;
create policy "own history select" on search_history for select using (auth.uid() = user_id);
drop policy if exists "own history insert" on search_history;
create policy "own history insert" on search_history for insert with check (auth.uid() = user_id);

-- Public users can never insert or update recipe_cache; server writes use SUPABASE_SERVICE_ROLE_KEY.
drop policy if exists "cache insert" on recipe_cache;
drop policy if exists "cache update" on recipe_cache;
drop policy if exists "cache read" on recipe_cache;
create policy "cache read" on recipe_cache for select using (true);
