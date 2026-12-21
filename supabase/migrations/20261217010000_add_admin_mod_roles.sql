alter table public.project_moderators
  add column if not exists role text not null default 'moderator',
  drop constraint if exists project_moderators_pkey,
  add constraint project_moderators_pkey primary key (user_id, role),
  drop constraint if exists project_moderators_role_check,
  add constraint project_moderators_role_check check (role in ('admin', 'moderator')),
  drop constraint if exists project_moderators_profile_fkey,
  add constraint project_moderators_profile_fkey
    foreign key (user_id) references public.profiles (id) on delete cascade not valid;

grant select on public.project_moderators to anon, authenticated;

drop policy if exists "Role badges are public" on public.project_moderators;
create policy "Role badges are public"
  on public.project_moderators
  for select
  to anon, authenticated
  using (true);

create or replace function public.is_project_moderator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.project_moderators
    where user_id = (select auth.uid())
      and role in ('admin', 'moderator')
  );
$$;

create or replace function public.is_project_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.project_moderators
    where user_id = (select auth.uid())
      and role = 'admin'
  );
$$;

revoke all on function public.is_project_admin() from public, anon, authenticated;
grant execute on function public.is_project_admin() to anon, authenticated;
