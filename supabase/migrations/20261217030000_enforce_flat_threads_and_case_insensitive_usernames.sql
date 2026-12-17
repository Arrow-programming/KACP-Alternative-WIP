create unique index if not exists profiles_username_ci_unique
  on public.profiles (lower(username))
  where username is not null;

create or replace function public.validate_project_comment_parent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  parent_category text;
  parent_parent_id uuid;
begin
  if new.parent_id is null then
    return new;
  end if;

  if new.parent_id = new.id then
    raise exception 'A comment cannot reply to itself';
  end if;

  select category, parent_id
  into parent_category, parent_parent_id
  from public.project_comments
  where id = new.parent_id
    and project_id = new.project_id;

  if parent_category is null then
    raise exception 'Parent comment does not exist in this project';
  end if;

  if parent_category <> new.category then
    raise exception 'Replies must use the parent comment category';
  end if;

  if parent_parent_id is not null then
    raise exception 'Replies must be attached directly to the thread root';
  end if;

  return new;
end;
$$;
