-- Project votes: one up-vote per person per program.
-- Pattern matches project_comment_votes: a votes table keyed on (project_id, user_id)
-- so the database itself blocks double votes, plus a counter on projects kept in sync by a trigger.

alter table public.projects
  add column if not exists vote_count integer not null default 0;

create table if not exists public.project_votes (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

create index if not exists project_votes_user_id_idx on public.project_votes (user_id);

alter table public.project_votes enable row level security;

-- Signed-in users can see only their own votes (so the page can show "Voted Up!").
-- Nobody can browse who voted for what. Counts are public via projects.vote_count.
grant select, delete on public.project_votes to authenticated;
grant insert (project_id, user_id) on public.project_votes to authenticated;

drop policy if exists "Users can view their own project votes" on public.project_votes;
create policy "Users can view their own project votes"
  on public.project_votes
  for select
  to authenticated
  using (user_id = (select auth.uid()));

-- Vote only as yourself, only on published projects, and not on your own project.
drop policy if exists "Users can vote on published projects they do not own" on public.project_votes;
create policy "Users can vote on published projects they do not own"
  on public.project_votes
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.projects
      where projects.id = project_votes.project_id
        and projects.is_published
        and projects.author_id <> (select auth.uid())
    )
  );

-- Lets a person take their vote back (remove this policy if votes should be permanent).
drop policy if exists "Users can remove their own project votes" on public.project_votes;
create policy "Users can remove their own project votes"
  on public.project_votes
  for delete
  to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.adjust_project_vote_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.projects
    set vote_count = vote_count + 1
    where id = new.project_id;
    return new;
  else
    update public.projects
    set vote_count = greatest(vote_count - 1, 0)
    where id = old.project_id;
    return old;
  end if;
end;
$$;

create or replace trigger project_votes_update_count
  after insert or delete
  on public.project_votes
  for each row
  execute function public.adjust_project_vote_count();

-- Stop anyone editing vote_count directly (for example the author updating their own project).
-- Only the vote trigger above (trigger depth 2) may change it.
create or replace function public.protect_project_vote_count()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if pg_trigger_depth() < 2 then
    new.vote_count := old.vote_count;
  end if;
  return new;
end;
$$;

create or replace trigger projects_protect_vote_count
  before update of vote_count
  on public.projects
  for each row
  execute function public.protect_project_vote_count();
