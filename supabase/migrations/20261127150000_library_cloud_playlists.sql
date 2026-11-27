-- Personal library playlists now live in the cloud next to the shared ones.
alter table public.playlists
  add column if not exists kind text not null default 'personal'
  check (kind in ('personal', 'shared'));

-- Every playlist created before this migration came from the "Compartidas" tab.
update public.playlists set kind = 'shared' where kind = 'personal';

create index if not exists playlists_owner_kind_idx on public.playlists (owner_id, kind);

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

notify pgrst, 'reload schema';
