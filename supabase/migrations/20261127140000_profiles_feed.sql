-- Profile customization and the community feed.

alter table public.profiles
  add column if not exists bio text not null default '',
  add column if not exists accent text not null default '#c9dd93',
  add column if not exists banner_url text;

alter table public.profiles
  drop constraint if exists profiles_bio_length;
alter table public.profiles
  add constraint profiles_bio_length check (char_length(bio) <= 280);

-- ---------------------------------------------------------------------------
-- Feed
-- ---------------------------------------------------------------------------
create table public.feed_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null default '',
  playlist_id uuid references public.playlists (id) on delete set null,
  track jsonb,
  created_at timestamptz not null default now(),
  constraint feed_posts_body_length check (char_length(body) <= 500),
  constraint feed_posts_not_empty check (char_length(btrim(body)) > 0 or playlist_id is not null)
);

create table public.feed_likes (
  post_id uuid not null references public.feed_posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create index feed_posts_recent_idx on public.feed_posts (created_at desc);
create index feed_likes_user_idx on public.feed_likes (user_id);

alter table public.feed_posts enable row level security;
alter table public.feed_likes enable row level security;

create policy "feed is readable by signed in users"
  on public.feed_posts for select to authenticated using (true);

create policy "users publish their own posts"
  on public.feed_posts for insert to authenticated with check (user_id = auth.uid());

create policy "authors edit their posts"
  on public.feed_posts for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "authors or admins delete posts"
  on public.feed_posts for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy "likes are readable"
  on public.feed_likes for select to authenticated using (true);

create policy "users like as themselves"
  on public.feed_likes for insert to authenticated with check (user_id = auth.uid());

create policy "users remove their own likes"
  on public.feed_likes for delete to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.feed_posts, public.feed_likes to authenticated;

create view public.feed_overview
with (security_invoker = true) as
select
  fp.id,
  fp.user_id,
  fp.body,
  fp.playlist_id,
  fp.track,
  fp.created_at,
  p.username,
  p.display_name,
  p.avatar_url,
  p.accent,
  (select count(*)::int from public.feed_likes l where l.post_id = fp.id) as like_count,
  exists (
    select 1 from public.feed_likes l
    where l.post_id = fp.id and l.user_id = auth.uid()
  ) as liked_by_me,
  (select pl.title from public.playlists pl where pl.id = fp.playlist_id) as playlist_title
from public.feed_posts fp
join public.profiles p on p.id = fp.user_id;

grant select on public.feed_overview to authenticated;

notify pgrst, 'reload schema';
