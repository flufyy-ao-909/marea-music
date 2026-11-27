-- Table privileges for the API roles. Supabase normally installs these through
-- default privileges; this project did not, so grant them explicitly.
grant usage on schema public to anon, authenticated;

grant select, insert, update, delete
  on public.profiles, public.playlists, public.playlist_members, public.playlist_tracks
  to authenticated;

grant select
  on public.playlist_overview, public.playlist_member_overview
  to authenticated;

grant execute
  on function public.can_read_playlist(uuid),
              public.can_edit_playlist(uuid),
              public.share_playlist(uuid, text, text),
              public.remove_playlist_member(uuid, uuid)
  to authenticated;

-- Let PostgREST pick up the new relations immediately.
notify pgrst, 'reload schema';
