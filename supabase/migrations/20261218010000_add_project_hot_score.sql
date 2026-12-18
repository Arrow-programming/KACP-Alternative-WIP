-- "Hot" ranking computed by the database so the Home page can sort and page on the server.
-- Same formula the site used in the browser: (votes + 1) / (age in hours + 2) ^ 1.5
--
-- Defined as a PostgREST "computed column": a function that takes the projects row,
-- so the API can order by it (supabase-js: .order('hot_score', { ascending: false })).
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
