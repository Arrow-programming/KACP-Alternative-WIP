-- One starred program per signed-in user.
create table public.project_favorites (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

create index project_favorites_user_id_created_at_idx
  on public.project_favorites (user_id, created_at desc);

alter table public.project_favorites enable row level security;

grant select, insert, delete on public.project_favorites
  to authenticated;

create policy "Users can view their own starred programs"
  on public.project_favorites
  for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "Users can star published programs"
  on public.project_favorites
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.projects
      where projects.id = project_favorites.project_id
        and projects.is_published
    )
  );

create policy "Users can remove their own starred programs"
  on public.project_favorites
  for delete
  to authenticated
  using (user_id = (select auth.uid()));
