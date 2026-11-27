-- Shared playlists and user profiles for Marea.

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  username text not null unique,
  avatar_url text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles are readable by signed in users"
  on public.profiles for select to authenticated using (true);

create policy "users update their own profile"
  on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Every new auth user gets a profile with a readable, unique username.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base text;
  candidate text;
  suffix int := 0;
begin
  base := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'oyente'
  );
  candidate := lower(regexp_replace(base, '[^a-zA-Z0-9_]+', '', 'g'));
  if candidate = '' then
    candidate := 'oyente';
  end if;
  while exists (select 1 from public.profiles p where p.username = candidate) loop
    suffix := suffix + 1;
    candidate := lower(regexp_replace(base, '[^a-zA-Z0-9_]+', '', 'g')) || suffix::text;
  end loop;
  insert into public.profiles (id, display_name, username, avatar_url)
  values (new.id, base, candidate, new.raw_user_meta_data ->> 'avatar_url')
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill the accounts that signed up before this migration.
insert into public.profiles (id, display_name, username, avatar_url)
select
  u.id,
  coalesce(
    nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''),
    nullif(btrim(u.raw_user_meta_data ->> 'name'), ''),
    split_part(coalesce(u.email, ''), '@', 1),
    'oyente'
  ),
  lower(
    regexp_replace(split_part(coalesce(u.email, ''), '@', 1), '[^a-zA-Z0-9_]+', '', 'g')
  ) || substr(u.id::text, 1, 4),
  u.raw_user_meta_data ->> 'avatar_url'
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id);

-- ---------------------------------------------------------------------------
-- Playlists
-- ---------------------------------------------------------------------------
create table public.playlists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text not null default '',
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.playlist_members (
  playlist_id uuid not null references public.playlists (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'viewer' check (role in ('viewer', 'editor')),
  created_at timestamptz not null default now(),
  primary key (playlist_id, user_id)
);

create table public.playlist_tracks (
  id uuid primary key default gen_random_uuid(),
  playlist_id uuid not null references public.playlists (id) on delete cascade,
  position integer not null default 0,
  track jsonb not null,
  added_by uuid references public.profiles (id) on delete set null,
  added_at timestamptz not null default now()
);

create index playlist_tracks_order_idx on public.playlist_tracks (playlist_id, position);
create index playlist_members_user_idx on public.playlist_members (user_id);

alter table public.playlists enable row level security;
alter table public.playlist_members enable row level security;
alter table public.playlist_tracks enable row level security;

-- Helpers run as definer so the policies never recurse into each other.
create function public.can_read_playlist(p_playlist uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.playlists pl
    where pl.id = p_playlist
      and (
        pl.is_public
        or pl.owner_id = auth.uid()
        or exists (
          select 1 from public.playlist_members m
          where m.playlist_id = p_playlist and m.user_id = auth.uid()
        )
      )
  );
$$;

create function public.can_edit_playlist(p_playlist uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
      select 1 from public.playlists pl
      where pl.id = p_playlist and pl.owner_id = auth.uid()
    )
    or exists (
      select 1 from public.playlist_members m
      where m.playlist_id = p_playlist and m.user_id = auth.uid() and m.role = 'editor'
    );
$$;

create policy "read playlists you own, share or that are public"
  on public.playlists for select to authenticated using (public.can_read_playlist(id));

create policy "create your own playlists"
  on public.playlists for insert to authenticated with check (owner_id = auth.uid());

create policy "owners update their playlists"
  on public.playlists for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy "owners delete their playlists"
  on public.playlists for delete to authenticated using (owner_id = auth.uid());

create policy "members are visible with the playlist"
  on public.playlist_members for select to authenticated
  using (public.can_read_playlist(playlist_id));

create policy "owners manage members"
  on public.playlist_members for delete to authenticated
  using (public.can_edit_playlist(playlist_id) or user_id = auth.uid());

create policy "tracks are visible with the playlist"
  on public.playlist_tracks for select to authenticated
  using (public.can_read_playlist(playlist_id));

create policy "editors add tracks"
  on public.playlist_tracks for insert to authenticated
  with check (public.can_edit_playlist(playlist_id));

create policy "editors update tracks"
  on public.playlist_tracks for update to authenticated
  using (public.can_edit_playlist(playlist_id)) with check (public.can_edit_playlist(playlist_id));

create policy "editors remove tracks"
  on public.playlist_tracks for delete to authenticated
  using (public.can_edit_playlist(playlist_id));

-- ---------------------------------------------------------------------------
-- Read models
-- ---------------------------------------------------------------------------
create view public.playlist_overview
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
    order by t.position limit 1) as cover_url
from public.playlists pl
join public.profiles p on p.id = pl.owner_id;

create view public.playlist_member_overview
with (security_invoker = true) as
select
  m.playlist_id,
  m.user_id,
  m.role,
  m.created_at,
  p.username,
  p.display_name,
  p.avatar_url
from public.playlist_members m
join public.profiles p on p.id = m.user_id;

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------
-- Invite by username or email. Only the owner may share a playlist.
create function public.share_playlist(
  p_playlist uuid,
  p_identifier text,
  p_role text default 'viewer'
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  target public.profiles;
  clean text := lower(btrim(p_identifier));
  wanted_role text := case when p_role = 'editor' then 'editor' else 'viewer' end;
begin
  if not exists (
    select 1 from public.playlists pl where pl.id = p_playlist and pl.owner_id = auth.uid()
  ) then
    raise exception 'only the owner can share this playlist' using errcode = '42501';
  end if;

  select * into target
  from public.profiles p
  where p.username = clean
     or p.id in (select u.id from auth.users u where lower(u.email) = clean)
  limit 1;

  if target.id is null then
    raise exception 'no user found for %', p_identifier using errcode = 'P0002';
  end if;

  if target.id = auth.uid() then
    raise exception 'the owner is already in the playlist' using errcode = 'P0001';
  end if;

  insert into public.playlist_members (playlist_id, user_id, role)
  values (p_playlist, target.id, wanted_role)
  on conflict (playlist_id, user_id) do update set role = excluded.role;

  return target;
end;
$$;

-- A member or the owner can leave; the owner can remove anybody.
create function public.remove_playlist_member(p_playlist uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.playlists pl where pl.id = p_playlist and pl.owner_id = auth.uid()
  ) and p_user <> auth.uid() then
    raise exception 'only the owner can remove other members' using errcode = '42501';
  end if;
  delete from public.playlist_members
  where playlist_id = p_playlist and user_id = p_user;
end;
$$;
