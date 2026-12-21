alter table public.project_comments
  add column if not exists is_pinned boolean not null default false,
  add column if not exists pinned_at timestamptz;

create index if not exists project_comments_project_pinned_idx
  on public.project_comments (project_id, is_pinned, pinned_at);

create unique index if not exists project_comments_one_pin_per_project_idx
  on public.project_comments (project_id)
  where is_pinned;

revoke insert, update
  on public.project_comments from PUBLIC, anon, authenticated;
revoke insert (is_pinned, pinned_at)
  on public.project_comments from PUBLIC, anon, authenticated;
revoke update (is_pinned, pinned_at)
  on public.project_comments from PUBLIC, anon, authenticated;

grant insert (project_id, author_id, parent_id, category, body)
  on public.project_comments to authenticated;
grant update (body)
  on public.project_comments to authenticated;

drop policy if exists "Owners and moderators can pin project comments" on public.project_comments;

create or replace function public.set_project_comment_pin_time()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_pinned then
    if not old.is_pinned then
      new.pinned_at := now();
    end;
  else
    new.pinned_at := null;
  end if;

  return new;
end;
$$;

drop trigger if exists project_comments_set_pin_time on public.project_comments;
create trigger project_comments_set_pin_time
  before update of is_pinned
  on public.project_comments
  for each row
  execute function public.set_project_comment_pin_time();

create or replace function public.set_project_comment_pin(
  p_comment_id uuid,
  p_is_pinned boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_project_id uuid;
  project_owner_id uuid;
begin
  if p_is_pinned is null then
    raise exception 'p_is_pinned must not be null'
      using errcode = '22023';
  end if;

  select project_id
  into target_project_id
  from public.project_comments
  where id = p_comment_id;

  if target_project_id is null then
    raise exception 'Comment does not exist';
  end if;

  select author_id
  into project_owner_id
  from public.projects
  where id = target_project_id
  for update;

  if project_owner_id is distinct from (select auth.uid()) then
    raise exception 'Only the project creator can pin comments';
  end if;

  if p_is_pinned then
    update public.project_comments
    set is_pinned = false
    where project_id = target_project_id
      and is_pinned
      and id <> p_comment_id;
  end if;

  update public.project_comments
  set is_pinned = p_is_pinned
  where id = p_comment_id
    and project_id = target_project_id;
end;
$$;

revoke all on function public.set_project_comment_pin(uuid, boolean) from public, anon, authenticated;
grant execute on function public.set_project_comment_pin(uuid, boolean) to authenticated;
