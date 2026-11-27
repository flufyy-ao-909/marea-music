-- Liked songs and saved albums/artists, now account backed.
create table public.library_likes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  track_id text not null,
  track jsonb not null,
  liked_at timestamptz not null default now(),
  primary key (user_id, track_id)
);

create table public.library_saved (
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('albums', 'artists', 'playlists')),
  item_id text not null,
  title text not null default '',
  subtitle text not null default '',
  cover_url text not null default '',
  saved_at timestamptz not null default now(),
  primary key (user_id, kind, item_id)
);

alter table public.library_likes enable row level security;
alter table public.library_saved enable row level security;

create policy "users read their likes"
  on public.library_likes for select to authenticated using (user_id = auth.uid());
create policy "users add their likes"
  on public.library_likes for insert to authenticated with check (user_id = auth.uid());
create policy "users remove their likes"
  on public.library_likes for delete to authenticated using (user_id = auth.uid());

create policy "users read their saved items"
  on public.library_saved for select to authenticated using (user_id = auth.uid());
create policy "users add their saved items"
  on public.library_saved for insert to authenticated with check (user_id = auth.uid());
create policy "users update their saved items"
  on public.library_saved for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "users remove their saved items"
  on public.library_saved for delete to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.library_likes, public.library_saved to authenticated;

create index library_likes_user_idx on public.library_likes (user_id, liked_at desc);
create index library_saved_user_idx on public.library_saved (user_id, kind, saved_at desc);

-- Short status line on the profile.
alter table public.profiles
  add column if not exists status text not null default '';
alter table public.profiles
  drop constraint if exists profiles_status_length;
alter table public.profiles
  add constraint profiles_status_length check (char_length(status) <= 80);

-- Public bucket for profile pictures and banners. Each user writes only inside
-- their own folder, named after their id.
insert into storage.buckets (id, name, public)
values ('profile', 'profile', true)
on conflict (id) do nothing;

drop policy if exists "profile images are public" on storage.objects;
create policy "profile images are public"
  on storage.objects for select using (bucket_id = 'profile');

drop policy if exists "users upload their own profile images" on storage.objects;
create policy "users upload their own profile images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'profile' and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "users replace their own profile images" on storage.objects;
create policy "users replace their own profile images"
  on storage.objects for update to authenticated
  using (bucket_id = 'profile' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "users delete their own profile images" on storage.objects;
create policy "users delete their own profile images"
  on storage.objects for delete to authenticated
  using (bucket_id = 'profile' and (storage.foldername(name))[1] = auth.uid()::text);

notify pgrst, 'reload schema';
