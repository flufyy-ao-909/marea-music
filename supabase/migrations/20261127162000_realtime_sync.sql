-- Publish the account tables so open devices refresh without a reload.
do $$
declare
  target text;
begin
  foreach target in array array[
    'playlists',
    'playlist_tracks',
    'playlist_members',
    'library_likes',
    'library_saved',
    'stories',
    'messages',
    'feed_posts',
    'feed_likes'
  ]
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', target);
    exception
      when duplicate_object then null;
      when undefined_object then null;
    end;
  end loop;
end $$;

-- Realtime evaluates RLS on each change; full identity is required for deletes.
alter table public.playlists replica identity full;
alter table public.playlist_tracks replica identity full;
alter table public.playlist_members replica identity full;
alter table public.library_likes replica identity full;
alter table public.library_saved replica identity full;
alter table public.stories replica identity full;
alter table public.messages replica identity full;
alter table public.feed_posts replica identity full;
alter table public.feed_likes replica identity full;

notify pgrst, 'reload schema';
