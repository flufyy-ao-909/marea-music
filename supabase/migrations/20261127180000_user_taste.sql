-- Artists and styles the listener picks right after signing up. They weight the
-- recommendations in "Descubrimiento de hoy", together with played and saved
-- music. `done` also records a deliberate skip, so the picker asks only once.
create table if not exists public.user_taste (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  artists jsonb not null default '[]'::jsonb,
  genres jsonb not null default '[]'::jsonb,
  done boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.user_taste enable row level security;

drop policy if exists "users read their taste" on public.user_taste;
create policy "users read their taste"
  on public.user_taste for select to authenticated using (user_id = auth.uid());

drop policy if exists "users add their taste" on public.user_taste;
create policy "users add their taste"
  on public.user_taste for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "users update their taste" on public.user_taste;
create policy "users update their taste"
  on public.user_taste for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.user_taste to authenticated;

notify pgrst, 'reload schema';
