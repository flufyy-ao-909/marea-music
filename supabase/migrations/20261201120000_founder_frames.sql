-- Campaign ladder v2: the invite rewards grew from six tiers to eleven, and the
-- new milestones at 7, 25 and 50 invitations needed frames that did not exist.
-- Accept the three additions (bruma, medusa, faro) everywhere the catalogue is
-- validated, keeping the previous ids untouched.

alter table public.profiles drop constraint if exists profiles_frame_allowed;
alter table public.profiles
  add constraint profiles_frame_allowed
  check (
    avatar_frame in (
      'none', 'ola', 'marea', 'hielo', 'coral',
      'aurora', 'bruma', 'cometa', 'prisma', 'corona', 'medusa', 'tinta', 'faro'
    )
  );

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

  -- At most five tags, only the ones earned, keeping the order the user chose.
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
     ('none', 'ola', 'marea', 'hielo', 'coral',
      'aurora', 'bruma', 'cometa', 'prisma', 'corona', 'medusa', 'tinta', 'faro') then
    new.avatar_frame := 'none';
  end if;

  return new;
end;
$$;

notify pgrst, 'reload schema';
