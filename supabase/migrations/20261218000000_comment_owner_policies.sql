grant update (body)
  on public.project_comments to authenticated;

drop policy if exists "Authors can edit their own comments" on public.project_comments;
create policy "Authors can edit their own comments"
  on public.project_comments
  for update
  to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));

drop policy if exists "Authors can delete their own comments" on public.project_comments;
create policy "Authors can delete their own comments"
  on public.project_comments
  for delete
  to authenticated
  using (author_id = (select auth.uid()));
