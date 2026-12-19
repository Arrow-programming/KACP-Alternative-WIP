create table if not exists public.project_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid not null references public.profiles (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  comment_id uuid not null references public.project_comments (id) on delete cascade,
  notification_type text not null check (notification_type in ('comment', 'reply', 'mention')),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (recipient_id, comment_id)
);

create index if not exists project_notifications_recipient_created_at_idx
  on public.project_notifications (recipient_id, created_at desc);
create index if not exists project_notifications_unread_recipient_idx
  on public.project_notifications (recipient_id)
  where read_at is null;

alter table public.project_notifications enable row level security;
grant select on public.project_notifications to authenticated;
grant update (read_at) on public.project_notifications to authenticated;

drop policy if exists "Users can view their own project notifications" on public.project_notifications;
create policy "Users can view their own project notifications"
  on public.project_notifications
  for select
  to authenticated
  using (recipient_id = (select auth.uid()));

drop policy if exists "Users can mark their own project notifications as read" on public.project_notifications;
create policy "Users can mark their own project notifications as read"
  on public.project_notifications
  for update
  to authenticated
  using (recipient_id = (select auth.uid()))
  with check (
    recipient_id = (select auth.uid())
    and read_at is not null
  );

drop policy "Signed-in users can comment on published projects" on public.project_comments;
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

create or replace function public.notify_project_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  with recursive ancestors(id, parent_id) as (
    select id, parent_id
    from public.project_comments
    where id = new.id

    union all

    select parent.id, parent.parent_id
    from public.project_comments as parent
    join ancestors on parent.id = ancestors.parent_id
  ),
  root_comment(id) as (
    select id
    from ancestors
    where parent_id is null
    limit 1
  ),
  thread_comments(id, author_id) as (
    select comments.id, comments.author_id
    from public.project_comments as comments
    join root_comment on root_comment.id = comments.id

    union all

    select child.id, child.author_id
    from public.project_comments as child
    join thread_comments on child.parent_id = thread_comments.id
  ),
  recipients(recipient_id, is_mention) as (
    select projects.author_id, false
    from public.projects
    where projects.id = new.project_id
      and projects.author_id <> new.author_id

    union all

    select thread_comments.author_id, false
    from thread_comments
    where thread_comments.author_id <> new.author_id

    union all

    select profiles.id, true
    from public.profiles
    where profiles.id <> new.author_id
      and profiles.username is not null
      and new.body ~* ('(^|[^a-z0-9_])@' || profiles.username || '([^a-z0-9_]|$)')
  )
  insert into public.project_notifications (
    recipient_id,
    actor_id,
    project_id,
    comment_id,
    notification_type
  )
  select
    recipients.recipient_id,
    new.author_id,
    new.project_id,
    new.id,
    case
      when bool_or(recipients.is_mention) then 'mention'
      when new.parent_id is not null then 'reply'
      else 'comment'
    end
  from recipients
  group by recipients.recipient_id
  on conflict (recipient_id, comment_id) do nothing;

  return new;
end;
$$;

revoke all on function public.notify_project_comment() from public, anon, authenticated;

create or replace trigger project_comments_create_notifications
  after insert on public.project_comments
  for each row
  execute function public.notify_project_comment();
