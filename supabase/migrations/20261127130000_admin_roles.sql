-- Administrator role for Marea.
alter table public.profiles
  add column if not exists role text not null default 'user'
  check (role in ('user', 'admin'));

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'
  );
$$;

grant execute on function public.is_admin() to authenticated;

-- Promote the main account. Runs before the guard trigger exists so the
-- migration itself is never blocked.
update public.profiles set role = 'admin' where username = 'admin';

-- Admins can read and edit every playlist, not just their own.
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
          pl.is_public
          or pl.owner_id = auth.uid()
          or exists (
            select 1 from public.playlist_members m
            where m.playlist_id = p_playlist and m.user_id = auth.uid()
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
      where pl.id = p_playlist and pl.owner_id = auth.uid()
    )
    or exists (
      select 1 from public.playlist_members m
      where m.playlist_id = p_playlist and m.user_id = auth.uid() and m.role = 'editor'
    );
$$;

create policy "admins update every playlist"
  on public.playlists for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "admins delete every playlist"
  on public.playlists for delete to authenticated
  using (public.is_admin());

-- `profiles` lets users update their own row, so the role needs its own guard.
create or replace function public.guard_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null and not public.is_admin() then
    raise exception 'only admins can change roles' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_profile_role on public.profiles;
create trigger guard_profile_role
  before update on public.profiles
  for each row execute function public.guard_profile_role();

-- Expose the viewer's admin flag so the app can show the extra controls.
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
  public.is_admin() as viewer_is_admin
from public.playlists pl
join public.profiles p on p.id = pl.owner_id;
