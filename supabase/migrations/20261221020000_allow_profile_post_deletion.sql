grant delete on public.profile_posts to authenticated;

drop policy if exists "Users can delete their own profile updates" on public.profile_posts;
create policy "Users can delete their own profile updates"
  on public.profile_posts
  for delete
  to authenticated
  using (author_id = (select auth.uid()));
