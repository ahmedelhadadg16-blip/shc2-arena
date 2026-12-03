-- SHC2 Arena — database setup. Paste into Supabase → SQL Editor → Run (safe to run again).

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default 'Player',
  role text not null default 'player' check (role in ('head','admin','player')),
  steam text,
  created_at timestamptz not null default now()
);

create table if not exists public.content (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.drafts (
  id text primary key,
  version int not null default 1,
  status text not null default 'lobby',
  state jsonb not null,
  secrets jsonb not null,
  updated_at timestamptz not null default now()
);
create index if not exists drafts_updated on public.drafts (updated_at desc);

create table if not exists public.tournaments (
  id text primary key,
  owner uuid,
  official boolean not null default false,
  deleted boolean not null default false,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.sets (
  code text primary key,
  data jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.rolls (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null,
  data jsonb not null,
  by_name text
);

-- Row level security: the public may READ maps/content, tournaments and sets.
-- Every change goes through the server function (service role), which checks the rules.
alter table public.profiles enable row level security;
alter table public.content enable row level security;
alter table public.drafts enable row level security;
alter table public.tournaments enable row level security;
alter table public.sets enable row level security;
alter table public.rolls enable row level security;

drop policy if exists "read profiles" on public.profiles;
create policy "read profiles" on public.profiles for select using (true);
drop policy if exists "rename myself" on public.profiles;
create policy "rename myself" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id and role = (select p.role from public.profiles p where p.id = auth.uid()));

drop policy if exists "read content" on public.content;
create policy "read content" on public.content for select using (true);
drop policy if exists "read tournaments" on public.tournaments;
create policy "read tournaments" on public.tournaments for select using (not deleted);
drop policy if exists "read sets" on public.sets;
create policy "read sets" on public.sets for select using (true);
-- drafts and rolls: no public policy at all (only the server function reads them)

-- New account → profile. The very first account becomes the head admin.
create or replace function public.on_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles (id, name, role, steam)
  values (
    new.id,
    coalesce(meta->>'steam_name', meta->'custom_claims'->>'global_name', meta->>'full_name', meta->>'name', split_part(new.email, '@', 1), 'Player'),
    case when exists (select 1 from public.profiles where role = 'head') then 'player' else 'head' end,
    meta->>'steam_url'
  ) on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.on_new_user();

-- Storage for map photos and files: everyone can download, only admins can upload.
insert into storage.buckets (id, name, public) values ('maps', 'maps', true) on conflict (id) do nothing;
drop policy if exists "maps public read" on storage.objects;
create policy "maps public read" on storage.objects for select using (bucket_id = 'maps');
drop policy if exists "maps admin write" on storage.objects;
create policy "maps admin write" on storage.objects for insert to authenticated
  with check (bucket_id = 'maps' and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('head','admin')));
drop policy if exists "maps admin update" on storage.objects;
create policy "maps admin update" on storage.objects for update to authenticated
  using (bucket_id = 'maps' and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('head','admin')));

-- Table privileges (this project does not grant API access to new tables automatically)
grant usage on schema public to anon, authenticated, service_role;
grant select on public.profiles, public.content, public.tournaments, public.sets to anon, authenticated;
grant update (name) on public.profiles to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
