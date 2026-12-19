create table if not exists public.project_moderators (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.project_moderators enable row level security;
revoke all on public.project_moderators from anon, authenticated;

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
  );
$$;

revoke all on function public.is_project_moderator() from public, anon, authenticated;
grant execute on function public.is_project_moderator() to anon, authenticated;

create table if not exists public.project_comments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  parent_id uuid,
  category text not null check (category in ('questions', 'help', 'tips', 'thanks')),
  body text not null check (
    char_length(body) between 1 and 5000
    and body ~ '[^[:space:]]'
  ),
  upvotes integer not null default 0 check (upvotes >= 0),
  downvotes integer not null default 0 check (downvotes >= 0),
  created_at timestamptz not null default now(),
  unique (id, project_id),
  constraint project_comments_parent_same_project
    foreign key (parent_id, project_id)
    references public.project_comments (id, project_id)
    on delete cascade
);

create index if not exists project_comments_project_category_created_at_idx
  on public.project_comments (project_id, category, created_at);

alter table public.project_comments enable row level security;

grant select on public.project_comments to anon, authenticated;
grant insert (project_id, author_id, parent_id, category, body)
  on public.project_comments to authenticated;
grant delete on public.project_comments to authenticated;

drop policy if exists "Comments visible on viewable projects" on public.project_comments;
create policy "Comments visible on viewable projects"
  on public.project_comments
  for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.projects
      where projects.id = project_comments.project_id
        and (
          projects.is_published
          or projects.author_id = (select auth.uid())
        )
    )
  );

drop policy if exists "Signed-in users can comment on published projects" on public.project_comments;
create policy "Signed-in users can comment on published projects"
  on public.project_comments
  for insert
  to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (
      select 1
      from public.projects
      where projects.id = project_comments.project_id
        and projects.is_published
    )
  );

drop policy if exists "Moderators can delete comments" on public.project_comments;
create policy "Moderators can delete comments"
  on public.project_comments
  for delete
  to authenticated
  using ((select public.is_project_moderator()));

create or replace function public.validate_project_comment_parent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  parent_category text;
  parent_depth integer;
begin
  if new.parent_id is null then
    return new;
  end if;

  select category
  into parent_category
  from public.project_comments
  where id = new.parent_id
    and project_id = new.project_id;

  if parent_category is null then
    raise exception 'Parent comment does not exist in this project';
  end if;

  if parent_category <> new.category then
    raise exception 'Replies must use the parent comment category';
  end if;

  with recursive ancestors(id, parent_id, depth) as (
    select id, parent_id, 1
    from public.project_comments
    where id = new.parent_id
      and project_id = new.project_id

    union all

    select parent.id, parent.parent_id, ancestors.depth + 1
    from public.project_comments as parent
    join ancestors on parent.id = ancestors.parent_id
    where parent.project_id = new.project_id
      and ancestors.depth < 7
  )
  select max(depth)
  into parent_depth
  from ancestors;

  if parent_depth >= 6 then
    raise exception 'Comment thread is too deep';
  end if;

  return new;
end;
$$;

create or replace trigger project_comments_validate_parent
  before insert or update of parent_id, project_id, category
  on public.project_comments
  for each row
  execute function public.validate_project_comment_parent();

create table if not exists public.project_comment_votes (
  comment_id uuid not null references public.project_comments (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  value smallint not null check (value in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);

alter table public.project_comment_votes enable row level security;

grant select on public.project_comment_votes to anon, authenticated;
grant insert (comment_id, user_id, value)
  on public.project_comment_votes to authenticated;
grant update (comment_id, user_id, value)
  on public.project_comment_votes to authenticated;
grant delete on public.project_comment_votes to authenticated;

drop policy if exists "Users can view their own votes" on public.project_comment_votes;
create policy "Users can view their own votes"
  on public.project_comment_votes
  for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users can vote on published project comments" on public.project_comment_votes;
create policy "Users can vote on published project comments"
  on public.project_comment_votes
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.project_comments
      join public.projects on projects.id = project_comments.project_id
      where project_comments.id = project_comment_votes.comment_id
        and projects.is_published
    )
  );

drop policy if exists "Users can change their own votes" on public.project_comment_votes;
create policy "Users can change their own votes"
  on public.project_comment_votes
  for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.project_comments
      join public.projects on projects.id = project_comments.project_id
      where project_comments.id = project_comment_votes.comment_id
        and projects.is_published
    )
  );

drop policy if exists "Users can remove their own votes" on public.project_comment_votes;
create policy "Users can remove their own votes"
  on public.project_comment_votes
  for delete
  to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.adjust_project_comment_vote_counts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.project_comments
    set upvotes = upvotes + case when new.value = 1 then 1 else 0 end,
        downvotes = downvotes + case when new.value = -1 then 1 else 0 end
    where id = new.comment_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.project_comments
    set upvotes = upvotes - case when old.value = 1 then 1 else 0 end,
        downvotes = downvotes - case when old.value = -1 then 1 else 0 end
    where id = old.comment_id;
    return old;
  elsif old.comment_id = new.comment_id then
    update public.project_comments
    set upvotes = upvotes
          - case when old.value = 1 then 1 else 0 end
          + case when new.value = 1 then 1 else 0 end,
        downvotes = downvotes
          - case when old.value = -1 then 1 else 0 end
          + case when new.value = -1 then 1 else 0 end
    where id = new.comment_id;
    return new;
  else
    update public.project_comments
    set upvotes = upvotes - case when old.value = 1 then 1 else 0 end,
        downvotes = downvotes - case when old.value = -1 then 1 else 0 end
    where id = old.comment_id;

    update public.project_comments
    set upvotes = upvotes + case when new.value = 1 then 1 else 0 end,
        downvotes = downvotes + case when new.value = -1 then 1 else 0 end
    where id = new.comment_id;
    return new;
  end if;
end;
$$;

create or replace trigger project_comment_votes_update_counts
  after insert or update of comment_id, value or delete
  on public.project_comment_votes
  for each row
  execute function public.adjust_project_comment_vote_counts();
