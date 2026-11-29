-- Admin badge: the team tag that rides next to the name like the other badges.
--
-- It is derived from `profiles.role`, so it cannot be handed out by mistake and
-- it survives every badge sync. The client also derives it from `role`, which
-- keeps the tag visible on rows whose badge list has not been synced yet.
--
-- This replaces the sync from the launch migration as-is, adding only the Admin
-- tag: founding, verified and invite labels keep their rules.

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

  if v_profile.role = 'admin' then
    v_badges := array_append(v_badges, 'admin');
  end if;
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

-- Recomputed tags (founding, verified, invites) may have been dropped by an
-- earlier version of this function, so rebuild every profile once.
do $$
declare
  profile_row record;
begin
  for profile_row in select id from public.profiles loop
    perform public.sync_profile_badges(profile_row.id);
  end loop;
end;
$$;

notify pgrst, 'reload schema';
