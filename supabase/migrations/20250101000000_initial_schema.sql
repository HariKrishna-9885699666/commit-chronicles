-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- Repositories table
create table if not exists repositories (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  owner text not null,
  url text not null,
  created_at timestamptz default now()
);

-- Analysis Snapshots
create table if not exists analysis_snapshots (
  id uuid primary key default uuid_generate_v4(),
  repo_id uuid references repositories(id) on delete cascade,
  era_data jsonb not null,
  commit_summary jsonb,
  generated_story text,
  version int not null,
  created_at timestamptz default now()
);

-- Fetch Jobs
create table if not exists fetch_jobs (
  id uuid primary key default uuid_generate_v4(),
  repo_id uuid references repositories(id),
  user_id uuid references auth.users(id),
  status text check (status in ('queued','running','completed','failed')),
  started_at timestamptz,
  finished_at timestamptz,
  error text
);

-- Storage bucket for avatars
insert into storage.buckets (id, name)
values ('avatars', 'avatars')
on conflict (id) do nothing;

create policy "Avatar images are publicly accessible."
  on storage.objects for select
  using ( bucket_id = 'avatars' );

create policy "Anyone can upload an avatar."
  on storage.objects for insert
  with check ( bucket_id = 'avatars' );
