alter table public.project_notifications alter column comment_id drop not null;

alter table public.project_notifications
  drop constraint if exists project_notifications_notification_type_check;
alter table public.project_notifications
  add constraint project_notifications_notification_type_check
  check (notification_type in (
    'comment', 'reply', 'mention', 'contributor_invite', 'new_program', 'profile_post'
  ));

-- unpublishing and republishing won't notify twice
create unique index if not exists project_notifications_new_program_idx
  on public.project_notifications (recipient_id, project_id)
  where notification_type = 'new_program';

create or replace function public.notify_new_program()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not new.is_published then return new; end if;
  if tg_op = 'UPDATE' then
    if old.is_published then return new; end if;
  end if;

  insert into public.project_notifications (recipient_id, actor_id, project_id, notification_type)
  select subscriber_id, new.author_id, new.id, 'new_program'
  from public.profile_subscriptions
  where profile_id = new.author_id and subscriber_id <> new.author_id
  on conflict do nothing;

  return new;
end;
$$;

revoke all on function public.notify_new_program() from public, anon, authenticated;

create or replace trigger projects_notify_subscribers
  after insert or update of is_published on public.projects
  for each row
  execute function public.notify_new_program();