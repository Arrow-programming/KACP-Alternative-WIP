grant delete on public.project_contributors to authenticated;

alter policy "Project owners can remove contributors"
  on public.project_contributors
  to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1
      from public.projects
      where projects.id = project_contributors.project_id
        and projects.author_id = (select auth.uid())
    )
  );
