-- Copy of unpublished code, so visitors can open programs that are not hidden
-- without any change to the storage server.
create table if not exists public.project_shared_code (
  project_id uuid primary key references public.projects (id) on delete cascade,
  code jsonb not null check (octet_length(code::text) <= 5000000)
);

alter table public.project_shared_code enable row level security;
revoke all on public.project_shared_code from anon, authenticated;
grant select on public.project_shared_code to anon, authenticated;
grant insert, update on public.project_shared_code to authenticated;

-- Author or contributor of the program.
create or replace function public.can_edit_shared_code(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.projects where id = target and author_id = auth.uid())
    or exists (select 1 from public.project_contributors where project_id = target and user_id = auth.uid())
$$;

drop policy if exists "Read shared code" on public.project_shared_code;
create policy "Read shared code" on public.project_shared_code
  for select to anon, authenticated
  using (
    public.can_edit_shared_code(project_id)
    or exists (select 1 from public.projects
      where id = project_id and not is_published and not is_hidden)
  );

drop policy if exists "Editors add shared code" on public.project_shared_code;
create policy "Editors add shared code" on public.project_shared_code
  for insert to authenticated with check (public.can_edit_shared_code(project_id));

drop policy if exists "Editors update shared code" on public.project_shared_code;
create policy "Editors update shared code" on public.project_shared_code
  for update to authenticated
  using (public.can_edit_shared_code(project_id))
  with check (public.can_edit_shared_code(project_id));

notify pgrst, 'reload schema';
