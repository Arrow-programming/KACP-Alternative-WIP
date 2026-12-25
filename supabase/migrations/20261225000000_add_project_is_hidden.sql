-- Unpublished programs are listed on their author's profile unless hidden.
-- Publishing still controls discovery, the hot list, comments and votes.
alter table public.projects add column if not exists is_hidden boolean default false;
update public.projects set is_hidden = false where is_hidden is null;
alter table public.projects alter column is_hidden set default false;
alter table public.projects alter column is_hidden set not null;

drop policy if exists "Anyone can view projects that are not hidden" on public.projects;
create policy "Anyone can view projects that are not hidden"
  on public.projects for select to anon, authenticated
  using (not is_hidden);

notify pgrst, 'reload schema';
