-- Songs the user asked Marea never to recommend again. They stay out of every
-- mix, while likes keep working as usual.
create table if not exists public.library_dislikes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  track_id text not null,
  track jsonb not null,
  disliked_at timestamptz not null default now(),
  primary key (user_id, track_id)
);

alter table public.library_dislikes enable row level security;

drop policy if exists "users read their dislikes" on public.library_dislikes;
create policy "users read their dislikes"
  on public.library_dislikes for select to authenticated using (user_id = auth.uid());

drop policy if exists "users add their dislikes" on public.library_dislikes;
create policy "users add their dislikes"
  on public.library_dislikes for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "users remove their dislikes" on public.library_dislikes;
create policy "users remove their dislikes"
  on public.library_dislikes for delete to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.library_dislikes to authenticated;

create index if not exists library_dislikes_user_idx
  on public.library_dislikes (user_id, disliked_at desc);

notify pgrst, 'reload schema';
