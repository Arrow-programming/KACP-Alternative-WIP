create table if not exists public.profile_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (
    char_length(body) between 1 and 500
    and body ~ '[^[:space:]]'
  ),
  created_at timestamptz not null default now()
);

create index if not exists profile_posts_author_created_at_idx
  on public.profile_posts (author_id, created_at desc);

alter table public.profile_posts enable row level security;
grant select on public.profile_posts to anon, authenticated;
grant insert (author_id, body) on public.profile_posts to authenticated;

drop policy if exists "Profile updates are publicly visible" on public.profile_posts;
create policy "Profile updates are publicly visible"
  on public.profile_posts
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Users can post profile updates as themselves" on public.profile_posts;
create policy "Users can post profile updates as themselves"
  on public.profile_posts
  for insert
  to authenticated
  with check (author_id = (select auth.uid()));

alter table public.project_notifications
  alter column project_id drop not null,
  alter column comment_id drop not null;

alter table public.project_notifications
  add column if not exists profile_post_id uuid
    references public.profile_posts (id) on delete cascade;

alter table public.project_notifications
  drop constraint if exists project_notifications_notification_type_check;
alter table public.project_notifications
  add constraint project_notifications_notification_type_check
  check (notification_type in (
    'comment', 'reply', 'mention', 'contributor_invite', 'new_program', 'profile_post'
  ));

create unique index if not exists project_notifications_profile_post_idx
  on public.project_notifications (recipient_id, profile_post_id)
  where notification_type = 'profile_post';

create or replace function public.notify_profile_post_subscribers()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.project_notifications (
    recipient_id,
    actor_id,
    profile_post_id,
    notification_type
  )
  select distinct
    profile_subscriptions.subscriber_id,
    new.author_id,
    new.id,
    'profile_post'
  from public.profile_subscriptions
  where profile_subscriptions.profile_id = new.author_id
    and profile_subscriptions.subscriber_id <> new.author_id
  on conflict do nothing;

  return new;
end;
$$;

revoke all on function public.notify_profile_post_subscribers() from public, anon, authenticated;

create or replace trigger profile_posts_notify_subscribers
  after insert on public.profile_posts
  for each row
  execute function public.notify_profile_post_subscribers();
