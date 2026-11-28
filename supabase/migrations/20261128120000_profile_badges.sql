-- Profile badges, missions and extra customization.
--
-- Badges are persisted on the profile so they can be shown next to the name
-- everywhere (feed, people, messages, stories) without an extra query per row.
-- Only sync_profile_badges() may change the `badges` array; the trigger below
-- rejects direct updates from clients. `featured_badge` is user-editable but
-- must be one of the badges the profile actually owns.

alter table public.profiles
  add column if not exists badges text[] not null default '{}',
  add column if not exists featured_badge text,
  add column if not exists pronouns text not null default '',
  add column if not exists link_url text;

alter table public.profiles
  drop constraint if exists profiles_pronouns_length;
alter table public.profiles
  add constraint profiles_pronouns_length check (char_length(pronouns) <= 24);

alter table public.profiles
  drop constraint if exists profiles_link_url_length;
alter table public.profiles
  add constraint profiles_link_url_length check (link_url is null or char_length(link_url) <= 200);

alter table public.profiles
  drop constraint if exists profiles_link_url_scheme;
alter table public.profiles
  add constraint profiles_link_url_scheme
  check (link_url is null or link_url ~* '^https?://[^\s]+$');

create or replace function public.guard_profile_badges()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.badges is distinct from old.badges
     and coalesce(current_setting('marea.progress', true), '') <> 'on' then
    raise exception 'Las etiquetas de misión se otorgan desde Marea.'
      using errcode = '42501';
  end if;

  -- A profile can only highlight a badge it owns. If the badge is removed by
  -- a later sync, the highlight falls back to automatic (OG first).
  if new.featured_badge is not null and not (new.featured_badge = any(new.badges)) then
    new.featured_badge := null;
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_guard_badges on public.profiles;
create trigger profiles_guard_badges
  before update on public.profiles
  for each row execute function public.guard_profile_badges();

-- Recompute every badge from the account's activity. This is a definer
-- function so it can count private library rows, but it is only callable by
-- sync_my_badges() and the profile seed trigger below.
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
  v_badges text[] := '{}';
  v_complete boolean := false;
  v_og boolean := false;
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

  v_complete :=
    coalesce(v_profile.avatar_url, '') <> ''
    and char_length(btrim(v_profile.bio)) >= 10
    and coalesce(btrim(v_profile.status), '') <> '';

  -- The OG label is for accounts created before 2027. The cutoff is a fixed
  -- date so it keeps working after the year changes.
  v_og := v_profile.created_at < timestamptz '2027-01-01 00:00:00+00';

  if v_og then
    v_badges := array_append(v_badges, 'og');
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
    'profile_complete', v_complete,
    'og', v_og
  );
end;
$$;

revoke all on function public.sync_profile_badges(uuid) from public, anon, authenticated;

create or replace function public.sync_my_badges()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Inicia sesión para continuar.' using errcode = '42501';
  end if;
  return public.sync_profile_badges(me);
end;
$$;

revoke all on function public.sync_my_badges() from public, anon;
grant execute on function public.sync_my_badges() to authenticated;

-- New accounts get their OG badge (and any others they already qualify for)
-- as soon as their profile row is created.
create or replace function public.seed_profile_badges()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.sync_profile_badges(new.id);
  return new;
end;
$$;

drop trigger if exists profiles_seed_badges on public.profiles;
create trigger profiles_seed_badges
  after insert on public.profiles
  for each row execute function public.seed_profile_badges();

-- Backfill accounts that existed before this migration.
do $$
declare
  profile_row record;
begin
  for profile_row in select id from public.profiles loop
    perform public.sync_profile_badges(profile_row.id);
  end loop;
end;
$$;

-- Expose the new profile fields wherever a name is rendered.
create or replace view public.feed_overview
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
  p.pronouns,
  p.link_url
from public.feed_posts fp
join public.profiles p on p.id = fp.user_id;

grant select on public.feed_overview to authenticated;

create or replace view public.story_overview
with (security_invoker = true) as
select
  s.id,
  s.user_id,
  s.caption,
  s.image_url,
  s.track,
  s.created_at,
  s.expires_at,
  p.username,
  p.display_name,
  p.avatar_url,
  p.accent,
  p.badges,
  p.featured_badge
from public.stories s
join public.profiles p on p.id = s.user_id
where s.expires_at > now();

grant select on public.story_overview to authenticated;

notify pgrst, 'reload schema';
