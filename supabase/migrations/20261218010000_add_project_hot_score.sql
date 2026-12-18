create or replace function public.hot_score(public.projects)
returns double precision
language sql
stable
as $$
  select (coalesce($1.vote_count, 0) + 1)::double precision
    / power(greatest(0, extract(epoch from (now() - $1.created_at)) / 3600) + 2, 1.5)
$$;

grant execute on function public.hot_score(public.projects) to anon, authenticated;

-- Make the API pick up the new function right away
notify pgrst, 'reload schema';
