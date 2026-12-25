-- Security hardening.
-- Supabase grants every table privilege to anon and authenticated by default, so a
-- column grant (or a column revoke) limits nothing until the table grant is removed.

-- Comments: only the body is editable; votes, pins and timestamps are server-owned.
revoke insert, update on public.project_comments from anon, authenticated;
grant insert (project_id, author_id, parent_id, category, body)
  on public.project_comments to authenticated;
grant update (body) on public.project_comments to authenticated;

-- Notifications: created by triggers; recipients may only mark them read.
revoke insert, update on public.project_notifications from anon, authenticated;
grant update (read_at) on public.project_notifications to authenticated;

-- Profile posts: no back-dating or post-dating, no edits.
revoke insert, update on public.profile_posts from anon, authenticated;
grant insert (author_id, body) on public.profile_posts to authenticated;

revoke insert, update on public.project_votes from anon, authenticated;
grant insert (project_id, user_id) on public.project_votes to authenticated;

-- New projects always start at zero votes (updates were already protected).
create or replace function public.reset_project_vote_count()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.vote_count := 0;
  return new;
end;
$$;

create or replace trigger projects_reset_vote_count
  before insert on public.projects
  for each row
  execute function public.reset_project_vote_count();

-- Comment policy: 20261217020000 drops a policy name that was never created, so the
-- older permissive policy can survive and override the "help" restriction. Keep one.
drop policy if exists "Signed-in users can comment on published projects" on public.project_comments;
drop policy if exists "Users can comment on published projects" on public.project_comments;
create policy "Users can comment on published projects"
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
        and (
          project_comments.category <> 'help'
          or project_comments.parent_id is not null
          or projects.author_id = (select auth.uid())
        )
    )
  );

-- Contest results are not for entrants to write. Entries also respect the contest dates.
revoke insert, update on public.contest_entries from anon, authenticated;
grant insert (id, contest_id, project_id) on public.contest_entries to authenticated;

drop policy if exists "Users can submit contest entries" on public.contest_entries;
create policy "Users can submit contest entries"
  on public.contest_entries
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.projects
      where projects.id = contest_entries.project_id
        and projects.author_id = (select auth.uid())
    )
    and exists (
      select 1 from public.contests
      where contests.id = contest_entries.contest_id
        and (contests.start_date is null or now() >= contests.start_date)
        and (contests.end_date is null or now() <= contests.end_date)
    )
  );

-- Only moderators create contests, and "official" is never set from the browser.
drop policy if exists "People can create contests" on public.contests;
create policy "People can create contests"
  on public.contests
  for insert
  to authenticated
  with check (
    (select public.is_project_moderator())
    and official is not true
    and exists (
      select 1 from public.projects
      where projects.id = contests.project_id
        and projects.author_id = (select auth.uid())
        and projects.is_published
    )
  );

-- Creation dates drive "recent" and "hot" ranking, so browsers cannot choose them.
create or replace function public.protect_project_created_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.created_at := now();
    else
      new.created_at := old.created_at;
    end if;
  end if;
  return new;
end;
$$;

create or replace trigger projects_protect_created_at
  before insert or update on public.projects
  for each row
  execute function public.protect_project_created_at();

-- Mentions: never build a regular expression from an unvalidated username.
-- A name such as "(" made every new comment fail. Patch the live function in place.
do $do$
declare
  definition text := pg_get_functiondef('public.notify_project_comment()'::regprocedure);
  unsafe constant text := $q$new.body ~* ('(^|[^a-z0-9_])@' || profiles.username || '([^a-z0-9_]|$)')$q$;
  safe constant text := $q$case when profiles.username ~ '^[A-Za-z0-9_]{3,24}$'
        then new.body ~* ('(^|[^a-z0-9_])@' || profiles.username || '([^a-z0-9_]|$)')
        else false end$q$;
begin
  if position('case when profiles.username' in definition) > 0 then
    return;
  end if;
  if position(unsafe in definition) = 0 then
    raise exception 'notify_project_comment() differs from the repository; fix it by hand';
  end if;
  execute replace(definition, unsafe, safe);
end;
$do$;

notify pgrst, 'reload schema';
