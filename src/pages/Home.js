import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import RoleBadges from '../components/RoleBadges';
import { supabase } from '../lib/supabase';

const PAGE_SIZE = 12;

const CONTEST_PREFIXES = ['contest:']

function isContestProject(title) {
  const normalized = (title || '').trim().toLowerCase()
  return CONTEST_PREFIXES.some(prefix => normalized.startsWith(prefix))
}

export default function Home() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [searchType, setSearchType] = useState('project');
  const [category, setCategory] = useState('all');

  useEffect(() => {
    supabase.from('projects')
      .select('id,title,created_at,vote_count,thumbnail:code->>thumbnail,profiles(id,username,project_moderators(role))')
      .eq('is_published', true).limit(100)
      .then(({ data, error: queryError }) => {
        if (queryError) {
          setError(queryError.message);
        } else {
          setProjects(data ?? []);
        }
        setLoading(false);
      });
  }, []);

  const term = search.trim().toLowerCase();
  const visibleProj = projects
    .filter(project => {
      const contest = isContestProject(project.title)
      if (category === 'contests' && !contest) return false;
      if (category === 'regular' && contest) return false;

      if (!term) return true;
      const profile = Array.isArray(project.profiles) ? project.profiles[0] : project.profiles;
      const author = (profile?.username || 'Member').toLowerCase();
      if (searchType === 'project') {
        return (project.title || '').toLowerCase().includes(term);
      }
      return author.includes(term);
    })
    .sort((a, b) => {
      if (sort === 'oldest') return new Date(a.created_at) - new Date(b.created_at);
      if (sort === 'title') return (a.title || '').localeCompare(b.title || '');
      if (sort === 'votes') {
        return (b.vote_count ?? 0) - (a.vote_count ?? 0) || new Date(b.created_at) - new Date(a.created_at);
      }
      if (sort === 'hot') {
        const ageA = Math.max(0, (Date.now() - new Date(a.created_at).getTime()) / 3600000);
        const ageB = Math.max(0, (Date.now() - new Date(b.created_at).getTime()) / 3600000);
        const scoreA = ((a.vote_count ?? 0) + 1) / Math.pow(ageA + 2, 1.5);
        const scoreB = ((b.vote_count ?? 0) + 1) / Math.pow(ageB + 2, 1.5);
        return scoreB - scoreA;
      }
      return new Date(b.created_at) - new Date(a.created_at);
    });

  const totalPages = Math.max(1, Math.ceil(visibleProj.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedProj = visibleProj.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);


  return (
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
                onChange={event => setCategory(event.target.value)}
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
            <p className="state-message">No programs.</p>
          )}

          {!loading && !error && projects.length > 0 && visibleProj.length === 0 && (
            <p className="state-message">No matching programs.</p>
          )}


          <div className="project-grid">
            {paginatedProj.map(project => {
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

          {!loading && !error && visibleProj.length > 0 && (
            <nav className="project-pagination" aria-label="Project pages">
              <button
                class='button-secondary'
                type="button"
                onClick={() => setPage(current => Math.max(1, current - 1))}
                disabled={currentPage === 1}
              >
                Previous
              </button>
              <span>Page {currentPage} of {totalPages}</span>
              <button
               class='button-secondary'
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
