import express from "express";
import { supabase } from "../lib/supabase.js";
import { genericGet } from "../lib/generic-api.js"

const router = express.Router();

// Escape special characters in a LIKE pattern
function escapeLike(text) {
  return text.replace(/[\\%_]/g, '\\$&');
}

// Contest programs are the ones whose title starts with this prefix
const CONTEST_PREFIX = 'contest:';

const allowedSearchTypes = ["project", "author"];
const allowedCategories = ["regular", "contests", "all"];
const allowedSorts = ["hot", "votes", "oldest", "title", "recent"];

router.get("/api/get-projs-page", genericGet(["page", "searchType", "category", "sort", "pageSize"], ({ page, term='', searchType, category, sort, pageSize }) => {
  if (!allowedSearchTypes.includes(searchType)) throw `Invalid param 'searchType'; expecting one of: ${allowedSearchTypes}`;
  if (!allowedCategories.includes(category)) throw `Invalid param 'category'; expecting one of: ${allowedCategories}`;
  if (!allowedSorts.includes(sort)) throw `Invalid param 'sort'; expecting one of: ${allowedSorts}`;
  
  const byAuthor = searchType === 'author' && term !== '';
  let query = supabase.from('projects')
    .select(
      `id,title,created_at,vote_count,tags,thumbnail:code->>thumbnail,profiles${byAuthor ? '!inner' : ''}(id,username,project_moderators(role))`,
      { count: 'exact' }
    )
    .eq('is_published', true);
  
  if (category === 'contests') query = query.ilike('title', `${CONTEST_PREFIX}%`);
  if (category === 'regular') query = query.not('title', 'ilike', `${CONTEST_PREFIX}%`);

  if (term) {
    const pattern = `%${escapeLike(term)}%`;
    query = byAuthor ? query.ilike('profiles.username', pattern) : query.ilike('title', pattern);
  }

  if (sort === 'hot') {
    query = query.order('hot_score', { ascending: false }).order('created_at', { ascending: false });
  } else if (sort === 'votes') {
    query = query.order('vote_count', { ascending: false }).order('created_at', { ascending: false });
  } else if (sort === 'oldest') {
    query = query.order('created_at', { ascending: true });
  } else if (sort === 'title') {
    query = query.order('title', { ascending: true });
  } else {
    query = query.order('created_at', { ascending: false }); // recent
  }

  const from = (page - 1) * pageSize;
  return query
    .order('id', { ascending: true }) // tie-breaker so pages never reshuffle
    .range(from, from + pageSize - 1);
}));

export default router;