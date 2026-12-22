-- Age verification and legal acceptance gates.
--
-- * Every account must accept the Terms and the Privacy Policy before using
--   the app. Email sign-ups carry that acceptance in their metadata and the
--   profile trigger copies it; Discord/legacy accounts get a blocking gate.
-- * Social features stay locked until the account declares a birth date and
--   country and meets the minimum age for that country. RLS enforces the lock
--   on every social table, and the definer RPCs check it too.

-- ---------------------------------------------------------------------------
-- Profile columns and guards
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists terms_version text,
  add column if not exists terms_accepted_at timestamptz,
  add column if not exists privacy_version text,
  add column if not exists privacy_accepted_at timestamptz,
  add column if not exists birth_date date,
  add column if not exists country_code text,
  add column if not exists age_verified_at timestamptz;

alter table public.profiles drop constraint if exists profiles_country_code_shape;
alter table public.profiles
  add constraint profiles_country_code_shape
  check (country_code is null or country_code ~ '^[A-Z]{2}$');

-- Minimum age for social features per country (mirrors src/lib/verification/age.ts).
create or replace function public.social_min_age(p_country text)
returns integer
language sql
immutable
as $$
  select case
    when upper(coalesce(p_country, '')) in (
      'DE', 'IE', 'NL', 'PL', 'AU',
      'HR', 'CZ', 'EE', 'GR', 'HU', 'LV', 'LU', 'MT', 'RO', 'SK', 'SI',
      'IS', 'LI', 'NO'
    ) then 16
    when upper(coalesce(p_country, '')) = 'FR' then 15
    when upper(coalesce(p_country, '')) in (
      'ES', 'AT', 'BG', 'CY', 'IT', 'LT', 'KR', 'CN'
    ) then 14
    else 13
  end;
$$;

grant execute on function public.social_min_age(text) to anon, authenticated;

-- True when the signed-in account accepted the legal documents and its age
-- declaration still meets the minimum age for its country.
create or replace function public.has_social_access()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.age_verified_at is not null
      and p.terms_accepted_at is not null
      and p.privacy_accepted_at is not null
      and p.birth_date is not null
      and (p.birth_date + make_interval(years => public.social_min_age(p.country_code))) <= current_date
  );
$$;

revoke all on function public.has_social_access() from public, anon;
grant execute on function public.has_social_access() to authenticated;

-- Legal acceptance columns and age declaration are only written by the RPCs
-- below, never by a direct profile update from the client.
create or replace function public.guard_profile_verification()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if coalesce(current_setting('marea.verification', true), '') <> 'on' then
    new.terms_version := old.terms_version;
    new.terms_accepted_at := old.terms_accepted_at;
    new.privacy_version := old.privacy_version;
    new.privacy_accepted_at := old.privacy_accepted_at;
    new.birth_date := old.birth_date;
    new.country_code := old.country_code;
    new.age_verified_at := old.age_verified_at;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_verification on public.profiles;
create trigger profiles_guard_verification
  before update on public.profiles
  for each row execute function public.guard_profile_verification();

-- ---------------------------------------------------------------------------
-- Account creation: copy legal acceptance sent by the email sign-up form.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base text;
  candidate text;
  suffix int := 0;
  desired_version text := '2026-12-22';
  terms_version text := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'terms_version', '')), '');
  privacy_version text := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'privacy_version', '')), '');
  accepted boolean := terms_version = desired_version and privacy_version = desired_version;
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

  insert into public.profiles (
    id,
    display_name,
    username,
    avatar_url,
    terms_version,
    terms_accepted_at,
    privacy_version,
    privacy_accepted_at
  )
  values (
    new.id,
    base,
    candidate,
    new.raw_user_meta_data ->> 'avatar_url',
    case when accepted then desired_version end,
    case when accepted then now() end,
    case when accepted then desired_version end,
    case when accepted then now() end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------
create or replace function public.accept_legal(p_version text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  v_version text := btrim(coalesce(p_version, ''));
  v_now timestamptz := now();
begin
  if me is null then
    raise exception 'Inicia sesión para continuar.' using errcode = '42501';
  end if;
  if v_version <> '2026-12-22' then
    raise exception 'La versión de los documentos legales no es válida.' using errcode = '22023';
  end if;

  perform set_config('marea.verification', 'on', true);
  update public.profiles
  set
    terms_version = v_version,
    terms_accepted_at = case
      when terms_version is distinct from v_version or terms_accepted_at is null then v_now
      else terms_accepted_at
    end,
    privacy_version = v_version,
    privacy_accepted_at = case
      when privacy_version is distinct from v_version or privacy_accepted_at is null then v_now
      else privacy_accepted_at
    end
  where id = me;
  perform set_config('marea.verification', 'off', true);

  return jsonb_build_object('ok', true, 'version', v_version);
end;
$$;

revoke all on function public.accept_legal(text) from public, anon;
grant execute on function public.accept_legal(text) to authenticated;

create or replace function public.verify_age(p_birth_date date, p_country text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  v_country text := upper(btrim(coalesce(p_country, '')));
  v_age int;
  v_min int;
  v_existing timestamptz;
begin
  if me is null then
    raise exception 'Inicia sesión para verificar tu edad.' using errcode = '42501';
  end if;

  select age_verified_at into v_existing from public.profiles where id = me;
  if v_existing is not null then
    return jsonb_build_object('eligible', true, 'verified', true);
  end if;

  if p_birth_date is null then
    raise exception 'Indica tu fecha de nacimiento.' using errcode = '22023';
  end if;
  if p_birth_date > current_date then
    raise exception 'La fecha de nacimiento no puede estar en el futuro.' using errcode = '22023';
  end if;
  if p_birth_date < current_date - interval '120 years' then
    raise exception 'Revisa la fecha de nacimiento.' using errcode = '22023';
  end if;
  if v_country !~ '^[A-Z]{2}$' then
    raise exception 'Elige tu país.' using errcode = '22023';
  end if;

  v_age := extract(year from age(current_date, p_birth_date))::int;
  v_min := public.social_min_age(v_country);

  perform set_config('marea.verification', 'on', true);
  update public.profiles
  set
    birth_date = p_birth_date,
    country_code = v_country,
    age_verified_at = case when v_age >= v_min then now() else null end
  where id = me;
  perform set_config('marea.verification', 'off', true);

  return jsonb_build_object(
    'eligible', v_age >= v_min,
    'verified', v_age >= v_min,
    'age', v_age,
    'min_age', v_min
  );
end;
$$;

revoke all on function public.verify_age(date, text) from public, anon;
grant execute on function public.verify_age(date, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Playlist helpers include the social gate without locking personal libraries.
-- ---------------------------------------------------------------------------
create or replace function public.can_read_playlist(p_playlist uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin()
    or exists (
      select 1 from public.playlists pl
      where pl.id = p_playlist
        and (
          pl.owner_id = auth.uid()
          or (
            public.has_social_access()
            and (
              pl.is_public
              or exists (
                select 1 from public.playlist_members m
                where m.playlist_id = p_playlist and m.user_id = auth.uid()
              )
            )
          )
        )
    );
$$;

create or replace function public.can_edit_playlist(p_playlist uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin()
    or exists (
      select 1 from public.playlists pl
      where pl.id = p_playlist
        and pl.owner_id = auth.uid()
        and (pl.kind = 'personal' or public.has_social_access())
    )
    or exists (
      select 1
      from public.playlist_members m
      join public.playlists pl on pl.id = m.playlist_id
      where m.playlist_id = p_playlist
        and m.user_id = auth.uid()
        and m.role = 'editor'
        and public.has_social_access()
    );
$$;

create or replace function public.share_playlist(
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
  if not public.has_social_access() then
    raise exception 'Verifica tu edad para usar las funciones sociales.' using errcode = '42501';
  end if;

  select * into target
  from public.profiles p
  where p.username = clean
     or p.id in (select u.id from auth.users u where lower(u.email) = clean)
  limit 1;

  if target.id is null then
    raise exception 'no user found for %', p_identifier using errcode = 'P0002';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = target.id
      and p.age_verified_at is not null
      and p.terms_accepted_at is not null
      and p.privacy_accepted_at is not null
  ) then
    raise exception 'Esa persona todavía no puede usar las funciones sociales.' using errcode = '42501';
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
create or replace function public.remove_playlist_member(p_playlist uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_social_access() then
    raise exception 'Verifica tu edad para usar las funciones sociales.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.playlists pl where pl.id = p_playlist and pl.owner_id = auth.uid()
  ) and p_user <> auth.uid() then
    raise exception 'only the owner can remove other members' using errcode = '42501';
  end if;
  delete from public.playlist_members
  where playlist_id = p_playlist and user_id = p_user;
end;
$$;

-- Invitations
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
  if not public.has_social_access() then
    raise exception 'Verifica tu edad para usar las funciones sociales.' using errcode = '42501';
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
  if not public.has_social_access() then
    return jsonb_build_object('code', null, 'count', 0, 'verified', 0, 'invited', '[]'::jsonb);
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
  where public.has_social_access()
  group by p.id, p.username, p.display_name, p.avatar_url
  order by invite_count desc, p.username asc
  limit least(greatest(coalesce(p_limit, 10), 1), 50);
$$;

revoke all on function public.top_inviters(int) from public, anon;
grant execute on function public.top_inviters(int) to authenticated;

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
  if not public.has_social_access() then
    raise exception 'Verifica tu edad para usar las funciones sociales.' using errcode = '42501';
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
-- Row level security: social tables require a verified age and accepted terms.
-- ---------------------------------------------------------------------------
drop policy if exists "profiles are readable by signed in users" on public.profiles;
create policy "profiles are readable by signed in users"
  on public.profiles for select to authenticated
  using (id = auth.uid() or public.has_social_access());

-- Feed
drop policy if exists "feed is readable by signed in users" on public.feed_posts;
create policy "feed is readable by signed in users"
  on public.feed_posts for select to authenticated
  using (public.has_social_access());

drop policy if exists "users publish their own posts" on public.feed_posts;
create policy "users publish their own posts"
  on public.feed_posts for insert to authenticated
  with check (user_id = auth.uid() and public.has_social_access());

drop policy if exists "authors edit their posts" on public.feed_posts;
create policy "authors edit their posts"
  on public.feed_posts for update to authenticated
  using (user_id = auth.uid() and public.has_social_access())
  with check (user_id = auth.uid() and public.has_social_access());

drop policy if exists "authors or admins delete posts" on public.feed_posts;
create policy "authors or admins delete posts"
  on public.feed_posts for delete to authenticated
  using (public.is_admin() or (user_id = auth.uid() and public.has_social_access()));

drop policy if exists "likes are readable" on public.feed_likes;
create policy "likes are readable"
  on public.feed_likes for select to authenticated
  using (public.has_social_access());

drop policy if exists "users like as themselves" on public.feed_likes;
create policy "users like as themselves"
  on public.feed_likes for insert to authenticated
  with check (user_id = auth.uid() and public.has_social_access());

drop policy if exists "users remove their own likes" on public.feed_likes;
create policy "users remove their own likes"
  on public.feed_likes for delete to authenticated
  using (user_id = auth.uid() and public.has_social_access());

-- Stories
drop policy if exists "stories are readable while alive" on public.stories;
create policy "stories are readable while alive"
  on public.stories for select to authenticated
  using (expires_at > now() and public.has_social_access());

drop policy if exists "users publish their own stories" on public.stories;
create policy "users publish their own stories"
  on public.stories for insert to authenticated
  with check (
    user_id = auth.uid()
    and expires_at <= now() + interval '25 hours'
    and public.has_social_access()
  );

drop policy if exists "authors or admins delete stories" on public.stories;
create policy "authors or admins delete stories"
  on public.stories for delete to authenticated
  using (public.is_admin() or (user_id = auth.uid() and public.has_social_access()));

-- Messages
drop policy if exists "people read their own conversations" on public.messages;
create policy "people read their own conversations"
  on public.messages for select to authenticated
  using (
    (sender_id = auth.uid() or recipient_id = auth.uid())
    and public.has_social_access()
  );

drop policy if exists "people send as themselves" on public.messages;
create policy "people send as themselves"
  on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.has_social_access());

drop policy if exists "recipients mark messages read" on public.messages;
create policy "recipients mark messages read"
  on public.messages for update to authenticated
  using (recipient_id = auth.uid() and public.has_social_access())
  with check (recipient_id = auth.uid() and public.has_social_access());

drop policy if exists "people delete their own messages" on public.messages;
create policy "people delete their own messages"
  on public.messages for delete to authenticated
  using (sender_id = auth.uid() and public.has_social_access());

-- Follows
drop policy if exists "follows are readable" on public.follows;
create policy "follows are readable"
  on public.follows for select to authenticated
  using (public.has_social_access());

drop policy if exists "users follow as themselves" on public.follows;
create policy "users follow as themselves"
  on public.follows for insert to authenticated
  with check (follower_id = auth.uid() and public.has_social_access());

drop policy if exists "users unfollow as themselves" on public.follows;
create policy "users unfollow as themselves"
  on public.follows for delete to authenticated
  using (follower_id = auth.uid() and public.has_social_access());

-- Invites
drop policy if exists "people see invitations involving them" on public.invites;
create policy "people see invitations involving them"
  on public.invites for select to authenticated
  using (
    (inviter_id = auth.uid() or invited_id = auth.uid())
    and public.has_social_access()
  );

-- Community uploads
drop policy if exists "everyone reads uploads" on public.music_uploads;
create policy "everyone reads uploads"
  on public.music_uploads for select to authenticated
  using (public.has_social_access());

drop policy if exists "users publish their own uploads" on public.music_uploads;
create policy "users publish their own uploads"
  on public.music_uploads for insert to authenticated
  with check (user_id = auth.uid() and public.has_social_access());

drop policy if exists "users remove their own uploads" on public.music_uploads;
create policy "users remove their own uploads"
  on public.music_uploads for delete to authenticated
  using (user_id = auth.uid() and public.has_social_access());

-- Playlists: personal playlists remain part of the music library; shared or
-- public playlists are social and need access.
drop policy if exists "create your own playlists" on public.playlists;
create policy "create your own playlists"
  on public.playlists for insert to authenticated
  with check (
    owner_id = auth.uid()
    and ((kind = 'personal' and not is_public) or public.has_social_access())
  );

drop policy if exists "read playlists you own, share or that are public" on public.playlists;
create policy "read playlists you own, share or that are public"
  on public.playlists for select to authenticated using (public.can_read_playlist(id));

drop policy if exists "owners update their playlists" on public.playlists;
create policy "owners update their playlists"
  on public.playlists for update to authenticated
  using (owner_id = auth.uid())
  with check (
    owner_id = auth.uid()
    and ((kind = 'personal' and not is_public) or public.has_social_access())
  );

drop policy if exists "owners delete their playlists" on public.playlists;
create policy "owners delete their playlists"
  on public.playlists for delete to authenticated using (owner_id = auth.uid());

drop policy if exists "members are visible with the playlist" on public.playlist_members;
create policy "members are visible with the playlist"
  on public.playlist_members for select to authenticated
  using (public.can_read_playlist(playlist_id));

drop policy if exists "owners manage members" on public.playlist_members;
create policy "owners manage members"
  on public.playlist_members for delete to authenticated
  using (
    public.has_social_access()
    and (public.can_edit_playlist(playlist_id) or user_id = auth.uid())
  );

drop policy if exists "tracks are visible with the playlist" on public.playlist_tracks;
create policy "tracks are visible with the playlist"
  on public.playlist_tracks for select to authenticated
  using (public.can_read_playlist(playlist_id));

drop policy if exists "editors add tracks" on public.playlist_tracks;
create policy "editors add tracks"
  on public.playlist_tracks for insert to authenticated
  with check (public.can_edit_playlist(playlist_id));

drop policy if exists "editors update tracks" on public.playlist_tracks;
create policy "editors update tracks"
  on public.playlist_tracks for update to authenticated
  using (public.can_edit_playlist(playlist_id))
  with check (public.can_edit_playlist(playlist_id));

drop policy if exists "editors remove tracks" on public.playlist_tracks;
create policy "editors remove tracks"
  on public.playlist_tracks for delete to authenticated
  using (public.can_edit_playlist(playlist_id));

notify pgrst, 'reload schema';
