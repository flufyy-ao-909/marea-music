-- Launch pack: profile customization (chosen tags, links, frames), follows,
-- invitations with rewards and Discord verification linking.
--
-- Everything that grants status (tags, verified flag, invite counts) is written
-- only by security definer functions, never by the client directly.

-- ---------------------------------------------------------------------------
-- Profile columns
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists showcase_badges text[] not null default '{}',
  add column if not exists profile_links jsonb not null default '[]'::jsonb,
  add column if not exists avatar_frame text not null default 'none',
  add column if not exists discord_id text,
  add column if not exists discord_username text not null default '',
  add column if not exists verified_at timestamptz,
  add column if not exists invite_code text,
  add column if not exists invited_by uuid references public.profiles (id) on delete set null;

-- Give every account an invite code. Short, readable, no lookalike characters.
update public.profiles
set invite_code = 'm' || substr(
  translate(
    replace(gen_random_uuid()::text, '-', ''),
    '01aeiou',
    '23456789'
  ),
  1,
  8
)
where invite_code is null;

alter table public.profiles
  alter column invite_code set default (
    'm' || substr(
      translate(
        replace(gen_random_uuid()::text, '-', ''),
        '01aeiou',
        '23456789'
      ),
      1,
      8
    )
  );

alter table public.profiles
  alter column invite_code set not null;

create unique index if not exists profiles_invite_code_key
  on public.profiles (lower(invite_code));

create unique index if not exists profiles_discord_id_key
  on public.profiles (discord_id)
  where discord_id is not null;

alter table public.profiles drop constraint if exists profiles_showcase_limit;
alter table public.profiles
  add constraint profiles_showcase_limit
  check (array_length(showcase_badges, 1) is null or array_length(showcase_badges, 1) <= 5);

alter table public.profiles drop constraint if exists profiles_links_shape;
alter table public.profiles
  add constraint profiles_links_shape
  check (jsonb_typeof(profile_links) = 'array' and jsonb_array_length(profile_links) <= 4);

alter table public.profiles drop constraint if exists profiles_frame_allowed;
alter table public.profiles
  add constraint profiles_frame_allowed
  check (avatar_frame in ('none', 'ola', 'marea', 'hielo', 'coral', 'aurora', 'cometa', 'prisma', 'corona', 'tinta'));

-- Clients may only highlight tags they own, and cannot touch identity fields.
create or replace function public.guard_profile_customization()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE'
     and coalesce(current_setting('marea.identity', true), '') <> 'on' then
    new.discord_id := old.discord_id;
    new.discord_username := old.discord_username;
    new.verified_at := old.verified_at;
    new.invite_code := old.invite_code;
    new.invited_by := old.invited_by;
  end if;

  -- At most three tags, only the ones earned, keeping the order the user chose.
  new.showcase_badges := coalesce(
    (
      select array_agg(picked.tag)
      from (
        select tag
        from unnest(coalesce(new.showcase_badges, '{}'::text[])) as tag
        where tag = any (new.badges)
        limit 5
      ) picked
    ),
    '{}'::text[]
  );

  -- Only real http(s) links survive, each with a short label.
  new.profile_links := coalesce(
    (
      select jsonb_agg(
        jsonb_build_object(
          'label', left(coalesce(entry ->> 'label', ''), 24),
          'url', left(entry ->> 'url', 200)
        )
      )
      from (
        select value as entry
        from jsonb_array_elements(
          case
            when jsonb_typeof(coalesce(new.profile_links, '[]'::jsonb)) = 'array'
              then coalesce(new.profile_links, '[]'::jsonb)
            else '[]'::jsonb
          end
        )
        where coalesce(value ->> 'url', '') ~* '^https?://[^\s]+$'
        limit 4
      ) entries
    ),
    '[]'::jsonb
  );

  -- Unknown frames fall back instead of failing the update.
  if coalesce(new.avatar_frame, 'none') not in
     ('none', 'ola', 'marea', 'aurora', 'cometa', 'corona') then
    new.avatar_frame := 'none';
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_guard_customization on public.profiles;
create trigger profiles_guard_customization
  before insert or update on public.profiles
  for each row execute function public.guard_profile_customization();

-- ---------------------------------------------------------------------------
-- Follows: powers the "Siguiendo" feed.
-- ---------------------------------------------------------------------------
create table if not exists public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  following_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  constraint follows_not_self check (follower_id <> following_id)
);

create index if not exists follows_following_idx on public.follows (following_id);

alter table public.follows enable row level security;

drop policy if exists "follows are readable" on public.follows;
drop policy if exists "follows are readable" on public.follows;
create policy "follows are readable"
  on public.follows for select to authenticated using (true);

drop policy if exists "users follow as themselves" on public.follows;
drop policy if exists "users follow as themselves" on public.follows;
create policy "users follow as themselves"
  on public.follows for insert to authenticated with check (follower_id = auth.uid());

drop policy if exists "users unfollow as themselves" on public.follows;
drop policy if exists "users unfollow as themselves" on public.follows;
create policy "users unfollow as themselves"
  on public.follows for delete to authenticated using (follower_id = auth.uid());

grant select, insert, delete on public.follows to authenticated;

-- ---------------------------------------------------------------------------
-- Invitations
-- ---------------------------------------------------------------------------
create table if not exists public.invites (
  id uuid primary key default gen_random_uuid(),
  inviter_id uuid not null references public.profiles (id) on delete cascade,
  invited_id uuid not null unique references public.profiles (id) on delete cascade,
  code text not null,
  created_at timestamptz not null default now(),
  constraint invites_not_self check (inviter_id <> invited_id)
);

create index if not exists invites_inviter_idx on public.invites (inviter_id, created_at desc);

alter table public.invites enable row level security;

drop policy if exists "people see invitations involving them" on public.invites;
create policy "people see invitations involving them"
  on public.invites for select to authenticated
  using (inviter_id = auth.uid() or invited_id = auth.uid());

grant select on public.invites to authenticated;

-- Redeems an invite code for the signed-in account. An account can only be
-- invited once; the inviter's count is what unlock the customization rewards.
create or replace function public.claim_invite(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  v_code text := lower(btrim(coalesce(p_code, '')));
  v_inviter uuid;
begin
  if me is null then
    raise exception 'Inicia sesión para canjear una invitación.' using errcode = '42501';
  end if;
  if v_code = '' then
    return jsonb_build_object('ok', false, 'reason', 'unknown_code');
  end if;

  select id into v_inviter
  from public.profiles
  where lower(invite_code) = v_code;

  if v_inviter is null then
    return jsonb_build_object('ok', false, 'reason', 'unknown_code');
  end if;
  if v_inviter = me then
    return jsonb_build_object('ok', false, 'reason', 'own_code');
  end if;
  if exists (select 1 from public.invites where invited_id = me) then
    return jsonb_build_object(
      'ok', false,
      'reason', 'already',
      'count', (select count(*)::int from public.invites where inviter_id = v_inviter)
    );
  end if;

  insert into public.invites (inviter_id, invited_id, code)
  values (v_inviter, me, v_code);

  perform set_config('marea.identity', 'on', true);
  update public.profiles set invited_by = v_inviter where id = me;
  perform set_config('marea.identity', 'off', true);

  return jsonb_build_object(
    'ok', true,
    'inviter', v_inviter,
    'count', (select count(*)::int from public.invites where inviter_id = v_inviter)
  );
end;
$$;

revoke all on function public.claim_invite(text) from public, anon;
grant execute on function public.claim_invite(text) to authenticated;

-- Everything the invite page needs in one round trip.
create or replace function public.invite_stats()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  v_code text;
  v_count int := 0;
  v_verified int := 0;
  v_people jsonb := '[]'::jsonb;
begin
  if me is null then
    raise exception 'Inicia sesión para ver tus invitaciones.' using errcode = '42501';
  end if;

  select invite_code into v_code from public.profiles where id = me;

  select count(*)::int into v_count
  from public.invites where inviter_id = me;

  select count(*)::int into v_verified
  from public.invites i
  join public.profiles p on p.id = i.invited_id
  where i.inviter_id = me and p.verified_at is not null;

  select coalesce(jsonb_agg(entry order by entry ->> 'created_at' desc), '[]'::jsonb)
  into v_people
  from (
    select jsonb_build_object(
      'username', p.username,
      'display_name', p.display_name,
      'avatar_url', p.avatar_url,
      'verified', p.verified_at is not null,
      'created_at', i.created_at
    ) as entry
    from public.invites i
    join public.profiles p on p.id = i.invited_id
    where i.inviter_id = me
    order by i.created_at desc
    limit 30
  ) rows;

  return jsonb_build_object(
    'code', v_code,
    'count', v_count,
    'verified', v_verified,
    'invited', v_people
  );
end;
$$;

revoke all on function public.invite_stats() from public, anon;
grant execute on function public.invite_stats() to authenticated;

-- Public launch leaderboard: who has brought the most people to Marea.
create or replace function public.top_inviters(p_limit int default 10)
returns table (
  username text,
  display_name text,
  avatar_url text,
  invite_count int
)
language sql
security definer
set search_path = public
as $$
  select p.username, p.display_name, p.avatar_url, count(i.id)::int as invite_count
  from public.profiles p
  join public.invites i on i.inviter_id = p.id
  group by p.id, p.username, p.display_name, p.avatar_url
  order by invite_count desc, p.username asc
  limit least(greatest(coalesce(p_limit, 10), 1), 50);
$$;

revoke all on function public.top_inviters(int) from public, anon;
grant execute on function public.top_inviters(int) to authenticated;

-- ---------------------------------------------------------------------------
-- Discord verification
-- ---------------------------------------------------------------------------
create or replace function public.discord_link_status(p_discord_id text)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where discord_id = btrim(coalesce(p_discord_id, ''))
  );
$$;

revoke all on function public.discord_link_status(text) from public;
grant execute on function public.discord_link_status(text) to anon, authenticated;

create or replace function public.link_my_discord(p_discord_id text, p_username text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  v_id text := btrim(coalesce(p_discord_id, ''));
  v_taken uuid;
begin
  if me is null then
    raise exception 'Inicia sesión para vincular Discord.' using errcode = '42501';
  end if;
  if v_id !~ '^[0-9]{5,25}$' then
    raise exception 'Discord no devolvió una cuenta válida.' using errcode = '22023';
  end if;

  select id into v_taken from public.profiles where discord_id = v_id and id <> me;
  if v_taken is not null then
    raise exception 'Esa cuenta de Discord ya está vinculada a otro perfil.'
      using errcode = '23505';
  end if;

  perform set_config('marea.identity', 'on', true);
  update public.profiles
  set
    discord_id = v_id,
    discord_username = left(btrim(coalesce(p_username, '')), 40),
    verified_at = now()
  where id = me;
  perform set_config('marea.identity', 'off', true);

  perform public.sync_profile_badges(me);

  return jsonb_build_object('ok', true, 'discord_id', v_id);
end;
$$;

revoke all on function public.link_my_discord(text, text) from public, anon;
grant execute on function public.link_my_discord(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Badges: launch and invite labels
-- ---------------------------------------------------------------------------
create or replace function public.sync_profile_badges(p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles;
  v_playlists int := 0;
  v_likes int := 0;
  v_saved int := 0;
  v_posts int := 0;
  v_messages int := 0;
  v_invites int := 0;
  v_badges text[] := '{}';
  v_complete boolean := false;
  v_og boolean := false;
  v_founder boolean := false;
  v_verified boolean := false;
begin
  select * into v_profile
  from public.profiles
  where id = p_user;

  if v_profile.id is null then
    return jsonb_build_object('badges', '[]'::jsonb);
  end if;

  select count(*)::int into v_playlists
  from public.playlists where owner_id = p_user;

  select count(*)::int into v_likes
  from public.library_likes where user_id = p_user;

  select count(*)::int into v_saved
  from public.library_saved where user_id = p_user;

  select count(*)::int into v_posts
  from public.feed_posts where user_id = p_user;

  select count(*)::int into v_messages
  from public.messages where sender_id = p_user;

  select count(*)::int into v_invites
  from public.invites where inviter_id = p_user;

  v_complete :=
    coalesce(v_profile.avatar_url, '') <> ''
    and char_length(btrim(v_profile.bio)) >= 10
    and coalesce(btrim(v_profile.status), '') <> '';

  -- The OG label is for accounts created before 2027. The cutoff is a fixed
  -- date so it keeps working after the year changes.
  v_og := v_profile.created_at < timestamptz '2027-01-01 00:00:00+00';

  -- Founding listeners: the first hundred accounts that ever existed.
  v_founder := (
    select count(*) from public.profiles p
    where p.created_at <= v_profile.created_at
  ) <= 100;

  v_verified := v_profile.verified_at is not null;

  if v_og then
    v_badges := array_append(v_badges, 'og');
  end if;
  if v_founder then
    v_badges := array_append(v_badges, 'fundador');
  end if;
  if v_verified then
    v_badges := array_append(v_badges, 'verificado');
  end if;
  if v_complete then
    v_badges := array_append(v_badges, 'identidad');
  end if;
  if v_playlists >= 1 then
    v_badges := array_append(v_badges, 'primer_mix');
  end if;
  if v_playlists >= 3 then
    v_badges := array_append(v_badges, 'curador');
  end if;
  if v_posts >= 1 then
    v_badges := array_append(v_badges, 'social');
  end if;
  if v_messages >= 25 then
    v_badges := array_append(v_badges, 'conversador');
  end if;
  if v_likes >= 25 then
    v_badges := array_append(v_badges, 'explorador');
  end if;
  if v_saved >= 10 then
    v_badges := array_append(v_badges, 'coleccionista');
  end if;
  if v_invites >= 1 then
    v_badges := array_append(v_badges, 'invitador');
  end if;
  if v_invites >= 10 then
    v_badges := array_append(v_badges, 'padrino');
  end if;

  -- Let this one update through the badge guard.
  perform set_config('marea.progress', 'on', true);

  update public.profiles
  set
    badges = v_badges,
    featured_badge = case
      when featured_badge = any(v_badges) then featured_badge
      else null
    end
  where id = p_user;

  perform set_config('marea.progress', 'off', true);

  return jsonb_build_object(
    'badges', to_jsonb(v_badges),
    'playlists', v_playlists,
    'likes', v_likes,
    'saved', v_saved,
    'posts', v_posts,
    'messages', v_messages,
    'invites', v_invites,
    'profile_complete', v_complete,
    'og', v_og,
    'founder', v_founder,
    'verified', v_verified
  );
end;
$$;

revoke all on function public.sync_profile_badges(uuid) from public, anon, authenticated;

-- A new invitation can unlock the Invitador tag on the inviter immediately.
create or replace function public.sync_inviter_badges()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.sync_profile_badges(new.inviter_id);
  return new;
end;
$$;

drop trigger if exists invites_sync_badges on public.invites;
create trigger invites_sync_badges
  after insert on public.invites
  for each row execute function public.sync_inviter_badges();

-- ---------------------------------------------------------------------------
-- Feed fix: a post may carry only a track.
-- ---------------------------------------------------------------------------
alter table public.feed_posts drop constraint if exists feed_posts_not_empty;
alter table public.feed_posts
  add constraint feed_posts_not_empty
  check (
    char_length(btrim(body)) > 0
    or playlist_id is not null
    or track is not null
  );

-- Keep the feed overview in sync with the new profile fields. The view gains
-- columns, and `create or replace` cannot reorder them, so it is rebuilt.
drop view if exists public.feed_overview;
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
  (select pl.title from public.playlists pl where pl.id = fp.playlist_id) as playlist_title,
  p.badges,
  p.featured_badge,
  p.showcase_badges,
  p.pronouns,
  p.link_url,
  p.avatar_frame
from public.feed_posts fp
join public.profiles p on p.id = fp.user_id;

grant select on public.feed_overview to authenticated;

-- Badges of every existing account (invite/founder/verified included).
do $$
declare
  profile_row record;
begin
  for profile_row in select id from public.profiles loop
    perform public.sync_profile_badges(profile_row.id);
  end loop;
end;
$$;

-- Public launch counters for the home strip and the invite page.
create or replace function public.launch_stats()
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'members', (select count(*)::int from public.profiles),
    'verified', (select count(*)::int from public.profiles where verified_at is not null),
    'invites', (select count(*)::int from public.invites),
    'founder_slots', greatest(0, 100 - (select count(*)::int from public.profiles))
  );
$$;

revoke all on function public.launch_stats() from public;
grant execute on function public.launch_stats() to anon, authenticated;

notify pgrst, 'reload schema';
