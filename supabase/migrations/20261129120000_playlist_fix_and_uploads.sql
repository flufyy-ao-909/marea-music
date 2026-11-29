-- Playlist creation fix + community music uploads.

-- ---------------------------------------------------------------------------
-- Playlist creation
-- ---------------------------------------------------------------------------
-- Creating a playlist needs INSERT on the table plus SELECT of the new row, and
-- the API reads it back through the view. If any of those grants, the `kind`
-- column or the schema cache went missing, the button did nothing; re-assert all
-- of them here so the migration repairs existing databases.
grant usage on schema public to anon, authenticated;

grant select, insert, update, delete
  on public.playlists, public.playlist_tracks, public.playlist_members
  to authenticated;

alter table public.playlists
  add column if not exists kind text not null default 'personal';

do $$
begin
  alter table public.playlists
    add constraint playlists_kind_check check (kind in ('personal', 'shared'));
exception
  when duplicate_object then null;
end
$$;

create index if not exists playlists_owner_kind_idx on public.playlists (owner_id, kind);

drop policy if exists "create your own playlists" on public.playlists;
create policy "create your own playlists"
  on public.playlists for insert to authenticated with check (owner_id = auth.uid());

drop policy if exists "read playlists you own, share or that are public" on public.playlists;
create policy "read playlists you own, share or that are public"
  on public.playlists for select to authenticated using (public.can_read_playlist(id));

drop policy if exists "owners update their playlists" on public.playlists;
create policy "owners update their playlists"
  on public.playlists for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "owners delete their playlists" on public.playlists;
create policy "owners delete their playlists"
  on public.playlists for delete to authenticated using (owner_id = auth.uid());

create or replace view public.playlist_overview
with (security_invoker = true) as
select
  pl.id,
  pl.title,
  pl.description,
  pl.is_public,
  pl.owner_id,
  pl.created_at,
  pl.updated_at,
  p.username as owner_username,
  p.display_name as owner_name,
  p.avatar_url as owner_avatar,
  (pl.owner_id = auth.uid()) as is_owner,
  (select m.role from public.playlist_members m
    where m.playlist_id = pl.id and m.user_id = auth.uid()) as my_role,
  (select count(*)::int from public.playlist_tracks t where t.playlist_id = pl.id) as track_count,
  (select count(*)::int from public.playlist_members m where m.playlist_id = pl.id) as member_count,
  (select t.track ->> 'coverUrl' from public.playlist_tracks t
    where t.playlist_id = pl.id and coalesce(t.track ->> 'coverUrl', '') <> ''
    order by t.position limit 1) as cover_url,
  public.is_admin() as viewer_is_admin,
  pl.kind
from public.playlists pl
join public.profiles p on p.id = pl.owner_id;

grant select on public.playlist_overview to authenticated;

-- ---------------------------------------------------------------------------
-- Community uploads ("Subidas")
-- ---------------------------------------------------------------------------
create table if not exists public.music_uploads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  artist text not null default '' check (char_length(artist) <= 120),
  genre text not null default '' check (char_length(genre) <= 40),
  audio_path text not null,
  cover_path text,
  duration_ms integer not null default 0 check (duration_ms >= 0),
  plays integer not null default 0 check (plays >= 0),
  created_at timestamptz not null default now()
);

create index if not exists music_uploads_created_idx
  on public.music_uploads (created_at desc);
create index if not exists music_uploads_user_idx on public.music_uploads (user_id);

alter table public.music_uploads enable row level security;

drop policy if exists "everyone reads uploads" on public.music_uploads;
create policy "everyone reads uploads"
  on public.music_uploads for select to authenticated using (true);

drop policy if exists "users publish their own uploads" on public.music_uploads;
create policy "users publish their own uploads"
  on public.music_uploads for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "users remove their own uploads" on public.music_uploads;
create policy "users remove their own uploads"
  on public.music_uploads for delete to authenticated using (user_id = auth.uid());

create or replace view public.music_upload_overview
with (security_invoker = true) as
select
  u.id,
  u.user_id,
  u.title,
  u.artist,
  u.genre,
  u.audio_path,
  u.cover_path,
  u.duration_ms,
  u.plays,
  u.created_at,
  p.username,
  p.display_name,
  p.avatar_url
from public.music_uploads u
join public.profiles p on p.id = u.user_id;

grant select on public.music_upload_overview to authenticated;

-- Play counts are written by a definer function so listeners never need UPDATE.
create or replace function public.bump_upload_plays(p_upload uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.music_uploads set plays = plays + 1 where id = p_upload;
$$;

revoke all on function public.bump_upload_plays(uuid) from public, anon;
grant execute on function public.bump_upload_plays(uuid) to authenticated;

-- Storage: one public bucket, files scoped to the owner's folder.
insert into storage.buckets (id, name, public)
values ('uploads', 'uploads', true)
on conflict (id) do nothing;

drop policy if exists "uploads are readable" on storage.objects;
create policy "uploads are readable"
  on storage.objects for select using (bucket_id = 'uploads');

drop policy if exists "users upload their own files" on storage.objects;
create policy "users upload their own files"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'uploads'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "users delete their own files" on storage.objects;
create policy "users delete their own files"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'uploads'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

notify pgrst, 'reload schema';
