<<<<<<< HEAD
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import RoleBadges from '../components/RoleBadges';
import { supabase } from '../lib/supabase';

const PAGE_SIZE = 12;

// Contest programs are the ones whose title starts with this prefix
const CONTEST_PREFIX = 'contest:';

// Escape characters that are special inside a LIKE pattern
function escapeLike(text) {
  return text.replace(/[\\%_]/g, '\\$&');
}

// Searching, filtering, sorting and paging all happen in the database, so the
// site can show every published program instead of only the first batch.
function fetchProjectsPage({ page, term, searchType, category, sort }) {
  const byAuthor = searchType === 'author' && term !== '';
  let query = supabase.from('projects')
    .select(
      `id,title,created_at,vote_count,thumbnail:code->>thumbnail,profiles${byAuthor ? '!inner' : ''}(id,username,project_moderators(role))`,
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

  const from = (page - 1) * PAGE_SIZE;
  return query
    .order('id', { ascending: true }) // tie-breaker so pages never reshuffle
    .range(from, from + PAGE_SIZE - 1);
}
=======
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import RoleBadges from '../components/RoleBadges'
import { supabase } from '../lib/supabase'
import Nav from '../components/Nav'
>>>>>>> a7111d6 (refactor nav as a component, fix self-upvoting, incomplete signin)

export default function Home() {
  const [projects, setProjects] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sort, setSort] = useState('hot');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState(''); // search text after a short typing pause
  const [searchType, setSearchType] = useState('project');
  const [category, setCategory] = useState('all');
  const latestRequest = useRef(0);

  // Wait for a pause in typing so we don't query on every keystroke
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const requestId = ++latestRequest.current;
    const filters = { page, term, searchType, category, sort };

    fetchProjectsPage(filters).then(async result => {
      // If the "hot" SQL hasn't been run yet, fall back to newest-first instead of breaking the page
      if (result.error && sort === 'hot' && result.error.code === '42703') {
        result = await fetchProjectsPage({ ...filters, sort: 'recent' });
      }
      if (requestId !== latestRequest.current) return; // a newer request replaced this one

      const { data, count, error: queryError } = result;
      if (queryError) {
        // Asked for a page past the end (rows were removed): go back to page 1
        if (queryError.code === 'PGRST103' && page > 1) {
          setPage(1);
          return;
        }
        setError(queryError.message);
        setProjects([]);
        setTotal(0);
      } else {
        setError('');
        setProjects(data ?? []);
        setTotal(count ?? 0);
      }
      setLoading(false);
    });
  }, [page, term, searchType, category, sort]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const filtering = term !== '' || category !== 'all';

  return (
    <>

    <Nav />
    <main className="home-page">
        <section className="project-list-section">
          <div className="section-heading">
            <h1>Programs</h1>
            <div className="project-controls">
              <input
                type="search"
                placeholder={"Search " + searchType + "s"}
                aria-label="Search programs"
                value={search}
                onChange={event => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
              />
              <select
                aria-label="Search type"
                value={searchType}
                onChange={event => {
                  setSearchType(event.target.value);
                  setPage(1);
                }}
              >
                <option value="project">Project</option>
                <option value="author">Author</option>  
              </select>
              <select
                aria-label="Filter category"
                value={category}
                onChange={event => {
                  setCategory(event.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All Programs</option>
                <option value="regular">Non-Contest</option>
                <option value="contests">Contests</option>
              </select>
              <select
                aria-label="Sort programs"
                value={sort}
                onChange={event => {
                  setSort(event.target.value);
                  setPage(1);
                }}
              >
                <option value="hot">Hot</option>
                <option value="recent">Recent</option>
                <option value="votes">Votes</option>
                <option value="oldest">Oldest</option>
                <option value="title">A–Z</option>
              </select>
            </div>

          </div>
          {loading && <p className="state-message">Loading…</p>}
          {error && <p className="state-message state-error" role="alert">{error}</p>}
          {!loading && !error && projects.length === 0 && (
            <p className="state-message">{filtering ? 'No matching programs.' : 'No programs.'}</p>
          )}


          <div className="project-grid">
            {projects.map(project => {
              const profile = Array.isArray(project.profiles) ? project.profiles[0] : project.profiles;
              const username = profile?.username || 'Member';

              return (
                <article className="project-card" key={project.id}>
                  <Link
                    className="project-card-preview"
                    to={`/project/${project.id}`}
                    aria-label={project.title}
                  >
                    {project.thumbnail && <img src={project.thumbnail} alt="" loading="lazy" />}
                  </Link>
                  <div className="project-card-details">
                    <h2><Link to={`/project/${project.id}`}>{project.title}</Link></h2>
                    <div className="project-card-author-row">
                      {profile?.id
                        ? <Link className="project-card-author" to={`/profile/${profile.id}`}>
                            {username}
                            <RoleBadges roles={profile.project_moderators} />
                          </Link>
                        : <span className="project-card-author">{username}</span>}
                      <span className="project-card-votes" title={`${project.vote_count ?? 0} ${(project.vote_count ?? 0) === 1 ? 'vote' : 'votes'}`}>
                        {project.vote_count ?? 0} {(project.vote_count ?? 0) === 1 ? 'Vote' : 'Votes'}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

<<<<<<< HEAD
          {!loading && !error && total > 0 && (
            <nav className="project-pagination" aria-label="Project pages">
              <button
                className="button-secondary"
                type="button"
                onClick={() => setPage(current => Math.max(1, current - 1))}
                disabled={currentPage === 1}
              >
                Previous
              </button>
              <span>Page {currentPage} of {totalPages}</span>
              <button
                className="button-secondary"
                type="button"
                onClick={() => setPage(current => Math.min(totalPages, current + 1))}
                disabled={currentPage === totalPages}
              >
                Next
              </button>
            </nav>
          )}
        </section>
    </main>
  );
}
=======
        </div>
        {loading && <p className="state-message">Loading…</p>}
        {error && <p className="state-message state-error" role="alert">{error}</p>}
        {!loading && !error && projects.length === 0 && (
          <p className="state-message">No programs.</p>
        )}

        {!loading && !error && projects.length > 0 && visibleProj.length === 0 && (
          <p className="state-message">No matching programs.</p>
        )}


        <div className="project-grid">
          {visibleProj.map(project => {
            const profile = Array.isArray(project.profiles) ? project.profiles[0] : project.profiles
            const username = profile?.username || 'Member'
              return (
                <article className="project-card" key={project.id}>
                  <Link
                    className="project-card-preview"
                    to={`/project/${project.id}`}
                    aria-label={project.title}
                  >
                    {project.thumbnail && <img src={project.thumbnail} alt="" loading="lazy" />}
                  </Link>
                  <div className="project-card-details">
                    <h2><Link to={`/project/${project.id}`}>{project.title}</Link></h2>
                    {profile?.id
                      ? <Link className="project-card-author" to={`/profile/${profile.id}`}>
                          {username}
                          <RoleBadges roles={profile.project_moderators} />
                        </Link>
                      : <span className="project-card-author">{username}</span>}
                  </div>
                </article>
              )
            })}
          </div>
        </section>
      </main>
    </>
  )
}
>>>>>>> a7111d6 (refactor nav as a component, fix self-upvoting, incomplete signin)
