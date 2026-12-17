alter table public.projects
  add column if not exists parent_project_id uuid
  references public.projects (id) on delete set null;

create index if not exists projects_parent_project_id_created_at_idx
  on public.projects (parent_project_id, created_at desc)
  where parent_project_id is not null;

grant insert (parent_project_id) on public.projects to authenticated;
