-- Messages have no delete flow, so the heavier replica identity is not needed.
alter table public.messages replica identity default;
