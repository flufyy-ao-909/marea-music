-- The OG badge is derived from profiles.created_at. Clients may edit the rest
-- of their profile, but the signup date must stay immutable.
create or replace function public.guard_profile_created_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.created_at is distinct from old.created_at then
    raise exception 'La fecha de alta no se puede cambiar.' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_created_at on public.profiles;
create trigger profiles_guard_created_at
  before update on public.profiles
  for each row execute function public.guard_profile_created_at();

notify pgrst, 'reload schema';
