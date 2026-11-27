-- Stories (24 h) and direct messages between two people.
create table public.stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  caption text not null default '',
  image_url text,
  track jsonb,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  constraint stories_caption_length check (char_length(caption) <= 200),
  constraint stories_not_empty check (char_length(btrim(caption)) > 0 or image_url is not null or track is not null)
);

create index stories_recent_idx on public.stories (created_at desc);
create index stories_user_idx on public.stories (user_id, created_at desc);

alter table public.stories enable row level security;

create policy "stories are readable while alive"
  on public.stories for select to authenticated using (expires_at > now());

create policy "users publish their own stories"
  on public.stories for insert to authenticated
  with check (user_id = auth.uid() and expires_at <= now() + interval '25 hours');

create policy "authors or admins delete stories"
  on public.stories for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

grant select, insert, delete on public.stories to authenticated;

create view public.story_overview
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
  p.accent
from public.stories s
join public.profiles p on p.id = s.user_id
where s.expires_at > now();

grant select on public.story_overview to authenticated;

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint messages_body_length check (char_length(btrim(body)) between 1 and 1000),
  constraint messages_not_self check (sender_id <> recipient_id)
);

create index messages_pair_idx on public.messages (sender_id, recipient_id, created_at desc);
create index messages_recipient_idx on public.messages (recipient_id, created_at desc);

alter table public.messages enable row level security;

create policy "people read their own conversations"
  on public.messages for select to authenticated
  using (sender_id = auth.uid() or recipient_id = auth.uid());

create policy "people send as themselves"
  on public.messages for insert to authenticated with check (sender_id = auth.uid());

create policy "recipients mark messages read"
  on public.messages for update to authenticated
  using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());

create policy "people delete their own messages"
  on public.messages for delete to authenticated using (sender_id = auth.uid());

grant select, insert, update, delete on public.messages to authenticated;

notify pgrst, 'reload schema';
