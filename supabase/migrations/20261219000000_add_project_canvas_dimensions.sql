alter table public.projects
  add column if not exists canvas_width integer
    check (canvas_width between 300 and 900),
  add column if not exists canvas_height integer
    check (canvas_height between 300 and 900);

update public.projects
set
  canvas_width = case
    when code->>'canvasWidth' ~ '^[0-9]+$'
      then case
        when (code->>'canvasWidth')::numeric between 300 and 900
          then (code->>'canvasWidth')::integer
        else null
      end
    else null
  end,
  canvas_height = case
    when code->>'canvasHeight' ~ '^[0-9]+$'
      then case
        when (code->>'canvasHeight')::numeric between 300 and 900
          then (code->>'canvasHeight')::integer
        else null
      end
    else null
  end;

grant update (canvas_width, canvas_height) on public.projects to authenticated;

notify pgrst, 'reload schema';
